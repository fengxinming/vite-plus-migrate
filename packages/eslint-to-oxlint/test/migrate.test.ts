import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';
import {
  BLOCKED_BACKUP_EXISTS,
  BLOCKED_CONFLICT,
  BLOCKED_NO_ESLINT_CONFIG,
  KIND_FLAT,
  KIND_LEGACY,
  OUTPUT_FILE,
  REPORT_FILE_DEFAULT,
  STATUS_BLOCKED,
  STATUS_DRY_RUN,
  STATUS_MIGRATED,
  STATUS_READY,
} from '../src/constants.ts';
import { migrate, validate } from '../src/index.ts';

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'eslint-to-oxlint-test-'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'fixture', version: '1.0.0' }));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function outputHasRule(name: string): boolean {
  const parsed: unknown = JSON.parse(readFileSync(join(dir, OUTPUT_FILE), 'utf8'));
  if (typeof parsed !== 'object' || parsed === null || !('rules' in parsed)) {
    return false;
  }
  const rules: unknown = parsed.rules;
  return typeof rules === 'object' && rules !== null && name in rules;
}

function writeFlat(): void {
  writeFileSync(
    join(dir, 'eslint.config.mjs'),
    `export default [{ rules: { 'no-console': 'error', eqeqeq: ['error', 'allow-null'] } }];\n`,
  );
}

function writeLegacy(): void {
  writeFileSync(
    join(dir, '.eslintrc.json'),
    JSON.stringify({
      root: true,
      rules: {
        'no-console': 'error',
        quotes: ['error', 'single'],
        'no-undef-init': 'error',
        'no-alert': 'off',
      },
      overrides: [{ files: ['*.ts'], rules: { 'no-debugger': 'warn' } }],
    }),
  );
}

describe('eslint-to-oxlint', () => {
  it('flat 形态迁移', async () => {
    writeFlat();
    const validation = validate({ dir });
    expect(validation.status).toBe(STATUS_READY);
    const result = await migrate({ dir, reportFile: true });
    expect(result.status).toBe(STATUS_MIGRATED);
    expect(result.kind).toBe(KIND_FLAT);
    expect(outputHasRule('no-console')).toBe(true);
    expect(existsSync(join(dir, REPORT_FILE_DEFAULT))).toBe(true);
  });

  it('legacy 形态迁移，格式类/不支持/off 进报告', async () => {
    writeLegacy();
    const result = await migrate({ dir, reportFile: true });
    expect(result.kind).toBe(KIND_LEGACY);
    expect(result.formatCount).toBeGreaterThan(0);
    expect(result.skippedCount).toBeGreaterThan(0);
    expect(result.offCount).toBeGreaterThan(0);
    expect(outputHasRule('no-console')).toBe(true);
    expect(result.reportText).toContain('quotes');
  });

  it('BACKUP_EXISTS 阻塞且不动文件', async () => {
    writeFlat();
    writeFileSync(join(dir, OUTPUT_FILE), '{"rules":{}}\n');
    writeFileSync(join(dir, `${OUTPUT_FILE}.bak`), '{"old":true}\n');
    const validation = validate({ dir });
    expect(validation.status).toBe(STATUS_BLOCKED);
    if (validation.status === STATUS_BLOCKED) {
      expect(validation.code).toBe(BLOCKED_BACKUP_EXISTS);
    }
    await expect(migrate({ dir })).rejects.toMatchObject({ code: BLOCKED_BACKUP_EXISTS });
    expect(readFileSync(join(dir, `${OUTPUT_FILE}.bak`), 'utf8')).toContain('old');
  });

  it('已有输出无备份时先备份再覆盖', async () => {
    writeFlat();
    writeFileSync(join(dir, OUTPUT_FILE), '{"mine":true}\n');
    const result = await migrate({ dir });
    expect(result.backupFile).toBe(join(dir, `${OUTPUT_FILE}.bak`));
    expect(readFileSync(join(dir, `${OUTPUT_FILE}.bak`), 'utf8')).toContain('mine');
  });

  it('dry-run 不写文件', async () => {
    writeLegacy();
    const result = await migrate({ dir, dryRun: true, reportFile: true });
    expect(result.status).toBe(STATUS_DRY_RUN);
    expect(existsSync(join(dir, OUTPUT_FILE))).toBe(false);
    expect(existsSync(join(dir, REPORT_FILE_DEFAULT))).toBe(false);
    expect(result.reportText.length).toBeGreaterThan(0);
  });

  it('flat+legacy 共存 CONFLICT', async () => {
    writeFlat();
    writeLegacy();
    const validation = validate({ dir });
    expect(validation.status).toBe(STATUS_BLOCKED);
    if (validation.status === STATUS_BLOCKED) {
      expect(validation.code).toBe(BLOCKED_CONFLICT);
      expect(validation.message).toContain('eslint.config.mjs');
      expect(validation.message).toContain('.eslintrc.json');
      expect(validation.conflicts).toHaveLength(2);
    }
    await expect(migrate({ dir })).rejects.toMatchObject({ code: BLOCKED_CONFLICT });
  });

  it('无配置 NO_ESLINT_CONFIG', () => {
    const validation = validate({ dir });
    expect(validation.status).toBe(STATUS_BLOCKED);
    if (validation.status === STATUS_BLOCKED) {
      expect(validation.code).toBe(BLOCKED_NO_ESLINT_CONFIG);
    }
  });

  it('lang 默认英文，每次调用都设置不残留，reportFile 不传不写报告', async () => {
    writeLegacy();
    const zh = await migrate({ dir, lang: 'zh-CN' });
    expect(zh.reportText).toContain('迁移报告');
    const result = await migrate({ dir });
    expect(result.reportFile).toBeNull();
    expect(result.reportText).toContain('migration report');
    expect(existsSync(join(dir, REPORT_FILE_DEFAULT))).toBe(false);
  });
});
