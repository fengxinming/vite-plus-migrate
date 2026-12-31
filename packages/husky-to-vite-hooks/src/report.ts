import type { ExecutionOutcome, InternalPlan, ResolvedOptions } from './_types.ts';
import { SOURCE_ROLE_LEGACY } from './constants.ts';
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
      t('report.extractBody'),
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
  const legacySources = plan.sources.filter((source) => source.role === SOURCE_ROLE_LEGACY);
  if (legacySources.length > 0) {
    lines.push(t('report.legacyTitle'), '', t('report.legacyBody'), '');
    for (const source of legacySources) {
      lines.push(t('report.legacyItem', { path: source.path }));
    }
    lines.push('');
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
  section(t('report.created'), outcome.created);
  section(t('report.modified'), outcome.modified);
  section(t('report.deleted'), outcome.deleted);
  section(t('report.backups'), outcome.backups);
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
