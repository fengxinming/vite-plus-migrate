# husky-to-vite-hooks

把已有项目的 husky 迁移到 Vite+ hooks（`.vite-hooks/`）——只做官方
`vp migrate` 不做的那部分：husky 全部形态（`.husky/` 目录 /
`.huskyrc*`、`husky.config.js` / package.json `husky.hooks`）搬成 `.vite-hooks/` 钩子，钩子里的
`lint-staged` 换成 `vp staged`；package.json 的 `lint-staged` 字段抽成
`.lintstagedrc.json`。外部 lint-staged 配置文件不管、不写 staged 块、
不碰 vite.config——合并交给官方。

## 用法

```bash
npx husky-to-vite-hooks [项目目录]     # 交互：看计划、选备份/删除、确认
npx husky-to-vite-hooks --cleanup=backup --yes
npx husky-to-vite-hooks --dry-run      # 只看计划
```

跑完下一步：`vp migrate` 完成合并（staged 块等），再跑 install 或
`vp config` 装 hooks dispatcher，实际提交验证钩子。

API：

```ts
import { migrate, validate } from 'husky-to-vite-hooks';

const check = await validate({ dir }); // 只读：ready / already-migrated / blocked
const result = await migrate({ dir }); // 不弹窗，没传的参数用默认值
```

| 参数         | CLI                                         | 默认                       | 说明                                                              |
| ------------ | ------------------------------------------- | -------------------------- | ----------------------------------------------------------------- |
| `dir`        | 位置参数                                    | 当前目录                   | 项目目录                                                          |
| `cleanup`    | `--cleanup`                                 | `backup`（CLI 没带弹窗选） | 旧配置处置：`backup` 改名 `.bak` / `remove` 直接删                |
| `force`      | `--force`                                   | `false`                    | vite-plus 未安装也继续                                            |
| `dryRun`     | `--dry-run`                                 | `false`                    | 只校验出计划                                                      |
| `logLevel`   | `--log-level` / `--silent`                  | CLI `info` / API `silent`  | 先定义不判断，控制台直接打印；级别过滤等日志包接入                |
| `reportFile` | `--report-file[=路径]` / `--no-report-file` | CLI 写默认文件 / API 不写  | `true` 写 `husky-migration-report.md`，字符串为路径，`false` 不写 |
| `lang`       | `--lang`                                    | `en`                       | 界面语言：`en` / `zh-CN`                                          |

## 限制

- 目标备份（`.bak`）已存在时停下：CLI 问清理还是退出，API 抛
  `BACKUP_EXISTS`，不自动覆盖、不递增命名。
- husky 形态按版本从高到低检测（`.husky/` → `.huskyrc*` /
  `husky.config.js` → `package.json#husky.hooks`）；多个有效形态共存报
  `CONFLICT` 阻塞，保留一个、删其余后重跑，不自动选、不自动删。空钩子
  不算有效形态；钩子名只认 git 白名单。
- lint-staged 字段与外部文件并存时报 `CONFLICT`，手动清理残留后重跑。
- YAML / TS 形态 husky 配置（`.huskyrc.yml` 等）及无效/读不懂的配置不解析，
  保留并提示、不删 husky 依赖；没有有效形态且无 lint-staged 字段可抽时
  报 `UNSUPPORTED_FORM` 提示手动搬。裸 `.lintstagedrc` 按内容判 JSON/YAML，
  YAML 只提示手动转。
- JS 配置（`.huskyrc.js` / `.huskyrc.cjs` / `husky.config.js`）作为唯一
  有效形态时会被加载执行（你自己的项目的代码）；已有其他有效形态时不
  加载、按共存报 `CONFLICT`。
- 没处理完的源文件不删；外部 lint-staged 文件与 lint-staged 依赖留给
  `vp migrate`。只处理传入目录这一层，不处理 monorepo 子包。
