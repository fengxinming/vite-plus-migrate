# eslint-to-oxlint

把已有项目的 ESLint 规则迁移到 Oxlint：flat config 走官方 `@oxlint/migrate`，legacy `.eslintrc` 走 ESLint 内部加载展开后逐条映射，生成 `.oxlintrc.json` 和迁移报告（格式类/不支持/off/去重全列明，不静默丢弃）。

## CLI

```shell
eslint-to-oxlint [dir] [--out <dir>] [--dry-run] [--yes] [--lang zh-CN|en]
  [--log-level silent|error|warn|info|debug] [--silent]
  [--report-file [path] | --no-report-file]
```

## API

```ts
import { migrate, validate } from 'eslint-to-oxlint';

const validation = validate({ dir });
const result = await migrate({ dir, reportFile: true });
```

参数：`dir` 项目目录（默认 cwd）、`out` 输出目录（默认同 dir）、`dryRun` 只出计划、`logLevel` 先定义不判断、`reportFile` `true`=默认报告名/`string`=路径/不传不写、`lang` `en`（默认）|`zh-CN`。

## 限制

不删源配置、不改 `vite.config.ts`、不装依赖（缺包报错点名）；env/globals/ignorePatterns/parserOptions 需手动补；legacy 只探 `.js`/`.ts` 代表文件。生成后跑一遍 oxlint 验证。
