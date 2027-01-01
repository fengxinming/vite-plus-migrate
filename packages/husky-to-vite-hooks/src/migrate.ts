import { join, resolve } from 'node:path';
import type { ResolvedOptions } from './_types.ts';
import {
  CLEANUP_BACKUP,
  DEFAULT_LANG,
  LOG_LEVEL_SILENT,
  REPORT_FILE_DEFAULT,
  STATUS_ALREADY_MIGRATED,
  STATUS_BLOCKED,
  STATUS_DRY_RUN,
} from './constants.ts';
import { execute } from './execute.ts';
import { i18n, t } from './i18n.ts';
import { buildReport } from './report.ts';
import type { BlockedError, LogLevel, MigrateOptions, MigrateResult } from './types.ts';
import { getInternalPlan, validate } from './validate.ts';

export function resolveReportFile(
  dir: string,
  reportFile: boolean | string | undefined,
): string | false {
  if (reportFile === undefined || reportFile === false) {
    return false;
  }
  if (reportFile === true) {
    return join(dir, REPORT_FILE_DEFAULT);
  }
  return resolve(reportFile);
}

export function resolveOptions(
  options: MigrateOptions,
  defaults: { logLevel: LogLevel; reportFile: boolean | string | undefined },
): ResolvedOptions {
  const dir = resolve(options.dir ?? process.cwd());
  return {
    dir,
    cleanup: options.cleanup ?? CLEANUP_BACKUP,
    force: options.force ?? false,
    dryRun: options.dryRun ?? false,
    logLevel: options.logLevel ?? defaults.logLevel,
    reportFile: resolveReportFile(dir, options.reportFile ?? defaults.reportFile),
    lang: options.lang ?? DEFAULT_LANG,
  };
}

// API 形式调用：不弹窗，没传的字段用默认值补齐。
export async function migrate(options: MigrateOptions = {}): Promise<MigrateResult> {
  const resolved = resolveOptions(options, { logLevel: LOG_LEVEL_SILENT, reportFile: undefined });
  // lang 每次调用都设置（没传为默认 en），与 resolved.lang 一致。
  i18n.lang = resolved.lang;
  const validation = await validate({
    ...options,
    cleanup: resolved.cleanup,
    lang: resolved.lang,
  });

  if (validation.status === STATUS_ALREADY_MIGRATED) {
    return {
      status: STATUS_ALREADY_MIGRATED,
      dir: validation.dir,
      hooks: [],
      verbatimCommands: [],
      created: [],
      modified: [],
      deleted: [],
      backups: [],
      unhandled: [],
      reportText: t('migrate.alreadyMigratedReport', { dir: validation.dir }),
    };
  }
  if (validation.status === STATUS_BLOCKED) {
    const error: BlockedError = Object.assign(new Error(validation.message), {
      code: validation.code,
      installCommand: validation.installCommand,
      conflicts: validation.conflicts,
    });
    throw error;
  }
  if (resolved.dryRun) {
    const plan = validation.plan;
    // 报告需要内部计划的 externalLintStagedFiles；公开 plan 不带内部字段。
    const internalPlan = getInternalPlan(validation);
    if (!internalPlan) {
      throw new TypeError(t('execute.notReady', { status: validation.status }));
    }
    return {
      status: STATUS_DRY_RUN,
      dir: validation.dir,
      hooks: plan.hooks,
      verbatimCommands: plan.hooks.flatMap((hook) =>
        hook.verbatim.map((command) => ({ hook: hook.name, command })),
      ),
      created: [],
      modified: [],
      deleted: [],
      backups: [],
      unhandled: plan.unhandled,
      reportText: buildReport(validation.dir, internalPlan, resolved, {
        status: STATUS_DRY_RUN,
        created: plan.created,
        modified: plan.modified,
        deleted: [],
        backups: [],
      }),
    };
  }
  return execute(validation, resolved);
}
