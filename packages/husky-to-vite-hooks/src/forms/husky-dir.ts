import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { HuskyDirRead } from '../_types.ts';
import { GIT_HOOK_NAMES, HUSKY_DIR } from '../constants.ts';

const GIT_HOOKS = new Set<string>(GIT_HOOK_NAMES);

export function readHuskyDir(dir: string): HuskyDirRead {
  const huskyDir = join(dir, HUSKY_DIR);
  const hooks: Record<string, string> = {};
  const nonHookFiles: Array<string> = [];
  for (const entry of readdirSync(huskyDir)) {
    const path = join(huskyDir, entry);
    if (!statSync(path).isFile()) {
      if (entry !== '_') {
        nonHookFiles.push(`${HUSKY_DIR}/${entry}/`);
      }
      continue;
    }
    if (GIT_HOOKS.has(entry)) {
      hooks[entry] = readFileSync(path, 'utf8');
    } else {
      nonHookFiles.push(`${HUSKY_DIR}/${entry}`);
    }
  }
  return { hooks, nonHookFiles };
}
