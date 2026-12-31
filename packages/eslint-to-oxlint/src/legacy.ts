/**
 * legacy.ts — 老式 .eslintrc 的迁移路径。
 *
 * 展开 extends 不自己写: 调 ESLint 官方 Node API
 * (eslint/use-at-your-own-risk 的 LegacyESLint.calculateConfigForFile)，
 * 它内部顺着 extends 找共享包、合并 overrides，返回展开完的运行时
 * 配置对象。共享包/插件从目标项目目录解析 (cwd 指向目标项目)，
 * 所以老项目装了什么就用什么；没装则报错说清缺什么。
 *
 * 拿到展开的规则表后，跟 mapping.ts 的映射表逐条匹配:
 * 能映射的写进 .oxlintrc.json，格式类/不支持/off 进报告。
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import {
  DEFAULT_PLUGINS,
  FORMAT_RULES,
  KNOWN_MAP,
  KNOWN_UNSUPPORTED,
  NURSERY_RULES,
  OXLINT_PLUGINS,
  PLUGIN_PREFIX_MAP,
  TYPE_AWARE_RULES,
} from './mapping.ts';
import type {
  ClassifiedRule,
  LegacyESLintConstructor,
  LegacyScopes,
  OxlintSchemaInfo,
  ScopeName,
  ScopeResult,
} from './_types.ts';
import {
  OXLINT_SCHEMA_PATH,
  SCOPE_JS,
  SCOPE_TS,
  SEVERITY_ERROR,
  SEVERITY_OFF,
  SEVERITY_WARN,
} from './constants.ts';
import { t } from './i18n.ts';
import type { JsonValue, OxlintConfig, PluginName, RuleMap, RuleValue, Severity } from './types.ts';

const FORMAT_SET = new Set(FORMAT_RULES);
const UNSUPPORTED_SET = new Set(KNOWN_UNSUPPORTED);
const NURSERY_SET = new Set(NURSERY_RULES);
const TYPE_AWARE_SET = new Set(TYPE_AWARE_RULES);

/** 从本包依赖的 oxlint 里读官方规则清单 (configuration_schema.json) */
export function loadOxlintSchema(): OxlintSchemaInfo {
  const require = createRequire(import.meta.url);
  const schemaFile = join(
    dirname(require.resolve('oxlint/package.json')),
    'configuration_schema.json',
  );
  const schema: unknown = JSON.parse(readFileSync(schemaFile, 'utf8'));
  const definitions = isRecord(schema) && isRecord(schema.definitions) ? schema.definitions : {};
  const dummy = definitions.DummyRuleMap;
  const properties = isRecord(dummy) && isRecord(dummy.properties) ? dummy.properties : {};
  return {
    rules: new Set(Object.keys(properties)),
    allowedOptionKeys: extractAllowedOptionKeys(properties, definitions),
  };
}

/** 每条规则认的选项键: 生成配置时删掉 oxlint 不认的键，否则它直接解析失败 */
type JsonRecord = { [key: string]: JsonValue };

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function extractAllowedOptionKeys(
  properties: JsonRecord,
  definitions: JsonRecord,
): Map<string, Set<string>> {
  const result = new Map<string, Set<string>>();
  for (const [rule, ruleSchema] of Object.entries(properties)) {
    const anyOf = isRecord(ruleSchema) ? ruleSchema.anyOf : undefined;
    if (!Array.isArray(anyOf)) {
      continue;
    }
    for (const variant of anyOf) {
      const items = isRecord(variant) ? variant.items : undefined;
      if (!Array.isArray(items) || items.length < 2) {
        continue;
      }
      let optionSchema: JsonValue | undefined = items[1];
      const ref = isRecord(optionSchema) ? optionSchema.$ref : undefined;
      if (typeof ref === 'string' && ref.startsWith('#/definitions/')) {
        optionSchema = definitions[ref.slice('#/definitions/'.length)];
      }
      const optionProps = isRecord(optionSchema) ? optionSchema.properties : undefined;
      if (isRecord(optionProps)) {
        result.set(rule, new Set(Object.keys(optionProps)));
      }
      break;
    }
  }
  return result;
}

/**
 * 用 ESLint 内部加载机制展开 legacy 配置。
 * .js / .ts 各探一份 (overrides 按文件类型不同)，ts 探不到时降级为只有 js 并警告。
 */
export async function loadLegacyScopes(
  dir: string,
  schema: OxlintSchemaInfo,
): Promise<LegacyScopes> {
  // oxlint-disable-next-line quality/no-chained-type-assertions, typescript/no-unsafe-type-assertion -- eslint 内部 API 无类型声明，结构类型在 _types.ts 定义
  const eslintModule = (await import('eslint/use-at-your-own-risk')) as unknown as {
    LegacyESLint: LegacyESLintConstructor;
  };
  const eslint = new eslintModule.LegacyESLint({ cwd: dir, useEslintrc: true });
  const warnings: Array<string> = [];

  const loadScope = async (scope: ScopeName): Promise<ScopeResult> => {
    const probe = join(dir, `eslint-to-oxlint-probe.${scope}`);
    const config = await eslint.calculateConfigForFile(probe);
    return classifyScope(scope, config.rules ?? {}, schema);
  };

  let js: ScopeResult;
  try {
    js = await loadScope(SCOPE_JS);
  } catch (error) {
    throw new Error(explainLegacyFailure(error, dir), { cause: error });
  }
  let ts: ScopeResult | null = null;
  try {
    ts = await loadScope(SCOPE_TS);
  } catch (error) {
    warnings.push(t('legacy.tsDegraded', { detail: firstLine(error) }));
  }
  return { js, ts, warnings };
}

function firstLine(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.split('\n')[0] ?? message;
}

/** 把 ESLint 加载失败翻译成人话: 缺什么包、怎么补 */
function explainLegacyFailure(error: unknown, dir: string): string {
  const message = error instanceof Error ? error.message : String(error);
  const missing =
    /Cannot find module '([^']+)'/.exec(message)?.[1] ??
    /Failed to load (?:config|parser|plugin) "([^"]+)"/.exec(message)?.[1] ??
    /ESLint couldn't find (?:the plugin|the config) "([^"]+)"/.exec(message)?.[1];
  if (missing) {
    // extends 里的 "airbnb-base" 对应包名 eslint-config-airbnb-base
    const installName =
      missing.startsWith('@') || missing.startsWith('eslint-')
        ? missing
        : `eslint-config-${missing}`;
    return t('legacy.missingDep', { missing, dir, installName });
  }
  return t('legacy.expandFailed', { dir, detail: message.split('\n').slice(0, 5).join('\n') });
}

// ---------- 规则分类与映射 ----------

function normalizeSeverity(raw: unknown): Severity {
  if (raw === 0 || raw === 'off') {
    return SEVERITY_OFF;
  }
  if (raw === 1 || raw === 'warn') {
    return SEVERITY_WARN;
  }
  return SEVERITY_ERROR;
}

/** 选项深拷贝成 JSON 安全值；RegExp/函数等转字符串并记备注 */
function sanitizeOption(value: unknown, notes: Array<string>): JsonValue {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return value;
  }
  if (Object.prototype.toString.call(value) === '[object RegExp]') {
    notes.push(t('legacy.regexNote'));
    return String(value).slice(1, String(value).lastIndexOf('/'));
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeOption(item, notes));
  }
  if (typeof value === 'object') {
    const out: { [key: string]: JsonValue } = {};
    for (const [key, item] of Object.entries(value)) {
      if (item !== undefined) {
        out[key] = sanitizeOption(item, notes);
      }
    }
    return out;
  }
  notes.push(t('legacy.nonJsonNote', { type: typeof value }));
  return String(value);
}

/** 规范化规则值 + 已知选项适配 (eqeqeq allow-null、"∞"、schema 不认的键) */
export function normalizeValue(
  target: string,
  raw: unknown,
  notes: Array<string>,
  allowedKeys?: Set<string>,
): RuleValue {
  const parts = Array.isArray(raw) ? raw : [raw];
  const severity = normalizeSeverity(parts[0]);
  let options = parts.slice(1).map((option) => sanitizeOption(option, notes));
  if (target === 'eqeqeq' && options[0] === 'allow-null') {
    options = ['always', { null: 'ignore' }];
    notes.push(t('legacy.eqeqeqNote'));
  }
  const stripInfinity = (value: JsonValue): JsonValue => {
    if (Array.isArray(value)) {
      return value.map(stripInfinity);
    }
    if (value && typeof value === 'object') {
      const out: { [key: string]: JsonValue } = {};
      for (const [key, item] of Object.entries(value)) {
        if (item === '∞') {
          notes.push(t('legacy.infinityNote', { key }));
          continue;
        }
        out[key] = stripInfinity(item);
      }
      return out;
    }
    return value;
  };
  options = options.map(stripInfinity);
  if (
    allowedKeys &&
    options.length === 1 &&
    options[0] &&
    typeof options[0] === 'object' &&
    !Array.isArray(options[0])
  ) {
    const optionObject = options[0];
    for (const key of Object.keys(optionObject)) {
      if (!allowedKeys.has(key)) {
        notes.push(t('legacy.unknownKeyNote', { key }));
        delete optionObject[key];
      }
    }
    if (Object.keys(optionObject).length === 0) {
      options = [];
    }
  }
  return options.length > 0 ? [severity, ...options] : severity;
}

/** 拆规则名的插件前缀: react/jsx-key -> react；@typescript-eslint/no-x -> @typescript-eslint */
export function splitRuleName(name: string): { prefix: string; rest: string } | null {
  if (name.startsWith('@')) {
    const parts = name.split('/');
    return parts.length >= 3
      ? { prefix: `${parts[0]}/${parts[1]}`, rest: parts.slice(2).join('/') }
      : null;
  }
  const slash = name.indexOf('/');
  return slash > 0 ? { prefix: name.slice(0, slash), rest: name.slice(slash + 1) } : null;
}

/** ESLint 规则名 -> Oxlint 候选规则名 (是否真支持再查官方 schema) */
function candidateName(name: string): string {
  const known = KNOWN_MAP[name];
  if (known) {
    return known;
  }
  const split = splitRuleName(name);
  if (!split) {
    return name;
  }
  if (split.prefix === '@babel') {
    return split.rest;
  }
  const plugin = PLUGIN_PREFIX_MAP[split.prefix];
  return plugin ? `${plugin}/${split.rest}` : name;
}

function classifyScope(
  scope: ScopeName,
  // oxlint-disable-next-line quality/no-unsafe-dictionary-type -- ESLint 展开规则表，值逐条规范化
  rules: Record<string, unknown>,
  schema: OxlintSchemaInfo,
): ScopeResult {
  const result: ScopeResult = {
    scope,
    expandedCount: Object.keys(rules).length,
    mapped: {},
    mappedFrom: new Map(),
    format: [],
    unsupported: [],
    off: [],
    deduped: [],
  };
  for (const [name, raw] of Object.entries(rules)) {
    const parts = Array.isArray(raw) ? raw : [raw];
    const record: ClassifiedRule = { original: name, scopes: [scope], notes: [] };
    if (normalizeSeverity(parts[0]) === SEVERITY_OFF) {
      result.off.push(record);
      continue;
    }
    if (FORMAT_SET.has(name) || name.startsWith('@stylistic/')) {
      result.format.push(record);
      continue;
    }
    const target = candidateName(name);
    if (!schema.rules.has(target)) {
      if (UNSUPPORTED_SET.has(name)) {
        record.notes.push(t('legacy.knownUnsupported'));
      }
      result.unsupported.push(record);
      continue;
    }
    const notes: Array<string> = [];
    const value = normalizeValue(target, raw, notes, schema.allowedOptionKeys.get(target));
    record.target = target;
    record.value = value;
    record.notes.push(...notes);
    if (NURSERY_SET.has(target)) {
      record.notes.push(t('legacy.nurseryNote'));
    }
    if (TYPE_AWARE_SET.has(target)) {
      record.notes.push(t('legacy.typeAwareNote'));
    }
    const existing = result.mappedFrom.get(target);
    if (existing) {
      // 同名去重: 插件版优先于 core 版 (如 @typescript-eslint/no-unused-vars 覆盖 core)
      if (!existing.original.includes('/') && name.includes('/')) {
        existing.notes.push(t('legacy.dedupedBy', { name }));
        result.deduped.push(existing);
        result.mapped[target] = value;
        result.mappedFrom.set(target, record);
      } else {
        record.notes.push(t('legacy.dedupedWith', { name: existing.original, target }));
        result.deduped.push(record);
      }
      continue;
    }
    result.mapped[target] = value;
    result.mappedFrom.set(target, record);
  }
  return result;
}

// ---------- 生成配置 ----------

function sortRuleMap(rules: RuleMap): RuleMap {
  const sorted: RuleMap = {};
  for (const key of Object.keys(rules).sort()) {
    sorted[key] = rules[key];
  }
  return sorted;
}

/** js 为 base，ts 差异生成 overrides；plugins 跟规则前缀走并带默认集 */
export function buildLegacyConfig(js: ScopeResult, ts: ScopeResult | null): OxlintConfig {
  const plugins = new Set<PluginName>(DEFAULT_PLUGINS);
  for (const scope of [js, ts]) {
    if (!scope) {
      continue;
    }
    for (const name of Object.keys(scope.mapped)) {
      const split = splitRuleName(name);
      const plugin = OXLINT_PLUGINS.find((name) => name === split?.prefix);
      if (plugin) {
        plugins.add(plugin);
      }
    }
  }
  const config: OxlintConfig = {
    $schema: OXLINT_SCHEMA_PATH,
    plugins: OXLINT_PLUGINS.filter((plugin) => plugins.has(plugin)),
    rules: sortRuleMap(js.mapped),
  };
  if (ts) {
    const overrideRules: RuleMap = {};
    for (const [name, value] of Object.entries(ts.mapped)) {
      if (JSON.stringify(js.mapped[name]) !== JSON.stringify(value)) {
        overrideRules[name] = value;
      }
    }
    for (const name of Object.keys(js.mapped)) {
      if (!(name in ts.mapped)) {
        overrideRules[name] = SEVERITY_OFF;
      }
    }
    if (Object.keys(overrideRules).length > 0) {
      config.overrides = [
        {
          files: ['**/*.ts', '**/*.tsx', '**/*.mts', '**/*.cts'],
          rules: sortRuleMap(overrideRules),
        },
      ];
    }
  }
  return config;
}

/** 两个范围的分类清单按原规则名合并 (报告用) */
export function mergeClassified(
  js: ScopeResult,
  ts: ScopeResult | null,
  pick: (result: ScopeResult) => Array<ClassifiedRule>,
): Array<ClassifiedRule> {
  const byName = new Map<string, ClassifiedRule>();
  for (const result of [js, ts]) {
    if (!result) {
      continue;
    }
    for (const record of pick(result)) {
      const existing = byName.get(record.original);
      if (existing) {
        if (!existing.scopes.includes(record.scopes[0])) {
          existing.scopes.push(record.scopes[0]);
        }
        for (const note of record.notes) {
          if (!existing.notes.includes(note)) {
            existing.notes.push(note);
          }
        }
      } else {
        byName.set(record.original, {
          ...record,
          scopes: [...record.scopes],
          notes: [...record.notes],
        });
      }
    }
  }
  return [...byName.values()].sort((a, b) => a.original.localeCompare(b.original));
}
