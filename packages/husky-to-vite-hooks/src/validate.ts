import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ActiveHusky, InternalPlan, JsonObject, LegacyHusky } from './_types.ts';
import { findBackupConflicts } from './backup.ts';
import {
  BLOCKED_BACKUP_EXISTS,
  BLOCKED_CONFLICT,
  BLOCKED_NO_HUSKY_FOUND,
  BLOCKED_NOT_A_PROJECT,
  BLOCKED_UNSUPPORTED_FORM,
  BLOCKED_VITE_PLUS_NOT_INSTALLED,
  CLEANUP_REMOVE,
  HUSKY_DIR,
  HUSKY_DIR_PATH,
  HUSKY_FORM_HUSKYRC,
  HUSKY_FORM_HUSKY_DIR,
  HUSKY_FORM_NONE,
  HUSKY_FORM_PACKAGE_JSON,
  HUSKYRC_SUPPORTED,
  HUSKYRC_UNSUPPORTED,
  LINT_STAGED_FORM_CONFIG_FILE,
  LINT_STAGED_FORM_NONE,
  LINT_STAGED_FORM_PACKAGE_JSON,
  LINT_STAGED_RC_JSON,
  PACKAGE_JSON,
  PKG_HUSKY_FIELD,
  PKG_LINT_STAGED_FIELD,
  SOURCE_KIND_CONFIG_FILE,
  SOURCE_KIND_HUSKY_DIR,
  SOURCE_KIND_PACKAGE_JSON_FIELD,
  SOURCE_ROLE_ACTIVE,
  SOURCE_ROLE_LEGACY,
  STATUS_ALREADY_MIGRATED,
  STATUS_BLOCKED,
  STATUS_READY,
  VITE_HOOKS_DIR,
  VP_CONFIG,
} from './constants.ts';
import { convertHook, hookHasCommands } from './convert.ts';
import { readHuskyDir } from './forms/husky-dir.ts';
import { findFiles, isHuskyrcJsFile, readHuskyrc } from './forms/huskyrc.ts';
import { findExternalLintStagedFiles, isJsonLintStagedFile } from './forms/lint-staged.ts';
import { huskyHooksFromPackageJson, isRecord } from './forms/package-json.ts';
import { i18n, t } from './i18n.ts';
import type {
  HuskyForm,
  LintStagedForm,
  MigratedHook,
  MigrateOptions,
  SourceFile,
  ValidationResult,
} from './types.ts';

function installCommandFor(dir: string): string {
  if (existsSync(join(dir, 'pnpm-lock.yaml'))) {
    return 'pnpm add -D vite-plus';
  }
  if (existsSync(join(dir, 'yarn.lock'))) {
    return 'yarn add -D vite-plus';
  }
  if (existsSync(join(dir, 'bun.lock')) || existsSync(join(dir, 'bun.lockb'))) {
    return 'bun add -d vite-plus';
  }
  return 'npm install -D vite-plus';
}

function prepareNoteFor(pkg: JsonObject): string | undefined {
  const scripts = isRecord(pkg.scripts) ? pkg.scripts : {};
  const prepare = typeof scripts.prepare === 'string' ? scripts.prepare : undefined;
  if (prepare === undefined) {
    return t('validate.prepareAdd');
  }
  if (prepare.includes(VP_CONFIG)) {
    return undefined;
  }
  if (/\bhusky\b/.test(prepare)) {
    return t('validate.prepareReplace', { prepare });
  }
  return t('validate.preparePrepend', { prepare });
}

export async function validate(options: MigrateOptions = {}): Promise<ValidationResult> {
  if (options.lang) {
    i18n.lang = options.lang;
  }
  const sep = t('common.listSep');
  const dir = resolve(options.dir ?? process.cwd());

  // 1. 是项目吗
  const pkgPath = join(dir, PACKAGE_JSON);
  if (!existsSync(dir) || !existsSync(pkgPath)) {
    return {
      status: STATUS_BLOCKED,
      dir,
      code: BLOCKED_NOT_A_PROJECT,
      message: existsSync(dir)
        ? t('validate.noPackageJson', { dir })
        : t('validate.dirNotExist', { dir }),
    };
  }
  const packageJsonRaw = readFileSync(pkgPath, 'utf8');
  let pkg: JsonObject;
  try {
    const parsed: unknown = JSON.parse(packageJsonRaw);
    if (!isRecord(parsed)) {
      throw new TypeError(t('validate.packageJsonNotObject'));
    }
    pkg = parsed;
  } catch (error) {
    return {
      status: STATUS_BLOCKED,
      dir,
      code: BLOCKED_NOT_A_PROJECT,
      message: t('validate.packageJsonParseFail', {
        error: error instanceof Error ? error.message : String(error),
      }),
    };
  }

  // 2. vite-plus 装没装
  const deps: JsonObject = {};
  if (isRecord(pkg.dependencies)) {
    Object.assign(deps, pkg.dependencies);
  }
  if (isRecord(pkg.devDependencies)) {
    Object.assign(deps, pkg.devDependencies);
  }
  const vitePlusPresent =
    'vite-plus' in deps || existsSync(join(dir, 'node_modules/vite-plus/package.json'));
  const installCommand = installCommandFor(dir);
  if (!vitePlusPresent && !options.force) {
    return {
      status: STATUS_BLOCKED,
      dir,
      code: BLOCKED_VITE_PLUS_NOT_INSTALLED,
      message: t('validate.vitePlusMissing', { command: installCommand }),
      installCommand,
    };
  }

  // 3. 迁过了吗
  const viteHooks = join(dir, VITE_HOOKS_DIR);
  if (existsSync(viteHooks) && statSync(viteHooks).isDirectory()) {
    return { status: STATUS_ALREADY_MIGRATED, dir };
  }

  // 4. husky 形态：按版本从高到低逐级检测，第一个有效形态即生效源；
  // 被更高有效形态覆盖的已识别旧配置登记为遗留清理源（DESIGN §4 第 4 步）。
  const unhandled: Array<string> = [];
  const sources: Array<SourceFile> = [];
  const traces: Array<string> = [];
  let active: ActiveHusky | undefined;
  const legacy: Array<LegacyHusky> = [];
  const hasLintStagedField = 'lint-staged' in pkg;
  const huskyrcFiles = findFiles(dir, HUSKYRC_SUPPORTED);
  const unsupportedFiles = findFiles(dir, HUSKYRC_UNSUPPORTED);

  // 4.1 .husky/ 目录（v5–v9）：至少 1 个白名单钩子文件才有效
  const hasHuskyDir =
    existsSync(join(dir, HUSKY_DIR)) && statSync(join(dir, HUSKY_DIR)).isDirectory();
  if (hasHuskyDir) {
    const read = readHuskyDir(dir);
    if (Object.keys(read.hooks).length > 0) {
      active = {
        form: HUSKY_FORM_HUSKY_DIR,
        hooks: read.hooks,
        handled: true,
        unhandled: read.nonHookFiles.map((file) => t('validate.nonHookFile', { file })),
        source: {
          path: HUSKY_DIR_PATH,
          kind: SOURCE_KIND_HUSKY_DIR,
          role: SOURCE_ROLE_ACTIVE,
          handled: true,
        },
      };
    } else {
      traces.push(t('validate.huskyDirEmpty'));
    }
  }

  // 4.2 package.json 的 husky.hooks（v3/v4）：至少 1 条字符串命令才有效
  const hasPkgHuskyField = 'husky' in pkg;
  const pkgHooks = hasPkgHuskyField ? huskyHooksFromPackageJson(pkg) : undefined;
  if (hasPkgHuskyField) {
    if (pkgHooks && Object.keys(pkgHooks.hooks).length > 0) {
      const handled = pkgHooks.invalid.length === 0;
      const source: SourceFile = {
        path: PKG_HUSKY_FIELD,
        kind: SOURCE_KIND_PACKAGE_JSON_FIELD,
        role: active ? SOURCE_ROLE_LEGACY : SOURCE_ROLE_ACTIVE,
        handled,
      };
      if (active) {
        legacy.push({ source, hooks: pkgHooks.hooks });
        for (const item of pkgHooks.invalid) {
          unhandled.push(t('validate.pkgHooksInvalid', { item }));
        }
      } else {
        active = {
          form: HUSKY_FORM_PACKAGE_JSON,
          hooks: pkgHooks.hooks,
          handled,
          unhandled: pkgHooks.invalid.map((item) => t('validate.pkgHooksInvalid', { item })),
          source,
        };
      }
    } else if (pkgHooks) {
      if (pkgHooks.invalid.length === 0) {
        traces.push(t('validate.pkgHooksEmpty'));
      }
      for (const item of pkgHooks.invalid) {
        traces.push(t('validate.pkgHooksInvalid', { item }));
      }
    } else {
      traces.push(t('validate.pkgHuskyResidual'));
    }
  }

  // 4.3 .huskyrc / .huskyrc.json / .huskyrc.js / .huskyrc.cjs / husky.config.js（v1–v4）
  for (const file of huskyrcFiles) {
    if (active) {
      // 低于生效源的遗留：JS 遗留不加载执行、不比对；JSON 遗留静态读取比对
      if (isHuskyrcJsFile(file)) {
        legacy.push({
          source: {
            path: file,
            kind: SOURCE_KIND_CONFIG_FILE,
            role: SOURCE_ROLE_LEGACY,
            handled: true,
          },
        });
        unhandled.push(t('validate.legacyNotLoaded', { file }));
        continue;
      }
      const read = await readHuskyrc(dir, file);
      if (read.parseError || Object.keys(read.hooks).length === 0) {
        if (read.parseError) {
          traces.push(t('validate.huskyrcParseFail', { file, error: read.parseError }));
        } else if (read.invalid.length === 0) {
          traces.push(t('validate.huskyrcEmptyHooks', { file }));
        }
        for (const item of read.invalid) {
          traces.push(t('validate.huskyrcInvalid', { file, item }));
        }
        continue;
      }
      const handled = read.invalid.length === 0;
      legacy.push({
        source: {
          path: file,
          kind: SOURCE_KIND_CONFIG_FILE,
          role: SOURCE_ROLE_LEGACY,
          handled,
        },
        hooks: read.hooks,
      });
      for (const item of read.invalid) {
        unhandled.push(t('validate.huskyrcInvalid', { file, item }));
      }
      continue;
    }

    const read = await readHuskyrc(dir, file);
    if (read.parseError || Object.keys(read.hooks).length === 0) {
      if (read.parseError) {
        traces.push(t('validate.huskyrcParseFail', { file, error: read.parseError }));
      } else if (read.invalid.length === 0) {
        traces.push(t('validate.huskyrcEmptyHooks', { file }));
      }
      for (const item of read.invalid) {
        traces.push(t('validate.huskyrcInvalid', { file, item }));
      }
      continue;
    }
    const handled = read.invalid.length === 0;
    const activeUnhandled = read.invalid.map((item) =>
      t('validate.huskyrcInvalid', { file, item }),
    );
    if (read.executedCode) {
      activeUnhandled.push(t('validate.huskyrcExecuted', { file }));
    }
    active = {
      form: HUSKY_FORM_HUSKYRC,
      hooks: read.hooks,
      handled,
      unhandled: activeUnhandled,
      source: {
        path: file,
        kind: SOURCE_KIND_CONFIG_FILE,
        role: SOURCE_ROLE_ACTIVE,
        handled,
      },
    };
  }

  let huskyForm: HuskyForm = HUSKY_FORM_NONE;
  if (!active) {
    for (const file of unsupportedFiles) {
      traces.push(t('validate.unsupportedYamlTs', { file }));
    }
    if (traces.length > 0) {
      return {
        status: STATUS_BLOCKED,
        dir,
        code: BLOCKED_UNSUPPORTED_FORM,
        message: t('validate.unsupportedForm', { traces: traces.join(sep) }),
      };
    }
    if (!hasLintStagedField) {
      return {
        status: STATUS_BLOCKED,
        dir,
        code: BLOCKED_NO_HUSKY_FOUND,
        message: t('validate.noHuskyFound'),
      };
    }
  } else {
    huskyForm = active.form;
  }

  // 5. lint-staged 只认 package.json 字段形态
  const externalFiles = findExternalLintStagedFiles(dir);
  let lintStagedForm: LintStagedForm = LINT_STAGED_FORM_NONE;
  if (hasLintStagedField && externalFiles.length > 0) {
    return {
      status: STATUS_BLOCKED,
      dir,
      code: BLOCKED_CONFLICT,
      message: t('validate.conflictLintStaged', { files: externalFiles.join(sep) }),
      conflicts: [PKG_LINT_STAGED_FIELD, ...externalFiles],
    };
  }
  if (hasLintStagedField) {
    lintStagedForm = LINT_STAGED_FORM_PACKAGE_JSON;
  } else if (externalFiles.length > 0) {
    lintStagedForm = LINT_STAGED_FORM_CONFIG_FILE;
  }

  // 6. 生成计划：生效源与遗留清理源都进 sources；钩子只来自生效源
  const hooks: Array<MigratedHook> = [];
  let rawHooks: Record<string, string> = {};
  let hookSourceLabel = '';
  if (active) {
    rawHooks = active.hooks;
    hookSourceLabel = active.source.path;
    sources.push(active.source);
    unhandled.push(...active.unhandled, ...traces);
    for (const file of unsupportedFiles) {
      unhandled.push(t('validate.unsupportedYamlTs', { file }));
    }
    for (const item of legacy) {
      sources.push(item.source);
      if (!item.hooks) {
        continue;
      }
      for (const [name, command] of Object.entries(item.hooks)) {
        const activeCommand = active.hooks[name];
        if (activeCommand === undefined) {
          unhandled.push(
            t('validate.legacyExtraHook', {
              file: item.source.path,
              hook: name,
              legacy: command.trim(),
            }),
          );
        } else if (command.trim() !== activeCommand.trim()) {
          unhandled.push(
            t('validate.legacyDiff', {
              file: item.source.path,
              hook: name,
              legacy: command.trim(),
              active: activeCommand.trim(),
            }),
          );
        }
      }
    }
  }

  for (const [name, command] of Object.entries(rawHooks)) {
    const { hook, unhandled: hookUnhandled } = convertHook(name, hookSourceLabel, command);
    unhandled.push(...hookUnhandled);
    if (hookHasCommands(hook)) {
      hooks.push(hook);
    } else {
      unhandled.push(t('validate.hookEmpty', { name }));
    }
  }

  let lintStagedExtract: typeof LINT_STAGED_RC_JSON | undefined;
  if (lintStagedForm === LINT_STAGED_FORM_PACKAGE_JSON) {
    if (isRecord(pkg['lint-staged'])) {
      lintStagedExtract = LINT_STAGED_RC_JSON;
      sources.push({
        path: PKG_LINT_STAGED_FIELD,
        kind: SOURCE_KIND_PACKAGE_JSON_FIELD,
        role: SOURCE_ROLE_ACTIVE,
        handled: true,
      });
    } else {
      sources.push({
        path: PKG_LINT_STAGED_FIELD,
        kind: SOURCE_KIND_PACKAGE_JSON_FIELD,
        role: SOURCE_ROLE_ACTIVE,
        handled: false,
      });
      unhandled.push(t('validate.lintStagedFieldNotObject'));
    }
  } else if (lintStagedForm === LINT_STAGED_FORM_CONFIG_FILE) {
    for (const file of externalFiles) {
      unhandled.push(
        isJsonLintStagedFile(file)
          ? t('validate.externalLintStagedJson', { file })
          : t('validate.externalLintStagedNonJson', { file }),
      );
    }
  }

  if (isRecord(pkg.dependencies) && 'husky' in pkg.dependencies) {
    unhandled.push(t('validate.huskyInDeps'));
  }
  if (!vitePlusPresent) {
    unhandled.push(t('validate.vitePlusMissingForce', { command: installCommand }));
  }

  const plan: InternalPlan = {
    huskyForm,
    lintStagedForm,
    hooks,
    lintStagedExtract,
    created: [
      ...hooks.map((hook) => `${VITE_HOOKS_DIR}/${hook.name}`),
      ...(lintStagedExtract ? [lintStagedExtract] : []),
    ],
    modified: [PACKAGE_JSON],
    sources,
    unhandled,
    prepareNote: huskyForm === HUSKY_FORM_NONE ? undefined : prepareNoteFor(pkg),
    vitePlusPresent,
    installCommand: vitePlusPresent ? undefined : installCommand,
    packageJson: pkg,
    packageJsonRaw,
    huskyFieldValue: pkg.husky,
    lintStagedFieldValue: pkg['lint-staged'],
    externalLintStagedFiles: externalFiles,
  };

  // 7. 备份名冲突检查
  if (options.cleanup !== CLEANUP_REMOVE) {
    const conflicts = findBackupConflicts(dir, sources);
    if (conflicts.length > 0) {
      return {
        status: STATUS_BLOCKED,
        dir,
        code: BLOCKED_BACKUP_EXISTS,
        message: t('validate.backupExists', { conflicts: conflicts.join(sep) }),
        conflicts,
      };
    }
  }

  const needsCleanupChoice = sources.some(
    (source) => source.handled && source.path !== PKG_LINT_STAGED_FIELD,
  );
  return {
    status: STATUS_READY,
    dir,
    plan,
    missingChoices: options.cleanup === undefined && needsCleanupChoice ? ['cleanup'] : [],
  };
}
