// 公有类型：对外暴露的全部类型都在这里，index.ts 用 export * 导出。
// 只放类型声明，不放运行时常量（常量在 constants.ts，类型由常量派生）。
import type { InternalPlan } from './_types.ts';
import type {
  BLOCKED_CODES,
  CLEANUP_MODES,
  HUSKY_FORMS,
  LINT_STAGED_FORMS,
  LINT_STAGED_RC_JSON,
  LOG_LEVELS,
  RESULT_STATUSES,
  SOURCE_KINDS,
  SOURCE_ROLES,
  STATUS_ALREADY_MIGRATED,
  STATUS_BLOCKED,
  STATUS_READY,
  SUPPORTED_LANGS,
} from './constants.ts';

export type CleanupMode = (typeof CLEANUP_MODES)[number];
export type LogLevel = (typeof LOG_LEVELS)[number];
export type Lang = (typeof SUPPORTED_LANGS)[number];
export type HuskyForm = (typeof HUSKY_FORMS)[number];
export type LintStagedForm = (typeof LINT_STAGED_FORMS)[number];
export type BlockedCode = (typeof BLOCKED_CODES)[number];
export type SourceKind = (typeof SOURCE_KINDS)[number];
export type SourceRole = (typeof SOURCE_ROLES)[number];

export interface MigrateOptions {
  dir?: string;
  cleanup?: CleanupMode;
  force?: boolean;
  dryRun?: boolean;
  logLevel?: LogLevel;
  reportFile?: boolean | string;
  lang?: Lang;
}

export interface MigratedHook {
  name: string;
  source: string;
  lines: Array<string>;
  conversions: Array<{ from: string; to: string }>;
  verbatim: Array<string>;
  removedBoilerplate: Array<string>;
}

export interface SourceFile {
  path: string;
  kind: SourceKind;
  role: SourceRole; // active = 生效形态来源；legacy = 低版本遗留，只清理不迁移钩子
  handled: boolean;
}

export interface MigrationPlan {
  huskyForm: HuskyForm;
  lintStagedForm: LintStagedForm;
  hooks: Array<MigratedHook>;
  lintStagedExtract?: typeof LINT_STAGED_RC_JSON;
  created: Array<string>;
  modified: Array<string>;
  sources: Array<SourceFile>;
  unhandled: Array<string>;
  prepareNote?: string;
  vitePlusPresent: boolean;
  installCommand?: string;
}

export type ValidationResult =
  | {
      status: typeof STATUS_READY;
      dir: string;
      plan: InternalPlan;
      missingChoices: Array<'cleanup'>;
    }
  | { status: typeof STATUS_ALREADY_MIGRATED; dir: string }
  | {
      status: typeof STATUS_BLOCKED;
      dir: string;
      code: BlockedCode;
      message: string;
      installCommand?: string;
      conflicts?: Array<string>;
    };

export interface MigrateResult {
  status: (typeof RESULT_STATUSES)[number];
  dir: string;
  hooks: Array<MigratedHook>;
  verbatimCommands: Array<{ hook: string; command: string }>;
  lintStagedExtracted?: string;
  created: Array<string>;
  modified: Array<string>;
  deleted: Array<string>;
  backups: Array<string>;
  unhandled: Array<string>;
  reportText: string;
  reportFile?: string;
}

export interface BlockedError extends Error {
  code: BlockedCode;
  installCommand?: string;
  conflicts?: Array<string>;
}
