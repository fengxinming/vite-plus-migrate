import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  BACKUP_SUFFIX,
  BLOCKED_BACKUP_EXISTS,
  BLOCKED_CONFLICT,
  BLOCKED_NO_ESLINT_CONFIG,
  BLOCKED_NOT_A_PROJECT,
  DEFAULT_LANG,
  FLAT_FILES,
  KIND_FLAT,
  KIND_LEGACY,
  LEGACY_FILES,
  OUTPUT_FILE,
  PACKAGE_JSON,
  STATUS_BLOCKED,
  STATUS_READY,
} from './constants.ts';
import { i18n, t } from './i18n.ts';
import type { ConfigKind, MigrateOptions, ValidationResult } from './types.ts';

export function expandHome(path: string): string {
  return path === '~' || path.startsWith('~/') ? join(homedir(), path.slice(1)) : path;
}

function findConfigs(dir: string, files: ReadonlyArray<string>): Array<string> {
  return files.flatMap((file) => {
    const path = join(dir, file);
    return existsSync(path) ? [path] : [];
  });
}

function legacyPackageConfig(dir: string): string | null {
  const packageFile = join(dir, PACKAGE_JSON);
  if (!existsSync(packageFile)) {
    return null;
  }
  try {
    const pkg: unknown = JSON.parse(readFileSync(packageFile, 'utf8'));
    return typeof pkg === 'object' && pkg !== null && 'eslintConfig' in pkg && pkg.eslintConfig
      ? packageFile
      : null;
  } catch {
    return null;
  }
}

// 只检测不写文件：目录 -> 形态 -> 备份冲突，任一步阻塞即返回 blocked。
export function validate(options: MigrateOptions = {}): ValidationResult {
  // lang 每次调用都设置：没传设默认值（en），不残留上次调用的语言。
  i18n.lang = options.lang ?? DEFAULT_LANG;
  const dir = resolve(expandHome(options.dir ?? process.cwd()));
  const outDir = resolve(expandHome(options.out ?? dir));
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    return {
      status: STATUS_BLOCKED,
      dir,
      code: BLOCKED_NOT_A_PROJECT,
      message: t('validate.notProject', { dir }),
    };
  }
  const flatFiles = findConfigs(dir, FLAT_FILES);
  const legacyFiles = findConfigs(dir, LEGACY_FILES);
  const pkgLegacy = legacyFiles.length === 0 ? legacyPackageConfig(dir) : null;
  if (pkgLegacy) {
    legacyFiles.push(pkgLegacy);
  }
  if (flatFiles.length > 0 && legacyFiles.length > 0) {
    return {
      status: STATUS_BLOCKED,
      dir,
      code: BLOCKED_CONFLICT,
      message: t('validate.conflict', { flat: flatFiles[0] ?? '', legacy: legacyFiles[0] ?? '' }),
      conflicts: [flatFiles[0] ?? '', legacyFiles[0] ?? ''],
    };
  }
  const kind: ConfigKind | null =
    flatFiles.length > 0 ? KIND_FLAT : legacyFiles.length > 0 ? KIND_LEGACY : null;
  if (!kind) {
    return {
      status: STATUS_BLOCKED,
      dir,
      code: BLOCKED_NO_ESLINT_CONFIG,
      message: t('validate.noConfig', { dir }),
    };
  }
  const files = kind === KIND_FLAT ? flatFiles : legacyFiles;
  const configFile = files[0];
  const warnings: Array<string> = [];
  if (files.length > 1) {
    warnings.push(t('validate.ignored', { used: configFile, ignored: files.slice(1).join(', ') }));
  }
  const outputFile = join(outDir, OUTPUT_FILE);
  const backupFile = existsSync(outputFile) ? `${outputFile}${BACKUP_SUFFIX}` : null;
  if (backupFile && existsSync(backupFile)) {
    return {
      status: STATUS_BLOCKED,
      dir,
      code: BLOCKED_BACKUP_EXISTS,
      message: t('validate.backupExists', { conflicts: backupFile }),
      conflicts: [backupFile],
    };
  }
  return {
    status: STATUS_READY,
    dir,
    outDir,
    plan: { kind, configFile, outputFile, backupFile, warnings },
  };
}
