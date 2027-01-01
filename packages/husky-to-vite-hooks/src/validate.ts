import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { HuskyCandidate, InternalPlan, JsonObject } from './_types.ts';
import { findBackupConflicts } from './backup.ts';
import {
  BLOCKED_BACKUP_EXISTS,
  BLOCKED_CONFLICT,
  BLOCKED_NO_HUSKY_FOUND,
  BLOCKED_NOT_A_PROJECT,
  BLOCKED_UNSUPPORTED_FORM,
  BLOCKED_VITE_PLUS_NOT_INSTALLED,
  BUN_LOCK,
  BUN_LOCKB,
  CLEANUP_MODES,
  CLEANUP_REMOVE,
  DEFAULT_LANG,
  FIELD_DEPENDENCIES,
  FIELD_DEV_DEPENDENCIES,
  FIELD_HUSKY,
  FIELD_LINT_STAGED,
  FIELD_PREPARE,
  FIELD_SCRIPTS,
  FIELD_VITE_PLUS,
  HUSKY_DIR,
  HUSKY_DIR_PATH,
  HUSKY_FORM_HUSKYRC,
  HUSKY_FORM_HUSKY_DIR,
  HUSKY_FORM_NONE,
  HUSKY_FORM_PACKAGE_JSON,
  HUSKYRC_SUPPORTED,
  HUSKYRC_UNSUPPORTED,
  INSTALL_VITE_PLUS_BUN,
  INSTALL_VITE_PLUS_NPM,
  INSTALL_VITE_PLUS_PNPM,
  INSTALL_VITE_PLUS_YARN,
  LINT_STAGED_FORM_CONFIG_FILE,
  LINT_STAGED_FORM_NONE,
  LINT_STAGED_FORM_PACKAGE_JSON,
  LINT_STAGED_KIND_JSON,
  LINT_STAGED_KIND_YAML,
  LINT_STAGED_RC_JSON,
  MISSING_CLEANUP,
  NODE_MODULES_VITE_PLUS_PACKAGE,
  PACKAGE_JSON,
  PKG_HUSKY_FIELD,
  PKG_LINT_STAGED_FIELD,
  PNPM_LOCK,
  SOURCE_KIND_CONFIG_FILE,
  SOURCE_KIND_HUSKY_DIR,
  SOURCE_KIND_PACKAGE_JSON_FIELD,
  SOURCE_ROLE_ACTIVE,
  STATUS_ALREADY_MIGRATED,
  STATUS_BLOCKED,
  STATUS_READY,
  VITE_HOOKS_DIR,
  VP_CONFIG,
  YARN_LOCK,
} from './constants.ts';
import { convertHook, hookHasCommands } from './convert.ts';
import { readHuskyDir } from './forms/husky-dir.ts';
import { findFiles, isHuskyrcJsFile, readHuskyrc } from './forms/huskyrc.ts';
import { findExternalLintStagedFiles, lintStagedFileKind } from './forms/lint-staged.ts';
import { huskyHooksFromPackageJson, isRecord } from './forms/package-json.ts';
import { i18n, t } from './i18n.ts';
import type {
  HuskyForm,
  LintStagedForm,
  MigrateOptions,
  SourceFile,
  SourceKind,
  ValidationResult,
} from './types.ts';

// 内部计划不进公开 ValidationResult（plan 只给 MigrationPlan），
// execute 按校验结果对象取回同一份内部计划。
const internalPlans = new WeakMap<ValidationResult, InternalPlan>();

export function getInternalPlan(validation: ValidationResult): InternalPlan | undefined {
  return internalPlans.get(validation);
}

function installCommandFor(dir: string): string {
  if (existsSync(join(dir, PNPM_LOCK))) {
    return INSTALL_VITE_PLUS_PNPM;
  }
  if (existsSync(join(dir, YARN_LOCK))) {
    return INSTALL_VITE_PLUS_YARN;
  }
  if (existsSync(join(dir, BUN_LOCK)) || existsSync(join(dir, BUN_LOCKB))) {
    return INSTALL_VITE_PLUS_BUN;
  }
  return INSTALL_VITE_PLUS_NPM;
}

function prepareNoteFor(pkg: JsonObject): string | undefined {
  const scripts = isRecord(pkg[FIELD_SCRIPTS]) ? pkg[FIELD_SCRIPTS] : {};
  const prepareValue = scripts[FIELD_PREPARE];
  const prepare = typeof prepareValue === 'string' ? prepareValue : undefined;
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

interface CandidateInput {
  form: HuskyForm;
  path: string;
  kind: SourceKind;
  rawHooks: Record<string, string>;
  // 已格式化好的无效条目说明（白名单外、空命令、非字符串等）
  invalid: Array<string>;
  // 形态级提示（非钩子文件、JS 配置已执行等），不影响 handled
  notes: Array<string>;
  // 无有效钩子时进 traces 的形态说明
  emptyTrace: string;
}

// 评估一个形态：至少 1 个可迁移钩子（白名单名 + 转换后有实际命令）才有效。
// 空钩子（只有 shebang/husky.sh 样板行/注释/空命令）不算有效，继续往下找。
function evaluateCandidate(
  input: CandidateInput,
  traces: Array<string>,
): HuskyCandidate | undefined {
  const hooks = [];
  const emptyNames: Array<string> = [];
  const convertUnhandled: Array<string> = [];
  for (const [name, command] of Object.entries(input.rawHooks)) {
    const { hook, unhandled } = convertHook(name, input.path, command);
    convertUnhandled.push(...unhandled);
    if (hookHasCommands(hook)) {
      hooks.push(hook);
    } else {
      emptyNames.push(name);
    }
  }
  const problems = [...input.invalid];
  if (emptyNames.length > 0) {
    problems.push(
      t('validate.emptyHooks', {
        source: input.path,
        hooks: emptyNames.join(t('common.listSep')),
      }),
    );
  }
  if (hooks.length === 0) {
    traces.push(input.emptyTrace, ...problems, ...input.notes);
    return undefined;
  }
  return {
    form: input.form,
    hooks,
    handled: problems.length === 0,
    unhandled: [...problems, ...convertUnhandled, ...input.notes],
    source: {
      path: input.path,
      kind: input.kind,
      role: SOURCE_ROLE_ACTIVE,
      handled: problems.length === 0,
    },
  };
}

export async function validate(options: MigrateOptions = {}): Promise<ValidationResult> {
  // lang 每次调用都设置：没传设默认值（en），不残留上次调用的语言。
  i18n.lang = options.lang ?? DEFAULT_LANG;
  if (options.cleanup !== undefined && !CLEANUP_MODES.some((mode) => mode === options.cleanup)) {
    throw new TypeError(t('validate.cleanupInvalid', { value: String(options.cleanup) }));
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
  if (isRecord(pkg[FIELD_DEPENDENCIES])) {
    Object.assign(deps, pkg[FIELD_DEPENDENCIES]);
  }
  if (isRecord(pkg[FIELD_DEV_DEPENDENCIES])) {
    Object.assign(deps, pkg[FIELD_DEV_DEPENDENCIES]);
  }
  const vitePlusPresent =
    FIELD_VITE_PLUS in deps || existsSync(join(dir, NODE_MODULES_VITE_PLUS_PACKAGE));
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

  // 3. 迁过了吗（.vite-hooks 已有直接报已迁移，不查备份、不重复迁）
  const viteHooks = join(dir, VITE_HOOKS_DIR);
  if (existsSync(viteHooks) && statSync(viteHooks).isDirectory()) {
    return { status: STATUS_ALREADY_MIGRATED, dir };
  }

  // 4. husky 形态：从高版本到低版本检测
  //    .husky/ 目录 → .huskyrc 系列文件 → package.json husky 字段。
  //    有效形态恰好 1 个才生效；多于 1 个共存判 CONFLICT 阻塞，
  //    提示保留一个、删其余再重跑，不自动选、不自动删。
  //    无效/空/读不懂的形态是痕迹：保留原样并提示，不挡其他迁移。
  const traces: Array<string> = [];
  const hasLintStagedField = FIELD_LINT_STAGED in pkg;
  const huskyrcFiles = findFiles(dir, HUSKYRC_SUPPORTED);
  const unsupportedFiles = findFiles(dir, HUSKYRC_UNSUPPORTED);
  for (const file of unsupportedFiles) {
    traces.push(t('validate.unsupportedYamlTs', { file }));
  }

  // 4.1 .husky/ 目录（v5–v9）
  let dirCandidate: HuskyCandidate | undefined;
  const hasHuskyDir =
    existsSync(join(dir, HUSKY_DIR)) && statSync(join(dir, HUSKY_DIR)).isDirectory();
  if (hasHuskyDir) {
    const read = readHuskyDir(dir);
    dirCandidate = evaluateCandidate(
      {
        form: HUSKY_FORM_HUSKY_DIR,
        path: HUSKY_DIR_PATH,
        kind: SOURCE_KIND_HUSKY_DIR,
        rawHooks: read.hooks,
        invalid: [],
        notes: read.nonHookFiles.map((file) => t('validate.nonHookFile', { file })),
        emptyTrace: t('validate.huskyDirEmpty'),
      },
      traces,
    );
  }

  // 4.2 .huskyrc 系列文件（v1–v4）：JSON 静态读；JS 加载会执行目标项目代码，
  //     已有其他有效形态时不加载、直接按共存形态计入 CONFLICT。
  const huskyrcCandidates: Array<HuskyCandidate> = [];
  const jsFiles = huskyrcFiles.filter((file) => isHuskyrcJsFile(file));
  for (const file of huskyrcFiles.filter((name) => !isHuskyrcJsFile(name))) {
    const read = await readHuskyrc(dir, file);
    if (read.parseError) {
      traces.push(t('validate.huskyrcParseFail', { file, error: read.parseError }));
      continue;
    }
    const candidate = evaluateCandidate(
      {
        form: HUSKY_FORM_HUSKYRC,
        path: file,
        kind: SOURCE_KIND_CONFIG_FILE,
        rawHooks: read.hooks,
        invalid: read.invalid.map((item) => t('validate.huskyrcInvalid', { file, item })),
        notes: [],
        emptyTrace: t('validate.huskyrcEmptyHooks', { file }),
      },
      traces,
    );
    if (candidate) {
      huskyrcCandidates.push(candidate);
    }
  }
  // JS 配置要不要加载，取决于有没有其他有效形态，package.json 形态（4.3）
  // 也算。这里只静态探测它是否有效（不产生 traces），正式评估在 4.3。
  const pkgHooks = FIELD_HUSKY in pkg ? huskyHooksFromPackageJson(pkg) : undefined;
  const pkgWillBeValid =
    pkgHooks !== undefined &&
    Object.entries(pkgHooks.hooks).some(([name, command]) =>
      hookHasCommands(convertHook(name, PKG_HUSKY_FIELD, command).hook),
    );
  const knownValid =
    [dirCandidate, ...huskyrcCandidates].filter(Boolean).length + (pkgWillBeValid ? 1 : 0);
  if (jsFiles.length > 0 && knownValid > 0) {
    for (const file of jsFiles) {
      huskyrcCandidates.push({
        form: HUSKY_FORM_HUSKYRC,
        hooks: [],
        handled: false,
        unhandled: [],
        source: {
          path: file,
          kind: SOURCE_KIND_CONFIG_FILE,
          role: SOURCE_ROLE_ACTIVE,
          handled: false,
        },
      });
    }
  } else {
    for (const [index, file] of jsFiles.entries()) {
      const read = await readHuskyrc(dir, file);
      if (read.parseError) {
        traces.push(t('validate.huskyrcParseFail', { file, error: read.parseError }));
        continue;
      }
      const candidate = evaluateCandidate(
        {
          form: HUSKY_FORM_HUSKYRC,
          path: file,
          kind: SOURCE_KIND_CONFIG_FILE,
          rawHooks: read.hooks,
          invalid: read.invalid.map((item) => t('validate.huskyrcInvalid', { file, item })),
          notes: read.executedCode ? [t('validate.huskyrcExecuted', { file })] : [],
          emptyTrace: t('validate.huskyrcEmptyHooks', { file }),
        },
        traces,
      );
      if (candidate) {
        huskyrcCandidates.push(candidate);
        // 已有一个有效 JS 形态，其余 JS 文件按共存计入，不再加载执行。
        for (const rest of jsFiles.slice(index + 1)) {
          huskyrcCandidates.push({
            form: HUSKY_FORM_HUSKYRC,
            hooks: [],
            handled: false,
            unhandled: [],
            source: {
              path: rest,
              kind: SOURCE_KIND_CONFIG_FILE,
              role: SOURCE_ROLE_ACTIVE,
              handled: false,
            },
          });
        }
        break;
      }
    }
  }

  // 4.3 package.json 的 husky.hooks（v3/v4）
  let pkgCandidate: HuskyCandidate | undefined;
  if (FIELD_HUSKY in pkg) {
    if (pkgHooks) {
      pkgCandidate = evaluateCandidate(
        {
          form: HUSKY_FORM_PACKAGE_JSON,
          path: PKG_HUSKY_FIELD,
          kind: SOURCE_KIND_PACKAGE_JSON_FIELD,
          rawHooks: pkgHooks.hooks,
          invalid: pkgHooks.invalid.map((item) => t('validate.pkgHooksInvalid', { item })),
          notes: [],
          emptyTrace: t('validate.pkgHooksEmpty'),
        },
        traces,
      );
    } else {
      traces.push(t('validate.pkgHuskyResidual'));
    }
  }

  const candidates = [dirCandidate, ...huskyrcCandidates, pkgCandidate].filter(
    (candidate): candidate is HuskyCandidate => candidate !== undefined,
  );
  if (candidates.length > 1) {
    const conflicts = candidates.map((candidate) => candidate.source.path);
    return {
      status: STATUS_BLOCKED,
      dir,
      code: BLOCKED_CONFLICT,
      message: t('validate.conflictHusky', {
        forms: candidates
          .map((candidate) => `${candidate.source.path} (${candidate.form})`)
          .join(sep),
      }),
      conflicts,
    };
  }
  const active = candidates[0];

  let huskyForm: HuskyForm = HUSKY_FORM_NONE;
  if (!active) {
    // 无效痕迹不挡 lint-staged 字段抽取；没有字段可抽才阻塞。
    if (!hasLintStagedField) {
      if (traces.length > 0) {
        return {
          status: STATUS_BLOCKED,
          dir,
          code: BLOCKED_UNSUPPORTED_FORM,
          message: t('validate.unsupportedForm', { traces: traces.join(sep) }),
        };
      }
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

  // 6. 生成计划
  const sources: Array<SourceFile> = [];
  const unhandled: Array<string> = [...traces];
  const hooks = active ? active.hooks : [];
  if (active) {
    sources.push(active.source);
    unhandled.push(...active.unhandled);
  }

  let lintStagedExtract: typeof LINT_STAGED_RC_JSON | undefined;
  if (lintStagedForm === LINT_STAGED_FORM_PACKAGE_JSON) {
    if (isRecord(pkg[FIELD_LINT_STAGED])) {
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
      const kind = lintStagedFileKind(dir, file);
      unhandled.push(
        kind === LINT_STAGED_KIND_JSON
          ? t('validate.externalLintStagedJson', { file })
          : kind === LINT_STAGED_KIND_YAML
            ? t('validate.externalLintStagedYaml', { file })
            : t('validate.externalLintStagedNonJson', { file }),
      );
    }
  }

  if (isRecord(pkg[FIELD_DEPENDENCIES]) && FIELD_HUSKY in pkg[FIELD_DEPENDENCIES]) {
    unhandled.push(t('validate.huskyInDeps'));
  }
  if (!vitePlusPresent) {
    unhandled.push(t('validate.vitePlusMissingForce', { command: installCommand }));
  }

  // 读不懂/无效的 husky 配置残留着时不删 husky 依赖，并提示。
  const keepHuskyDependency = traces.length > 0 || (active !== undefined && !active.handled);
  const devDeps = pkg[FIELD_DEV_DEPENDENCIES];
  if (active && keepHuskyDependency && isRecord(devDeps) && FIELD_HUSKY in devDeps) {
    unhandled.push(t('validate.keepHuskyDep'));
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
    huskyFieldValue: pkg[FIELD_HUSKY],
    lintStagedFieldValue: pkg[FIELD_LINT_STAGED],
    externalLintStagedFiles: externalFiles,
    keepHuskyDependency,
  };

  // 7. 备份名冲突最后查：形态全部校验确认可迁移之后才查备份；
  //    已存在直接阻塞提示，不循环、不增量 .bak.1。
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
  const publicPlan = {
    huskyForm: plan.huskyForm,
    lintStagedForm: plan.lintStagedForm,
    hooks: plan.hooks,
    lintStagedExtract: plan.lintStagedExtract,
    created: plan.created,
    modified: plan.modified,
    sources: plan.sources,
    unhandled: plan.unhandled,
    prepareNote: plan.prepareNote,
    vitePlusPresent: plan.vitePlusPresent,
    installCommand: plan.installCommand,
  };
  const result: ValidationResult = {
    status: STATUS_READY,
    dir,
    plan: publicPlan,
    missingChoices: options.cleanup === undefined && needsCleanupChoice ? [MISSING_CLEANUP] : [],
  };
  internalPlans.set(result, plan);
  return result;
}
