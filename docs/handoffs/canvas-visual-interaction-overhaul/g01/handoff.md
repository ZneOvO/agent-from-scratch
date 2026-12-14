# g01 handoff — 原生体验与最终交付门禁

已完成获批 v1.0.0 门禁。分支 `codex/canvas-visual-g01`，唯一工作树 `C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/canvas-visual-g01`。Owner保持gpt-6-astra/xhigh，没有进一步委派，没有合master/push/发布，没有改计划/个人profile/旧资料。

生产候选与包source commit：`797c8ac2dbad5dbdb0de716c4232f82f5620cec0`。g01唯一生产配置修改是将获批计划两个冻结CJS预览脚本精确加入ESLint ignores，不改source规则。验收脚本冻结提交：`bf4dee3c8f43d3ed6995b08154aa0c5d16d77859`。本handoff与work-products在其后的证据提交；最终tip在Owner完成消息提供。包源到脚本/证据提交的生产路径diff为空；最终build的8个dist文件与包逐字节相同。

完整 [V01–V13报告](../../../work-products/canvas-visual-interaction-overhaul/g01/report.md)、[实际检查结果](../../../work-products/canvas-visual-interaction-overhaul/g01/verification-results.json)、[源码/包一致性](../../../work-products/canvas-visual-interaction-overhaul/g01/source-package-identity.json)。

## 实际通过

- 最终 `pnpm check`，针对bf4dee3，实际exit0：97文件、976测试，242.86s；lint/boundaries/typecheck/build均成功。此前同生产源码首轮check也exit0，340.15s，因后来完善验收脚本而补最终检查，未覆盖/抹去旧结果。
- `pnpm package:windows` exit0；隔离桌面 `pnpm test:desktop ZIP --integrated` exit0，19个真实专项。原样ZIP/生产React和后端冷启动、正常关闭/重启通过。后段fixture renderer只证明生命周期专项，不作为产品视觉证据。
- 正式renderer未变、仅外部fixture适配器的可见WinForms/WebView2：12组原生手势全部通过，pageErrors0。重复拖出、删除/回收/撤销重做/取消、缩放吸附与类型方向拒绝、两端重接全部取消路径和占用替换、手动路线/分层/整理undo、同型错误真实运行/评测失败、双击/运行只读/焦点、完整L4/长详情/通关反馈及持久化重启均有轨迹和截图。
- 最终精确zoom0.8端口24×24 CSS px，标题16px→12.8；11.407秒连续拖动/接线12轮，最大RAF20.9ms、hidden0、节点身份稳定。实际过程截帧和前后文档没有观察到长停顿、误接或闪隐；不是只凭阈值判定。
- 11/20参考图在两实际逻辑客户区显示全部节点/边；三输入线路保持独立、回边外围。每次resize稳定后显式“全图概览”并断言全部node四边在surface内。正式课程11/24图另列，不混同参考图。30/60另在可见WebView2连续拖动/接线11.007秒、10轮，max37.1ms、无>100ms/闪隐/重建；实际截帧未见明显停顿或误接。128/512复用n02有界算法证据。
- n02/n03/n04继承证据31/22/57件hash核验通过；n04两指定E2E和9题+第五关旅程已有充分证据，没有机械重跑。

30/60补验使用本节点刚新建的 `canvas-g01-b8d3f56e` profile，替身/真实调用均0/0；`extended-native-pass/trajectory.json`记录前后30节点/60边和逐帧轨迹，其他29节点位置及所有语义端点保持。准确命令见报告及 `extended-native-config.json`，一次性脚本作为证据 `extended-driver.txt` 保存，检查源码仍bf4dee3不变。早期探针误focus不可focus的div与未处理signalCode失败已单独保留，实际keyboard button收尾与退出已通过，不是产品finding。

## 尺寸与明确限制

实测Windows 11、OS150%、monitor144dpi；宿主process/window DPI awareness0、windowDPI96，WebView2 DPR1。计划两个**实际逻辑客户区**1440×900与1366×768分别对应2160×1350和2049×1152物理客户区。主要操作/当前状态可见，长详情内滚动，底部可达，无横向溢出。

物理1440×900和1366×768诊断均被既有MinimumSize1024×700外框限制到逻辑1008×661/物理1512×991；未将这两个未达到的物理目标记为通过。旧基线宿主最小尺寸/DPI源码完全相同，不扩大为新宿主/响应式改造。最小可达窗口下布局无横溢出，详情底部640<661。

`*-physical.png`全部仅为PrintWindow诊断：黑画布或逻辑内容置于物理buffer导致黑边，**不是150%桌面合成后物理视觉证据**。主截图由实际WebView2 CapturePreview取得。未声称已观察150%合成后字体清晰度；未切Default桌面。100%/125%系统缩放未测，未用模拟DPR冒充。

真实模型/网页请求**0/0**，没有重新验证官方服务可用性。最终native独立profile seed替身19模型/8工具，UI4/3，评测/配置/详情/布局额外0/0，close/restart只读恢复0/0。每次早期尝试独立记账，不混算为同一旅程。成绩origin=test，没有伪造real收据。

## 交付包

ZIP：`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/canvas-visual-g01/release/AgentLearning-0.3.0-windows-x64-20261101T174718Z.zip`

SHA256：`fa53463de30732d79f8e3e386f7628a9839193dc564e1cf455c70b39aadeaee2`

388,924,660 bytes；7,985文件；解压860,006,890 bytes。[完整清单](../../../work-products/canvas-visual-interaction-overhaul/g01/zip-manifest.json)、[审计](../../../work-products/canvas-visual-interaction-overhaul/g01/artifact-summary.json)。包无个人profile/凭据/旧真实Run或测试路由；CDP默认关闭。官方缓存归档锁hash核验，无额外下载。

唯一完整干净解压目录经移动后为 `C:/Users/23985/AppData/Local/Temp/Agent Native 验证 hiGCLX/换目录 后启动`。原样冷启动后，同一测试副本执行fixture生命周期及原样renderer+fixture外部适配器的正式草稿/Run保存重启验证。验收结束恢复原server/index并删除本次fixture.js，**全部7,985文件与ZIP清单hash相等，无额外/缺失文件**。ZIP从未改写，旧包/旧树保留。

最终原生主证据：`docs/work-products/canvas-visual-interaction-overhaul/g01/native/attempt-1793558936679/`；新profile `canvas-g01-b8d3f56e`。报告明确保留早期脚本选择器错误、等待超时、pnpm PATH失败、zoom1而非.8的早期完整通过记录和PrintWindow取证局限；都未伪标最终通过。

复现入口为 `tests/integration/canvas-g01/`，必须通过 `tests/integration/n06/perf/isolated_desktop.py` 使用本任务新profile/目录，固定Node24.19/pnpm11.19；不能直接从Default桌面启动test模式。当前无本节点残留fixture/native进程。无需再跑已通过门禁；Manager完成机械集成与最终候选交付。
