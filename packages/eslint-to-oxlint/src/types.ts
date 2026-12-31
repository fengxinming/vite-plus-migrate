// 公有类型：对外暴露的全部类型都在这里，index.ts 用 export * 导出。
// 只放类型声明，不放运行时常量（常量在 constants.ts，类型由常量派生）。
import type {
  BLOCKED_CODES,
  CONFIG_KINDS,
  LOG_LEVELS,
  PLUGIN_NAMES,
  RESULT_STATUSES,
  SEVERITIES,
  STATUS_BLOCKED,
  STATUS_READY,
  SUPPORTED_LANGS,
} from './constants.ts';

export type Lang = (typeof SUPPORTED_LANGS)[number];
export type LogLevel = (typeof LOG_LEVELS)[number];
export type ConfigKind = (typeof CONFIG_KINDS)[number];
export type BlockedCode = (typeof BLOCKED_CODES)[number];
export type Severity = (typeof SEVERITIES)[number];
export type PluginName = (typeof PLUGIN_NAMES)[number];

/** 一条规则在生成配置里的值: "error" 或 ["error", ...options] */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | Array<JsonValue>
  | { [key: string]: JsonValue };
export type RuleValue = Severity | [Severity, ...Array<JsonValue>];
export type RuleMap = Record<string, RuleValue>;

export interface OxlintOverride {
  files: Array<string>;
  rules: RuleMap;
}

export interface OxlintConfig {
  $schema?: string;
  plugins?: Array<PluginName>;
  rules?: RuleMap;
  overrides?: Array<OxlintOverride>;
  [key: string]: JsonValue | Array<PluginName> | RuleMap | Array<OxlintOverride> | undefined;
}

export interface MigrateOptions {
  dir?: string;
  out?: string;
  dryRun?: boolean;
  logLevel?: LogLevel;
  reportFile?: boolean | string;
  lang?: Lang;
}

export interface MigrationPlan {
  kind: ConfigKind;
  configFile: string;
  outputFile: string;
  backupFile: string | null;
  warnings: Array<string>;
}

export type ValidationResult =
  | { status: typeof STATUS_READY; dir: string; outDir: string; plan: MigrationPlan }
  | {
      status: typeof STATUS_BLOCKED;
      dir: string;
      code: BlockedCode;
      message: string;
      conflicts?: Array<string>;
    };

export interface MigrateResult {
  status: (typeof RESULT_STATUSES)[number];
  dir: string;
  kind: ConfigKind;
  configFile: string;
  outputFile: string;
  backupFile: string | null;
  reportFile: string | null;
  expandedCount: number;
  migratedCount: number;
  formatCount: number;
  skippedCount: number;
  offCount: number;
  reportText: string;
}

export interface BlockedError extends Error {
  code: BlockedCode;
  conflicts?: Array<string>;
}
