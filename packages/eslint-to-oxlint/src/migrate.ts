import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { ClassifiedRule, ReportData, ResolvedOptions, ScopeName } from './_types.ts';
import {
  DEFAULT_LANG,
  KIND_FLAT,
  LOG_LEVEL_SILENT,
  REPORT_FILE_DEFAULT,
  STATUS_BLOCKED,
  STATUS_DRY_RUN,
  STATUS_MIGRATED,
} from './constants.ts';
import { countConfigRules, migrateFlat } from './flat.ts';
import { i18n, t } from './i18n.ts';
import {
  buildLegacyConfig,
  loadLegacyScopes,
  loadOxlintSchema,
  mergeClassified,
} from './legacy.ts';
import { FORMAT_HINTS } from './mapping.ts';
import { buildReport } from './report.ts';
import type {
  BlockedError,
  LogLevel,
  MigrateOptions,
  MigrateResult,
  OxlintConfig,
} from './types.ts';
import { expandHome, validate } from './validate.ts';

export function resolveReportFile(
  outDir: string,
  reportFile: boolean | string | undefined,
): string | false {
  if (reportFile === undefined || reportFile === false) {
    return false;
  }
  if (reportFile === true) {
    return join(outDir, REPORT_FILE_DEFAULT);
  }
  return resolve(expandHome(reportFile));
}

export function resolveOptions(
  options: MigrateOptions,
  defaults: { logLevel: LogLevel; reportFile: boolean | string | undefined },
  dir: string,
  outDir: string,
): ResolvedOptions {
  return {
    dir,
    outDir,
    dryRun: options.dryRun ?? false,
    logLevel: options.logLevel ?? defaults.logLevel,
    reportFile: resolveReportFile(outDir, options.reportFile ?? defaults.reportFile),
    lang: options.lang ?? DEFAULT_LANG,
  };
}

function scopeLabel(scopes: Array<ScopeName>): string {
  return scopes.length === 2 ? 'js+ts' : scopes[0];
}

function ruleLines(records: Array<ClassifiedRule>, withHint = false): Array<string> {
  return records.map((record) => {
    const notes = [...record.notes];
    if (withHint) {
      notes.push(FORMAT_HINTS[record.original] ?? t('legacy.formatHintDefault'));
    }
    const suffix = notes.length > 0 ? ` — ${notes.join('；')}` : '';
    return `- \`${record.original}\` (${scopeLabel(record.scopes)})${suffix}`;
  });
}

// API 形式调用：不弹窗，没传的字段用默认值补齐。logLevel 只定义不判断。
export async function migrate(options: MigrateOptions = {}): Promise<MigrateResult> {
  if (options.lang) {
    i18n.lang = options.lang;
  }
  const validation = validate(options);
  if (validation.status === STATUS_BLOCKED) {
    const error: BlockedError = Object.assign(new Error(validation.message), {
      code: validation.code,
      conflicts: validation.conflicts,
    });
    throw error;
  }
  const resolved = resolveOptions(
    options,
    { logLevel: LOG_LEVEL_SILENT, reportFile: undefined },
    validation.dir,
    validation.outDir,
  );
  const { plan } = validation;

  let config: OxlintConfig;
  let expandedCount: number;
  let migratedCount: number;
  let formatCount = 0;
  let skippedCount: number;
  let offCount = 0;
  const summary: Array<string> = [];
  const sections: ReportData['sections'] = [];

  if (plan.kind === KIND_FLAT) {
    const flat = await migrateFlat(plan.configFile);
    config = flat.config;
    migratedCount = countConfigRules(config);
    const skippedEntries = Object.entries(flat.skipped).filter(([, rules]) => rules.length > 0);
    skippedCount = skippedEntries.reduce((sum, [, rules]) => sum + rules.length, 0);
    expandedCount = migratedCount + skippedCount;
    summary.push(
      t('report.flatMigrated', { count: migratedCount }),
      t('report.flatSkipped', { count: skippedCount }),
    );
    for (const [category, rules] of skippedEntries) {
      sections.push({
        title: t('report.sectionSkipped', { category, count: rules.length }),
        lines: rules.sort().map((rule) => `- \`${rule}\``),
      });
    }
    const warnings = [...plan.warnings, ...flat.warnings];
    if (warnings.length > 0) {
      sections.push({
        title: t('report.sectionWarnings'),
        lines: warnings.map((warning) => `- ${warning}`),
      });
    }
  } else {
    const schema = loadOxlintSchema();
    const { js, ts, warnings } = await loadLegacyScopes(validation.dir, schema);
    config = buildLegacyConfig(js, ts);
    const format = mergeClassified(js, ts, (result) => result.format);
    const unsupported = mergeClassified(js, ts, (result) => result.unsupported);
    const off = mergeClassified(js, ts, (result) => result.off);
    const deduped = mergeClassified(js, ts, (result) => result.deduped);
    const noted = mergeClassified(js, ts, (result) => [...result.mappedFrom.values()]).filter(
      (record) => record.notes.length > 0,
    );
    const expandedNames = new Set<string>();
    const uniqueTargets = new Set<string>();
    for (const result of [js, ts]) {
      if (!result) {
        continue;
      }
      for (const record of [
        ...result.format,
        ...result.unsupported,
        ...result.off,
        ...result.mappedFrom.values(),
      ]) {
        expandedNames.add(record.original);
      }
      for (const target of result.mappedFrom.keys()) {
        uniqueTargets.add(target);
      }
    }
    expandedCount = expandedNames.size;
    migratedCount = uniqueTargets.size;
    formatCount = format.length;
    skippedCount = unsupported.length;
    offCount = off.length;
    const baseCount = Object.keys(config.rules ?? {}).length;
    summary.push(
      t('report.legacyExpanded', { count: expandedCount }),
      t('report.legacyMigrated', {
        count: migratedCount,
        base: baseCount,
        overrides: countConfigRules(config) - baseCount,
      }),
      t('report.legacyFormat', { count: formatCount }),
      t('report.legacyUnsupported', { count: skippedCount }),
      t('report.legacyOff', { count: offCount }),
    );
    sections.push(
      { title: t('report.sectionFormat', { count: formatCount }), lines: ruleLines(format, true) },
      {
        title: t('report.sectionUnsupported', { count: skippedCount }),
        lines: ruleLines(unsupported),
      },
      { title: t('report.sectionOff', { count: offCount }), lines: ruleLines(off) },
      { title: t('report.sectionDeduped'), lines: ruleLines(deduped) },
      {
        title: t('report.sectionNoted'),
        lines: noted.map(
          (record) =>
            `- \`${record.original}\` -> \`${record.target}\` (${scopeLabel(record.scopes)}) — ${record.notes.join('；')}`,
        ),
      },
    );
    const allWarnings = [...plan.warnings, ...warnings];
    if (allWarnings.length > 0) {
      sections.push({
        title: t('report.sectionWarning'),
        lines: allWarnings.map((warning) => `- ${warning}`),
      });
    }
  }

  const reportText = buildReport({
    kind: plan.kind,
    configFile: plan.configFile,
    outputFile: plan.outputFile,
    backupFile: plan.backupFile,
    summary,
    sections,
  });

  let reportFile: string | null = null;
  if (!resolved.dryRun) {
    mkdirSync(resolved.outDir, { recursive: true });
    if (plan.backupFile) {
      copyFileSync(plan.outputFile, plan.backupFile);
    }
    writeFileSync(plan.outputFile, `${JSON.stringify(config, null, 2)}\n`);
    if (resolved.reportFile) {
      reportFile = resolved.reportFile;
      mkdirSync(dirname(reportFile), { recursive: true });
      writeFileSync(reportFile, reportText);
    }
  }

  return {
    status: resolved.dryRun ? STATUS_DRY_RUN : STATUS_MIGRATED,
    dir: validation.dir,
    kind: plan.kind,
    configFile: plan.configFile,
    outputFile: plan.outputFile,
    backupFile: plan.backupFile,
    reportFile,
    expandedCount,
    migratedCount,
    formatCount,
    skippedCount,
    offCount,
    reportText,
  };
}
