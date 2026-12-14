# g01 最终交接

批准计划 `canvas-teaching-content-refinement` v1.0.0，26 文件未改。工作树 `D:/CodexWorktrees/canvas-teaching-content-refinement/g01`，分支 `codex/canvas-teaching-g01`。本节点沿用请求配置 gpt-6-astra / xhigh，未升降档；工具未回显 effective 配置，不将请求值冒称为有效值。

## 交付

- Windows ZIP：`D:/CodexWorktrees/canvas-teaching-content-refinement/g01/release/AgentLearning-0.3.0-windows-x64-20261102T234731Z.zip`。
- 399,808,920 bytes；SHA256 `84d46033b3fcff8ce87b0d9b55bb199108fa6692300b5f6ecfc8650c50e2cf5c`。
- package03 的生产构建输入为 `447ec4c17cc945bb506aea83c67299e27ebee7bf`；最终检查源码为 `e1b41e6b7cce0ad1fa4d2be65ed4d5fd878c078e`，与前者生产输入完全相同。check05之后仅有Markdown/生成证据JSON，以及tests/integration/level05/e2e/course.spec.ts第195、209两行的行尾空白清理；忽略行尾空格对比e1b41e6没有差异，无产品/构建输入或可执行语义变化。未重复已通过检查；最终提交SHA见Owner结束消息。
- 8,376 ZIP 文件；399 dist 文件（397 web + 2 server）。`source-package-map.json` 核当前生产输入的字节/Git blob、全部 dist 对 ZIP 清单、默认 production/debug 边界。`package-impact.json` 核 package02→03 一行 CSS 影响及 1,264,925-byte 主 JS 相同 SHA；Manager 另已逐字比较主 JS、逐个 ZIP 解压流核 SHA。
- EXE SHA256 `1532a5f9c13d843f09d4170306a063c033d425825642182f3fe6a50205b307ee`。Node 24.19.0、pnpm 11.19.0、WebView2 SDK 1.0.4314.35 / Runtime 156.0.4314.58。

## 验证入口

逐 V01–V14 的真实结果、来源和范围在 `docs/work-products/canvas-teaching-content-refinement/g01/README.md`；完整失败/未决观察在同目录 `failures-and-limits.md`。`command-results.json` 列每次命令真实退出码，`evidence-index.json` 列外部文件绝对路径、bytes、SHA。其范围不遍历 profile、凭据导出或整个 runtime。

索引冻结结果：1,215 外部工件、178,222,657 bytes；804 生产/构建输入、399 dist、67 条命令记录（32 次 exit0、35 次非0，含已解释失败与原样保留的未决观察）。collector 实际 exit0；Manager 已独立逐文件核 hash/bytes、命令退出码及当前生产源码无差异。最终提交不再改变这些外部文件。

最终 `pnpm check`（check05）exit0：106测试文件/1056测试全过，Vitest318.23秒，lint、依赖边界、tsc、生产build均0。已通过的正式命令：package03 exit0；canvas-loop 1 个实际 journey exit0（原前四关9题/分轮）；level05 1 个实际五轮 journey exit0（同第五轮 config 的 exercise→排队 selftest、双作品、零新增调用交付）；package03 的 test:desktop --integrated 19项 exit0。

原生证据使用真实 EXE、产品 renderer 和发行 WebView2 Runtime，通过 CreateDesktop 且从未 SwitchDesktop。多数旅程是新 UUID/profile；布局续验是已关闭的本任务 Session01/后续测试资料的独立文件副本，再建新 UUID，无共享可写 hardlink/junction 内部数据。C: 测试路径的 junction 仅指向各自 D: 新目录。未读个人凭据，全部示例秘密无效，真实模型/网页工具请求始终0。

主要原生结果：pointer07的已过步骤+pointer09补齐；connections02 20段真实组件→DPAPI/private pipe→request层；persistence02 9旧Run及通过图深等；Session01真实非空A/B历史、held Run/队列/预算/recovery/crash；tutorials05/06已过步骤+faults01，26页/每关More/8自然循环；config-shots01补9张无遮挡字段图；package03 layout-gate02的9组状态/尺寸+layout-canvas03的12组L1–4高度链；cold-final01非默认页零激活自然播放0.0995→1.1109秒；desktop02 19项。整体 exit1 的尝试始终保留 exit1，只复用明确已通过步骤。

layout-gate02没有执行末尾旧4Run深比较；layout-canvas03实际冻结并比较的是其复制资料启动后的5既有Run及输入账本，零新调用。原Session01行为证据仍单独有效，两张原空白图不作为可见性证明。

## 最小修复与复用

最终门禁发现并通过责任Owner闭环的产品缺陷：原生启动纯读取错误授予用户激活（n02-native-read）与L5空fieldset的100%高度占位（n04-session-layout）。两项均有保留红样、最小修复、Manager验收、正式重包及受影响原生复验。没有修改课程限额/评分、模型调用预算或媒体自动播放策略。

最后CSS修复只收窄非L5的满高选择器；主JS、后端、全部教程媒体字节不变。原连接/课程/Run/媒体证据按其字段范围复用。两条L5片原本先进入fixed全屏录制，责任Owner已证明三组全屏内部几何及两片hash不变，不改写原成片来源。

## 保留边界

三次旧60秒 private-ready announcement 超时根因未知，全部原日志/profile保留；不把重试成功或root-read修复当作解释。pointer01–03未采集瞬时资格的预览取消/缺失原因未决，后续明确资格的实际手势通过。早期harness失败、两张空白原图及全部旧包均保留。

实测OS缩放150%、WebView DPR1、窗口DPI96；客户区1440×900、1366×768、最小1008×661（outer1024×700）。100%/125%未测；CapturePreview不证明未观察的系统合成字体。n01原128节点/512边阶段最大帧142.3ms、稳定22.4ms保留，前者不是纯routing时间。

外网控制是renderer路由/raw Fetch阻断外部、后端封闭fixture，不声称全OS/Node防火墙。test:desktop初段是生产，后段替换生命周期fixture；它不代替实际教程/组件原生整链。

所有原生进程已正常退出或由其对应harness清理，3210已确认无listener并通知Manager；3196/30905/30906早已释放。未合master、push、发布或清理任何旧资料。等待Manager独立验收最终提交，之后仅保持工作树冻结。
