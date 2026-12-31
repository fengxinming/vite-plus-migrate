// 私有类型：只在本包内部使用，不对外导出。只放类型声明。
import type { SCOPE_NAMES, SKIPPED_CATEGORIES } from './constants.ts';
import type { Lang, LogLevel, OxlintConfig, RuleMap, RuleValue } from './types.ts';

export type ScopeName = (typeof SCOPE_NAMES)[number];
export type SkippedCategory = (typeof SKIPPED_CATEGORIES)[number];

export interface ResolvedOptions {
  dir: string;
  outDir: string;
  dryRun: boolean;
  logLevel: LogLevel;
  reportFile: string | false;
  lang: Lang;
}

export interface CliFlags {
  out?: string;
  dryRun?: boolean;
  yes?: boolean;
  logLevel?: string;
  silent?: boolean;
  reportFile?: boolean | string;
  lang?: string;
}

export interface ClassifiedRule {
  original: string;
  target?: string;
  value?: RuleValue;
  scopes: Array<ScopeName>;
  notes: Array<string>;
}

export interface ScopeResult {
  scope: ScopeName;
  expandedCount: number;
  mapped: RuleMap;
  mappedFrom: Map<string, ClassifiedRule>;
  format: Array<ClassifiedRule>;
  unsupported: Array<ClassifiedRule>;
  off: Array<ClassifiedRule>;
  deduped: Array<ClassifiedRule>;
}

export interface OxlintSchemaInfo {
  rules: Set<string>;
  allowedOptionKeys: Map<string, Set<string>>;
}

// ESLint 展开配置是外部运行时对象，规则值可含 RegExp/函数，故用 unknown 承接后逐条规范化。
export interface LegacyExpandedConfig {
  // oxlint-disable-next-line quality/no-unsafe-dictionary-type -- 外部展开配置，值在 classifyScope 逐条校验规范化
  rules?: Record<string, unknown>;
}

export interface LegacyESLintInstance {
  calculateConfigForFile(filePath: string): Promise<LegacyExpandedConfig>;
}

export interface LegacyESLintConstructor {
  new (options: { cwd: string; useEslintrc: boolean }): LegacyESLintInstance;
}

export interface MigrateReporter {
  addWarning(message: string): void;
  getWarnings(): Array<string>;
  markSkipped(rule: string, category: SkippedCategory): void;
  removeSkipped(rule: string, category: SkippedCategory): void;
  getSkippedRulesByCategory(): Record<SkippedCategory, Array<string>>;
}

export interface FlatResult {
  config: OxlintConfig;
  skipped: Record<SkippedCategory, Array<string>>;
  warnings: Array<string>;
}

export interface LegacyScopes {
  js: ScopeResult;
  ts: ScopeResult | null;
  warnings: Array<string>;
}

export interface ReportData {
  kind: string;
  configFile: string;
  outputFile: string;
  backupFile: string | null;
  summary: Array<string>;
  sections: Array<{ title: string; lines: Array<string> }>;
}
