// 公有类型：对外暴露的全部类型都在这里，index.ts 用 export * 导出。
// 只放类型声明，不放运行时常量（常量在 constants.ts，类型由常量派生）。

export type MessageParams = Record<string, string | number>;

// 语言集合 L 由传入的 messages 对象的 key 推导：传几张语言表就支持几种语言。
// 文案表：以基准语言表为 M，其余语言 Record<L, M> 约束 key 对齐，
// 少 key / 多 key 在 typecheck 时报错。
export interface CreateI18nOptions<L extends string, M extends Record<string, string>> {
  messages: Record<L, M>;
  // NoInfer：语言集合 L 只从 messages 的 key 推导，避免 lang/fallback 抢先定窄 L。
  lang?: NoInfer<L>;
  // 占位符定界符 [open, close]，默认 ['{', '}']；可配 ['{{', '}}']、['${', '}'] 等
  delimiters?: readonly [string, string];
  fallback?: NoInfer<L>;
}

export interface I18n<L extends string, M extends Record<string, string>> {
  // get/set 成对；setter 做合法性校验，非法值回退 fallback
  lang: L;
  t(key: keyof M & string, params?: MessageParams): string;
}
