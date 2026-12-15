# integrations：模型服务和网页读取的接入

本包现在有两套出站代码。`src/` 是浏览器里也能跑的部分，纯网页版用它：模型请求走 fetch，网页工具读课程网页库的快照。`node/` 只能在 Node 里跑，0.4.0 桌面版后端和旧测试用它：自己做 DNS、固定 IP、解压，联网抓网页。`node/` 里除了生成快照要用的部分，阶段 5 随桌面版一起删。术语见 [CONTEXT.md](../../CONTEXT.md)，接入范围的决定见 [ADR 0002](../../docs/adr/0002-bounded-external-integrations.md)，选型调研见[模型服务候选核查](../../docs/research/level-01-model-providers.md)和[网页读取工具候选核查](../../docs/research/level-03-webpage-reading.md)。

## 它做什么

- 把一次模型调用变成一条 Chat Completions 流式请求，把返回的流拼成完整的 `ModelResponse`。
- 提供唯一的工具 `read_webpage`：给出网页的标题和正文。浏览器里读课程网页库的快照，桌面版联网读取公开的静态网页。
- 管住出站请求：只允许公网地址，限制跳转、体积和等待时间。
- 给每次调用留下调用记录和内容摘要，供判分读取。
- 在内容进入记录、事件和报错之前，把密钥抹掉。
- 区分来源：正式入口产出的记录标 `real`，测试入口注入的传输永远标 `test`。

## 对外入口

### `src/index.ts`（浏览器和 Node 都能用）

- `createRealIntegrations(credentials, { webpageLibraryUrl? })`：浏览器里的正式工厂，返回 `IntegrationHost`。模型请求走 fetch，`read_webpage` 读 `webpageLibraryUrl` 这个目录下的快照；不填时网页库是空的。不能注入网络、来源或模型替身。
- `IntegrationHost`：`forRun(sessionId, authorizations)` 返回这次运行用的 `{ model, tools, authorize }`；`evidence` 提供 `forSession`、`getContent`、`disposeSession`。
- `verifyRealSessionSources({ sessionId, model, tools, evidenceSource })`：核对这几个对象确实出自同一个正式工厂、同一个会话。只比对象身份，不发请求。
- `trackIntegrationSessionSources(input, begin, end)`：给适配器包一层"调用开始 / 结束"的回调，不改变调用结果。
- `describeChatBinding(binding)`：纯检查，说明这个连接已知支持哪些能力，不调用模型。
- `serializeChatRequestBody(binding, request)`：生成请求体，适配器和容量测算共用。
- 网页库：`WebpageSnapshotSchema`、`WebpageLibraryIndexSchema`、`snapshotKey` 和类型 `WebpageLibrary`、`WebpageSnapshot`、`WebpageSource`。
- 常量和类型：`DEEPSEEK_SAMPLE`、`READ_WEBPAGE_DECLARATION`、`READ_WEBPAGE_VERSION`、`IntegrationFault`、`TransportCredentials`、`EvidenceReader`、`PublicTransport`、`PublicRequest`、`PublicResponse`、`BeforeDispatch` 及其相关类型。

### `node/index.ts`（只能在 Node 里用）

- `createNodeRealIntegrations(credentials, { beforeDispatch? })`：桌面版后端的正式工厂。模型请求和网页读取都走 `node/network.ts` 的传输层。`apps/server/src/production.ts` 用它。

### `testing/index.ts`（只能在 Node 里用）

- `createTestIntegrations(credentials, { dns, dispatch })`：用注入的 DNS 和发送函数创建来源为 `test` 的 host，网页工具联网读取（走注入的发送函数）。
- 另外转出 `createPublicTransport`、`publicAddress`、`normalizePublicUrl` 和传输层类型（`WireRequest`、`WireResponse`、`Dispatcher`、`DnsResolver`、`Address`）。

## 主要文件

| 文件 | 内容 |
| --- | --- |
| `src/index.ts` | 浏览器里的正式工厂；转出对外的常量和类型 |
| `src/real-host.ts` | "正式来源"登记处：`registerRealHost`、`verifyRealSessionSources`、`trackIntegrationSessionSources`。只有 `src/index.ts` 和 `node/index.ts` 可以导入它，边界检查会拦 |
| `src/host.ts` | `createHost(origin, credentials, transport, webpages)`：把模型适配器、网页适配器和证据仓库装到一起。`transport` 发模型请求，`webpages` 决定网页正文从哪来 |
| `src/model.ts` | Chat Completions 适配器：请求体、SSE 解析、能力说明 |
| `src/model-presets.ts` | `DEEPSEEK_SAMPLE`。前端连接面板直接导入 |
| `src/transport.ts` | 传输层共用的部分：`PublicRequest`、`PublicResponse`、`PublicTransport`、地址检查 `normalizePublicUrl`、`header`、`readBytes`、`decodeUtf8` |
| `src/fetch-transport.ts` | `createFetchTransport(fetchImpl?)`：浏览器用的传输层 |
| `src/webpage.ts` | `read_webpage` 适配器：检查参数、记录证据、脱敏、算内容摘要。正文来自注入的 `WebpageSource` |
| `src/webpage-library.ts` | 课程网页库：快照和索引的结构、`createSnapshotWebpageSource`（读快照）、`createHttpWebpageLibrary`（从一个目录取快照文件） |
| `src/blocks.ts` | 把提取出的正文转成标题、段落、代码、列表四种文字块。只用 DOM 接口 |
| `src/network-address.ts` | 公网地址判定（`ipaddr.js`，纯 JS） |
| `src/call.ts` | 一次调用的记录生命周期、超时信号 |
| `src/evidence.ts` | 证据仓库：调用记录和内容，按会话隔离，只在内存里 |
| `src/redaction.ts`、`src/errors.ts`、`src/schema.ts` | 脱敏；错误分类；工具参数的 JSON Schema 检查 |
| `src/credential-access.ts` | `TransportCredentials` 接口。桌面版的实现在 `apps/server/credentials` |
| `node/network.ts` | Node 传输层：地址检查、固定 IP 连接、跳转、解压、体积上限 |
| `node/public-dns.ts` | 代理 Fake-IP 时改用 HTTPS 公共 DNS |
| `node/webpage.ts` | `extractWebpage`（jsdom + Readability 提取正文）和 `createLiveWebpageSource`（联网读一个网页） |
| `node/library-build.ts` | `buildWebpageLibrary`：联网读取一组网页，整理成快照和索引。`scripts/build-webpage-library.ts` 用它写文件 |
| `node/index.ts` | 桌面版后端的正式工厂 |
| `scripts/check-public-webpage.ts` | 手动检查脚本：真的去读一次 Python 教程页，把结果写到 `docs/work-products/` 下。这个目录已删除，脚本按现状跑不通 |

## 依赖谁、被谁依赖

- `src/` 依赖：`@agent-learning/contracts`、`zod`、`ipaddr.js`。不用 Node 内置模块，不依赖其他 `packages/*`。`scripts/check-boundaries.mjs` 和 ESLint 会检查（`pnpm lint`）。
- `node/` 另外依赖：`undici`、`jsdom`、`@mozilla/readability`，以及 Node 内置的 `node:dns/promises`、`node:stream`、`node:zlib`、`node:module`。
- 被依赖：
  - `apps/server`：`src/production.ts`、`application.ts`、`canvas/service.ts`、`real-call-budget.ts`；`credentials/index.ts` 实现 `TransportCredentials`，并用到 `createRedactor` 和错误工具。
  - `apps/web/src/credentials/connection-controller.ts`：只导入 `model-presets`。
  - `scripts/` 下的容量测算脚本：直接导入 `node/network`、`node/webpage` 和 `src/call`、`src/errors`。`scripts/build-webpage-library.ts` 导入 `node/library-build`。
  - `apps/web/phase0/`（阶段 0 验证页面）：直接导入 `src/host`、`src/fetch-transport`、`src/webpage-library`。
  - `testing/` 入口：`apps/web/src/workspace/component-details/harness/server.ts`、`scripts/tutorials`、`tests/`。evaluation、environments、levels 的测试也导入本包，包括 `tests/fixtures.ts`。

## 关键规则与上限

### 模型服务（`src/model.ts`）

- 只支持 Chat Completions 的流式接口。服务地址后面自动补 `/chat/completions`，已经以它结尾就不补。
- 请求固定带 `stream: true`、`stream_options.include_usage: true`、`max_tokens`。一次调用只发一条 POST，不重试，不跟随跳转。
- **两个预设组合会明确关闭思考**（`nonThinkingParameters`）：
  - `https://api.deepseek.com` + `deepseek-flash`（或旧名 `deepseek-v4-flash`）：发 `thinking: { type: 'disabled' }`。接口以 [DeepSeek 官方文档](https://api-docs.deepseek.com/zh-cn/)为准。
  - `https://api.commandcode.ai/provider/v1` + `deepseek/deepseek-v4.1-flash`：发 `reasoning_effort: 'off'`。
- **其他兼容服务**：流式文本标为已知，工具调用和 JSON 输出标为 `unknown`。请求里带了工具或要求 JSON 输出时，适配器在发出前就拒绝（`MODEL_CAPABILITY_UNKNOWN`）。也就是说，预设之外的服务现在只能做纯文本调用。`thinking: 'enabled'` 一律拒绝。
- 密钥只发往绑定的 HTTPS 来源，地址里不能带查询参数。
- 单次回复上限和消息总长超过这次运行的上限时，发出前就报 `MODEL_REQUEST_LIMIT`，不裁剪。
- **一次模型回复最多接收 4 MiB**（`src/model.ts` 的 `MODEL_STREAM_BYTES`），数的是整条流，超过就报 `DOWNLOAD_LIMIT`。DeepSeek 每个 token 的分片约 287 字节，写满 8192 个 token 约 2.35 MB。它和运行上限里的 `maxDownloadBytes`、`maxDecodedBytes` 无关：那两项是读取网页的大小（2 MiB），会进入方案身份。
- 流没有给出结束原因就断了，记为 `incomplete`，不补全。用量字段缺哪项，哪项就是 `null`。
- 服务报错只映射成固定的几类（`providerFailure`）：401 密钥、402 或余额不足、型号不存在、403、404、429、5xx。不透传服务商的原始报错文字。

### 网页读取：两种来源共用的规则（`src/webpage.ts`）

- 工具名 `read_webpage`，版本 `1.0.0`，参数只有 `{ url }`。先按学习者写的工具声明检查参数，再按固定参数检查。
- 只允许不带用户名密码、不带端口号的 `http` / `https` 地址（也就是 80 和 443）；地址写成 IP 时必须是公网单播地址。
- 结果先脱敏，再重算 `contentDigest`。

### 课程网页库（`src/webpage-library.ts`，浏览器用）

- 快照文件放在 `apps/web/public/webpage-library/`：一个 `index.json` 登记网址和文件名，每个网址一个 JSON 文件。课程用到哪些网址，列在 `packages/levels/src/course-webpages.ts`。
- 生成：`corepack pnpm webpage-library:build`。它联网读取列表里的每个网页，提取步骤和桌面版读网页完全相同（`node/webpage.ts`）。全部成功才写文件。**要在能访问 docs.python.org 的机器上运行。** 现有的 5 份正式快照是 2026-12-14 生成的。
- 快照按规范化后的网址查找：去掉 `#` 后面的部分，其余原样。
- 读取时填上这次调用的 `requestedUrl`、`callId`、`fetchedAt`，并核对快照的内容摘要。
- 库里没有这个网址：返回 `WEBPAGE_HTTP_ERROR`（来源 `environment`）。它在工具循环里属于可恢复的错误，模型能看到并换一个网址，运行不中断。
- 快照的摘要对不上：`WEBPAGE_PARSE_FAILED`。网页库本身读不到（比如断网）：`NETWORK_INTERRUPTED`。
- 快照的 `source` 有两种：`live` 是从真实网页提取的；`placeholder` 是手写的占位内容，只有阶段 0 验证页面在用。`packages/levels/tests/course-webpages.test.ts` 要求正式目录里的快照全部是 `live`、摘要对得上、和课程网址列表一一对应；正式目录还不存在时这条不运行。

### 浏览器传输层（`src/fetch-transport.ts`）

- 模型请求禁止跳转（`redirect: 'error'`）。不带 Cookie，不用缓存，不带来源页地址。
- 响应体边读边数字节，超过上限报 `DOWNLOAD_LIMIT`。浏览器已经解压，所以下载上限和解压后上限按同一个数算。
- 不做 DNS、固定 IP 和解压：这三件事浏览器自己做，网页代码管不了。
- 断网、CORS 拒绝、被禁止的跳转，浏览器都只给 `TypeError`，统一映射成 `NETWORK_INTERRUPTED`；响应体读到一半断了是 `BODY_INTERRUPTED`。
- 调用 `fetch` 之后就把这次调用记为 `sent`。浏览器不告诉网页请求是哪一刻发出去的。

### 联网读取网页（`node/webpage.ts`、`node/network.ts`，桌面版用）

- 解析出的每个地址都必须是公网单播地址，公网和内网混在一起也整批拒绝；每次跳转重新检查。连接固定到检查过的那个 IP，连上后再核对对端地址。不读代理配置。
- 系统 DNS 返回 `198.18.0.0/15`（代理 Fake-IP）时，改用 HTTPS 公共 DNS 重新解析：先 Cloudflare（`1.1.1.1`），不行再 Google（`8.8.8.8`）；每家最多等 4 秒，响应最多 64 KiB。公共 DNS 返回受限地址时直接拒绝，不换另一家再试。
- 最多 5 次跳转；下载和解压后各 2 MiB；支持 `gzip`、`deflate`、`br`。超限就失败，不返回截断的正文。
- 只读静态 HTML，不运行页面脚本。HTTP 错误、不是 HTML、没有正文、需要 JavaScript、没有标题、解析失败，各有明确的错误码。

### 调用证据、摘要与超时（`src/call.ts`、`src/evidence.ts`）

- 每次调用一条 `CallRecord`，状态四种：`rejected`（没发出去）、`sent`、`completed`、`incomplete`（发出后出错或中断）。Node 传输层真的开始发送才算 `sent`；浏览器传输层调用 `fetch` 之后就算。
- 请求和结果先脱敏，再存进证据仓库，返回 `ContentRef`。**摘要是对脱敏后 `JSON.stringify` 结果的 UTF-8 字节求 SHA-256**，同时记字节数；在 `createCall` 里同步算好。判分按同样的算法复核，所以算法和输入一个字节都不能变。
- 网页的 `contentDigest` 是 `JSON.stringify({ title, textContent, blocks })` 的 SHA-256。
- 运行已经中止、请求又没发出去的迟到记录，不进入权威调用集合，只走诊断回调。
- `evidence.disposeSession(sessionId)` 不可逆：删掉这个会话的记录和内容，之后迟到的写入一律丢弃。仓库没有导入或上传的入口。
- 模型和工具各按这次运行的 `modelTimeoutMs`、`toolTimeoutMs` 计时，超时报 `EXTERNAL_TIMEOUT`。应用自己的 `AbortSignal` 带的结构化取消原因原样保留；不是本包抛出的其他异常统一归为 `NETWORK_INTERRUPTED`。

## 测试

- 位置：`packages/integrations/tests/`。只跑这个包：`corepack pnpm exec vitest run packages/integrations`。
- 测试都用注入的 DNS、发送函数或假的 `fetch`，不发真实请求。`tests/fixtures.ts` 用 `apps/server/credentials` 的凭据库搭测试台。
- 阶段 1 新增两个文件：`fetch-transport.test.ts`（浏览器传输层）和 `webpage-library.test.ts`（生成快照、读快照，并和联网读取的结果对照）。
- 全部通过。原来有两处读 `docs/work-products/` 下没进仓库的夹具：`tests/context-sizing.test.ts` 里重放真实网页提取结果的一个用例，和 `tests/level05-context-sizing.test.ts` 整个文件。2026-12-14 都已删除（见[实施计划](../../docs/plans/browser-only/implementation-plan.md) 9.9 节）。`tests/context-sizing.test.ts` 剩下的用例仍导入 `scripts/level04-context-sizing.ts`。

## 纯网页版迁移：做到哪了

依据[实施计划](../../docs/plans/browser-only/implementation-plan.md)第 2.2 节、第 3 节和阶段 1。

- **阶段 1（2026-12-14）已做完**：
  - `src/` 里不再有 Node 模块和 Node 专有的全局对象。摘要改用 `contracts` 的同步 SHA-256，参与摘要的内容不变；`randomUUID` 改 `crypto.randomUUID()`；`Buffer` 改 `TextEncoder`；`.unref()` 改成有才调用。
  - 新增 fetch 传输层和课程网页库（见上）。`createHost` 多了一个参数，正式接入网页正文的来源。
  - 原来的 `src/network.ts`、`src/public-dns.ts` 和 `src/webpage.ts` 里联网、提取的部分搬到了 `node/`，内容没有改。
- **和计划的一处出入**：计划写的是把 DNS、IP、解压相关代码"去掉"。现在是挪到 `node/`，没有删，因为桌面版后端还在用，几十个测试和测试用的后端也在用（多数经由 `testing/index.ts`）。阶段 5 删桌面版时一起删，只留生成快照要用的 `node/webpage.ts`、`node/library-build.ts` 和它们用到的传输层。
- **还没做的**：
  - 正式的网页快照（要能访问 docs.python.org）。
  - 浏览器里的 `TransportCredentials` 实现。现在只有 `apps/server/credentials` 和阶段 0 验证页面里的一份内存版。
  - 浏览器传输层没有接"发送前登记"（`beforeDispatch`）。桌面版用它记费用台账；纯网页版要不要，到本地后端那一步再定。
- `verifyRealSessionSources` 属于防伪。计划保留的是"真实运行标 `real`、体验模式标 `test`"这条语义；体验模式的回放适配器在 `src/replay.ts`（阶段 4，2026-12-15）：`createReplayIntegrations()` 建一个来源为 `test` 的宿主，模型请求不出网，由传入的脚本按请求内容给回复，再变成流式响应逐段返回。它没有从包的入口导出，只有 `apps/web/src/demo/` 直接导入。和计划里“按调用顺序返回”的写法不一样，原因见实施计划 9.11 节。
- 预设之外的服务能否使用，还取决于它是否开放跨域；连接面板只列验证过的服务商。
- **测试**：`fixtures.ts`、`session-tracking.test.ts`、`source-auth.test.ts`、`webpage-library.test.ts` 导入了 `apps/server/credentials`；`network.test.ts`、`fault-classification.test.ts` 用了 `node:zlib`，前者还用了 `node:net`。DNS、固定 IP 相关的用例随 `node/` 一起处理。
