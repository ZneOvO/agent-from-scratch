# environments：任务环境与单次运行——交出固定输入，跑一次，收回可信的调用证据

## 它做什么

- 提供三种任务环境。它们做的事相同：把一道题的固定输入交给程序，运行结束后收集证据。
- 提供单次运行器：准备环境 → 启动运行 → 等待终态 → 收集证据 → 清理，一次走完。
- 收集证据时不采信运行报告的自述，逐条和调用记录的来源（`EvidenceSource`）核对。
- 不创建运行引擎（[runtime](../runtime/README.md) 由调用方注入），不判分（判分在 [evaluation](../evaluation/README.md)）。
- 环境只有"固定输入"这一类，不开浏览器，不执行网页脚本，不准备文件或进程。

## 对外入口

`src/index.ts` 导出：

- `createTaskAttemptRunner({ runtime, onCleanupDiagnostic? })`：返回 `ManagedTaskAttemptRunner`。
  - `executeAttempt(request)`：跑一次，返回 `TaskAttemptResult`（`preparedRun`、`report`、`evidence`、`cleanup`、`diagnostics`）。
  - `subscribeRunStarted(listener)`：运行一启动就回调（排队中也有 `runId`），返回取消订阅的函数。
- 三种环境，版本都是 `1.0.0`：
  - `createModelInputEnvironment()`：id 为 `model-input`。
  - `createReadonlyWebpageEnvironment()`：id 为 `readonly-webpage`，证据里多一份网页读取摘要（请求网址、最终网址、读取时间、内容摘要、调用 id）。
  - `createBuildLoopEnvironment()`：id 为 `build-loop-input`，在网页摘要之外再附上每次调用的请求内容。
- `createEnvironmentRegistry(environments?)`：按 `id@version` 查环境。默认只含前两种。
- `collectCallEvidence(environmentId, report, source, includeRequests?)`：从来源收集并核对证据。
- `verifyEvidence(evidence, report, prepared, source)`：判分前再核对一遍。
- `EnvironmentFault`：带固定诊断的错误。

别的包还直接导入 `src/support`（`canonical`、`diagnostic`、`frozenCopy`、`id`、`now`）和 `src/runner`（`getAttemptReceipt`）。

`testing/index.ts`：`createFixtureEnvironment(hooks?)`，在 `model-input` 环境外包一层，可以注入准备、收集、清理阶段的故障，并记录每次准备和清理。

## 主要文件

| 文件 | 内容 |
| --- | --- |
| `src/runner.ts` | 单次运行器、清理顺序、结果冻结、进程内回执 |
| `src/environments.ts` | 三种环境（同一个类，开关不同）和环境注册表 |
| `src/evidence.ts` | `collectCallEvidence`、`verifyEvidence`、"运行截止"调用的核对 |
| `src/support.ts` | `id`、`now`、`diagnostic`、`EnvironmentFault`、`canonical`、`frozenCopy` |
| `testing/index.ts` | `createFixtureEnvironment` |

## 依赖谁、被谁依赖

- 依赖：`@agent-learning/contracts`、`node:crypto`。不导入 runtime，只用 contracts 里的 `RuntimeService` 接口。
- 被依赖：
  - `apps/server/src/application.ts`、`apps/server/src/registration.ts`。
  - `packages/evaluation/src`：`preparation.ts`、`service.ts`。
  - `packages/levels/server`：`index.ts`、`compose-messages.ts`、`call-tools.ts`、`build-loop.ts`、`session-control.ts`。

## 关键规则与上限

- **输入不许变**（`runner.ts:31`）：环境交出的输入必须和 `scenario.input`、`preparedRun.input` 完全相同，否则不启动，报 `ENVIRONMENT_INPUT_CHANGED`。
- **固定内容里不许有密钥**（`runner.ts:28`）：`preparedRun` 过一遍注入的 `redact`，结果有变化就拒绝，报 `SENSITIVE_ATTEMPT_CONTENT`。
- **题目的私有配置不外泄**：`scenario`（含 `scenarioConfig`）只存在环境内部的租约里，程序只拿到 `input`。
- **失败不抛异常**：准备失败、取消、收集失败都写进 `result.diagnostics`（`ENVIRONMENT_PREPARATION_FAILED`、`ATTEMPT_CANCELLED`、`EVIDENCE_COLLECTION_FAILED`）。
- **清理一定执行**（`runner.ts:55`）：`registerCleanup` 登记的清理各执行一次，倒序，一项失败不影响其他；`dispose` 总会调用。清理失败只记在 `result.cleanup`，不改运行结果。
- **取消**：`request.signal` 中止时调用 `runtime.cancel`，然后仍等到运行的终态。
- **结果和回执**（`runner.ts:6`、`:61`）：结果深度冻结，并在进程内的 `WeakMap` 里登记回执。复制过或反序列化出来的结果对象查不到回执。evaluation 用 `getAttemptReceipt` 确认结果是本进程跑出来的。
- **证据核对**（`evidence.ts:36`）：
  - 报告必须是终态。报告里的调用数和来源的调用数相同，`callId` 不重复。
  - 普通调用：报告里的记录和来源的记录逐字段相同。
  - 请求内容里的绑定要和调用记录一致；`completed` 的调用必须有结果内容；模型回复和工具结果的 id 要对得上。
  - 一份证据不能同时有 `real` 和 `test` 的调用（`:76`）。
  - 没有任何调用时，`origin` 取 `preparedRun.evidenceOrigin`（`runner.ts:43`）。
- **"运行截止"的调用**（`evidence.ts:11`–`:33`）：运行以 `failed`、`interrupted`、`cancelled` 结束时还没返回、被 runtime 记成 `incomplete` 的调用。
  - 允许来源里的记录之后继续变化（仍是 `sent`，或变成 `completed` / `incomplete`）。
  - `callId`、`runId`、`agentId`、`activationId`、`bindingId`、`kind`、`origin`、`requestedAt`、`requestRef` 这 9 个字段不能变。
  - 请求内容的字节长度和 SHA-256 必须等于 `requestRef` 里记的值。
  - 证据里保留 runtime 截止时的记录，迟到的结果不进入这次的证据。
- **`verifyEvidence`**（`evidence.ts:81`）：重新从来源收集一遍，比对 `calls`、`modelResponses`、`toolResults`、`artifacts`；每次调用用的绑定必须在 `preparedRun.bindings` 里；`origin` 必须等于 `preparedRun.evidenceOrigin`。`contextMeasurement` 为 `'wireMessages'` 时还比对每次调用的请求内容。
- **注册表**：`id@version` 重复就抛错。

## 测试

- 位置：`tests/lifecycle.test.ts`、`tests/timeout-evidence.test.ts`。只跑这个包：`corepack pnpm exec vitest run packages/environments`。2026-12-14 全部通过。
- 测试直接组合真实的 authoring、runtime 和 integrations，模型和网页请求由 integrations 的测试传输（`createTestIntegrations`）应答，不联网。
- 测试导入了 `packages/integrations/tests/fixtures.ts`、`packages/evaluation/tests/fixtures.ts`、`packages/runtime/tests/fixtures.ts`。前两个文件又导入了 `apps/server/credentials`。

## 纯网页版迁移要改的地方

依据[实施计划](../../docs/plans/browser-only/implementation-plan.md)阶段 1。`src/` 没有导入 `apps/server`。

| 位置 | Node 用法 | 用来做什么 |
| --- | --- | --- |
| `src/support.ts:1`、`:4` | `randomUUID` | `id()`：环境 id、证据 id；evaluation 也用它 |
| `src/evidence.ts:2`、`:32` | `createHash('sha256')` | 核对"运行截止"调用的请求内容摘要 |
| `src/evidence.ts:31` | `Buffer.from` | 把请求内容转成字节，取长度并求摘要 |

- `evidence.ts:32` 的摘要要和调用记录来源写下的 `requestRef.digest` 相等（`packages/integrations/src/evidence.ts:18`–`:19`）。两边要换成同一个同步 SHA-256，字节表示也要一致（现在是 `JSON.stringify` 结果的 UTF-8 字节）。本包没有用定时器。
- 测试经由别的包的 `tests/fixtures.ts` 间接依赖 `apps/server/credentials`。计划 2.3 节提到的"packages 测试文件引用 `apps/server/credentials`"处理完之前，删掉 `apps/server` 会让本包测试无法加载。
- 进程内回执是防伪手段的一部分。计划 2.1 节把防伪机制列为可删；删不删回执、怎么改 evaluation 的对应检查，移植判分时一并决定。
