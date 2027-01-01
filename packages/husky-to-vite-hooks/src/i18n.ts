// 本包 i18n 实例：核心在 tiny-i18n-kit 包，文案表在 locales/。
import { createI18n } from 'tiny-i18n-kit';
import { DEFAULT_LANG, LANG_EN, LANG_ZH_CN } from './constants.ts';
import { en } from './locales/en.ts';
import { zhCN } from './locales/zh-CN.ts';
import type { Lang } from './types.ts';

// 用本包语言清单约束 messages：清单加了语言却漏补文案表会在 typecheck 时报错。
const messages: Record<Lang, typeof en> = { [LANG_EN]: en, [LANG_ZH_CN]: zhCN };
export const i18n = createI18n({ messages, lang: DEFAULT_LANG, fallback: DEFAULT_LANG });
// oxlint-disable-next-line typescript/unbound-method
export const t = i18n.t;
