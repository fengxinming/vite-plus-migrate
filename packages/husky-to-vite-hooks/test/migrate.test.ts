import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterEach, describe, expect, it } from 'vite-plus/test';
import { migrate, validate } from '../src/index.ts';
import {
  BLOCKED_BACKUP_EXISTS,
  BLOCKED_CONFLICT,
  BLOCKED_NO_HUSKY_FOUND,
  BLOCKED_UNSUPPORTED_FORM,
  BLOCKED_VITE_PLUS_NOT_INSTALLED,
  CLEANUP_REMOVE,
  HUSKY_BAK,
  HUSKY_DIR,
  HUSKYRC_BAK,
  LINT_STAGED_RC_JSON,
  PACKAGE_JSON,
  PKG_LINT_STAGED_FIELD,
  STATUS_ALREADY_MIGRATED,
  STATUS_BLOCKED,
  STATUS_DRY_RUN,
  STATUS_MIGRATED,
  STATUS_READY,
  VITE_HOOKS_DIR,
  VP_CONFIG,
  VP_STAGED,
} from '../src/constants.ts';
import type { JsonObject } from '../src/_types.ts';
import { isRecord } from '../src/forms/package-json.ts';

const dirs: Array<string> = [];
const execFileAsync = promisify(execFile);
const cliPath = fileURLToPath(new URL('../src/cli.ts', import.meta.url));

async function runCli(
  args: Array<string>,
): Promise<{ code: number; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await execFileAsync(process.execPath, [cliPath, ...args]);
    return { code: 0, stdout, stderr };
  } catch (error) {
    if (!isRecord(error)) {
      throw error;
    }
    return {
      code: typeof error.code === 'number' ? error.code : 1,
      stdout: typeof error.stdout === 'string' ? error.stdout : '',
      stderr: typeof error.stderr === 'string' ? error.stderr : '',
    };
  }
}

function makeProject(pkg: JsonObject, files: Record<string, string> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'husky-to-vite-hooks-test-'));
  dirs.push(dir);
  writeFileSync(join(dir, PACKAGE_JSON), JSON.stringify(pkg, null, 2));
  for (const [name, content] of Object.entries(files)) {
    const path = join(dir, name);
    mkdirSync(join(path, '..'), { recursive: true });
    writeFileSync(path, content);
  }
  return dir;
}

function basePkg(extra: JsonObject = {}): JsonObject {
  return {
    name: 'fixture',
    version: '1.0.0',
    scripts: { prepare: 'husky' },
    devDependencies: { husky: '^9.0.0', 'lint-staged': '^15.0.0', 'vite-plus': '^1.12.0' },
    ...extra,
  };
}

function readPkg(dir: string): JsonObject {
  const parsed: unknown = JSON.parse(readFileSync(join(dir, PACKAGE_JSON), 'utf8'));
  if (!isRecord(parsed)) {
    throw new TypeError('package.json 顶层必须是对象');
  }
  return parsed;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('husky-to-vite-hooks', () => {
  it('.husky/ 目录形态迁移', async () => {
    const dir = makeProject(basePkg({ 'lint-staged': { '*.ts': 'oxlint --fix' } }), {
      [`${HUSKY_DIR}/pre-commit`]: 'npx lint-staged\n',
      [`${HUSKY_DIR}/commit-msg`]: 'npx --no-install commitlint --edit "$1"\n',
    });
    const result = await migrate({ dir });
    expect(result.status).toBe(STATUS_MIGRATED);
    expect(readFileSync(join(dir, VITE_HOOKS_DIR, 'pre-commit'), 'utf8')).toContain(VP_STAGED);
    expect(readFileSync(join(dir, VITE_HOOKS_DIR, 'commit-msg'), 'utf8')).toContain('commitlint');
    expect(existsSync(join(dir, HUSKY_BAK, 'pre-commit'))).toBe(true);
    expect(existsSync(join(dir, HUSKY_DIR))).toBe(false);
    const extracted = JSON.parse(readFileSync(join(dir, LINT_STAGED_RC_JSON), 'utf8'));
    expect(extracted).toEqual({ '*.ts': 'oxlint --fix' });
    const pkg = readPkg(dir);
    const scripts: JsonObject = isRecord(pkg.scripts) ? pkg.scripts : {};
    expect(scripts.prepare).toBe(VP_CONFIG);
    expect(pkg['lint-staged']).toBeUndefined();
    if (!isRecord(pkg.devDependencies)) {
      throw new TypeError('devDependencies must be an object');
    }
    expect(pkg.devDependencies.husky).toBeUndefined();
  });

  it('package.json 形态迁移', async () => {
    const dir = makeProject(
      basePkg({
        husky: {
          hooks: { 'pre-commit': 'lint-staged', 'commit-msg': 'commitlint -E HUSKY_GIT_PARAMS' },
        },
      }),
    );
    const result = await migrate({ dir });
    expect(result.status).toBe(STATUS_MIGRATED);
    expect(readFileSync(join(dir, VITE_HOOKS_DIR, 'pre-commit'), 'utf8')).toContain(VP_STAGED);
    expect(existsSync(join(dir, HUSKYRC_BAK))).toBe(true);
    expect(readPkg(dir).husky).toBeUndefined();
  });

  it('dry-run 不改文件', async () => {
    const dir = makeProject(basePkg(), { [`${HUSKY_DIR}/pre-commit`]: 'lint-staged\n' });
    const before = readFileSync(join(dir, PACKAGE_JSON), 'utf8');
    const result = await migrate({ dir, dryRun: true });
    expect(result.status).toBe(STATUS_DRY_RUN);
    expect(existsSync(join(dir, VITE_HOOKS_DIR))).toBe(false);
    expect(existsSync(join(dir, HUSKY_DIR, 'pre-commit'))).toBe(true);
    expect(readFileSync(join(dir, PACKAGE_JSON), 'utf8')).toBe(before);
  });

  it('BACKUP_EXISTS 阻塞且不动文件', async () => {
    const dir = makeProject(basePkg(), {
      [`${HUSKY_DIR}/pre-commit`]: 'lint-staged\n',
      [`${HUSKY_BAK}/pre-commit`]: 'old backup\n',
    });
    const validation = await validate({ dir, cleanup: 'backup' });
    expect(validation.status).toBe(STATUS_BLOCKED);
    if (validation.status === STATUS_BLOCKED) {
      expect(validation.code).toBe(BLOCKED_BACKUP_EXISTS);
    }
    await expect(migrate({ dir })).rejects.toMatchObject({
      code: BLOCKED_BACKUP_EXISTS,
    });
    expect(existsSync(join(dir, VITE_HOOKS_DIR))).toBe(false);
    expect(readFileSync(join(dir, HUSKY_BAK, 'pre-commit'), 'utf8')).toBe('old backup\n');
  });

  it('already-migrated 重跑', async () => {
    const dir = makeProject(basePkg(), { [`${HUSKY_DIR}/pre-commit`]: 'lint-staged\n' });
    await migrate({ dir });
    const again = await migrate({ dir });
    expect(again.status).toBe(STATUS_ALREADY_MIGRATED);
    const validation = await validate({ dir });
    expect(validation.status).toBe(STATUS_ALREADY_MIGRATED);
  });

  it('多形态共存 → CONFLICT 阻塞，提示保留一个，不动文件', async () => {
    const dir = makeProject(basePkg({ husky: { hooks: { 'pre-commit': 'lint-staged' } } }), {
      [`${HUSKY_DIR}/pre-commit`]: 'npx lint-staged\n',
    });
    const validation = await validate({ dir });
    expect(validation.status).toBe(STATUS_BLOCKED);
    if (validation.status === STATUS_BLOCKED) {
      expect(validation.code).toBe(BLOCKED_CONFLICT);
      expect(validation.conflicts).toEqual(['.husky/', 'package.json#husky']);
      expect(validation.message).toContain('keep only one');
    }
    await expect(migrate({ dir })).rejects.toMatchObject({ code: BLOCKED_CONFLICT });
    expect(existsSync(join(dir, VITE_HOOKS_DIR))).toBe(false);
    expect(existsSync(join(dir, HUSKY_DIR, 'pre-commit'))).toBe(true);
    expect(readPkg(dir).husky).toBeDefined();
  });

  it('.huskyrc 与 package.json 共存 → CONFLICT（顺序 .huskyrc 在 package.json 前）', async () => {
    const dir = makeProject(basePkg({ husky: { hooks: { 'pre-commit': 'lint-staged' } } }), {
      '.huskyrc.json': JSON.stringify({ hooks: { 'pre-commit': 'lint-staged' } }),
    });
    const validation = await validate({ dir });
    expect(validation.status).toBe(STATUS_BLOCKED);
    if (validation.status === STATUS_BLOCKED) {
      expect(validation.code).toBe(BLOCKED_CONFLICT);
      expect(validation.conflicts).toEqual(['.huskyrc.json', 'package.json#husky']);
    }
  });

  it('空 .husky/ 降级到低版本配置，目录保留', async () => {
    const dir = makeProject(basePkg({ husky: { hooks: { 'pre-commit': 'lint-staged' } } }), {
      [`${HUSKY_DIR}/README.md`]: 'notes\n',
    });
    const result = await migrate({ dir });
    expect(result.status).toBe(STATUS_MIGRATED);
    expect(result.hooks[0]?.source).toBe('package.json#husky');
    expect(existsSync(join(dir, HUSKY_DIR, 'README.md'))).toBe(true);
    expect(existsSync(join(dir, HUSKY_BAK))).toBe(false);
    expect(result.unhandled.some((item) => item.includes('.husky/'))).toBe(true);
  });

  it('无 hooks 的 package.json husky 残留字段保留且不备份', async () => {
    const dir = makeProject(basePkg({ husky: { skipCI: true } }), {
      [`${HUSKY_DIR}/pre-commit`]: 'lint-staged\n',
    });
    const result = await migrate({ dir });
    expect(result.status).toBe(STATUS_MIGRATED);
    expect(readPkg(dir).husky).toEqual({ skipCI: true });
    expect(existsSync(join(dir, HUSKYRC_BAK))).toBe(false);
    expect(result.unhandled.some((item) => item.includes('husky'))).toBe(true);
    const pkg = readPkg(dir);
    if (!isRecord(pkg.devDependencies)) {
      throw new TypeError('devDependencies must be an object');
    }
    // 读不懂的残留保留时 husky 依赖不删
    expect(pkg.devDependencies.husky).toBe('^9.0.0');
  });

  it('仅 lint-staged 字段：不动 prepare 与依赖', async () => {
    const dir = makeProject(basePkg({ 'lint-staged': { '*.ts': 'eslint --fix' } }));
    const result = await migrate({ dir });
    expect(result.status).toBe(STATUS_MIGRATED);
    const pkg = readPkg(dir);
    const scripts: JsonObject = isRecord(pkg.scripts) ? pkg.scripts : {};
    expect(scripts.prepare).toBe('husky');
    if (!isRecord(pkg.devDependencies)) {
      throw new TypeError('devDependencies must be an object');
    }
    expect(pkg.devDependencies.husky).toBe('^9.0.0');
    expect(existsSync(join(dir, LINT_STAGED_RC_JSON))).toBe(true);
  });

  it('无效 husky 痕迹且无 lint-staged 字段 → UNSUPPORTED_FORM', async () => {
    const dir = makeProject(basePkg(), { '.huskyrc': '{ bad json' });
    const validation = await validate({ dir });
    expect(validation.status).toBe(STATUS_BLOCKED);
    if (validation.status === STATUS_BLOCKED) {
      expect(validation.code).toBe(BLOCKED_UNSUPPORTED_FORM);
      expect(validation.message).toContain('.huskyrc');
    }
  });

  it('完全无 husky 痕迹 → NO_HUSKY_FOUND', async () => {
    const dir = makeProject(basePkg());
    const validation = await validate({ dir });
    expect(validation.status).toBe(STATUS_BLOCKED);
    if (validation.status === STATUS_BLOCKED) {
      expect(validation.code).toBe(BLOCKED_NO_HUSKY_FOUND);
    }
  });

  it('husky.config.js 作为 huskyrc 形态生效', async () => {
    const dir = makeProject(basePkg({ type: 'module' }), {
      'husky.config.js': "export default { hooks: { 'pre-commit': 'lint-staged' } };\n",
    });
    const result = await migrate({ dir });
    expect(result.status).toBe(STATUS_MIGRATED);
    expect(result.hooks[0]?.source).toBe('husky.config.js');
    expect(readFileSync(join(dir, VITE_HOOKS_DIR, 'pre-commit'), 'utf8')).toContain(VP_STAGED);
    expect(existsSync(join(dir, 'husky.config.js.bak'))).toBe(true);
  });

  it('已有有效形态时 JS 配置不加载执行，按共存 CONFLICT', async () => {
    const dir = makeProject(basePkg(), {
      [`${HUSKY_DIR}/pre-commit`]: 'lint-staged\n',
      '.huskyrc.js': 'this is not valid {{{',
    });
    const validation = await validate({ dir });
    expect(validation.status).toBe(STATUS_BLOCKED);
    if (validation.status === STATUS_BLOCKED) {
      expect(validation.code).toBe(BLOCKED_CONFLICT);
      expect(validation.conflicts).toContain('.huskyrc.js');
    }
    expect(existsSync(join(dir, '.huskyrc.js'))).toBe(true);
    expect(existsSync(join(dir, VITE_HOOKS_DIR))).toBe(false);
  });

  it('handled:false 的 husky 源不删字段与 devDependencies.husky', async () => {
    const dir = makeProject(
      basePkg({
        husky: { hooks: { 'pre-commit': 'lint-staged', 'commit-msg': 123 } },
      }),
    );
    const result = await migrate({ dir });
    expect(result.status).toBe(STATUS_MIGRATED);
    const pkg = readPkg(dir);
    expect(pkg.husky).toBeDefined();
    if (!isRecord(pkg.devDependencies)) {
      throw new TypeError('devDependencies must be an object');
    }
    expect(pkg.devDependencies.husky).toBe('^9.0.0');
    expect(existsSync(join(dir, VITE_HOOKS_DIR, 'pre-commit'))).toBe(true);
    expect(existsSync(join(dir, HUSKYRC_BAK))).toBe(false);
  });

  it('三个形态共存 → CONFLICT 列全，不查备份', async () => {
    const dir = makeProject(basePkg({ husky: { hooks: { 'pre-commit': 'lint-staged' } } }), {
      [`${HUSKY_DIR}/pre-commit`]: 'lint-staged\n',
      '.huskyrc': JSON.stringify({ hooks: { 'pre-commit': 'lint-staged' } }),
      [`${HUSKY_BAK}/pre-commit`]: 'old backup\n',
    });
    const validation = await validate({ dir, cleanup: 'backup' });
    expect(validation.status).toBe(STATUS_BLOCKED);
    if (validation.status === STATUS_BLOCKED) {
      expect(validation.code).toBe(BLOCKED_CONFLICT);
      expect(validation.conflicts).toEqual(['.husky/', '.huskyrc', 'package.json#husky']);
    }
  });

  it('lint-staged 字段与外部文件并存 → CONFLICT', async () => {
    const dir = makeProject(basePkg({ 'lint-staged': { '*.ts': 'eslint --fix' } }), {
      '.lintstagedrc.json': '{}\n',
    });
    const validation = await validate({ dir });
    expect(validation.status).toBe(STATUS_BLOCKED);
    if (validation.status === STATUS_BLOCKED) {
      expect(validation.code).toBe(BLOCKED_CONFLICT);
      expect(validation.conflicts).toContain(PKG_LINT_STAGED_FIELD);
    }
  });

  it('vite-plus 未安装阻塞，force 可继续', async () => {
    const pkg = basePkg();
    if (!isRecord(pkg.devDependencies)) {
      throw new TypeError('devDependencies must be an object');
    }
    delete pkg.devDependencies['vite-plus'];
    const dir = makeProject(pkg, { [`${HUSKY_DIR}/pre-commit`]: 'lint-staged\n' });
    const validation = await validate({ dir });
    expect(validation.status).toBe(STATUS_BLOCKED);
    if (validation.status === STATUS_BLOCKED) {
      expect(validation.code).toBe(BLOCKED_VITE_PLUS_NOT_INSTALLED);
      expect(validation.installCommand).toContain('vite-plus');
    }
    const forced = await validate({ dir, force: true });
    expect(forced.status).toBe(STATUS_READY);
  });

  it('cleanup remove 模式不留备份', async () => {
    const dir = makeProject(basePkg(), { [`${HUSKY_DIR}/pre-commit`]: 'lint-staged\n' });
    const result = await migrate({ dir, cleanup: CLEANUP_REMOVE });
    expect(result.status).toBe(STATUS_MIGRATED);
    expect(existsSync(join(dir, HUSKY_DIR))).toBe(false);
    expect(existsSync(join(dir, HUSKY_BAK))).toBe(false);
    expect(existsSync(join(dir, VITE_HOOKS_DIR, 'pre-commit'))).toBe(true);
  });

  it('空钩子不算有效形态：只有样板行的 .husky/ 降级到 package.json', async () => {
    const dir = makeProject(basePkg({ husky: { hooks: { 'pre-commit': 'lint-staged' } } }), {
      [`${HUSKY_DIR}/pre-commit`]: '#!/bin/sh\n. "$(dirname -- "$0")/_/husky.sh"\n',
    });
    const result = await migrate({ dir });
    expect(result.status).toBe(STATUS_MIGRATED);
    expect(result.hooks[0]?.source).toBe('package.json#husky');
    expect(existsSync(join(dir, HUSKY_DIR, 'pre-commit'))).toBe(true);
  });

  it('全是空钩子且无 lint-staged 字段 → UNSUPPORTED_FORM 提示哪些是空的', async () => {
    const dir = makeProject(basePkg({ husky: { hooks: { 'pre-commit': '  ' } } }));
    const validation = await validate({ dir });
    expect(validation.status).toBe(STATUS_BLOCKED);
    if (validation.status === STATUS_BLOCKED) {
      expect(validation.code).toBe(BLOCKED_UNSUPPORTED_FORM);
      expect(validation.message).toContain('pre-commit');
    }
  });

  it('钩子名白名单：../../x 不迁移并提示，不写到项目外', async () => {
    const dir = makeProject(
      basePkg({
        husky: { hooks: { 'pre-commit': 'lint-staged', '../../evil': 'echo pwned' } },
      }),
    );
    const result = await migrate({ dir });
    expect(result.status).toBe(STATUS_MIGRATED);
    expect(result.hooks.map((hook) => hook.name)).toEqual(['pre-commit']);
    expect(result.unhandled.some((item) => item.includes('../../evil'))).toBe(true);
    expect(existsSync(join(dir, '..', 'evil'))).toBe(false);
    expect(readPkg(dir).husky).toBeDefined();
  });

  it('无效 husky 痕迹不挡 lint-staged 字段抽取', async () => {
    const dir = makeProject(basePkg({ 'lint-staged': { '*.ts': 'oxlint --fix' } }), {
      '.huskyrc': '{ bad json',
    });
    const result = await migrate({ dir });
    expect(result.status).toBe(STATUS_MIGRATED);
    expect(existsSync(join(dir, LINT_STAGED_RC_JSON))).toBe(true);
    expect(existsSync(join(dir, '.huskyrc'))).toBe(true);
    expect(result.unhandled.some((item) => item.includes('.huskyrc'))).toBe(true);
  });

  it('裸 .lintstagedrc 内容是 YAML → 提示手动转，不当 JSON 交 vp migrate', async () => {
    const dir = makeProject(basePkg(), {
      [`${HUSKY_DIR}/pre-commit`]: 'lint-staged\n',
      '.lintstagedrc': "'*.ts': oxlint --fix\n",
    });
    const result = await migrate({ dir });
    expect(result.status).toBe(STATUS_MIGRATED);
    expect(result.unhandled.some((item) => item.includes('YAML'))).toBe(true);
    expect(existsSync(join(dir, '.lintstagedrc'))).toBe(true);
  });

  it('裸 .lintstagedrc 内容是 JSON → 交 vp migrate 合并', async () => {
    const dir = makeProject(basePkg(), {
      [`${HUSKY_DIR}/pre-commit`]: 'lint-staged\n',
      '.lintstagedrc': '{"*.ts": "oxlint --fix"}\n',
    });
    const result = await migrate({ dir });
    expect(result.status).toBe(STATUS_MIGRATED);
    expect(result.unhandled.some((item) => item.includes('vp migrate'))).toBe(true);
    expect(result.unhandled.some((item) => item.includes('YAML'))).toBe(false);
  });

  it('命令转换：注释提到 husky.sh 不删，heredoc 原样保留', async () => {
    const script = [
      '#!/bin/sh',
      '# previously loaded husky.sh here',
      '. "$(dirname -- "$0")/_/husky.sh"',
      'cat <<EOF',
      '  indented $HOME',
      'EOF',
      'npx lint-staged',
      '',
    ].join('\n');
    const dir = makeProject(basePkg(), { [`${HUSKY_DIR}/pre-commit`]: script });
    const result = await migrate({ dir });
    expect(result.status).toBe(STATUS_MIGRATED);
    const written = readFileSync(join(dir, VITE_HOOKS_DIR, 'pre-commit'), 'utf8');
    expect(written).toContain('# previously loaded husky.sh here');
    expect(written).toContain('  indented $HOME');
    expect(written).not.toContain('_/husky.sh');
    expect(written).toContain(VP_STAGED);
  });

  it('公开 plan 不带内部字段', async () => {
    const dir = makeProject(basePkg(), { [`${HUSKY_DIR}/pre-commit`]: 'lint-staged\n' });
    const validation = await validate({ dir });
    expect(validation.status).toBe(STATUS_READY);
    if (validation.status === STATUS_READY) {
      expect(Object.keys(validation.plan)).not.toContain('packageJson');
      expect(Object.keys(validation.plan)).not.toContain('packageJsonRaw');
      expect(Object.keys(validation.plan)).not.toContain('keepHuskyDependency');
    }
  });

  it('cleanup 非法值 API 报错不执行', async () => {
    const dir = makeProject(basePkg(), { [`${HUSKY_DIR}/pre-commit`]: 'lint-staged\n' });
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- 故意传非法 cleanup 验证运行时校验
    await expect(migrate({ dir, cleanup: 'keep' as never })).rejects.toThrow(/cleanup/);
    expect(existsSync(join(dir, VITE_HOOKS_DIR))).toBe(false);
    expect(existsSync(join(dir, HUSKY_DIR, 'pre-commit'))).toBe(true);
  });

  it('dry-run 报告如实写计划', async () => {
    const dir = makeProject(basePkg(), { [`${HUSKY_DIR}/pre-commit`]: 'lint-staged\n' });
    const result = await migrate({ dir, dryRun: true });
    expect(result.status).toBe(STATUS_DRY_RUN);
    expect(result.reportText).toContain('dry-run');
    expect(result.reportText).toContain('planned create');
    expect(result.created).toEqual([]);
  });

  it('lang 默认英文，每次调用都设置不残留', async () => {
    const dirZh = makeProject(basePkg(), { [`${HUSKY_DIR}/pre-commit`]: 'lint-staged\n' });
    const zh = await migrate({ dir: dirZh, lang: 'zh-CN' });
    expect(zh.reportText).toContain('迁移报告');
    const dirDefault = makeProject(basePkg(), { [`${HUSKY_DIR}/pre-commit`]: 'lint-staged\n' });
    const en = await migrate({ dir: dirDefault });
    expect(en.reportText).toContain('migration report');
    expect(en.reportText).not.toContain('迁移');
  });

  it('CLI --dry-run 只出计划不改文件，退出码 0', async () => {
    const dir = makeProject(basePkg(), { [`${HUSKY_DIR}/pre-commit`]: 'lint-staged\n' });
    const { code, stdout } = await runCli([dir, '--dry-run']);
    expect(code).toBe(0);
    expect(stdout).toContain('dry-run');
    expect(existsSync(join(dir, VITE_HOOKS_DIR))).toBe(false);
    expect(existsSync(join(dir, HUSKY_DIR, 'pre-commit'))).toBe(true);
  });

  it('CLI --dry-run 遇 BACKUP_EXISTS 只报告不删备份', async () => {
    const dir = makeProject(basePkg(), {
      [`${HUSKY_DIR}/pre-commit`]: 'lint-staged\n',
      [`${HUSKY_BAK}/pre-commit`]: 'old backup\n',
    });
    const { code, stdout, stderr } = await runCli([dir, '--dry-run', '--cleanup=backup']);
    expect(code).toBe(1);
    expect(stdout + stderr).toContain(HUSKY_BAK);
    expect(readFileSync(join(dir, HUSKY_BAK, 'pre-commit'), 'utf8')).toBe('old backup\n');
    expect(existsSync(join(dir, VITE_HOOKS_DIR))).toBe(false);
  });

  it('CLI --cleanup 非法值报错退出码 1', async () => {
    const dir = makeProject(basePkg(), { [`${HUSKY_DIR}/pre-commit`]: 'lint-staged\n' });
    const { code } = await runCli([dir, '--cleanup=keep', '--yes']);
    expect(code).toBe(1);
    expect(existsSync(join(dir, VITE_HOOKS_DIR))).toBe(false);
  });

  it('CLI --version 读 package.json', async () => {
    const { code, stdout } = await runCli(['--version']);
    expect(code).toBe(0);
    const pkg: unknown = JSON.parse(
      readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
    );
    if (!isRecord(pkg)) {
      throw new TypeError('package.json must be an object');
    }
    expect(stdout.trim()).toContain(String(pkg.version));
  });

  it('CLI already-migrated 写报告，退出码 0', async () => {
    const dir = makeProject(basePkg(), {
      [`${VITE_HOOKS_DIR}/pre-commit`]: 'vp staged\n',
    });
    const { code, stdout } = await runCli([dir, '--yes']);
    expect(code).toBe(0);
    expect(stdout).toContain('already');
    expect(existsSync(join(dir, 'husky-migration-report.md'))).toBe(true);
  });
});
