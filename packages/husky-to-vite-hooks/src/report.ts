import type { ExecutionOutcome, InternalPlan, ResolvedOptions } from './_types.ts';
import { STATUS_DRY_RUN } from './constants.ts';
import { t } from './i18n.ts';

// 报告由计划与执行结果直接拼装（DESIGN §2.3 现阶段做法）。
export function buildReport(
  dir: string,
  plan: InternalPlan,
  options: ResolvedOptions,
  outcome: ExecutionOutcome,
): string {
  const sep = t('common.listSep');
  const lines: Array<string> = [];
  lines.push(
    t('report.title'),
    '',
    t('report.time', { time: new Date().toISOString() }),
    t('report.dir', { dir }),
    t('report.status', { status: outcome.status }),
    t('report.huskyForm', { form: plan.huskyForm }),
    t('report.lintStagedForm', { form: plan.lintStagedForm }),
    t('report.vitePlus', {
      state: plan.vitePlusPresent
        ? t('report.vitePlusInstalled')
        : t('report.vitePlusMissingForce'),
    }),
    t('report.cleanup', { cleanup: options.cleanup }),
    '',
    t('report.hooks'),
    '',
  );
  if (plan.hooks.length === 0) {
    lines.push(t('report.noHooks'), '');
  }
  for (const hook of plan.hooks) {
    lines.push(t('report.hookTitle', { name: hook.name, source: hook.source }), '');
    for (const conversion of hook.conversions) {
      lines.push(t('report.conversion', { from: conversion.from, to: conversion.to }));
    }
    for (const command of hook.verbatim) {
      lines.push(t('report.verbatim', { command }));
    }
    for (const boilerplate of hook.removedBoilerplate) {
      lines.push(t('report.boilerplate', { line: boilerplate }));
    }
    lines.push('');
  }

  if (plan.lintStagedExtract) {
    lines.push(
      t('report.extractTitle'),
      '',
      outcome.status === STATUS_DRY_RUN ? t('plan.extract') : t('report.extractBody'),
      t('report.extractDepNote'),
      '',
    );
  }
  if (plan.externalLintStagedFiles.length > 0) {
    lines.push(
      t('report.externalTitle'),
      '',
      t('report.externalBody', { files: plan.externalLintStagedFiles.join(sep) }),
      '',
    );
  }
  if (outcome.status === STATUS_DRY_RUN) {
    lines.push(t('report.dryRunNote'), '');
  }
  lines.push(t('report.filesTitle'), '');
  const section = (title: string, items: Array<string>) => {
    lines.push(
      t('report.fileSection', {
        title,
        items: items.length > 0 ? items.join(sep) : t('common.none'),
      }),
    );
  };
  const dryRun = outcome.status === STATUS_DRY_RUN;
  section(t(dryRun ? 'report.plannedCreated' : 'report.created'), outcome.created);
  section(t(dryRun ? 'report.plannedModified' : 'report.modified'), outcome.modified);
  section(t(dryRun ? 'report.plannedDeleted' : 'report.deleted'), outcome.deleted);
  section(t(dryRun ? 'report.plannedBackups' : 'report.backups'), outcome.backups);
  if (plan.prepareNote) {
    lines.push(t('report.prepare', { note: plan.prepareNote }));
  }
  lines.push('', t('report.unhandledTitle'), '');
  if (plan.unhandled.length === 0) {
    lines.push(t('common.none'));
  }
  for (const item of plan.unhandled) {
    lines.push(t('report.unhandledItem', { item }));
  }
  lines.push(
    '',
    t('report.nextTitle'),
    '',
    t('report.next1'),
    t('report.next2'),
    t('report.next3'),
    '',
  );
  return lines.join('\n');
}
