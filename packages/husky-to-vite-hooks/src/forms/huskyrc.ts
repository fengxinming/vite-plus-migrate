import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { HuskyrcRead } from '../_types.ts';
import { t } from '../i18n.ts';
import { isRecord, readHooksObject } from './package-json.ts';

export function findFiles(dir: string, names: ReadonlyArray<string>): Array<string> {
  return names.filter((name) => existsSync(join(dir, name)));
}

// JS 形态配置（`.js` / `.cjs`，含 husky.config.js）：加载会执行目标项目代码（DESIGN §8.2）
export function isHuskyrcJsFile(file: string): boolean {
  return file.endsWith('.js') || file.endsWith('.cjs');
}

export async function readHuskyrc(dir: string, file: string): Promise<HuskyrcRead> {
  const path = join(dir, file);
  let config: unknown;
  let executedCode = false;
  try {
    if (isHuskyrcJsFile(file)) {
      // 加载 JS 配置会执行目标项目代码（DESIGN §8.2，README 与报告明示）
      executedCode = true;
      const mod: unknown = await import(pathToFileURL(path).href);
      config = isRecord(mod) ? (mod.default ?? mod) : mod;
    } else {
      config = JSON.parse(readFileSync(path, 'utf8')) as unknown;
    }
  } catch (error) {
    return {
      file,
      hooks: {},
      invalid: [],
      executedCode,
      parseError: error instanceof Error ? error.message : String(error),
    };
  }
  const hooksValue = isRecord(config)
    ? 'hooks' in config
      ? config.hooks
      : isRecord(config.husky)
        ? config.husky.hooks
        : undefined
    : undefined;
  if (hooksValue === undefined) {
    return { file, hooks: {}, invalid: [t('forms.noHooksInConfig')], executedCode };
  }
  return { file, executedCode, ...readHooksObject(hooksValue) };
}
