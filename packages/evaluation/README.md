# evaluation：判分

描述的是 0.4.0 的代码。通关规则见[评测设计](../../docs/evaluation.md)，术语见 [CONTEXT.md](../../CONTEXT.md)。

## 它做什么

本包里有三套互相独立的判定，都不另外调用模型给回答打分。

- **画布判分**（第 1–4 关在用）：读一次运行的运行记录，检查这一关的机制有没有真的用上、结果对不对。纯函数，不调用模型和工具。
- **会话关卡的交付检查**：读会话里已有的作品和运行记录，判断合不合格，不调用模型。公共的检查在 `delivery-check.ts`，每关写自己的规则。第五关的规则是 A、B 两份自测卷都合格，第六关是一份公告合格。
- **固定方案评测**：把方案、模型和案例固定下来，按 N 次 M 过的规则逐个案例执行并汇总。现有六关都是 1/1，没有关卡在用它，留给第十一关（3 次 2 过）。
- 另外提供 Judge 注册表：判定规则由各关卡包提供，本包不按 `levelId` 写分支（画布判分除外，它按关卡写了检查项）。

## 对外入口

### `src/index.ts`

- `gradeCanvasRun(payload, task)`：画布判分，返回 `CanvasGrade`（`success` / `failure` / `inconclusive`，带原因和可定位到组件的诊断）。`task` 传 `null` 表示练习轮。
- `createSessionDeliveryService({ requiredOrigin?, now? })`：交付检查，按快照里的关卡找规则。`check(snapshot)` 返回 `SubmissionReport` 和一份正式的 `EvaluationReport`。
- `createDeliveryCheck(rule, options)`：用一份 `DeliveryRule` 做出检查。`DELIVERY_RULES` 是登记表。`createSessionSubmissionService(options)` 是第五关那一份。
- `prepareEvaluation(request)`：编译方案并固定快照，返回 `{ snapshot, preparedRun, profile }`。
- `createEvaluationService({ runner, environments, judges, verifyRealSessionSources })`：固定方案评测服务，方法有 `startEvaluation`、`getEvaluation`、`waitEvaluation`、`resumeEvaluation`、`cancelEvaluation`、`acceptExistingAttempt`、`disposeSession`。
- `createJudgeRegistry(judges)`：按 `id@version` 登记 Judge，重复登记会抛错。

### `testing/index.ts`

- `createTestEvaluationService(options)`：同一个评测服务，但只接受来源全是 `test` 的配置和适配器。正式入口不导出它。

## 主要文件

| 文件 | 内容 |
| --- | --- |
| `src/canvas.ts` | 画布判分：运行记录完整性检查、四关各自的机制检查、寄信登记单和资料卡的结果检查 |
| `src/delivery-check.ts` | 会话关卡交付检查的公共部分：记录对得上、运行跑完、方案一致、成绩汇总；`DeliveryRule` 的写法 |
| `src/session-delivery.ts` | 每关规则的登记表 `DELIVERY_RULES` |
| `src/session-submission.ts` | 第五关自己的规则 |
| `src/context-submission.ts` | 第六关自己的规则：任务原文、资料读没读全、公告内容（内容调用 levels 的 `checkRainNotice`） |
| `src/coding-submission.ts` | 第九关自己的规则：便条原文和新对话、开始时是交付底稿、原测试全过、`tests/`和`data/`没动也没执行过改删、权限体检（站长在确认卡上加的规则先补进方案再查）。前三条（`checkProjectDelivery`）第十关也用 |
| `src/subagents-submission.ts` | 第十关自己的规则：前三条照第九关；帮手至少两次交回“办完”、第一次叫模型只有工牌和派活单（和点名的记忆）、两个文件分别由两个帮手合进来；帮手在副本里执行过的改删都在权限里；她在最后一次合并以后跑过测试；帮手权限体检（确认卡上加的规则先补进她的权限策略和帮手卡再查） |
| `src/unmerged-reason.ts` | 第十、十一关：要分头改的文件没合进来，照帮手记录说是哪个帮手没办成、为什么；自己的次数用完的指去“帮手”页调高或者改成不限，总次数用完的指去“运行设置”。只写原因，不管判过没过；都说清了的，第十一关第 6 条记上 `explained`，页面就不再指别的地方 |
| `src/pages-read.ts` | 这个会话里真的读到过哪些网页，两关共用 |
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
  - 不用 Node 内置模块。存档校验结构和交付检查服务接口从 `contracts` 导入。
- 被依赖：
  - `apps/web/src/local-backend/`：`canvas-service.ts`（画布判分）、`session-service.ts` 和 `session-submissions.ts`（第五关交付检查）。
  - `packages/levels/server`：`index.ts` 用 `createJudgeRegistry`，`session-control.ts` 转出 `createSessionSubmissionService`。
  - `testing/` 入口：`tests/architecture`。

## 关键规则与上限

### 画布判分（`src/canvas.ts`）

- 分两步。第一步查运行记录是否完整，不完整返回 `inconclusive`；第二步查机制和结果，不符合返回 `failure`。
- 第一步的内容：运行状态是 `completed`；调用记录齐全、不重复；每次调用都完整结束，没有被截断（`finishReason` 不是 `length`）；请求和回复内容的 SHA-256 摘要、字节数与记录里的引用一致；来源与快照一致。
- 四关共同的检查：题目的问题经过连线进入 LLM Call；实际输出收到了这次的结果。
- 第 1–3 关：模型只调用一次。第 1、2 关不能有工具调用。
- 第 2 关：之前的对话和这次的问题都经过消息组装，角色和顺序与题目一致；回答整段是 JSON，`goal` 含学习主题，两个数字对得上，`activities` 正好三条。
- 第 3 关：一次模型调用、一条 `read_webpage` 请求、一次成功读取，网址是题目指定的，Tool Use 的结果接到实际输出。
- 第 4 关：执行线真的绕回过循环历史的"再次执行"；"是否有工具请求"两个出口都走过，最后从"无请求"结束；工具结果更新进了本轮新增上下文（`round.append`），由循环历史收走接在后面，让后面的模型调用看得到；这封信要读的每一份都成功读到（别的读取失败了，只要回执交回了模型就不挡）。第 1 轮（寄厚信的信）回信不为空就行，不看里面的数字；没过时先说断在哪：没去取（`REPLY_WITHOUT_READING`）、没再叫她（`REPLY_NOT_CALLED_AGAIN`）、她没看到资料（`REPLY_NOT_SHOWN`）。第 2 轮和正式题另查两样：除了信里给的那一份，后面每一份都是在读到写着它网址的那份之后才去取的（`CHAIN_PAGE_MISSING`、`CHAIN_FOLLOW_REQUIRED`）；资料卡按 `sourceUrl` 认，每份资料正好一张，属于它的两项答案都对，多写的项不看。
- **写死在本文件里的数值**（第 4 关）：模型调用至少 2 次、不超过方案里的 `maxModelCalls`；工具调用最多 4 次（按一次运行累计）。每次回复提几条工具请求不限。
- 网页结果要有非空的标题和正文，`contentDigest` 要等于 `{title, textContent, blocks}` 的 SHA-256。

### 会话关卡的交付检查（`src/delivery-check.ts`，第五关的规则在 `src/session-submission.ts`）

- 每个主题三种结论：`incomplete`（材料缺失或对不上）优先于 `not_passed`，其次才是 `passed`。两个主题都 `passed` 才算通过；任一 `incomplete` 则整体 `incomplete`，不形成成绩。
- 默认只认来源为 `real` 的记录；`requiredOrigin: 'test'` 供测试环境用。
- 检查项：回答完整（没被截断、不是工具请求）；作品就是模型的原始回答；练习卷和自测卷来自两次不同的运行、配置指纹相同；练习卷已存进会话并出现在做自测卷那次的请求里；本会话有一次成功读取指定教程的记录，并且也在那次请求里；作品格式、固定题和前后对应（调用 levels 的 `parseSessionArtifact`、`compareSessionArtifacts`）。
- 读了别的网页是 `not_passed`；找不到读取记录是 `incomplete`。
- 自由题和解析的语义不验证，报告里固定带 `freeTextSemanticsVerified: false`。
- 上面几条里的练习卷、自测卷和教程是第五关的。逐条规则见[第五关文档](../../docs/levels/05-session-and-control.md)的"交付评测"和[第六关文档](../../docs/levels/06-context-and-compaction.md)的“交付”。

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
- 画布判分和交付检查的测试不在本包：前者在 `apps/web/tests/local-backend-canvas-runs.test.ts`，后者在 `tests/integration/level05-submission.test.ts`。
- 设置环境变量 `N05_CAPTURE_EVIDENCE=1` 或 `N05_TIMEOUT_EVIDENCE=1` 时，测试会往 `docs/work-products/` 写观察记录。这个目录已删除并被忽略，平时不要设。

## 后面几个阶段要改的地方

- 固定方案评测服务（`service.ts`）已经支持 N 次 M 过。第十一关开工时先定它是直接用还是改造。
- **防伪和教学规则是两回事**：成绩不防伪，但来源必须是 `real` 才算通关（演示标 `test`），交付检查里"确实读过指定教程"是教学规则，这两条要保留。
