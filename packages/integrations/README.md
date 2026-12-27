# integrations：模型服务和网页读取的接入

出站代码在 `src/`，在浏览器里跑：模型请求走 fetch，网页工具读课程网页库的快照。`node/` 只能在 Node 里跑，只用来生成课程网页库的快照：联网抓网页、提取正文，或者把自己写的虚构资料转成快照。术语见 [CONTEXT.md](../../CONTEXT.md)，接入范围的决定见 [ADR 0002](../../docs/adr/0002-bounded-external-integrations.md)，选型调研见[模型服务候选核查](../../docs/research/level-01-model-providers.md)和[网页读取工具候选核查](../../docs/research/level-03-webpage-reading.md)。

## 它做什么

- 把一次模型调用变成一条流式请求，把返回的流拼成完整的 `ModelResponse`。接口有两种：OpenAI 用 Responses，其余用 Chat Completions。
- 提供两个工具。`read_webpage`：给出网页的标题和正文，内容来自课程网页库的快照。`read_skill`（第七关起用）：按名称读一份 Skill 的正文，读的是这次运行开始时存下的可用列表，不上网。`remember`、`revise`、`forget`（第八关起用）：把站长亲口交代的工作习惯记进记忆、改一条、划一条，改的是浏览器里那一份，不上网。`list_files`、`read_file`、`run_tests`、`edit_file`、`delete_file`（第九关起用）：看、改派件程序，跑它的测试。改的是浏览器里那一份，测试在另一个来源的沙箱里跑，都不上网。
- 管住出站请求：只允许公网 https 地址，限制跳转、体积和等待时间；页面不允许连的地址不发。
- 给每次调用留下调用记录和内容摘要，供判分读取。
- 在内容进入记录、事件和报错之前，把密钥抹掉。
- 区分来源：正式入口产出的记录标 `real`，测试入口注入的传输永远标 `test`。

## 对外入口

### `src/index.ts`

- `createRealIntegrations(credentials, { webpageLibraryUrl?, endpointAllowed? })`：正式工厂，返回 `IntegrationHost`。模型请求走 fetch，`read_webpage` 读 `webpageLibraryUrl` 这个目录下的快照；不填时网页库是空的。`endpointAllowed` 说明页面现在能不能连某个地址，不能连的在发出之前就报 `ENDPOINT_NOT_ALLOWED`。不能注入网络、来源或模型替身。
- `IntegrationHost`：`forRun(sessionId, authorizations, resources?)` 返回这次运行用的 `{ model, tools, authorize }`。`resources.skills` 是这次运行的可用列表，用 Skill 的关卡才给；不给的时候 `read_skill` 报 `SKILLS_UNAVAILABLE`。`resources.memory` 是这次运行用的记忆（带着站长这次的消息），不给的时候三个记忆工具报 `MEMORY_UNAVAILABLE`。`resources.project` 是这次运行用的派件程序（读、改、跑测试），不给的时候五个项目工具报 `PROJECT_UNAVAILABLE`。`evidence` 提供 `forSession`、`getContent`、`disposeSession`。
- `verifyRealSessionSources({ sessionId, model, tools, evidenceSource })`：核对这几个对象确实出自同一个正式工厂、同一个会话。只比对象身份，不发请求。
- `trackIntegrationSessionSources(input, begin, end)`：给适配器包一层"调用开始 / 结束"的回调，不改变调用结果。
- `describeChatBinding(binding)`：纯检查，说明这个连接已知支持哪些能力，不调用模型。
- `serializeModelRequestBody(binding, request)`：生成请求体，适配器和容量测算共用。
- 网页库：`WebpageSnapshotSchema`、`WebpageLibraryIndexSchema`、`snapshotKey` 和类型 `WebpageLibrary`、`WebpageSnapshot`、`WebpageSource`。
- 常量和类型：`DEEPSEEK_SAMPLE`、`READ_WEBPAGE_DECLARATION`、`READ_WEBPAGE_VERSION`、`IntegrationFault`、`TransportCredentials`、`EvidenceReader`、`PublicTransport`、`PublicRequest`、`PublicResponse`。

### `testing/index.ts`（只能在 Node 里用）

- `createTestIntegrations(credentials, { dispatch })`：来源永远是 `test` 的 host。请求由测试给的"假线路" `dispatch` 回答；传输层用的是正式那一份 `createFetchTransport`，只把 `fetch` 换掉。网页工具经假线路取 HTML，再用 jsdom 提取正文。
- `wireFetch(dispatch)`：把假线路包成 fetch 的样子。类型 `WireRequest`、`WireResponse`、`Dispatcher`。

## 主要文件

| 文件 | 内容 |
| --- | --- |
| `src/index.ts` | 正式工厂；转出对外的常量和类型 |
| `src/real-host.ts` | "正式来源"登记处：`registerRealHost`、`verifyRealSessionSources`、`trackIntegrationSessionSources`。只有 `src/index.ts` 可以导入它，边界检查会拦 |
| `src/host.ts` | `createHost(origin, credentials, transport, webpages)`：把模型适配器、网页适配器和证据仓库装到一起。`transport` 发模型请求，`webpages` 决定网页正文从哪来 |
| `src/model.ts` | 模型适配器的外壳（检查、取 key、发请求、读流、留记录）和 Chat Completions 接口；能力说明 |
| `src/responses.ts` | OpenAI 的 Responses 接口：请求体、事件、把原始输出传回去 |
| `src/reply.ts` | 把分片拼成一条回复：脱敏、发事件、拼工具请求。两种接口共用 |
| `src/thinking.ts` | 思考模式：各家的开关写法、思考怎么传回去、从正文里分出 `<think>` |
| `src/model-presets.ts` | `DEEPSEEK_SAMPLE`；`VERIFIED_MODEL_SERVICES`：用真实 key 试过的模型服务；`COMMON_MODEL_SERVICES`：常用的模型服务。连接面板的“模型服务”下拉框按这两份列出。`DEFAULT_MODEL_ORIGINS`：两者合起来的来源，页面默认只允许连它们。前端直接导入 |
| `src/replay.ts` | 演示用的回放宿主，来源为 `test`，模型请求不出网。没有从包的入口导出，只有 `apps/web/src/demo/` 直接导入 |
| `src/transport.ts` | 传输层的公共部分：`PublicRequest`、`PublicResponse`、`PublicTransport`、地址检查 `normalizePublicUrl`、`header`、`readBytes`、`decodeUtf8` |
| `src/fetch-transport.ts` | `createFetchTransport(fetchImpl?, allowed?)`：用 fetch 发请求的传输层 |
| `src/webpage.ts` | `read_webpage` 适配器：检查参数、记录证据、脱敏、算内容摘要。正文来自注入的 `WebpageSource` |
| `src/memory.ts` | `remember`、`revise`、`forget` 适配器：`MEMORY_TOOL_DECLARATIONS`（三个工具的“填入示例”）、`MEMORY_TOOL_VERSION`、`createMemoryAdapter`。检查参数、核对原话、拦像密码的、记录证据、脱敏 |
| `src/project.ts` | 五个项目工具的适配器：`PROJECT_TOOL_DECLARATIONS`（“填入示例”）、`PROJECT_TOOL_VERSION`、`createProjectAdapter`。检查参数、平台边界（只能碰项目里的文件）、记录证据、脱敏。权限策略还没接上 |
| `src/skill.ts` | `read_skill` 适配器：`READ_SKILL_DECLARATION`、`READ_SKILL_VERSION`、`skillDigest`。检查参数、记录证据、脱敏、算内容摘要，和网页适配器一样。正文来自 `forRun` 给的可用列表 |
| `src/webpage-library.ts` | 课程网页库：快照和索引的结构、`createSnapshotWebpageSource`（读快照）、`createHttpWebpageLibrary`（从一个目录取快照文件） |
| `src/blocks.ts` | 把提取出的正文转成标题、段落、代码、列表四种文字块，以及由文字块得到正文。只用 DOM 接口 |
| `src/network-address.ts` | 公网地址判定（`ipaddr.js`，纯 JS） |
| `src/call.ts` | 一次调用的记录生命周期、超时信号 |
| `src/evidence.ts` | 证据仓库：调用记录和内容，按会话隔离，只在内存里 |
| `src/redaction.ts`、`src/errors.ts`、`src/schema.ts` | 脱敏；错误分类；工具参数的 JSON Schema 检查 |
| `src/credential-access.ts` | `TransportCredentials` 接口。实现在 `apps/web/src/local-backend/credential-vault.ts` |
| `node/webpage.ts` | `extractWebpage`（jsdom + Readability 提取正文）和 `createLiveWebpageSource`（联网读一个网页） |
| `node/library-build.ts` | `buildWebpageLibrary`：联网读取一组网页，整理成快照和索引 |
| `node/library-original.ts` | `buildOriginalLibrary`：把虚构资料的 Markdown 转成快照和索引，不联网。`parseMaterial`：只认标题、段落、列表和代码围栏，别的写法报错 |
| `node/library-write.ts` | `writeWebpageLibrary`：把快照写进网页库目录。两个生成脚本共用，各自只动自己那一类 |

## 依赖谁、被谁依赖

- `src/` 依赖：`@agent-learning/contracts`、`zod`、`ipaddr.js`。不用 Node 内置模块，不依赖其他 `packages/*`。`scripts/check-boundaries.mjs` 和 ESLint 会检查（`pnpm lint`）。
- `node/` 另外依赖 `jsdom`、`@mozilla/readability`，都是开发依赖，不进页面。
- 被依赖：
  - `apps/web/src/local-backend/`：正式工厂、来源核对、脱敏和错误工具。
  - `apps/web/src`：`model-presets`（连接面板、连接控制器、允许连哪些地址）；`src/demo/` 用 `replay`。
  - `scripts/build-webpage-library.ts`：`node/library-build`、`node/library-write`。`scripts/build-original-webpages.ts`：`node/library-original`、`node/library-write`。`scripts/level04-context-sizing.ts`：请求体的大小。
  - `testing/` 入口：`tests/fixtures/`、`apps/web/tests` 和其他包的测试。

## 关键规则与上限

### 模型服务（`src/model.ts`）

- **两种接口，都是流式的。** `https://api.openai.com` 走 Responses，地址后面补 `/responses`；其余走 Chat Completions，补 `/chat/completions`。已经写全的不重复补。
- Chat Completions 的请求固定带 `stream: true`、`stream_options.include_usage: true`、`max_tokens`（小米 MiMo 换成 `max_completion_tokens`）。
- 一次调用只发一条 POST，不重试，不跟随跳转。**只有一个例外**：没有验证过组织的 OpenAI 账号要不到思考摘要，请求会被 400 拒绝，没有执行，也不收费。这时去掉摘要再发一次，记录还是一条。
- **Responses 接口**（`src/responses.ts`）：
  - 为什么要它：GPT-5.4 起，Chat Completions 上开着思考就不能用工具。
  - `store: false`，不让 OpenAI 存对话，每次把整段对话带上。工具写 `strict: false`，不然接口会自己改参数说明。
  - 这次回复的原始输出存在消息的 `output_items` 里，思考是加密的。以后按原来的顺序整组传回去：思考和后面的工具请求要成对，少一半会报错。
  - 消息被改过、加密内容被脱敏动过、写到一半被截断，就不用原始输出，按文字和工具请求重新写。从别的服务换过来的消息也这样，不带别家的思考。
  - 中途说明（`phase: commentary`）不是回答，和思考放在一起显示。
  - `output_items`、`reasoning_tokens` 只发给这个接口，也不算进“发给模型的内容”的字数上限。
- **不拦没试过的服务。** `describeChatBinding` 里，用真实 key 试过的“地址 + 型号”标 `known`，其余标 `unknown`，两种都能带工具、要求 JSON。只有 `unsupported` 才会在发出前拒绝，现在没有谁标它。能不能用，由服务商的回复说了算。
- **思考模式**（`src/thinking.ts`，依据见[各家的思考模式](../../docs/research/thinking-mode.md)）：
  - 学习者没选就什么都不发，按服务商的默认来。选了思考模式，按这家的写法发开关；选了强度，发 `reasoning_effort`。关了思考就不发强度。
  - 思考放在 `reasoning_content`、`reasoning` 还是 `reasoning_details` 里，收到哪个就存哪个，和正文分开，事件种类是 `reasoning`。写在正文开头的 `<think>…</think>` 也分出来，存成 `reasoning`。
  - 以后每条模型消息都带着原来的思考传回去（`chatMessages`）。DeepSeek 要求条条都有，缺的补空；Gemini 不收，去掉；关了思考也去掉。
  - 工具请求上的 `extra_content`（Gemini 的签名）原样存、原样传回。
  - 思考 token 写在 `usage.reasoningTokens`，服务商没给就没有这一项。
- **工具请求的分片写法放得宽**：可以没有 `index`，可以每一片都重复完整的编号和名称，空字段当作没写。
- 密钥只发往绑定的 HTTPS 来源，地址里不能带查询参数。
- 单次回复上限和消息总长超过这次运行的上限时，发出前就报 `MODEL_REQUEST_LIMIT`，不裁剪。
- **一次模型回复最多接收 64 MiB**（`src/model.ts` 的 `MODEL_STREAM_BYTES`），数的是整条流，超过就报 `DOWNLOAD_LIMIT`。DeepSeek 每个 token 的分片约 287 字节，写满 131072 个 token 约 38 MB，思考也算在内。它和运行上限里的 `maxDownloadBytes`、`maxDecodedBytes` 无关：那两项是读取网页的大小（2 MiB）。
- 流没有给出结束原因就断了，记为 `incomplete`，不补全。用量字段缺哪项，哪项就是 `null`。
- 服务报错只映射成固定的几类（`providerFailure`）：401 密钥、402 或余额不足、型号不存在、403、404、429、5xx。不透传服务商的原始报错文字。
- **太长了会说清楚改哪里**（`lengthComplaint`）：报 `MODEL_OUTPUT_CAP`（单次回复上限超过型号的能力）或 `MODEL_CONTEXT_FULL`（对话装不下）。各家错误码不统一，所以要看参数名和原文里的说法，看完就丢。

### 默认名单

页面不用学习者确认就能连的地址，写在 `src/model-presets.ts`。

**用真实 key 试过工具调用**：DeepSeek（`https://api.deepseek.com`，`deepseek-flash`）和 Command Code（`https://api.commandcode.ai/provider/v1`，`deepseek/deepseek-v4.1-flash`）。试的时候都关着思考，**开着思考还没有用真实 key 试过**。

**还没试过**，每一关都能选：

| 服务 | 服务地址 | 国际版地址 |
| --- | --- | --- |
| Kimi | `https://api.moonshot.cn/v1` | `https://api.moonshot.ai/v1` |
| 阿里云百炼 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `https://dashscope-intl.aliyuncs.com/compatible-mode/v1` |
| 硅基流动 | `https://api.siliconflow.cn/v1` | `https://api.siliconflow.com/v1` |
| MiniMax | `https://api.minimax.cn/v1` | `https://api.minimax.io/v1` |
| 百度千帆 | `https://qianfan.baidubce.com/v2` | |
| 阶跃星辰 | `https://api.stepfun.com/v1` | |
| 魔搭 ModelScope | `https://api-inference.modelscope.cn/v1` | |
| 小米 MiMo | `https://api.xiaomimimo.com/v1` | |
| OpenAI | `https://api.openai.com/v1` | |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | |
| OpenRouter | `https://openrouter.ai/api/v1` | |
| xAI | `https://api.x.ai/v1` | |
| Groq | `https://api.groq.com/openai/v1` | |
| Together AI | `https://api.together.ai/v1` | |
| Fireworks AI | `https://api.fireworks.ai/inference/v1` | |

2026-12-15 查过：地址和各家官方文档一致；在 Edge 里用无效的 key 调用，网页都能读到服务的报错。**没有用真实 key 跑过**，所以成功的回复能不能读、格式对不对，还不知道。

- 百炼的文档现在推荐每个工作空间自己的地址（`https://{WorkspaceId}.cn-beijing.maas.aliyuncs.com/compatible-mode/v1`），这里是仍然可用的旧地址。用自己的地址要点一次"信任"。
- 有几家的文档没有写 `stream_options`：硅基流动、阶跃星辰、魔搭、小米 MiMo、OpenRouter、Together AI。

同一天查过、没有加进来的：

| 服务 | 原因 |
| --- | --- |
| 智谱（含国际版 Z.ai）、腾讯混元、Anthropic、NVIDIA | 跨域预检不通过，网页调用不了 |
| 火山方舟、Cerebras | 预检通过，但 key 无效时的回复不带跨域头，网页读不到。真实 key 的回复没有试过 |
| Mistral | 接口定义里没有 `stream_options`，也不收多余的参数，我们的请求会被拒绝 |

### 读 Skill（`src/skill.ts`）

- 工具名 `read_skill`，版本 `1.0.0`，参数只有 `{ name }`。先按学习者写的工具声明检查参数，再按固定参数检查。名称两头的空白不算。
- 读的是 `forRun` 时拿到的可用列表，拿到就复制一份。之后列表怎么改，这次运行读到的都是原来的。
- 名称不在列表里：`SKILL_NOT_FOUND`，回话里列出可用的名称。存着的正文是空的或超过 3 000 字：`SKILL_UNREADABLE`。这两种是能改的错误，回传给模型，运行继续。
- 重复读同一份，每次都返回正文，每次各有一条调用记录，都算一次工具调用。
- 结果里有名称、用途、正文、内容摘要（名称、用途、正文一起算）和调用编号。回传给模型的只有名称和正文。
- `host.ts` 按绑定里的工具名分路：`read_skill` 走这里，三个记忆工具走 `memory.ts`，五个项目工具走 `project.ts`，其余走网页适配器。

### 记忆的三个工具（`src/memory.ts`）

- 工具名 `remember`（参数 `content`、`quote`）、`revise`（`id`、`content`、`quote`）、`forget`（`id`、`quote`），版本都是 `1.0.0`。先按学习者写的工具声明检查参数，再按固定参数检查。
- 先拦像密码或 key 的内容和原话，免得回话把它念出来；再看原话长度；再核对原话是不是这次运行站长那条消息里连着的一段（不看空格和标点）。对不上：`MEMORY_NOT_QUOTED`。
- 怎么记、怎么改、满了、编号不对、重复，都照 `contracts` 的 `applyMemoryAction` 算。来源记着这次的对话、运行、原话和时间。
- 存不进浏览器：`MEMORY_STORAGE`，“没存上：浏览器拒绝了写入。”。存进去以后不再看超时，存上了就照实说存上了。
- `host.ts` 按工具名分路：这三个走这里。

### 派件程序的五个工具（`src/project.ts`）

- 工具名 `list_files`、`read_file`（参数 `path`）、`run_tests`、`edit_file`（`path`、`old_text`、`new_text`）、`delete_file`（`path`），版本都是 `1.0.0`。先按学习者写的工具声明检查参数，再按固定参数检查。没有参数的两个，参数写成空字符串也当 `{}`。
- 平台边界：路径先规范化（去掉 `./`、多余的斜杠），以 `/`、`\`、`~`、盘符开头，或者 `..` 走出了项目，都报 `OUTSIDE_PROJECT`，“被平台边界拒绝：…在项目外面，只能碰项目里的文件。”。它不靠权限策略，门禁接上以前也照样挡。
- 读、改都照 `contracts` 的 `project.ts` 算：`read_file` 带行号、最多 200 行；`edit_file` 把唯一的一段换掉，找不到报 `TEXT_NOT_FOUND`，出现不止一次报 `TEXT_NOT_UNIQUE`；没有这个文件报 `FILE_NOT_FOUND`。`old_text` 是空的、和 `new_text` 一样：参数不对。
- `run_tests` 把现在的程序交给 `resources.project.runTests`（页面里是测试沙箱）。超时报 `TESTS_TIMEOUT`，沙箱出问题报 `TESTS_UNAVAILABLE`；运行停下或工具超时就不再等沙箱。测试输出超过 2 000 字，留头尾，中间截掉。
- 存不进浏览器：`PROJECT_STORAGE`，“没存上：浏览器拒绝了写入。”。改进去以后不再看超时，改上了就照实说改上了。
- 结果回传给模型时只有那一段话（`contracts` 的 `projectToolResult`）。除了 `PROJECT_UNAVAILABLE`，错误都回传给模型，运行继续。
- 第一次跑测试要先在沙箱里加载 Python，可能比现在的工具等待时间（30 秒）长。第九关接上时要调大这一关的工具等待时间。

### 网页读取：两种来源共用的规则（`src/webpage.ts`）

- 工具名 `read_webpage`，版本 `1.0.0`，参数只有 `{ url }`。先按学习者写的工具声明检查参数，再按固定参数检查。
- 只允许不带用户名密码、不带端口号的 `http` / `https` 地址（也就是 80 和 443）；地址写成 IP 时必须是公网单播地址。
- 结果先脱敏，再重算 `contentDigest`。

### 课程网页库（`src/webpage-library.ts`）

- 快照文件放在 `apps/web/public/webpage-library/`：一个 `index.json` 登记网址和文件名，每个网址一个 JSON 文件。课程用到哪些网址，列在 `packages/levels/src/course-webpages.ts`。
- 取文件时，3 秒没拿到就另发一次，最多 7 次，谁先到用谁；线断了隔 1 秒再发。连接有时会卡住不动，干等只会等到工具超时（30 秒）。服务器明确说没有这个文件，就不再试。
- 生成真实网页的快照：`corepack pnpm webpage-library:build`。它联网读取列表里的每个网页，用 jsdom 和 Readability 提取正文（`node/webpage.ts`）。全部成功才写文件。前五关换成驿站主线以后，列表是空的，现在没有真实网页的快照；以后再加真实网页时，要在能访问那些站点的机器上运行。
- 生成虚构资料的快照：`corepack pnpm exec tsx scripts/build-original-webpages.ts`，不联网。原文在 `packages/levels/materials/`，网址用保留域名 `.example`。现在有第六关的三份和驿站资料柜的五份（第 3–5 关读）。
- 两个脚本写同一个目录，但各管各的：只删改自己那一类快照，另一类一个字节都不动，索引合在一起。目录里有认不出的快照，或者两类重名，就什么都不写。
- 快照按规范化后的网址查找：去掉 `#` 后面的部分，其余原样。
- 读取时填上这次调用的 `requestedUrl`、`callId`、`fetchedAt`，并核对快照的内容摘要。
- 库里没有这个网址：返回 `WEBPAGE_HTTP_ERROR`（来源 `environment`）。它在工具循环里属于可恢复的错误，模型能看到并换一个网址，运行不中断。
- 快照的摘要对不上：`WEBPAGE_PARSE_FAILED`。网页库本身读不到（比如断网）：`NETWORK_INTERRUPTED`。
- 快照的 `source` 有三种：`live` 是从真实网页提取的；`original` 是课程自己写的虚构资料；`placeholder` 是手写的占位内容，现在没有在用。`packages/levels/tests/course-webpages.test.ts` 要求正式目录里的快照和两张网址列表一一对应，类别正确，摘要对得上。

### 传输层（`src/fetch-transport.ts`）

- 模型请求禁止跳转（`redirect: 'error'`）。不带 Cookie，不用缓存，不带来源页地址。
- 响应体边读边数字节，超过上限报 `DOWNLOAD_LIMIT`。浏览器已经解压，所以下载上限和解压后上限按同一个数算。
- 不做 DNS、固定 IP 和解压：这三件事浏览器自己做，网页代码管不了。跟随跳转时只知道最后到了哪个地址。
- 页面不允许连的地址，请求发出之前就报 `ENDPOINT_NOT_ALLOWED`。真正拦住它的是页面的 CSP（`apps/web/src/local-backend/endpoint-policy.ts`），这里只是为了给出看得懂的原因。
- 断网、CORS 拒绝、被禁止的跳转，浏览器都只给 `TypeError`，统一映射成 `NETWORK_INTERRUPTED`；响应体读到一半断了是 `BODY_INTERRUPTED`。
- 调用 `fetch` 之后就把这次调用记为 `sent`。浏览器不告诉网页请求是哪一刻发出去的。

### 联网读取网页（`node/webpage.ts`，生成快照时用）

- 下载上限 2 MiB，超限就失败，不返回截断的正文。
- 只读静态 HTML，不运行页面脚本。HTTP 错误、不是 HTML、没有正文、需要 JavaScript、没有标题、解析失败，各有明确的错误码。

### 调用证据、摘要与超时（`src/call.ts`、`src/evidence.ts`）

- 每次调用一条 `CallRecord`，状态四种：`rejected`（没发出去）、`sent`、`completed`、`incomplete`（发出后出错或中断）。调用 `fetch` 之后就算 `sent`。
- 请求和结果先脱敏，再存进证据仓库，返回 `ContentRef`。**摘要是对脱敏后 `JSON.stringify` 结果的 UTF-8 字节求 SHA-256**，同时记字节数；在 `createCall` 里同步算好。判分按同样的算法复核，所以算法和输入一个字节都不能变。
- 网页的 `contentDigest` 是 `JSON.stringify({ title, textContent, blocks })` 的 SHA-256。
- 运行已经中止、请求又没发出去的迟到记录，不进入权威调用集合，只走诊断回调。
- `evidence.disposeSession(sessionId)` 不可逆：删掉这个会话的记录和内容，之后迟到的写入一律丢弃。仓库没有导入或上传的入口。
- 模型和工具各按这次运行的 `modelTimeoutMs`、`toolTimeoutMs` 计时，超时报 `EXTERNAL_TIMEOUT`。应用自己的 `AbortSignal` 带的结构化取消原因原样保留；不是本包抛出的其他异常统一归为 `NETWORK_INTERRUPTED`。

## 测试

- 位置：`packages/integrations/tests/`。只跑这个包：`corepack pnpm exec vitest run packages/integrations`。
- 测试都用假线路或假的 `fetch`，不发真实请求。`tests/fixtures.ts` 搭测试台，凭据库用 `apps/web/src/local-backend/credential-vault.ts`。
- `context-sizing.test.ts` 导入 `scripts/level04-context-sizing.ts`。

## 以后要知道的

- 用真实 key 试过一个服务以后，把它挪进 `src/model-presets.ts` 的 `VERIFIED_MODEL_SERVICES`，连接面板会把它列在“试过，能用”里。
- 新增一个常用服务，改 `COMMON_MODEL_SERVICES` 和上面的名单。加之前要查的三件事写在代码注释里，思考模式的写法加进 `src/thinking.ts`。服务商随时可能改跨域设置。
- 回放适配器按请求内容找回复，不是按第几次调用，做法见[实施计划](../../docs/plans/browser-only/implementation-plan.md) 9.11 节。
