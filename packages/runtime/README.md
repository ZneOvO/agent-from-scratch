# runtime：运行引擎——按程序逐步执行，管上限、停止和运行记录

## 它做什么

- 接收编译好的 `PreparedRun`，从入口节点开始，按控制边一个节点一个节点地执行，直到某个出口没有后继边，或者出错。
- 管排队：同一个会话同时只跑一个，全局同时最多跑两个。
- 每次调用模型或工具之前，先查授权、查上限、占用次数，再交给注入的适配器。
- 统一处理工具批次：核对请求确实来自本次运行的模型回复，逐条执行，按原顺序回传。
- 留下三种记录：有大小上限的展示事件流、终态运行报告、完整的执行证据。
- 支持停止（`cancel`）和中断（`interrupt`）。终态只锁定一次，之后迟到的结果改不了报告。
- 给第五关的 `session.*` 组件提供运行内的会话句柄。状态全在内存里，不认识关卡、判分和模型服务商。

## 对外入口

`src/index.ts` 导出：

- `createRuntimeService(options?)`：返回 `MemoryRuntimeService`，实现 contracts 的 `RuntimeService`。
  - `start(prepared, dependencies)`：同步返回 `queued` 句柄，执行在微任务里开始。校验不过或排队已满时返回诊断。
  - `wait(runId, signal?)`：等到终态，返回 `RunReport`。`signal` 只停止这一次等待，不停止运行。
  - `observe(runId, afterSeq)`：读事件，返回 `events`、`nextSeq`、`gap`、`status`。
  - `cancel(runId)`、`interrupt(runId)`、`cancelSession(sessionId)`、`getReport(runId)`、`getExecutionEvidence(runId)`、`getContent(runId, contentId)`。
- `RuntimeOptions`：缩小排队容量、事件缓冲、保留时间，以及注入时钟 `now`。
- `EventJournal`：单次运行的事件缓冲，可单独使用。`RuntimeFault`：带结构化诊断的错误。

`testing/index.ts`：`MemorySessionPort`，会话端口的内存替身。目前只有本包的 `tests/session.test.ts` 在用。

## 主要文件

| 文件 | 内容 |
| --- | --- |
| `src/runtime.ts` | `MemoryRuntimeService`：启动检查、排队、执行循环、输入解析、上限、模型和工具调用、工具批次、报告 |
| `src/events.ts` | `EventJournal`：脱敏、序号、缓冲淘汰、大内容引用 |
| `src/session.ts` | `RunSession`：会话输入消费、存盘点、补充、续接任务；`sessionDigest` |
| `src/fault.ts` | `RuntimeFault`、`failureDiagnostic`、`abortable` |
| `testing/session-port.ts` | `MemorySessionPort` |
| `tests/fixtures.ts` | 测试用的依赖、程序和适配器替身。authoring、environments 的测试也导入它 |

## 依赖谁、被谁依赖

- 依赖：`@agent-learning/contracts`；[capabilities](../capabilities/README.md) 的 `src/schema`（`parseArguments`、`stableJson`）和 `src/teaching`（`teachingComponent`）；`node:crypto`。
- 模型适配器、工具适配器、能力注册表、授权、脱敏、会话端口都由调用方通过 `RuntimeDependencies` 注入。
- 被依赖：`apps/server/src/application.ts`、`apps/server/src/canvas/service.ts`、`apps/web/src/editor/sharedcanvas/harness/runner.ts`；authoring、environments、evaluation 的测试。

## 关键规则与上限

- **只执行一个 Agent**：只读 `program.agents[0]`（`runtime.ts:87`、`:241`、`:334`）。**排队**：每会话 1 个活动加 2 个排队，全局 2 个活动，数值来自 contracts 的 `PLATFORM_DEFAULTS`。满了返回可重试的 `RUN_CAPACITY`。`RuntimeOptions` 只能往小调，超过平台值构造时抛 `RangeError`（`runtime.ts:122`）。
- **工具批次**（`runtime.ts:551`）：
  - 只有 1.1.0 和 2.0.0 的 `tools.execute` 能用。请求必须和原回复的 `tool_calls` 完全一致，同一条回复只能处理一次。
  - 每条回复最多 `min(组件的 maxRequests, TOOL_LOOP_BOUNDS.maxRequestsPerResponse)` 条，即 2 条，超出报 `TOOL_BATCH_LIMIT`（`:557`）。
  - 每次运行最多 `min(limits.maxToolCalls, TOOL_LOOP_BOUNDS.maxProcessedRequests)` 条，即 4 条，超出报 `TOOL_REQUEST_LIMIT`（`:559`）。
  - 工具名未声明或参数不合格也占一条额度，结果作为错误回传给模型。
  - 工具返回的错误只有 contracts 的 `toolFailureDisposition` 判为可恢复的才回传，其余直接结束运行。
  - 回复被截断（`finishReason` 为 `length`）时报 `MODEL_OUTPUT_LENGTH`，运行失败（`:547`）。
- **上限**（都来自 `prepared.limits`，超出即 `failed`）：`STEP_LIMIT`、`MODEL_CALL_LIMIT`、`TOOL_CALL_LIMIT`、`DURATION_LIMIT`、`INPUT_LIMIT`、`SYSTEM_LIMIT`、`USER_LIMIT`、`CONTEXT_LIMIT`、`OUTPUT_LIMIT`。执行证据超过 32 MiB 报 `EVIDENCE_LIMIT`（`:212`）。
- **次数是预留**：通过检查后先占次数，再同步调用适配器。发出去的调用不退还。**计时**：从进入 `running` 开始算，排队时间不算。到点由定时器结束运行（`:332`），每一步之前还会用 `now()` 比一次（`:306`）。没有暂停计时的机制。
- **单次调用超时**（`:623`）：`modelTimeoutMs` / `toolTimeoutMs`，报 `CALL_TIMEOUT`。`contextMeasurement` 为 `'wireMessages'` 时来源记为 `limit`，否则记为 `network`。
- **终态怎么定**（`:407`）：来源是 `cancellation` → `cancelled`；`network`、`protocol`、`provider`、`platform`、`environment` → `interrupted`；其余 → `failed`。
- **回边**（`:397`）：区域迭代数加 1，清掉区域内节点的可见输出，子区域迭代数清零。跨迭代的数据只能放在 state 里。
- **步骤提交**：节点返回的结果先过校验（出口已声明、端口合法、没有未等完的外部调用），再一次性写入 state 和输出。
- **事件**（`events.ts`）：缓冲默认 10 MiB，超出丢最早的，`observe` 用 `gap` 说明缺了哪一段。单个事件的内容超过 64 KiB 时换成 `contentRef`，全文另存。所有内容先过注入的 `redact`，再过 `NonSensitiveJsonSchema`；不通过就换成固定的占位文字。
- **组件只能发 `diagnostic` 事件**，其他类型报 `RESERVED_EVENT`。调用记录的 `origin` 由适配器的 `origin` 决定，组件改不了。
- **保留时间**：终态后默认保留 30 分钟，到期报告、事件、内容一起删除。**token 用量**：只要有一次调用没给用量，报告里的总量就是 `null`。
- **会话**（`session.ts`）：新运行必须先消费到至少一条输入（`SESSION_INPUT_CONSUMED`）；存盘失败后本次运行不再发任何调用（`SESSION_SAVE_FAILED`）；没存盘就不能续接下一任务（`SESSION_NOT_SAVED`）。

## 测试

- 位置：`tests/`，6 个测试文件：`runtime`、`events`、`tool-loop`、`canvas-input`、`session`、`continuation`。只跑这个包：`corepack pnpm exec vitest run packages/runtime`。
- 2026-12-14：`continuation.test.ts` 的 5 个用例里有 1 个失败。它读 `docs/work-products/level-04-build-loop/n01/composite-continuation-input.json`，这个文件已不在仓库里。其余全部通过。
- 测试用可控的 Promise 和注入的时钟，不联网。部分测试用 `typescript` 转译生成的代码，并用到 authoring 的 `fixtures/` 和 `packages/contracts/fixtures`。

## 纯网页版迁移要改的地方

依据[实施计划](../../docs/plans/browser-only/implementation-plan.md)阶段 1。本包没有导入 `apps/server`。

| 位置 | Node 用法 | 用来做什么 |
| --- | --- | --- |
| `src/runtime.ts:1`，`:140`、`:148`、`:155`、`:351` | `randomUUID` | 运行、Agent 实例、报告、节点激活的 id |
| `src/runtime.ts:211` | `Buffer.byteLength` | 统计执行证据的字节数 |
| `src/runtime.ts:333`、`:625`、`:740` | 定时器 `.unref()` | 时长、单次调用超时、保留期 |
| `src/events.ts:1`、`:58` | `createHash('sha256')` | 大内容的 `contentId` 和 `digest` |
| `src/events.ts:55`、`:68` | `Buffer.byteLength` | 事件大小 |
| `src/events.ts:66` | `randomUUID` | 事件 id |
| `src/session.ts:1`、`:7` | `createHash('sha256')` | `sessionDigest` |

- `sessionDigest` 是同步的。`RunSession` 用它核对输入消费记录的摘要，生成消息分组和存盘点的摘要与 id。替换成自带的同步 SHA-256 时，输入要逐字节不变（输入是 `stableJson` 的输出）。`testing/session-port.ts` 没有用 Node API。
- 后面几个阶段会碰到的写死之处：
  - 工具批次的 2 条和 4 条（`runtime.ts:557`、`:559`）：计划改成按关配置，第 1–5 关保持不变。
  - 等待用户决定时暂停计时：现在的定时器和 `now()` 比较都没有暂停的概念。
  - 多个 Agent 实例：`agents[0]` 的三处，以及报告的 `agentStates` 只有一项。
  - 权限逐条判定（计划 9.8 节）：要落在工具批次的逐条循环里（`runtime.ts:564`）。
