# n01 handoff — 暖色工坊视觉基础

状态：节点已完成，可供 Manager 核验及 n02/n03 从同一集成基线继续。

- 计划：canvas-visual-interaction-overhaul v1.0.0，n01；Owner 按指定 gpt-6-astra / xhigh 执行，无进一步委派。
- 基线：`54d8bc81a98ff0a7c99ac374e0227676264a9350`。
- 实现及自验脚本提交：`0a7d80a32b0e31db30f0714f165490ad4df6a670`。
- 本 handoff 与 work-products 为其后的证据提交；生产源码和自验脚本未再变更。两个提交均在 `codex/canvas-visual-n01`，未合 master / push / 发布。
- 唯一施工树：`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/canvas-visual-n01`。

## 已交付

真实 React / XYFlow 画布采用冻结暖色：纸面、画布、四种功能色和深绿主操作。11 类组件使用本地 SVG 图标及消息气泡、记忆容器、组装块、芯片、工具箱、判断菱形、输出屏幕形态，随机 ID 默认隐藏。选中、入口、正在执行、已执行和诊断错误均有文字/形状标记；减少动态效果保留静态提示。数据端口圆形，控制端口方形；边加入方向箭头，原控制虚线保留。

工作台及组件箱外壳、公共按钮/焦点/对话框 tokens 已暖色化，原课程控制与原始配置能力保留。组件单击只选择，双击、节点省略号、顶部「配置详情」和节点 Enter/Space 发出详情请求。未提供新详情回调时，原编辑与 I/O 查看器作为覆盖式 fallback 使用，不再挤占第三列。已有系统提示、显示名、控制入口、复制等读写能力仍可用。

没有新增依赖、没有更换图引擎、没有修改 lockfile、CanvasDocument schema、正式 store、运行协议或评分逻辑。测试假数据只在专用 harness / tests 下，生产入口不会加载这些 fixture 页面。

## 固定接口

公共导出入口：`apps/web/src/editor/sharedcanvas/index.ts`。

1. `TeachingCanvasProps.onInspectNode?(nodeId: string, initialTab?: ComponentDetailsTab): void`。
   `ComponentDetailsTab = 'configuration' | 'latest'`，定义在 `visual-model.ts`。现有所有入口默认请求 `configuration`。这是只读打开请求，不提交配置、不运行、不写 store；传入后完全不显示旧 fallback。n03 用该枚举实现独立详情，n04 负责工作台接线。
2. `NodeVisualModel`（`visual-model.ts`）仅包含 kind/title/ports/errors/entry/compact/state，state 为 `idle | running | completed | failed`。组件种类与端口列表继续来自 `TeachingComponent`，没有第二套语义类型。当前显示状态仅由匹配 Run 的证据（已产出输出或运行中的部分 activation）和诊断投影；完整失败/停止/缺证据语义由 n03/n04 接入。
3. `nodeGeometry(ports: readonly CanvasPort[]): NodeGeometry`（`geometry.ts`）返回 `{width,height,bodyHeight,ports}`；每个 PortAnchor 为 `{name,direction,type,x,y}`，坐标相对节点左上角，单位是**画布 CSS 坐标**。宽固定 196；左右分别输入/输出；纵向最小间距 36；bodyHeight 至少 112，随同侧端口数增长；height 包含 52 的标题/辅助说明区域。**必须传入该组件完整端口列表**，不要按当前图层/控制可见性过滤后重算。
4. `nodePortAnchor(position: CanvasPoint, geometry: NodeGeometry, name: string, direction: CanvasPort['direction']): CanvasPoint | undefined`：将上述相对锚点换算为全局画布锚点。不存在端口返回 undefined，不猜测。
5. `portTargetSize(zoom: number): number`、`MIN_EDIT_ZOOM = 0.8`、`PORT_TARGET_PX = 24`。返回用于 DOM Handle 的画布尺寸，按 1/64 CSS 像素向上取整，确保编辑区不少于 24 屏幕像素。这不是线路几何，不可拿命中矩形扩大后的边缘作为锚点。

标题为 16 CSS px，辅助说明为 12 CSS px。80% 编辑下限标题实际 12.8 屏幕 px。低于 0.8 明示「全图概览」，端口不可接线，提供「返回编辑视图」（zoom=1）。「适配画布」不低于 0.8；「全图概览」允许降到 0.2。现有保存视口不被重置，也不改变方法。

控制可见性与紧凑端口只隐藏/展示辅助标签或端口外观，完整锚点不移动。端口名以 `data-port="nodeId:direction:name"`、原 aria-label 保留；标签 hover/focus 可发现，键盘仍可选择输出再选择输入。

`nodeTypes`/`edgeTypes` 保持模块级常量；`ReactFlowProvider` 仅以原 `documentKey` 区分工作区。原 measured 缓存保留并回送 controlled nodes。zoom 改变命中尺寸后调用 `updateNodeInternals`，不会以 remount 修复测量。后续避免把轮询/保存版本放进 documentKey。

暖色 tokens：`apps/web/src/workshop-tokens.css`，`--workshop-paper/board/node/ink/muted/line/primary/data/tool/control/result/error/focus/shadow`。功能色 class 为 `tone-data/tool/control/result`，只设置 `--component-accent`。公共旧 UI 的 `--page/--surface/--blue` 等兼容 token 在 `style.css` 映射为相同暖色，不改变第五关逻辑。

## 自验与证据

详见 `docs/work-products/canvas-visual-interaction-overhaul/n01/report.md` 和 `verification-results.json`。所有检查实际退出码 0：冻结 offline install、typecheck、受影响 ESLint、check-boundaries、sharedcanvas Vitest（3 文件 / 10 测试）、Vite 生产构建、真实 React 视觉脚本、真实工作台 L4 视觉脚本。没有声称执行完整 pnpm check 或原生 WebView2 门禁。

- `components-1440x900.png` / `components-1366x768.png`：全部 11 类真实组件及选中/入口/运行/成功/错误标记。
- `visual-verification.json`：50 个端口，80% 时 24×24 屏幕像素命中、同节点无重叠、90%→80%归一化锚点一致、14 次刷新附近 DOM/焦点保持、可见性正常、最低编辑标题12.8屏幕px；L1实际键盘接线→fixture运行→输出与fallback显示名保存。
- `workbench-empty-1440x900.png` / `workbench-empty-1366x768.png`，`workbench-l1-output.png`，`workbench-l1-1366x768.png`，`workbench-fallback-details.png`。
- `workbench-l4-overview-1440x900.png` / `workbench-l4-overview-1366x768.png`，`workbench-l4-edit-1366x768.png` / `workbench-l4-fallback-details.png`。

所有截图均为本任务 headless Chromium 的真实 React 页面；两尺寸是 1440×900 / 1366×768 CSS viewport，DPR=1。背景隔离浏览器未向用户桌面发键鼠，无焦点抢占。**不代表 Windows 100%/125%/150% 原生 DPI 通过**；g01 继续正式 WebView2 验收。

L4 用的是仓库 `fixtureCanvas('build-loop')` 实际 **11 节点 / 24 边 = 13 数据 + 11 控制**。前置资格经 `teachFixtureCanvas` 调用真实服务 compile/start/runtime/evaluate 获得，未直接写 passed；浏览器仅放入独立作者测试方法与布局，测试来源明确。该图不是计划的11/20参考路由门禁，也不是30/60扩展图验收；n02仍须另行完成这两项。

真实模型请求=0，真实网页请求=0。L4 seed 替身计数17模型/6工具；视觉读取阶段替身计数保持0/0。L1最终脚本前后只增加1次替身模型、0次工具；详情读取与保存不增加调用。没有读取个人凭据、api_key_fortest、旧profile或旧证据。

## 复现入口

每条命令在本工作树执行，并把 Manager 提供的 `docs/execution/canvas-visual-interaction-overhaul/toolchain/bin` 放 PATH 最前，使用 Node 24.19.0 / pnpm 11.19.0。

1. `pnpm install --offline --frozen-lockfile`；`pnpm exec vite build`。
2. 终端A：`pnpm exec vite --host 127.0.0.1 --port 5173`（组件harness）。
3. 终端B：先把 `CANVAS_UI_DATA` 设为本任务新建独立目录，再 `node node_modules/tsx/dist/cli.mjs tests/integration/canvas-workbench/server.ts`（3196，真实生产build + 测试网关）。
4. `node apps/web/src/editor/sharedcanvas/harness/visual-check.mjs`。
5. 终端C：`node node_modules/tsx/dist/cli.mjs tests/integration/canvas-visual/server.ts`（3197，自动新建 `canvas-visual-n01-*` 临时profile并通过服务播种测试进度）；`node tests/integration/canvas-visual/visual-workbench.mjs`。

不要原样启动旧 native-driver；它仍有旧任务路径。新视觉脚本只把证据写到本任务n01目录。正式打包只走生产 `apps/web/src/main.tsx`；新 visual.html 不是正式renderer。

## 后续节点注意事项

- n02：以完整 geometry 为锚点/避障边界，继续实现近端口吸附、层切换淡化、重接原子清理、回收/撤销和路线。现有曲线仍是基线 Bézier，仅补了箭头与暖色；复杂图交叉不属于n01已通过项。原固定添加落点也留给n02。概览中端口禁用的可发现返回入口应保留。
- n03：实现自己的焦点约束、关闭回到组件、配置/本轮详情与不可变证据阅读；不要把旧 fallback 当新详情完成。本节点回调与类型已可直接导入。
- n04：接入 onInspectNode、完整状态和详情配置提交；课程控制仍完整挂在外壳，最终上方信息减负/通过反馈由n04处理。旧提示中「点击节点查看」与旧 journey 的 header.click 应随接入改为双击/配置按钮；现有原生/课程脚本应使用明确概览/编辑视图和端口键盘或hover入口，不能指望透明隐藏标签直接鼠标click。
- g01：唯一完整检查、原生指针/DPI/持久化及ZIP门禁。未生成重复ZIP或复制Fixed Runtime。
