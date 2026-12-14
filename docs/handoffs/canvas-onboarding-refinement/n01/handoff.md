# n01 handoff — 端口与拖动体验

- 状态：节点施工与受影响自验完成，可集成并解锁 n03；正式 WebView2/ZIP 门禁仍由 g01 完成。
- 实现提交：`10c6c7fd63e3ef4f6e621336c0b2164b1284019d`（`fix(canvas): integrate sockets and bound pointer gestures`）。本 handoff 与证据随后单独提交，交付分支 tip 一并包含两者。
- 分支：`codex/canvas-onboarding-n01`；基线 `088f1492fe7c48916ee7edbbabf7c1ccd94d813b`。工作树：`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/canvas-onboarding-n01`。
- 获批包版本 `1.0.0`，摘要 `459011f41a2778abe48ddfb88292999499e0a7ff395784727b18e9445429109b`。未改计划、历史证据、Manager state/events、教程、工作台入口或服务语义。

## 实现与共享接口

`nodeGeometry(ports)` 继续返回原有 `width=196`、原有 bodyHeight/height、输入 x=0/输出 x=196、36 单位垂直间距；新增 `body: { x:20, y:16, width:156, height:bodyHeight-32 }`。`PortAnchor` 同时携带 `required`。所有既有节点位置、逻辑端口中心和手动控制点保持原值，不进行隐式整理。

`ComponentGraphic({ kind, geometry? })` 在给定 geometry 时绘制与主体相接的实体插槽和扩展轮廓；正常节点及拖出预览共用这一实现。圆/方 socket、各类型颜色、错误/运行态继续保留。24 屏幕 px 命中区仍由 `portTargetSize(zoom)` 计算，0.8/1/1.5/2 下不重叠。端口标签移到内侧，当前 11 类全量标签不与中心图标或任何 socket 命中区重叠；hover/focus/native title 保留方向、类型与必需信息。

`routeCanvas` 的 `points/path` 仍代表以 socket 中心为端点的逻辑路线。新增 `visibleRoute(points, zoom, startSocket=true, endSocket=true, strokeWidth=3)` 只推导渲染路径，不写回 graph/editorState：每侧缩短 `13 + strokeWidth/2 + 2/zoom` 画布单位，其中 13 覆盖最大吸附光圈。箭头采用每个边实例唯一 ID、`markerUnits=userSpaceOnUse`、无描边的三角形；逻辑 reconnect grips 留在 socket 中心。边层级固定 0 并关闭选中升层，没有靠盖住节点来显示箭头。短/退化路径也有有界裁剪；原避障、回边、分道、8 点约束和路由计算预算保留。

组件箱现在使用 pointer 阈值 5px、首帧 `flushSync` 的应用预览层。预览 portal 到 document.body，完整复用主体/端口视觉，所有后代 `pointer-events:none`，按当前 zoom 绘制；用当前 flow 坐标转换在有效释放时创建恰好一个实例/一个撤销事务。点击/Enter 添加保留。跨箱、画布前、画布内连续跟随；未释放不写图/保存/历史。Esc、pointercancel、失焦、锁到达、离开应用和外部释放清理。AbortController 终止监听；不提前 releasePointerCapture，避免 cancel 后物理 mouseup 误落到 pane 清掉选择，capture 由浏览器正常 pointer 生命周期释放。

删除只经既有明确入口。insideShelf 删除分支、recycling 状态/CSS/现用提示全部移除。节点外部释放恢复移动前 snapshot，节点及关联边保留。XYFlow 默认节点/连线 autoPan 关闭；`insideSurface`/`surfacePanVelocity` 只在真实 surface 内产生速度，退出立即取消 RAF，重入才恢复，结束/取消/失焦/暂停终止。历史只记录有效完成的一次移动。

## 给 n04 的暂停合同

新增公开 prop：`TeachingCanvasProps.interactionSuspended?: boolean`，已通过现有 index 的类型导出暴露。

- 为 true 时 root inert，拦截 pointer/click/键盘入口，关闭 ReactFlow 拖动、选择、缩放和平移；取消正在进行的组件拖出、接线、重接、控制点与节点移动，停止 autoPan。
- `emit` 拦截全部后续编辑/布局，`CanvasTransactionHandle.commit` 在暂停时抛出“教学打开时画布只读。”，包括非语义外部事务。工具栏、详情请求与曲线入口也有守卫。
- 保留 provider/节点 DOM、测量、选择、history 和 Run observation，恢复 false 后继续原文档。**不要为开关教学改变 documentKey 或卸载 TeachingCanvas。**
- 暂停到达的取消回滚可能同步发出一次 `onChange`，reason 为 `move-cancel` 或 `curve-cancel`、semantic=false。**上层必须接受该取消回滚；不要仅因 interactionSuspended=true 就丢弃 TeachingCanvas 的所有 onChange。** Canvas 自己已经阻断其他入口。
- `semanticLocked` 仍是原运行锁：语义只读，允许后续布局；其从 false 到 true 会先取消当时在途动作。教学暂停是更强的全编辑锁。两个状态都不控制业务 Run 的暂停/停止/恢复。
- Modal/focus trap/触发焦点恢复/外部运行按钮守卫由 n04 按批准计划负责。

## 验证与证据

证据目录使用局部 `.gitattributes` 禁止换行转换，SHA256 对应生成时的准确字节；不影响源码或获批包。`regression/pointer-failure.png` 是同一已修复 capture 问题留下的历史截图副本，保留以免改写旧资料；最终结果以 pointer-result.json / pointer-trajectory.json 的 pass 为准。

唯一机器索引：`docs/work-products/canvas-onboarding-refinement/n01/verification.json`；文件 SHA256 清单见同目录 `evidence-manifest.json`。

| 检查 | 实际结果 |
| --- | --- |
| 固定 pnpm install --frozen-lockfile | 退出 0；Node 24.19.0 / pnpm 11.19.0；本树独立 node_modules |
| affected ESLint | 退出 0，`affected-eslint.log` |
| 全仓 tsc --noEmit | 退出 0，`typecheck.log` |
| sharedcanvas + canvas-visual-n02/persistence Vitest | 6 文件 / 26 测试，退出 0，`affected-vitest.log` |
| onboarding-journey | 30 组，退出 0，`onboarding-pointer.log`、`pointer/results.json` |
| onboarding-geometry | 11 类、84 实际 SVG 测量、28 近景、两张全类联系表，退出 0 |
| 原 interaction-journey 更新回收预期 | 修复后 21 组退出 0，`interaction-regression.log`、`regression/pointer-result.json` |
| git diff --check（节点源码范围） | 退出 0 |

V01：四 zoom × 正常/选中数据/选中控制/error/compatible/hover/非紧凑。实际 path tip 与 socket 最大光圈+选中线宽后的最小间隔为 1.999969482421875 CSS px，SVG 浮点断言容差 0.01px，设计值至少 2px；重接中心误差 <0.1px。`geometry/arrow-measurements.json`、`geometry/label-clearance.json`、`pointer/port-targets.json` 保存逐项原值。

V02：LLM/历史/工具三形状 × 四 zoom 的第一可绘制帧都存在完整预览，随后记录组件箱外/画布前/画布内/落点，drop 前图及 add 事务数不变，drop 后单实例、单 add/undo；点击/键盘、所有取消、运行锁、暂停、128/512 上限检查通过。`pointer/*-first-frame.png`、`*-outside-shelf-before-canvas.png`、`*-inside-before-drop.png`、`pointer/results.json` 含前后文档、预览与落点 bounds、首帧 graph。

V03：画布内边缘持续 pan，越出后 44 帧 / 714.1ms 的文档 viewport 与实际 `.react-flow__viewport` transform 完全不变，重入后再动，外部释放恢复起点。`pointer/outside-frame-trajectory.json`、`outside-stopped-viewport.png`。原旅程覆盖显式删除/undo/redo、输入替换及两端重接、Esc/blank/pointercancel、8 点手动路线/第 9 点拒绝、持久化重开、11/20、30/60 和连续指针稳定性；纯路线测试另覆盖 128/512 和 32000 expansion 上限。持久化 fixture 对移动/手动路线前后真实编译 methodHash 相等有断言，全部外部模型/网页请求为 0。

代表图：

- `geometry/eleven-component-contact-1440x900.png`
- `geometry/eleven-component-expanded-1440x900.png`
- `geometry/arrows-1-selected-data.png`
- `geometry/arrows-2-selected-control.png`
- `geometry/arrows-1-expanded-labels.png`
- `pointer/llm.call-first-frame.png`
- `pointer/input.history-first-frame.png`
- `pointer/tools.execute-first-frame.png`

所有 UI 验证为新隔离 Chromium context/fixture，DPR1；原旅程有 1440×900 和 1366×768。未启动默认桌面的可见窗口/系统键鼠；未读个人 profile/key。这里不声称完成原生 WebView2、实际系统 DPI、全量 check 或 ZIP 验收。

## 已修复的失败记录

1. 初期类型检查发现 PortAnchor 缺 required 和 testing-library 不支持 ByRole exact；已修正，类型检查最终退出 0。
2. 两次 Vitest DOM worker 启动超时（纯测试通过不算整组通过）。同机 standalone 动态 import jsdom 用时约 51s；直接 require 约 6s。仅在本命令设置 `NODE_OPTIONS=--require=jsdom` 后动态 import 约 2ms，受影响 26 测试全部通过。未改全局 Node/pnpm、仓库 Vitest 配置或依赖。
3. 首次实际 SVG 检查发现 1.5 倍选中粗线间隔约 1.25px；修正 strokeWidth 的画布单位计算后全 84 项通过。
4. 主动提前释放 pointer capture 导致 curve cancel 后选择丢失。最小证据与失败退出 1 保存在 `capture-release-failure/`，含日志、轨迹与截图；撤回该多余释放后完整 21 组退出 0。失败目录中的 reset-route timeout 是历史修复证据，不是未解决缺陷。
5. 新 harness 一处未用 global/多余转义触发 ESLint，修正后退出 0。

## 复现入口与给 n03/g01 的注意点

进程 PATH 最前必须是 `C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/docs/execution/canvas-onboarding-refinement/toolchain/bin`；所有命令显式在 n01 工作树执行。浏览器 TEMP/TMP 使用 `D:/CodexTaskData/canvas-onboarding-refinement/n01/tmp`。本节点使用独占 5181 / 3191；交付后会停止本节点测试服务释放端口。

```powershell
pnpm exec vite --host 127.0.0.1 --port 5181
# 另一个同树进程，旧交互旅程的本地真实服务 fixture：
$env:CANVAS_HARNESS_ORIGIN='http://127.0.0.1:5181'
$env:CANVAS_FIXTURE_PORT='3191'
$env:CANVAS_EVIDENCE_RUNTIME='D:/CodexTaskData/canvas-onboarding-refinement/n01/service'
pnpm exec tsx apps/web/src/editor/sharedcanvas/harness/interaction-server.ts
# 每个脚本自己创建新 context/profile namespace：
node apps/web/src/editor/sharedcanvas/harness/onboarding-journey.mjs
node apps/web/src/editor/sharedcanvas/harness/onboarding-geometry.mjs
node apps/web/src/editor/sharedcanvas/harness/interaction-journey.mjs
```

新 UI 已可用于 n03 制作。录制需用集成后的真实工作台 fixture，**不要把测试工具条、profile 参数、服务按钮或这些 harness 页面录进成品教学**。harness 原顶部“n02 指针与持久化 fixture”来自旧测试复用，现已改成“画布交互 · 隔离 fixture”；保留的 `/n02/run` 路由与旧命名是 test-only 兼容接口，不是当前 n02 教程产物。

可录动作：在组件箱按下后移动至少 5px，即看到完整真实组件拖影；经过箱外仍连续可见；放到 surface 内只添加一次。删除演示使用显式 ×/Delete/“删除所选”，不再出现拖回回收。接线箭头在 socket 外结束，重接仍抓 socket 中心；内侧标签不会遮挡线头。记录前使用 `.8/1/1.5/2` 编辑缩放，不把概览状态当可接线状态。新课稿不能沿用旧回收操作。

g01 已有 native harness 的旧回收断言更新为外部取消/节点保留，但本节点未运行该正式宿主入口。g01 请按计划复核真实宿主首帧、完整拖动轨迹、>=500ms 越界 viewport、缩放箭头与暂停；无需信任截图代替 native 时序。

## 风险与范围

没有未解决的节点实现阻塞。正式宿主/DPI 与 n04 modal/全局动作整合仍是后继门禁范围。组件图形占用原来的既定 node bounds，不移动已有图；旧手动路线约束保持。没有引入图引擎、运行协议、评分、解锁或教学语义变化。未 merge master、push、发布或打包。

Manager 为保持获批摘要已原样恢复计划 LF 字节，因此 `git status` 仍可能显示 15 个计划文件 M；这些文件不在节点提交中，不为清状态重写或 stage。
