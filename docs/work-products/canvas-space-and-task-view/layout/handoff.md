# layout 交接

分支 `codex/canvas-space-layout`，起点 `9796724f5dcc17869d9d44b9fb8c47de85f9f621`。施工与自验证均在 `D:/CodexWorktrees/canvas-space-and-task-view/layout`。执行结果为隔离的开发 Chromium 与本地 fixture；正式窗口、便携包、完整 check 归 gate。

## 交付接口

- `.canvas-workbench[data-task-key]` 公开当前 `scopeKey(p.scope)`，包含 workspace、origin、level、公开题组版本/题 ID 或教学轮。一题内输入/方法可编辑；反馈仍须另外核对方法、输入、Run 身份和评测请求新鲜度。
- `[data-action=read-task]` 打开当前主窗内 `dialog.task-reader`。返回画布或 Esc 后焦点回同一按钮。任务和设置页通过 `[data-reader-action=input|tools|tutorial]` 交接，输入/工具设置返回阅读，定向教学关闭回阅读。设置打开时实际 draft 继续由 Workbench/TeachingCanvas 原事务处理。第四关第二轮按来源 Run 向本地证据端点读已保存的四条消息，并核对 workspace/关卡/轮/通过/Run 身份，失败可重读。
- `[data-action=toggle-results]` 的 `aria-expanded` 和对应 `#workbench-results` 是独立的右栏动作与内容；每次进入 Workbench 默认收起，关联输出及原配置由已有 reader 提供。当前/历史用同一 scope 检查，输入不再对应时只从历史入口读原输出。清空/恢复先在栏内确认，沿用原更新、持久化、撤销和锁。
- `.canvas-workbench`、`[data-editable-surface]`、`.react-flow__controls` 分别是整台、有效表面、表面内覆盖控件。任意日常回执为屏幕阅读器 live status；选线错误在组件架上沿展示。选边工具仍在表面之外。
- 反馈节点可接管 `WorkbenchView` 最后的 `[data-feedback-dialog]` 和 `CanvasWorkbench.evaluate`。历史评测单独调用 `evaluateHistory`，不写本题进度。画布节点可接管 sharedcanvas 几何与 CSS；请保留读题 Esc 不取消已有待接端口，以及可编辑表面标识。
- 共享 journey 的新入口在 `tests/integration/canvas-workbench/workbench-pages.mjs`。两份 journey 已跟随读题、结果栏、确认路径；单题弹窗/确认推进的断言与新逻辑一并由 feedback 接手。

## 自验

|内窗|默认净表面|选边净表面|选边时右栏展开宽 / 剩余表面宽|
|---|---:|---:|---:|
|1440×900|1149×711.61|1149×667.22|388.80 / 843.20|
|1366×768|1075×599.03|1075×558.64|368.81 / 789.19|
|1008×661|749×492.03|749×451.64|272.16 / 559.84|

净表面按可操作表面取整高矩形，扣除左侧浮动缩放控件所在的整个 47 px 竖条，已排除组件架、全部顶栏、选线工具、右栏。默认右栏入口宽 36 px。首次测得 1366×768 选边高度 67.61%，调整前四关页头和低窗工具 padding 后重新跑全部状态。尺寸、Run 计数及身份见 [layout-geometry.json](layout-geometry.json)，三档默认/选边/展开/长题/运行的 15 张截图及 3 张来源图见 [screenshots.json](screenshots.json)。

- 全新 Chromium context 完成入场教学；提前退出回到目录时工作台 inert，继续入场后可打开任务。长 URL、JSON 正文滚动无横溢，页头返回与底部主要动作保留。键盘 Tab/Shift+Tab 循环、Esc、焦点恢复均断言。定向教学与输入/工具设置测试均确认返回动作。待接线、选边、viewport 在读题后保留；错误端口反馈可见，取消无底条。
- 保持一个受控运行，三档读题/返回后停止仍一键可用；停止与失败/观察恢复/读旧记录/完整 I/O/拒绝错误身份另经 minimum、feedback 覆盖。历史评测之前/之后模型、工具与取消计数逐项相等；外部模型、网页、DNS 都是 0。撤销清空恢复三个节点；重新进关右栏恢复折叠。
- 已签名旧 fixture 仅复制到任务专属 `history/canvas-store/test.sqlite` 后启动另一受控服务。L3 恢复保留的 9 节点历史版；这份旧单例兼容图与普通学员 8 节点图分别使用。L3、L4 公开题输入、要求及 JSON 预期值逐一与本地任务目录对照。L4 第二轮通过隔离浏览器 IndexedDB 布置“已保留第一轮来源”的恢复状态后，从 UI 阅读 `run-ade69a5e-80d1-4669-91f0-e4ec03827532` 的实际四条源消息，逐项比对。见 [retained-results.json](retained-results.json)，此测试模型/工具/外部计数均从零到零。

## 复现

Node 24.19.0、pnpm 11.19.0；使用仓库钉住工具链，`TEMP` 和 `TMP` 指向 `D:/CodexTaskData/canvas-space-and-task-view/layout/scratch`；每次 Playwright 启动自己的 headless context，未挂接用户浏览器或桌面。工作树独立安装：`pnpm.cmd install --offline --frozen-lockfile`。验证命令：

```powershell
pnpm.cmd lint
pnpm.cmd typecheck
pnpm.cmd exec vitest run apps/web/src/workspace/attempt-state.test.ts apps/web/src/workspace/canvas-output-limits.test.tsx apps/web/src/editor/sharedcanvas/TeachingCanvas.test.tsx apps/web/src/tutorials
pnpm.cmd exec vite build
# 在独立 shell 中选 5379、对应原点及任务自有 CANVAS_UI_DATA/fixture。
pnpm.cmd exec tsx tests/integration/canvas-workbench/server.ts
# 客户端 CANVAS_UI_ORIGIN=http://127.0.0.1:5379；N04_EVIDENCE=<任务数据>/evidence
pnpm.cmd exec playwright test -c tests/integration/workshop-guidance/playwright.config.ts -g 'reader, right results|1008 customer area|full Workbench follows'
# 另开 fixture，CANVAS_UI_PORT=5380，CANVAS_UI_DATA=<任务数据>/history/canvas-store。
# 客户端用该原点、N04_EVIDENCE=<任务数据>/retained-evidence、WORKBENCH_SOURCE_RUN=上述来源 Run。
pnpm.cmd exec playwright test -c tests/integration/workshop-guidance/playwright.config.ts retained-source.spec.ts
```

lint、类型检查、5 文件 52 单元测试、Vite 构建、3 个交互测试及 1 个保留记录测试通过。原始副本来自 `D:/CodexTaskData/canvas-editability-budget-singletons/n03/baseline-v3/canvas-store/test.sqlite`，Python sqlite backup 从只读连接生成新库。

## 交给下游的核验

尚未在此节点打包、跑完整九题 journey 或测第五关交互；新节点需在集成后的真实 8/11 节点学员图和正式窗口复验。旧的媒体录制器与旧 gate 专用脚本含常驻题卡、底栏和教学按钮选择器；重录时使用上述新入口。完整课程脚本对最后通过版要求的节点数与早于单例限制的旧演练步骤也应按实际图核对，本节点未改课程、判定、预算、签名或宿主协议。
