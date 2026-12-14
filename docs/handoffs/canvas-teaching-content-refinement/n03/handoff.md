# n03 — 组件内独立模型连接

节点：`canvas-teaching-content-refinement` v1.0.0 / n03。分支 `codex/canvas-teaching-n03`，集成基线 `60391f4fe18d377ea1b95789036448c79dd937fe`。只在 n03 worktree 施工；获批计划未修改。交付 SHA 由本节点最终回报和 Manager 集成记录固定。

## 已交付

- L1–L4 双击当前 LLM 或点击节点 `⋯`，直接打开完整连接表单；标题显示实例名或节点 id 后缀。已保存连接、新连接、主保存动作、阶段信息都在组件内。
- L5 保留原 `SessionKernelEditor`，每个实际 LLM 有 `配置模型 {nodeId}` 按钮，也能双击当前节点进入同一表单。连接管理器在 Session 工作区生命周期内保持挂载，不随内核/会话/作品页签重建业务 controller。
- 新增/复制分配独立稳定 binding；旧共享图延迟分离；配置、必要 binding、非秘密保存项映射一起持久化并进入同一个画布撤销事务；逐 binding 提供实际 generation。
- L4→L5 导入所有模型及精确完成来源，保留原方法身份、课程规则、输出预算导入规则、评分与 Session 运行机制。

## n04 / n05 可直接使用的入口

| 内容 | 标签 / 选择器 |
| --- | --- |
| L1–L4 当前节点 | `[data-node-id="…"] header` 双击，或 `.canvas-node-inspect`（支持聚焦后 Enter） |
| 视口外模型 | `details[data-settings=limits]` 内 `{实例名或 nodeId} · 已绑定/待绑定` 按钮 |
| 对话框 | `dialog.component-details`；连接区域 `role=region, name=模型连接`；当前目标 `.component-connection[data-binding-id]` |
| 两种连接入口 | 按钮 `已保存连接` / `新连接` |
| 保存项 | `aria-label=选择已保存连接`；option value 是精确保存 id，显示顺序为 **id · 服务 · 模型**，长模型名不会遮住账户身份 |
| 基础新连接字段 | `模型服务`、`模型 API ID`、`服务地址`、`API key`；key 为 password，关闭或保存后清空 |
| 主保存 | `[data-action=save-component-connection]`；新连接为 `保存配置`，已保存连接为 `保存配置并恢复连接` |
| 记住 | `记住连接（当前 Windows 用户加密保存）`；checked 来自 `preference.autoRestore`，不是文件存在性 |
| 状态 / 阶段原因 | `.connection-phase` / `.connection-message`；未配置、待绑定、处理中、已绑定、失败；“已绑定”不等于模型已验证可用 |
| 实例配置 | L1–L4 `实例参数与显示名称`；L5 `实例输出上限与请求能力`；`单次输出 token 上限` 与 streaming/toolCalls/jsonOutput 属于当前实例 |
| 高级操作 | `高级参数与连接操作`：temperature、topP、思考模式；官方预设、刷新保存项、解绑、忘记、导入/导出 |
| 导入 | `导入凭据文件` → `确认导入` 区域 → `保留文件配置并绑定` / `取消导入` |
| 单独重试 | `仅重试加密保存`（当前已绑定但文件保存失败）；作用域读取/激活失败另有 `重试连接工作区` / `重试连接准备` |
| 关闭 | L1–L4 `关闭组件详情` / `取消 / 关闭`；L5 `关闭组件详情` / `返回内核` |
| L5 模型 | `[data-configure-model="call"]` 等，每个真实节点一个入口 |
| 公共预算 | L1–L4 `运行预算与连接状态` / `探索模型调用上限`；L5 原公共预算保留 |

n04 需将旧“公共连接面板 / 应用连接配置 / 绑定当前会话 / 撤销并忘记”教学改为以上入口。n05 可直接取 `renderer-journey-11` 的截图与 harness 动作；1366×768 下完整基础字段、保存、错误原因同屏，长保存项另有截图。基础表单应先拍，实例/高级折叠区再单独拍，不把所有折叠区同时展开。

## 事务和生命周期契约

`CanvasDocument.connectionSelections` / L5 `editorState.fieldValues.canvasConnections` 只存 `{ connection: { id, provider, endpoint, model, options }, preference: { savedConnectionId, autoRestore } }`。库列表不进 graph；密钥、token、运行 generation、scope/selectionVersion 不进文档或 undo。当前映射、历史、Run 来源和完成来源均经过严格非秘密结构验证；`HttpApiClient.protectCredential` 原护栏继续用于输入 key。

普通保存顺序：验证全部字段 → CAS 核对 document/node/config/旧 binding/旧选择/锁及 controller snapshot → 持久化一个文档 → 发布同一个 CanvasTransactionHandle 历史事务 → n02 `configure` → `bind` 或 `restore`。工作区切换或运行锁迟到会拒绝提交；若磁盘已写、发布前失效，只回滚原 workspace/level 的最后文档，不能把新关卡草稿写回旧关。回滚失败明确告知未修改授权。L5 同样先通过原 IndexedWorkspace revision/工作区租约保存屏障，再改连接，且保存前后检查业务 controller 的可编辑状态。

配置持久化失败：不调用 configure/bind/restore。配置成功但授权失败：显示“配置已保存，连接未绑定”，从当前组件重试。会话已绑定但加密文件写失败：保留当前授权，提供仅重试保存。没有模型探测调用。

旧共享实例导入：先分配尚未写入 graph 的候选 binding，`autoRestore=false` 初始化该 handle，令 token 从一开始就指向它；取消时只清该候选。确认时原子提交相同候选 id，然后直接 `confirmImport`，不能插入 configure 取消 token。关闭详情仅清本地 key/cancelImport，不 dispose 正常 handle；真正删除或作用域销毁才 dispose。

新增/复制在同一次 add 文档事务内创建 binding。明确删除只清理**此次删除导致失去最后 LLM 引用**的 binding；历史原有孤立项保持。清图也走这一规则而非保留全部 binding。undo 恢复相同 id 和配置，授权待重新绑定，自动恢复置 false；保存库文件保持。forget 只删除该文件并刷新消费者偏好，不撤销另一个当前已绑定实例。

`useDocumentConnections` 是 n02 registry 的 React 生命周期适配器。实例详情借用稳定 handle，逐 binding 读取 generation；失活作用域事件不回写当前草稿。scope identity 改变使旧异步工作失效；运行锁变化不会取消已经获准的初始化而使 ready 永久滞留。新的 scope 激活仍受锁与后端活动 Run 拒绝约束，不通过重建业务 controller 或自动 resume 绕过。

## 两种 workspace 身份

桌面/Canvas 连接身份来自 n02 `canvasConnectionApi().workspace()`，必须匹配宿主 hello 和私有恢复目标。L5 A/B 业务 workspace 来自 `IndexedSessionStore.workspaceId()`，可能是另一个稳定 id；它继续属于业务 controller、会话、租约和归档。两者不能混用或为了连接迁移为同一个 id。真实 renderer 曾暴露该混用错误，最终已修复；专项测试明确断言二者不同，未 mock 为同一 id。

L5 启动 preflight 从当前模型管理器获取全部 refs；真实入口若有一个模型未就绪便拒绝开始。无 sessionId 的历史嵌入测试保留原 preflight 兼容参数，但正式 WorkspaceApp 始终传 sessionId 和逐 binding refs。连接管理器不启动、恢复或消费业务队列。

## 旧资料与通过版来源

- 纯加载、读取、教学、拖动不重命名旧 binding，不修改 graph/hash；只有明确编辑或解绑某个共享实例才分离。已有独立实例仅改 key/保存项 id 不改 graph/hash；endpoint/model/options、实例 token/能力及首次共享分离继续使用原身份规则。
- 旧 singular `source.connection` 是旧首 controller 的明确选择：若为 A，即使 history 中另有同 endpoint/model/options 的 B，也保留精确 A；不能据此给其他 binding 猜账户。只有历史候选且多个保存 id 时明确待绑定。
- 新 Run 启动时复制精确非秘密映射到 `runConnectionSelections[runId]`（最近 80 项）。新完整完成首次形成时，按该 Run 来源写 `passedConnectionSelections[methodHash]`，而非采用评测时或当前最新账户。完成记录没有改变。
- 现有后端 accepted/completion 为不可变记录。同方法从 A 换 B 后，不复评和再次复评都保留原完成记录 A；后一次评测返回原 completedAt，不重写来源。若旧完成缺乏精确来源，历史仅能无歧义恢复；多个同配置账户无法归属时待绑定。旧 Run 详情永远读原快照，不用历史映射补写。
- `connectionHistoryByBinding` 每 binding 最多 80 项，用于兼容无歧义旧配置。完成的精确 map 优先；当前 map 本身不能证明旧完成使用了该账户。

## Manager 三条反例的落点

| 反例 | 最终证据 |
| --- | --- |
| singular A + 同参数 history B 不得抹掉明确 A | `component-connections.test.ts` 明确 singular / 非首 binding / 多历史候选测试 |
| 清图遗留新建 binding，导致重建后多余运行门槛 | 同文件 add/copy/clear/rebuild/undo 与历史孤立项测试；renderer checks 8–9 删除/撤销、清图/撤销及保存项保留 |
| 仅换账户后，通过版来源不能凭相同方法猜最新账户 | 同文件完成来源测试；renderer checks 10–13：L4 两题新完成 A/C → 当前换 B 不复评 → B 复评同方法 → L5 仍精确恢复 A/C |

另补真实持久化屏障失败、保存等待中锁到达、磁盘写入后切关、旧共享导入候选取消/确认同目标，以及锁变化导致 ready 滞留。测试名称和文件见证据索引。

## 最终自验

详细命令、日志、SHA256/字节数见 `docs/work-products/canvas-teaching-content-refinement/n03/evidence-index.json` 与 README。以下为实际末轮结果，未跨轮累计测试数：

| 检查 | 结果 |
| --- | --- |
| frozen install | exit 0 |
| 受影响 Vitest（21 files） | **164 passed，exit 0**；包含组件详情/事务/store、连接 UI/lifecycle、Session/controller/呈现、平台恢复、sharedcanvas、canvas-runs/http、L4→L5 投影及 Session HTTP frontend |
| `pnpm typecheck` | exit 0，`typecheck-final-02.log` |
| 受影响 TS/TSX/MJS ESLint | exit 0，`affected-eslint-final-03.log`；最后 harness 无用初始赋值清除后 `harness-eslint-final.log` exit 0 |
| `node scripts/check-boundaries.mjs` | exit 0 |
| 两个共享 journey 及连接 helper `node --check` | exit 0；完整旧共享 journey 未在本节点再跑，入口已适配新表单 |
| `pnpm exec vite build` | exit 0，`web-build-final-02.log`；原 bundle 大小提示保留 |
| 隔离真实 renderer `renderer-journey-11` | **14 checks，exit 0**；Chromium 153.0.8010.12，1366×768；14 次 fixture 模型、7 次 fixture 工具，真实模型/网页调用均 0，pageErrors 空 |
| `git diff --check` | exit 0 |

renderer 从真实新增、双击、保存、键盘接线、运行和评测入口行动；host bridge 是明确的隔离协议替身，实际授权仍进入真实 desktopBackend/registry/服务运行路径，dispatcher 记录 A/B/C 来源及 endpoint/model/options。没有写“已绑定”数据库标记。L4 前置可信完成只是初态 fixture，运行时 vault 是新的；新 L4 方法由 UI 改 token 后按原规则完成两题。L5 当前节点入口全部实际打开。

Session 专项在原 SessionWorkspace 上挂真实 SessionController、隔离 IDB 和既有 ProtocolService，检查 A 完整历史/B 待办、活动 Run/配置/预算 6/队列深等，保存和重进页不 shutdown/recover/start。旧 trace reader 的观察运输在此测试中替换；该专项不是原生活动 Run 证据。原 Session HTTP frontend/controller 和展示回归也在最终 164 项中。

## 保留材料、限制及后续

大材料全部保留在 `D:/CodexTaskData/canvas-teaching-content-refinement/n03`；最终服务目录 `renderer-04`、最终 profile/截图/JSON `renderer-journey-11`。早期 01–10 的失败或中间通过证据未删除：包括 fixture 预置形状修正、Run 评测前后比较基线修正、旧选择器/视口和初始加载定位等待修正，以及 L5 workspace 混用修复。最终 harness 会等待初始化提示和实际 last-passed 响应，再断言恢复图。

端口 3196 已停止本节点服务并检查无监听。所有 Chromium 都是独立 profile/headless；未向用户前台发键鼠，未读取个人凭据。没有模型、套餐、任务版本、课程评分或真实预算改动，没有 master/push/发布。

本节点不声称 DPAPI、原生文件选择、Windows 100%/125% DPI 或最终包通过；这些仍由 g01 正式宿主门禁负责。n02 原生接口证据可按其 handoff 复用，但不能替代本节点新 UI 的最终宿主验证。历史录制/native 脚本仍有旧公共连接选择器（尤其 canvas-onboarding-*/record-ui 与 session.mjs）；n05/g01 应按上表改用当前实例入口，不能照搬旧流程。n04 阅读助手将改动态页数，n03 harness 当前调用既有真实 readTutorial 助手，无直接改阅读进度。
