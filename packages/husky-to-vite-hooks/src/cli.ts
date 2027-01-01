#!/usr/bin/env node
// oxlint-disable no-console -- CLI 摘要打印集中在 printPlan / run / 入口错误处理
import { cancel, confirm, isCancel, select } from '@clack/prompts';
import { cac } from 'cac';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CliFlags } from './_types.ts';
import { backupTargetFor } from './backup.ts';
import {
  BACKUP_PROMPT_CLEAN,
  BACKUP_PROMPT_EXIT,
  BLOCKED_BACKUP_EXISTS,
  CLEANUP_BACKUP,
  CLEANUP_MODES,
  CLEANUP_REMOVE,
  DEFAULT_LANG,
  FIELD_VERSION,
  LOG_LEVELS,
  LOG_LEVEL_INFO,
  LOG_LEVEL_SILENT,
  MISSING_CLEANUP,
  PACKAGE_JSON,
  PKG_LINT_STAGED_FIELD,
  STATUS_ALREADY_MIGRATED,
  STATUS_BLOCKED,
  SUPPORTED_LANGS,
} from './constants.ts';
import { execute } from './execute.ts';
import { isRecord } from './forms/package-json.ts';
import { i18n, t } from './i18n.ts';
import { resolveOptions } from './migrate.ts';
import type { CleanupMode, MigrateOptions, MigrationPlan } from './types.ts';
import { validate } from './validate.ts';

// console 调用集中在 CLI 摘要打印与 execute 结果输出两处（DESIGN §2.3）。
function isInList<T extends string>(list: ReadonlyArray<T>, value: string): value is T {
  return list.some((item) => item === value);
}

// 版本读本包 package.json，不硬编码。src/ 与 dist/ 都在包根下一层。
function packageVersion(): string {
  try {
    const parsed: unknown = JSON.parse(
      readFileSync(new URL(`../${PACKAGE_JSON}`, import.meta.url), 'utf8'),
    );
    const version = isRecord(parsed) ? parsed[FIELD_VERSION] : undefined;
    return typeof version === 'string' ? version : '0.0.0';
  } catch {
    return '0.0.0';
  }
}

function printDisposal(plan: MigrationPlan, cleanup: CleanupMode): void {
  for (const source of plan.sources) {
    if (!source.handled) {
      console.info(t('plan.keepUnhandled', { path: source.path }));
    } else if (source.path === PKG_LINT_STAGED_FIELD) {
      continue;
    } else if (cleanup === CLEANUP_BACKUP) {
      console.info(t('plan.backup', { path: source.path, target: backupTargetFor(source) ?? '' }));
    } else {
      console.info(t('plan.delete', { path: source.path }));
    }
  }
}

// logLevel 先定义不判断，控制台直接打印；级别过滤等日志包接入。
function printPlan(plan: MigrationPlan, cleanup: CleanupMode | undefined): void {
  const sep = t('common.listSep');
  console.info(t('plan.forms', { huskyForm: plan.huskyForm, lintStagedForm: plan.lintStagedForm }));
  for (const hook of plan.hooks) {
    console.info(t('plan.hook', { name: hook.name, source: hook.source }));
    for (const conversion of hook.conversions) {
      console.info(t('plan.conversion', { from: conversion.from, to: conversion.to }));
    }
    for (const command of hook.verbatim) {
      console.info(t('plan.verbatim', { command }));
    }
  }
  if (plan.lintStagedExtract) {
    console.info(t('plan.extract'));
  }
  console.info(t('plan.created', { items: plan.created.join(sep) || t('common.none') }));
  console.info(t('plan.modified', { items: plan.modified.join(sep) || t('common.none') }));
  if (cleanup) {
    printDisposal(plan, cleanup);
  }
  for (const item of plan.unhandled) {
    console.warn(t('plan.unhandled', { item }));
  }
}

async function run(dirArg: string | undefined, flags: CliFlags): Promise<number> {
  if (flags.lang !== undefined && !isInList(SUPPORTED_LANGS, flags.lang)) {
    console.error(t('cli.langInvalid', { value: flags.lang, langs: SUPPORTED_LANGS.join('/') }));
    return 1;
  }
  // lang 每次都设置：没带设默认值（en）。
  i18n.lang = flags.lang ?? DEFAULT_LANG;
  if (flags.cleanup !== undefined && !isInList(CLEANUP_MODES, flags.cleanup)) {
    console.error(t('cli.cleanupInvalid', { value: flags.cleanup }));
    return 1;
  }
  if (flags.logLevel !== undefined && !isInList(LOG_LEVELS, flags.logLevel)) {
    console.error(
      t('cli.logLevelInvalid', { value: flags.logLevel, levels: LOG_LEVELS.join('/') }),
    );
    return 1;
  }
  const options: MigrateOptions = {
    dir: dirArg,
    cleanup: flags.cleanup,
    force: flags.force,
    dryRun: flags.dryRun,
    logLevel: flags.silent ? LOG_LEVEL_SILENT : flags.logLevel,
    reportFile: flags.reportFile,
    lang: flags.lang,
  };
  const isTTY = Boolean(process.stdin.isTTY && process.stdout.isTTY);

  let validation = await validate(options);
  // BACKUP_EXISTS：弹窗问清理已有备份继续还是退出（DESIGN §6.1）。
  // dry-run 只报告冲突、不弹窗、不删任何文件；清理只尝试一次，不循环。
  let cleanedBackup = false;
  while (validation.status === STATUS_BLOCKED && validation.code === BLOCKED_BACKUP_EXISTS) {
    if (options.dryRun) {
      console.error(validation.message);
      console.info(t('cli.dryRunNote'));
      return 1;
    }
    const conflicts = validation.conflicts ?? [];
    const cleanable =
      !cleanedBackup &&
      conflicts.length > 0 &&
      conflicts.every((c) => existsSync(join(validation.dir, c)));
    if (!isTTY || !cleanable) {
      console.error(validation.message);
      return 1;
    }
    const choice = await select({
      message: t('cli.backupExistsPrompt', {
        conflicts: conflicts.join(t('common.listSep')),
      }),
      options: [
        { value: BACKUP_PROMPT_CLEAN, label: t('cli.backupClean') },
        { value: BACKUP_PROMPT_EXIT, label: t('cli.backupExit') },
      ],
    });
    if (isCancel(choice) || choice === BACKUP_PROMPT_EXIT) {
      cancel(t('cli.exited'));
      return 0;
    }
    for (const conflict of conflicts) {
      rmSync(join(validation.dir, conflict), { recursive: true, force: true });
    }
    cleanedBackup = true;
    validation = await validate(options);
  }

  if (validation.status === STATUS_ALREADY_MIGRATED) {
    console.info(t('cli.alreadyMigrated', { dir: validation.dir }));
    // 与 API 一致：already-migrated 也出报告（CLI 默认写报告文件）。
    const resolved = resolveOptions(
      { ...options, dir: validation.dir },
      { logLevel: LOG_LEVEL_INFO, reportFile: true },
    );
    if (resolved.reportFile) {
      writeFileSync(
        resolved.reportFile,
        t('migrate.alreadyMigratedReport', { dir: validation.dir }),
      );
      console.info(t('cli.reportWritten', { file: resolved.reportFile }));
    }
    return 0;
  }
  if (validation.status === STATUS_BLOCKED) {
    console.error(validation.message);
    return 1;
  }

  const plan = validation.plan;
  if (options.dryRun) {
    printPlan(plan, options.cleanup);
    console.info(t('cli.dryRunNote'));
    return 0;
  }

  const needsPrompt = validation.missingChoices.length > 0 || !flags.yes;
  if (needsPrompt && !isTTY) {
    console.error(t('cli.nonTty'));
    return 1;
  }

  // 计划只打印一遍；cleanup 弹窗后只补打处置清单，不重复整份计划。
  printPlan(plan, options.cleanup);
  let cleanup = options.cleanup;
  if (validation.missingChoices.includes(MISSING_CLEANUP)) {
    const choice = await select({
      message: t('cli.cleanupPrompt'),
      options: [
        { value: CLEANUP_BACKUP, label: t('cli.cleanupBackupLabel') },
        { value: CLEANUP_REMOVE, label: t('cli.cleanupRemoveLabel') },
      ],
    });
    if (isCancel(choice)) {
      cancel(t('cli.cancelled'));
      return 0;
    }
    cleanup = choice;
    printDisposal(plan, cleanup);
  }

  if (!flags.yes) {
    const confirmed = await confirm({ message: t('cli.confirmExecute') });
    if (isCancel(confirmed) || !confirmed) {
      cancel(t('cli.cancelled'));
      return 0;
    }
  }

  const resolved = resolveOptions(
    { ...options, cleanup, dir: validation.dir },
    { logLevel: LOG_LEVEL_INFO, reportFile: true },
  );
  const result = await execute(validation, resolved);
  if (result.reportFile) {
    console.info(t('cli.reportWritten', { file: result.reportFile }));
  }
  return 0;
}

const cli = cac('husky-to-vite-hooks');
cli
  .command('[dir]', t('cli.description'))
  .option('--cleanup <mode>', t('cli.opt.cleanup'))
  .option('--force', t('cli.opt.force'))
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
cli.version(packageVersion());
cli.parse();
