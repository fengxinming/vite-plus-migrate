import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  LINT_STAGED_KIND_JSON,
  LINT_STAGED_KIND_OTHER,
  LINT_STAGED_KIND_YAML,
  LINT_STAGED_RC,
  LINT_STAGED_RC_JSON,
} from '../constants.ts';

const EXTERNAL_RE = /^\.lintstagedrc(\..+)?$|^lint-staged\.config\..+$/;

// 外部 lint-staged 配置文件只检测存在（判并存、报告说明），不处置内容。
export function findExternalLintStagedFiles(dir: string): Array<string> {
  return readdirSync(dir)
    .filter((name) => EXTERNAL_RE.test(name))
    .sort();
}

// 裸 .lintstagedrc 按内容判：能 JSON.parse 的是 JSON，否则当 YAML
// （只提示引导用户自己转，不自动迁）。带扩展名的按扩展名判。
export function lintStagedFileKind(
  dir: string,
  name: string,
): typeof LINT_STAGED_KIND_JSON | typeof LINT_STAGED_KIND_YAML | typeof LINT_STAGED_KIND_OTHER {
  if (name === LINT_STAGED_RC_JSON) {
    return LINT_STAGED_KIND_JSON;
  }
  if (name !== LINT_STAGED_RC) {
    return LINT_STAGED_KIND_OTHER;
  }
  try {
    JSON.parse(readFileSync(join(dir, name), 'utf8'));
    return LINT_STAGED_KIND_JSON;
  } catch {
    return LINT_STAGED_KIND_YAML;
  }
}
