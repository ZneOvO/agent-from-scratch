# apps/web/src/local-backend：页面里的本地后端

它在页面里回答 `/api/v1` 的请求，不需要服务器。现在接通了第 1–7 关。整体结构见[架构说明](../../../../docs/architecture.md)。

## 它做什么

- 页面照常用 `fetch` 请求 `/api/v1/...`。启动时装上的垫片把这些请求交给这里，不出网。
- 模型请求由页面直接发给模型服务，只能发给默认名单里的和学习者信任的地址（`endpoint-policy.ts`）。课程网页从站点自带的 `webpage-library/` 读取。除此之外没有别的联网。
- 运行记录、成绩和通关记录存在浏览器的 IndexedDB。
- API key 默认只在页面内存里，刷新就没了。勾选"记住"才存进 IndexedDB，**明文，没有加密**。

## 文件

| 文件 | 内容 |
| --- | --- |
| `install.ts` | `installLocalBackend()`：建本地后端和浏览器版桥接，替换全局 `fetch`，关页面前有运行在进行时让浏览器提示 |
| `backend.ts` | `createLocalBackend()`：路由、会话、报错格式、SSE 事件流 |
| `canvas-service.ts` | 画布服务：解锁、编译、运行、评测、进度、上次通过的方案 |
| `store.ts` | IndexedDB 存储 |
| `credential-vault.ts` | key 的内存保管和授权 |
| `connection-selections.ts`、`connection-schema.ts` | 每个文档选了哪个连接 |
| `session-service.ts` | 会话关卡：把下面几样装到一起；可信编译（预检）；页面看运行过程用的报告、事件、调用内容 |
| `session-control.ts` | `SessionControl`：一关的会话控制。会话、输入、启动、停止、补充、排队续跑、存盘、刷新恢复。页面直接调用它的方法，不经过接口 |
| `context-status.ts` | 给页面看的上下文状态；压缩失败的原因怎么说 |
| `session-evidence.ts` | 运行记录的信封，不签名 |
| `session-submissions.ts` | 交付检查的入口：按关卡定义从存档里取材料 |
| `browser-bridge.ts` | `createBrowserBridge()`：页面桥接（`../workspace/page-bridge.ts`）的实现。记住连接、凭据文件导入导出、关页面前保存 |
| `endpoint-policy.ts` | 页面允许连哪些模型服务：启动时加一条 CSP，默认是本站、验证过的和常用的服务；学习者信任的地址记在 `localStorage` |
| `sandbox-client.ts` | 第九关的测试沙箱在主站这一边：沙箱开在哪里（`sandboxOrigin`）、藏起来的 iframe 和收发消息（`createSandboxClient`）。沙箱本身见 [`apps/sandbox`](../../../sandbox/README.md) |
| `permission-prompt.ts` | 第九关的确认卡在本地后端这一头：`PermissionPrompts`。运行停在“询问”时问题挂在这里，页面读出来弹卡，站长点了按钮交回运行；运行停了就撤卡。会话控制打开时传进来（`SessionControlOptions.permissions`），没传就不会问，询问按拒绝办 |

## 接口

都在 `/api/v1` 下。没列出的路径返回 404，诊断码 `LOCAL_ROUTE_MISSING`。

- 会话和目录：`GET /health`、`POST /sessions`、`GET /session`、`GET /courses/:version`、`GET /levels/:levelId/:version`。
- 画布：`GET /canvas/workspace`、`GET /canvas/levels/:levelId/tasks`、`POST /canvas/compile`、`POST /canvas/latest-run`、`POST /canvas/latest-attempt`、`GET /canvas/levels/:levelId/progress`、`GET /canvas/levels/:levelId/last-passed`。
- 连接：`POST /canvas/connection-scope`、`/canvas/connection`、`/canvas/connection-bind`、`/canvas/connection-status`、`/canvas/connection-unbind`。
- 运行：`POST /runs`、`GET /runs/:runId`、`POST /runs/:runId/cancel`、`POST /runs/:runId/evaluate`、`GET /runs/:runId/evidence`、`GET /runs/:runId/events?afterSeq=`（SSE）、`GET /content/:contentId?runId=`。

请求和响应的结构沿用 `packages/contracts/src/canvas-protocol.ts`。

会话关卡（第五关起）没有自己的接口。页面通过 `WorkspaceServices.sessions.open({ store, levelId })` 拿到 `SessionControl`，直接调用它的方法。它的运行也能用上面的 `GET /runs/:runId`、`/runs/:runId/events`、`/content/:contentId` 查看，页面的运行详情就是这样读的。

## 上下文和压缩

只有在 `limits()` 里写了 `contextWindowTokens` 的关卡才有。没写的关卡 `control.windowTokens` 是 `null`，下面的方法都不能用，也不多存任何东西。

### 页面调用的方法（`SessionControl`）

| 方法 | 做什么 |
| --- | --- |
| `contextStatus(solution, sessionId?)` | 现在的上下文状态，见下表。`solution` 传学习者现在的方案，阈值从里面读。没开窗口、没有会话时返回 `null` |
| `compact(configuration, sessionId?)` | 手动压缩。和 `start` 一样，开始了就返回，结果看状态里的 `compaction` |
| `tryCompaction(configuration, sessionId?)` | 试压缩。用 `configuration` 里的设置做一次，结果进 `trials`，现在的上下文不变 |
| `chooseCompaction(compactionId, sessionId?)` | 选定一份，它成为现在的上下文 |
| `undoCompaction(sessionId?)` | 撤销现在用的这份，回到它生效之前。可以连着撤销 |

- `configuration` 和开始运行用的是同一种：先 `control.compile(...)`，再带上算出来的指纹。
- 试不同的设置：`withCompactionOptions(solution, { instructions, keepRecentTokens, keepUserMessages })`（`packages/authoring`）返回一份换了设置的方案，拿它去编译。选定以后，用同一个函数把设置写回学习者的草稿；`chooseCompaction` 只换上下文，不改草稿。
- `sessionId` 不写就是正在查看的会话。
- 不能用的时候抛 `SessionFault`，`message` 是中文：`SESSION_COMPACTION_UNWIRED`（组件群没接好，提示去接线；或这一关没有压缩）、`SESSION_COMPACTION_NONE`（没有对话可以整理、没有可撤销的、找不到这份压缩）、`SESSION_WORKSPACE_ACTIVE`、`SESSION_OTHER_TAB`。

### `contextStatus()` 返回什么

| 字段 | 内容 |
| --- | --- |
| `windowTokens` | 教学窗口 |
| `lastUsage` | 上一次普通调用的用量：`inputTokens`、`outputTokens`、`estimatedInputTokens`（估的）、`runId`、`callId`。服务商没返回时前两个是 `null` |
| `usedTokens` | 上一次的“输入 + 输出”。刚压缩完、刚换一份压缩时是 `null`，因为它量的不是现在这份上下文 |
| `threshold` | `{ percent, tokens }`。主流程里没接“检查用量”就是 `null` |
| `willCompact` | 下一次叫模型之前会不会先自动压缩 |
| `remainingTokens` | 离阈值还差多少。已经超过或不知道时是 `null` |
| `compaction`、`canUndo` | 现在用的是哪份压缩；能不能撤销 |
| `trials` | 试压缩的结果，按时间先后 |
| `messages`、`estimatedTokens` | 现在的上下文，和它约多少 token |

一份压缩（`CompactionRecord`）里有：`summary`、`userMessages`（留下的用户原话）、`summarizedGroupIds`（换成摘要的是哪几段，界面在最后一段后面画线）、`estimatedTokens: { before, after }`、`settings`、`request`（写摘要时发了什么；压缩要求是最后一条消息）、`usage`、`trigger`（`manual` / `automatic` / `trial`）。

### 状态里多出来的

- `state.compaction`：这个页面里最近一次压缩，`{ trigger, status: 'running' | 'completed' | 'failed', compactionId, reason: { code, message } | null }`。失败时 `reason.message` 可以直接显示。刷新以后没有。自动压缩只报结果，不报 `running`；想知道它正在压缩，看运行事件走到了 `compactionNodeIds(solution)` 里的组件。
- `state.run.purpose`：`'compaction'` 或 `'trial'`。普通运行没有这一项。
- `archive.context`：全部压缩记录（撤销了的也在）、生效的顺序、上一次的用量。压缩运行自己的报告在 `archive.context.runs`，**不在** `archive.reports` 里，所以认作品、算进度时不会把摘要当成回答。

### Skill 的可用列表（第七关起用，还没有关卡接上）

- `sessions.open({ ..., skills })`：`skills` 是一个读现在的可用列表的函数。用 Skill 的关卡才给；不给的关卡什么都不多存。
- 启动和压缩时，`SessionControl` 先读一次列表，放进这次运行的 `StartConfiguration.skills`，跟着运行记录（`sessionRuns` 里的 `request`）一起存。页面自己传来的 `skills` 会被丢掉。
- 这次运行里，“Skill 清单”组件和 `read_skill` 用的都是这一份。自动接着做的任务沿用同一份。运行中途改 Skill，要到下一次自己点开始才生效。
- 列表超过 4 份时不启动。
- 这一份不算进配置指纹，预检也不带它。

## 规则

- **压缩是单独一次运行**：不读输入，最多调用一次模型，不能用工具，不进对话。整次运行正常结束，压缩和运行记录才一起存下并生效。出错、停止、刷新都什么都不改，也不自动重试。
- **会话原文一条不删。** 压缩只多存一份记录；现在的上下文每次由原文和记录拼出来（contracts 的 `sessionContextView`）。
- **自动压缩**在普通运行里面做，算这次运行的一次模型调用。压缩好、存下了，才接着往下走。它失败，这次运行也失败。
- **任务还没发给模型运行就停了**（自动压缩失败、压缩到一半点停止）：任务退回“已暂停”，可以手动继续。已经发出过的和第五关一样，保持“已读取”。
- **存在哪里**：生效的顺序和用量在 `sessionHeads` 的 `context` 里，压缩记录在 `sessionBlobs` 里。都是已有的表，数据库没有升级；以前的会话头没有这一项，照样读。

## 规则

- **没有防伪**。记录不签名，读取时不复核证据摘要：数据就在用户自己的浏览器里，用户本来就能改。判分器里对调用内容的摘要核对还在，它查的是记录有没有写坏。
- **会话只有一个**。页面开着期间就是同一个会话，刷新页面换一个新的。没有 Cookie。过期时间填的是一年以后，等于不会过期。
- **课程目录列第 1–7 关**。第 8–11 关在 `futureRoute` 里，页面标“未开放”，没有接口。
- **工作区 ID 只有一个**，就是浏览器本地那个（`IndexedWorkspace` 生成）。
- **刷新页面后**，没跑完的运行标成"已中断"，不重跑。另一个标签页还开着时不动它的运行（用 Web Locks 判断）。
- **会话关卡**（依据实施计划 9.10 节）：
  - 会话存在 `IndexedSessionStore`，页面打开时在后台读出来。每次改动都先写库，写成功才算数；运行里存不下就停止这次运行，留着等“重试保存结果”。
  - 几个会话关卡共用一个占用标记（`../workspace/session-lease.ts`）：同一时间只有一次运行。
  - 运行记录不签名。0.5.0 的信封带着 `algorithm`、`keyId`、`authenticationTag` 三个字段；新写的信封没有这三个字段。读存档时只做自洽检查（所属会话、来源、摘要、上下级记录对得上）。带签名字段的旧信封仍然读得出来，检查时不看签名，有测试守着。
  - 记录的来源跟着宿主走：页面正式接线是 `real`，测试替身是 `test`。交付检查默认只认 `real`。
  - **刷新就是结束**。后端和页面同生共死，刷新或关页面，正在进行的运行就没了。新页面打开时看到占用标记的主人已经不在，就把那次运行记为"中断"（运行记录留着，状态 `interrupted`），不重发；已读取的输入保持"已读取"，排队的输入暂停。
  - 运行详情（事件、调用内容）只在页面存活期间查得到。刷新后页面读已经保存的运行记录。
- **来源**：页面正式用的接线来源是 `real`，通关和解锁都要求 `real`。测试替身的来源是 `test`，做完算"方案完成"，不算通关。两种来源的数据库分开。
- **运行算失败时的原因**：一次运行走完了但调用不完整（比如工具调用失败、回复被截断），按现行规则算失败，显示判分器给的原因。
- **报错文字**按[学习体验规范](../../../../docs/plans/learner-experience/standards.md)的术语重写过。诊断码没有变。

## 允许连哪些地址

- `main.tsx` 一启动就调用 `applyConnectPolicy()`，往页面里加一条 `connect-src`：本站、默认名单（`packages/integrations/src/model-presets.ts` 的 `DEFAULT_MODEL_ORIGINS`）、学习者信任的地址。演示里只有本站。
- 别的内容（脚本、样式、图片、录像只能来自本站）写在构建时的 CSP 里，见根目录 `vite.config.ts`。开发服务器没有那一条，因为热更新要插内联脚本。
- 学习者填了名单以外的地址：设置照常保存，连接面板问"要信任这个服务地址吗？"，点"信任这个地址并重新加载"才生效。CSP 加上以后不能放宽，所以必须重新加载页面；没有勾"记住连接"的 key 要重新填。
- 没有信任就点运行：请求发出之前报 `ENDPOINT_NOT_ALLOWED`，提示去点"信任这个地址并重新加载"。
- 名单存在 `localStorage` 的 `agent-learning-allowed-endpoints-v1`，"管理连接"里可以点"不再信任"。

## 已知的限制

- 同时开两个标签页：每个标签页各有自己的后端、会话和 key。第 1–4 关"同一时间只跑一次"只在一个标签页内成立。
- 第五关同时开两个标签页：一个在运行时，另一个显示"另一个标签页正在运行"，不能操作，等对方运行结束或关掉后自动跟上（`apps/web/src/workspace/session-presence.ts`，用 Web Locks）。浏览器没有 Web Locks 时按"只有这一个页面"处理。两个标签页都空闲时，一边改了会话，另一边自动看到。一个运行、另一个等待、关掉后接手，这几步有端到端测试。
- 凭据文件导出交给浏览器下载。浏览器不告诉页面用户有没有取消保存，所以总是显示"已交给浏览器下载"。
- 选文件依赖浏览器的 `cancel` 事件来判断用户取消。这一点只在测试里用假文件验证过。

## 测试

`apps/web/tests/local-backend-*.test.ts`，都把本地后端当作传输层：

- `local-backend-levels.test.ts`：第 1–4 关从头到通关（测试替身和正式接线各一遍）、读库里没有的网址。
- `local-backend-http.test.ts`：响应结构、报错、幂等、事件流、取消、刷新后保留什么、中断、存储打不开。
- `local-backend-connection.test.ts`：连接控制器接上本地后端和浏览器版桥接，记住连接，凭据文件。
- `local-backend-install.test.ts`：fetch 垫片拦什么、放什么；关页面前的提示。
- `local-backend-canvas-{runs,attempts,last-passed,durability}.test.ts`：画布服务的规则：每道题的通过和不通过、练习门槛、换方案重新计数、恢复上次通过的方案、重开以后记录还能用。
- `connection-selections.test.ts`：每个组件各连各的、换关时沿用连接。`credential-vault.test.ts`：凭据保管。`endpoint-policy.test.tsx`：允许连哪些地址。
- `local-backend-fixture.ts`：上面几个文件共用的夹具。
- `session-skills.test.ts`：用 Skill 的关卡在运行开始时存一份可用列表：存的是启动那一刻的；中途改了不影响这次运行和自动接着做的任务；页面传来的不算数；不用 Skill 的关卡不存。
- `session-control.test.ts`：会话控制的规则：启动、停止、补充、排队续跑和上限、存盘失败和重试、两个标签页、旧存档。
- `local-backend-session.test.ts`：第五关从页面到运行：五轮练习的参考方案、一次完整运行、运行详情接口、运行期间锁定、A/B 交付通过和不通过、来源要求。
- `local-backend-compaction.test.ts`：上下文压缩从头到尾，用一个五轮的测试关卡：手动压缩、撤销、试压缩、选定、自动压缩、超出窗口、每种失败、刷新、两个标签页、五轮走完并交付。
- `local-backend-session-refresh.test.ts`：刷新就是结束（运行中刷新、空闲时刷新、刚点启动就刷新、连续刷新）；两个标签页。
- `tests/fixtures/level05/page.ts`：会话关卡测试共用的夹具。一个“页面”是一份本地后端加一个会话控制；传同一个浏览器再建一个，就是刷新后的新页面。
- `session-presence.test.ts`：Web Locks 那一层，用按规范行为写的替身。
- `permission-prompt.test.ts`：确认卡的等待：挂出来、答了交回、停止时撤卡、规则要问的卡点“以后都允许”不算。

演示（`apps/web/src/demo/`）用的也是这个本地后端，只是换了四样：宿主换成回放（`createReplayIntegrations`，来源 `test`）、每一关都开着也不用先做练习（`everyLevelOpen`）、会话关卡交付检查认的来源换成 `test`、记住的连接存进演示自己的库。对应的测试：

- `demo-levels.test.ts`：参考方案配上回放，第 1–4 关的练习和正式题全部通过；每一关都开着；准备时不运行、不覆盖改过的草稿；工作区来源不是 `test` 时拒绝准备。
- `demo-carry.test.tsx`（jsdom）：能带走什么、回来怎么放、怎么换回去；进出演示该问的都问。
- `demo-session.test.ts`：没做过第四关也能进第五关，用回放从第 1 轮走到 A/B 交付通过。
- `demo-context.test.ts`：第六关没做过第五关也能进，用回放走完五轮并交付；压缩时丢了要求，公告会漏。
- `demo-page.test.tsx`（jsdom）：不填 key 打开演示页面，第一关从空画布一路“帮我做这一步”到通关；按地址直接打开第五关；第五关照参考接线走到第 2 轮；学习页面上有进演示的入口；演示里不打开学习者的库。
- `demo-entry.test.tsx`：地址怎么认、进出演示的链接、连接面板上的入口。
- `demo-fixture.ts`：共用夹具。

在真实浏览器里的流程由 `tests/e2e/` 覆盖，见 [tests/README.md](../../../../tests/README.md)。
