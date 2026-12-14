# n02 实际连接接口（供 n03）

源码：`apps/web/src/credentials/connection-controller.ts`、`apps/web/src/desktop/bridge.ts`、`packages/contracts/src/connection-target.ts`。本文件固定实际 API；下列方法均为本地控制，不发模型或网页探测。

## 三类身份与保存边界

- `bindingId` 是当前图内模型配置/授权身份，独立于组件 `nodeId` 和文件 `DesktopConnection.id`。
- `DesktopConnection` 是 `{ id, provider, endpoint, model, options }`，只含非秘密 metadata。保存项列表在 registry 内，绝不放入 `graph.bindings`。
- 可写入草稿：每个 binding 的精确 `DesktopConnection` 与 `ConnectionPreference = { savedConnectionId: string | null, autoRestore: boolean }`。`savedConnectionId` 必须按 id 精确匹配，不能按 endpoint/model 查第一个账户。旧 singular metadata 的精确 id 可作为初始 preference；不要读旧图时拆 binding。
- 不可写入草稿：`ConnectionScope`、`ConnectionTarget`、`scopeId`、`selectionVersion`、`generation`、native token/reference、secret。它们全为临时授权状态。
- `ConnectionScope = { workspaceId, sessionId, documentKey, scopeId }`。`scopeId` 由 server 激活接口生成 UUID。每次激活（包括重入同一文档）都是新作用域；失活作用域不能继续绑定。
- `ConnectionTarget = ConnectionScope & { bindingId, selectionVersion }`。版本由 registry 在内存中按 binding 单调递增；删除后 undo 同 id 也继续递增。新 scope 从头开始。不得自行复制别的 binding 的版本或 generation。

## Registry

```ts
const canvas = canvasConnectionApi();
const registry = new CanvasConnectionRegistry(api, canvas, bridge);
await registry.activate({ workspaceId, sessionId, documentKey });
const handle = registry.get(binding.bindingId, exactMetadata, {
  savedConnectionId: exactMetadata.id, autoRestore: true,
});
await handle.initialize(sessionId);
```

一个已挂载 workspace/session 只建一个 registry。详情面板借用 `registry.get(...)` 返回的稳定 handle，关闭详情只取消未确认导入并清空 UI key，不销毁 handle。不同 binding 可以并行 initialize/restore/bind，只有文档激活按顺序串行。

| API | 作用 |
| --- | --- |
| `activate({workspaceId, sessionId, documentKey}): Promise<void>` | 激活新文档并释放旧文档 handle。必须先 await，再 `get` / initialize。失败会 reject，原 handles/授权保持。调用者仍需自己的 document/node/revision 事务守卫。 |
| `get(bindingId, connection, preference?): CanvasConnectionController` | 同文档同 binding 返回同一对象；已有对象的参数不会被第二次 get 覆盖，配置改变要明确 configure。 |
| `list(): Promise<readonly DesktopConnection[]>` | 刷新真实宿主保存项与消费者状态。`snapshot/subscribe` 可用于列表 UI。列表失败会 reject；不要替换为“空列表并成功”。 |
| `consumers(savedConnectionId): string[]` | 返回当前已登记 handles 中引用该保存项的 bindingId。n03 应为当前图所有模型建立 handle，才能显示所有当前组件用途。 |
| `remove(bindingId): Promise<ConnectionResult>` | 用户明确删除最后一个节点引用后，解绑且销毁该 binding handle。不要全局清理旧图孤立 bindings。undo 用相同 id 再 get/initialize。 |
| `dispose(): Promise<void>` | workspace/session 更换或真正卸载时释放所有引用、阻止迟到状态更新。它不拥有/不 dispose 注入的共享 bridge。 |

Server 在活动 Canvas Run、Session 工作或旧运行活动期间拒绝文档激活和连接变更。不能靠切文档、解绑或 dispose 自动取消运行。Run 仍沿用原来的冻结参数和 refs，运行协议没有变化；只读旧 Run 不用当前 handle 填配置。n03 应保留现有运行锁，等待 Run 结束再激活，而不是卸载 L5 controller/自动 resume。

## Handle

`initialize(sessionId): Promise<void>` 保持旧签名；结束后查看 snapshot，失败不会冒充已绑定。其余用户操作返回 `ConnectionResult = {ok:true} | {ok:false, code:string}`，不会回传原异常文本。

| API | 结果/边界 |
| --- | --- |
| `snapshot()` / `subscribe(listener)` / `onEvent(listener)` | 只读状态；事件只有 metadata、preference、binding status。不得修改返回对象。 |
| `configure(connection, preference = {savedConnectionId:null,autoRestore:false})` | 已提交配置的授权副作用：清除当前临时 key/ref，递增选择版本，只使本 binding 待绑定。保留所有保存文件。可取代正在进行的旧操作。 |
| `bind(secret, remember)` | 精确目标绑定新 key。`remember=true` 会创建全新 saved id，绝不覆盖旧文件；false 关闭此 binding 自动恢复，保留文件。 |
| `restore()` | 精确当前 preference id/完整 metadata 恢复。清除旧输入 key/ref，返回当前目标自己的 generation；missing/mismatch 失败，不猜账户。显式 restore 成功会启用 autoRestore。 |
| `selectSaved(id)` | 独立服务级快捷操作：列表精确匹配、更新本 handle metadata/preference、恢复。需要异步草稿事务的组件 UI 使用下文 configure + restore 顺序，不依赖异步事件抢先落盘。 |
| `remember(enabled)` | false 只关闭自动恢复；true 用当前手输 key/原生 ref 创建新保存身份。已精确恢复且无输入/ref 时不克隆秘密，已有保存项继续使用。 |
| `unbind()` / 兼容别名 `revoke()` | 仅解绑当前 binding、置 autoRestore=false、清输入和引用。保存文件/其他 binding 保持。先把 preference=false 与组件图编辑一起持久提交。 |
| `forget(savedId?)` | 显式删除一个保存项。当前会话授权继续有效；刷新 registry，所有使用该 id 的消费者 remembered=false/autoRestore=false。UI 单独显示此动作及用途。 |
| `importFile()` | 原生选文件；只显示 metadata，当前连接保持。snapshot.pendingImport 没有 token。 |
| `confirmImport()` | 将已经由组件事务提交的 pending metadata 选定并授权。token 一次性使用；失败需重新导入。 |
| `cancelImport()` | 取消本 handle 的导入；不会释放 B 的引用。若确认已开始则新版本使迟到授权失效。 |
| `exportFile()` | 明确用户操作；原生引用/手输 key/精确保存 id 导出。仍是明文文件说明。 |
| `refreshBinding()` | 只读精确目标状态；仅采用 server 为本次选择记录的 generation，不按 origin 借用已有授权。 |
| `dispose()` | 真正释放一个 handle；已失活的本地对象不会再更新。详情关闭不调用它。 |

Snapshot: `{ connection, preference, ready, busy, remembered, phase, binding, pendingImport, message, errorCode }`。`ready` 只表示会话授权绑定；没有做模型有效性测试。`remembered` 是文件仍存在，不等于 autoRestore checkbox。checkbox 必须读取 `preference.autoRestore`。`phase` 表达 pending/working/bound/failed；`errorCode` 为有限安全错误。保存失败可能同时 `ready=true, remembered=false, phase='failed', errorCode='PERSISTENCE_FAILED'`：此时当前授权可用，只重试保存，不重新提交图/不调用模型。

事件：`configChanged`、`preferenceChanged`、`status`、`ready`。前两种只能写非秘密草稿映射；n03 必须先校验当前 documentKey/nodeId/旧 config/旧 binding/选择版本/运行锁，不接收已切文档的闭包事件。用 `snapshot().binding` 逐 binding 组装 Run refs；缺授权时明确待绑定，不能把一个 generation 填到全部节点。

## 组件事务顺序

1. 在 UI 完整校验参数及 key；捕获 documentKey、nodeId、旧 config、旧 binding/选择版本、运行锁。
2. 旧共享 binding 的首次独立编辑/解绑：分配独立稳定 bindingId，仅重指当前节点，复制非秘密 metadata/preference，原 binding 保留给其他节点。新建/复制也独立 id；不复制 generation/token/key。超过现有图上限仍拒绝。
3. **先原子持久提交** 当前实例 config + 必要 graph binding + binding→metadata/preference 映射（并进入单次 undo）。失败则不调授权方法。不要靠 `configChanged` 异步回调作为此事务屏障。
4. 事务成功后取得对应 handle，initialize（新 handle），`await configure(committedMetadata, committedPreference)`；若返回失败，显示“配置已保存，连接未绑定”，只保留当前目标重试入口。不能回滚其他节点。
5. 用户新 key：`await bind(secret, remember)`；已保存项：`await restore()`。确认导入：先用 `snapshot().pendingImport.connection` 完成步骤 1–3，再 `await confirmImport()`，**不要 configure**（configure 会取消 pending token）。任何 await 后再次检查步骤 1 的身份，过时结果不得写回图。
6. 纯 key 轮换已有独立 binding 不改图语义；首次旧共享分离因 bindingId 改变照常成为新方法。新保存 id/preference、位置、显示名不进入 method hash。
7. 对 `configChanged`（例如新 saved id）与 `preferenceChanged` 事件只更新仍匹配当前目标的非秘密映射。无需改模型参数的保存项 id 更新不制造新方法。

```ts
// Saved selection: item comes from registry.list(), chosen by exact id.
await commitComponentTransaction({ documentKey, nodeId, expected, bindingId,
  connection: item, preference: { savedConnectionId: item.id, autoRestore: true } });
if (!isStillCurrent(expected)) return;
const handle = registry.get(bindingId, item, { savedConnectionId: item.id, autoRestore: true });
await handle.initialize(sessionId);
if (!isStillCurrent(expected)) return;
const configured = await handle.configure(item, { savedConnectionId: item.id, autoRestore: true });
const result = configured.ok ? await handle.restore() : configured;
// Show config-saved / authorization result separately; only read this handle's binding.
```

共享旧 binding 的导入特别注意：原生 token 不能转移目标。若此次编辑会首次分离，为编辑器先分配一个**尚未写入图的候选独立 bindingId**，用该候选 handle（autoRestore=false）执行 importFile；确认时将相同候选 id 与 metadata 原子提交到图，再 confirmImport。打开/取消编辑不修改图或方法 hash；取消后移除候选 handle。若已在旧共享 handle 上导入，必须 cancel 后在新目标重新导入，不能把 token 搬到新 binding。这一限制防止“文件来自 A、确认到 B”。

示例中的 commitComponentTransaction/isStillCurrent 是 n03 的图事务边界，不是本服务虚构导出的函数。为避免新 handle initialize 自动恢复后又 configure 的重复本地绑定，可 get 初始 `{savedConnectionId:item.id,autoRestore:false}`，initialize 后 configure 最终 true preference 再 restore；这些操作仍零模型调用。已有 handle 直接 configure + restore。初始化全图时按草稿持久 autoRestore 偏好使用 initialize 一次即可。

## 旧 facade、原生与私有协议

`new CanvasConnectionController(api, canvasConnectionApi(), bridge, bindingId, initial)` 及旧 initialize/configure/bind/remember/revoke/import/export/refresh/dispose 方法仍可编译并运行。它使用 `legacy-connection-facade` 的显式 scope；只为 n02 独立交付保留。n03 必须改为 registry + 真实 documentKey；旧工作台跨关复用一个 controller 的 UI 逻辑不是新的文档隔离入口。

旧公共面板的“更换地址移除保存项”“撤销并忘记”文字需要由 n03 新表单替换；底层现在保留文件并解绑。不要把旧面板文案当成新行为。

新增本地 routes: POST `canvas/connection-scope`（返回 scope）、`canvas/connection`（`{target,connection}`）、`canvas/connection-bind`（`{target,connection,secret}`）、`canvas/connection-status`（target）、`canvas/connection-unbind`（target）。旧无 target 选择/恢复明确拒绝。标准 HTTP error 外层 code 仍保留原协议；客户端读取安全 diagnostic code，绝不显示任意后端文本。

实际 HttpApiClient 额外提供 `protectCredential(secret)` 本地防泄漏 hook；targeted bind 会先调用它保留已有 SecretGuard 行为。若 n03 注入自定义 API 包装器，须转发此 hook 或使用同一 SecretGuard；它不发 HTTP。

原生 `restoreConnection(connection,target)`、`importConnection(target)`、`confirmImport(token,connection,target)` 都要求完整 target。restore/confirm 返回真正 binding status。确认得到 `{token,connection,target}` 的 memory-only ref；`rememberImportedConnection(ref,newSavedConnection)` 只允许 id 改变，其余 metadata 必须精确相同。

原生 pending/confirmed 各最多 64 项、各 5/30 分钟有效；取消/释放按 token 只影响该项，失败确认消耗指定 token（错误 token 不消费其他项）。导航、关闭、服务重启清空引用；timer sweep 清理过期项。文件选择可串行，但其他目标已确认引用不被新选择器清除。DPAPI 仍为 CurrentUser + `AgentLearningDesktop.v2:<workspaceId>` entropy，旧 `{connection,secret}` 密文文件与 CredentialFile 1.0.0/native JSON 导入均保留。
