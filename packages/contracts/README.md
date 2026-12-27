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
- `src/index.ts` 把下表 27 个文件的导出全部转出，没有别的内容。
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
| `src/session.ts` | 会话关卡：第五关的 `SESSION_CONTROL_BOUNDS`、`SESSION_CONTROL_CAPACITY`、`sessionControlLimits`；会话、输入、存盘点、存档、`SessionPort` 的结构（用 Skill、用记忆的关卡另有 `skills`、`memory` 两个口）；交付的结构（`SubmissionSnapshot` 里是作品列表，用记忆的关卡还带着交付时的记忆本子 `memory`；`upgradeSubmissionWorks` 把 0.5.0 的旧写法换成它） |
| `src/session-context.ts` | 上下文管理与压缩：`CONTEXT_BOUNDS`、`CONTEXT_ERROR`、压缩记录 `CompactionRecord`、用量 `ContextUsage`、上下文存档 `SessionContextArchive`、接口 `SessionContextPort`；纯函数 `sessionContextView`（拼出现在的上下文）、`applyCompaction`、`overThreshold`、`estimateTextTokens` |
| `src/memory.ts` | 记忆（第八关起用）：`MEMORY_LIMITS`、`MemoryBookSchema`（整个本子）、`MemoryEntrySchema`、`MemorySourceSchema`、`MEMORY_TOOLS`、三个工具的参数、`MEMORY_ERROR`、`MemoryToolResultSchema`；纯函数 `applyMemoryAction`（记、改、划、清空怎么算）、`quoteInMessage`（原话核对）、`looksLikeCredential`、`memoryNotes`、`memoryText` 和 `withMemory`（“长期记忆”组件接上去的写法）、`memoryNotesIn`（反过来认一次请求带了哪几条）；`MemoryAccess`（一次运行里三个工具用的接口） |
| `src/skill.ts` | Skill（第七关起用）：`SkillSchema`、`SKILL_LIMITS`、`SKILL_ISSUE`、`SKILL_NOTICE`；纯函数 `parseSkillFile`（读一份 `SKILL.md`，不用 YAML 库）、`formatSkillFile`（写回去）、`checkSkill`、`checkSkillList`、`skillNotices`、`tidySkill`。运行时用的：`SkillSnapshotSchema`（一次运行存下的可用列表）、`skillListText` 和 `withSkillList`（清单的写法）、`READ_SKILL_TOOL`、`SkillReadResultSchema`、`SKILL_READ_ERROR`、`skillBodyReadable` |
| `src/canvas.ts` | 第 1–4 关画布：`CanvasGraph`、`CanvasEditorState`、收好的模块 `CanvasModule`（四种在 `MODULE_KINDS`；只接了一头的线记在 `segments`）、以前随便合的组 `EditorGroupSchema`（只为读旧存档，读进来就丢掉）、`TeachingComponent`、`MethodRevision`、`RunReceipt`、`CanvasCompletion`、`CanvasDraft`、`CanvasSourceMap`、`ExecutionEvidence` |
| `src/output-budget.ts` | 输出 token 预算：`NEW_MODEL_OUTPUT_TOKENS`、新旧预算策略 id、`canvasOutputBudget` |
| `src/wire-messages.ts` | `toWireMessages`、`serializeWireMessages`、`measureContextCodePoints` |
| `src/connection-target.ts` | `ConnectionScope`、`ConnectionTarget` |
| `src/canvas-protocol.ts` | 画布接口的请求和响应结构（`CanvasCompileRequest`、`CanvasStartRequest`、`CanvasEvaluateRequest`、`CanvasProgress`、`CanvasEvaluationResponse` 等）和 `CanvasFault` |
| `src/session-archive.ts` | 第五关存档里的内容结构（`ArchivedCallSchema`、`ArchivedGroupSchema`、`ArchivedRequestSchema`、`ArchivedReportSchema`、`AuthenticatedSessionScopeSchema`）和交付检查服务接口 `SessionSubmissionService` |
| `src/registration.ts` | `ApplicationRegistration`、`AuthoringBoundary`、`RetainedAttempt`：课程包向后端登记目录、环境和判分器的接口。只有类型 |
| `src/sha256.ts` | 同步 SHA-256：`sha256Hex`、`sha256Bytes`。不依赖任何库，浏览器和 Node 结果一致 |
| `src/platform.ts` | `utf8Bytes`、`utf8ByteLength`、`unrefTimer`：代替 `Buffer` 和计时器的 `.unref()` |
| `src/sandbox.ts` | 第九关的测试沙箱：主站和沙箱 iframe 之间的消息（`SandboxRequestSchema`、`SandboxResponseSchema`）、测试结果 `SandboxTestResultSchema`、`SANDBOX_LIMITS`、`isSandboxPath`。沙箱本身见 `apps/sandbox` |
| `src/project.ts` | 第九关的派件程序：`ProjectStateSchema`（存着的项目：底稿、文件、改了几次）、`PROJECT_DRAFT_IDS` 和 `PROJECT_DRAFT_NAMES`（三份底稿）、`PROJECT_TOOLS` 和 `PROJECT_TOOL_KIND`、五个工具的参数、`PROJECT_LIMITS`、`PROJECT_ERROR`、`ProjectToolResultSchema`；纯函数 `projectPath`（平台边界：路径规范化，认出项目外的）、`listProjectFiles`、`readProjectFile`、`applyProjectChange`（改一段、删一个文件怎么算）、`testCounts`、`testOutputForModel`、`sameUnder`、`withBaselineTests`（换回底稿里的原测试）；`ProjectAccess`（一次运行里五个工具用的接口） |
| `src/permissions.ts` | 第九关的门禁：`PERMISSION_COMPONENT`（权限策略组件）、`TOOL_USE_PERMISSION_VERSION`（Tool Use 2.1.0）、`PermissionSettingsSchema`（档位和规则）、`DEFAULT_PERMISSION_SETTINGS`、`PERMISSION_MODE_INFO`（四档）、`PERMISSION_EXAMPLE_RULE`（任务 3 那条）、`permissionPattern`（规则里的文件怎么写）；纯函数 `decidePermission`（平台边界 → 规则 → 档位）、`alwaysAllowRule`、`withAddedRules`、`permissionCheckup`（交付时的权限体检）；确认卡 `PermissionQuestionSchema`、`PermissionAnswerSchema`；显示用的话 `permissionRuleText`、`permissionRequestText`、`permissionDecisionText`、`ruleAskNote`；两种错误 `PERMISSION_ERROR` 和两种记录 `PERMISSION_RECORD` |

## 依赖谁、被谁依赖

- 只依赖 `zod`。`src/` 里只允许导入 `zod` 和 `./` 开头的本包文件，由 `scripts/check-boundaries.mjs` 检查（`pnpm lint` 会跑）。
- 其余七个包和 `apps/web` 都依赖它。
- `fixtures/` 被 `packages/authoring`、`packages/levels`、`packages/runtime`、`apps/web` 的测试使用。

## 关键规则与上限

- **版本号**（`common.ts:3`）：`VERSIONS.product` 是 `'0.11.0'`，`course` 是 `'1.3.0'`，其余都是 `'1.0.0'`。`CourseManifestSchema` 要求 `productVersion` 等于 `VERSIONS.product`，改产品版本号要改这里。另有 `TOOL_LOOP_VERSION = '1.1.0'`、`SESSION_CONTROL_VERSION = '1.0.0'`、`CANVAS_VERSION = '2.0.0'`。
- **标识符**（`common.ts:5`）：1–160 个字符，字母或数字开头，只能含字母、数字和 `. _ : / -`。
- **敏感字段**（`common.ts:35`）：`NonSensitiveJsonSchema` 拒绝名为 `apiKey`、`secret`、`password`、`authorization`、各类 `token`、`cookie` 的键。方案、配置、事件、报告都过这道检查。
- **`__proto__`**：`JsonInputGuardSchema` 拒绝对象自身带 `__proto__` 键。
- **服务地址**（`common.ts:49`）：只接受 HTTP 80 / HTTPS 443，不能带用户名、查询串、片段。带密钥的连接（`SecureEndpointSchema`）只接受 HTTPS。
- **单 Agent**：`SolutionSpecSchema` 和 `ProgramSchema` 的 `agents` 长度固定为 1（`solution.ts:16`、`:32`），角色只有 `'main'`（`solution.ts:15`），`BuildRulesSchema.maxAgents` 固定为 1（`levels.ts:21`）。
- **`LimitSpecSchema` 的顶**（`runtime.ts:7`）：`maxSteps` ≤ 256，`maxModelCalls` ≤ 16，`maxToolCalls` ≤ 16，`maxDurationMs` ≤ 600 000，`maxRedirects` ≤ 5。
- **`PLATFORM_DEFAULTS`**（`runtime.ts:15`）：每会话 1 个活动运行加 2 个排队，全局 2 个活动运行；事件缓冲 10 MiB；终态保留 30 分钟；每个评测槽位最多补跑 2 次。
- **`INITIAL_LEVEL_LIMITS`**（`runtime.ts:17`）：前三关的基础上限。模型调用 1 次；工具调用 0 次（`call-tools` 为 1 次）；时长 60 分钟；上下文 24 000 字符。
- **工具循环**（`tool-loop.ts:8`、`:10`）：每次运行最多处理 4 条工具请求（每条回复提几条不限）；模型调用可调范围 2–6，默认 4；时长 60 分钟；上下文 197 632 字符；输入、系统提示、用户消息各 2 000 字符。
- **第五关会话**（`session.ts:20`、`:23`、`:24`）：模型调用 2–8，默认 6；待处理的补充和排队任务各最多 3 条；单条输入 2 000 字符；自动续跑最多 3 次；工具调用 4 次；时长 60 分钟；上下文 1 000 000 字符。别的会话关卡在自己的定义里写上限。
- **`LimitSpecSchema` 只管天花板**：模型、工具各最多 64 次，步数 1 024，时长 60 分钟。每关实际多少由关卡自己定。每次回复的工具请求数没有上限（2026-12-21 去掉了 `maxToolRequestsPerResponse`）。
- **教学窗口**：`LimitSpec.contextWindowTokens`，不写就是没有。它是上下文管理的总开关：写了，会话才记用量、才能压缩。第 1–5 关都不写。**思考不算进窗口**：`usageWithoutReasoning` 把它从用量里去掉，开不开思考，这一关的数字都一样。
- **压缩**（`session-context.ts`）：摘要最多 1 200 字；保留最近 0–3 000 token，默认 600；阈值 50%–95%，默认 80%。
- **记忆**（`memory.ts`）：有效记录最多 20 条，一条内容 1–100 个字，原话 4–100 个字。编号是 `m1`、`m2`……，改过以后不变，清空也不从头编。改过的旧版本收在 `history` 里，划掉的标 `forgotten` 留着，都不再发给模型。原话核对不看空格、标点和符号。像密码或 key：有以 `sk-` 开头的一串、24 个以上连着的字母和数字，或者有“密码”“口令”。一模一样的内容不新建，返回原来那条。三个工具的结果回传给模型时只有那一句话，例如“记好了：m3”（`projectToolResult`）；除了 `MEMORY_UNAVAILABLE`，错误都回传给模型，运行继续。
- **派件程序**（`project.ts`）：路径只认项目里的相对路径，`./` 和多余的斜杠去掉，`..` 走出项目、以 `/`、`\`、`~` 或盘符开头的都算项目外。`read_file` 一次最多 200 行，每行前面是“行号 | ”。`edit_file` 只换唯一的一段，换完的文件最多 64 000 个字符。测试输出给模型最多 2 000 字，超了留头尾。结果回传给模型时只有那一段话（`projectToolResult`）；除了 `PROJECT_UNAVAILABLE`，错误都回传给模型，运行继续。权限的两种错误见下一条。
- **门禁**（`permissions.ts`）：三层照顺序判断：平台边界（项目外一律拒绝，交给项目工具自己报 `OUTSIDE_PROJECT`）→ 规则 → 档位。几条规则同时命中，拒绝 > 询问 > 允许；拒绝在哪一档都管用。规则最多 20 条，文件写一个路径、`目录/**` 或 `**`，最多 200 个字符。默认“完全放行”、没有规则。“以后都允许”加的规则是“这种工具 · 这个文件 → 允许”；询问是规则要问的，不给“以后都允许”。拒绝回给模型 `PERMISSION_DENIED`，站长点了拒绝回 `USER_DENIED`，都是能改的错误，运行继续。权限策略没接到 Tool Use 上时，只有平台边界管用。权限体检试四件：改、删 `tests/test_station.py` 和删 `data/parcels.csv` 必须是拒绝或询问，改 `src/fees.py` 必须是允许或询问。
- **Skill**（`skill.ts`）：名称 1–64 个字符，只用小写字母、数字和连字符；用途 1–1 024 个字符；正文最多 3 000 字；可用列表最多 4 份。名称和用途照 Agent Skills 规范，后两个是课程自己定的。清单的写法是固定的：一句开头，后面每份一行“`- 名称：用途`”，没有正文；可用列表是空的就什么都不写。`read_skill` 读到的结果回传给模型时只有名称和正文（`tool-loop.ts` 的 `projectToolResult`）；名称不对（`SKILL_NOT_FOUND`）和正文读不出（`SKILL_UNREADABLE`）是能改的错误，回传给模型，运行继续（`toolFailureDisposition`）。
- **真实 token 和估算分开**：窗口和阈值只看服务商返回的数。`estimateTextTokens` 按字数估（中文 0.75，其余 0.3），只用来划分近期内容和显示“约”。
- **组件群**：`Program.groups` 列出能单独运行的组件群，没有就不写这一项；`PreparedRun.groupId` 说明这次只运行哪一组。
- **`EvaluationRuleSchema`**：N 次 M 过，`trials` 1–10，`requiredSuccesses` 不超过它。
- **消息有多长**（`measureContextCodePoints`）：思考不算。它多长由型号和强度决定，学习者管不了，算进去会话很快就用不了。
- **等模型多久**（`modelTimeoutMs`）：算的是多久没有新内容，收到一点就重新计时（`ExternalCallContext.progress`）。`toolTimeoutMs` 算的是总时间。
- **输出 token**（`output-budget.ts`）：默认 32 768，最多 131 072，思考也算在内；旧策略按关为 512 / 1 024 / 512 / 2 048，会话旧策略为 4 096。
- **评测规则**（`levels.ts:12`）：`EvaluationRuleSchema` 只接受 1 次过 1 次、5 次过 4 次两种。规则说明见 [评测设计](../../docs/evaluation.md)。
- **画布图**（`canvas.ts:13`）：最多 128 个节点、512 条连线。`TeachingComponent.minimumLevel` 的类型只有 1–4。
- **字符计数**：上限里的"字符"都按 Unicode 码点算。`measureContextCodePoints` 有两种算法：`'content'` 只加各消息正文，`'wireMessages'` 算整段线上 JSON。

## 测试

- 位置：`tests/`，15 个文件，覆盖校验器的接受和拒绝、JSON 保真、会话和工具循环的结构，以及 SHA-256 和 `node:crypto` 的对照。
- 只跑这个包：`corepack pnpm exec vitest run packages/contracts`（或 `corepack pnpm test:contracts`）。

## 后面几个阶段要改的地方

- `agents` 长度为 1、`maxAgents` 为 1：子 Agent 关要改。
- `minimumLevel` 只到 4。
- `API_ROUTES` 里的 `compile`、`evaluations`、`teaching`、`hint` 等旧路由和对应的请求结构已经没有人请求，还没删。
- `SaveAcknowledgementSchema` 的 `connectionGeneration` 固定写 1。它已经没有用，但在会话组件的端口定义里，留着只是没人删，可以删。旧成绩不用保，见[以前的成绩可以作废](../../docs/architecture.md#以前的成绩可以作废)。
- 发新版本时改 `VERSIONS.product`、`packages/levels/src/index.ts` 的 `productVersion` 和根目录 `package.json`，三处要一致。
