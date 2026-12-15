# apps/web/src/local-backend：页面里的本地后端

它在页面里回答 `/api/v1` 的请求，不需要服务器。现在接通了第 1–5 关。整体结构见[架构说明](../../../../docs/architecture.md)。

## 它做什么

- 页面照常用 `fetch` 请求 `/api/v1/...`。启动时装上的垫片把这些请求交给这里，不出网。
- 模型请求由页面直接发给模型服务，只能发给验证过的和学习者信任的地址（`endpoint-policy.ts`）。课程网页从站点自带的 `webpage-library/` 读取。除此之外没有别的联网。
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
| `session-service.ts` | 第五关：把下面几样装到一起；可信编译（预检）；页面看运行过程用的报告、事件、调用内容 |
| `session-coordinator.ts` | 第五关的调度：会话、输入、启动、停止、补充、排队续跑、存盘确认、存档恢复 |
| `session-evidence.ts` | 第五关的运行记录信封，不签名 |
| `session-submissions.ts` | 第五关的交付检查入口 |
| `session-routes.ts` | 第五关的 30 个接口 |
| `browser-bridge.ts` | `createBrowserBridge()`：页面桥接（`../workspace/page-bridge.ts`）的实现。记住连接、凭据文件导入导出、关页面前保存 |
| `endpoint-policy.ts` | 页面允许连哪些模型服务：启动时加一条 CSP，默认只有本站和验证过的服务；学习者信任的地址记在 `localStorage` |

## 接口

都在 `/api/v1` 下。没列出的路径返回 404，诊断码 `LOCAL_ROUTE_MISSING`。

- 会话和目录：`GET /health`、`POST /sessions`、`GET /session`、`GET /courses/:version`、`GET /levels/:levelId/:version`。
- 画布：`GET /canvas/workspace`、`GET /canvas/levels/:levelId/tasks`、`POST /canvas/compile`、`POST /canvas/latest-run`、`POST /canvas/latest-attempt`、`GET /canvas/levels/:levelId/progress`、`GET /canvas/levels/:levelId/last-passed`。
- 连接：`POST /canvas/connection-scope`、`/canvas/connection`、`/canvas/connection-bind`、`/canvas/connection-status`、`/canvas/connection-unbind`。
- 运行：`POST /runs`、`GET /runs/:runId`、`POST /runs/:runId/cancel`、`POST /runs/:runId/evaluate`、`GET /runs/:runId/evidence`、`GET /runs/:runId/events?afterSeq=`（SSE）、`GET /content/:contentId?runId=`。

请求和响应的结构沿用 `packages/contracts/src/canvas-protocol.ts`。

第五关（路径见 `packages/contracts/src/session.ts` 的 `API_ROUTES`，结构也在那里）：

- 预检：`POST /session-compile`。
- 会话和输入：列出、读取、新建、改名、删除会话；提交、确认、修改、撤回输入；按命令查结果。
- 运行：启动、取消启动、查状态、查工作区有没有运行、停止、重连、心跳、事件流（SSE）。
- 存盘确认：读检查点、确认保存、确认读取、报告存盘失败。
- 存档：读存档、恢复存档、分块上传存档（3 个接口）。
- 交付：提交 A/B 作品、读提交结果。
- 第五关的运行也能用上面的 `GET /runs/:runId`、`/runs/:runId/events`、`/content/:contentId` 查看。页面的运行详情就是这样读的。

## 规则

- **没有防伪**。记录不签名，读取时不复核证据摘要：数据就在用户自己的浏览器里，用户本来就能改。判分器里对调用内容的摘要核对还在，它查的是记录有没有写坏。
- **会话只有一个**。页面开着期间就是同一个会话，刷新页面换一个新的。没有 Cookie。过期时间填的是一年以后，等于不会过期。
- **课程目录列第 1–5 关**。
- **工作区 ID 只有一个**，就是浏览器本地那个（`IndexedWorkspace` 生成）。
- **刷新页面后**，没跑完的运行标成"已中断"，不重跑。另一个标签页还开着时不动它的运行（用 Web Locks 判断）。
- **第五关**（依据实施计划 9.10 节）：
  - 运行记录不签名。信封的 `algorithm` 写 `none`，`keyId` 写 `unsigned`，`authenticationTag` 放信封内容的 SHA-256。恢复存档时只做自洽检查（所属会话、来源、摘要、上下级记录对得上），不验签名。带 `HMAC-SHA256` 的旧信封在结构上仍然合法，检查时不看签名；这种情况没有专门的测试。
  - 没有断线判定。心跳接口还在，只刷新租约时间；不会因为心跳停了而中断运行。原因：后台标签页的计时器会被浏览器降频。
  - 记录的来源跟着宿主走：页面正式接线是 `real`，测试替身是 `test`。交付检查默认只认 `real`。
  - **刷新就是结束**。后端和页面同生共死，刷新或关页面，正在进行的运行就没了。新页面的 `SessionController` 发现后端不认识本地记着的那次运行，就把它记为"中断"（运行记录留着，状态 `interrupted`），不重发；已读取的输入保持"已读取"，排队的输入暂停。
  - 运行详情（事件、调用内容）只在页面存活期间查得到。刷新后页面读已经保存的运行记录。
  - **保留、阶段 6 再去掉的**："先存盘再确认"的握手和 30 秒超时、重连接口、存档上传恢复（含分块）。
- **来源**：页面正式用的接线来源是 `real`，通关和解锁都要求 `real`。测试替身的来源是 `test`，做完算"方案完成"，不算通关。两种来源的数据库分开。
- **运行算失败时的原因**：一次运行走完了但调用不完整（比如工具调用失败、回复被截断），按现行规则算失败，显示判分器给的原因。
- **报错文字**按[学习体验规范](../../../../docs/plans/learner-experience/standards.md)的术语重写过。诊断码没有变。

## 允许连哪些地址

- `main.tsx` 一启动就调用 `applyConnectPolicy()`，往页面里加一条 `connect-src`：本站、验证过的模型服务（`packages/integrations/src/model-presets.ts` 的 `VERIFIED_MODEL_ORIGINS`）、学习者信任的地址。演示里只有本站。
- 别的内容（脚本、样式、图片、录像只能来自本站）写在构建时的 CSP 里，见根目录 `vite.config.ts`。开发服务器没有那一条，因为热更新要插内联脚本。
- 学习者填了名单以外的地址：设置照常保存，连接面板问"要信任这个服务地址吗？"，点"信任这个地址并重新加载"才生效。CSP 加上以后不能放宽，所以必须重新加载页面；没有勾"记住连接"的 key 要重新填。
- 没有信任就点运行：请求发出之前报 `ENDPOINT_NOT_ALLOWED`，提示去点"信任这个地址并重新加载"。
- 名单存在 `localStorage` 的 `agent-learning-allowed-endpoints-v1`，"管理连接"里可以点"不再信任"。

## 已知的限制

- 同时开两个标签页：每个标签页各有自己的后端、会话和 key。第 1–4 关"同一时间只跑一次"只在一个标签页内成立。
- 第五关同时开两个标签页：一个在运行时，另一个显示"另一个标签页正在运行"，不能操作，等对方运行结束或关掉后自动跟上（`apps/web/src/workspace/session-presence.ts`，用 Web Locks）。浏览器没有 Web Locks 时按"只有这一个页面"处理。两个标签页都空闲时各自改第五关的会话，另一边要点"刷新会话状态"才看得到。一个运行、另一个等待、关掉后接手，这几步有端到端测试。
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
- `local-backend-session.test.ts`：第五关。页面这一侧用的是正式的 `SessionController`、`IndexedSessionStore`、`HttpSessionApiClient`。覆盖五轮练习的参考方案、一次完整运行、运行详情接口、运行期间锁定、停止、排队续跑和上限、补充、A/B 交付通过和不通过、来源要求。
- `local-backend-session-refresh.test.ts`：刷新就是结束（运行中刷新、空闲时刷新、刚点启动就刷新、连续刷新）；两个标签页。
- `local-backend-session-fixture.ts`：第五关测试共用的夹具。一个"页面"是一份本地后端加一个控制器；用同一组存储名再建一个，就是刷新后的新页面。
- `session-presence.test.ts`：Web Locks 那一层，用按规范行为写的替身。

演示（`apps/web/src/demo/`）用的也是这个本地后端，只是换了三样：宿主换成回放（`createReplayIntegrations`，来源 `test`）、第五关交付检查认的来源换成 `test`、记住的连接存进演示自己的库。对应的测试：

- `demo-levels.test.ts`：准备演示工作区（第 1–4 关 18 次运行全部通过并评测成功）、重复准备不重跑也不覆盖改过的草稿、工作区来源不是 `test` 时拒绝准备。
- `demo-session.test.ts`：第五关用回放从第 1 轮走到 A/B 交付通过。
- `demo-page.test.tsx`（jsdom）：不填 key 打开演示页面，第一关运行并评测通过；按地址直接打开第五关；第五关照参考接线走到第 2 轮；学习页面上有进演示的入口；演示里不打开学习者的库。
- `demo-entry.test.tsx`：地址怎么认、进出演示的链接、连接面板上的入口。
- `demo-fixture.ts`：共用夹具。

在真实浏览器里的流程由 `tests/e2e/` 覆盖，见 [tests/README.md](../../../../tests/README.md)。
