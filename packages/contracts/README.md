# contracts：全项目共用的数据结构、接口和写死的上限

## 它做什么

- 规定模块之间传递的数据长什么样：方案、可执行程序、运行事件和报告、模型消息、判分结果、草稿、会话、画布。
- 每种数据有一个 Zod 校验器（`XxxSchema`）和同名的 TypeScript 类型（`Xxx`）。
- 规定模块之间的接口：能力注册表、运行服务、任务环境、判分、凭据、会话端口等。这里只有类型，实现在别的包。
- 集中存放版本号和上限常量。别的包从这里读，不自己另写一份。
- 带少量纯函数：消息的线上投影与字符计数、工具结果投影、上限组合。
- 不含业务流程，不发请求，不读写存储。术语见 [CONTEXT.md](../../CONTEXT.md)。

## 对外入口

- 导入方式：`import { ... } from '@agent-learning/contracts'`。别名在根目录 `tsconfig.json`、`vite.config.ts`、`vitest.config.ts` 里指向 `src/index.ts`。各包没有自己的 `package.json`。
- `src/index.ts` 把下表 21 个文件的导出全部转出，没有别的内容。
- `fixtures/index.ts`：测试用的样例数据（`fixtureSolution`、`fixtureProgram`、`fixturePreparedRun`、`fixtureRunReport`、`fixtureDraft`、`invalidFixtures` 等）。不经 `src/index.ts` 导出，测试用相对路径导入。

## 主要文件

| 文件 | 内容 |
| --- | --- |
| `src/common.ts` | `VERSIONS`、`IdSchema`、JSON 校验（`JsonValueSchema`、`NonSensitiveJsonSchema`）、`EndpointSchema`、`Diagnostic`、`DependencySnapshot`、JSON Schema 子集、`Result`、`checkExecutionVersion` |
| `src/model.ts` | 消息、工具声明与请求、模型和工具绑定、`ModelRequest` / `ModelResponse` / `ModelDelta`、`WebpageResult`、`ToolInvocation` / `ToolResult`、`CallRecord` |
| `src/solution.ts` | `InputRef`、`NodeSpec`、`FlowSpec`、`SolutionSpec`、`Program`、`SourceMap`、`LoopRegion`、`CompileResult`、`Predicate` |
| `src/runtime.ts` | `LimitSpec`、`PLATFORM_DEFAULTS`、`INITIAL_LEVEL_LIMITS`、`FixedInput`、`PreparedRun`、`RunStatus`、`RunEvent` / `DisplayEvent`、`RunReport`、`RunObservation`、`StepResult` |
| `src/capability.ts` | `CapabilityDefinition`、`CapabilityRegistration`、`CapabilityRegistry`、`CapabilityContext`、`ModelAdapter` / `ToolAdapter`、`RuntimeDependencies`、`RuntimeService`、`validateCapabilityRegistration` |
| `src/levels.ts` | `PUBLIC_LEVEL_IDS`、`EvaluationRuleSchema`、`BuildRules`、`LevelManifest`、`CourseManifest`、`TeachingContent`、`CasePlan`、`ExecutionProfile` |
| `src/evaluation.ts` | `EvidenceBundle`、`Judgement`、评测槽位与报告、`TaskAttemptResult`；`TaskEnvironment`、`TaskAttemptRunner`、`Judge`、`EvaluationService` 接口 |
| `src/workspace.ts` | `DraftSolution`、`Draft`、`EditorState`、`CompletionSnapshot`、`Progress`、`WorkspaceStore` 接口 |
| `src/credentials.ts` | `SecureEndpointSchema`、`CredentialFile`、`CredentialBindingStatus`、`CredentialService` / `CredentialResolver` 接口 |
| `src/api.ts` | `API_PREFIX`（`/api/v1`）、`API_ROUTES`、请求和响应结构、`ApiClient` 接口 |
| `src/tool-loop.ts` | `TOOL_LOOP_BOUNDS`、`TOOL_LOOP_FIXED_LIMITS`、`toolLoopLimits`、`toolFailureDisposition`、`projectToolResult` |
| `src/session.ts` | 第五关会话：`SESSION_CONTROL_BOUNDS`、`SESSION_CONTROL_CAPACITY`、`sessionControlLimits`、会话输入、存盘点、存档、`SessionPort`、会话路由和请求结构、交付结构 |
| `src/canvas.ts` | 第 1–4 关画布：`CanvasGraph`、`CanvasEditorState`、`TeachingComponent`、`MethodRevision`、`RunReceipt`、`CanvasCompletion`、`CanvasDraft`、`CanvasSourceMap`、`ExecutionEvidence` |
| `src/output-budget.ts` | 输出 token 预算：`NEW_MODEL_OUTPUT_TOKENS`、新旧预算策略 id、`canvasOutputBudget` |
| `src/wire-messages.ts` | `toWireMessages`、`serializeWireMessages`、`measureContextCodePoints` |
| `src/connection-target.ts` | `ConnectionScope`、`ConnectionTarget` |
| `src/canvas-protocol.ts` | 画布接口的请求和响应结构（`CanvasCompileRequest`、`CanvasStartRequest`、`CanvasEvaluateRequest`、`CanvasProgress`、`CanvasEvaluationResponse` 等）和 `CanvasFault`。阶段 1 从 `apps/server/src/canvas/protocol.ts` 搬来 |
| `src/session-archive.ts` | 第五关存档里的内容结构（`ArchivedCallSchema`、`ArchivedGroupSchema`、`ArchivedRequestSchema`、`ArchivedReportSchema`、`AuthenticatedSessionScopeSchema`）和交付检查服务接口 `SessionSubmissionService`。阶段 1 从 `apps/server/src/agent-sessions/` 搬来 |
| `src/registration.ts` | `ApplicationRegistration`、`AuthoringBoundary`、`RetainedAttempt`：课程包向后端登记目录、环境和判分器的接口。只有类型。阶段 1 从 `apps/server/src/registration.ts` 搬来 |
| `src/sha256.ts` | 同步 SHA-256：`sha256Hex`、`sha256Bytes`。不依赖任何库，浏览器和 Node 结果一致 |
| `src/platform.ts` | `utf8Bytes`、`utf8ByteLength`、`unrefTimer`：代替 `Buffer` 和计时器的 `.unref()` |

## 依赖谁、被谁依赖

- 只依赖 `zod`。`src/` 里只允许导入 `zod` 和 `./` 开头的本包文件，由 `scripts/check-boundaries.mjs` 检查（`pnpm lint` 会跑）。
- 其余七个包、`apps/web`、`apps/server` 都依赖它。
- `fixtures/` 被 `packages/authoring`、`packages/levels`、`packages/runtime`、`apps/web`、`apps/server` 的测试使用。

## 关键规则与上限

- **版本号**（`common.ts:3`）：`VERSIONS.product` 是 `'0.4.0'`，`course` 是 `'1.2.0'`，其余都是 `'1.0.0'`。`CourseManifestSchema` 要求 `productVersion` 等于 `VERSIONS.product`，改产品版本号要改这里。另有 `TOOL_LOOP_VERSION = '1.1.0'`、`SESSION_CONTROL_VERSION = '1.0.0'`、`CANVAS_VERSION = '2.0.0'`。
- **标识符**（`common.ts:5`）：1–160 个字符，字母或数字开头，只能含字母、数字和 `. _ : / -`。
- **敏感字段**（`common.ts:35`）：`NonSensitiveJsonSchema` 拒绝名为 `apiKey`、`secret`、`password`、`authorization`、各类 `token`、`cookie` 的键。方案、配置、事件、报告都过这道检查。
- **`__proto__`**：`JsonInputGuardSchema` 拒绝对象自身带 `__proto__` 键。
- **服务地址**（`common.ts:49`）：只接受 HTTP 80 / HTTPS 443，不能带用户名、查询串、片段。带密钥的连接（`SecureEndpointSchema`）只接受 HTTPS。
- **单 Agent**：`SolutionSpecSchema` 和 `ProgramSchema` 的 `agents` 长度固定为 1（`solution.ts:16`、`:32`），角色只有 `'main'`（`solution.ts:15`），`BuildRulesSchema.maxAgents` 固定为 1（`levels.ts:21`）。
- **`LimitSpecSchema` 的顶**（`runtime.ts:7`）：`maxSteps` ≤ 256，`maxModelCalls` ≤ 16，`maxToolCalls` ≤ 16，`maxDurationMs` ≤ 600 000，`maxRedirects` ≤ 5。
- **`PLATFORM_DEFAULTS`**（`runtime.ts:15`）：每会话 1 个活动运行加 2 个排队，全局 2 个活动运行；事件缓冲 10 MiB；终态保留 30 分钟；每个评测槽位最多补跑 2 次。
- **`INITIAL_LEVEL_LIMITS`**（`runtime.ts:17`）：前三关的基础上限。模型调用 1 次；工具调用 0 次（`call-tools` 为 1 次）；时长 60 秒（`call-tools` 为 90 秒）；上下文 24 000 字符。
- **工具循环**（`tool-loop.ts:8`、`:10`）：每条回复最多 2 条工具请求，每次运行最多处理 4 条；模型调用可调范围 2–6，默认 4；时长 300 秒；上下文 197 632 字符；输入、系统提示、用户消息各 2 000 字符。
- **第五关会话**（`session.ts:20`、`:23`、`:24`）：模型调用 2–8，默认 6；待处理的补充和排队任务各最多 3 条；单条输入 2 000 字符；自动续跑最多 3 次；工具调用 4 次；时长 600 秒；上下文 290 816 字符；存档最大 64 MiB，分块最大 1 MiB、最多 64 块。
- **输出 token**（`output-budget.ts`）：现行 8 192；旧策略按关为 512 / 1 024 / 512 / 2 048，会话旧策略为 4 096。
- **评测规则**（`levels.ts:12`）：`EvaluationRuleSchema` 只接受 1 次过 1 次、5 次过 4 次两种。规则说明见 [评测设计](../../docs/evaluation.md)。
- **画布图**（`canvas.ts:13`）：最多 128 个节点、512 条连线。`TeachingComponent.minimumLevel` 的类型只有 1–4。
- **字符计数**：上限里的"字符"都按 Unicode 码点算。`measureContextCodePoints` 有两种算法：`'content'` 只加各消息正文，`'wireMessages'` 算整段线上 JSON。

## 测试

- 位置：`tests/`，8 个文件，覆盖校验器的接受和拒绝、JSON 保真、会话和工具循环的结构，以及 SHA-256 和 `node:crypto` 的对照。
- 只跑这个包：`corepack pnpm exec vitest run packages/contracts`（或 `corepack pnpm test:contracts`）。
- 2026-12-14 全部通过。

## 纯网页版迁移要改的地方

依据[实施计划](../../docs/plans/browser-only/implementation-plan.md)。

- 本包现在没有用任何 Node API，也没有导入 `apps/server`。
- 阶段 1（2026-12-14）已做完的：
  - `src/sha256.ts` 从 `src/index.ts` 导出。引擎各包和 `packages/levels/server` 里原来的 `createHash` 全部换成了它，参与摘要的内容不变。
  - `src/platform.ts` 的三个小工具代替了引擎里的 `Buffer` 和 `.unref()`。
  - 画布接口结构、第五关存档内容结构、交付检查服务接口、课程登记接口都搬进了本包（上表后三行之前的三个文件）。`apps/server` 里原来的路径改为转出，阶段 5 随桌面版一起删。
- 计划点名要放开的上限都定义在本包，第 1–5 关的数值要保持不变：
  - `TOOL_LOOP_BOUNDS` 的"每条回复 2 条、每次运行 4 条"，以及模型调用上限 6：改成按关配置。
  - `EvaluationRuleSchema`：加"N 次 M 过"。
  - `agents` 长度为 1、`maxAgents` 为 1：子 Agent 关要改。
  - `PUBLIC_LEVEL_IDS` 只有前五关；`minimumLevel` 只到 4。
- 路由表里计划不再需要的条目：`API_ROUTES` 的 `compile`、`evaluations`、`teaching`、`hint` 等旧路由；会话路由里的 `reconnectSessionRun`、`sessionHeartbeat`，以及 `SESSION_ARCHIVE_UPLOAD_ROUTES` 的 3 条。删除时机以计划各阶段为准。
- 版本号升到 0.5.0 时改 `VERSIONS.product`。
