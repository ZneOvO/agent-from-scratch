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

`testing/index.ts`：`MemorySessionPort`，会话端口的内存替身，可以带 Skill 可用列表和记忆。目前只有本包的 `tests/session.test.ts`、`tests/skills.test.ts` 和 `tests/memory.test.ts` 在用。

## 主要文件

| 文件 | 内容 |
| --- | --- |
| `src/runtime.ts` | `MemoryRuntimeService`：启动检查、排队、执行循环、输入解析、上限、模型和工具调用、工具批次、报告 |
| `src/events.ts` | `EventJournal`：脱敏、序号、缓冲淘汰、大内容引用 |
| `src/session.ts` | `RunSession`：会话输入消费、存盘点、补充、续接任务；上下文的读取、划分、更新和检查；Skill 可用列表（会话端口有 `skills` 才有，一次运行只问一次）；记忆（会话端口有 `memory` 才有，每次问都重新读）；`sessionDigest` |
| `src/fault.ts` | `RuntimeFault`、`failureDiagnostic`、`abortable` |
| `testing/session-port.ts` | `MemorySessionPort` |
| `tests/fixtures.ts` | 测试用的依赖、程序和适配器替身。authoring、environments 的测试也导入它 |

## 依赖谁、被谁依赖

- 依赖：`@agent-learning/contracts`；[capabilities](../capabilities/README.md) 的 `src/schema`（`parseArguments`、`stableJson`）和 `src/teaching`（`teachingComponent`）。不用 Node 内置模块。
- 模型适配器、工具适配器、能力注册表、授权、脱敏、会话端口都由调用方通过 `RuntimeDependencies` 注入。
- 被依赖：`apps/web/src/local-backend/`（`canvas-service.ts`、`session-service.ts`）；authoring、environments、evaluation 的测试。

## 关键规则与上限

- **只执行一个 Agent**：只读 `program.agents[0]`（`runtime.ts:92`、`:248`、`:364`）。**排队**：每会话 1 个活动加 2 个排队，全局 2 个活动，数值来自 contracts 的 `PLATFORM_DEFAULTS`。满了返回可重试的 `RUN_CAPACITY`。`RuntimeOptions` 只能往小调，超过平台值构造时抛 `RangeError`（`runtime.ts:129`）。
- **工具批次**（`runtime.ts:595`）：
  - 只有 1.1.0、2.0.0 和 2.1.0 的 `tools.execute` 能用。请求必须和原回复的 `tool_calls` 完全一致，同一条回复只能处理一次。
  - 每条回复提几条请求不限（2026-12-21 起没有这条上限，`TOOL_BATCH_LIMIT` 这个代码不再出现）。
  - 每次运行最多 `limits.maxToolCalls` 条，第四、五关都是 4。一条回复要的比这次运行剩下的还多时，这一批都不执行，报 `TOOL_REQUEST_LIMIT`。
  - 工具名未声明或参数不合格也占一条额度，结果作为错误回传给模型。
  - 工具返回的错误只有 contracts 的 `toolFailureDisposition` 判为可恢复的才回传，其余直接结束运行。
  - 回复被截断（`finishReason` 为 `length`）时报 `MODEL_OUTPUT_LENGTH`，运行失败（`:591`）。
  - **门禁**（第九关，`gatedTool`，`:632`）：只有 2.1.0 接了权限设置才有。每条请求先过 contracts 的 `decidePermission`：平台边界 → 规则 → 档位。允许的照常执行；拒绝的回 `PERMISSION_DENIED`（可恢复，运行接着走）；询问的用 `waitForUser` 停下来，调注入的 `askPermission` 等站长答，等待不计时，停止照样马上生效，那条不执行。站长点“拒绝”回 `USER_DENIED`；点“以后都允许”把一条允许规则记在这次运行里，后面的请求照新规则办。没有 `askPermission`（比如评测）时要问的按拒绝处理。平台边界不在这里回结果，交给项目工具回 `OUTSIDE_PROJECT`。问过站长、加了规则各记一条 `info` 诊断（`PERMISSION_ASKED`、`PERMISSION_RULE_ADDED`），跟着运行报告存下来。被拒绝的请求也占一条额度。
- **上限**（都来自 `prepared.limits`，超出即 `failed`）：`STEP_LIMIT`、`MODEL_CALL_LIMIT`、`TOOL_CALL_LIMIT`、`DURATION_LIMIT`、`INPUT_LIMIT`、`SYSTEM_LIMIT`、`USER_LIMIT`、`CONTEXT_LIMIT`、`OUTPUT_LIMIT`。执行证据超过 32 MiB 报 `EVIDENCE_LIMIT`（`:219`）。
- **次数是预留**：通过检查后先占次数，再同步调用适配器。发出去的调用不退还。**计时**：从进入 `running` 开始算，排队时间不算。到点由定时器结束运行（`:334`），每一步之前还会用 `now()` 比一次（`:315`）。等用户决定的时间不算（`waitForUser`），见下面第九关的门禁。
- **单次调用超时**（`external`）：`modelTimeoutMs` / `toolTimeoutMs`，报 `CALL_TIMEOUT`。模型算的是多久没有新内容，适配器每收到一段就调用 `context.progress()` 重新计时；工具算的是总时间。`contextMeasurement` 为 `'wireMessages'` 时来源记为 `limit`，否则记为 `network`。
- **终态怎么定**（`:438`）：来源是 `cancellation` → `cancelled`；`network`、`protocol`、`provider`、`platform`、`environment` → `interrupted`；其余 → `failed`。
- **回边**（`:429`）：区域迭代数加 1，清掉区域内节点的可见输出，子区域迭代数清零。跨迭代的数据只能放在 state 里。
- **步骤提交**：节点返回的结果先过校验（出口已声明、端口合法、没有未等完的外部调用），再一次性写入 state 和输出。
- **事件**（`events.ts`）：缓冲默认 10 MiB，超出丢最早的，`observe` 用 `gap` 说明缺了哪一段。单个事件的内容超过 64 KiB 时换成 `contentRef`，全文另存。“一步做完”（`node.completed`）只换放不下的那几样输出，出口和小的数照留：画布的灯靠它们认。所有内容先过注入的 `redact`，再过 `NonSensitiveJsonSchema`；不通过就换成固定的占位文字。
- **组件只能发 `diagnostic` 事件**，其他类型报 `RESERVED_EVENT`。调用记录的 `origin` 由适配器的 `origin` 决定，组件改不了。
- **保留时间**：终态后默认保留 30 分钟，到期报告、事件、内容一起删除。**token 用量**：只要有一次调用没给用量，报告里的总量就是 `null`。
- **会话**（`session.ts`）：新运行必须先消费到至少一条输入（`SESSION_INPUT_CONSUMED`）；存盘失败后本次运行不再发任何调用（`SESSION_SAVE_FAILED`）；没存盘就不能续接下一任务（`SESSION_NOT_SAVED`）。新的“读取补充”（`readSupplements`）不收东西，看的是她最近一次回话以后补了什么，同一次回话读几遍都是同一份。
- **更新本轮上下文**（`runtime.ts` 的 `addToRound`）：加进去的必须是这次运行里真有的（`ROUND_SOURCE`）；一样只能加一次（`ROUND_DUPLICATE`）；工具结果要在她的请求后面（`ROUND_ORDER`）。空的一批不加，也不算加过。用了它的方案，每次发给模型以前再查一遍：她提的每条请求后面都跟着结果（`ROUND_RESULTS_MISSING`）。

- **只运行一组组件**：`prepared.groupId` 写了，就从那一组的入口开始，做完出口组件就结束，不管后面还接着什么。这种运行不带任务：`prepareRun` 返回的输入必须是空的。
- **教学窗口**（`checkWindow`）：`limits.contextWindowTokens` 写了才有。一次调用返回以后，先通过 `recordUsage` 存下真实用量，再判断；真实输入大于窗口报 `CONTEXT_WINDOW_EXCEEDED`，运行失败，那次回答不交给后面的组件，所以不会保存。服务商没返回输入用了多少，就按课程的估算数（`estimateMessageTokens`）判，报错里写明“按字数估”；估的输入和输出每次都随 `recordUsage` 记下。组件群里的调用（写摘要）不受限，也不记成“上一次的用量”。
- **划分历史**：一段就是存进会话的一组，工具请求和它的全部结果在同一组里，不会拆开。从最新一段往前留，加上它超过设置就停。没有旧内容时报 `CONTEXT_NOTHING_OLD`，不调用模型。
- **检查用量**：看上一次的“输入 + 输出”有没有超过阈值；上一次没报用量就用估算数。超过了、可是按方案里“划分历史”的设置没有旧内容可以整理（`recentStart` 是 0），走“没超过”，照常叫模型，真放不下由教学窗口来停。方案里“划分历史”留多少，引擎开工时从程序里读出来交给会话。
- **更新上下文之前的核对**：近期内容要来自这次运行的“划分历史”；摘要要是这次运行里模型写的，而且那次请求里有全部旧内容；没被截断、不是空的、不超过 1 200 字。有一条不满足就报错，什么都不改。错误码在 contracts 的 `CONTEXT_ERROR`。

## 测试

- 位置：`tests/`，11 个测试文件：`runtime`、`events`、`tool-loop`、`canvas-input`、`session`、`context`、`skills`、`memory`、`continuation`、`wait-for-user`、`permissions`。只跑这个包：`corepack pnpm exec vitest run packages/runtime`。
- 全部通过。`continuation.test.ts` 原有一个重放三轮续跑的用例，读的夹具文件不在仓库里，2026-12-14 已删除（见[实施计划](../../docs/plans/browser-only/implementation-plan.md) 9.9 节）。
- 测试用可控的 Promise 和注入的时钟，不联网。部分测试用 `typescript` 转译生成的代码，并用到 authoring 的 `fixtures/` 和 `packages/contracts/fixtures`。

## 后面几个阶段要改的地方

- 工具次数按关配置的只有“每次运行一共几次”（`limits.maxToolCalls`）。每次回复的上限和 `tools.execute` 的 `maxRequests` 在 2026-12-21 去掉了。旧成绩不用保，见[以前的成绩可以作废](../../docs/architecture.md#以前的成绩可以作废)。
- 多个 Agent 实例：`agents[0]` 的三处，以及报告的 `agentStates` 只有一项。
