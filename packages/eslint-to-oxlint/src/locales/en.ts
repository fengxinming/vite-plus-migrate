import type { zhCN } from './zh-CN.ts';

// English message table, keys aligned with zh-CN by type.
export const en: Record<keyof typeof zhCN, string> = {
  'cli.description': 'Migrate the target project ESLint rules to .oxlintrc.json',
  'cli.opt.out': 'Output directory (default: project directory)',
  'cli.opt.dryRun': 'Validate and show the plan only, change nothing',
  'cli.opt.yes': 'Skip the confirmation prompt',
  'cli.opt.logLevel': 'silent|error|warn|info|debug (default info)',
  'cli.opt.silent': 'Same as --log-level=silent',
  'cli.opt.reportFile':
    'Write the migration report (default oxlint-migration-report.md, optional path)',
  'cli.opt.noReportFile': 'Do not write the migration report',
  'cli.opt.lang': 'UI language: zh-CN (default) | en',
  'cli.langInvalid': 'Invalid --lang value: {value} (expected {langs})',
  'cli.logLevelInvalid': 'Invalid --log-level value: {value} (expected {levels})',
  'cli.plan': 'Kind: {kind}, source: {configFile}, output: {outputFile}',
  'cli.planBackup': 'Existing config will be backed up to: {backupFile}',
  'cli.confirm': 'Run the migration with this plan?',
  'cli.cancelled': 'Cancelled, nothing changed',
  'cli.nonTty': 'Non-interactive terminal without confirmation: rerun with --yes',
  'cli.backupExistsPrompt': 'Backup target already exists: {conflicts}. What now?',
  'cli.backupClean': 'Remove the existing backup and continue',
  'cli.backupExit': 'Exit (handle it yourself, then rerun)',
  'cli.exited': 'Exited, nothing changed',
  'cli.done':
    'Migration done ({kind}): expanded {expanded}, wrote {migrated} to {outputFile}, format {format}, skipped {skipped}, off {off}',
  'cli.doneBackup': '; original backed up to {backupFile}',
  'cli.doneReport': '; report: {reportFile}',
  'cli.dryRunNote': '(dry-run: plan only, nothing changed)',

  'validate.notProject': 'Target directory does not exist or is not a directory: {dir}',
  'validate.conflict':
    'Two config versions coexist: flat config {flat} and legacy config {legacy}. Nothing was changed automatically: keep one version, remove the other, then rerun the migration.',
  'validate.noConfig':
    'No ESLint config found in {dir} (eslint.config.* / .eslintrc* / package.json eslintConfig). Make sure the directory is the project root.',
  'validate.backupExists':
    'Backup file already exists: {conflicts}. Stopped to avoid overwriting an existing backup; handle it (rename or remove) and rerun.',
  'validate.ignored': 'Multiple configs of the same kind; using {used}, ignoring {ignored}',

  'flat.missingDep':
    'Failed to load {file}: target project is missing dependency "{missing}".\nFlat config imports resolve from the target project; install its dependencies (pnpm install) first.',
  'flat.loadFailed': 'Failed to load {file}:\n{detail}',

  'legacy.missingDep':
    'Failed to expand ESLint config: target project is missing dependency "{missing}".\nShared configs/plugins resolve from the target project; install dependencies in {dir} (pnpm install),\nor only what migration needs: pnpm add -D {installName} (removable afterwards).',
  'legacy.expandFailed': 'Failed to expand ESLint config ({dir}):\n{detail}',
  'legacy.tsDegraded': '.ts scope expansion failed, migrating with .js scope only: {detail}',
  'legacy.regexNote': 'RegExp option converted to string; verify after migration',
  'legacy.nonJsonNote':
    'Non-JSON option value ({type}) converted to string; verify after migration',
  'legacy.eqeqeqNote': 'eqeqeq allow-null rewritten as ["always", { null: "ignore" }]',
  'legacy.infinityNote': 'Option {key}: "∞" removed (oxlint rejects it; equivalent to no limit)',
  'legacy.unknownKeyNote': 'Option {key} not recognized by oxlint, removed',
  'legacy.knownUnsupported': 'Known unsupported by oxlint',
  'legacy.nurseryNote': 'Nursery rule; behavior may change',
  'legacy.typeAwareNote':
    'Type-aware rule; needs oxlint --type-aware (or options.typeAware) to actually run',
  'legacy.dedupedBy': 'Overridden by {name} (same target rule)',
  'legacy.dedupedWith': 'Maps to the same {target} as {name}; deduplicated',
  'legacy.formatHintDefault': 'Configure the matching option in oxfmt (fmt)',

  'report.title': '# ESLint -> Oxlint migration report',
  'report.kindFlat': 'flat config (official @oxlint/migrate)',
  'report.kindLegacy': 'legacy .eslintrc (ESLint loader expansion + mapping table)',
  'report.kind': '- Config kind: {kind}',
  'report.source': '- Source config: {file}',
  'report.output': '- Generated config: {file}',
  'report.backup': '- Original config backup: {file}',
  'report.summary': '## Summary',
  'report.manual': '## Manual follow-up',
  'report.manual1':
    '- env/globals/ignorePatterns/parserOptions are not migrated automatically; add them to .oxlintrc.json manually if needed.',
  'report.manual2':
    '- The oxlint default correctness category stays on; for strict parity with the old ESLint setup, add categories and disable as needed.',
  'report.manual3':
    '- Run oxlint (or vp lint) once after generating; incompatible option values surface there.',
  'report.flatMigrated': 'Rules in generated config: {count} (incl. overrides)',
  'report.flatSkipped': 'Not migrated: {count}',
  'report.sectionSkipped': 'Not migrated rules ({category}, {count})',
  'report.sectionWarnings': 'Warnings from the official migration tool',
  'report.legacyExpanded': 'Expanded rules (js/ts union): {count}',
  'report.legacyMigrated':
    'Written to generated config: {count} unique rules (base {base} + ts overrides {overrides})',
  'report.legacyFormat': 'Format rules (configure in oxfmt): {count}',
  'report.legacyUnsupported': 'Unsupported by oxlint: {count}',
  'report.legacyOff': 'off: {count}',
  'report.sectionFormat': 'Format rules ({count})',
  'report.sectionUnsupported': 'Rules unsupported by oxlint ({count})',
  'report.sectionOff': 'off rules ({count}, not written to generated config)',
  'report.sectionDeduped': 'Same-target deduplication',
  'report.sectionNoted': 'Migrated, needs attention',
  'report.sectionWarning': 'Warnings',
};
