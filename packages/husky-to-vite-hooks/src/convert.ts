import type { ConvertResult, SegmentResult } from './_types.ts';
import { VP_STAGED } from './constants.ts';
import { t } from './i18n.ts';
import type { MigratedHook } from './types.ts';

const LINT_STAGED_RE =
  /^(?:npx\s+|pnpm\s+(?:exec|dlx)\s+|yarn\s+|bunx\s+)?lint-staged(?:\s+(.*))?$/;
const BOILERPLATE_RE = /husky\.sh|^\s*export\s+HUSKY=/;
const SHELL_STRUCTURE_RE =
  /^(?:if|for|while|until|case|function|select)\b|^(?:then|do|done|fi|esac|else|elif)\b|^[{}]$/;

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

  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#!')) {
      continue;
    }
    if (BOILERPLATE_RE.test(line)) {
      hook.removedBoilerplate.push(line);
      continue;
    }
    if (line.startsWith('#')) {
      hook.lines.push(line);
      continue;
    }

    const isSimpleChain =
      line.includes('&&') && !/['"`]|\|\||[|<>;]/.test(line) && !SHELL_STRUCTURE_RE.test(line);
    if (isSimpleChain) {
      for (const segment of line
        .split('&&')
        .map((s) => s.trim())
        .filter(Boolean)) {
        const result = convertSegment(segment);
        hook.lines.push(result.line);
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
    hook.lines.push(result.line);
    if (result.converted) {
      hook.conversions.push({ from: line, to: result.line });
      if (result.droppedArgs) {
        unhandled.push(t('convert.droppedArgs', { name, args: result.droppedArgs }));
      }
    } else {
      hook.verbatim.push(line);
    }
  }

  return { hook, unhandled };
}

export function hookHasCommands(hook: MigratedHook): boolean {
  return hook.lines.some((line) => !line.startsWith('#'));
}
