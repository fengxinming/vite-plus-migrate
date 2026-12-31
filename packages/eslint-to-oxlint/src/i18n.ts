// 本包 i18n 实例：核心在 tiny-i18n-kit 包，文案表在 locales/。
import { createI18n } from 'tiny-i18n-kit';
import { en } from './locales/en.ts';
import { zhCN } from './locales/zh-CN.ts';
import type { Lang } from './types.ts';

const messages: Record<Lang, typeof en> = { 'zh-CN': zhCN, en };
export const i18n = createI18n({ messages });
// oxlint-disable-next-line typescript/unbound-method
export const t = i18n.t;
