# v0.1 模块接入约定

N01 固定的公共入口为 `@agent-learning/contracts`，实现位于 `packages/contracts/src/index.ts`。源文件之间使用相对导入，应用编译通过根别名解析。共享包仅含类型、运行时 schema、配置常量和注册结构校验；不存在能力执行器、课程注册、模型 SDK 或运行内核。

## 根文件与精确依赖

N01 持有根清单、锁文件、TypeScript/Vite/Vitest/Playwright/ESLint 与构建脚本。N02/N03/N04/N06 只写各自源码与测试；接口/依赖缺口回 N01，不自行放宽契约或修改共同锁文件。G01 在前置合入后接管应用装配和必要构建收敛。

| 用途 | 固定版本 |
| --- | --- |
| 运行环境 | Node 24.19.0、pnpm 11.19.0 |
| UI | react/react-dom 19.2.8、vite 8.2.2、@vitejs/plugin-react 6.1.1 |
| 同源后端 | fastify 5.12.3、@fastify/cookie 11.1.2、@fastify/static 10.1.3 |
| 契约/存储 | zod 4.5.4、idb 8.0.3 |
| 受控外部请求 | undici 8.10.2、ipaddr.js 2.5.0 |
| 非执行 DOM/正文 | jsdom 30.0.1、@mozilla/readability 0.6.0 |
| 验证 | vitest 5.0.0、@playwright/test 1.63.0、fake-indexeddb 6.2.5、@testing-library/react 16.3.3、@testing-library/dom 10.4.1 |
| 工程 | typescript 5.9.3、tsx 4.23.13、esbuild 0.28.2、eslint 10.10.0、@eslint/js 10.0.1、typescript-eslint 8.70.0 |
| 类型 | @types/node 24.13.3、@types/react 19.2.18、@types/react-dom 19.2.7、@types/jsdom 30.0.0 |

TypeScript 5.9.3 与 typescript-eslint 的 `>=4.8.4 <6.1.0` 支持范围相符。JSDOM 必须使用默认不执行脚本、不加载外部资源的配置；下载、DNS/IP、压缩体积及连接固定由 N04 在 Undici 受控传输实现，安装库本身不是访问策略完成证据。

所有直接依赖均为精确版本，锁文件固定传递依赖。根 glob 自动包括 `packages/apps/tests` 新增 TypeScript；Vitest 包含 `{test,spec}.{ts,tsx}`，排除 `e2e`，浏览器 E2E 使用独立 Playwright 命令。新增逻辑模块优先相对导入或直接引用源码；只有已配置的 contracts 别名可跨 Vite/Vitest/tsx 一致使用，不假定尚不存在的包已注册。

## 数据生命周期与字段

| 入口/结构 | 下游接法 |
| --- | --- |
| `DraftSchema` / `DraftSolutionSchema` | 明确结构的未完成作品：模型 endpoint/model 可为空或未完成字符串，入口可空，边可缺；编辑器暂未解析的文本放 `editorState.fieldValues`，密钥只进凭据模块。草稿仍拒绝敏感字段及带查询/用户凭据的可解析 endpoint。 |
| `SolutionSpecSchema` | 运行方案只有一个 `role: main`；endpoint、绑定及输入形态严格。缺图连线、出口覆盖和输入可用性由 N02 编译诊断，不由草稿保存猜测。 |
| `InputRef` | `constant.value`、`input.path`、`state.key`、`output.nodeId/port`。`input.path` 是已验证的属性/索引数组，根对象是完整 `FixedInput`（如 `['messages']`、`['task','prompt']`），禁止脚本与原型路径。 |
| `Program` | `agents[].flow` 存展开节点/边；`dependencies` 固定实际内容；`sourceMap.entries` 关联用户组件、节点、槽位与代码行。`loopRegions` 保存头、区域节点、回边和父区域；`inputAvailability` 是编译证明的端口来源。 |
| 能力注册 | `CapabilityRegistry.getRegistration` 返回定义、配置/端口 validators、`projectNode` 与 primitive `execute` 或 composite `expand`。`validateCapabilityRegistration` 拒绝缺项；配置 JSON 的含义只由该 kind/version 的注册 validator 决定。 |
| `CapabilityContext` | 当前 Agent 的只读 state、模型/工具受控句柄、预算、limits、AbortSignal 与脱敏事件入口；返回 `StepResult`，由 N03 提交 `stateChanges`。不得取得凭据或另起调度循环。 |
| `PreparedRun` / `RuntimeService` | 后端固定 Program/绑定/`FixedInput`/限制。`start` 同步快速返回 `Result<RunHandle>`，容量错误走 diagnostics；`cancel` 幂等，`wait` 等报告；查询过期返回 undefined，由应用映射具体 HTTP 错误。 |
| 外部适配 | `ModelAdapter`/`ToolAdapter` 分别有固定 `origin`；传输只用 `ExternalCallContext` 的身份、取消、限制、delta/record 回调。`RuntimeDependencies.authorize` 必须关联本次固定的凭据 generation，撤销或替换后拒绝旧授权。 |
| 模型/工具证据 | `ModelResponse.completion=complete` 必须有服务 `finishReason`；`length` 仍代表服务结束，评分由关卡决定。工具分片只是 `ModelDelta`，完整 `ToolRequest.function.arguments` 才可解析。`usage=null` 保留未提供事实。 |
| `RunEvent` / `DisplayEvent` | 前者为已知执行事件联合类型；后者容纳未知展示事件原文。`RunObservation` 带 `afterSeq/nextSeq/gap/status`；`nextSeq` 表示本次返回后可保存的最后序号，续读仍传 `afterSeq=nextSeq`。没有新事件时保持已有序号。SSE 的 id 对应 seq。 |
| 环境与评测 | `TaskEnvironment` 通过 `EnvironmentContext.registerCleanup` 登记部分准备资源；TaskAttemptRunner 始终清理。`EvidenceSource` 读取后端调用和实际内容。`EvaluationSnapshot` 固定同次编译及所有输入/案例，槽位结果接受键为 evaluationId+slotId+attemptId。 |
| 第四轮复用 | `EvaluationService.acceptExistingAttempt` 接受已经完成的教学第四轮结果，不另发模型请求。`resumeEvaluation` 仅显式恢复无有效结果的槽位；每槽最多三次。 |
| `CompletionSnapshot` | 包含实际被评测的 `EvaluationSnapshot`，不可变；工作区 `applyCompletion` 在同一事务更新快照/进度/奖励并按 evaluationId 去重。 |
| 公开/私有目录 | `PublicLevelCatalog` 返回公开 manifest/内容；`ExecutionProfileRegistry` 仅后端。公开初始 ID 三项固定。生产与测试注册的真实隔离由课程/应用实现，schema 上的 origin 不是可信证明。 |

`CallRecord.origin` 可以序列化，但任何 schema 不能证明某次网络行为真的发生。可信来源必须来自后端控制的真实适配器及记录仓库；启动 API 不接受客户端上传 Program、ExecutionProfile、判定器、调用记录或 origin。N04/N05/G01 分别落实来源、证据核验和授权边界。

## API 与存档

`API_PREFIX=/api/v1`，`API_ROUTES` 固定完整操作路径。创建会话、读取内容、compile、启动/查询/停止运行与评测、显式补测、事件续读、绑定/撤销凭据均有请求/响应 schema 与 `ApiClient` 接口。credential resolve 没有公共 API。

启动请求含 requestId、levelId/levelVersion、严格 solution、bindingRefs（固定 generation）、固定 input 与 purpose。compile 接受 DraftSolution，以便返回未完成字段的诊断。后端根据私有 profile 限制 purpose，不能相信调用方自称诊断模式。每次修改类操作以 session+operation+requestId 去重；相同 ID 不同内容映射 `IDEMPOTENCY_CONFLICT` / HTTP 409。

会话响应只有非敏感身份与状态；cookie 创建、HttpOnly/SameSite、Origin/Host、归属/过期、请求限流及 SSE 接续是 G01 实现责任。初始限制常量均公开，不通过额外隐藏更小默认值改变关卡承诺。第三关最大总时间 90 秒给一次 60 秒模型与一次 30 秒网页读取，仍受平台 600 秒硬上限。

`CredentialFileSchema` 是唯一含明文 `secret` 的持久化格式，仅用户点击保存时写出；文件句柄权限恢复、降级导入/导出由 N06 实现。`CredentialResolver` 只供 N04 构造实际传输，不注入能力或浏览器 API。

`ConversationRevision` 与方案独立：消息 role/tool_call_id/messageId 保留；generation 区分回退后新历史，sourceRunIds 用于去重。`CopyMigration` 返回新草稿或诊断，不能原地修改源；fixtures 中的 0.0.0 仅为合成旧版本。未知执行版本通过 `checkExecutionVersion` / 严格 schema 拒绝；未知展示事件可保留。

## 尚未实现

本节点没有课程包、执行能力、编译算法、运行队列、真实模型/网页适配、凭据库、IndexedDB、评分或完整 API 路由。fixtures 不是可用能力，健康响应不是这些模块的完成证据。后续所有权与验收按计划 N02–R01 继续。
