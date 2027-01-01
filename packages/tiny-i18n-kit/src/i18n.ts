// i18n 核心：文案表查表 + 占位符插值 + 回退链，纯逻辑不依赖环境。
// 插值用单次正则扫描：文本只扫一遍，替换进去的值不会被重新扫描，
// 参数值里带占位符字样也不会被连环替换。
import { DEFAULT_DELIMITERS, DEFAULT_LANG } from './constants.ts';
import type { CreateI18nOptions, I18n, MessageParams } from './types.ts';

// 语言码是否属于该实例的 messages（只看自有 key，不认原型链）。
function isLangIn<L extends string, V>(messages: Record<L, V>, value: unknown): value is L {
  return typeof value === 'string' && Object.hasOwn(messages, value);
}

// 解析 fallback：优先传入值 → 默认语言（本实例有该表时）→ messages 的第一个语言。
function resolveFallback<L extends string, V>(
  messages: Record<L, V>,
  candidate: unknown,
): L | undefined {
  if (isLangIn(messages, candidate)) {
    return candidate;
  }
  if (isLangIn(messages, DEFAULT_LANG)) {
    return DEFAULT_LANG;
  }
  for (const code of Object.keys(messages)) {
    if (isLangIn(messages, code)) {
      return code;
    }
  }
  return undefined;
}

function escapeRegExp(text: string): string {
  return text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
}

export function createI18n<L extends string, M extends Record<string, string>>(
  options: CreateI18nOptions<L, M>,
): I18n<L, M> {
  const { messages } = options;
  const fallback = resolveFallback(messages, options.fallback);
  if (fallback === undefined) {
    throw new RangeError('messages must contain at least one language table');
  }
  // 合法性只看当前实例的 messages：传了哪几张表，就支持哪几种语言。
  const resolveLang = (value: unknown): L => (isLangIn(messages, value) ? value : fallback);
  const [open, close] = options.delimiters ?? DEFAULT_DELIMITERS;
  // 正则创建时拼一次，后面每次 t() 只把 lastIndex 置零，不反复构造。
  const pattern = new RegExp(`${escapeRegExp(open)}(\\w+)${escapeRegExp(close)}`, 'g');
  let lang = resolveLang(options.lang);

  return {
    get lang(): L {
      return lang;
    },
    set lang(next: L) {
      lang = resolveLang(next);
    },
    t(key: keyof M & string, params?: MessageParams): string {
      // 回退链：当前语言 → 回退语言 → 原样返回 key
      // 只认语言表自有 key：toString 等原型链键名未自有定义时返回空字符串，
      // 不把 Object.prototype 上的函数当文案，也不报错。
      // 运行时 messages 可能缺某个语言表（绕过类型传入），缺表时按回退链走。
      const lookup = (table: Partial<M> | undefined): string | undefined =>
        table && Object.hasOwn(table, key) ? table[key] : undefined;
      const text = lookup(messages[lang]) ?? lookup(messages[fallback]) ?? (key in {} ? '' : key);
      if (!params) {
        return text;
      }
      pattern.lastIndex = 0;
      // 只认自有属性：避免 {toString} 这类原型链键名被误当成参数。
      return text.replace(pattern, (match, name: string) =>
        Object.hasOwn(params, name) ? String(params[name]) : match,
      );
    },
  };
}
