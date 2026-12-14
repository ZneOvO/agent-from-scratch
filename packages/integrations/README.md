# integrations：模型服务和网页读取的接入

描述的是 0.4.0 的代码：请求从本地 Node 后端发出。术语见 [CONTEXT.md](../../CONTEXT.md)，接入范围的决定见 [ADR 0002](../../docs/adr/0002-bounded-external-integrations.md)，选型调研见[模型服务候选核查](../../docs/research/level-01-model-providers.md)和[网页读取工具候选核查](../../docs/research/level-03-webpage-reading.md)。

## 它做什么

- 把一次模型调用变成一条 Chat Completions 流式请求，把返回的流拼成完整的 `ModelResponse`。
- 提供唯一的工具 `read_webpage`：读取公开的静态网页，提取标题和正文。
- 管住出站请求：只允许公网地址，限制跳转、体积和等待时间。
- 给每次调用留下调用记录和内容摘要，供判分读取。
- 在内容进入记录、事件和报错之前，把密钥抹掉。
- 区分来源：正式入口产出的记录标 `real`，测试入口注入的传输永远标 `test`。

## 对外入口

### `src/index.ts`

- `createRealIntegrations(credentials, { beforeDispatch? })`：正式工厂，返回 `IntegrationHost`。不能注入网络、来源或模型替身。
- `IntegrationHost`：`forRun(sessionId, authorizations)` 返回这次运行用的 `{ model, tools, authorize }`；`evidence` 提供 `forSession`、`getContent`、`disposeSession`。
- `verifyRealSessionSources({ sessionId, model, tools, evidenceSource })`：核对这几个对象确实出自同一个正式工厂、同一个会话。只比对象身份，不发请求。
- `trackIntegrationSessionSources(input, begin, end)`：给适配器包一层"调用开始 / 结束"的回调，不改变调用结果。
- `describeChatBinding(binding)`：纯检查，说明这个连接已知支持哪些能力，不调用模型。
- `serializeChatRequestBody(binding, request)`：生成请求体，适配器和容量测算共用。
- 常量和类型：`DEEPSEEK_SAMPLE`、`READ_WEBPAGE_DECLARATION`、`READ_WEBPAGE_VERSION`、`IntegrationFault`、`TransportCredentials`、`EvidenceReader`、`BeforeDispatch` 及其相关类型。

### `testing/index.ts`

- `createTestIntegrations(credentials, { dns, dispatch })`：用注入的 DNS 和发送函数创建来源为 `test` 的 host。
- 另外转出 `createPublicTransport`、`publicAddress`、`normalizePublicUrl` 和传输层类型（`WireRequest`、`WireResponse`、`Dispatcher`、`DnsResolver`、`Address`）。

## 主要文件

| 文件 | 内容 |
| --- | --- |
| `src/index.ts` | 正式工厂、来源身份核验 |
| `src/host.ts` | `createHost(origin, credentials, transport)`：把模型适配器、网页适配器和证据仓库装到一起 |
| `src/model.ts` | Chat Completions 适配器：请求体、SSE 解析、能力说明 |
| `src/model-presets.ts` | `DEEPSEEK_SAMPLE`。不含 Node API，前端连接面板直接导入 |
| `src/webpage.ts`、`src/blocks.ts` | `read_webpage` 适配器；正文提取（jsdom + Readability）；转成标题、段落、代码、列表四种文字块 |
| `src/network.ts` | 出站传输：地址检查、固定 IP 连接、跳转、解压、体积上限 |
| `src/network-address.ts`、`src/public-dns.ts` | 公网地址判定；代理 Fake-IP 时改用 HTTPS 公共 DNS |
| `src/call.ts` | 一次调用的记录生命周期、超时信号 |
| `src/evidence.ts` | 证据仓库：调用记录和内容，按会话隔离，只在内存里 |
| `src/redaction.ts`、`src/errors.ts`、`src/schema.ts` | 脱敏；错误分类；工具参数的 JSON Schema 检查 |
| `src/credential-access.ts` | `TransportCredentials` 接口，实现在 `apps/server/credentials` |
| `scripts/check-public-webpage.ts` | 手动检查脚本：真的去读一次 Python 教程页，把结果写到 `docs/work-products/` 下。这个目录已删除，脚本按现状跑不通 |

## 依赖谁、被谁依赖

- 依赖：`@agent-learning/contracts`、`zod`；第三方库 `undici`、`ipaddr.js`、`jsdom`、`@mozilla/readability`；Node 内置模块（见最后一节）。`src/` 不依赖其他 `packages/*`。
- 被依赖：
  - `apps/server`：`src/production.ts`、`application.ts`、`canvas/service.ts`、`real-call-budget.ts`；`credentials/index.ts` 实现 `TransportCredentials`，并用到 `createRedactor` 和错误工具。
  - `apps/web/src/credentials/connection-controller.ts`：只导入 `model-presets`。
  - `scripts/` 下的容量测算脚本：直接导入 `network`、`webpage`、`call`、`errors`。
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
- 流没有给出结束原因就断了，记为 `incomplete`，不补全。用量字段缺哪项，哪项就是 `null`。
- 服务报错只映射成固定的几类（`providerFailure`）：401 密钥、402 或余额不足、型号不存在、403、404、429、5xx。不透传服务商的原始报错文字。

### 网页读取（`src/webpage.ts`、`src/network.ts`）

- 工具名 `read_webpage`，版本 `1.0.0`，参数只有 `{ url }`。先按学习者写的工具声明检查参数，再按固定参数检查。
- 只允许不带用户名密码、不带端口号的 `http` / `https` 地址（也就是 80 和 443）。
- 解析出的每个地址都必须是公网单播地址，公网和内网混在一起也整批拒绝；每次跳转重新检查。连接固定到检查过的那个 IP，连上后再核对对端地址。不读代理配置。
- 系统 DNS 返回 `198.18.0.0/15`（代理 Fake-IP）时，改用 HTTPS 公共 DNS 重新解析：先 Cloudflare（`1.1.1.1`），不行再 Google（`8.8.8.8`）；每家最多等 4 秒，响应最多 64 KiB。公共 DNS 返回受限地址时直接拒绝，不换另一家再试。
- 最多 5 次跳转；下载和解压后各 2 MiB；支持 `gzip`、`deflate`、`br`。超限就失败，不返回截断的正文。
- 只读静态 HTML，不运行页面脚本。HTTP 错误、不是 HTML、没有正文、需要 JavaScript、没有标题、解析失败，各有明确的错误码。

### 调用证据、摘要与超时（`src/call.ts`、`src/evidence.ts`）

- 每次调用一条 `CallRecord`，状态四种：`rejected`（没发出去）、`sent`、`completed`、`incomplete`（发出后出错或中断）。只有传输层真的开始发送才算 `sent`。
- 请求和结果先脱敏，再存进证据仓库，返回 `ContentRef`。**摘要是对脱敏后 `JSON.stringify` 结果的 UTF-8 字节求 SHA-256**，同时记字节数；在 `createCall` 里同步算好。判分按同样的算法复核，所以算法和输入一个字节都不能变。
- 网页的 `contentDigest` 是 `JSON.stringify({ title, textContent, blocks })` 的 SHA-256。
- 运行已经中止、请求又没发出去的迟到记录，不进入权威调用集合，只走诊断回调。
- `evidence.disposeSession(sessionId)` 不可逆：删掉这个会话的记录和内容，之后迟到的写入一律丢弃。仓库没有导入或上传的入口。
- 模型和工具各按这次运行的 `modelTimeoutMs`、`toolTimeoutMs` 计时，超时报 `EXTERNAL_TIMEOUT`。应用自己的 `AbortSignal` 带的结构化取消原因原样保留；不是本包抛出的其他异常统一归为 `NETWORK_INTERRUPTED`。

## 测试

- 位置：`packages/integrations/tests/`。只跑这个包：`corepack pnpm exec vitest run packages/integrations`。
- 测试都用注入的 DNS 和发送函数，不发真实请求。`tests/fixtures.ts` 用 `apps/server/credentials` 的凭据库搭测试台。
- **现在会失败**的两个文件，原因都是读取 `docs/work-products/` 下已不在仓库里的 JSON 夹具：`tests/context-sizing.test.ts`（读 `level-04-build-loop/n01/` 下保存的网页提取结果和容量数据）、`tests/level05-context-sizing.test.ts`（读 `level-05-session-control/n01/` 下的 `measurement.json` 等）。它们还导入了 `scripts/` 下的两个容量测算模块。处理办法见[实施计划](../../docs/plans/browser-only/implementation-plan.md)第 10 节。

## 纯网页版迁移要改的地方

依据[实施计划](../../docs/plans/browser-only/implementation-plan.md)第 2.2 节、第 3 节和阶段 1。

- **现成的接缝**：模型适配器只依赖 `PublicTransport`（只有 `open(request)` 一个方法）和 `TransportCredentials`，由 `createHost` 装配。提供一个 fetch 版的 `PublicTransport`，再在浏览器里实现一个 `TransportCredentials`（现在的实现在 `apps/server/credentials`），就能接上。fetch 版要做到：模型请求禁止跳转、保留响应体字节上限、把网络错误和 CORS 错误映射成现有错误码。
- **整体替换**：
  - `src/network.ts`：`node:dns/promises`、`node:stream`、`node:stream/promises`、`node:zlib`、`undici`、`ipaddr.js`，以及多处 `Buffer`。`src/network-address.ts`（`ipaddr.js`）和 `src/public-dns.ts`（`Buffer.concat`）里的 DNS、IP 代码随之去掉。
  - `src/webpage.ts`：`jsdom`、`@mozilla/readability`、`node:module` 的 `createRequire`、`Buffer.from`、`createHash` 两处。网页工具改为读取课程网页库的快照，再填上 `requestedUrl`、`callId`、`fetchedAt`；没有快照的网址返回可恢复的网页错误。jsdom 和 Readability 只留在构建快照的脚本里。
- **逐处替换**：`src/evidence.ts` 的 `createHash`、`randomUUID`、`Buffer.from`（摘要改用 `contracts` 里自带的同步 SHA-256，输入逐字节不变）；`src/call.ts` 的 `randomUUID` 和 `timer.unref()`（改成先判断再调用）。
- **`src/model.ts` 里一处不显眼的 Node 用法**：读错误响应体时写的是 `readBytes(...).toString('utf8')`，依赖 `network.ts` 返回 `Buffer`。
- `verifyRealSessionSources` 属于防伪。计划保留的是"真实运行标 `real`、体验模式标 `test`"这条语义；体验模式的回放适配器按调用顺序返回录好的 `ModelResponse`。
- 预设之外的服务能否使用，还取决于它是否开放跨域；连接面板只列验证过的服务商。
- **测试**：`fixtures.ts`、`session-tracking.test.ts`、`source-auth.test.ts` 导入了 `apps/server/credentials`；`network.test.ts`、`fault-classification.test.ts` 用了 `node:zlib`，前者还用了 `node:net`。DNS、固定 IP 相关的用例随代码一起处理。
