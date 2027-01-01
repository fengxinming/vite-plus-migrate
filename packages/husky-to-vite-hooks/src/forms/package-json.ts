import type { HooksRead, JsonObject } from '../_types.ts';
import { FIELD_HOOKS, FIELD_HUSKY, GIT_HOOK_NAMES } from '../constants.ts';
import { t } from '../i18n.ts';

const GIT_HOOKS = new Set<string>(GIT_HOOK_NAMES);

export function isRecord(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// 钩子名只认 git 白名单（防 ../../x 路径穿越写到项目外），
// 空命令不算可迁移钩子；不合规条目进 invalid 并提示，源文件保留。
export function readHooksObject(value: unknown): HooksRead {
  const hooks: Record<string, string> = {};
  const invalid: Array<string> = [];
  if (!isRecord(value)) {
    return { hooks, invalid: [t('forms.hooksNotObject')] };
  }
  for (const [name, command] of Object.entries(value)) {
    if (!GIT_HOOKS.has(name)) {
      invalid.push(t('forms.hookNameNotAllowed', { name }));
    } else if (typeof command !== 'string') {
      invalid.push(t('forms.hookCommandNotString', { name }));
    } else if (command.trim() === '') {
      invalid.push(t('forms.hookCommandEmpty', { name }));
    } else {
      hooks[name] = command;
    }
  }
  return { hooks, invalid };
}

// package.json 形态：husky.hooks（v3/v4）
export function huskyHooksFromPackageJson(pkg: JsonObject): HooksRead | undefined {
  const husky = pkg[FIELD_HUSKY];
  if (!isRecord(husky) || !(FIELD_HOOKS in husky)) {
    return undefined;
  }
  return readHooksObject(husky[FIELD_HOOKS]);
}
