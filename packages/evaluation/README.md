# evaluation：判分

描述的是 0.4.0 的代码。通关规则见[评测设计](../../docs/evaluation.md)，术语见 [CONTEXT.md](../../CONTEXT.md)。

## 它做什么

本包里有三套互相独立的判定，都不另外调用模型给回答打分。

- **画布判分**（第 1–4 关在用）：读一次运行的运行记录，检查这一关的机制有没有真的用上、结果对不对。纯函数，不调用模型和工具。
- **第五关交付检查**：读 A、B 两个会话已有的作品和运行记录，判断两份自测卷是否都合格。同样不调用模型。
- **固定方案评测**：把方案、模型和案例固定下来，按 1/1 或 5/4 规则逐个案例执行并汇总。现有五关的清单都是 1/1；前端只有 `apps/web/src/levels/loop-controller.ts` 还在调用它，[实施计划](../../docs/plans/browser-only/implementation-plan.md)第 2.1 节把这个文件列为没有挂载的旧界面。
- 另外提供 Judge 注册表：判定规则由各关卡包提供，本包不按 `levelId` 写分支（画布判分除外，它按关卡写了检查项）。

## 对外入口

### `src/index.ts`

- `gradeCanvasRun(payload, task)`：画布判分，返回 `CanvasGrade`（`success` / `failure` / `inconclusive`，带原因和可定位到组件的诊断）。`task` 传 `null` 表示练习轮。
- `canvasReturnedHistory(payload)`：从运行输出里取出消息列表，第四关练习第 1 轮的结果给第 2 轮接着用。
- `createSessionSubmissionService({ requiredOrigin?, now? })`：第五关交付检查，`check(snapshot)` 返回 `SubmissionReport` 和一份 1/1 的 `EvaluationReport`。
- `prepareEvaluation(request)`：编译方案并固定快照，返回 `{ snapshot, preparedRun, profile }`。
- `createEvaluationService({ runner, environments, judges, verifyRealSessionSources })`：固定方案评测服务，方法有 `startEvaluation`、`getEvaluation`、`waitEvaluation`、`resumeEvaluation`、`cancelEvaluation`、`acceptExistingAttempt`、`disposeSession`。
- `createJudgeRegistry(judges)`：按 `id@version` 登记 Judge，重复登记会抛错。

### `testing/index.ts`

- `createTestEvaluationService(options)`：同一个评测服务，但只接受来源全是 `test` 的配置和适配器。正式入口不导出它。

## 主要文件

| 文件 | 内容 |
| --- | --- |
| `src/canvas.ts` | 画布判分：运行记录完整性检查、四关各自的机制检查、学习计划和知识卡片的结果检查 |
| `src/session-submission.ts` | 第五关交付检查，并生成正式评测报告 |
| `src/preparation.ts` | 评测前的编译与快照固定 |
| `src/service.ts` | 固定方案评测的调度：槽位、尝试、补测、取消、接受结果 |
| `src/registry.ts` | Judge 注册表 |
| `testing/index.ts` | 测试专用的评测服务工厂 |
| `tests/fixtures.ts` | 测试台：真实的编译和运行引擎，加测试替身的模型传输 |

## 依赖谁、被谁依赖

- 依赖：
  - `@agent-learning/contracts`。
  - `../authoring/src`：`compileForExecution`、`configurationFingerprint`、`sessionContentDigest`。
  - `../capabilities/src/schema`：`stableJson`。
  - `../environments/src`：`runner`（尝试执行与回执）、`evidence`（`verifyEvidence`）、`support`（`canonical`、`id`、`now` 等）。
  - `../levels/src`：`canvas-tasks`、`session-artifact`、`build-loop`、`call-tools`。
  - `apps/server/src/agent-sessions/authentication`（运行时导入存档校验结构）和 `submission`（类型）。这是反向依赖，见最后一节。
  - `node:crypto`。
- 被依赖：
  - `apps/server/src`：`canvas/service.ts`（画布判分）、`production.ts`、`application.ts`、`registration.ts`。
  - `packages/levels/server`：`index.ts` 用 `createJudgeRegistry`，`session-control.ts` 转出 `createSessionSubmissionService`。
  - `testing/` 入口：`apps/web/src/workspace/component-details/harness/server.ts`、`scripts/tutorials/recording/server.ts` 和 `tests/`。

## 关键规则与上限

### 画布判分（`src/canvas.ts`）

- 分两步。第一步查运行记录是否完整，不完整返回 `inconclusive`；第二步查机制和结果，不符合返回 `failure`。
- 第一步的内容：运行状态是 `completed`；调用记录齐全、不重复；每次调用都完整结束，没有被截断（`finishReason` 不是 `length`）；请求和回复内容的 SHA-256 摘要、字节数与记录里的引用一致；来源与快照一致。
- 四关共同的检查：题目的问题经过连线进入 LLM Call；实际输出收到了这次的结果。
- 第 1–3 关：模型只调用一次。第 1、2 关不能有工具调用。
- 第 2 关：之前的对话和这次的问题都经过消息组装，角色和顺序与题目一致；回答整段是 JSON，`goal` 含学习主题，两个数字对得上，`activities` 正好三条。
- 第 3 关：一次模型调用、一条 `read_webpage` 请求、一次成功读取，网址是题目指定的，Tool Use 的结果接到实际输出。
- 第 4 关：执行线真的绕回过循环历史的"再次执行"；"是否有工具请求"两个出口都走过，最后从"无请求"结束；工具结果经历史回传让后面的模型调用看得到；知识卡片的主题、来源和答案都对。
- **写死在本文件里的数值**（第 4 关）：模型调用至少 2 次、不超过方案里的 `maxModelCalls`；工具调用最多 4 次；每次回复最多 2 条工具请求。放开引擎上限时这里要一起改。
- 网页结果要有非空的标题和正文，`contentDigest` 要等于 `{title, textContent, blocks}` 的 SHA-256。

### 第五关交付检查（`src/session-submission.ts`）

- 每个主题三种结论：`incomplete`（材料缺失或对不上）优先于 `not_passed`，其次才是 `passed`。两个主题都 `passed` 才算通过；任一 `incomplete` 则整体 `incomplete`，不形成成绩。
- 默认只认来源为 `real` 的记录；`requiredOrigin: 'test'` 供测试环境用。
- 检查项：回答完整（没被截断、不是工具请求）；作品就是模型的原始回答；练习卷和自测卷来自两次不同的运行、配置指纹相同；练习卷已存进会话并出现在做自测卷那次的请求里；本会话有一次成功读取指定教程的记录，并且也在那次请求里；作品格式、固定题和前后对应（调用 levels 的 `parseSessionArtifact`、`compareSessionArtifacts`）。
- 读了别的网页是 `not_passed`；找不到读取记录是 `incomplete`。
- 自由题和解析的语义不验证，报告里固定带 `freeTextSemanticsVerified: false`。
- 逐条规则见[第五关文档](../../docs/levels/05-session-and-control.md)的"交付评测"。

### 固定方案评测（`src/service.ts`、`src/preparation.ts`）

- 评测规则只有两种：1 次 1 过、5 次 4 过（`packages/contracts/src/levels.ts`）。案例数必须等于次数。
- 所有槽位都有被接受的结果才算 `completed`；成功数达到要求为 `passed`。已经能定输赢也会把剩下的槽位跑完。
- `inconclusive` 的尝试不被接受。补测要显式调用 `resumeEvaluation`，每个槽位最多 3 次尝试（初次加 2 次）；已接受的结果不能替换。
- 取消后保留已接受的结果，整轮回到 `incomplete`。
- `acceptExistingAttempt` 给一次已完成的运行直接判分，不再调用模型；只支持 1/1，同一次运行只能判一次。
- 执行上限必须和编译规则里的上限完全一致；快照必须是 `prepareEvaluation` 发出的同一个对象。
- 正式服务要求来源是 `real`、通过 `verifyRealSessionSources`，并且成功结论至少对应一次完成的真实调用。
- 状态都在内存里，进程重启就没了。

## 测试

- 位置：`packages/evaluation/tests/`，覆盖固定方案评测和超时判定。只跑这个包：`corepack pnpm exec vitest run packages/evaluation`。
- 2026-12-14 的已知失败清单里没有本包的用例。
- 画布判分和交付检查的测试不在本包：前者在 `apps/server/tests/canvas-runs.test.ts`，后者在 `tests/integration/level05-submission.test.ts`。
- 设置环境变量 `N05_CAPTURE_EVIDENCE=1` 或 `N05_TIMEOUT_EVIDENCE=1` 时，测试会往 `docs/work-products/` 写观察记录。这个目录已删除并被忽略，平时不要设。

## 纯网页版迁移要改的地方

依据[实施计划](../../docs/plans/browser-only/implementation-plan.md)第 2.1、2.2、2.4 节和阶段 1、3、6。

- **反向依赖 `apps/server`**（阶段 1 先处理）：`src/session-submission.ts` 在运行时导入 `ArchivedCallSchema`、`ArchivedGroupSchema`、`ArchivedRequestSchema`、`ArchivedReportSchema`，并引用 `SessionSubmissionService` 类型。计划要求把存档校验结构移到 `contracts`。
- **`node:crypto`**：
  - `src/canvas.ts`：`createHash` 两处（调用内容摘要复核、网页 `contentDigest`），`Buffer.byteLength` 一处。
  - `src/session-submission.ts`：`createHash` 一处（`bytesDigest`），`randomUUID` 两处。
  - 计划的做法：摘要改用 `contracts` 里自带的同步 SHA-256，参与摘要的输入逐字节不变；`randomUUID` 改 `crypto.randomUUID()`；`Buffer` 改 `TextEncoder`。
- **间接的 Node 依赖**：`service.ts`、`preparation.ts` 用的 `../environments/src/support`（`randomUUID`）和 `evidence`（`createHash`、`Buffer`）在 environments 包里，要一起处理。
- **防伪和教学规则要分开**：计划把"证据摘要复核"列为可以删除的防伪机制；来源必须是 `real` 这条要保留，体验模式标 `test`，不计成绩。交付检查里"确实读过指定教程"是教学规则，也要保留。
- **第五关不再签名**（阶段 3）：保留证据结构，因为交付检查要读它；恢复时直接接受本地存档。
- **评测规则写死**：1/1 和 5/4 在 `contracts` 里是两个字面量。第 11 关的 3 次 2 过需要改合约，阶段 6 改成通用的"N 次 M 过"。
- **测试**：`tests/fixtures.ts` 和 `tests/evaluation.test.ts` 导入了 `apps/server/credentials`，`fixtures.ts` 用了 `Buffer`；外面那两份画布判分和交付检查的测试也要跟着本地后端搬家。
