# n03 handoff — 组件配置与本轮详情

节点状态：本节点拥有的 V06–V08 实现与自验完成，供 Manager 核验和 n04 正式工作台整合。

- 计划：canvas-visual-interaction-overhaul v1.0.0；批准 digest `ad1cfdcb907b46e7a5949b4d429bf32383ddc46faa0a2794ddde6c0111d433d8`。
- Owner：gpt-6-astra / xhigh；未进一步委派，未使用 long-task-manager。
- 施工树：`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/canvas-visual-n03`。
- 分支：`codex/canvas-visual-n03`；基线 `6cf0c0c5a4ccc697b028e705e423342663d22cf9`。
- 实现、自验及 harness 提交：`fa6ba2bc65feaaca2e70bf3cf99ea7152bf806bb`。本交接与证据在其后单独提交，未再改变源码。
- 没有修改 TeachingCanvas.tsx、sharedcanvas/state.ts/canvas.css、CanvasWorkbench.tsx、canvas-store.ts 或 Manager execution 状态；未合 master、push、发布或生成 ZIP。

## 固定前端契约

导出入口：`apps/web/src/workspace/component-details/index.ts`。

`ComponentDetails` 是独立真实 React/HTML dialog；打开时挂载，关闭时卸载。props：

| 字段 | 含义 |
| --- | --- |
| documentKey / nodeId / document | 当前范围的稳定 key、实例 ID、唯一 CanvasDocument；key 应包含 workspace/level/scope，不能包含轮询计数、方法 hash 或保存 revision |
| shared | `{limits, target, inputSourceLabel, toolDeclarationSource:'shared'|'instance'}`，只允许**当前**来源；limits 使用当前关卡及当前运行额度，不能拿旧 Run 的 limits 冒充当前 |
| locked | 运行中/所有权受限时只读；回调提交时仍须再次检查最新 lock |
| view | `RunDetailModel`；只读视图，与工作台可评测 Run 状态分开 |
| initialTab | n01 的 `'configuration' | 'latest'`；与 `onInspectNode(nodeId, initialTab?)` 直接对应 |
| onRequestCommit | 一次提交请求，返回 `{ok:true}` 或 `{ok:false,message}`，可 Promise；dialog 不直接写 store、compile、start、evaluate |
| onRequestSharedSettings | `'connection' | 'limits' | 'input' | 'tools'`；dialog 先关闭，再请求原共享设置入口 |
| onReadContent | `(runId, ContentRef) => Promise<DetailContentResponse|null>`，可绑定 reader.readContent |
| onLocateNode / onClose | 可选定位、必需关闭；关闭卸载后回到原触发组件（若仍存在） |

配置提交结构：`{documentKey,nodeId,expected:{node,displayName,entryNodeId},next:{config,displayName,entryNodeId}}`。预期值来自打开时的本地草稿基线；后台刷新不覆盖未提交文字。非法值保留在表单，取消/关闭不提交。成功时只发送一次请求。

`applyConfigurationCommit(documentKey, latestDocument, request, latestLocked)` 是纯函数：校验 scope、lock、该节点原配置、名称和控制入口，返回下一份 CanvasDocument；不持久化。n04 使用它的返回值调用**一次**正式 store/history 事务，继续通过正式 store 的隐私/验证边界。若共享状态在等待 Promise 期间改变，提交方必须按最新值检查，不以旧闭包放行。

`configurationCommitIsSemantic(request)`：只有 config 或 entryNodeId 改变才为 true。**仅 displayName 改变为 false**，保存到 editorState，不使方法或成绩失效。该 helper 和 `applyConfigurationCommit` 配合使用；不要把所有详情提交一概视为语义修改。其他位置/视口/线形仍由 n02/n04 的既有事务管理。

实例编辑支持显示名称、控制入口、system.prompt.text、LLM 单次 token 上限/既有能力声明、Tool Use 的 1–2 请求上限。其余组件可读功能、真实端口、当前连线和配置。工具声明/参数绑定通过明确的共享入口；Tool Use 没有工具名称/arguments 旁路。连接 binding、整个 Run 的额度、当前教学输入/预设任务均分别标明来源和作用范围。共享声明由 n04 接回现有工作台实现，不应把单节点编辑静默扩散到所有节点。

## 只读模型和异步读取

`DetailScope = CanvasLatestAttemptRequest & {origin:'real'|'test'}`。`attemptScope(target)` 只保留教学 round 或 case 的 taskSetVersion/caseId；`scopeKey` 为稳定序列化。

`RunDetailReader` 暴露 `select(scope, expectedRunId?)`、`refresh()`、`clear()`、`subscribe/getSnapshot` 和 `readContent(runId, ref)`。可用 `useSyncExternalStore` 订阅；scope/新 Run 变化时在 effect 中调用 select，不要每次 render 重新实例化 reader。新范围或新尝试立即清掉旧 evidence。serial/epoch 同时拒绝晚到 latest/evidence/content；evidence 的 Run ID、workspace、origin、level、target、method、input、sourceMap 必须与所选快照相符。内容还验证所属 report 引用、contentId 和 digest，晚到响应返回 null；activation 切换卸载对应内容读取组件。

`buildRunDetailModel({nodeId,document,scope,read,currentMethodHash?,currentInput?,currentTarget?})` 只组合真实 Run 快照和 ExecutionEvidence。currentMethodHash/currentInput 必须来自**当前**文档的最新编译结果，不能复用旧 hash。当前图无效时可以不传 hash：仍可按 scope 阅读旧 attempt，当前图/输入差异仍提示。已验证的 input identity 优先于浏览器原始 target；第四关第二轮由 sourceRunId 在服务端恢复的历史不会被误报为当前输入改变。

模型按 sourceMap 投影 user node → 多 runtime node，保留历史初始化/更新/当前历史角色及真实 evidence 顺序。modelCalls 按 activationId，tool invocation/result 按 request.id/tool_call_id；report 的 content 引用还带 Run/activation 身份。当前同类型新 nodeId 不继承旧结果。

Run 状态保持协议中的 queued/running/completed/failed/cancelled/interrupted。组件无输出（outputs=null）、本轮未执行、尚未执行到、节点不在旧图、缺失/损坏/跨 Run 证据分开。没有完整证据时不能称为“确认未执行”。历史配置只用 method.canonicalSolution/modelBindingConfig/sharedConfig/limits 和 target；实际解析参数只能来自该 activation 的真实 request。未保存字段显示不可用，不从当前设置补齐。

长结构逐层展开，不在关闭的树上遍历/序列化整份长内容；完整原始 JSON/文本可读，传输内容仅点击时请求。所有外部值按文本安全渲染，不执行 HTML；凭据字段与地址 userinfo/query 不进入详情。私有 receipt key/tag 没有进入 API 或产物。

## 固定 API

新增 `POST /api/v1/canvas/latest-attempt`：

```ts
type CanvasAttemptScope =
  | { kind: 'teaching'; round: number }
  | { kind: 'case'; taskSetVersion: string; caseId: string };
type CanvasLatestAttemptRequest = {
  canvasVersion: '2.0.0'; workspaceId: string; levelId: string;
  scope: CanvasAttemptScope;
};
// response
{ run: CanvasRunView | null }
```

请求 schema 为 strict：没有 graph、method、currentInput、客户端 origin 等额外字段。reader 在发出请求前移除仅用于前端核对的 origin。服务沿用会话/同源/loopback/workspace 验证，验证存储与 host 来源一致、关卡目录、教学轮次范围和 case 版本/归属。只有 `run_id IS NOT NULL` 的实际已启动尝试参与查询，按 `created_at DESC,rowid DESC`，不退回更早成功。若最新记录证据损坏/缺失，返回原有错误，不跳过它选旧成功。

API 不 compile/start/evaluate；不写运行表或成绩；没有数据库 schema 变更、旧记录迁移或 HMAC 重写。测试对 runs/judgments/accepted/completions/teaching/last_passed 的完整行摘要核对，读取前后一致。原 `/canvas/latest-run` 和 `/runs/:id/evaluate` 的严格方法/输入身份及评分逻辑完全不变。现有 evidence/content 路径复用；canvasApi 增加 latestAttempt 和带 Run/ref 检查的 content。

## 必须由 n04 保持的边界

1. 详情可读的旧 attempt **不是**可评测目标。正式工作台应绑定当前范围最近一次**已启动**尝试的 Run ID，并保持原有完成/持久化/方法/输入校验。最新失败/停止/部分结果不得回退到早先成功。服务端 evaluator 没有被改成“只能评测最新”的新评分规则，工作台须保持当前选择约束。
2. 预检失败未创建 Run 时，工作台单独提示“未启动，未产生本轮证据”；旧 Run 只能通过明确旧记录入口阅读，不能当成本轮或自动选为评测目标。这是 n04 的正式状态整合项，本节点不冒充已验。
3. `documentKey` 和读取 scope 都包含 workspace/origin/level/round-or-case，切任务清理旧选择。新 Run 启动后立即 `select(scope, newRunId)`；正常重新打开旧记录时可以按 latest scope 读取。跨 scope 和预期 Run 不符的结果必须保留拒绝策略。
4. n01 的 onInspectNode 双击/按钮/键盘入口接到本 dialog；不保留同时打开的 fallback。正式 canvas-store、教学历史、共享工具声明及连接设置由 n04 接回原单一来源。
5. 第五关、原生 WebView2/DPI、最终全量 check 和 ZIP 仍由 n04/g01 负责；本节点没有改第五关编辑/会话行为。

## 自验和实际证据

详见 [报告](../../../work-products/canvas-visual-interaction-overhaul/n03/report.md) 与 [命令结果](../../../work-products/canvas-visual-interaction-overhaul/n03/verification-results.json)。最终受影响检查均退出 0：offline frozen install、typecheck、受影响 ESLint、check-boundaries、7 文件 59 测试、额外只读顺序/无写/损坏不回退 3 测试、详情最终复验 3 文件 20 测试（含新增名称非语义用例）、独立 harness 生产构建、真实 React 浏览器验证。

13 张最终截图，1440×900 和 1366×768 CSS viewport、DPR=1；全部为本任务新 fixture profile、本地真实服务证据的真实 React。纸面 rgb(255,253,248)，对话框/底部操作在视口内、页面无横向溢出；仅内部滚动。没有宣称 Windows 原生 DPI 验收；browser JSON 中 `nativeDialogFocusTrap` 指 HTMLDialogElement 的 modal 焦点，不是 WinForms/WebView2 通过。

浏览器实际核对：11 类配置、画布双击/Enter、Tab/Shift+Tab 焦点约束、Esc 回到触发节点、取消零提交、非法 token 不写、一次提交进入真实 compile 请求、运行锁、轮询输入/activation 选择稳定、新同类实例无旧输出、三次循环与多工具 ID、失败/停止/未执行/中断缺证据、按需 content、读取外部计数 0/0。

特别修复：最初浏览器截图复核发现 I/O 区与调用区 sibling 使用相同 activation key，切换后残留旧 I/O DOM。现使用 `io-<activationId>`/`calls-<activationId>`；最终脚本要求**唯一** I/O 区的 `data-activation-id` 与服务真实第二次 activation 一致，消息数为 5（首次为 2），并拒绝任何浏览器 console error。不是只断言 viewmodel 或按钮选中态。最终截图 `latest-loop-*` 显示第二次的真实 5 条消息。

失败来源：正式 runtime 执行 Tool Use 的 maxRequests=1，而该次模型真实提出 2 请求，产生 `failed/TOOL_BATCH_LIMIT`，保留 toolRequests 输入且 outputs=null。停止来源：持有真实 fixture model transport、发 cancel，再释放，得到 durable cancelled，保留已完成输入节点和未输出模型 activation。interrupted 缺证据来自独立子进程在 before-evidence 边界真实退出 77，重新打开存储后读取，未伪造前端轨迹。网络错误本来属于 interrupted，未修改 runtime 分类。

模型/网页真实请求均 0；浏览器读取阶段替身模型/工具计数始终 0/0；seed 使用 22/9 次替身调用完成真实前置教学和场景。crash 子进程单独执行，未把它混算入 seed 账本。没有个人凭据、api_key_fortest 或旧 profile/证据复用。

## 复现

在本施工树显式 workdir，先把 `C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/docs/execution/canvas-visual-interaction-overhaul/toolchain/bin` 放 PATH 首位（Node 24.19.0 / pnpm 11.19.0）。

1. `pnpm install --offline --frozen-lockfile`。
2. `node node_modules/tsx/dist/cli.mjs apps/web/src/workspace/component-details/harness/server.ts`：3198，新建 `canvas-details-n03-*` profile，通过真实服务播种并重启；写本任务 browser-evidence。
3. `pnpm exec vite --host 127.0.0.1 --config apps/web/src/workspace/component-details/harness/vite.config.ts`：5183；保留 proxy Host，以通过原同源校验。
4. `node apps/web/src/workspace/component-details/harness/verify.mjs`：headless Chromium，写截图与 browser-verification.json；不会向用户桌面发键鼠。
5. 其余命令及实际退出码见 verification-results.json。没有占用 n02 端口或 3196。

交付时没有已知的 n03 未修复功能失败。最终正式工作台/状态整合和 Windows 门禁仍按 DAG 执行；独立 harness 不能替代它们。独立 harness 打包产生约 562 kB 单个 JS chunk 的非失败提示，它包含 React/XYFlow，未新增在线依赖或修改正式分包策略。
