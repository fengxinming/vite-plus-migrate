import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

  it('高版本优先：.husky/ 生效，package.json 的 husky 作遗留备份', async () => {
    const dir = makeProject(basePkg({ husky: { hooks: { 'pre-commit': 'lint-staged' } } }), {
      [`${HUSKY_DIR}/pre-commit`]: 'npx lint-staged\n',
    });
    const result = await migrate({ dir });
    expect(result.status).toBe(STATUS_MIGRATED);
    expect(result.hooks[0]?.source).toBe('.husky/');
    expect(readFileSync(join(dir, VITE_HOOKS_DIR, 'pre-commit'), 'utf8')).toContain(VP_STAGED);
    expect(readPkg(dir).husky).toBeUndefined();
    expect(JSON.parse(readFileSync(join(dir, HUSKYRC_BAK), 'utf8'))).toEqual({
      hooks: { 'pre-commit': 'lint-staged' },
    });
    expect(result.unhandled.some((item) => item.includes('不一致'))).toBe(true);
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

  it('遗留 JS 配置不加载执行', async () => {
    const dir = makeProject(basePkg(), {
      [`${HUSKY_DIR}/pre-commit`]: 'lint-staged\n',
      '.huskyrc.js': 'this is not valid {{{',
    });
    const result = await migrate({ dir });
    expect(result.status).toBe(STATUS_MIGRATED);
    expect(existsSync(join(dir, '.huskyrc.js.bak'))).toBe(true);
    expect(result.unhandled.some((item) => item.includes('.huskyrc.js'))).toBe(true);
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

  it('本轮多个源映射到同一备份名 → BACKUP_EXISTS', async () => {
    const dir = makeProject(basePkg({ husky: { hooks: { 'pre-commit': 'lint-staged' } } }), {
      [`${HUSKY_DIR}/pre-commit`]: 'lint-staged\n',
      '.huskyrc': JSON.stringify({ hooks: { 'pre-commit': 'lint-staged' } }),
    });
    const validation = await validate({ dir, cleanup: 'backup' });
    expect(validation.status).toBe(STATUS_BLOCKED);
    if (validation.status === STATUS_BLOCKED) {
      expect(validation.code).toBe(BLOCKED_BACKUP_EXISTS);
      expect(validation.conflicts).toContain(HUSKYRC_BAK);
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

  it('API lang=en 英文报告', async () => {
    const dir = makeProject(basePkg(), { [`${HUSKY_DIR}/pre-commit`]: 'lint-staged\n' });
    const result = await migrate({ dir, lang: 'en' });
    expect(result.status).toBe(STATUS_MIGRATED);
    expect(result.reportText).toMatch(/[A-Za-z]{4,}/);
    expect(result.reportText).not.toContain('迁移');
  });
});
