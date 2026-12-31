import type { ReportData } from './_types.ts';
import { KIND_FLAT } from './constants.ts';
import { t } from './i18n.ts';

export function buildReport(data: ReportData): string {
  const lines = [
    t('report.title'),
    '',
    t('report.kind', {
      kind: data.kind === KIND_FLAT ? t('report.kindFlat') : t('report.kindLegacy'),
    }),
    t('report.source', { file: data.configFile }),
    t('report.output', { file: data.outputFile }),
    ...(data.backupFile ? [t('report.backup', { file: data.backupFile })] : []),
    '',
    t('report.summary'),
    '',
    ...data.summary.map((line) => `- ${line}`),
    '',
  ];
  for (const section of data.sections) {
    if (section.lines.length === 0) {
      continue;
    }
    lines.push(`## ${section.title}`, '', ...section.lines, '');
  }
  lines.push(
    t('report.manual'),
    '',
    t('report.manual1'),
    t('report.manual2'),
    t('report.manual3'),
    '',
  );
  return lines.join('\n');
}
