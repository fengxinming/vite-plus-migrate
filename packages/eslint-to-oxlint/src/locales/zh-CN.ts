// 中文文案表：key 以本表为基准，英文表用 Record<keyof typeof zhCN, string> 对齐。
export const zhCN = {
  'cli.description': '把目标项目的 ESLint 规则迁移到 .oxlintrc.json',
  'cli.opt.out': '输出目录（默认与项目目录相同）',
  'cli.opt.dryRun': '只校验出计划，不改文件',
  'cli.opt.yes': '跳过确认弹窗',
  'cli.opt.logLevel': 'silent|error|warn|info|debug（默认 info）',
  'cli.opt.silent': '等价 --log-level=silent',
  'cli.opt.reportFile': '写迁移报告（默认 oxlint-migration-report.md，可带路径）',
  'cli.opt.noReportFile': '不写迁移报告',
  'cli.opt.lang': '界面语言：zh-CN（默认）| en',
  'cli.langInvalid': '--lang 取值非法：{value}（应为 {langs}）',
  'cli.logLevelInvalid': '--log-level 取值非法：{value}（应为 {levels}）',
  'cli.plan': '形态：{kind}，源配置：{configFile}，生成：{outputFile}',
  'cli.planBackup': '原配置将备份到：{backupFile}',
  'cli.confirm': '按以上计划执行迁移？',
  'cli.cancelled': '已取消，未做任何改动',
  'cli.nonTty': '非交互终端且未确认：请带 --yes 后重跑',
  'cli.backupExistsPrompt': '目标备份已存在：{conflicts}。怎么处理？',
  'cli.backupClean': '清理已有备份，继续迁移',
  'cli.backupExit': '退出（自己处理后再跑）',
  'cli.exited': '已退出，未做任何改动',
  'cli.done':
    '迁移完成（{kind}）：展开 {expanded} 条，写进 {outputFile} {migrated} 条，格式类 {format} 条，未迁移 {skipped} 条，off {off} 条',
  'cli.doneBackup': '；原配置已备份到 {backupFile}',
  'cli.doneReport': '；报告：{reportFile}',
  'cli.dryRunNote': '（dry-run：只出计划，未改任何文件）',

  'validate.notProject': '目标目录不存在或不是目录：{dir}',
  'validate.conflict':
    '检测到两个版本形态共存：flat 配置 {flat} 与 legacy 配置 {legacy}。不做自动处理：请先保留其中一个版本、删掉另一个，再重新运行迁移。',
  'validate.noConfig':
    '在 {dir} 没找到 ESLint 配置（eslint.config.* / .eslintrc* / package.json 的 eslintConfig）。请确认目录指向项目根目录。',
  'validate.backupExists':
    '备份文件已存在：{conflicts}。为免覆盖已有备份已停止，请自己处理（改名或删除）后再跑。',
  'validate.ignored': '同形态多份配置，实际使用 {used}，忽略 {ignored}',

  'flat.missingDep':
    '加载 {file} 失败：目标项目缺少依赖 "{missing}"。\nflat config 的 import 从目标项目解析，请先在项目目录装好依赖（pnpm install）再迁移。',
  'flat.loadFailed': '加载 {file} 失败：\n{detail}',

  'legacy.missingDep':
    '展开 ESLint 配置失败：目标项目缺少依赖 "{missing}"。\n共享配置/插件从目标项目解析，请先在 {dir} 装好依赖（pnpm install），\n或只装迁移需要的：pnpm add -D {installName}（迁完可删）。',
  'legacy.expandFailed': '展开 ESLint 配置失败（{dir}）：\n{detail}',
  'legacy.tsDegraded': '.ts 范围展开失败，仅按 .js 范围迁移：{detail}',
  'legacy.regexNote': '选项里的正则已转成字符串，迁完请核对',
  'legacy.nonJsonNote': '选项里有无法写入 JSON 的值（{type}），已转成字符串，迁完请核对',
  'legacy.eqeqeqNote': 'eqeqeq 的 allow-null 已等价改写为 ["always", { null: "ignore" }]',
  'legacy.infinityNote': '选项 {key}: "∞" 已删除（oxlint 不认，等价于不限制）',
  'legacy.unknownKeyNote': '选项 {key} oxlint 不认，已删除',
  'legacy.knownUnsupported': '已知 oxlint 不支持',
  'legacy.nurseryNote': 'nursery 孵化期规则，行为可能变化',
  'legacy.typeAwareNote':
    '类型感知规则，需要 oxlint --type-aware（或 options.typeAware）才真正运行',
  'legacy.dedupedBy': '被 {name} 覆盖（同名去重）',
  'legacy.dedupedWith': '与 {name} 映射到同一条 {target}，已去重',
  'legacy.formatHintDefault': '去 oxfmt（fmt）里配对应选项',

  'report.title': '# ESLint -> Oxlint 迁移报告',
  'report.kindFlat': 'flat config（官方 @oxlint/migrate）',
  'report.kindLegacy': 'legacy .eslintrc（ESLint 内部加载展开 + 映射表）',
  'report.kind': '- 配置形态: {kind}',
  'report.source': '- 源配置: {file}',
  'report.output': '- 生成配置: {file}',
  'report.backup': '- 原配置备份: {file}',
  'report.summary': '## 汇总',
  'report.manual': '## 后续手动确认',
  'report.manual1':
    '- env/globals/ignorePatterns/parserOptions 未自动迁移，需要的话手动补进 .oxlintrc.json。',
  'report.manual2':
    '- oxlint 默认 correctness 类别仍生效；要与原 ESLint 严格对齐，在配置里加 categories 并按需关闭。',
  'report.manual3': '- 生成后跑一遍 oxlint（或 vp lint），个别选项值不兼容会在那里暴露。',
  'report.flatMigrated': '生成配置规则: {count} 条（含 overrides）',
  'report.flatSkipped': '未迁移: {count} 条',
  'report.sectionSkipped': '未迁移规则（{category}，{count} 条）',
  'report.sectionWarnings': '官方迁移工具的警告',
  'report.legacyExpanded': '展开规则（js/ts 并集）: {count} 条',
  'report.legacyMigrated':
    '写进生成配置: {count} 条唯一规则（base {base} 条 + ts overrides {overrides} 条）',
  'report.legacyFormat': '格式类（去 oxfmt 配）: {count} 条',
  'report.legacyUnsupported': 'oxlint 不支持: {count} 条',
  'report.legacyOff': 'off: {count} 条',
  'report.sectionFormat': '格式类规则（{count} 条）',
  'report.sectionUnsupported': 'oxlint 不支持的规则（{count} 条）',
  'report.sectionOff': 'off 的规则（{count} 条，未写入生成配置）',
  'report.sectionDeduped': '同名去重',
  'report.sectionNoted': '已迁移但需注意',
  'report.sectionWarning': '警告',
};
