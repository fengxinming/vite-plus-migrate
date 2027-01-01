# tiny-i18n-kit

给小包/CLI 用的轻量国际化：文案表查表、占位符插值、回退链，几十行核心，不引重型框架。

```ts
import { createI18n } from 'tiny-i18n-kit';

const zhCN = { hello: '你好 {name}' } as const;
const en: Record<keyof typeof zhCN, string> = { hello: 'hello {name}' };
const es: Record<keyof typeof zhCN, string> = { hello: 'hola {name}' };

// 传几张语言表就支持几种语言，语言码由 messages 的 key 决定
const i18n = createI18n({ messages: { 'zh-CN': zhCN, en, es } });
i18n.t('hello', { name: 'Jesse' }); // 你好 Jesse
i18n.lang = 'es';
i18n.t('hello', { name: 'Jesse' }); // hola Jesse
```

- `createI18n({ messages, lang?, delimiters?, fallback? })` 单参数对象；支持的语言由 `messages` 的 key 决定（要加 `es`、`de` 等直接在 `messages` 里补表，不用改库）。默认回退语言优先 `zh-CN`（实例里有该表时），否则取 `messages` 的第一个语言；回退链 当前语言 → fallback → 原样返回 key。
- `lang` get/set 成对，setter 校验非法值回退。
- 占位符定界符可配，默认 `{ }`，可配 `['{{', '}}']`、`['${', '}']`；参数名只认字母、数字、下划线（`{file-name}` 这类带连字符的名字不会被替换）；插值单次正则扫描，替换值不被重新扫描。
- key 约束是 TypeScript 编译检查，不是库运行时报错：其余语言表写 `Record<keyof typeof zhCN, string>` 注解后，少 key / 多 key 在编辑器和 typecheck 时报错；不写注解则不强制，运行时缺 key 按回退链走。
