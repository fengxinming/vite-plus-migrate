// 运行时常量集中定义：状态值、形态名、blocked code、写死的文件名都在这里，
// 改名/改值只动这一处。类型由常量派生（见 types.ts / _types.ts），不在这里放类型。

// 发 npm 默认英文；用户自己用时传 lang: 'zh-CN'。
export const SUPPORTED_LANGS = ['en', 'zh-CN'] as const;
export const LANG_EN = SUPPORTED_LANGS[0];
export const LANG_ZH_CN = SUPPORTED_LANGS[1];
export const DEFAULT_LANG = LANG_EN;

export const LOG_LEVELS = ['silent', 'error', 'warn', 'info', 'debug'] as const;
export const LOG_LEVEL_SILENT = LOG_LEVELS[0];
export const LOG_LEVEL_INFO = LOG_LEVELS[3];

export const CONFIG_KINDS = ['flat', 'legacy'] as const;
export const KIND_FLAT = CONFIG_KINDS[0];
export const KIND_LEGACY = CONFIG_KINDS[1];

export const BLOCKED_CODES = [
  'NOT_A_PROJECT',
  'NO_ESLINT_CONFIG',
  'CONFLICT',
  'BACKUP_EXISTS',
] as const;
export const BLOCKED_NOT_A_PROJECT = BLOCKED_CODES[0];
export const BLOCKED_NO_ESLINT_CONFIG = BLOCKED_CODES[1];
export const BLOCKED_CONFLICT = BLOCKED_CODES[2];
export const BLOCKED_BACKUP_EXISTS = BLOCKED_CODES[3];

export const VALIDATION_STATUSES = ['ready', 'blocked'] as const;
export const STATUS_READY = VALIDATION_STATUSES[0];
export const STATUS_BLOCKED = VALIDATION_STATUSES[1];

export const RESULT_STATUSES = ['migrated', 'dry-run'] as const;
export const STATUS_MIGRATED = RESULT_STATUSES[0];
export const STATUS_DRY_RUN = RESULT_STATUSES[1];

export const SEVERITIES = ['off', 'warn', 'error'] as const;
export const SEVERITY_OFF = SEVERITIES[0];
export const SEVERITY_WARN = SEVERITIES[1];
export const SEVERITY_ERROR = SEVERITIES[2];

export const SCOPE_NAMES = ['js', 'ts'] as const;
export const SCOPE_JS = SCOPE_NAMES[0];
export const SCOPE_TS = SCOPE_NAMES[1];

export const SKIPPED_CATEGORIES = [
  'nursery',
  'type-aware',
  'not-implemented',
  'unsupported',
  'js-plugins',
] as const;

export const PLUGIN_NAMES = [
  'unicorn',
  'typescript',
  'oxc',
  'react',
  'react-perf',
  'nextjs',
  'import',
  'jsdoc',
  'jest',
  'vitest',
  'jsx-a11y',
  'node',
  'promise',
  'vue',
] as const;

// 写死的文件名
export const PACKAGE_JSON = 'package.json';
export const OUTPUT_FILE = '.oxlintrc.json';
export const REPORT_FILE_DEFAULT = 'oxlint-migration-report.md';
export const BACKUP_SUFFIX = '.bak';
export const OXLINT_SCHEMA_PATH = './node_modules/oxlint/configuration_schema.json';

// 配置形态检测文件名，按 ESLint 官方查找优先级排序
export const FLAT_FILES = [
  'eslint.config.js',
  'eslint.config.mjs',
  'eslint.config.cjs',
  'eslint.config.ts',
  'eslint.config.mts',
  'eslint.config.cts',
] as const;
export const LEGACY_FILES = [
  '.eslintrc.js',
  '.eslintrc.cjs',
  '.eslintrc.json',
  '.eslintrc.yaml',
  '.eslintrc.yml',
  '.eslintrc',
] as const;
