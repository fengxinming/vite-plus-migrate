# husky-to-vite-hooks 设计文档

> 状态：核心设计已确认（2026-12-27），原 §10 四条待确认已全部定案（见 §10
> 已定决定记录）。本文自包含：核心设计、技术选型、转换规则、与现有代码的
> 差距都在这里，照本文即可改代码，不依赖对话上下文。流程：按 §9 差距清单
> 逐条改代码 → 验证（§8.3）。范围原则（2026-12-27 定）：只迁官方
> `vp migrate` 迁不了的老东西，不与官方重复、不维护两套，官方更新不被
> 本包拖住（依据见 §8.2）。

## 1. 定位

把已有项目的 husky 一次性迁移到 Vite+ hooks——只做官方 `vp migrate`
做不了的那部分（依据见 §8.2）：husky 全部形态（package.json
`husky.hooks` / `.huskyrc*`（含 `husky.config.js`）/ `.husky/` 目录）的钩子搬到
`.vite-hooks/<钩子名>`，钩子里的 `lint-staged` 命令换成 `vp staged`
（官方不改钩子，所以我们改），commitlint 与自定义命令原样，删 husky.sh
样板行；`package.json` 的 `prepare` 从 husky 换成 `vp config`，删 husky
的 devDependency 与已识别的旧配置字段（识别不了、读不懂的残留一律保留并
提示用户先手动整理，§4 第 4 步、§6.3）；旧源文件（含被高版本覆盖的低版本
遗留配置）按 `cleanup` 选项备份或删除（§5、§6.1）；最后出迁移报告，报告写明下一步跑 `vp migrate` 完成合并。

lint-staged 只处理 package.json 字段形态：字段抽出写成外部
`.lintstagedrc.json`（JSON 形态，官方能读），字段从 package.json 移除。
已是外部文件的 lint-staged 配置（`.lintstagedrc*`、`lint-staged.config.*`）
一律不管、原样保留，交给 `vp migrate` 合并进 `vite.config.*` 的
`staged` 块——那是官方的工作，本包不写 staged 块、不编辑 vite.config，
不与官方重复、不维护两套，官方以后怎么更新合并逻辑都不被本包拖住。
与 eslint-to-oxlint 产出 `.oxlintrc.json` 再由官方合并是同一思路：
我们把老东西整理成官方能读的外部文件，合并交给官方。

不做：不写/不改 `vite.config.*` 与 staged 块；不管外部 lint-staged
配置文件（不读、不备份、不删除）；不删 lint-staged 依赖（§6.1）；
不装依赖（vite-plus 没装只报错给安装命令）；不动 commitlint 配置与
依赖；不迁 eslint/prettier 配置本身（那是别的包的事）；不处理
monorepo 子包（只认传入目录这一层）。一个包只做一件事，以后由编排包
加载配置调度各迁移包。

## 2. 核心：两个公开函数，一条流水线

分工原则：**validate 处理可选参数，execute 处理定死参数。** 选择发生在校验
之后、执行之前（看着具体清单选，不是盲选），所以校验与执行必须分开；类比
`vp create`：先判断目录状态，再问用户取消还是继续。

公开导出只有两个函数、一个 options 类型。`execute` 是内部函数，不公开：

```ts
// 只读，不动任何文件、不弹窗。结局装进结果不抛错（只有 IO 意外才 reject），
// 因为 CLI 要拿结果让用户选择。
export function validate(options?: MigrateOptions): Promise<ValidationResult>;

// API 形式调用：不弹窗，没传的字段用默认值补齐（§5），内部 validate 后
// ready 则 execute、blocked reject、already-migrated resolve。
export function migrate(options?: MigrateOptions): Promise<MigrateResult>;

// 内部函数，不导出。照校验结果里的计划 + 定死的参数执行，不重新校验——
// 确认的计划与执行的计划必须是同一份。
function execute(
  validation: ValidationResult, // 只接受 status: 'ready'
  options: ResolvedOptions, // 全部定死，没有可选、没有待定项
): Promise<MigrateResult>;
```

### 2.1 两种可选，严格区分

- **CLI 的可选**：没带参数 → 弹窗选（@clack/prompts）。如 `--cleanup`
  没带，就问「先备份再替换 / 直接删除替换」。
- **API 的可选**：`migrate()` 不弹窗，没传用默认值。全部字段都有默认值，
  所以 API 全部可选（字段表见 §5）。两个字段默认值分入口：`logLevel`
  CLI 默认 `'info'`、API 默认 `'silent'`；`reportFile` CLI 默认 `true`、
  API 默认 `undefined`（不写文件）。字段同名同义，只是入口默认不同（§5）。

确认执行不进 options：CLI 弹窗确认、`--yes` 跳过；API 调用 `migrate()`
本身即确认，没有 `yes` 字段。

### 2.2 数据流

```
CLI:  cac 解析得到 options（没带的参数为 undefined）
        → 不管有没有值，整个 options 丢进 validate
        → validate 一条龙检查完：vite-plus 装没装、已迁移没有、
          husky 哪种形态、lint-staged 是不是 package.json 字段形态、哪些选择还没定
        → 返回 status + 计划 + 缺失选择清单（missingChoices）
        → ready 时打印计划，CLI 按 missingChoices 逐项弹窗选，
          选一项记一项，写进一个新对象
        → 选择结果与 cac 解析的参数合并成 ResolvedOptions（全部定死）
        → 内部 execute(校验结果, resolvedOptions)
        → 按状态 resolve / reject（§4.3），打印结果摘要

API:  migrate(options?)
        → 默认值补齐成 ResolvedOptions（全部定死）
        → 内部 validate → ready 则内部 execute
        → blocked reject 带 code，already-migrated resolve
```

日志参数（logLevel/reportFile）在 ResolvedOptions 里定死，但日志
实现暂缓（§2.3）：现阶段不做条目收集、不创建 logger，控制台输出
直接用 console.info/warn/error（logLevel 先定义不判断、控制台直接打印，级别过滤等日志包接入），报告由计划
与执行结果直接拼装。参数一开始就带全的走同一条路：validate 发现没有缺失选择，弹窗环节自然
跳过，合并后直接 execute。不存在两条路径。`already-migrated` / `blocked`
时 CLI 打印状态与原因、结束，不 execute（退出码见 §4.3）；唯
`BACKUP_EXISTS` 例外：CLI 弹窗问「清理已有备份继续 / 退出」，选清理则
删掉冲突备份后重新 validate 继续流程，选退出则报错结束（§6.1）。
`--dry-run`
只走到 validate 出计划，不 execute。

两条路共用同一份 validate 与 execute 实现，区别只是选择补齐方式
（弹窗 vs 默认值），不许写两套逻辑。`ResolvedOptions` 是内部类型不公开；
执行阶段参数全部固定、没有待定项。

计划与 `cleanup` 的关系：校验计划只含「写什么、源文件有哪些」，与 cleanup
无关；备份/删除清单由计划 + cleanup 纯推导（内部函数，不重新校验），CLI 在
用户选完 cleanup 后据此展示最终处置，execute 照同一推导执行。

### 2.3 日志：参数先定死，appender 架构暂缓实现

**参数先定义、暂时不实现完整日志架构。** `logLevel` / `reportFile`
的字段、取值、默认值按 §3/§5 定死，接口先固定，以后套入日志包时
options 不变、只换内部实现，API 不受影响。

**目标架构（暂缓，待日志包接入）**：按 Java log4j 的 appender 模型——
核心 logger 只 append 带级别条目，appender 决定去向：

- **console appender**：打控制台。`logLevel` 控制它挂不挂、过滤到哪
  一级：`silent` 不挂；`error` 只打 error；`warn` 打 warn+error；
  `info` 打 info 及以上；`debug` 全打，含检测过程细节。
- **file appender**：写日志文件。`reportFile` 控制它挂不挂、写到哪
  （§5）；挂上后收集全量条目、不受 `logLevel` 影响，结束时渲染写出。
  silent 跑完日志文件仍是完整记录。
- **返回值**：`MigrateResult.reportText` 来自同一份条目渲染，API 调用方
  不写文件也能拿到全文。

条目形状：`{ level: 'error'|'warn'|'info'|'debug', message: string,
time: string }`，结构化清单（备份名、未处理项等）以 message 文本或
附加字段承载，渲染层负责拼 Markdown。

**现阶段做法（日志包接入前）**：参数配置先定好保留，日志实现暂不做。
不引入日志包依赖、不自研 logger/appender 架子、不做条目收集。
控制台输出直接用 `console.info` / `console.warn` / `console.error`；
`logLevel` 字段与默认值先定义保留、现阶段不判断（业务代码里不写
logLevel 过滤 if），控制台直接打印，第一版先保证功能；级别过滤等
日志包接入时在 appender 那层做。`reportText` 与
报告文件由计划与执行结果直接拼装写出，不依赖日志条目收集，报告文件
按 `reportFile` 解析结果简单写出（true 写默认文件、字符串写指定路径、
false/undefined 不写），内容即 `reportText`。

选 console 直出的理由是将来好替换：接入日志包时全局找 `console.*`
调用、替换成 logger 调用即可，改动面小。约束：console 调用集中在
少数位置（CLI 摘要打印、execute 结果输出），不要散落到 forms/convert
等模块里，方便将来一处处替换。现状代码更旧一层：
`report: 'console'|'file'|'both'` 枚举、报告在 migrate.ts 里
buildReport 拼好后按枚举决定 console.log 还是写默认文件——按本节改到
logLevel/reportFile 参数 + console 直出即可，appender 分发不做。

**接入条件与步骤**：等写日志包（rolling-write-stream）调完、用户把
上层控制日志级别的包仓库给 Muse 检查确认没问题后，再把那套
logger/appender 套进来：核心改为往 logger append、按 logLevel 挂
console appender、按 reportFile 挂 file appender。届时 options、
ResolvedOptions、reportText 语义都不变，只换内部实现，完整日志流程
才算成立。

日志文件只记**当前这一次迁移的完整记录**：校验结果（形态、vite-plus
状态、判定）、计划与选择（cleanup 选了什么）、实际执行（生成钩子、
package.json 改动、lint-staged 字段抽取）、备份/删除清单及实际备份名、
未处理项、最终状态与时间、下一步提示（跑 `vp migrate`）。每次运行覆盖重写，不追加历史——迁移是一次性
动作，报告是这次动作的凭证；想留历史传不同 `reportFile` 路径。

## 3. 类型与状态

```ts
type CleanupMode = 'backup' | 'remove';
type LogLevel = 'silent' | 'error' | 'warn' | 'info' | 'debug';
type HuskyForm = 'package-json' | 'huskyrc' | 'husky-dir' | 'none';
// none = 无 husky，只有 lint-staged 字段，只做字段抽取、钩子为空（§4 第 4 步）
type LintStagedForm = 'package-json' | 'config-file' | 'none';
// package-json = 字段形态，本包抽取；config-file = 外部文件，不管（§1）；none = 无
type BlockedCode =
  | 'NOT_A_PROJECT' // 目录不存在或没有 package.json
  | 'VITE_PLUS_NOT_INSTALLED'
  | 'NO_HUSKY_FOUND' // 完全没有 husky 痕迹，也无可迁移的 lint-staged 字段
  | 'CONFLICT' // 无法自动裁决的并存：lint-staged 字段与外部文件并存（§4 第 5 步）；husky 多版本并存不再判 CONFLICT（§10 第 7 条）
  | 'BACKUP_EXISTS' // 目标备份名已被占用（见 §6.1）
  | 'UNSUPPORTED_FORM'; // 识别到 husky 痕迹但处理不了（YAML/TS、解析失败、无有效钩子等）

// 公开 options：字段与 CLI 参数同名同义一一对应，全部可选、全部有默认值（§5）。
// 没有 yes 字段：CLI 确认是 CLI 层的事，API 调用 migrate 本身即确认。
interface MigrateOptions {
  dir?: string; // 默认 process.cwd()
  cleanup?: CleanupMode; // 默认 'backup'
  force?: boolean; // 默认 false，越过 vite-plus 检查
  dryRun?: boolean; // 默认 false，只 validate 出计划，不 execute，
  // 不写报告文件（reportFile 此模式下不生效）
  logLevel?: LogLevel; // 控制台打多少；CLI 默认 'info'，API 默认 'silent'
  reportFile?: boolean | string; // 日志文件；undefined/false 不写，true 写默认
  // 文件 husky-migration-report.md，字符串为路径
  // （绝对路径直接用，相对路径相对于 cwd）；
  // CLI 默认 true，API 默认 undefined
}

// 内部类型，不公开：选择补齐（CLI 弹窗 / API 默认值）后全部定死，
// execute 只接受这个类型，参数没有待定项。
interface ResolvedOptions {
  dir: string;
  cleanup: CleanupMode;
  force: boolean;
  dryRun: boolean;
  logLevel: LogLevel;
  reportFile: string | false; // 已解析的绝对路径，false = 不写
}

type ValidationResult =
  | { status: 'ready'; dir: string; plan: MigrationPlan; missingChoices: Array<'cleanup'> } // 还缺哪些选择，CLI 据此弹窗；空数组=不弹窗
  | { status: 'already-migrated'; dir: string }
  | {
      status: 'blocked';
      dir: string;
      code: BlockedCode;
      message: string;
      conflicts?: string[]; // 冲突路径清单（相对 dir），CONFLICT /
      // BACKUP_EXISTS 时有，message 同步列明
      installCommand?: string;
    }; // 仅 VITE_PLUS_NOT_INSTALLED 时有

interface MigrationPlan {
  huskyForm: HuskyForm;
  lintStagedForm: LintStagedForm;
  hooks: MigratedHook[]; // 每钩子：来源、命令逐条 from->to、删掉的样板行
  lintStagedExtract?: '.lintstagedrc.json'; // 字段形态时抽出的外部文件，无则不抽
  created: string[]; // 将新建（相对 dir）
  modified: string[]; // 将修改（相对 dir，含 package.json）
  sources: SourceFile[]; // 旧源文件清单，处置由 cleanup 决定（§6）
  unhandled: string[]; // 没自动处理、需人工确认的事项
  prepareNote?: string;
  vitePlusPresent: boolean; // force 越过时为 false，报告要提醒补装
  installCommand?: string;
}

type SourceRole = 'active' | 'legacy'; // active = 生效形态来源；legacy = 低版本遗留，只清理不迁移钩子
interface SourceFile {
  path: string; // 相对 dir，如 '.husky/'、'.huskyrc.json'、'package.json#husky'
  kind: 'husky-dir' | 'config-file' | 'package-json-field';
  role: SourceRole; // 生效源 / 遗留源（§4 第 4 步、§6.1）
  handled: boolean; // false = 没处理完，永不删（§6.3）
}

interface MigrateResult {
  status: 'migrated' | 'already-migrated' | 'dry-run';
  dir: string;
  hooks: MigratedHook[];
  verbatimCommands: Array<{ hook: string; command: string }>;
  lintStagedExtracted?: string; // 实际抽出的 .lintstagedrc.json 路径，没抽则无
  created: string[];
  modified: string[];
  deleted: string[];
  backups: string[];
  unhandled: string[];
  reportText: string; // 报告全文 Markdown，现阶段由计划与执行结果直接拼装（§2.3）
  reportFile?: string; // 实际写入的报告文件绝对路径，没写则无
}
```

内部 `execute()` 只接受 `status: 'ready'` 的结果；传入其它 status 抛
TypeError（编程错误，不是用户错误）。`missingChoices` 只列真正需要用户选的
项（目前只有 cleanup）；dir/force/dryRun/logLevel/reportFile 没带不算缺失，CLI 直接用
默认值，不弹窗。`dir` 在 validate 入口归一化为绝对路径，结果与
报告里都用绝对路径。

## 4. 校验流程（顺序固定）

`validate()` 只读文件系统，逐步判定，任一步得出结论即返回，不往下走：

1. **是项目吗**：`dir` 存在且有可解析的 `package.json`，否则`blocked / NOT_A_PROJECT`，message 写明缺什么。
2. **vite-plus 装没装**：`dependencies`/`devDependencies` 有 `vite-plus`，或`node_modules/vite-plus/package.json` 存在，即视为已装。没装 →`blocked / VITE_PLUS_NOT_INSTALLED`，附按 lockfile 推导的安装命令（pnpm-lock.yaml→`pnpm add -D vite-plus`，yarn.lock→`yarn add -D vite-plus`，bun.lock/bun.lockb→`bun add -d vite-plus`，否则 `npm install -D vite-plus`）。`force: true` 越过本步继续，计划里 `vitePlusPresent: false`，报告提醒补装。
3. **迁过了吗**：`.vite-hooks/` 目录存在 → `already-migrated`，到此结束，不动任何文件。第二次执行走同一套校验、在这一步停下，这是重复跑的安全保证，不靠备份兜底；存在即已迁移，不进入 execute，不存在「覆盖已有钩子」的分支。
4. **按版本从高到低确定 husky 形态**（不同版本配置形态不同，读法各管各的，§7）：按优先级逐级检测，第一个有效形态即生效源（`role: active`），钩子只从生效源迁移；优先级低于生效源的已识别配置登记为遗留清理源（`role: legacy`，处置见 §6.1）。各形态「有效」标准：
   - 1. `.husky/` 目录（v5–v9）：目录存在且能读出至少 1 个白名单钩子文件（§7）才有效；存在但没有钩子 → 无效，继续往低版本检测，该目录本身原样保留并进 unhandled 提示手动清理。
   - 2. `package.json` 的 `husky.hooks`（v3/v4）：`husky` 是对象且 `hooks` 里至少有 1 条字符串命令才有效；无 `hooks` 键或 `hooks` 为空 / 全是非法条目 → 无效，继续往低版本检测，该字段原样保留并进 unhandled 提示手动清理。
   - 3. `.huskyrc` / `.huskyrc.json` / `.huskyrc.js` / `.huskyrc.cjs` / `husky.config.js`（v1–v4，同属 cosmiconfig 配置文件形态）：按此顺序取第一个能解析且 `hooks` 里至少有 1 条字符串命令的文件；解析失败、无 `hooks`、`hooks` 为空或全是非法条目的进 unhandled 并保留文件，继续检测下一个。
   - 4. 都没有有效形态，但有 husky 痕迹（YAML 形态 `.huskyrc.yml/.yaml`、TS 形态 `.huskyrc.ts`，或前面 1)–3) 中检测到却无效的配置/目录：解析失败、无 `hooks`、空 `hooks`、空 `.husky/`）→ `blocked / UNSUPPORTED_FORM`，message 逐条列出发现的痕迹与无效原因、说明手动搬法，用户整理后重跑（`blocked` 结果没有 `unhandled` 字段，无效痕迹与原因统一写进 `message`）。本工具不解析 YAML、不加载 TS 配置（加载 JS 配置会执行目标项目代码，见 §8.2）。
   - 5. 完全没有 husky 痕迹，且第 5 步也无 package.json 的 `lint-staged` 字段 → `blocked / NO_HUSKY_FOUND`（只有外部 lint-staged 文件、没有 husky 的项目无可迁移：外部文件本来就归 `vp migrate`）；只有 `lint-staged` 字段、没有 husky 时仍可迁：只做字段抽取，钩子为空，不改 `prepare` / 依赖（§6.2）。
   - **多版本并存不再判 `CONFLICT`**：高版本有效即以高版本为生效源，低版本已识别配置登记为遗留清理源（§6.1）。生效源与遗留配置的钩子命令不一致或遗留里有多出的钩子时，以生效源为准、不合并，差异进 unhandled 并在计划/报告逐条列明（`remove` 模式尤其要提示将被删除内容），不阻断。
   - 没有 `hooks` 键或没有合法命令的 `package.json` 残留 `husky` 字段（`{}`、`{"skipCI": true}`、非对象等）不视作形态、不自动删除，进 unhandled 提示手动清理。
   - **遗留清理源不加载执行**：`.huskyrc.js` / `.huskyrc.cjs` / `husky.config.js` 作为遗留源时不做动态 import、不执行目标项目代码，只按 `cleanup` 处置并在报告注明「未加载比对」；只有 `package.json#husky`、`.huskyrc`、`.huskyrc.json` 这类静态数据源才读取做钩子差异比对，解析失败的保留不删。
   - 读不懂的配置（解析失败、YAML/TS、无 `hooks`、非对象）一律原样保留并提示用户自行调整到内置可处理标准后重跑（§6.3）。原则：分析不清楚、达不到内置处理标准的内容不猜、不删，一律提示用户手动整理后重跑。
5. **lint-staged 只认 package.json 字段形态**：`package.json` 有
   `lint-staged` 字段 → `package-json`，计划抽出为 `.lintstagedrc.json`
   （§6.1）；已有外部配置文件（`.lintstagedrc*`、`lint-staged.config.*`，
   含 YAML/TS/JS 各种形态）→ `config-file`，**一律不管、原样保留**，
   不读内容、不解析、不备份、不删除，合并交给 `vp migrate`（§8.2）；
   两者都无 → `none`。字段与外部文件并存（字段抽取目标
   `.lintstagedrc.json` 也可能已存在）→ `blocked / CONFLICT`，列出并存
   路径，不定优先级，用户手动清理后重跑——抽出的文件会与已有外部
   配置撞车，程序不替用户决定留哪个。字段值不是对象（如字符串路径、
   函数引用等非对象形态）→ 该源 `handled: false` 进 `unhandled`，
   字段保留不动（§6.3），钩子部分仍可迁。
6. **生成计划**：读钩子、做命令转换（§8.1）、定 lint-staged 字段抽取、
   列 created/modified/sources/unhandled。生效源与遗留清理源都进
   sources（用 `role` 区分），hooks 只来自生效源。外部 lint-staged
   文件不进 sources（不管就不处置）。解析失败的 husky 配置文件：该源
   `handled: false` + unhandled 说明，不抛错。
7. **备份名冲突检查**：cleanup 为 backup（或未定、可能选 backup）时，算出
   每个源文件的目标备份名（§6.1）：任一目标已存在于磁盘上，或本轮多个源
   映射到同一备份名（如 `.husky/` 生效时 `package.json#husky` 与
   `.huskyrc` 都映射 `.huskyrc.bak`）→ `blocked / BACKUP_EXISTS`，
   `conflicts` 列出冲突的备份名，message 提示用户手动整理后重跑；复用
   `BACKUP_EXISTS`，不新增 `BlockedCode`。处理见 §6.1：CLI 弹窗问清理还是
   退出，API 直接 reject。不自动递增命名、不自动覆盖。全部通过才返回
   `ready`。

### 4.3 resolve / reject 与退出码

判断标准：**不需要迁 → resolve；想迁但迁不了、需用户介入 → reject**。

- `validate()`：三种 status 都 resolve；只有 IO 意外（权限、package.json
  读到一半失败等）reject。
- `migrate()`：`migrated`、`already-migrated`、`dry-run` resolve（status
  区分；已迁移是正常结局，编排包批量跑不该因此中断）；`blocked` reject，
  Error 带 `code`（BlockedCode）与 message，VITE_PLUS_NOT_INSTALLED 时
  另带 `installCommand`；BACKUP_EXISTS 时 message 列冲突备份路径，
  调用方自行决定清理后重调。
- CLI 退出码：migrated / already-migrated / dry-run / 用户取消 → 0；
  blocked / 参数错误 / 非 TTY 又没带 `--yes` → 1，原因打到 stderr。

## 5. 选择项：参数与弹窗两套

两种可选（§2.1）：CLI 没带参数 → 弹窗选；API 没传 → 默认值。非 TTY 且
缺必需选择（cleanup 未带、未确认）时报错提示补参数，不挂起等待输入。

| 字段                          | CLI 参数                                   | 取值                                       | 默认值                       | CLI 没带时                                             |
| ----------------------------- | ------------------------------------------ | ------------------------------------------ | ---------------------------- | ------------------------------------------------------ |
| `dir`                         | 位置参数 `[dir]`                           | 路径                                       | `process.cwd()`              | 用当前目录，不弹窗                                     |
| `cleanup`                     | `--cleanup`                                | `backup` \| `remove`                       | `backup`                     | **弹窗选**（见下）                                     |
| `force`                       | `--force`                                  | 布尔                                       | `false`                      | 不弹窗（越过 vite-plus 检查）                          |
| `dryRun`                      | `--dry-run`                                | 布尔                                       | `false`                      | 不弹窗（只 validate 出计划，不 execute、不写报告文件） |
| `logLevel`                    | `--log-level`，另有 `--silent` 快捷        | `silent`\|`error`\|`warn`\|`info`\|`debug` | CLI `info` / API `silent`    | 不弹窗                                                 |
| `reportFile`                  | `--report-file[=路径]`、`--no-report-file` | `boolean \| string`                        | CLI `true` / API `undefined` | 不弹窗                                                 |
| （确认执行，不在 options 里） | `--yes`                                    | 布尔                                       | —                            | **弹窗确认**，`--yes` 跳过                             |

- **cleanup 弹窗**（validate 返回 ready 且 missingChoices 含 cleanup 时）：
  选项「先备份再替换（旧文件改名为 .bak）/ 直接删除替换」，就像 vp create
  问取消还是清空。API 没传 cleanup 用默认值 `backup`（不会丢东西的那边；
  编排包批量跑不传就全备份，传 `remove` 才直接删）。没有 `keep`：
  cleanup 就是清理残留，要么备份后清、要么直接删，保留旧配置与新配置
  并存语义不清。
- **确认弹窗**：计划清单 + cleanup 处置后果一并展示，确认才 execute；
  取消 → 不动任何文件，退出码 0。`--yes` 只跳过确认，不影响 cleanup
  弹窗；`--cleanup` 与 `--yes` 都带才全程无弹窗。API 无确认环节，
  调用 `migrate()` 本身即确认。
- 参数值非法（如 `--cleanup=x`、`--log-level=x`）→ 报错退出码 1，不弹窗纠正。
- `logLevel` 与 `reportFile` 互不关联（§2.3）：控制台打不打、打多少，
  与日志文件写不写、写到哪，四个组合都成立。`--silent` 等价
  `--log-level=silent`；`--report-file` 不带值等于 `true`（默认文件名
  `husky-migration-report.md`，写到项目目录），带值是路径（绝对路径
  直接用，相对路径相对于 cwd 解析），`--no-report-file` 关闭。
  API 传 `reportFile: true` 同默认文件，字符串同路径规则，
  `undefined`/`false` 都不写。

## 6. 执行与文件处置

内部 `execute()` 照计划顺序动手：写 `.vite-hooks/<钩子>` → 抽
lint-staged 字段为 `.lintstagedrc.json`（如有）→ 改 `package.json` →
按 cleanup 处置源文件 → 出报告（写明下一步跑 `vp migrate`）。中途失败
抛错，已写文件不回滚（报告/错误信息写明做到哪一步，靠备份与 git 恢复）。

### 6.1 cleanup=backup（默认）与 remove 的逐形态处置

备份命名统一规则：`<原名>.bak`，就这一个名字，**不递增、不覆盖**。
目标备份名已存在、或本轮多个源映射到同一备份名时 validate 判定 `blocked / BACKUP_EXISTS`（§4 第 7 步），
列出冲突路径：CLI 弹窗问用户「清理已有备份继续 / 退出」——选清理删掉
已有备份、重新 validate 继续，选退出直接报错结束；API `migrate()` 不弹窗，
直接 reject 带 `BACKUP_EXISTS`，让调用方自己处理。原则：涉及删用户文件的
事让用户决定，程序不自动递增命名、不自动覆盖、不替用户做主——自动处理
容易出问题，也达不到人的实际需求。

| 对象                                                     | backup                                                                                                                                                         | remove                                                                                             |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `.husky/` 目录                                           | 整个目录改名 `.husky.bak`                                                                                                                                      | 直接删目录                                                                                         |
| `huskyrc` 形态配置文件（`.huskyrc*`、`husky.config.js`） | 改名加 `.bak`                                                                                                                                                  | 删除                                                                                               |
| 低版本遗留配置（被更高有效形态覆盖的已识别旧配置）       | 按各自规则备份（`package.json#husky` → `.huskyrc.bak`，huskyrc 形态（`.huskyrc*`、`husky.config.js`）→ 原名加 `.bak`）                                         | 删除                                                                                               |
| `package.json` 的 `husky` 字段                           | 字段从 package.json 移除，抽出的原配置写成备份文件 `.huskyrc.bak`（内容为原字段 JSON）                                                                         | 直接删字段，不留备份                                                                               |
| `package.json` 的 `lint-staged` 字段                     | 字段从 package.json 移除，抽出写成正式外部文件 `.lintstagedrc.json`（给 `vp migrate` 读，不是 .bak）；抽出的文件本身就是完整保留，不再另备 `.lintstagedrc.bak` | 同左：仍抽成 `.lintstagedrc.json`（这是迁移产物不是备份，remove 不删它），字段从 package.json 移除 |
| 外部 lint-staged 配置文件                                | 不管：不备份、不删除、不读内容                                                                                                                                 | 同左                                                                                               |
| `package.json` 本身被改                                  | 不备份（改动靠 git 记录）                                                                                                                                      | 不备份                                                                                             |

- package.json 的 `husky` 字段不留在原地当备份：留着与新配置并存、语义
  不清，还可能被别的工具误读。抽成 `.huskyrc.bak` 这种文件，形态与
  v4/v5 的配置文件一致，想恢复改名回去即可。
- `lint-staged` 字段抽出的是正式文件 `.lintstagedrc.json`，不是备份：
  它要给 `vp migrate` 读、合并进 staged 块。抽出内容即原字段完整值，
  本身就是完整保留，cleanup 两种模式都抽、不再另备 `.bak`——备了反而
  多一份没人读的副本。字段值原样抽出，不转换里面的命令（如
  `eslint --fix` 不改成 `vp check --fix`）：配置内容转换与合并都是
  官方的事，报告里提醒合并后核对一遍命令。
- package.json 本身不备份：改的是删字段、删依赖、改 prepare，git 里都有
  记录，再备一份 `package.json.bak` 多余。husky 字段的备份靠抽出的
  `.huskyrc.bak`，lint-staged 字段靠抽出的 `.lintstagedrc.json`。
- 依赖包移除：`devDependencies` 里的 `husky` 仅在**所有 husky 源（生效源与遗留源）均 `handled: true`** 时删除（不随 cleanup 变）；存在任何 `handled: false` 的 husky 源（解析失败、钩子条目非法等）时暂不删，进 unhandled 提示用户整理后重跑；`huskyForm: none`（完全没有 husky、仅抽 lint-staged 字段）时也不动依赖。
  **`lint-staged` 依赖本包不删**——外部配置还在、官方合并前项目可能还
  需要它，合并时由 `vp migrate` 删，报告注明这一点。husky 若在
  `dependencies` 里则不自动删，进 unhandled 提示手动删。
- 报告文件（`reportFile` 解析出的路径）每次执行直接覆盖重写、只记当次
  （§2.3，生成物，不备份、不追加历史）。dry-run 不写报告文件、只出计划
  （计划经返回值 / CLI 打印呈现，`reportText` 仍拼好返回）。
- **高版本生效时低版本遗留配置**（§4 第 4 步）：被更高优先级有效形态覆盖的已识别旧配置登记为遗留清理源（`role: legacy`），随 `cleanup` 一起备份或删除，不迁移其钩子。遗留源同样参与备份名冲突检查；本轮多个源映射到同一备份名（如 `.husky/` 生效时 `package.json#husky` 与 `.huskyrc` 都映射 `.huskyrc.bak`）时按 `BACKUP_EXISTS` 冲突处理，提示用户手动整理后重跑。
- 遗留配置与生效源钩子不一致（命令不同或遗留多出钩子）：以生效源为准、不合并，差异与多出的钩子在计划/报告逐条列明并进 unhandled，`remove` 模式尤其要提示将被删除的内容，不阻断。遗留 `.huskyrc.js` / `.huskyrc.cjs` / `husky.config.js` **不加载执行**（不做动态 import），只按 `cleanup` 清理并在报告注明「未加载比对」；只有 `package.json#husky`、`.huskyrc`、`.huskyrc.json` 静态读取比对，解析失败的保留不删。
- 未识别的残留 `package.json.husky` 字段（无 `hooks`）、因无钩子失效降级的 `.husky/` 目录、读不懂的遗留配置（解析失败 / YAML / TS）**不删**，原样保留并进 unhandled（§6.3）。

### 6.2 package.json 修改内容（确定项）

- `prepare`（仅在检测到 husky 源——生效源或遗留源——时处理；`huskyForm: none` 只有 lint-staged 字段时不动 `prepare`）：含 husky → 换成 `vp config`（`husky install`/`npx husky` 等
  整体替换，不做子串替换）；没有 prepare → 添加 `"prepare": "vp config"`；
  已含 `vp config` → 不动；是无关命令 → 前面加 `vp config && ` 并在报告注明。
- 删已识别的 `husky` 字段（生效源或遗留源且 `handled: true`）与已抽取的
  `lint-staged` 字段；未识别的残留 `husky` 字段（无 `hooks`）与未处理完的
  源不删（§6.3）；`devDependencies` 里的 `husky` 仅在所有 husky 源均
  `handled: true` 且存在 husky 源时删（§6.1），`lint-staged` 依赖保留（见上）。
- 写回保留原缩进与末尾换行；只改上述键，不重排其它内容。

### 6.3 没处理完的源文件不删（硬规则）

`handled: false` 的源文件（如非对象形态的
lint-staged 字段）在 backup/remove 两种模式下都**原样保留**，报告写明
保留原因与手动处理方法。外部 lint-staged 配置文件本来就不管（§1），
更不在处置名单里。钩子已改成 `vp staged`、staged 块要等 `vp migrate`
合并时，报告必须明说下一步跑 `vp migrate`（措辞保守，见 §8.2
待验证项）。宁可留着旧文件，也不能出现「报告说手动搬、源文件已被删」。
未识别的 `package.json` 残留 `husky` 字段（无 `hooks`）、因无钩子而失效降级的 `.husky/` 目录、解析失败或 YAML/TS 的遗留配置同样**不自动删**，原样保留并进 unhandled。存在 `handled: false` 的 husky 源时，`devDependencies.husky` 也暂不删除（§6.1）。总原则：分析不清楚、达不到内置处理标准的内容不猜、不删，一律提示用户手动整理后重跑。

## 7. 内部模块（按形态拆分）

不同 husky 版本形态读法不同，代码按形态拆开，改哪种形态只动哪个文件：

```
src/
  index.ts            只导出 validate / migrate 与公开类型
  types.ts            只放类型声明，不放运行时常量
  validate.ts         §4 七步校验 + 生成计划（调 forms/* 与 convert）
  execute.ts          内部函数：照计划写文件、处置源文件、出报告
  migrate.ts          默认值补齐 + validate + execute，blocked->reject 转换
  forms/package-json.ts  读 husky.hooks / lint-staged 字段
  forms/huskyrc.ts       读 .huskyrc* / husky.config.js（JSON / JS）；识别 .huskyrc.yml/.yaml/.ts 不支持形态
  forms/husky-dir.ts     读 .husky/ 目录钩子文件
  forms/lint-staged.ts   只认 package.json 字段形态：检测并存、抽取为 .lintstagedrc.json
  convert.ts          命令转换（§8.1）
  backup.ts           .bak 命名、冲突检测与备份/改名（不递增、不覆盖）
  report.ts           由计划与执行结果直接拼装报告 Markdown（§2.3 现阶段做法；
                      无 logger.ts，logger/appender 待日志包接入后新增，不自研）
  cli.ts              cac 解析 → validate → 弹窗补齐 → 合并 → 内部 execute
bin/husky-to-vite-hooks.mjs   shebang 入口，import dist/cli.mjs
```

`.husky/` 目录只搬已知 git 钩子名（pre-commit、commit-msg、pre-push 等
git 标准钩子名白名单）；`common.sh`、`README.md` 等非钩子文件不搬，
进 unhandled 提示手动处理，且目录处置时它们随目录一起备份/删除——
remove 模式下报告要先列明这些文件会被删。钩子文件写出时保证可执行位
（新建 0o755；`.vite-hooks/` 已存在时 §4 第 3 步直接判 `already-migrated`，
不会进入执行阶段，不覆盖已有钩子）。只有样板行、转换后为空的
钩子不生成空文件，进 unhandled 说明。

## 8. 转换规则与技术选型

### 8.1 命令转换

逐钩子逐行处理：空行、shebang 跳过；husky 样板行删除（`. ".../_/husky.sh"`、
`export HUSKY=...`），删了什么进报告；注释行原样保留。其余行：

- 整行是 lint-staged（含 `npx`/`pnpm exec`/`yarn`/`bunx` 前缀）→ `vp staged`；
  带参数（如 `--config x`）参数无对应，进 unhandled 说明丢弃了什么。
- 含 commitlint → 原样保留（Vite+ 不内置，配置不动）。
- 其它自定义命令 → 原样搬，报告逐条列出。
- `&&` 链：仅当整行是简单命令链（无引号、无 `||`、无管道/重定向）时
  逐段转换后拆行；含引号/`||`/管道/多行 shell 结构（if/for 等）的行
  整行原样保留，lint-staged 转换只认整行匹配——拆坏脚本比不转换更糟。

lint-staged 配置内容本包不转换：字段抽取原样写出（§6.1），外部文件
不管。配置里的命令（如 `eslint --fix`、`prettier --write`）合并进
staged 块后是否需要改成 vp 命令，由 `vp migrate` 处理或用户合并后
核对，报告提醒这一项。

### 8.2 与官方 `vp migrate` 的边界（范围依据）

依据：vite-plus 1.12.0 自带官方文档 `docs/guide/migrate.md` 原文
（读的是官方文档，未读 `vp migrate` 源码；官方行为以文档为准，
版本升级后需复核）。文档确认两点：

- **`vp migrate` 不自动转换 husky**：检测到 husky 时 hooks、scripts、
  配置、依赖原样保留，只给 warning；官方给的是手动迁移步骤，其中
  一步就是把 `.husky/` 钩子拷到 `.vite-hooks/`、钩子里的
  `lint-staged` 换成 `vp staged`、删 husky.sh 样板行。本包做的正是
  把这套手动步骤自动化——官方不改钩子，所以钩子命令我们改。
- **`vp migrate` 能合并外部 lint-staged 配置**进 `vite.config.*` 的
  `staged` 块，但只支持 JSON 形态；非 JSON 的 `.lintstagedrc` 与
  `lint-staged.config.*` 不自动迁；且有现有 hook 工具接管时保留
  lint-staged 不动。

由此划界（§1）：husky 全部形态与 package.json 老字段归本包；
外部 lint-staged 文件、staged 块写入、vite.config 编辑归官方。
字段抽取特意抽成 `.lintstagedrc.json`，就是抽成官方能读的 JSON
形态。非 JSON 外部配置官方不自动迁，本包也不管，报告里列明这类
文件存在、需手动合并——不因为官方不管就把活揽过来维护第二套。

**待验证项**：本包先把钩子迁到 `.vite-hooks/` 之后，再跑
`vp migrate`，它是否仍会合并 `.lintstagedrc.json` 进 staged 块？
官方文档说「有现有 hook 工具接管时保留 lint-staged 不动」——
`.vite-hooks/` 算不算它认的接管、合并会不会被跳过，文档没写清，
需实测确认顺序（先本包后官方 / 先官方后本包）。验证前报告措辞
保守：只写「下一步跑 `vp migrate` 完成合并，合并后核对 staged
块与钩子」，不承诺一定自动合并成功。验证结果出来后回填本节。

JS 形态 husky 配置（`.huskyrc.js`、`.huskyrc.cjs`、`husky.config.js`）用动态 import 加载，这会执行
目标项目代码——只对用户自己项目跑，README 与报告明示这一点。
（lint-staged 外部 JS 配置本包不读，不存在这个问题。）

### 8.3 技术选型（照此执行，不再另选）

- TypeScript 源码，`strict`，target/lib ES2022，moduleResolution bundler。
- 参数解析 cac，交互选择 @clack/prompts（运行时依赖就这两个）。
- 构建 vp pack（vite-plus 为 devDep）：entry `src/index.ts` + `src/cli.ts`，
  format esm，dts，platform node，target node20。
- 包名 `husky-to-vite-hooks`，无 scope；package.json 含 name/bin/exports/
  files（dist、bin、README.md）/engines `^20.19.0 || >=22.12.0`，可发布
  npm、可全局安装；bin 指向 `bin/husky-to-vite-hooks.mjs`。
- 命名导入，不用命名空间导入；types.ts 只放类型，运行时常量放逻辑模块。
- 日志：`logLevel`（控制台）与 `reportFile`（日志文件）两个独立字段，
  无 report 枚举（§2.3/§5）；参数先定死，log4j 式 appender 架构
  暂缓实现，待用户日志包检查确认后套入；现阶段参数保留、实现暂缓，
  控制台直接 console.info/warn/error（集中少数位置，将来全局替换为
  logger 调用），报告由计划与结果直接拼装，不引入日志依赖、不自研
  logger、不做条目收集。报告内容含：检测摘要（形态、vite-plus
  状态）、计划与选择、钩子逐条转换、lint-staged 字段抽取（或外部
  文件不管的说明）、新建/修改/删除/备份清单（实际备份名）、prepare
  说明、unhandled、最终状态与时间、后续手动步骤（下一步跑
  `vp migrate` 合并 staged 并核对、跑 install 或 `vp config` 装
  dispatcher、实际提交验证钩子触发）；只记当次、覆盖重写、全量不受
  logLevel 影响。
- 验证：改代码后跑 typecheck + vp pack；用临时 fixture 覆盖三种 husky
  形态、lint-staged 字段抽取、外部 lint-staged 文件原样保留、字段与
  外部文件并存（CONFLICT）、已迁移重复跑、vite-plus 缺失、YAML 保留源、
  cleanup 两种模式、已有备份冲突（BACKUP_EXISTS）、多形态并存
  （高版本优先、低版本遗留按 cleanup 备份/删除）、空 `.husky/` 降级、
  `husky.config.js` 与 `.huskyrc*` 同组检测、空 `hooks` 降级、
  遗留 JS 配置（`.huskyrc.js` / `.huskyrc.cjs` / `husky.config.js`）不加载执行、
  无 `hooks` 残留字段保留、有 husky 痕迹但均无效且无 lint-staged 字段时
  报 `UNSUPPORTED_FORM`；另实测 §8.2 待验证项（本包与 `vp migrate` 的顺序），
  再打包。
  未验证项要在交付说明里写明。

## 9. 与现有代码的差距清单

现状：`src/migrate.ts` 单文件 732 行只导出 `migrate`，CLI 先 dry-run 拿
计划、确认后重新调 `migrate({yes:true})`。逐条差距（设计 vs 现状）：

1. **无 validate 抽离、执行不吃定死参数**：validate 未独立导出，CLI 确认的
   计划与执行的不是同一份（确认后重新检测）；没有 ResolvedOptions，
   execute 不是吃定死参数的内部函数。→ 按 §2 拆 validate（公开）+
   execute（内部）+ migrate（公开，默认值补齐）。
2. **API 有 yes 与 needs-confirmation**：现状 `migrate()` 不传 yes 返回
   `needs-confirmation` 只出计划。→ 删 yes 字段与该状态，调用 migrate
   本身即确认（§2.1/§5）；只看计划用 dryRun 或直接调 validate。
3. **无状态机**：没有 already-migrated 识别（迁完再跑报「无可迁移」错误）、没有 blocked/code（全靠抛 Error 文案）。→ §3/§4.3。
4. **无 cleanup 选项**：旧源文件一律直接删，无 `.husky.bak`、无字段抽备份、CLI 无处置弹窗。→ §5/§6.1。
5. **未处理却删除**（审查笔记实测）：YAML 源、顶层函数 lint-staged 配置（静默删、无提示）、解析失败的源、package.json 字段——都进删除名单。→ §6.3 硬规则；外部 lint-staged 文件按新范围一律不管（§1）。
6. **多形态静默取后者**：同名钩子/多处 lint-staged 后读到的覆盖先读到的，未采用的源照样删。→ §4 第 4/5 步：husky 多形态按版本从高到低取第一个有效形态、低版本登记遗留清理源（2027-01-01 定，§10 第 7 条）；lint-staged 多处并存仍判 blocked/CONFLICT，列路径用户清理后重跑。
7. **备份规则不符**：现状已有钩子/vite.config 备份用 .bak 递增命名；设计已推翻递增——备份名冲突 validate 判 BACKUP_EXISTS，CLI 弹窗问清理/退出、API reject（§6.1）。package.json 本身不备份（现状不备份与设计一致）。
8. **`.husky/` 非钩子文件被当钩子搬**（common.sh、README.md），整目录一把删。→ §7 白名单。
9. **命令转换拆坏脚本**：`&&` 拆分不认引号/`||`；多行 shell 逐行改写（与 README 声称不符）。→ §8.1 简单链才拆。
10. **范围越界：自己写 staged 块**：现状读外部 lint-staged 配置、转命令（`eslint --fix`→`vp check --fix`，还静默丢参数）、定位/插入/替换 vite.config 的 staged 块、删外部配置文件与 lint-staged 依赖——全是与官方 `vp migrate` 重复维护的第二套。→ 按 §1/§8.2 删掉这整块：外部文件不管，字段只抽 `.lintstagedrc.json`，不编辑 vite.config，lint-staged 依赖不删。
11. **钩子文件细节**：覆盖已有钩子可能丢可执行位、空钩子生成空文件。→ §7（空钩子不生成文件进 unhandled；`.vite-hooks/` 存在即已迁移，不覆盖已有钩子，§4 第 3 步）。
12. **prepare 子串替换**：正则替换 husky 字样可能误改无关内容。→ §6.2。
13. **TS 形态配置不检测**：`.huskyrc.ts` 直接当不存在，可能误报 NO_HUSKY_FOUND 或漏迁。→ §4 第 4 步 UNSUPPORTED。（外部 lint-staged 文件含 TS 形态按新范围不管，只需检测存在以判并存。）
14. **模块未按形态拆分**：全部逻辑挤在 migrate.ts。→ §7 文件清单。
15. **日志参数待落地**：现状 `report: 'console'|'file'|'both'` 枚举，
    无 `logLevel`/`reportFile` 两字段。→ §2.3/§5：删 report 枚举、
    参数按设计定义保留、现阶段 console 直出（集中少数位置）与报告
    直接拼装写出；logger/appender 架构暂缓，待日志包接入，不算当前
    缺陷。
16. **其它**：dir 不归一化、目录不存在错误文案误导；报告缺检测摘要与下一步 `vp migrate` 提示；JS husky 配置加载执行目标代码未明示。→ §3/§8.2/§8.3。

现状已符合设计、保留不动的：cac + @clack/prompts 选型、vite-plus 前置
检查与安装命令推导、主形态转换（lint-staged→vp staged、
commitlint/自定义原样、样板行删除）、prepare 基本处理、报告文件默认生成、
非 TTY 报错提示。

## 10. 已定决定记录（2026-12-27）

原四条待确认已全部定案：

1. cleanup 只有 `backup` | `remove`，没有 `keep`（§5）。
2. package.json 的 `husky` 字段 backup 时抽出写成 `.huskyrc.bak`，
   字段从 package.json 移除（§6.1）。（`lint-staged` 字段的处置被
   下面第 5 条新范围覆盖：抽正式文件 `.lintstagedrc.json`，不备 .bak。）
3. 多种形态并存：validate 判定 `blocked / CONFLICT`，不定优先级、
   不猜哪个为准，用户手动清理残留后重跑（§4 第 4/5 步）。（husky 形态
   部分已被第 7 条取代：高版本优先、低版本按遗留清理；lint-staged 并存
   仍按本条。）
4. package.json 本身不备份，不生成 `package.json.bak`（§6.1）。

另定：已有备份不递增命名——目标备份名已存在判 `BACKUP_EXISTS`，
CLI 弹窗问清理/退出、API reject，删用户文件的事让用户决定（§6.1）。

5. 范围重划（2026-12-27）：只迁官方迁不了的老东西，不与官方重复。
   husky 全部形态归本包（钩子内 `lint-staged` 换 `vp staged`）；
   lint-staged 只处理 package.json 字段、抽成 `.lintstagedrc.json`
   给 `vp migrate` 合并，外部配置文件一律不管；本包不写 staged 块、
   不编辑 vite.config、不删 lint-staged 依赖（§1/§6.1/§8.2）。

6. 日志实现暂缓（2026-12-27）：`logLevel`/`reportFile` 参数配置先定好
   保留定义，日志实现暂不做；现阶段直接 `console.info/warn/error`
   输出（logLevel 先定义不判断、控制台直接打印、调用集中少数位置），将来接入日志包时
   全局替换 console 调用为 logger 调用。目标 appender 架构保留为暂缓
   项，接入条件不变（§2.3）。

7. 高版本优先的形态检测（2027-01-01）：`.husky/`（需至少含一个白名单
   钩子文件才有效）→ `package.json#husky.hooks` → `.huskyrc*`，逐级取
   第一个有效形态为生效源；低版本已识别配置登记为遗留清理源，处置跟随
   `cleanup`（backup 备份 / remove 删除）并参与 `BACKUP_EXISTS`；多版本
   并存不再判 `CONFLICT`（只保留 lint-staged 字段与外部文件并存的
   CONFLICT）；钩子不一致以生效源为准、只报告不合并；读不懂、达不到
   内置处理标准的内容保留不删并提示用户整理后重跑（§4 第 4 步、§6.1、
   §6.3）。

8. 高版本优先规则的细节确认（2027-01-01）：① 生效形态均要求至少 1 个
   可迁移钩子（`.husky/` 至少 1 个白名单钩子文件；`package.json#husky.hooks`
   与 `.huskyrc*` 至少 1 条字符串命令），空或全非法时无效、继续降级并
   保留 + unhandled；② 遗留 `.huskyrc.js/.cjs` 不加载不执行、不做差异
   比对，只按 cleanup 处置并报告注明；JSON 遗留静态读取比对，解析失败
   保留不删；③ 存在任何 `handled: false` 的 husky 源时暂不删
   `devDependencies.husky`；④ `huskyForm: none`（仅 lint-staged 字段）时
   不动 `prepare` 与依赖，只抽字段；⑤ 本轮多个源映射到同一备份名复用
   `BACKUP_EXISTS`，不新增 `BlockedCode`；⑥ `.vite-hooks/` 存在即
   `already-migrated`，删掉「覆盖已有钩子先备份」的不可达表述；
   `husky.config.js` 与 `.huskyrc*` 同组，纳入 huskyrc 形态按序检测，不再按
   `UNSUPPORTED_FORM` 处理（§4 第 3/4/7 步、§6.1–§6.3）。

9. 无效 husky 痕迹的收口（2027-01-01）：没有任何有效 husky 形态、但存在
   husky 痕迹（YAML/TS 配置，或检测到却无效的配置/目录：解析失败、
   无 `hooks`、空 `hooks`、空 `.husky/`）且无 `lint-staged` 字段时，判
   `blocked / UNSUPPORTED_FORM`，无效痕迹与原因写入 `message`（`blocked`
   无 `unhandled` 字段）；完全没有 husky 痕迹才判 `NO_HUSKY_FOUND`
   （§3、§4 第 4 步）。
