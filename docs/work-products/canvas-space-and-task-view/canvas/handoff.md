# canvas 交接

分支 `codex/canvas-space-canvas`，起点 `3610b9ae3f8e0af8d2446b2c92d019c9d170922a`，实现提交 `74c74f97d249acf76ce683df5353fca1e5859108`。工作树为 `D:/CodexWorktrees/canvas-space-and-task-view/canvas`。仅修改前四关 sharedcanvas、其几何及交互验证。工作台、课程评测、存档结构和 Session 内核的实现由各自原入口负责。

## 实际操作

节点按当前端口、显示名称和字号取宽高。端口名与状态常驻；长标题留两行，完整名称有原生悬浮提示和详情。隐藏控制口时已经接入的控制口继续显示；图形、真实 Handle、预览、命中查找、箭头、重接及阴影线路共用节点投影。50%/65% 扩开密集行，端口目标始终至少 24 屏幕 CSS px；80% 标题 16、端口 14.4、状态 12 屏幕 CSS px。

点击组件按可视宽度放置，拖放按实际鼠标落点放置。显式整理按列/行实际宽高排列，既有位置不会因进入关卡自动重排。定位框选能容纳的相邻节点及线路并保持当前倍率；入口在组件架“定位组件及连线…”。工具栏当前百分比可选六个档位，滚轮仍连续变化。适配同时考虑回边与控制点，过大图停在 50%，可选节点定位。选择、观察、resize 和任务页不主动重置视角。

## 实测

数值使用独立 headless Chromium、DPR 1、真实工作台 DOM。净表面是扣除缩放控件整列后的全高矩形；结果栏处于默认折叠状态。三档选边另按实际选边工具栏重新测量。

|客户区|默认净表面|选边净表面|恢复原视角 L3 完整/部分/画外|恢复原视角 L4 完整/部分/画外|
|---|---|---|---|---|
|1440×900|1149×711.61|1149×667.22|3/4/1|4/0/7|
|1366×768|1075×599.03|1075×558.64|3/4/1|3/1/7|
|1008×661|749×492.03|749×451.64|2/3/3|2/1/8|

- L3 对照同一组消息组装、LLM Call、Tool Use 和同一端口可见模式。80% 宽度中位数从 224 降到 156.8 CSS px，高度中位数从 230.4 降到 136 CSS px。两个常用窗口中三节点和两条线全部在净表面内。L4 工具执行、历史回传、循环历史的两条数据线也全程可见，回边为 `edge-44fcf599-1fa2-444d-b599-48002a7d1f69`。验证读取每条实际 SVG 路径的 101 个屏幕采样点，检查无遮挡、端点与视觉插座的间隙。图上数据线与各自旁边的控制线均保留。真实图的 node/port/edge ID、原坐标、整理坐标、窗口和截图 SHA-256 在 [测量摘要](measurements.json)。
- 50%、65% 在整张 L4 11 点 24 边图上记录 pointerdown/up 命中。用工具执行的 `results` 新接实际输出的 `toolResults`，重接到历史回传的 `results` 并原子替换已占用的输入。非法类型接线被拒绝；键盘创建同端点新线；回边经鼠标调弯、撤销。两档均编辑系统提示、重新打开读取修改值、移动节点、撤销。每个完整可见端口的中心用真实 `elementFromPoint` 核对，分别验证六个整档和滚轮中间值 1.425。
- 另一生产渲染器夹具逐档实测拖入预览和落点、删除/撤销、鼠标/键盘移动、起/终点重接、双击线加点和键盘调点。44 组组件/字号记录涵盖全部 11 种组件，长标题和运行状态另外核对。18 组视角/锁验证包括历史 0.2、0.5、0.75、2 和 8 的视角规范化、保存重开、undo/redo、滚轮/捏合、边界取消，以及运行语义锁、教学暂停。实测曾发现拖回组件架时最终 XYFlow 位置仍写入，现以真实 pointerup 边界取消同一笔移动；旧重叠草稿继续提示，整理后一个节点到另一节点的垂直空隙不会误报端口冲突。
- 普通玩家只使用 Manager 导出的 8/7、11/24 几何投影，SHA-256 `0ff3d903b423c066e79006d120e2dc74be6358b8af73736ccb5d9b27e8d651ba`。把原 ID、边、入口和 editorState 放入隔离工作副本；配置取已签名测试库同类组件。测量摘要里的 referenceMethod 是原玩家图的来源标识。历史恢复另从 layout 的只读来源测试库副本出发，通过实际 UI 分别恢复 L1/L2/L3/L4 的 4、7、9、12 节点旧通过版本，重开逐项比对 positions、edgeCurves；L3/L4 操作前后服务端 completion 全对象相等，整理一步撤销也精确回原位置。
- L5 用真实 UI 导入上述已签名 L4 测试版本，比较整个保留图和编译后 flow.edges。1008 窗口的独立 Session 内核仍可按原方式滚动；第一轮继承端口只读，第二轮用键盘新接 `call.toolRequests → session-save-tool.response`。关卡保持自己的任务卡、内核和滚动模型。Session 运行锁另经 editor/session 的 adapter 单元测试。此节点没有重新执行第五关整轮会话；集成后的课程和原生检查由 gate 完成。

## 复现

Node 24.19.0、pnpm 11.19.0。先把仓库钉住工具链的 bin 放在 PATH 前。独立工作树已执行 `pnpm.cmd install --offline --frozen-lockfile`。证据目录为 `D:/CodexTaskData/canvas-space-and-task-view/canvas`，外部模型/网页/DNS 计数为零。仅监听 loopback，不连接个人浏览器或桌面。

```powershell
pnpm.cmd lint
pnpm.cmd typecheck
pnpm.cmd exec vitest run apps/web/src/editor/sharedcanvas apps/web/src/editor/session
pnpm.cmd exec vite build
# 服务 shell，CANVAS_UI_PORT=5391，CANVAS_UI_DATA=<证据根>/history
# history/test.sqlite 是 layout/history/canvas-store/test.sqlite 的隔离副本
pnpm.cmd exec tsx tests/integration/canvas-workbench/server.ts
# 客户端，CANVAS_UI_ORIGIN=http://127.0.0.1:5391
# CANVAS_PLAYER_GEOMETRY=<本任务>/baseline/player-geometry.json，CANVAS_SPACE_EVIDENCE=<证据根>/evidence
pnpm.cmd exec tsx apps/web/src/editor/sharedcanvas/harness/space-check.mjs
pnpm.cmd exec tsx apps/web/src/editor/sharedcanvas/harness/space-session.mjs
# 第二个服务 shell，单独用 Vite 提供编辑器夹具
pnpm.cmd exec vite --host 127.0.0.1 --port 5395 --strictPort
# CANVAS_HARNESS_ORIGIN=http://127.0.0.1:5395，两命令分别给 N02_OUTPUT 设置 editor-actions / editor-views
node apps/web/src/editor/sharedcanvas/harness/editability-check.mjs
node apps/web/src/editor/sharedcanvas/harness/editability-views.mjs
```

lint、类型检查、9 文件 56 单元测试、Vite build 和上述隔离浏览器脚本通过。原始截图、整条路线采样、DOM rect、pointer 轨迹在 evidence/space-geometry.json、dense-actions.json、continuous-zoom.json、restored.json、session.json、counts.json 及同目录 PNG；专门夹具记录在 editor-actions/ 和 editor-views/。早期失败截图单独放在 previous-attempts/，包括读旧 transform 时误判裁切的测量；修订的脚本等待实际异步绘制完成，不增加第二次定位。源码提交不包含外部服务或个人存档。正式 Windows 三档窗口、打包 ZIP 与原生短片仍归 gate。
