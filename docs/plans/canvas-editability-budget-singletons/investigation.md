# 组件可读性、可编辑缩放、预算与单例：只读调查

调查日期：2026-11-03（用户时区 America/New_York）。范围问答确认后形成 v1.0.0，用户随后明确批准完整计划，批准记录见 manifest。本目录不替代上一轮的已批准计划和执行状态。以下事实保留调查时上下文，最终行为以本包 implementation-plan 和 behavior-contract 为准。

## 可靠基线

- 主仓库：`C:/Users/23985/Documents/ChatGPT/从零开始的agent学习`；master 仍为 `fccea5ce2fc102f86409c291e608a54e40ab48af`。
- 最新交付候选：`D:/CodexWorktrees/workshop-runtime-guidance-polish/task`，分支 `codex/workshop-polish-task`，HEAD `e954c4619aa45dbc580c82001ff7eb8236e9b0c0`；只读检查时工作树干净。
- 上轮执行记录：主仓库 `docs/execution/workshop-runtime-guidance-polish/state.json`，phase 为 `ready_for_user_merge_decision`。这不是 master 已合并。
- 上轮打包产品源检查点：`17d4b3a883d9150d20579d4691e57a9b1e66593a`。
- 上轮记录的 ZIP：`D:/CodexWorktrees/workshop-runtime-guidance-polish/g01/release/AgentLearning-0.3.0-windows-x64-20261103T130734Z.zip`；408,051,302 bytes，SHA256 `df8f1d6ae7dbc679ac7132cab053529c85f8a278975da8e1f58e040d6c0dd9a1`。本次引用交付记录，未重新散列 ZIP。
- 候选树、主仓库与相关祖先未发现 AGENTS.md。未发现进程名匹配 AgentLearning/agent-learning 的在运行进程；该观察不能证明用户实际打开过哪个版本。

以下源路径均相对于上述最新候选。规划阶段未修改产品代码、启动产品或执行模型请求，也没有读取个人数据库、key 或会话内容。

## 缩放与字体

1. `apps/web/src/editor/sharedcanvas/TeachingCanvas.tsx:427` 允许 20%–200%，但 `geometry.ts:3` 的 `MIN_EDIT_ZOOM` 为 80%。低于阈值，端口文字隐藏，端口 pointer/按钮禁用（TeachingCanvas:74,92–93），拖线入口直接返回（:196），控制点和重接按钮不渲染（:116）。节点拖动、配置和删除并非全部禁用，故准确故障是“缩小后部分编辑能力丢失”，同时工具栏仍称可编辑。
2. `TeachingCanvas.tsx:387–393` 的全图概览主动允许降到 20%；ReactFlow 原生 Controls、滚轮、捏合、双击、程序定位及受控视角恢复都是需统一处理的入口。双击节点用于配置，双击线路用于控制点，不应再顺便改变缩放。
3. `canvas.css:120–123,139–142` 当前标题 15px、说明 11px、状态 10px、默认紧凑端口 11px；80% 下分别约 12/8.8/8/8.8 屏幕 CSS px。截图覆盖不能替代可读字号要求。
4. 几何现为宽 196，端口两侧各 78px 文本区。真实中文端口别名最长 4 字（`visual-model.ts:46`），14px 有机会原位容纳；最长默认标题“是否有工具请求”7字。优先保持已有组件位置，实际检查后再决定是否增大节点，不能未经测量就全局挪图。
5. 端口目标至少 24 屏幕 px；吸附阈值使用屏幕距离，坐标通过 screenToFlowPosition 或除以 zoom 转换。现有 1 和 1.5 位置/路由检查可复用，但原检查没有保证整个可达缩放范围都能完整编辑。
6. `CanvasEditorStateSchema`（`packages/contracts/src/canvas.ts:19`）历史允许正数 zoom 到 8。旧视角应在编辑展示入口归一化，不能直接收窄通用历史 schema 导致旧资料拒读。
7. 第五关生产路径是 SessionKernelEditor → LoopEditor，响应式 grid、点击接线，没有 TeachingCanvas 的 zoom/viewport。它需要统一字号和滚动可达性；不要为满足本次修复凭空新增第五关缩放器。只读展开仍保持只读，运行/保存/必读教程原有锁也保留。

## 8192 已有实现及反馈边界

1. `packages/contracts/src/output-budget.ts` 已有 8192 新值与 current/legacy policy。`sharedcanvas/state.ts:14–15,36–43` 新增 LLM 为 8192，复制保留源实例数值。`canvas-store.ts:38` 新建草稿选择 current policy，但继承图中实例值保持原值。
2. `ComponentDetails.tsx:111` 明确提供“采用新默认值（8192）”，现为单实例手动升级。L5 同样已有手动采用及原子保存/撤销。
3. 用户此前明确选择了“旧草稿手动升级”。继承、复制、已通过方案恢复继续显示旧参数是已批准行为，不足以据此断言本轮安装包没有 8192。尚未读取用户实际草稿，也不声称已经确认用户的具体触发路径。
4. 当前无逐实例 default/manual provenance；只有图预算 policy。无法可靠判断一个 1024 是旧默认还是用户主动调低。自动提升所有低值需要用户明确接受此取舍。
5. 现成 Canvas 图+policy 事务与保存失败回滚可复用（CanvasWorkbench:138–144,165–171）；L5 `persistConnection`（SessionWorkspace:109–125）与配置撤销（:266–267）可复用。自动升级必须一次性、有持久化标记、受实际运行/保存锁约束、失败回滚；撤销或以后主动调低不能在下一次加载时再次被强制升回。
6. 已保存 Run、通过版、成绩、签名、methodHash/fingerprint 不可改写。显式恢复原配置/预算也应被视为用户选择，避免加载钩子立即覆盖恢复结果。新继承与升级时机需在最终范围中明示。
7. 验收必须读取独立 fixture 的实际出站请求 `max_tokens` 与 Run 快照、UI 一致性，不能只断言一个常量为 8192。沿用既有签名历史向量与策略负例，不重建另一套历史兼容协议。
8. 新关首次继承低值也是明确路径，而不只是旧关：L1–4 `CanvasWorkbench.tsx:193–198`、L5 `canvas-session.ts:16–20` 和 `session-control.ts:59–65` 都保持原实例数值。L5 手动采用入口还在折叠的“实例输出上限与请求能力”中（`SessionConnection.tsx:62–95`）。运行时只校验不抬高（`runtime.ts:516–532`），最终请求按实例值写 `max_tokens`（`integrations/src/model.ts:26`）。确定新迁移口径后必须同时说明跨关首次继承、主动复制和显式恢复的处理。

## 组件唯一性

候选单例：`input.current`（本轮用户消息）、`input.history`（历史消息）、`output`（实际输出／结束）；另候选 `tools.define`（工具定义）。其余处理节点继续允许多个，特别是独立 LLM、系统提示词、工具执行和按 node.id 隔离状态的历史循环。

- `authoring/canvas.ts:72–73` 的两类输入读取同一份 task 输入，复制不是独立输入源。
- 输出目前只在数据顺序模式要求一个（:101）；显式控制模式接受多个终点（:53–54,86–99）。全模式限制一个输出是新产品约束，需相应处理已有多终点草稿。
- 工具定义目前是关卡共享声明：`CanvasWorkbench.tsx:49` 取首个，`:425–426` 更新所有 tools.define；多实例并不独立。一份定义可扇出到多个 LLM。
- L5 内核已有两个 session.save 与两个 takeSupplements，不能对所有底层 kind 泛化单例（`packages/levels/src/session-control.ts:83,92`）。这里约束的是教学画布的可放置组件，保留内核既有结构与教学锁。
- 单例应封住货架点击/拖放、复制及可用的导入/继承/恢复入口；货架明确显示已放置并能定位已有节点，删除后恢复可添加。不能只把按钮设 disabled 而让命令入口继续复制。
- `CanvasGraphSchema` 同时用于草稿、MethodRevision、completion 等历史对象（`contracts/canvas.ts:13,29,37,46`）。不要把单例直接加入通用 schema。
- `apps/server/src/canvas/service.ts:222,236–255` 会对已验签的旧结果重新编译并严格比较；无条件给通用 compiler 加新拒绝规则会破坏旧结果评测/通过版恢复。当前图的新运行约束与已认证历史重现需要明确区分，不能让客户端自报“旧图”绕过新规则。
- 输出唯一会限制原显式控制的多分支终点；同一输入端口仍只接受一个来源，不能自动将多个终点机械合并。提示应解释冲突而不是生成必然非法的接线。L4→L5已有唯一回传核心及关联节点识别规则（`session-control.ts:33–50`），本轮不扩展其导入能力，也不将该专属规则泛化为所有组件单例。
- 旧测试确实包含“50% 时端口禁用”的验收（`sharedcanvas/harness/visual-check.mjs:38–43`），应改为新的可编辑范围验证，不能保留这一旧预期同时宣称问题解决。单例历史负例需覆盖从旧合法多终点图生成的真实认证结果；L5两个 save、两个 takeSupplements 保持。

## 用户已确认的范围

- Q1 选 A：已有当前草稿低于 8192 的实例首次自动提升，可撤销，包含以前手动低值；旧 Run、成绩和通过版保留。
- Q2 选 B：允许缩小到 80%，仍保持完整编辑；上限150%不变。字号验收随之以80%下实际可见效果为准，不能只用14px基础CSS。
- Q3 选 A：两类输入加输出三类单例，其他处理组件复用；第五关必需内核多实例保留。
- Q4 选 A：历史重复图保留可编辑，修复前阻止新运行，旧运行仍能查看和评测。
- Q5 选 A：工具定义加入单例，工具执行仍可多个。

最终执行划分见 manifest：预算迁移与可撤销→可读性/完整编辑缩放→单例/历史评测→Windows原生交付门禁。进一步核对发现前两者都会改共享文档事务/history，因此不采用最初考虑的并行，顺序合入以避免互相覆盖。所有Owner和接替继续使用用户指定gpt-6-astra/xhigh，最多两个并行为执行上限，本DAG不强求占满；无预授权升降档。
