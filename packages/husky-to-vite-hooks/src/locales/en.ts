// English messages: keys aligned with the zh-CN table by type; a missing or
// extra key fails typecheck.
import type { zhCN } from './zh-CN.ts';

export const en: Record<keyof typeof zhCN, string> = {
  'common.none': '(none)',
  'common.listSep': ', ',

  'cli.description': 'Migrate husky to Vite+ hooks (.vite-hooks/)',
  'cli.opt.cleanup': 'old config handling: backup (prompt by default) | remove',
  'cli.opt.force': 'continue even if vite-plus is not installed',
  'cli.opt.dryRun': 'validate and print the plan only, change nothing',
  'cli.opt.yes': 'skip the confirmation prompt',
  'cli.opt.logLevel': 'silent|error|warn|info|debug (default info)',
  'cli.opt.silent': 'same as --log-level=silent',
  'cli.opt.reportFile':
    'write the migration report (default husky-migration-report.md, optional path)',
  'cli.opt.noReportFile': 'do not write the migration report',
  'cli.opt.lang': 'interface language: en (default) | zh-CN',
  'cli.cleanupInvalid': 'invalid --cleanup value: {value} (expected backup or remove)',
  'cli.logLevelInvalid': 'invalid --log-level value: {value} (expected {levels})',
  'cli.langInvalid': 'invalid --lang value: {value} (expected {langs})',
  'cli.backupExistsPrompt': 'target backup already exists: {conflicts}. What to do?',
  'cli.backupClean': 'delete the existing backup and continue',
  'cli.backupExit': 'exit (handle it yourself, then rerun)',
  'cli.exited': 'exited, nothing changed',
  'cli.cancelled': 'cancelled, nothing changed',
  'cli.alreadyMigrated': '{dir} already has .vite-hooks/, treated as migrated, nothing changed',
  'cli.dryRunNote': '(dry-run: plan only, no files changed)',
  'cli.nonTty':
    'non-interactive terminal and missing choices/confirmation: rerun with --cleanup=backup|remove and --yes',
  'cli.cleanupPrompt': 'How to handle the old husky config?',
  'cli.cleanupBackupLabel': 'back up first, then replace (old files renamed to .bak)',
  'cli.cleanupRemoveLabel': 'delete and replace directly',
  'cli.confirmExecute': 'Run the migration as planned above?',
  'cli.reportWritten': 'report written to {file}',

  'plan.forms': 'husky form: {huskyForm}, lint-staged form: {lintStagedForm}',
  'plan.hook': 'hook {name} (from {source}) -> .vite-hooks/{name}',
  'plan.conversion': '  convert: {from} -> {to}',
  'plan.verbatim': '  keep as-is: {command}',
  'plan.extract':
    'lint-staged field extracted to .lintstagedrc.json (run vp migrate next to merge)',
  'plan.created': 'create: {items}',
  'plan.modified': 'modify: {items}',
  'plan.keepUnhandled': 'keep (not fully handled): {path}',
  'plan.backup': 'backup: {path} -> {target}',
  'plan.delete': 'delete: {path}',
  'plan.unhandled': 'not handled automatically: {item}',

  'validate.noPackageJson': 'no package.json under {dir}, not a project directory',
  'validate.dirNotExist': 'directory does not exist: {dir}',
  'validate.packageJsonParseFail': 'failed to parse package.json: {error}',
  'validate.packageJsonNotObject': 'package.json top level must be an object',
  'validate.vitePlusMissing': 'vite-plus is not installed, install it before migrating: {command}',
  'validate.huskyDirEmpty':
    '.husky/ directory has no migratable hook files (invalid); directory left untouched, clean it up manually',
  'validate.pkgHooksEmpty':
    'package.json husky.hooks is empty, no usable string hook commands (invalid); field left untouched',
  'validate.pkgHuskyResidual':
    'unrecognized husky field in package.json (no hooks key or not an object), not removed automatically, clean it up manually',
  'validate.huskyrcEmptyHooks':
    '{file} has no usable string hook commands (invalid); file left untouched',
  'validate.unsupportedYamlTs': '{file} (YAML/TS form, parsing not supported)',
  'validate.unsupportedForm':
    'husky config detected but none is processable: {traces}. This tool does not parse YAML or load TS config; move hooks to .vite-hooks/ manually (lint-staged -> vp staged), or convert to a supported config and rerun.',
  'validate.noHuskyFound':
    'no husky config detected and no lint-staged field in package.json, nothing to migrate',
  'validate.conflictLintStaged':
    'the lint-staged field in package.json coexists with external config file(s) {files}. Extraction would collide with the existing external config; the tool does not decide which to keep. Clean up manually and rerun.',
  'validate.pkgHooksInvalid': 'package.json husky.hooks: {item}, field left untouched',
  'validate.huskyrcParseFail':
    'failed to parse {file} ({error}), source file left untouched, move hooks manually',
  'validate.huskyrcInvalid': '{file}: {item}, source file left untouched',
  'validate.huskyrcExecuted':
    "note: loading {file} executed that JS config file (the target project's own code)",
  'validate.nonHookFile':
    '{file} is not a git hook file, not moved; it is handled together with the directory on backup/remove, and will be deleted in remove mode',
  'validate.hookEmpty':
    'hook {name} is empty after conversion (only boilerplate/comments), no empty file generated',
  'validate.lintStagedFieldNotObject':
    'the lint-staged field in package.json is not an object, field left untouched, handle it manually',
  'validate.externalLintStagedJson':
    'external lint-staged config {file} kept as-is, left for vp migrate to merge into the staged block',
  'validate.externalLintStagedNonJson':
    'external lint-staged config {file} kept as-is; non-JSON form is not auto-merged by vp migrate, move the rules into the staged block of vite.config manually',
  'validate.huskyInDeps': 'husky is in dependencies, not removed automatically, remove it manually',
  'validate.vitePlusMissingForce':
    'vite-plus is not installed (check bypassed with force), install it after migrating: {command}',
  'validate.backupExists':
    'target backup already exists: {conflicts}. The tool does not overwrite or increment names; clean up the existing backup and rerun.',
  'validate.conflictHusky':
    'multiple husky config forms coexist: {forms}. The tool does not pick or delete any of them; keep only one version form, delete the others, then rerun.',
  'validate.emptyHooks': 'hook(s) {hooks} in {source} are empty (no actual command), not migrated',
  'validate.keepHuskyDep':
    'unreadable or invalid husky config remains, so devDependencies.husky is kept; clean it up manually and rerun',
  'validate.cleanupInvalid': 'invalid cleanup value: {value} (expected backup or remove)',
  'validate.externalLintStagedYaml':
    'external lint-staged config {file} is not JSON (treated as YAML), kept as-is; vp migrate does not auto-merge it, convert it to JSON or move the rules into the staged block of vite.config manually',
  'validate.prepareAdd': 'add "prepare": "vp config"',
  'validate.prepareReplace': 'prepare changed from "{prepare}" to "vp config"',
  'validate.preparePrepend': 'prepare is an unrelated command "{prepare}", prepend "vp config && "',

  'forms.hooksNotObject': 'hooks is not an object',
  'forms.hookCommandNotString': 'command of hook {name} is not a string',
  'forms.noHooksInConfig': 'no hooks in config',
  'forms.hookNameNotAllowed': 'hook name {name} is not in the git hook whitelist, not migrated',
  'forms.hookCommandEmpty': 'hook {name} has an empty command',
  'convert.droppedArgs':
    'hook {name}: lint-staged argument "{args}" has no vp staged equivalent, dropped',

  'execute.notReady': "execute only accepts a validation result with status 'ready', got {status}",
  'execute.done': 'migration done: {created} created, {backups} backed up, {deleted} deleted',
  'execute.extracted':
    'lint-staged field extracted to .lintstagedrc.json, run vp migrate next to merge',
  'execute.unhandled': 'not handled automatically: {item}',

  'migrate.alreadyMigratedReport':
    '# husky-to-vite-hooks migration report\n\n{dir} already has .vite-hooks/, treated as migrated, nothing changed.\n',

  'report.title': '# husky-to-vite-hooks migration report',
  'report.time': '- time: {time}',
  'report.dir': '- directory: {dir}',
  'report.status': '- status: {status}',
  'report.huskyForm': '- husky form: {form}',
  'report.lintStagedForm': '- lint-staged form: {form}',
  'report.vitePlus': '- vite-plus: {state}',
  'report.vitePlusInstalled': 'installed',
  'report.vitePlusMissingForce': 'not installed (bypassed with force)',
  'report.cleanup': '- cleanup: {cleanup}',
  'report.hooks': '## Hooks',
  'report.noHooks': '(no hooks)',
  'report.hookTitle': '### {name} (from {source})',
  'report.conversion': '- convert: `{from}` -> `{to}`',
  'report.verbatim': '- keep as-is: `{command}`',
  'report.boilerplate': '- removed boilerplate: `{line}`',
  'report.extractTitle': '## lint-staged field extraction',
  'report.extractBody':
    'The lint-staged field in package.json was extracted to `.lintstagedrc.json` (content unchanged, commands not converted).',
  'report.extractDepNote':
    'The lint-staged dependency is not removed by this tool; vp migrate removes it when merging.',
  'report.externalTitle': '## External lint-staged config',
  'report.externalBody':
    "Kept as-is, not read or modified: {files}. Merging into the staged block is vp migrate's job.",
  'report.filesTitle': '## File handling',
  'report.created': 'created',
  'report.modified': 'modified',
  'report.deleted': 'deleted',
  'report.backups': 'backups',
  'report.fileSection': '- {title}: {items}',
  'report.prepare': '- prepare: {note}',
  'report.unhandledTitle': '## Not handled automatically (manual check needed)',
  'report.unhandledItem': '- {item}',
  'report.dryRunNote': '- dry-run: plan only, no files changed',
  'report.plannedCreated': 'planned create',
  'report.plannedModified': 'planned modify',
  'report.plannedDeleted': 'planned delete',
  'report.plannedBackups': 'planned backups',
  'report.nextTitle': '## Next steps',
  'report.next1':
    '1. Run `vp migrate` to finish merging (staged block etc.), then verify the staged block and hook commands.',
  'report.next2':
    '2. Run install or `vp config` to install the hooks dispatcher and confirm core.hooksPath points to .vite-hooks.',
  'report.next3': '3. Make a real commit to verify hooks trigger.',
};
