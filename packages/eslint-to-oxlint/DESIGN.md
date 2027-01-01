# eslint-to-oxlint 设计文档

把已有项目的 ESLint 规则迁移到 Oxlint，生成 `.oxlintrc.json` 和迁移报告。

## 怎么做

- flat（`eslint.config.*`）：动态 import 目标项目配置，交官方 `@oxlint/migrate`（`withNursery` + `typeAware`，与 `vp migrate` 默认一致），reporter 收集跳过规则与警告进报告；生成后按 oxlint schema 核对选项键，做已知适配（eqeqeq `allow-null` 等），改动记进报告。
- legacy（`.eslintrc*` / package.json `eslintConfig`）：调 ESLint 官方 `LegacyESLint.calculateConfigForFile`（`eslint/use-at-your-own-risk`，故 eslint 锁 ^9）展开 extends，`.js`/`.ts` 双探针（ts 失败降级 js + 警告），逐条映射：off → 报告；格式类 → 报告带 oxfmt 提示；改名例外表 + 插件前缀映射拼候选名，再查本包 oxlint 依赖的 `configuration_schema.json` 确认存在；查不到 → 不支持进报告。同名去重插件版优先。js 为 base rules，ts 差异生成 overrides，plugins 跟规则前缀并带默认集。
- 不静默丢弃：每条展开规则去向五类全覆盖（已迁移/格式类/不支持/off/去重），报告数字对上账。

## 校验与执行

公开 `validate(options?)` / `migrate(options?)`，options 同形：`dir`、`out`、`dryRun`、`logLevel`、`reportFile`、`lang`，全可选。CLI 缺参弹窗选择，API 缺参用默认值（logLevel `silent`、reportFile 不写、`lang` 默认 `en`——发 npm 默认英文，用户自己用时传 `zh-CN`；每次调用都设置 lang、没传设默认值，不残留上次语言），确认只在 CLI 层。

validate 只检测不写文件，顺序：目录存在 → 形态检测 → 备份冲突（输出已存在且 `.bak` 也已存在 `BACKUP_EXISTS`）。形态检测先从高版本形态开始：先查 flat（`eslint.config.*`），没有完全匹配再向下查 legacy（`.eslintrc*` / package.json `eslintConfig`）。这是检测顺序，不是优先取舍：flat+legacy 共存仍是 `CONFLICT` 阻塞，不自动选、不自动删，提示文案列出共存的两个形态文件，指导用户先保留其中一个版本、删掉另一个再重新运行；CLI 打印指导并退出，API reject 带 code；都没有 `NO_ESLINT_CONFIG`；同形态多份取优先级第一份并警告忽略了哪份。返回 `ready`（带 plan）或 `blocked`（code/message/conflicts）。

migrate 内部先 validate，blocked 抛带 code 的错误；ready 后执行：输出已存在先 copy 到 `.bak` 再覆盖（绝不覆盖已有备份、不增量命名），写报告（reportFile `true`=默认名、`string`=路径、其余不写），dryRun 只组装报告不写文件。CLI 遇 `BACKUP_EXISTS` 弹窗问清理已有备份还是退出，非 TTY 直接报错。

依赖缺失（flat import / legacy 共享包）在加载阶段报错点名并给补装命令，不抛原始堆栈。

## 源码结构

- `constants.ts`：状态/形态/blocked code/文件名/检测文件清单集中定义，类型由常量派生。
- `types.ts` 公有类型，`_types.ts` 私有类型，逻辑模块不散放类型；`index.ts` 导出 validate/migrate + `export * from './types.ts'`。
- `validate.ts` 校验，`migrate.ts` 编排与落盘，`flat.ts` / `legacy.ts` 两条路径，`mapping.ts` 映射数据，`report.ts` 报告组装，`cli.ts` cac 参数 + clack 确认，`locales/` 中英文案表（tiny-i18n-kit 核心）。
- 命名导入，import 带 `.ts` 扩展名。bin 直指 `dist/cli.mjs`，shebang 在 `src/cli.ts`。pack platform `node`、target `node20` 显式写。

## 日志与报告

`logLevel` 与 `reportFile` 独立参数。logLevel 先定义不判断，无日志封装方法，调用处直接 `console.info/warn/error`；等日志包接入时机械替换。报告是本次迁移完整记录，覆盖写，不受 logLevel 影响。

## 不许做什么

- 不删、不改源 ESLint 配置，不卸载依赖。
- 不编辑用户 `vite.config.ts`；生成配置的 plugins+rules 整块可手动复制进 lint 块。
- 不装依赖，只报错点名。
- 不生成 oxfmt 配置，格式类只进报告提示。
- env/globals/ignorePatterns/parserOptions 不自动迁移，报告提示手动补；legacy 只探 js/ts 代表文件，路径限定 overrides 探不到，报告注明。
