# n02 handoff — 组件生命周期、真实接线与避障路线

状态：Owner 自验通过，交 Manager 集成审查；不代替 g01 原生终门禁。

- 分支：`codex/canvas-visual-n02`
- base：`6cf0c0c5a4ccc697b028e705e423342663d22cf9`
- 实现、harness、测试提交：`2e6a0d154f1bfaa3f47a982991c70474c0c3df2e`
- 本 handoff 与 `docs/work-products/canvas-visual-interaction-overhaul/n02/` 随其后的证据提交交付。截图/轨迹对应上述实现，无后续产品源码修改。
- Owner 保持获批的 gpt-6-astra / xhigh，无进一步委派。真实模型请求 0，真实网页读取 0。

## 已实现

重复点击/拖出均产生独立 ID；点击避开完整实体边界；拖出按当前平移、缩放把组件图形中心放在指针处。保留 128/512 上限与课程可用类型。直接删除、Delete、拖回组件箱均清理实例、关联边、entry、位置、名称、曲线和 selection；不删除下游。拖回有明确落区反馈，取消回滚，一步 undo/redo 恢复完整实例。

接线使用屏幕像素容差：最近兼容候选 28px、已选候选保留至 33px、切换需改善至少 5px；直指不兼容端口优先拒绝，不改接邻居。源端/目标端重接成功前保留旧边，Esc、空白释放、pointercancel 均保留。占用输入和控制出口沿用 capabilities 规则，图与元数据在一个 `connectDocument` 中原子更新。

真实边使用圆角正交避障线、箭头和 24 世界单位的线命中带；端口仍是至少 24 屏幕 px。独立的输入/输出通道及候选重合成本避免长段共线。回边走外围，交叉用暖底 halo 分开；每条实际边保留 SVG 可选对象。数据/执行层只淡化，选中节点突出相关线。

双击线路增加控制点，拖拽/键盘移动，Delete 删除，最多 8 点；布局进入原有 `edgeCurves`。显式“整理布局”才移动其他节点，可撤销。任意重绘不自动重排。自动路线始终跟随节点位置。重叠/约束冲突/算法预算耗尽时保留边并显示可调整提示。

## 固定接口与集成检查点

- `TeachingCanvasProps` 保留 `{graph, editorState}`、`onChange(next, {reason: string, semantic: boolean})`、`documentKey` 与 `onInspectNode(nodeId, initialTab?: 'configuration' | 'latest')`。未改 CanvasWorkbench、canvas-store、canvas-api、component-details 或服务生产文件。
- n01 几何不变：`nodeGeometry(fullPorts)`；宽 196，`bodyHeight=max(112,(max(inputs,outputs)-1)*36+56)`，总高 `bodyHeight+52`；端口左 x=0/右 x=196，同侧间距 36。连线和重接手柄统一使用完整几何算出的端口**中心**。不能重新使用 XYFlow 给出的 handle 左右边界作锚点。
- 编辑阈值 `MIN_EDIT_ZOOM=0.8`，标题 16px → 最小编辑屏幕字号 12.8px。全图概览明确禁用端口接线；适配编辑通过 `getViewportForBounds(..., minZoom=0.8)` + `setViewport`。全图概览把外围线路纳入范围。XYFlow 本版本 `fitBounds` 不接受单次 minZoom，勿回改。
- 模块级 nodeTypes/edgeTypes、React 身份和 measured 缓存保留。连续拖动/接线中未观察到卸载、隐藏或焦点丢失。
- 新纯模块：`routing.ts` (`routeCanvas`, `canvasBounds`, `routeOverlapLength`)、`gestures.ts` (`closestCompatiblePort`, `draftEdge`)、`layout.ts` (`availablePosition`, `arrangeCanvas`)；`state.ts` 增加 `connectDocument` 和 `CanvasHistory.cancel`。
- 文档仍是版本 `2.0.0`，无 schema/lockfile/依赖变化。`edgeCurves[edgeId]` 仍为 0–8 个 `{x,y}` 世界坐标点，旧 1 点文档可读；现在被解释为顺序路线约束。新重接会重置该边旧约束，删除其他被占用边的曲线与选择。
- `move/curve/curve-reset/arrange/viewport/selection` 不改方法；undo/redo 根据实际 graph 差异发 semantic 标记。运行锁阻止语义增删连线，位置和线路布局仍可改。图层是视图状态，不新增 editor schema 字段。
- n04 正式 store 必须整体保存每次 `{graph,editorState}`，不能把旧 selection/edgeCurves 合并回来；flush 之后再 compile/start。替换后的 orphan key 清理是保存前边界。布局保存不得清成绩/触发模型。`documentKey` 仅随 workspace/draft 切换改变。
- g01 原生脚本改用 `[data-reconnect="edgeId:output|input"]`，不要再查询旧 `.react-flow__edgeupdater-*`；紧凑/展开尺寸恒定，端点取 socket 中心。手动点为 `[data-curve="edgeId"][data-point-index="0..7"]`；无点的默认手柄 index=-1。

## 自验结果与证据

证据根目录：`docs/work-products/canvas-visual-interaction-overhaul/n02/`。Node `24.19.0`，固定 pnpm `11.19.0`，Windows x64；离线 frozen install 已完成，未改 lockfile。

| 检查 | 结果 | 相对证据 |
| --- | --- | --- |
| 受影响 sharedcanvas/contracts/canvas-execution/session-projection/实际持久化回归 | 15 文件、69 tests，exit 0 | `affected-tests.log` |
| TypeScript | exit 0 | `typecheck.log` |
| 所有受影响文件 eslint | exit 0 | `lint.log` |
| 实际浏览器指针全过程 | 21 场景、pageerror 0，exit 0 | `pointer-run.log`, `pointer-result.json`, `pointer-trajectory.json`, `pointer-trace.zip` |
| 路由/分道/最大规模 | exit 0 | `routing-run.log`, `routing-report.json` |
| 方法布局不变、旧 schema/8 点/服务重开 | 真实断言通过 | `tests/integration/canvas-visual-n02/persistence.test.ts`, `eight-points-document.json`, `manual-reopened-document.json` |

V03：真实点击、重复 HTML 拖出、平移/0.8 缩放落点、任意移动、删除、带关联边回收、undo/redo、Esc/pointercancel、运行锁均通过。轨迹每阶段记录 before/after CanvasDocument，指针起终点与步数可追溯。

V04：不同类型/错误方向拒绝、吸附预览与实际目标一致、两端重接和三种取消、占用替换均通过。`persistence.test.ts` 先复现旧实现 `connectCanvasEdge` 只更新 graph 后 `service.start` 报 `EDITOR_STATE_SCOPE`（替身模型计数仍 0）；再验证修复后的 IndexedDB flush/close/reopen → service.compile/start → completed → evaluate success → SQLite 关闭重开，布局和 8 点完整恢复。

`replacement-document.json` 和 `replacement-service-result.json` 为真实指针生成的旧边带曲线/selection → 替换 → 重载 → 服务保存/运行/评测，结果 completed/success，替身累计模型 1、工具 0。`same-type-mistake-service-result.json` 是把输入直接接输出的合法同型错误：仍真实 completed，评测 failure，编译剔除无用 LLM，替身模型累计仍 1。没有前端写入 passed。

V05：冻结参考图严格 11 节点/20 边（13 数据/7 控制），不是 n01 的 11/24 库 fixture。`data-0/1/2` 三输入通道分别 x=338/330/322，两两共线重合长度 0，完整点列在 `routing-report.json`。11/20 与 30/60 均无节点穿越、无降级；所有边存在，层切换不改图。30/60 使用真实 `history.loop` 类型及唯一目标输入。普通 128/512 和错列 128/512 均保留 512 边，算法有界；错列压力场景触及 32,000 扩展预算，181 边降级并有提示，**不宣称最大恶意布局仍全部避障**。

### 截图与性能的实际范围

- `reference-data-1440x900.png` / `reference-control-1440x900.png` / `reference-llm-edit-1440x900.png`
- `reference-data-1366x768.png` / `reference-control-1366x768.png` / `reference-llm-edit-1366x768.png`
- `extended-30-60-1366x768.png`、`extended-edit-drag-1366x768.png`
- `zoom-drop-1440x900.png`、`compatible-snap.png`、`recycle-feedback.png`

上述为实际生产 TeachingCanvas React renderer，外层是专用测试 host；不是正式工作台或 WebView2 截图。Chromium `153.0.8010.12` headless、独立新 context，实际浏览器视口 1440×900 / 1366×768、DPR=1；未向用户桌面发输入，不抢焦点。DPR=1 **不代表 Windows 100% 原生缩放验证**。系统 DPI、WebView2、正式 store/工作台与包装生命周期交 g01/n04。

最终 fresh-fixture 指针报告：小图约 10.80 秒连续移动/接线，max RAF gap 44.4ms，11 轮；30/60 约 11.18 秒，8 轮，max 123.6ms；均 hidden=0、sameNodes=true、>150ms=0，非被拖节点坐标不变。上一轮同源码 30/60 实测 max 116.1ms（约 11.92 秒），保留此历史事实。150ms 计数只是定位工具，**不独立作为原生体验合格标准**，最终体验仍交 g01。Playwright zip 仅保存操作 trace，截图与前后文档分开归档，避免重复 DOM 内的完整 fixture 输出。

## 复跑入口

所有命令 cwd 必须是本节点工作树，PATH 首位放 Manager 固定 pnpm shim：
`C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/docs/execution/canvas-visual-interaction-overhaul/toolchain/bin`。

```text
pnpm install --offline --frozen-lockfile
pnpm exec vitest run apps/web/src/editor/sharedcanvas packages/contracts packages/authoring/tests/canvas-execution.test.ts tests/integration/canvas-visual-n02/persistence.test.ts tests/integration/canvas-loop/session-projection.test.ts
pnpm typecheck
pnpm exec eslint apps/web/src/editor/sharedcanvas tests/integration/canvas-visual-n02
pnpm exec tsx apps/web/src/editor/sharedcanvas/harness/routing-evidence.ts
```

指针复跑分别在后台启动 `pnpm exec vite --host 127.0.0.1`（5173）和 `pnpm exec tsx apps/web/src/editor/sharedcanvas/harness/interaction-server.ts`（3197），再执行 `node apps/web/src/editor/sharedcanvas/harness/interaction-journey.mjs`。每次浏览器新 context/profile；每次服务启动新 `n02/runtime/service-<timestamp>`，仅公开 fixture binding + 内存 dummy credential + 合成 dispatcher。运行结束关闭本节点服务。runtime DB 不入提交，导出的结果/截图/文档入提交。

## 留给后续节点的边界

1. n04 接真正详情和正式 store；核验每次布局/替换完整往返与方法身份，不改上述几何、schema 或回调语义。
2. g01 做原生 WebView2、实际 DPI、最终全量 check/package/重启；本节点没有生成 ZIP 产品包，也没有发布。
3. 根 eslint 会扫描冻结计划附件的已知独立问题由 Manager/g01 处理；本节点只 lint 受影响文件，未改冻结计划或全局 eslint。
4. 路线预算和故意重叠的降级已明确；普通 11/20、30/60 门禁没有此缺口。
