# g01 — 原生体验与交付门禁

计划 `canvas-visual-interaction-overhaul` v1.0.0，批准 digest `ad1cfdcb907b46e7a5949b4d429bf32383ddc46faa0a2794ddde6c0111d433d8`。Owner 使用既定 gpt-6-astra/xhigh；未委派、未改计划、未合并 master/push/发布。施工仅在 `C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/canvas-visual-g01`。

生产候选/包源提交：`797c8ac2dbad5dbdb0de716c4232f82f5620cec0`。g01 生产配置唯一变化是 ESLint 精确忽略获批计划的两个冻结预览脚本，不放宽源代码规则。原生验证脚本冻结提交：`bf4dee3c8f43d3ed6995b08154aa0c5d16d77859`；两者之间 `apps/`、`packages/`、`scripts/`、package/lockfile、ESLint 配置的 diff 为空。之后仅提交本报告/证据。

## 门禁结论

最终冻结候选 `pnpm check` 实际退出0，97文件/976测试全部通过；V01–V13在下述明确口径内通过，没有未修复产品 finding。最终报告不把未测系统缩放、物理屏幕目标或 PrintWindow 黑边诊断图写成通过。

| 项 | 结论 | 已核验证据与范围 |
| --- | --- | --- |
| V01 | PASS | n01 真实 11 类组件视觉；最终原生 `reference-*.png`、`l1-output.png`。暖纸面、四类功能色、图形组件、圆/方端口、箭头/控制虚线明确。比较旧版相同 1366×768 L4 完成状态，原文字卡片/常驻说明变为图形与按需详情。 |
| V02 | PASS | 原生 `geometry.json`、`l4-full-*`、`long-details-*`、`completion-*`。1440×900 和 1366×768 **实际逻辑客户区**无横向溢出；顶部运行/停止/评测、进度可见；长 I/O 内部滚动，详情底部可达。 |
| V03 | PASS | 原生 `pointer-trajectory.json` 的重复拖出、直接删除、回收、undo/redo、Esc/pointercancel；前后正式 CanvasDocument。配置/位置/关联线恢复，其他实例不丢失；n02 的 128/512 上限证据保留。 |
| V04 | PASS | 原生近端吸附、异型/方向拒绝、双端重接、占用输入替换、6种取消、精确 zoom=.8 的 24×24 端口；同型机制错误真实运行 completed 后评测 failure，评测零调用。n02 替换→正式保存/运行/评测、元数据清理也经 hash 核验。 |
| V05 | PASS | 原生严格 11 节点/20 边（13数据/7控制）参考图两尺寸、分层/选中模型、手动线形/整理/undo。三输入独立竖道可辨；n02路由报告证明两两重合长度0和有界128/512降级；另外实际可见WebView2补验30/60连续11.007秒/10轮，maxRAF37.1ms、无闪隐。原生重启读取正式保存草稿/路线。 |
| V06 | PASS | 原生双击配置、一次提交/撤销、文本框Delete不删节点、运行只读、轮询保持tab焦点；n03 的11类组件/键盘/焦点约束和n04配置唯一事务、共享/实例范围证据复用。 |
| V07 | PASS | 原生成功三次activation第二次真实5条messages、停止后本轮未执行、冻结运行快照与只读恢复；n03/n04真实失败/部分/中断/证据损坏、多投影/多工具request ID负例。未在native重复全部服务负例。 |
| V08 | PASS | n04的11组负例覆盖预检未启动与明确旧记录入口、最新失败/停止不回退、跨scope/Run迟到拒绝；n03只读latest-attempt顺序/身份/无写审计。原生关闭重启读取同一已持久Run、替身0/0。 |
| V09 | PASS | n04显式两个Playwright配置各1条通过，完整9题+L5旅程32模型/15工具替身；不重复已有课程E2E。g01在真实服务完成前8题后，由正式UI运行/评测第9题，显示同方法2/2及整关modal；评测零额外调用。 |
| V10 | PASS | n04固定旧store blob `164dde61f09627f191addf3f3919b7814da85063`、schema blob `f65d8ff33e28376dc71deb19555b78b43d838ac2`，9历史Run/4通过版/首次复制独立性；原生正式IDB保存、close→restart完整文档相等、旧Run只读恢复。 |
| V11 | PASS | n04完整L5/session旅程及session-projection测试；g01 `supplement/l5-shared-native.png`实际第五关工作区，共用外观/入口可读，读取替身0/0。不重做第五关机制。 |
| V12 | PASS（口径见下） | 可见隔离 WinForms/WebView2，12组真实指针步骤、两真实逻辑客户区、DPI测量；11.407秒连续拖动/接线、12轮、maxRAF20.9ms、hidden0、稳定DOM身份、pageErrors0；30/60另补11.007秒/10轮、max37.1ms。未向Default桌面发键鼠。 |
| V13 | PASS | 最终bf4dee3完整check exit0（97文件/976测试）；包exit0；19项 `test:desktop --integrated` exit0；原生冷启动/重启及全部7,985解压文件hash核验。 |

继承证据已逐项校验：n02 31件、n03 22件、n04 57件（含36截图）；见 [inherited-evidence-audit.json](inherited-evidence-audit.json)。文本允许记录中的CRLF→LF标准化，二进制按原字节。n01视觉及全部n01–n04 handoff已阅读。未把旧任务的真实服务调用或旧profile视为本次通过证据。

## 原生结果与主截图

最终原生目录为 `native/attempt-1793558936679/`；新 profile `canvas-g01-b8d3f56e`。真实 React renderer 的 `index.html`、JS、CSS SHA256 与原样 ZIP 对应文件逐一相等，值在 [native-latest.json](native-latest.json)。仅外部服务边界使用可确定替身；应用编译、runtime、课程评测、正式store和桌面宿主均实际执行。

| 状态 | 证据 |
| --- | --- |
| L1空图、重复实例与实际输出 | [空图](native/attempt-1793558936679/l1-empty.png)、[输出](native/attempt-1793558936679/l1-output.png)、[真实详情](native/attempt-1793558936679/l1-output-details.png) |
| L2历史、L3工具I/O | [L2](native/attempt-1793558936679/l2-history.png)、[L3](native/attempt-1793558936679/l3-tools.png)、[工具详情](native/attempt-1793558936679/l3-tools-details.png) |
| 严格11/20参考图 | [1440数据](native/attempt-1793558936679/reference-data-1440x900.png)、[1366数据](native/attempt-1793558936679/reference-data-1366x768.png)、[1366控制](native/attempt-1793558936679/reference-control-1366x768.png)、[编辑模型](native/attempt-1793558936679/reference-llm-edit-1366x768.png) |
| 正式L4完成图（11/24，与11/20参考用途不同） | [1440](native/attempt-1793558936679/l4-full-1440x900.png)、[1366](native/attempt-1793558936679/l4-full-1366x768.png) |
| 长详情、运行只读、停止 | [1440详情](native/attempt-1793558936679/long-details-1440x900.png)、[1366详情](native/attempt-1793558936679/long-details-1366x768.png)、[运行中焦点](native/attempt-1793558936679/running-readonly-focus.png)、[停止未执行](native/attempt-1793558936679/stopped-unexecuted.png) |
| 同型错误和真正整关反馈 | [错误方法失败](native/attempt-1793558936679/same-type-failure.png)、[1440完成](native/attempt-1793558936679/completion-1440x900.png)、[1366完成](native/attempt-1793558936679/completion-1366x768.png) |
| 持久化/共享第五关 | [重启同Run](native/attempt-1793558936679/restarted-stored-run.png)、[L5](supplement/l5-shared-native.png) |

视觉审查实际查看了上述编辑/概览/长详情/完成截图及连续交互截帧。图形形态可辨，暖底与蓝/琥珀/紫/青绿功能关系明确。11/20三输入通道没有长段合成一根干线；回边沿外围走，数据/控制层可分别追踪。全图概览低缩放明确显示“返回编辑视图”，不宣称概览小字适合编辑。返回编辑至少0.8；[port-target.json](native/attempt-1793558936679/port-target.json)实测0.8、端口24×24、标题16 CSS px（变换后12.8）。

同尺寸比较只读取仓库已有 [旧版1366 L4完成截图](../../first-four-canvas-experience/g01/real/real-final-l4-1366x768.png)，与本次同课程完成状态/同尺寸对照；实例ID和显式整理后的坐标不相同，不假称像素完全相同的图。旧截图仅作视觉基线；未继承旧真实调用额度或重读旧profile。

[连续轨迹](native/attempt-1793558936679/continuous-trajectory.json)记录每帧时间及真实节点位置；[手势轨迹](native/attempt-1793558936679/pointer-trajectory.json)记录指针坐标、18步移动、before/after正式文档。最终11.407秒12轮是在工程检查停止后执行，最大间隔20.9ms，没有节点卸载/隐藏或突然错位。结合8个实际过程截帧及吸附/实际目标一致断言，没有观察到可感知长停顿、闪隐或误接。这个结论不是仅由150ms阈值绿色推断；它限于本次11秒场景，不声称所有机器/恶意最大图无延迟。

### 30节点/60边原生补验

使用n02已验证的 `extended-document.json`，SHA256 `07122fef82718b17f5bb74800ba034f9462763e675c096841a25973ec74d71c4`，复用本节点新建的隔离profile `canvas-g01-b8d3f56e`。正式renderer/可见WebView2，1440×900逻辑客户区、zoom0.8；实际连续拖动及接回同一合法输入 **11.007秒、10轮**，maxRAF **37.1ms**、>100ms=0、hidden0、sameNodes=true，其他29节点位置及60条语义端点保持。真实keyboard端口button焦点保持，最后概览全部30节点四边在surface内。替身模型/工具0/0，真实0/0。

实际查看了移动前后和8个过程截帧，节点随指针移动、相关路线更新，未观察到明显停顿、闪隐或误接；相邻端口与独立线仍清楚。此结果补足n02 headless曾观察到123.6ms的原生手感风险，不以4节点小图替代。见 [逐帧/手势/前后图](extended-native-pass/trajectory.json)、[编辑中](extended-native-pass/continuous-0.png)、[移动后](extended-native-pass/edit-after.png)、[30/60概览](extended-native-pass/overview-30-60.png)。概览仍不冒充可读编辑。

精确一次性命令/源码保存在 [extended-native-config.json](extended-native-config.json) 和 [extended-driver.txt](extended-driver.txt)：`python tests/integration/n06/perf/isolated_desktop.py docs/work-products/canvas-visual-interaction-overhaul/g01/extended-native-config.json`（Python用配置所示固定路径，CANVAS_PYTHON同值）。子命令为固定Node24.19 `--input-type=module --eval <逐字脚本>`，没有新增或更改检查源码，bf4dee3最终check仍对应完整源树。子进程exit0（18.75s），Default桌面前后不变。结束恢复测试副本原server，hash见 [restore记录](extended-native-pass/restored-package-server.json)。

早期补验只在探针收尾失败：误对不可focus的data-port div断言焦点，且清理时仅检查exitCode未处理signalCode，遮盖了原断言。保留 `extended-native-attempt1.log`、`extended-native-attempt2-result.json`、`extended-native-final/failure.json`；原始帧轨迹本身为11.28秒/max34.2ms。修正为产品实际keyboard button与正确进程退出判断后通过；没有据此修改或降级产品行为。

## DPI、尺寸与没有覆盖的范围

实测Windows 11 `10.0.26200`、OS monitor scale **150%**、effective DPI **144**。宿主 process/window DPI awareness均为**0（unaware）**，window DPI96，WebView2 DPR1。`dpi.py`分别在unaware和PerMonitorV2调用线程读取Win32客户区/窗口矩形、ClientToScreen角点；未更改宿主或系统缩放。正式runtime `156.0.4314.58`、SDK `1.0.4314.35`；字体解析链 `Inter, Segoe UI, Microsoft YaHei, sans-serif`，无在线字体请求。

| 请求口径 | 实际逻辑客户区/浏览器inner | Win32物理客户区 | 结论 |
| --- | --- | --- | --- |
| 1440×900逻辑 | 1440×900，DPR1 | 2160×1350 | 已完成计划同尺寸原生页面/指针验收 |
| 1366×768逻辑 | 1366×768，DPR1 | 2049×1152 | 已完成计划同尺寸原生页面/指针验收 |
| 1440×900物理诊断 | 被最小窗口限制为1008×661 | 1512×991 | 未达到请求物理尺寸，不记通过 |
| 1366×768物理诊断 | 被最小窗口限制为1008×661 | 1512×991 | 未达到请求物理尺寸，不记通过 |

现有 `DesktopWindow.MinimumSize=1024×700`（外框）和DPI行为与获批基线完全一致，未修改。补充最小尺寸下页面无横向溢出，详情为960×621、footer bottom640，小于661客户区高度；见 [supplement/report.json](supplement/report.json)。此补充是尺寸口径诊断，不把它扩展成未获批的宿主DPI/响应式重构。

所有 `*-physical.png` 是 **PrintWindow诊断，不是有效的桌面合成后物理视觉证据**：隐藏窗口尝试得到黑画布；可见隔离窗口的WM_PRINT内容仍为左上逻辑栅格，物理buffer右/下有黑边。保留原始文件用于解释，不据其声称已观察150%合成后的字体清晰度。主截图均由真正WebView2 `CapturePreview`取得，表示其实际渲染客户区。没有切换到用户Default桌面来补物理合成截图。

100%/125%系统缩放**未测**；没有用deviceScaleFactor模拟冒充。两物理目标尺寸和150%最终桌面合成清晰度**未验证通过**，已向Manager报告。真实模型和真实网页调用均**0**，本轮**没有重新验证官方服务可用性**。

## 调用账本与隔离

全部 native profile为本节点新建。测试端点通过本地fixture dispatcher替换外部适配器；服务来源 `origin=test`，没有伪造real收据、前端写passed或读取个人key。正式全量Run/evidence、result、文档和计数分别存档。

| 旅程 | 替身模型 | 替身工具 | 真实模型/网页 |
| --- | ---: | ---: | --- |
| 最终native新profile服务seed（教学+前8题） | 19 | 8 | 0/0 |
| 最终native UI：同型错误、停止、最后一题 | 4 | 3 | 0/0 |
| 评测/详情/配置/布局 | 额外0 | 额外0 | 0/0 |
| 同profile正常close/restart只读Run恢复 | 0 | 0 | 0/0 |
| supplement（另一次已通过本节点profile复读） | 0 | 0 | 0/0 |
| 30/60原生补验（同一新建隔离profile，无新seed） | 0 | 0 | 0/0 |
| 19项desktop生命周期fixture | 0 | 0 | 0/0 |

失败/早期尝试另存各自 `native/attempt-*`，没有与最终旅程混算：首轮选择器错误 `.canvas-palette`，第二轮等工程检查超时，第三轮完整通过但端口量测zoom1；最终补精确0.8并采用可见隔离窗口。每个新native尝试独立seed19/8；前两次没有模型运行或同型错误运行产生0模型的结果，第三次和最终各自UI4/3。所有尝试真实调用合计仍0/0。早期19/8不是官方服务调用，也不是重复“9题课程E2E”的新宣称。

首个desktop启动失败是子PATH误选pnpm11.25，测试未开始，保留 `test-desktop-launch-failed.*`；固定PATH后19项exit0。所有isolated结果都记录前后inputDesktop=`Default`且未切换。计数不包含任何既有真实任务的历史账本。

## 工程检查与便携包

Node24.19.0 / pnpm11.19.0；offline frozen install完成。首轮 `pnpm check` 实际exit0，97文件/976测试，耗时340.15s；[原始结果](fullcheck-result.json)、[日志](fullcheck.log)。验证脚本随后补齐，冻结到bf4dee3后执行的最终 `pnpm check` 也实际exit0，97文件/976测试，耗时242.86s；见 [最终结果](final-fullcheck-result.json)、[最终日志](final-fullcheck.log)。不把首轮未经说明映射到后改脚本。最终build生成的全部8个dist文件与ZIP字节相同，见 [源码/包一致性](source-package-identity.json)。

`pnpm package:windows` exit0；`pnpm test:desktop ZIP --integrated`在隔离桌面exit0、19检查，见 [package-result.json](package-result.json)、[test-desktop-report.json](test-desktop-report.json)、[test-desktop-config.result.json](test-desktop-config.result.json)。两条指定课程E2E已经由n04按3196串行完成，无源码新风险，不机械重跑；完整工程检查仍覆盖全部97测试文件。

ZIP绝对路径：

`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/canvas-visual-g01/release/AgentLearning-0.3.0-windows-x64-20261101T174718Z.zip`

- SHA256：`fa53463de30732d79f8e3e386f7628a9839193dc564e1cf455c70b39aadeaee2`
- ZIP大小：388,924,660 bytes；7,985文件；解压合计860,006,890 bytes。
- [完整清单](zip-manifest.json)、[包审计](artifact-summary.json)。官方Node与WebView2归档锁哈希匹配；只复制Manager已核验的不可变官方缓存，不联网下载或借旧profile。
- 无个人profile、DPAPI连接、SQLite历史Run、个人密钥文件或fixture路由进入包。第三方npm包自带测试样例名称不等同用户凭据；未读个人凭据来做比较。默认CDP关闭，必须显式test profile + test-cdp且非input桌面才允许调试。

只完整解压一次至 `C:/Users/23985/AppData/Local/Temp/Agent Native 验证 hiGCLX/独立 解压`；生命周期检查随后移动为 `.../换目录 后启动`。原样ZIP在无Node/pnpm PATH的环境成功冷启动真实React/生产后端，正常关闭并重启确认原生命周期；之后在此**测试副本**注入生命周期页做专项，再恢复原样生产renderer，仅替换外部fixture边界完成真实Canvas保存/已存Run重启读取。生命周期注入页从未用作视觉证明。

验收后恢复测试副本的原生产server/index，删除本次生成的fixture.js；[干净解压审计](clean-extraction-audit.json)逐一核验全部7,985文件与原ZIP清单相等，无额外/丢失文件。ZIP本体从未改写。旧包、旧树和个人资料均保留；没有为腾空间删除其他任务资料。

使用：把完整ZIP解压到本地目录，运行 `Agent学习.exe`；不单独移动exe。应用资料按既有规则存于LocalAppData，连接自行输入；绑定不会自动验证服务可用性。可回退旧包，不清空v2资料。
