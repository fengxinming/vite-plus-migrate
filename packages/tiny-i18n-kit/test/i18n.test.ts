import { describe, expect, it } from 'vite-plus/test';
import { createI18n } from '../src/index.ts';
import { DEFAULT_LANG } from '../src/constants.ts';

const zhCN = {
  hello: '你好，{name}',
  twice: '{name} 和 {name}',
  missing: '值是 {value}',
  onlyZh: '只有中文',
  proto: '值是 {toString}',
};
const en: typeof zhCN = {
  hello: 'Hello, {name}',
  twice: '{name} and {name}',
  missing: 'value is {value}',
  onlyZh: 'only zh',
  proto: 'value is {toString}',
};
const es: typeof zhCN = { ...en, hello: 'Hola, {name}' };
const de: typeof zhCN = { ...en, hello: 'Hallo, {name}' };
const messages = { 'zh-CN': zhCN, en };

describe('createI18n', () => {
  it('t() 插值', () => {
    const i18n = createI18n({ messages });
    expect(i18n.lang).toBe(DEFAULT_LANG);
    expect(i18n.t('hello', { name: 'Jesse' })).toBe('你好，Jesse');
  });

  it('值带占位符不连环替换', () => {
    const i18n = createI18n({ messages });
    expect(i18n.t('hello', { name: '{name}' })).toBe('你好，{name}');
  });

  it('重复占位符全部替换', () => {
    const i18n = createI18n({ messages });
    expect(i18n.t('twice', { name: 'a' })).toBe('a 和 a');
  });

  it('缺参时占位符原样保留', () => {
    const i18n = createI18n({ messages });
    expect(i18n.t('missing')).toBe('值是 {value}');
    expect(i18n.t('missing', {})).toBe('值是 {value}');
  });

  it('lang get/set 切换', () => {
    const i18n = createI18n({ messages, lang: 'en' });
    expect(i18n.t('hello', { name: 'Jesse' })).toBe('Hello, Jesse');
    i18n.lang = 'zh-CN';
    expect(i18n.lang).toBe('zh-CN');
    expect(i18n.t('hello', { name: 'Jesse' })).toBe('你好，Jesse');
  });

  it('非法 lang 回退', () => {
    // @ts-expect-error 故意传非法 lang，验证运行时回退
    const i18n = createI18n({ messages, lang: 'fr' });
    expect(i18n.lang).toBe(DEFAULT_LANG);
    // @ts-expect-error 故意传非法 lang，验证运行时回退
    i18n.lang = 'de';
    expect(i18n.lang).toBe(DEFAULT_LANG);
  });

  it('双大括号定界符', () => {
    const i18n = createI18n({
      messages: {
        'zh-CN': { hello: '你好，{{name}}' },
        en: { hello: 'Hello, {{name}}' },
      },
      delimiters: ['{{', '}}'],
    });
    expect(i18n.t('hello', { name: 'Jesse' })).toBe('你好，Jesse');
  });

  it('未知 key 原样返回，当前语言缺失回退基准语言', () => {
    const partialEn = { ...en };
    Reflect.deleteProperty(partialEn, 'onlyZh');
    const partial = createI18n({
      messages: {
        'zh-CN': zhCN,
        en: partialEn,
      },
      lang: 'en',
    });
    expect(partial.t('onlyZh')).toBe('只有中文');
    const i18n = createI18n({ messages });
    // @ts-expect-error 故意传未知 key，验证运行时原样返回
    expect(i18n.t('no.such.key')).toBe('no.such.key');
  });

  it('原型链键名作 key 时返回空字符串，自有定义则正常返回', () => {
    const i18n = createI18n({ messages });
    // @ts-expect-error 故意传未定义的原型链键名，验证不报错且返回空字符串
    expect(i18n.t('toString')).toBe('');
    // @ts-expect-error 同上，带参数也不抛错
    expect(i18n.t('toString', { x: 1 })).toBe('');
    const own = createI18n({
      messages: { 'zh-CN': { toString: '自有文案 {x}' }, en: { toString: 'own {x}' } },
    });
    expect(own.t('toString', { x: 1 })).toBe('自有文案 1');
  });

  it('原型链键名不会被当成占位符参数', () => {
    const i18n = createI18n({ messages });
    expect(i18n.t('proto', {})).toBe('值是 {toString}');
    expect(i18n.t('proto', { toString: '自定义' })).toBe('值是 自定义');
  });

  it('运行时缺当前语言表时 lang 回退到 fallback 语言', () => {
    const partial: Record<'zh-CN' | 'en', typeof zhCN> = { 'zh-CN': zhCN, en };
    Reflect.deleteProperty(partial, 'en');
    const i18n = createI18n({ messages: partial, lang: 'en' });
    expect(i18n.lang).toBe(DEFAULT_LANG);
    expect(i18n.t('hello', { name: 'Jesse' })).toBe('你好，Jesse');
  });

  it('非法 fallback 运行时回落到默认语言', () => {
    // @ts-expect-error 故意传非法 fallback，验证运行时归一化
    const i18n = createI18n({ messages, fallback: 'fr' });
    expect(i18n.lang).toBe(DEFAULT_LANG);
    // @ts-expect-error 故意传非法 lang，验证 setter 用的是归一后的 fallback
    i18n.lang = 'de';
    expect(i18n.lang).toBe(DEFAULT_LANG);
    expect(i18n.t('hello', { name: 'Jesse' })).toBe('你好，Jesse');
  });

  it('语言集合由 messages 的 key 推导，可自由加 es / de', () => {
    const i18n = createI18n({ messages: { 'zh-CN': zhCN, en, es, de }, lang: 'es' });
    expect(i18n.lang).toBe('es');
    expect(i18n.t('hello', { name: 'Jesse' })).toBe('Hola, Jesse');
    i18n.lang = 'de';
    expect(i18n.lang).toBe('de');
    expect(i18n.t('hello', { name: 'Jesse' })).toBe('Hallo, Jesse');
  });

  it('messages 不含 zh-CN 表时默认回退到第一个语言', () => {
    // @ts-expect-error 故意传不在语言集合里的 lang，验证回退到 messages 的第一个语言
    const i18n = createI18n({ messages: { en, es }, lang: 'fr' });
    expect(i18n.lang).toBe('en');
    expect(i18n.t('hello', { name: 'Jesse' })).toBe('Hello, Jesse');
  });
});
