// 运行时常量集中定义：状态值、形态名、blocked code、写死的文件名都在这里，
// 改名/改值只动这一处。类型由常量派生（见 types.ts / _types.ts），不在这里放类型。

// 本包支持的语言与默认语言：新增语言时在此追加并补对应 locales 文案表。
// 发 npm 默认英文；用户自己用时传 lang: 'zh-CN'。
export const SUPPORTED_LANGS = ['en', 'zh-CN'] as const;
export const LANG_EN = SUPPORTED_LANGS[0];
export const LANG_ZH_CN = SUPPORTED_LANGS[1];
export const DEFAULT_LANG = LANG_EN;

export const CLEANUP_MODES = ['backup', 'remove'] as const;
export const CLEANUP_BACKUP = CLEANUP_MODES[0];
export const CLEANUP_REMOVE = CLEANUP_MODES[1];

export const LOG_LEVELS = ['silent', 'error', 'warn', 'info', 'debug'] as const;
export const LOG_LEVEL_SILENT = LOG_LEVELS[0];
export const LOG_LEVEL_INFO = LOG_LEVELS[3];

// 'none'：只有 lint-staged 字段、无 husky 时（DESIGN §4 第 4 步允许只抽字段）
// 排列与校验顺序一致：高版本到低版本（DESIGN §4 第 4 步）
export const HUSKY_FORMS = ['husky-dir', 'huskyrc', 'package-json', 'none'] as const;
export const HUSKY_FORM_HUSKY_DIR = HUSKY_FORMS[0];
export const HUSKY_FORM_HUSKYRC = HUSKY_FORMS[1];
export const HUSKY_FORM_PACKAGE_JSON = HUSKY_FORMS[2];
export const HUSKY_FORM_NONE = HUSKY_FORMS[3];

export const LINT_STAGED_FORMS = ['package-json', 'config-file', 'none'] as const;
export const LINT_STAGED_FORM_PACKAGE_JSON = LINT_STAGED_FORMS[0];
export const LINT_STAGED_FORM_CONFIG_FILE = LINT_STAGED_FORMS[1];
export const LINT_STAGED_FORM_NONE = LINT_STAGED_FORMS[2];

export const BLOCKED_CODES = [
  'NOT_A_PROJECT',
  'VITE_PLUS_NOT_INSTALLED',
  'NO_HUSKY_FOUND',
  'CONFLICT',
  'BACKUP_EXISTS',
  'UNSUPPORTED_FORM',
] as const;
export const BLOCKED_NOT_A_PROJECT = BLOCKED_CODES[0];
export const BLOCKED_VITE_PLUS_NOT_INSTALLED = BLOCKED_CODES[1];
export const BLOCKED_NO_HUSKY_FOUND = BLOCKED_CODES[2];
export const BLOCKED_CONFLICT = BLOCKED_CODES[3];
export const BLOCKED_BACKUP_EXISTS = BLOCKED_CODES[4];
export const BLOCKED_UNSUPPORTED_FORM = BLOCKED_CODES[5];

export const VALIDATION_STATUSES = ['ready', 'already-migrated', 'blocked'] as const;
export const STATUS_READY = VALIDATION_STATUSES[0];
export const STATUS_ALREADY_MIGRATED = VALIDATION_STATUSES[1];
export const STATUS_BLOCKED = VALIDATION_STATUSES[2];

export const RESULT_STATUSES = ['migrated', 'already-migrated', 'dry-run'] as const;
export const STATUS_MIGRATED = RESULT_STATUSES[0];
export const STATUS_DRY_RUN = RESULT_STATUSES[2];

export const SOURCE_KINDS = ['husky-dir', 'config-file', 'package-json-field'] as const;
export const SOURCE_KIND_HUSKY_DIR = SOURCE_KINDS[0];
export const SOURCE_KIND_CONFIG_FILE = SOURCE_KINDS[1];
export const SOURCE_KIND_PACKAGE_JSON_FIELD = SOURCE_KINDS[2];

export const SOURCE_ROLES = ['active'] as const;
export const SOURCE_ROLE_ACTIVE = SOURCE_ROLES[0];

// 写死的文件名/目录名
export const PACKAGE_JSON = 'package.json';
export const VITE_HOOKS_DIR = '.vite-hooks';
export const HUSKY_DIR = '.husky';
export const HUSKY_DIR_PATH = '.husky/';
export const HUSKY_BAK = '.husky.bak';
export const HUSKYRC_BAK = '.huskyrc.bak';
export const LINT_STAGED_RC = '.lintstagedrc';
export const LINT_STAGED_RC_JSON = '.lintstagedrc.json';
export const REPORT_FILE_DEFAULT = 'husky-migration-report.md';
export const BACKUP_SUFFIX = '.bak';

// package.json 字段来源标识（sources.path 用）
export const PKG_HUSKY_FIELD = 'package.json#husky';
export const PKG_LINT_STAGED_FIELD = 'package.json#lint-staged';

// 转换目标命令
export const VP_STAGED = 'vp staged';
export const VP_CONFIG = 'vp config';

// huskyrc 形态文件名（含 v1 老形态 husky.config.js，DESIGN §4 第 4 步）
export const HUSKYRC_SUPPORTED = [
  '.huskyrc',
  '.huskyrc.json',
  '.huskyrc.js',
  '.huskyrc.cjs',
  'husky.config.js',
] as const;
export const HUSKYRC_UNSUPPORTED = ['.huskyrc.yml', '.huskyrc.yaml', '.huskyrc.ts'] as const;

// package.json / 配置对象字段名
export const FIELD_HUSKY = 'husky';
export const FIELD_HOOKS = 'hooks';
export const FIELD_LINT_STAGED = 'lint-staged';
export const FIELD_SCRIPTS = 'scripts';
export const FIELD_PREPARE = 'prepare';
export const FIELD_DEPENDENCIES = 'dependencies';
export const FIELD_DEV_DEPENDENCIES = 'devDependencies';
export const FIELD_VITE_PLUS = 'vite-plus';
export const FIELD_VERSION = 'version';

// lockfile 与 vite-plus 安装探测路径、安装命令
export const PNPM_LOCK = 'pnpm-lock.yaml';
export const YARN_LOCK = 'yarn.lock';
export const BUN_LOCK = 'bun.lock';
export const BUN_LOCKB = 'bun.lockb';
export const NODE_MODULES_VITE_PLUS_PACKAGE = 'node_modules/vite-plus/package.json';
export const INSTALL_VITE_PLUS_PNPM = 'pnpm add -D vite-plus';
export const INSTALL_VITE_PLUS_YARN = 'yarn add -D vite-plus';
export const INSTALL_VITE_PLUS_BUN = 'bun add -d vite-plus';
export const INSTALL_VITE_PLUS_NPM = 'npm install -D vite-plus';

// validate 缺失选择与 CLI 备份冲突弹窗选项
export const MISSING_CHOICES = ['cleanup'] as const;
export const MISSING_CLEANUP = MISSING_CHOICES[0];
export const BACKUP_PROMPT_CHOICES = ['clean', 'exit'] as const;
export const BACKUP_PROMPT_CLEAN = BACKUP_PROMPT_CHOICES[0];
export const BACKUP_PROMPT_EXIT = BACKUP_PROMPT_CHOICES[1];

// 外部 lint-staged 文件内容分类（裸 .lintstagedrc 按内容判 JSON / YAML）
export const LINT_STAGED_FILE_KINDS = ['json', 'yaml', 'other'] as const;
export const LINT_STAGED_KIND_JSON = LINT_STAGED_FILE_KINDS[0];
export const LINT_STAGED_KIND_YAML = LINT_STAGED_FILE_KINDS[1];
export const LINT_STAGED_KIND_OTHER = LINT_STAGED_FILE_KINDS[2];

// JS 形态配置扩展名（加载会执行目标项目代码）
export const EXT_JS = '.js';
export const EXT_CJS = '.cjs';

// git 钩子名白名单：.husky/ 里只有这些文件算钩子
export const GIT_HOOK_NAMES = [
  'applypatch-msg',
  'pre-applypatch',
  'post-applypatch',
  'pre-commit',
  'pre-merge-commit',
  'prepare-commit-msg',
  'commit-msg',
  'post-commit',
  'pre-rebase',
  'post-checkout',
  'post-merge',
  'pre-push',
  'pre-auto-gc',
  'post-rewrite',
  'push-to-checkout',
  'proc-receive',
  'post-receive',
  'update',
  'post-update',
  'reference-transaction',
  'fsmonitor-watchman',
  'p4-changelist',
  'p4-prepare-changelist',
  'p4-post-changelist',
  'p4-pre-submit',
  'post-index-change',
  'sendemail-validate',
] as const;
