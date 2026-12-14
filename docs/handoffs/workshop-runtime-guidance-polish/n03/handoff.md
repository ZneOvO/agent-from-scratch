# n03 — 实际节点外观与只读运行投影

施工分支 `codex/workshop-polish-n03`，产品基线 `8776bac2c87f9b23152b9405e3bd9847ddecaaca`。按批准计划 digest `8d55b7de7234c23ecd436bb3b01f4ee6e804d2e21bb08eb83c08d26523565d5e` 完成 n03 范围。提交号由包含本交接的 Git commit 确定；不把后续 merge 当作本节点来源。

前四关 11 类共享节点、L5 原内核及当前 Canvas 继承内核都使用实际 renderer 的暖底功能卡：类别图标、独立标题和作用、真实端口、独立固定状态区。共享画布保留原几何、Handle、路线和文档事务；L5 保留 LoopEditor/SessionKernelEditor。运行颜色和状态来自实际事件/证据，没有定时模拟运行，也没有新业务 controller。

## 文件范围与保留项

- `apps/web/src/editor/sharedcanvas/`：ComponentGraphic、visual-model、TeachingCanvas、canvas.css，以及组件测试和隔离 harness。未修改 geometry/state/routing/gestures 的算法。
- `apps/web/src/editor/loop/`、`editor/session/`：原 renderer 视觉、固定状态区、真实 observation 映射、只读复合展开缓存与测试；原 Session adapter 不替换。
- `apps/web/src/workspace/runtime-projection.ts`、`canvas-runtime-observer.ts`、`CanvasWorkbench.tsx`、既有 `observer.ts`：统一只读事实和有界观察恢复。
- `apps/web/src/levels/session/SessionWorkspace.tsx`：只接入观察事实、selected/configuration 身份守卫、装饰可见性和稳定的展开函数。原长期 controller、预算、队列、保存屏障、锁、配置撤销 guard 保留。
- `editor/use-runtime-decoration.ts`：复用 n02 已有宿主可见性桥接，同时遵守页面隐藏和 reduced-motion。
- `tests/fixtures/level05/application.ts`：测试 fixture 可配置 localhost origin，默认值不变。新 HTTP 地址都在 test harness；没有新增产品 endpoint。

没有修改协议、课程评分、教程源/媒体、预算服务、limits/hash/fingerprint 规则、n01 采用动作/复制入口及其 guard。n04 常驻任务卡/折叠栏迁移尚不属于本节点。正式打包和全量 `pnpm check` 由 g01 执行。

## 统一接口与 n04 接入

`RuntimeProjection` 是展示事实，不能启动、停止、保存或评测 Run：

```ts
// apps/web/src/workspace/runtime-projection.ts
interface RuntimeScope {
  workspaceId: string; documentId: string; sessionId: string; methodId: string;
}
// RuntimeProjection: scope, runId, source(live/history), status, cursor,
// continuity(continuous/gap/snapshot), connection, nodes,
// pathEvidence(available/unavailable), dataEdges, controlEdges.
// nodes[id]: state + [{ activationId, runtimeNodeId, state }].
```

节点状态为 `idle/running/receiving/completed/failed/interrupted/unknown`。`idle` 只用于没有丢失观察且未执行的节点；有 retained gap 且没有精确快照时，未观察到的节点为 unknown。已确认完成事实保留。终态立即消除 active 状态；历史和断线不展示假实时。Report 中具备真实 nodeId 的执行错误映射为 failed；配置诊断显示“配置需检查”，无 nodeId 的错误不推断节点。多 activation 在真实用户节点聚合，保留内部 runtimeNodeId 供展开定位。

CanvasWorkbench 已建立 `CanvasRuntimeObserver`，通过 `useSyncExternalStore` 读 snapshot，保留原 reader/API。依 document/run/method 身份选观察，不把旧 Run 涂到新方法。n04 可直接消费已有 `runtime` 的节点和观察状态，迁移短提示的位置即可，不再创建轮询/计时状态源：

```tsx
<TeachingCanvas runtime={runtime} decorationVisible={decoration} /* existing props */ />
// 任务卡可读 runtime.status / connection / continuity / pathEvidence。
// 运行、保存和评测资格仍读原业务 reader/controller，不从动画推断。
```

Canvas SSE 断线最多 3 次重连，等待 1/2/3 秒；保留 gap 的 from/to 推进游标。节点完成或缺口才触发快照，常态最多每秒一次，普通 delta 不拉完整证据。终态持久化最多 4 次读取（首次立即、随后 500/1000/1500ms），失败显示观察不可用和“重新读取运行状态”，由显式重试恢复。generation/AbortController 防止异步旧 snapshot 写入新文档。没有恢复失败后无限后台轮询。

`RuntimeProjector.ingest` 逐条消费连续 seq，只对乱序 pending 限 512；单次 1024 条连续 delta 连同尾部 completed 不截断。普通文本 delta 保留节点引用。只读展开缓存实际 expansion、scope 和子节点映射；测试确认文本 delta 不重新 expand，不触发 DOM 几何测量。

L5 继续使用既有 RunObserver、HttpApiClient、IndexedWorkspace 和长期 Session controller。`RunObserver.watch(runId, levelId, 3)` 只为 Session 选择有界观察重连；其他调用默认行为不变。SessionKernelEditor 的 `observation` 接收原 events/calls/state，并可带 scope/source/status/diagnostics/connection/gaps。SessionWorkspace 仅在 selectedSession 与 Run 连接一致且当前 solution/maxModelCalls 对应执行配置时传入。保持 n01 的配置事务和后续编辑失效撤销守卫。n04 移动 UI 时不要按 tab 重建 controller，也不要将选中 B 的节点接到活动 A。

## 线条证据边界

Canvas 数据边必须同时有消费者 sources 的 output 引用、匹配 producerActivationId、真实 producer 节点及输出端口；控制边必须有 ExecutionEvidence.controlEdges、producer activation/exit 和 sourceMap 的非 null userEdgeId。history.loop 内部 null 映射不伪造用户线。未走分支和未消费扇出保持中性。

L5 当前归档/报告未提供精确的 consumer sources 或 controlEdges。现有 `/api/v1/runs/:id/evidence` 位于 `apps/server/src/application.ts:425`，调用 Canvas 专用 `CanvasService.evidence`（`apps/server/src/canvas/service.ts:186`），不是 L5 通用取证入口。L5 有实际事件、报告、消费点、请求响应及保存屏障；这些不足以证明具体线被消费。按 runtime-contract 已批准 fallback，L5 节点显示已知事实，所有线中性，界面明确“当前会话记录未提供精确路径证据，连线保持中性”。这表示路径不可用，不表示已证明未执行；不从 completed.exit 猜边。未添加持久化或执行协议。

## V01–V04 证据

大证据根为 `D:/CodexTaskData/workshop-runtime-guidance-polish/n03`。仓库 `docs/work-products/workshop-runtime-guidance-polish/n03/artifact-sha256.json` 给出每个文件的绝对根、相对路径、大小和 SHA256。所有测试使用新建隔离 profile 和 fixture transport，真实模型/网页请求均为 0。

| 范围 | 实际证据与结果 | 适用界限 |
| --- | --- | --- |
| V01 共享卡 | `visual-v3/visual.json`、11 张 `card-*.png`/共享画面；所有 11 个 catalog 类型均渲染；高端口 LLM/循环有独立状态区 | 实际 headless renderer，非静态参考 HTML |
| V01 L5 | `visual-v3/session-*.png` 16 个 legacy 内核节点、全部内核及只读展开；`imported-visual-v1/catalog.json` 和 20 张实际 Canvas→L5 继承节点图，含各自 kind/version 和 history.read@2.0.0 | 数量不代替类型清单；当前继承与 legacy 分别取证 |
| 局部文字返修 | `visual-v4-local/` takeAnswer/takeTool 的“有补充”、branch 的“条件成立/条件不成立”；原 port id 保留；geometry.json 三卡 stateCoordinatesEqual=true | Manager 已确认短标签和 history.read 图，无需重跑其他卡 |
| V02 缩放/命中 | `visual-v3/visual.json` 11 节点 × 0.8/1/1.5/2；有效命中 ≥24 屏幕 px，不互盖；`runtime-browser-v1/runtime-browser.json` running/completed 所有 socket 相同 | CSS 不移动节点、Handle；无几何算法改动 |
| V02 真实指针 | `baseline-pointer-v3/` 和 `current-pointer-v1/` 各 21 步 pass、完整轨迹/trace；双端重接、错误端口、路线控制点、删除/undo、缩放、锁和拖动 | base8776 产品源不改；只用 n03 fixture server 适配 n01 的独立 binding 授权和 budgetPolicy |
| V02 首帧/越界 | `preview-v1/summary.json` 31 checks pass：两视口、四缩放、三个代表类型拖出首帧及 7 个取消条件；越界保持 ≥500ms，无视角漂移/回收 | 原有 preview-viewport harness，真实指针路径 |
| V03 真执行证据 | `runtime-v6/direct.json`、`loop.json` 含实际 CanvasService/Runtime 生成的 sourceMap、events、evidence；direct 未走 tools 分支/未消费扇出；loop 两次模型调用、history 多内部角色 | fixture transport 执行真实编排，人工事件只补竞争反例 |
| V03 竞争反例 | `runtime-projection.test.ts` + `final-affected.log`：乱序/重复/跨 run、retention 推进、断流、终态四次读取/显式恢复、迟到 delta、1024 连续 delta、节点报告失败、gap unknown、内部 activation | 无业务写入；更多详情见测试名称 |
| V03/V04 L4 浏览器 | `runtime-browser-v1/`：真实 fixture hold/release、运行→完成、路径、坐标与 graph/method 不变；隐藏装饰期间 Run 完成，reduced-motion 静态 | CanvasRuntimeObserver + 真事件的渲染壳；事件读取适配器用 localhost fixture observe，不冒称生产 SSE；外层固定 semanticLocked 的“运行中”不作为完整 Workbench 终态文案证据 |
| V03/V04 L5 浏览器 | `session-browser-v2/session-browser.json`：生产 HttpApiClient/RunObserver + 真实 HTTP/SSE + SessionKernelEditor；2 次 activation、实际保存屏障、A 活动看 B 不涂色、隐藏继续业务、终态静态、port 坐标相同 | 隔离渲染壳，不代替完整 SessionWorkspace 长期 controller 和任务卡整合旅程 |
| 历史失败/展开 | TeachingCanvas.test 与 SessionKernelEditor.test：执行失败不被配置诊断覆盖；历史 report 精确映射；无 nodeId 不推断；复合内部活动映射到只读子节点；delta 不重测布局 | `session-report-final.log` 另补 4 tests，最新类型检查通过 |

参考图采用计划冻结 components/workbench/running/completed 等六图；Manager 已逐看全部 11 共享卡、16 legacy 卡、高端口卡、真实运行/完成和短标签返修。样例中的静态示意图不被当作产品节点端口。

## 性能对照

`current-performance-v3` 和 `baseline-performance-v1` 为安静串行采样，期间无 Owner 检查/浏览器并行任务，Manager 也停止检查进程。Node 24.19.0、pnpm 11.19.0、Chromium 153.0.8010.12、headless、1440×1000、DPR1、同一 5293 端口；基线产品 HEAD8776。同一个 n03 polish-performance.mjs、固定图、每档 6 次往返拖动、每次 12 个指针步。测的是含路由、DOM 和测试壳序列化的端到端 rAF 间隔，不是纯路由耗时。

| 图规模 | 基线 load/p95/max ms；>150ms 帧数 | 当前 load/p95/max ms；>150ms 帧数 |
| --- | --- | --- |
| 11/20 | 335.13 / 16.70 / 33.30；0 | 297.05 / 16.80 / 50.00；0 |
| 30/60 | 169.17 / 33.40 / 150.10；1 | 182.55 / 49.90 / 83.40；0 |
| schema 128/512 | 1278.63 / 416.80 / 699.90；114 | 1323.34 / 383.30 / 666.80；114 |

各档中位数均 16.7ms，节点未隐藏/重挂，graph 不变、边数完整。上限图两版都明显迟滞；30/60 当前 p95 较高但 max 较低。单次样本不足以断言优化或完全无回归。不扩展为新的性能改造/随机压力门禁。

另有原 21 步矩阵的 30/60 连续拖动：基线总时 11.066s/maxGap93.2ms，当前 11.787s/maxGap136.6ms，均无 >150ms gap。四份 reference/extended document/routes 字节相同，见 `pointer-baseline-equality.json`。`current-performance-v1/v2` 为早期带其他检查负载的探索样本，保留但不用于安静对照。

## 检查结果与失败留档

详见同目录证据 `commands.md` 和 `log-index.json`，没有覆盖旧失败。工程检查仅受影响范围：62 tests/11 files 通过；额外最终 26 tests/4 files 通过；最后补 L5 report renderer 4 tests 通过；最终 `tsc --noEmit` 与受影响 eslint 通过。未宣称全量 pnpm check 或 Windows 原生门禁已过。

主要首尝失败为：旧 pointer fixture 未传预算策略/未绑定新增独立模型；runtime fixture 未通过当前教学轮；Playwright 包名错误；手工 Diagnostic 错误 source；最终新增 Diagnostic 缺必需 retryable 字段；最初 mjs browser globals lint 缺声明；L5 测试未确认初始消费点而触发原 SESSION_SAVE_TIMEOUT。全部按真实协议/测试配置修正，未放宽任何产品限制。L5 v1 的失败截图/日志保留，v2 使用原保存限制通过。

服务均只监听 localhost；最后使用过的 frontend PID20960、fixture PID24292 已停止，5293/5303/5304 无监听。成功 L5 证据记录了当次 fixture PID52740 和独立目录 `service/service-1793697550918/session-observation`。Vite/fixture 人工 Ctrl-C 的终端 exit1 是停止服务，不计为验证失败。没有读取个人 profile 或凭据；测试 key 只来自 fixture，所有 URL 内容均由 fixture transport 返回。

## n04 / n05 / g01 后续边界

- n04 沿用上述 readonly projection 和 controller。迁移后用完整 CanvasWorkbench/SessionWorkspace 核对任务卡、所有终态反馈、A 活动看 B、保存/队列/停止及 tab 不卸载；本节点测试壳不能替代该整合证据。保留 n01 复制所选组件工具栏动作、配置事务和撤销失效守卫。
- n05 使用实际 ComponentGraphic/ComponentIcon/LoopEditor；录制最终 n04 工作台，不使用本计划静态 HTML 伪装产品。不保留 runtime 测试壳的固定“运行中”外层提示。当前 legacy L5 和 Canvas 继承 kind/version 不同，按 catalog 选真实旅程。录制只用隔离 fixture，保存源 commit/hash。
- g01 执行最终全量检查、正式 Windows 宿主尺寸/DPI/最小化、跨模块课程与成品门禁。此处只用 headless，未声称 Windows 合成字体、原生输入或 100/125% DPI 已验。宿主最小化通道复用现有 bridge，此处验证它的装饰可见性输入和业务继续，正式宿主信号仍归原生门禁。
- L5 路径证据缺口必须一直明确；不能在下游用节点完成或 selected run 的猜测补亮边。观察断开/缺失也是展示事实，不能触发新 Run 或替代业务恢复。

本节点交付后冻结施工树和外部证据；不合并 master、不 push、不发布。
