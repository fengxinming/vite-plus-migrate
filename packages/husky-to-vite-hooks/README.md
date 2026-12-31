# husky-to-vite-hooks

把已有项目的 husky 迁移到 Vite+ hooks（`.vite-hooks/`）——只做官方
`vp migrate` 不做的那部分：husky 全部形态（package.json `husky.hooks` /
`.huskyrc*`、`husky.config.js` / `.husky/` 目录）搬成 `.vite-hooks/` 钩子，钩子里的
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
| `lang`       | `--lang`                                    | `zh-CN`                    | 界面语言：`zh-CN` / `en`                                          |

## 限制

- 目标备份（`.bak`）已存在时停下：CLI 问清理还是退出，API 抛
  `BACKUP_EXISTS`，不自动覆盖、不递增命名。
- husky 形态按版本从高到低检测（`.husky/` → `package.json#husky.hooks` →
  `.huskyrc*` / `husky.config.js`），第一个有效形态生效；被更高版本覆盖的
  已识别旧配置按 `cleanup` 备份或删除，不迁移其钩子，钩子不一致只报告。
- lint-staged 字段与外部文件并存时报 `CONFLICT`，手动清理残留后重跑。
- YAML / TS 形态 husky 配置（`.huskyrc.yml` 等）及无效/读不懂的配置不解析，
  有有效形态时保留并提示，没有有效形态时报 `UNSUPPORTED_FORM` 提示手动搬。
- 只有生效形态的 JS 配置（`.huskyrc.js` / `.huskyrc.cjs` / `husky.config.js`）
  会被加载执行（你自己的项目的代码）；遗留 JS 配置不加载、只按 `cleanup` 处置。
- 没处理完的源文件不删；外部 lint-staged 文件与 lint-staged 依赖留给
  `vp migrate`。只处理传入目录这一层，不处理 monorepo 子包。
