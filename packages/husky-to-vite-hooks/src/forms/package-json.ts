import type { HooksRead, JsonObject } from '../_types.ts';
import { t } from '../i18n.ts';

export function isRecord(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readHooksObject(value: unknown): HooksRead {
  const hooks: Record<string, string> = {};
  const invalid: Array<string> = [];
  if (!isRecord(value)) {
    return { hooks, invalid: [t('forms.hooksNotObject')] };
  }
  for (const [name, command] of Object.entries(value)) {
    if (typeof command === 'string') {
      hooks[name] = command;
    } else {
      invalid.push(t('forms.hookCommandNotString', { name }));
    }
  }
  return { hooks, invalid };
}

// package.json 形态：husky.hooks（v3/v4）
export function huskyHooksFromPackageJson(pkg: JsonObject): HooksRead | undefined {
  if (!isRecord(pkg.husky) || !('hooks' in pkg.husky)) {
    return undefined;
  }
  return readHooksObject(pkg.husky.hooks);
}
