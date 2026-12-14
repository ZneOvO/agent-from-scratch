# 当前实现与复现基线

计划以当前 master 的 `78c250a71ccdaf99abcd07dedb5defc719542bfb` 为起点。截图由用户在 2026-11-05 提供，保存原始字节；截图是裁切后的展示，不能直接按图片像素倒推 CSS 尺寸。

| 观察 | 代码和可复用证据 | 对新计划的影响 |
|---|---|---|
| 标题重复，运行时信息散在多条横栏 | `apps/web/src/WorkspaceApp.tsx` 中全局课程页头、`tutorials/TutorialGate.tsx` 的教学入口、`workspace/CanvasWorkbench.tsx` 的工作台标题及运行状态各有自己的渲染位置。 | 用户标记的两行是教学入口与关卡/任务操作行。合成一行，收纳状态与运行设置；全局课程导航保留，画布编辑工具仍在图旁。 |
| 右边任务卡、底部结果栏挤占画布 | `workspace/canvas-workbench.css` 中常驻任务栏宽 292px，窄窗 264px；`.workbench-output` 至少 36px，展开后可遮挡画布。另有 `TeachingCanvas.tsx` 的 `.canvas-notice` 常驻底边。 | 当前题目正文进任务阅读弹窗；将底栏整组功能迁到默认折叠的右侧；编辑反馈和底部结果是两个不同的迁移点。 |
| 缩小仍看不到上下游 | `editor/sharedcanvas/geometry.ts` 的固定宽 280、端口间距 42、首端口 108。当前节点高为 162 + 42 ×（最长一侧端口数 − 1）。五行节点在 80% 时为 224×230.4 屏幕 CSS px。旧紧凑开关或隐藏控制端口不收回已预留的整块高度。`viewport.ts` 当前范围 80%–150%。 | 改可见节点几何、显式整理的间距、画布分配和缩放入口；只改 CSS 或只调缩放下限均无法验证接线体验。 |
| 可编辑表面比工作台边框小 | 上次交付的选中连线场景，真实 WebView 的画布实测为 934×385、864×262、560×197 CSS px，对应 1440×900、1366×768、1008×661 客户区。见 `docs/work-products/canvas-editability-budget-singletons/g01/verification.md` 指向的打包记录。这是一种操作状态，空闲态另测。 | 基线与成品应对照同一张图、视角、选中态、尺寸，量实际可用 ReactFlow 表面并扣除遮挡。 |
| 教学是应用内模态阅读页 | `tutorials/TutorialPlayer.tsx` 使用 HTML dialog；`scripts/launcher/DesktopWindow.cs` 只开一个主 WebView，拦截浏览器弹窗。 | 任务阅读页沿用主窗口内模态交互，关闭回原画布，适用键盘、焦点和屏幕阅读；无需扩展宿主弹窗权限。 |
| 任务和评测已有可信来源 | `workspace/current-task.ts` 区分公开题、教学草稿及第四关第二轮来源 Run；`workspace/attempt-state.ts` 区分当前与历史证据。评分返回 success、failure、inconclusive 和已有诊断，见 `packages/evaluation/src/canvas.ts`。 | 题面在阅读页完整呈现；成功弹窗由当前题本次评测驱动，区分教学轮、公开题、整关首次完成、旧记录和证据不足。 |

## 起点与复查

这次隔离新玩家实录提供了更接近反馈场景的基线：1440×900 的第三关原帧（`D:/CodexTaskData/player-demo-20261105a/frames-3-3/0000159.jpg`）可见绘图表面约 934×481。第三关最后通过图为 8 点 7 边，节点包围盒 1420×676 画布单位，80% 时约 1136×541；第四关为 11 点 24 边，约 1800×1064，80% 时约 1440×851，均未计外绕连线和边缘留白。基线用完整画布对照同类图，同时对被选中的真实上下游做局部验收。

- 附图：[重复的教学与关卡操作栏](evidence/before-header.png)、[标记出的底部结果栏和操作回执](evidence/before-canvas.png)。原图 SHA-256 分别为 `191cd780089481a87e62e34978273a821e7bfa046d56d49f0315eff67ccc1d52`、`0254f9133967f0d9ea93d214b5c813ab04f36830cbb9ef3d875777255bcfa5e0`。
- 上一轮普通玩家录像在项目的 `output/前四关实录-2026-11-05`；第三关可对照工具动作，第四关 2:36 起可对照三页任务。工作树收录的附图即使没有本机视频也可用于复现。
- 可复用 `tests/integration/workshop-guidance/{layout,minimum,feedback,course}.spec.ts`、`apps/web/src/editor/sharedcanvas/harness/`、`tests/integration/canvas-onboarding-native/`、`scripts/singleton-browser.mjs` 等。对专门要求旧右卡常驻或旧底栏 DOM 的断言，先记录旧期望，再用等价的用户操作和新几何门槛替换；继续覆盖身份隔离、证据读取、停止、保存与操作锁。
