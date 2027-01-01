// 中文文案表：key 以本表为基准，英文表用 Record<keyof typeof zhCN, string> 对齐，
// 少 key / 多 key 在 typecheck 时报错。
export const zhCN = {
  'common.none': '（无）',
  'common.listSep': '、',

  // CLI
  'cli.description': '把 husky 迁移到 Vite+ hooks（.vite-hooks/）',
  'cli.opt.cleanup': '旧配置处置：backup（默认弹窗选）| remove',
  'cli.opt.force': 'vite-plus 未安装也继续',
  'cli.opt.dryRun': '只校验出计划，不改文件',
  'cli.opt.yes': '跳过确认弹窗',
  'cli.opt.logLevel': 'silent|error|warn|info|debug（默认 info）',
  'cli.opt.silent': '等价 --log-level=silent',
  'cli.opt.reportFile': '写迁移报告（默认 husky-migration-report.md，可带路径）',
  'cli.opt.noReportFile': '不写迁移报告',
  'cli.opt.lang': '界面语言：en（默认）| zh-CN',
  'cli.cleanupInvalid': '--cleanup 取值非法：{value}（应为 backup 或 remove）',
  'cli.logLevelInvalid': '--log-level 取值非法：{value}（应为 {levels}）',
  'cli.langInvalid': '--lang 取值非法：{value}（应为 {langs}）',
  'cli.backupExistsPrompt': '目标备份已存在：{conflicts}。怎么处理？',
  'cli.backupClean': '清理已有备份，继续迁移',
  'cli.backupExit': '退出（自己处理后再跑）',
  'cli.exited': '已退出，未做任何改动',
  'cli.cancelled': '已取消，未做任何改动',
  'cli.alreadyMigrated': '{dir} 已有 .vite-hooks/，判定已迁移，未做任何改动',
  'cli.dryRunNote': '（dry-run：只出计划，未改任何文件）',
  'cli.nonTty': '非交互终端且缺少选择/确认：请带 --cleanup=backup|remove 与 --yes 后重跑',
  'cli.cleanupPrompt': '旧 husky 配置怎么处置？',
  'cli.cleanupBackupLabel': '先备份再替换（旧文件改名为 .bak）',
  'cli.cleanupRemoveLabel': '直接删除替换',
  'cli.confirmExecute': '按以上计划执行迁移？',
  'cli.reportWritten': '报告已写入 {file}',

  // 计划打印
  'plan.forms': 'husky 形态：{huskyForm}，lint-staged 形态：{lintStagedForm}',
  'plan.hook': '钩子 {name}（来源 {source}）→ .vite-hooks/{name}',
  'plan.conversion': '  转换：{from} → {to}',
  'plan.verbatim': '  原样保留：{command}',
  'plan.extract': 'lint-staged 字段抽出为 .lintstagedrc.json（下一步跑 vp migrate 合并）',
  'plan.created': '新建：{items}',
  'plan.modified': '修改：{items}',
  'plan.keepUnhandled': '保留（未处理完）：{path}',
  'plan.backup': '备份：{path} → {target}',
  'plan.delete': '删除：{path}',
  'plan.unhandled': '未自动处理：{item}',

  // validate
  'validate.noPackageJson': '{dir} 下没有 package.json，不是项目目录',
  'validate.dirNotExist': '目录不存在：{dir}',
  'validate.packageJsonParseFail': 'package.json 解析失败：{error}',
  'validate.packageJsonNotObject': 'package.json 顶层必须是对象',
  'validate.vitePlusMissing': 'vite-plus 未安装，先安装再迁移：{command}',
  'validate.huskyDirEmpty': '.husky/ 目录里没有可迁移的钩子文件（无效），目录原样保留，请手动清理',
  'validate.pkgHooksEmpty':
    'package.json 的 husky.hooks 为空，没有可用的字符串钩子命令（无效），字段原样保留',
  'validate.pkgHuskyResidual':
    'package.json 的 husky 字段未识别（没有 hooks 键或不是对象），不自动删除，请手动清理',
  'validate.huskyrcEmptyHooks': '{file} 里没有可用的字符串钩子命令（无效），文件原样保留',
  'validate.unsupportedYamlTs': '{file}（YAML/TS 形态，不支持解析）',
  'validate.unsupportedForm':
    '检测到 husky 配置但都无法处理：{traces}。本工具不解析 YAML、不加载 TS 配置；请手动把钩子搬到 .vite-hooks/（lint-staged 换成 vp staged），或先整理成可处理的配置后重跑。',
  'validate.noHuskyFound':
    '没有检测到 husky 配置，也没有 package.json 的 lint-staged 字段，无可迁移',
  'validate.conflictLintStaged':
    'package.json 的 lint-staged 字段与外部配置文件 {files} 并存。字段抽取会与已有外部配置撞车，工具不替用户决定留哪个；请手动清理后重跑。',
  'validate.pkgHooksInvalid': 'package.json husky.hooks：{item}，字段保留不动',
  'validate.huskyrcParseFail': '{file} 解析失败（{error}），源文件保留不动，请手动搬钩子',
  'validate.huskyrcInvalid': '{file}：{item}，源文件保留不动',
  'validate.huskyrcExecuted': '注意：加载 {file} 时执行了该 JS 配置文件（目标项目自己的代码）',
  'validate.nonHookFile':
    '{file} 不是 git 钩子文件，不搬；目录处置（备份/删除）时随目录一起处理，remove 模式下会被删',
  'validate.hookEmpty': '钩子 {name} 转换后为空（只有样板行/注释），不生成空文件',
  'validate.lintStagedFieldNotObject':
    'package.json 的 lint-staged 字段不是对象形态，字段保留不动，请手动处理',
  'validate.externalLintStagedJson':
    '外部 lint-staged 配置 {file} 原样保留，交给 vp migrate 合并进 staged 块',
  'validate.externalLintStagedNonJson':
    '外部 lint-staged 配置 {file} 原样保留；非 JSON 形态 vp migrate 不自动合并，需手动把规则搬进 vite.config 的 staged 块',
  'validate.huskyInDeps': 'husky 在 dependencies 里，不自动删，请手动移除',
  'validate.vitePlusMissingForce': 'vite-plus 未安装（force 越过检查），迁移后请补装：{command}',
  'validate.backupExists':
    '目标备份已存在：{conflicts}。程序不自动覆盖、不递增命名；请清理已有备份后重跑。',
  'validate.conflictHusky':
    '检测到多个 husky 配置形态共存：{forms}。工具不自动选、不自动删；请只保留一个版本形态，删掉其余形态后重跑。',
  'validate.emptyHooks': '{source} 的钩子 {hooks} 为空（无实际命令），不迁移',
  'validate.keepHuskyDep':
    '存在读不懂或无效的 husky 配置残留，devDependencies.husky 暂不删除，请手动整理后重跑',
  'validate.cleanupInvalid': 'cleanup 取值非法：{value}（应为 backup 或 remove）',
  'validate.externalLintStagedYaml':
    '外部 lint-staged 配置 {file} 内容不是 JSON（按 YAML 处理），原样保留；vp migrate 不自动合并，请手动转成 JSON 或把规则搬进 vite.config 的 staged 块',
  'validate.prepareAdd': '添加 "prepare": "vp config"',
  'validate.prepareReplace': 'prepare 从「{prepare}」换成 "vp config"',
  'validate.preparePrepend': 'prepare 是无关命令「{prepare}」，前面加 "vp config && "',

  // forms / convert
  'forms.hooksNotObject': 'hooks 不是对象',
  'forms.hookCommandNotString': '钩子 {name} 的命令不是字符串',
  'forms.noHooksInConfig': '配置里没有 hooks',
  'forms.hookNameNotAllowed': '钩子名 {name} 不在 git 钩子白名单内，不迁移',
  'forms.hookCommandEmpty': '钩子 {name} 的命令为空',
  'convert.droppedArgs': '钩子 {name}：lint-staged 参数「{args}」无对应 vp staged 参数，已丢弃',

  // execute
  'execute.notReady': "execute 只接受 status: 'ready' 的校验结果，收到 {status}",
  'execute.done': '迁移完成：{created} 个新建，{backups} 个备份，{deleted} 个删除',
  'execute.extracted': 'lint-staged 字段已抽为 .lintstagedrc.json，下一步跑 vp migrate 合并',
  'execute.unhandled': '未自动处理：{item}',

  // migrate
  'migrate.alreadyMigratedReport':
    '# husky-to-vite-hooks 迁移报告\n\n{dir} 已有 .vite-hooks/，判定已迁移，未做任何改动。\n',

  // report
  'report.title': '# husky-to-vite-hooks 迁移报告',
  'report.time': '- 时间：{time}',
  'report.dir': '- 目录：{dir}',
  'report.status': '- 状态：{status}',
  'report.huskyForm': '- husky 形态：{form}',
  'report.lintStagedForm': '- lint-staged 形态：{form}',
  'report.vitePlus': '- vite-plus：{state}',
  'report.vitePlusInstalled': '已安装',
  'report.vitePlusMissingForce': '未安装（force 越过）',
  'report.cleanup': '- cleanup：{cleanup}',
  'report.hooks': '## 钩子',
  'report.noHooks': '（无钩子）',
  'report.hookTitle': '### {name}（来源 {source}）',
  'report.conversion': '- 转换：`{from}` → `{to}`',
  'report.verbatim': '- 原样保留：`{command}`',
  'report.boilerplate': '- 删除样板行：`{line}`',
  'report.extractTitle': '## lint-staged 字段抽取',
  'report.extractBody':
    'package.json 的 lint-staged 字段已抽出为 `.lintstagedrc.json`（内容原样，未转换命令）。',
  'report.extractDepNote': 'lint-staged 依赖本工具不删，交给 vp migrate 合并时删。',
  'report.externalTitle': '## 外部 lint-staged 配置',
  'report.externalBody': '原样保留、未读未改：{files}。合并进 staged 块是 vp migrate 的工作。',
  'report.filesTitle': '## 文件处置',
  'report.created': '新建',
  'report.modified': '修改',
  'report.deleted': '删除',
  'report.backups': '备份',
  'report.fileSection': '- {title}：{items}',
  'report.prepare': '- prepare：{note}',
  'report.unhandledTitle': '## 未自动处理（需人工确认）',
  'report.unhandledItem': '- {item}',
  'report.dryRunNote': '- dry-run：以下为计划，未改任何文件',
  'report.plannedCreated': '计划新建',
  'report.plannedModified': '计划修改',
  'report.plannedDeleted': '计划删除',
  'report.plannedBackups': '计划备份',
  'report.nextTitle': '## 下一步',
  'report.next1': '1. 跑 `vp migrate` 完成合并（staged 块等），合并后核对 staged 块与钩子命令。',
  'report.next2':
    '2. 跑 install 或 `vp config` 装 hooks dispatcher，确认 core.hooksPath 指向 .vite-hooks。',
  'report.next3': '3. 实际提交一次，验证钩子触发。',
} as const;
