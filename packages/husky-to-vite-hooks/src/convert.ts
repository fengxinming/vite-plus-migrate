import type { ConvertResult, SegmentResult } from './_types.ts';
import { VP_STAGED } from './constants.ts';
import { t } from './i18n.ts';
import type { MigratedHook } from './types.ts';

const LINT_STAGED_RE =
  /^(?:npx\s+|pnpm\s+(?:exec|dlx)\s+|yarn\s+|bunx\s+)?lint-staged(?:\s+(.*))?$/;
// 只删真正加载 husky.sh 的行（. / source + 路径以 husky.sh 结尾）与
// export HUSKY= 行；注释里提到 husky.sh 不删。
const BOILERPLATE_RE = /^(?:\.|source)\s+.*husky\.sh["']?\s*$|^export\s+HUSKY=/;
const SHELL_STRUCTURE_RE =
  /^(?:if|for|while|until|case|function|select)\b|^(?:then|do|done|fi|esac|else|elif)\b|^[{}]$/;
const HEREDOC_RE = /<<-?\s*['"]?([A-Za-z_][\w-]*)['"]?/;

function convertSegment(segment: string): SegmentResult {
  const match = LINT_STAGED_RE.exec(segment);
  if (match) {
    return { line: VP_STAGED, converted: true, droppedArgs: match[1]?.trim() || undefined };
  }
  return { line: segment, converted: false };
}

export function convertHook(name: string, source: string, raw: string): ConvertResult {
  const hook: MigratedHook = {
    name,
    source,
    lines: [],
    conversions: [],
    verbatim: [],
    removedBoilerplate: [],
  };
  const unhandled: Array<string> = [];
  let heredocEnd: string | undefined;

  for (const rawLine of raw.split(/\r?\n/)) {
    // heredoc 正文原样保留（含缩进），不逐行 trim、不转换。
    if (heredocEnd !== undefined) {
      hook.lines.push(rawLine);
      if (rawLine.trim() === heredocEnd) {
        heredocEnd = undefined;
      }
      continue;
    }
    const line = rawLine.trim();
    if (!line) {
      hook.lines.push(rawLine);
      continue;
    }
    if (line.startsWith('#!')) {
      continue;
    }
    if (line.startsWith('#')) {
      hook.lines.push(rawLine);
      continue;
    }
    if (BOILERPLATE_RE.test(line)) {
      hook.removedBoilerplate.push(line);
      continue;
    }

    const heredoc = HEREDOC_RE.exec(line);
    if (heredoc) {
      heredocEnd = heredoc[1];
      hook.lines.push(rawLine);
      hook.verbatim.push(line);
      continue;
    }

    const indent = rawLine.slice(0, rawLine.length - rawLine.trimStart().length);
    const isSimpleChain =
      line.includes('&&') && !/['"`]|\|\||[|<>;]/.test(line) && !SHELL_STRUCTURE_RE.test(line);
    if (isSimpleChain) {
      for (const segment of line
        .split('&&')
        .map((s) => s.trim())
        .filter(Boolean)) {
        const result = convertSegment(segment);
        hook.lines.push(indent + result.line);
        if (result.converted) {
          hook.conversions.push({ from: segment, to: result.line });
          if (result.droppedArgs) {
            unhandled.push(t('convert.droppedArgs', { name, args: result.droppedArgs }));
          }
        } else {
          hook.verbatim.push(segment);
        }
      }
      continue;
    }

    const result = convertSegment(line);
    if (result.converted) {
      hook.lines.push(indent + result.line);
      hook.conversions.push({ from: line, to: result.line });
      if (result.droppedArgs) {
        unhandled.push(t('convert.droppedArgs', { name, args: result.droppedArgs }));
      }
    } else {
      // 多行 shell / 自定义命令原样保留，不逐行 trim 改写。
      hook.lines.push(rawLine);
      hook.verbatim.push(line);
    }
  }

  // 去掉首尾空行，中间空行保留原样。
  while (hook.lines.length > 0 && hook.lines[0]?.trim() === '') {
    hook.lines.shift();
  }
  while (hook.lines.length > 0 && hook.lines.at(-1)?.trim() === '') {
    hook.lines.pop();
  }

  return { hook, unhandled };
}

export function hookHasCommands(hook: MigratedHook): boolean {
  return hook.lines.some((line) => {
    const trimmed = line.trim();
    return trimmed !== '' && !trimmed.startsWith('#');
  });
}
