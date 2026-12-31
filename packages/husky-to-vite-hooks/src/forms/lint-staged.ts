import { readdirSync } from 'node:fs';
import { LINT_STAGED_RC_JSON } from '../constants.ts';

const EXTERNAL_RE = /^\.lintstagedrc(\..+)?$|^lint-staged\.config\..+$/;
const LINT_STAGED_RC = '.lintstagedrc';

// 外部 lint-staged 配置文件只检测存在（判并存、报告说明），不读内容。
export function findExternalLintStagedFiles(dir: string): Array<string> {
  return readdirSync(dir)
    .filter((name) => EXTERNAL_RE.test(name))
    .sort();
}

export function isJsonLintStagedFile(name: string): boolean {
  return name === LINT_STAGED_RC || name === LINT_STAGED_RC_JSON;
}
