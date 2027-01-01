// 私有类型：内部使用、不对外暴露的全部类型都在这里（下划线 = 私有）。
// 只放类型声明，不放运行时常量。
import type { STATUS_DRY_RUN, STATUS_MIGRATED } from './constants.ts';
import type {
  CleanupMode,
  HuskyForm,
  Lang,
  LogLevel,
  MigratedHook,
  MigrationPlan,
  SourceFile,
} from './types.ts';

// 有效 husky 形态候选（至少 1 个可迁移钩子，DESIGN §4 第 4 步）。
// 恰好 1 个候选才生效；多于 1 个判 CONFLICT 阻塞，不处置任何一个。
export interface HuskyCandidate {
  form: HuskyForm;
  hooks: Array<MigratedHook>;
  handled: boolean;
  unhandled: Array<string>;
  source: SourceFile;
}

// 外部 JSON 值（package.json / husky 配置）的运行时形态；解析后先用 isRecord 收窄再访问。
// JsonObject 用 interface 自引用（type + Record 形式会被 TS 判成循环引用）。
export type JsonValue = string | number | boolean | null | JsonObject | Array<JsonValue>;
export interface JsonObject {
  [key: string]: JsonValue;
}

// 定死参数：validate/弹窗/默认值补齐后交给 execute 的完整形态。
export interface ResolvedOptions {
  dir: string;
  cleanup: CleanupMode;
  force: boolean;
  dryRun: boolean;
  logLevel: LogLevel;
  reportFile: string | false;
  lang: Lang;
}

// 内部计划：在公开计划上附执行所需的内容，保证确认的计划与执行的计划同一份。
export interface InternalPlan extends MigrationPlan {
  packageJson: JsonObject;
  packageJsonRaw: string;
  huskyFieldValue?: unknown;
  lintStagedFieldValue?: unknown;
  externalLintStagedFiles: Array<string>;
  // 有读不懂/无效的 husky 配置残留时保留 devDependencies.husky（DESIGN §6.1）
  keepHuskyDependency: boolean;
}

export interface CliFlags {
  cleanup?: string;
  force?: boolean;
  dryRun?: boolean;
  yes?: boolean;
  logLevel?: string;
  silent?: boolean;
  reportFile?: boolean | string;
  lang?: string;
}

export interface HooksRead {
  hooks: Record<string, string>;
  invalid: Array<string>;
}

export interface HuskyrcRead extends HooksRead {
  file: string;
  parseError?: string;
  executedCode: boolean;
}

export interface HuskyDirRead {
  hooks: Record<string, string>;
  nonHookFiles: Array<string>;
}

export interface SegmentResult {
  line: string;
  converted: boolean;
  droppedArgs?: string;
}

export interface ConvertResult {
  hook: MigratedHook;
  unhandled: Array<string>;
}

export interface ExecutionOutcome {
  status: typeof STATUS_MIGRATED | typeof STATUS_DRY_RUN;
  created: Array<string>;
  modified: Array<string>;
  deleted: Array<string>;
  backups: Array<string>;
}
