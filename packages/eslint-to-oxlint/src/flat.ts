/**
 * flat.ts — flat config (eslint.config.*) 的迁移路径。
 *
 * 不重写官方已做完的事: 加载目标项目的 eslint.config.* 拿到配置对象
 * (它的 import 从目标项目解析)，直接交给官方 @oxlint/migrate 的 API
 * 生成 oxlint 配置；我们只通过它提供的 reporter 收集跳过的规则和
 * 警告，汇总进我们的迁移报告。
 */
import { pathToFileURL } from 'node:url';
import migrateFlatConfig from '@oxlint/migrate';
import type { FlatResult, MigrateReporter } from './_types.ts';
import { OXLINT_SCHEMA_PATH } from './constants.ts';
import { t } from './i18n.ts';
import { loadOxlintSchema, normalizeValue } from './legacy.ts';
import type { OxlintConfig, RuleMap } from './types.ts';

function createReporter(): MigrateReporter & {
  skipped: FlatResult['skipped'];
  warnings: Array<string>;
} {
  const skipped: FlatResult['skipped'] = {
    nursery: [],
    'type-aware': [],
    'not-implemented': [],
    unsupported: [],
    'js-plugins': [],
  };
  const warnings: Array<string> = [];
  return {
    skipped,
    warnings,
    addWarning(message: string): void {
      warnings.push(message);
    },
    getWarnings(): Array<string> {
      return warnings;
    },
    markSkipped(rule: string, category: keyof FlatResult['skipped']): void {
      if (!skipped[category].includes(rule)) {
        skipped[category].push(rule);
      }
    },
    removeSkipped(rule: string, category: keyof FlatResult['skipped']): void {
      skipped[category] = skipped[category].filter((item) => item !== rule);
    },
    getSkippedRulesByCategory(): FlatResult['skipped'] {
      return skipped;
    },
  };
}

export async function migrateFlat(configFile: string): Promise<FlatResult> {
  let configs: unknown;
  try {
    const loaded: unknown = await import(pathToFileURL(configFile).href);
    configs =
      typeof loaded === 'object' && loaded !== null && 'default' in loaded
        ? (loaded.default ?? loaded)
        : loaded;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const missing = /Cannot find (?:module|package) '([^']+)'/.exec(message)?.[1];
    if (missing) {
      throw new Error(t('flat.missingDep', { file: configFile, missing }), { cause: error });
    }
    throw new Error(
      t('flat.loadFailed', {
        file: configFile,
        detail: message.split('\n').slice(0, 5).join('\n'),
      }),
      { cause: error },
    );
  }

  const reporter = createReporter();
  // 与 vp migrate 的默认一致: 包含 nursery 与类型感知规则
  // oxlint-disable-next-line quality/no-chained-type-assertions, typescript/no-unsafe-type-assertion -- 官方 API 入参/出参类型与运行时配置对象不对齐，边界在此收口
  const config = (await migrateFlatConfig(configs as never, undefined, {
    reporter,
    withNursery: true,
    typeAware: true,
  })) as unknown as OxlintConfig;
  if (!config.$schema) {
    config.$schema = OXLINT_SCHEMA_PATH;
  }
  // 官方 migrate 会把个别 ESLint 选项原样透传 (如 eqeqeq 的 allow-null)，
  // oxlint 解析时直接报错；这里做已知适配，改了什么记进报告警告。
  const schema = loadOxlintSchema();
  const fixRules = (rules: RuleMap | undefined): void => {
    if (!rules) {
      return;
    }
    for (const [name, value] of Object.entries(rules)) {
      const notes: Array<string> = [];
      rules[name] = normalizeValue(name, value, notes, schema.allowedOptionKeys.get(name));
      for (const note of notes) {
        reporter.warnings.push(`${name}: ${note}`);
      }
    }
  };
  fixRules(config.rules);
  for (const override of config.overrides ?? []) {
    fixRules(override.rules);
  }
  return { config, skipped: reporter.skipped, warnings: reporter.warnings };
}

/** 生成配置里的规则总数 (base + overrides) */
export function countConfigRules(config: OxlintConfig): number {
  let count = Object.keys(config.rules ?? {}).length;
  for (const override of config.overrides ?? []) {
    count += Object.keys(override.rules ?? {}).length;
  }
  return count;
}
