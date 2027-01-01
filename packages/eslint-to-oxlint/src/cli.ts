#!/usr/bin/env node
// oxlint-disable no-console -- CLI 摘要打印集中在本文件
import { cancel, confirm, isCancel, select } from '@clack/prompts';
import { cac } from 'cac';
import { rmSync } from 'node:fs';
import type { CliFlags } from './_types.ts';
import {
  BLOCKED_BACKUP_EXISTS,
  DEFAULT_LANG,
  LOG_LEVELS,
  LOG_LEVEL_INFO,
  LOG_LEVEL_SILENT,
  STATUS_BLOCKED,
  STATUS_DRY_RUN,
  SUPPORTED_LANGS,
} from './constants.ts';
import { i18n, t } from './i18n.ts';
import { migrate } from './migrate.ts';
import type { MigrateOptions } from './types.ts';
import { validate } from './validate.ts';

function isInList<T extends string>(list: ReadonlyArray<T>, value: string): value is T {
  return list.some((item) => item === value);
}

// logLevel 先定义不判断，控制台直接打印；级别过滤等日志包接入。
async function run(dirArg: string | undefined, flags: CliFlags): Promise<number> {
  if (flags.lang !== undefined && !isInList(SUPPORTED_LANGS, flags.lang)) {
    console.error(t('cli.langInvalid', { value: flags.lang, langs: SUPPORTED_LANGS.join('/') }));
    return 1;
  }
  i18n.lang = flags.lang ?? DEFAULT_LANG;
  if (flags.logLevel !== undefined && !isInList(LOG_LEVELS, flags.logLevel)) {
    console.error(
      t('cli.logLevelInvalid', { value: flags.logLevel, levels: LOG_LEVELS.join('/') }),
    );
    return 1;
  }
  const options: MigrateOptions = {
    dir: dirArg,
    out: flags.out,
    dryRun: flags.dryRun,
    logLevel: flags.silent ? LOG_LEVEL_SILENT : (flags.logLevel ?? LOG_LEVEL_INFO),
    reportFile: flags.reportFile ?? true,
    lang: flags.lang,
  };
  const isTTY = Boolean(process.stdin.isTTY && process.stdout.isTTY);

  let validation = validate(options);
  while (validation.status === STATUS_BLOCKED && validation.code === BLOCKED_BACKUP_EXISTS) {
    if (!isTTY) {
      console.error(validation.message);
      return 1;
    }
    const choice = await select({
      message: t('cli.backupExistsPrompt', { conflicts: (validation.conflicts ?? []).join(', ') }),
      options: [
        { value: 'clean', label: t('cli.backupClean') },
        { value: 'exit', label: t('cli.backupExit') },
      ],
    });
    if (isCancel(choice) || choice === 'exit') {
      cancel(t('cli.exited'));
      return 1;
    }
    for (const conflict of validation.conflicts ?? []) {
      rmSync(conflict, { recursive: true, force: true });
    }
    validation = validate(options);
  }
  if (validation.status === STATUS_BLOCKED) {
    console.error(validation.message);
    return 1;
  }

  const { plan } = validation;
  console.info(
    t('cli.plan', { kind: plan.kind, configFile: plan.configFile, outputFile: plan.outputFile }),
  );
  if (plan.backupFile) {
    console.info(t('cli.planBackup', { backupFile: plan.backupFile }));
  }
  for (const warning of plan.warnings) {
    console.warn(warning);
  }

  if (!options.dryRun && !flags.yes) {
    if (!isTTY) {
      console.error(t('cli.nonTty'));
      return 1;
    }
    const confirmed = await confirm({ message: t('cli.confirm') });
    if (isCancel(confirmed) || !confirmed) {
      cancel(t('cli.cancelled'));
      return 0;
    }
  }

  const result = await migrate(options);
  console.info(
    t('cli.done', {
      kind: result.kind,
      expanded: result.expandedCount,
      outputFile: result.outputFile,
      migrated: result.migratedCount,
      format: result.formatCount,
      skipped: result.skippedCount,
      off: result.offCount,
    }) +
      (result.backupFile && result.status !== STATUS_DRY_RUN
        ? t('cli.doneBackup', { backupFile: result.backupFile })
        : '') +
      (result.reportFile ? t('cli.doneReport', { reportFile: result.reportFile }) : ''),
  );
  if (result.status === STATUS_DRY_RUN) {
    console.info(t('cli.dryRunNote'));
  }
  return 0;
}

const cli = cac('eslint-to-oxlint');
cli
  .command('[dir]', t('cli.description'))
  .option('--out <dir>', t('cli.opt.out'))
  .option('--dry-run', t('cli.opt.dryRun'))
  .option('--yes', t('cli.opt.yes'))
  .option('--log-level <level>', t('cli.opt.logLevel'))
  .option('--silent', t('cli.opt.silent'))
  .option('--report-file [path]', t('cli.opt.reportFile'))
  .option('--no-report-file', t('cli.opt.noReportFile'))
  .option('--lang <lang>', t('cli.opt.lang'))
  .action(async (dir: string | undefined, flags: CliFlags) => {
    try {
      process.exitCode = await run(dir, flags);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    }
  });
cli.help();
cli.version('0.1.0');
cli.parse();
