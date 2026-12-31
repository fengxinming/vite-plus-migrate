import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  BACKUP_SUFFIX,
  HUSKY_BAK,
  HUSKYRC_BAK,
  PKG_HUSKY_FIELD,
  SOURCE_KIND_CONFIG_FILE,
  SOURCE_KIND_HUSKY_DIR,
} from './constants.ts';
import type { SourceFile } from './types.ts';

// 备份名：<原名>.bak，就一个名字，不递增、不覆盖（DESIGN §6.1）。
export function backupTargetFor(source: SourceFile): string | undefined {
  if (!source.handled) {
    return undefined;
  }
  if (source.kind === SOURCE_KIND_HUSKY_DIR) {
    return HUSKY_BAK;
  }
  if (source.kind === SOURCE_KIND_CONFIG_FILE) {
    return `${source.path}${BACKUP_SUFFIX}`;
  }
  if (source.path === PKG_HUSKY_FIELD) {
    return HUSKYRC_BAK;
  }
  return undefined; // lint-staged 字段抽正式文件，不备 .bak
}

// 目标备份名已被占用，或本轮多个源映射到同一备份名，都算冲突（DESIGN §4 第 7 步）。
export function findBackupConflicts(dir: string, sources: Array<SourceFile>): Array<string> {
  const counts = new Map<string, number>();
  for (const source of sources) {
    const target = backupTargetFor(source);
    if (target) {
      counts.set(target, (counts.get(target) ?? 0) + 1);
    }
  }
  const conflicts: Array<string> = [];
  for (const [target, count] of counts) {
    if (count > 1 || existsSync(join(dir, target))) {
      conflicts.push(target);
    }
  }
  return conflicts;
}
