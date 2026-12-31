// 运行时常量集中定义。类型由常量派生（见 types.ts），不在这里放类型。

// 默认语言约定：实例未传 lang/fallback 且 messages 含该语言表时优先使用。
// 支持哪些语言由各实例传入的 messages 决定，这里不再固定白名单。
export const DEFAULT_LANG = 'zh-CN';

// 占位符默认定界符
export const DEFAULT_DELIMITERS = ['{', '}'] as const;
