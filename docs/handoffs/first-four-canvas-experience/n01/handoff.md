# n01 handoff — Windows 桌面宿主与便携运行基础

状态：**节点范围实现与 fixture/native 验收完成**。生产业务回调按已批准边界留给下游，不宣称已集成。无模型/课程网页真实请求，未读取真实凭据。

## 结果提交与范围

- 实现提交：`5ee400bc86ce6f11f9e2956a6b6befbeaf311ce0`（feat(desktop): host learning UI in pinned WebView2 portable shell）。本 handoff 所在的后续证据提交还包含 hash-locked license 的 `.gitattributes` 字节保留、harness `--integrated` 选项和交付文档。
- 分支：`codex/first-four-canvas-n01`。固定计划 base `47728ddf6e7e5330c580a91e4e1a1fad3f02dadd`；已保留 Manager 重建的44文件用户覆盖层。不 merge/push/publish，未改 Manager state/events。
- 原生宿主：scripts/launcher 的 Launcher、DesktopWindow、DesktopSettings、LocalService、NativeDialogFixture；build-native、SDK/runtime/Node lock、打包/ZIP清单、原生验证 fixture。
- 后端入口：apps/server/src/index.ts / launcher-control.ts。前端窄客户端：apps/web/src/desktop/bridge.ts。根 package.json 仅加 test:desktop，未新增 npm 依赖或改 pnpm-lock。eslint 忽略大 release 目录。
- 文档：docs/release/desktop-bridge-v1.md、windows-launcher.md；历史 v1 验证报告已加历史标识。证据在 docs/work-products/first-four-canvas-experience/n01/。

## 实现结果

正式 x64 .NET Framework 4.8 WinForms 内嵌 WebView2，随包 Fixed Runtime、managed SDK/x64 Loader 与 Node，学习页渲染成功才展示。失败可重试/明确强制退出，无外部浏览器兜底。

固定 `http://127.0.0.1:3210`，稳定 `%LOCALAPPDATA%/AgentLearningDesktop/{profile-v2,data-v2,connections}`。按用户/profile 单实例，私有继承 stdin/stdout 的随机 token/PID/serviceInstance 所有权握手，Windows Job 只终止自己进程树。未知端口占用保留且报错。资源路径独立于数据目录，换解压目录不丢草稿/连接/workspace identity。UNC/网络盘拒绝；Runtime AppContainer RX ACL 限定包内且拒绝 reparse-point，未禁用 sandbox。

DPAPI CurrentUser 加密连接与 receiptKey，完整绑定 provider/endpoint/model/options；恢复 secret 仅通过私有 Node 通道，renderer 只得元数据/确认。默认不记住、取消记住 remove、显式系统 Open/SaveFileDialog 导入导出。凭据不进日志/普通配置。缺 receiptKey 且已有证据会失败，不重新生成验证身份。

active→选择继续/停止；继续保留窗口；停止先 cancel，再 renderer flush，后 backend drain，最后 shutdown/dispose。flush失败/10秒超时、backend失败/15秒超时都保留窗口并说明未确认保存；强制退出有单独明确确认。外部导航/子框架/popup/任意方法拒绝，http(s) 外链仅显式系统打开，生产无 CDP。

## 验证与正式宿主证据

- `pnpm dlx pnpm@11.19.0 exec tsc --noEmit`：通过。
- 受影响 server/bridge/package/fixture/zip 文件 ESLint：通过。
- `pnpm dlx pnpm@11.19.0 package:windows`：前后端构建、x64 CodeDOM 编译成功。最终原生修订由相同 build-native.ps1 重编，zip-directory.mjs 重新生成归档。Vite 仅既有大 chunk 警告。
- `python -X utf8 tests/integration/n06/perf/isolated_desktop.py release/native-smoke.json`：**19/19 具名检查通过**，131.797秒，退出0；配置实际使用用户指定的 Python 绝对路径与 Node 24.19.0。机器可复用命令见 windows-launcher.md。
- 实测 OS：Windows 11 家庭版 中文版 10.0.26200。Runtime **156.0.4314.58**，SDK **1.0.4314.35**，Node **24.19.0**。客户端 **1440×900 / 96 DPI**。
- 实际隔离 desktop：codex-real-player-n01-native，input desktop 前后 Default。无 SwitchDesktop、无全局 SendInput；CDP 只接该正式宿主。原生文件对话框按 PID/GW_OWNER 验证后，仅 WM_SETTEXT/BM_CLICK 操作已枚举的文件名/确认控件。现代自动升级 picker 的原始失败保留，正式采用系统经典 picker 并已实测成功。
- 截图：`docs/work-products/first-four-canvas-experience/n01/production-ui.png`（原始 ZIP 旧 React UI）、`fixture-ui.png`（相同原生宿主 fixture）。CapturePreview 不是普通 Chromium 截图。
- 清单与结果：native-verification.json、desktop-isolation.json、native-events.jsonl、fixture-order.jsonl、verification.md、artifact-summary.json。覆盖冷启动、二次启动、Job、端口冲突、桥来源/URL/schema、真实文件选择、DPAPI save/restore/remove、换包目录、继续与停止退出、flush/drain/cancel失败和超时、缺密钥拒绝。

## 最终基础 ZIP

- 绝对路径：`C:\Users\23985\Documents\ChatGPT\.agent-learning-worktrees\first-four-canvas-n01\release\AgentLearning-0.3.0-windows-x64-n01.zip`
- SHA256：`56e0361339a7d34cb97cadae6f446882495eae0b08d8407ab17c65b9739993b3`
- 大小：**387425862 bytes**；文件数：**6916**。
- 逐文件 path/bytes/SHA256 清单：`C:\Users\23985\Documents\ChatGPT\.agent-learning-worktrees\first-four-canvas-n01\release\AgentLearning-0.3.0-windows-x64-n01.zip.manifest.json`
- ZIP校验文件：`C:\Users\23985\Documents\ChatGPT\.agent-learning-worktrees\first-four-canvas-n01\release\AgentLearning-0.3.0-windows-x64-n01.zip.sha256`；ZIP实际原生验证报告：`C:\Users\23985\Documents\ChatGPT\.agent-learning-worktrees\first-four-canvas-n01\release\AgentLearning-0.3.0-windows-x64-n01.zip.verification.json`
- Node exe 与官方 SHASUMS256.txt 一致；Node/SDK/Fixed Runtime 的版本、下载URL、SHA256与许可证记录见 artifact-summary.json 和 scripts/launcher/*-lock.json。Fixed Runtime 原样完整随包，license/notices 保留。
- manifest 无用户 .dpapi/.sqlite/.db/profile-v2/api_key_fortest；没有用户数据或真实密钥混入包。大二进制不提交 Git。

## 下游接入（务必阅读 desktop-bridge-v1.md）

**n03**：从 `getDesktopContext()` 取得 `workspaceId/dataRoot/receiptKey/test`，receiptKey不出私有内存。创建 application 时 `registerDesktopBackend(app, {active,cancel,drain,restore})`；active包括所有运行/评测/session活动，cancel实际abort，drain等待运输层与事务/证据完全落盘。restore必须检查 live session 属于桌面workspace、endpoint/provider/model/options精确匹配，绑定vault而不探测。缺回调当前明确 `DESKTOP_BACKEND_NOT_REGISTERED`，这是交接边界而非stub成功。第五关目录已置于dataRoot/level05，认证语义不改。

**n05**：使用 createDesktopBridge 的 hello/list/save/restore/remove/import/export；记住默认关闭，只有显式勾选才save。改endpoint等必须选择对应保存版本，否则拒绝复用旧key。取消记住remove持久项；如需撤销当前绑定同时走现有revoke。旧凭据文件格式保留由原有导入器适配，新桥不自动等价解读旧格式。

**n06**：创建单个bridge实例，`registerFlush(async () => await allDraftAndLayoutTransactions())`，真正等IDB transaction和debounce队列；错误抛出，不能提前ACK。外链显式openExternal，复制走writeClipboard。无回调或失败均会保持窗口，不假报保存。

**n04/g01**：以隔离desktop+显式 `--desktop-test=<id>` / `--test-cdp=<临时端口>` 运行宿主。g01整合生产回调后在verify-package命令末尾加 **`--integrated`**，将基础包“缺回调应拒绝”断言换成真实生产flush/drain成功，其他原生fixture继续复用。该整合模式未在n01的未集成旧UI上假验。

**测试profile/调试与真实来源是不同概念**：DesktopContext.test 仅标识隔离存储/原生测试通道，不能被后端当作gateway evidence origin，也不能因此把真实官方调用伪标fixture或将fixture授信为real。g01在隔离profile做官方验收时，real来源仍必须由后端实际网关与证据认证，计入其独占48模型/24网页账本。n01自身全部fixture且0真实额度。

## 残余边界

生产业务回调、真实持久Run/评测和工作台草稿接入属于n03/n05/n06，不在本节点冒称完成。最终g01应从新整合ZIP复验；Win10、1366×768/125% DPI、真实DeepSeek与9题未由n01实测。外链已验证协议和ShellExecute参数意图，为不扰用户未实际拉起默认浏览器。尚未商业代码签名，沿用计划的.NET Framework4.8系统依赖。完整pnpm check留g01，未额外跑全量回归。

## 定向接口返修追加（2026-11-01）

Manager 指派接替 Owner 修复实际导入顺序问题；本节覆盖前文“import直接私有绑定”和“旧格式留给renderer”的旧交接说明。仍在 `codex/first-four-canvas-n01`，计划base保持 `47728ddf6e7e5330c580a91e4e1a1fad3f02dadd`，返修起点 `427df32e547a3388e63e486bec7e8c9909ae1b9d`。未更改Manager状态/其他节点/源workspace/master，未push/发布。

问题是文件元数据此前未知，旧import先调用restore，无法满足n03“先POST canvas/connection选择精确元数据”的安全约束。现改为真实文件选择→返回非敏感元数据+5分钟单次token→用户确认且HTTP选择成功→confirmImport私有绑定。token固定session、宿主workspace和完整元数据，任何确认尝试即消费；新选择/取消/导航/重启/关闭清除。n03 exact match未放宽，launcher-control也未改；成功后GET /api/v1/session读取credentials内绑定状态/generation。

确认后的secret仅native临时内存保留，返回30分钟、单槽的精确session/metadata引用。显式rememberImportedConnection才DPAPI落盘；releaseImportedConnection释放。导入引用和手工输入均可通过真实SaveFileDialog显式导出，不强迫先记住。取消选择/导出不自动持久化。引用只供当前内存流程，n05须在切session/配置/撤销/卸载时释放，不存入普通草稿。托管内存释放引用，不声称字符串内存已物理擦除。

原生选择器支持旧CredentialFile `configVersion:1.0.0`单连接；保留bindingId/endpoint/model/options，固定缺失provider为明确非官方标签openai-compatible并给用户确认，生成安全native id。0/多连接、未知版本和不符旧contracts的字段/HTTPS/options明确失败，不偷偷选第一项或改第三方地址。新增有限安全原因码供n05展示，不回传异常/secret。完整TS签名、用户确认顺序、错误建议见 `docs/release/desktop-bridge-v1.md`。

变更仅为DesktopWindow/NativeDialogFixture、bridge.ts、受影响原生fixture和说明。原生build-native复用锁定SDK/cache成功；pnpm 11.19.0的 `tsc --noEmit`、相关文件ESLint通过；未跑全pnpm check、未重跑旧19项、未重打大ZIP。

定向native gate使用 `scripts/launcher/verify-import.mjs`，复用本地bundle的Runtime/依赖硬链接（非reparse point），独立输出修订宿主和fixture，不改已验证ZIP。固定Python绝对路径调用既有isolated_desktop.py；**10/10组检查通过，16.063秒，exit 0**。真实系统Open/Save/Cancel成功；选择前restore拒绝/token消费、session/provider/endpoint/model/options/token串用拒绝、显式DPAPI/释放、未记住导入和手输导出、旧文件适配与无效文件、导航清理、flush/drain关闭均通过。Runtime156.0.4314.58 / SDK1.0.4314.35；隔离desktop `codex-real-player-n01-import-repair`，input desktop前后Default，无SwitchDesktop/SendInput。dummy输出扫描无明文secret；应用模型/网页/DNS请求均0。

证据在 `docs/work-products/first-four-canvas-experience/n01/import-repair/`。首次gate的fixture使用JSON属性顺序比较，旧格式规范化后顺序不同导致失败；改为与n03语义一致的canonical精确比较后通过，首次失败日志及desktop证明保留。没有为该fixture问题放宽生产metadata比较。

原基础ZIP SHA256 `56e0361339a7d34cb97cadae6f446882495eae0b08d8407ab17c65b9739993b3` 及原19项结果仍是历史基础包事实，**不包含本次返修，不是新的最终ZIP**。n05生产UI、n03真实session状态刷新及最终整合ZIP仍由下游/门禁验证；本次只对受影响dummy/native协议给证据。
