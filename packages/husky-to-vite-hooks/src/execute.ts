// oxlint-disable no-console -- 控制台输出集中在 CLI 摘要与本文件（DESIGN §2.3）
import { chmodSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { InternalPlan, JsonObject, ResolvedOptions } from './_types.ts';
import { backupTargetFor } from './backup.ts';
import {
  CLEANUP_BACKUP,
  FIELD_DEV_DEPENDENCIES,
  FIELD_HUSKY,
  FIELD_LINT_STAGED,
  FIELD_PREPARE,
  FIELD_SCRIPTS,
  HUSKY_FORM_NONE,
  PACKAGE_JSON,
  PKG_HUSKY_FIELD,
  PKG_LINT_STAGED_FIELD,
  SOURCE_KIND_PACKAGE_JSON_FIELD,
  STATUS_MIGRATED,
  STATUS_READY,
  VITE_HOOKS_DIR,
  VP_CONFIG,
} from './constants.ts';
import { isRecord } from './forms/package-json.ts';
import { t } from './i18n.ts';
import { buildReport } from './report.ts';
import type { MigrateResult, ValidationResult } from './types.ts';
import { getInternalPlan } from './validate.ts';

// console 调用集中在 execute 结果输出与 CLI 摘要两处（DESIGN §2.3），
// logLevel 先定义不判断，控制台直接打印；将来接入日志包时全局替换 console.*。

function modifyPackageJson(plan: InternalPlan): JsonObject {
  const pkg = structuredClone(plan.packageJson);
  // prepare 只在检测到 husky 源（生效源或遗留源）时处理；仅 lint-staged 字段时不动（DESIGN §6.2）
  if (plan.huskyForm !== HUSKY_FORM_NONE) {
    const scripts: JsonObject = isRecord(pkg[FIELD_SCRIPTS]) ? pkg[FIELD_SCRIPTS] : {};
    const prepareValue = scripts[FIELD_PREPARE];
    const prepare = typeof prepareValue === 'string' ? prepareValue : undefined;
    if (prepare === undefined) {
      scripts[FIELD_PREPARE] = VP_CONFIG;
    } else if (prepare.includes(VP_CONFIG)) {
      // 不动
    } else if (/\bhusky\b/.test(prepare)) {
      scripts[FIELD_PREPARE] = VP_CONFIG;
    } else {
      scripts[FIELD_PREPARE] = `${VP_CONFIG} && ${prepare}`;
    }
    pkg[FIELD_SCRIPTS] = scripts;
  }

  // 只删已登记为源且 handled 的 husky 字段；未识别残留与未处理完的字段不删（DESIGN §6.3）
  const huskySource = plan.sources.find((s) => s.path === PKG_HUSKY_FIELD);
  if (huskySource?.handled) {
    delete pkg[FIELD_HUSKY];
  }
  const lintStagedSource = plan.sources.find((s) => s.path === PKG_LINT_STAGED_FIELD);
  if (lintStagedSource?.handled) {
    delete pkg[FIELD_LINT_STAGED];
  }
  const devDeps = pkg[FIELD_DEV_DEPENDENCIES];
  if (isRecord(devDeps)) {
    // devDependencies.husky 仅在 husky 源全部 handled 且无读不懂/无效残留时
    // 删除（DESIGN §6.1/§6.2）；残留保留时依赖也保留并已提示。
    const huskySources = plan.sources.filter((s) => s.path !== PKG_LINT_STAGED_FIELD);
    if (
      huskySources.length > 0 &&
      huskySources.every((s) => s.handled) &&
      !plan.keepHuskyDependency
    ) {
      delete devDeps[FIELD_HUSKY];
    }
  }
  return pkg;
}

function writePackageJson(dir: string, plan: InternalPlan): void {
  const indentMatch = /\n([ \t]+)"/.exec(plan.packageJsonRaw);
  const indent = indentMatch ? indentMatch[1] : '  ';
  const trailingNewline = plan.packageJsonRaw.endsWith('\n') ? '\n' : '';
  writeFileSync(
    join(dir, PACKAGE_JSON),
    JSON.stringify(modifyPackageJson(plan), null, indent) + trailingNewline,
  );
}

// 内部函数：照校验计划 + 定死参数执行，不重新校验。
export async function execute(
  validation: ValidationResult,
  options: ResolvedOptions,
): Promise<MigrateResult> {
  if (validation.status !== STATUS_READY) {
    throw new TypeError(t('execute.notReady', { status: validation.status }));
  }
  const dir = validation.dir;
  const plan = getInternalPlan(validation);
  if (!plan) {
    throw new TypeError(t('execute.notReady', { status: validation.status }));
  }
  const created: Array<string> = [];
  const modified: Array<string> = [];
  const deleted: Array<string> = [];
  const backups: Array<string> = [];

  // 写钩子
  if (plan.hooks.length > 0) {
    mkdirSync(join(dir, VITE_HOOKS_DIR), { recursive: true });
  }
  for (const hook of plan.hooks) {
    const path = join(dir, VITE_HOOKS_DIR, hook.name);
    writeFileSync(path, hook.lines.join('\n') + '\n', { mode: 0o755 });
    chmodSync(path, 0o755);
    created.push(`${VITE_HOOKS_DIR}/${hook.name}`);
  }

  // 抽 lint-staged 字段
  let lintStagedExtracted: string | undefined;
  if (plan.lintStagedExtract) {
    writeFileSync(
      join(dir, plan.lintStagedExtract),
      JSON.stringify(plan.lintStagedFieldValue, null, 2) + '\n',
    );
    created.push(plan.lintStagedExtract);
    lintStagedExtracted = join(dir, plan.lintStagedExtract);
  }

  // 改 package.json（本身不备份）
  writePackageJson(dir, plan);
  modified.push(PACKAGE_JSON);

  // 处置源文件
  for (const source of plan.sources) {
    if (!source.handled) {
      continue;
    } // 没处理完的源文件不删（§6.3）
    if (source.path === PKG_LINT_STAGED_FIELD) {
      continue;
    } // 已抽成正式文件
    if (options.cleanup === CLEANUP_BACKUP) {
      const target = backupTargetFor(source);
      if (!target) {
        continue;
      }
      if (source.kind === SOURCE_KIND_PACKAGE_JSON_FIELD) {
        writeFileSync(join(dir, target), JSON.stringify(plan.huskyFieldValue, null, 2) + '\n');
      } else {
        renameSync(join(dir, source.path.replace(/\/$/, '')), join(dir, target));
      }
      backups.push(target);
    } else {
      if (source.kind === SOURCE_KIND_PACKAGE_JSON_FIELD) {
        deleted.push(source.path);
      } else {
        rmSync(join(dir, source.path.replace(/\/$/, '')), { recursive: true, force: true });
        deleted.push(source.path);
      }
    }
  }

  const reportText = buildReport(dir, plan, options, {
    status: STATUS_MIGRATED,
    created,
    modified,
    deleted,
    backups,
  });
  let reportFile: string | undefined;
  if (options.reportFile) {
    writeFileSync(options.reportFile, reportText);
    reportFile = options.reportFile;
  }

  console.info(
    t('execute.done', {
      created: created.length,
      backups: backups.length,
      deleted: deleted.length,
    }),
  );
  if (lintStagedExtracted) {
    console.info(t('execute.extracted'));
  }
  for (const item of plan.unhandled) {
    console.warn(t('execute.unhandled', { item }));
  }

  return {
    status: STATUS_MIGRATED,
    dir,
    hooks: plan.hooks,
    verbatimCommands: plan.hooks.flatMap((hook) =>
      hook.verbatim.map((command) => ({ hook: hook.name, command })),
    ),
    lintStagedExtracted,
    created,
    modified,
    deleted,
    backups,
    unhandled: plan.unhandled,
    reportText,
    reportFile,
  };
}
