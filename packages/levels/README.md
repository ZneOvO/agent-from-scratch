# levels：课程目录、各关定义和任务数据

描述的是 0.4.0 的代码。术语见 [CONTEXT.md](../../CONTEXT.md)，各关的现行行为见 [docs/levels](../../docs/levels/01-connect-model.md)。

## 它做什么

- 提供课程目录：已发布五关（`connect-model`、`compose-messages`、`call-tools`、`build-loop`、`session-control`）的关卡清单、先修关系和课程版本（课程 `1.2.0`，产品 `0.4.0`）。第 6–11 关没有注册。
- 提供第 1–4 关画布用的练习轮数和正式题。
- 提供第五关的五轮方案推进、参考接线、示例输入、作品格式和固定题。
- 提供关与关之间的方案继承：把上一关通过的方案变成下一关的起点，不带对话和密钥。
- `server/` 把清单配上任务环境、判定和执行配置，组成后端注册用的关卡包。

## 对外入口

### `src/index.ts`：公开数据，前端和后端都导入

- 课程目录：`publishedPackages`、`courseMetadata`、`createLevelCatalog(packages?, metadata?)`，以及默认目录的 `getCourse` / `getLevel` / `getTeaching` / `getHint`。读取都返回副本，按 `id@version` 精确匹配。
- 画布题组：`getCanvasTaskSet(levelId)`、`getCanvasTask(levelId, caseId)`、`canvasFixedInput(currentInput, history?)`、`canvasLevelNumber(levelId)`、`CANVAS_LEVEL_IDS`、`CANVAS_TASKSET_VERSION`、`CANVAS_EVALUATOR_VERSION`。
- 画布上限：`canvasBudgetLimits(levelId, maxModelCalls?, policy?)` 算出一次运行的全部上限；`canvasPolicyForLimits(levelId, limits)` 反查一份旧上限属于哪套预算策略。
- 第五关方案：`importBuildLoopToSession(completion)` / `importBuildLoopExecution(solution)`（从第四关方案生成起点）、`advanceSessionSolution(previous, round)`（进入下一轮，新组件留空待接）、`sessionRoundReference(source, round)`（参考接线）、`sessionRoundScope(solution, round)`（这一轮能改哪些端口）、`sessionControlRules(round?, maxModelCalls?, solution?, budgetPolicy?)`。
- 第五关文字和输入：`sessionRoundInput(round, topic)`、`sessionArtifactFormat(topic)`、`sessionRoundLesson(round)`、`sessionFixedInput(...)`、`SESSION_ROUNDS`。
- 第五关作品：`SessionArtifactSchema`、`parseSessionArtifact(output, expected?)`、`compareSessionArtifacts(exercise, final)`、`sessionArtifactView`、`SESSION_PUBLIC_QUESTIONS`、`SESSION_ARTIFACT_LIMITS`。
- 给后续关卡留的接口：`sessionControlRewardTemplate(source)`、`importSessionToContext(completion)`。
- 第 1–4 关 v1 清单配套的函数（输入构造与校验、骨架、结果解析）：`connectModelInput`、`composeMessagesInput`、`parseLearningPlan`、`callToolsInput`、`normalizeTaskUrl`、`buildLoopSkeleton`、`buildLoopRules`、`parseKnowledgeCards`、`importCallToolsToBuildLoop` 等。

### `server/index.ts`：只在后端用，浏览器代码不要导入

- `BackendLevelPackage`：一关的公开内容 + 任务环境 + Judge + 执行配置（`ExecutionProfile`）+ `resolveCases`。
- `createCourseRegistration(options?)`：校验并注册全部关卡包，返回目录、环境注册表、Judge 注册表，以及 `resolveProfile` / `resolveAuthoring` / `resolveSessionLevel` / `validateRetainedInput` / `getExecutionProfile`。可以注入局部关卡包做测试。
- `createConnectModelPackage` 等五个工厂；`createSessionControlPackage(budgetPolicy?)` 可以取旧预算版本。
- `validatePackage(level, profile, context)`：检查版本、视图、教学正文、能力、工具、环境、Judge、上限和先修是否对得上。
- `dependency(kind, ref, value)`：生成带 SHA-256 摘要的依赖快照。
- `createSessionSubmissionService`：从 [evaluation](../evaluation/README.md) 转出。

## 主要文件

| 文件 | 内容 |
| --- | --- |
| `src/index.ts` | 已发布关卡列表、课程元数据、目录工厂 |
| `src/canvas-tasks.ts` | 第 1–4 关的练习轮数、正式题、每题的期望值 |
| `src/canvas-budget.ts` | 画布运行上限的计算和预算策略反查 |
| `src/connect-model.ts`、`compose-messages.ts`、`call-tools.ts`、`build-loop.ts` | 第 1–4 关的 v1 清单、骨架方案、输入校验、教学正文和提示 |
| `src/session-control.ts` | 第五关清单、五轮推进、参考接线、示例输入、教学正文 |
| `src/session-artifact.ts` | 作品格式、固定题、作品解析和前后对比 |
| `src/course-webpages.ts` | `COURSE_WEBPAGES`：课程会读到的 5 个网页地址。课程网页库照这个列表生成快照（`corepack pnpm webpage-library:build`） |
| `server/index.ts` | 关卡包类型、第一关关卡包、课程注册、依赖摘要 |
| `server/compose-messages.ts`、`call-tools.ts`、`build-loop.ts` | 第 2–4 关的 v1 Judge 和关卡包 |
| `server/session-control.ts` | 第五关关卡包；按方案里有哪些会话组件判断是第几轮 |
| `server/session-legacy-v1.json` | 旧预算（单次回复 4096 token）下第五关的清单和依赖内容，原样冻结 |
| `server/validation.ts` | 关卡包一致性检查 |

## 依赖谁、被谁依赖

- `src/` 依赖：`@agent-learning/contracts`、`zod`、`../authoring/src`（`expandFlow`、`canvasExplorationLimits`）、`../capabilities/src`（`createCapabilityRegistry`、`stableJson`）。
- `server/` 另外依赖：`../environments/src`、`../evaluation/src`。不依赖 `apps/server`，不用 Node 内置模块。
- 被依赖：
  - `apps/web/src`：画布工作台、第五关页面、方案继承、连接校验（都导入 `src/`）。
  - `apps/server/src`：`application.ts`、`canvas/service.ts`、`production.ts`。
  - `packages/evaluation/src`：`canvas.ts`、`session-submission.ts`。
  - `scripts/tutorials`、`tests/`。
- 注意有一个环：`levels/server` → `evaluation/src` → `levels/src`。

## 关键规则与上限

- **两套关卡体系并存。**
  - v1 课程包：`LevelManifest` 加 `server/` 关卡包。它提供课程目录、关卡先修、方案继承和上限基数；第五关完全跑在这一套上。
  - v2 画布体系：`canvas-tasks.ts`。第 1–4 关实际用它，题组和判定版本都是 `2.0.0`。
  - 第 1–4 关的判分在 `packages/evaluation/src/canvas.ts`，不走 `server/` 里的 v1 Judge。
  - 第五关关卡包里的 Judge 只返回 `inconclusive`；真正的交付检查是 `createSessionSubmissionService`。
- **第 1–4 关画布数据**（`src/canvas-tasks.ts`）：练习 1 / 4 / 1 / 3 轮，正式题 2 / 3 / 2 / 2 道。
- **清单里残留的旧文字不是现行规则。** 第 1–4 关清单的 `teaching`、`hints`、`challenge.restrictions` 和 `server/` 里 v1 Judge 的提示语，写的是画布改版前的流程。例如第一关写着回复达到长度上限也通过，现行行为是这次运行直接失败。`courseMetadata.futureRoute` 里第 6–11 关的顺序和"导出"也是旧的。现行规则以 `canvas-tasks.ts`、evaluation 的画布判分和 [关卡文档](../../docs/levels/01-connect-model.md) 为准。
- **改文字会改身份，动之前先想清楚。**
  - 画布题组整份（含标题和要求文字）作为 `scenario` 依赖进入方案身份 `methodHash`（`apps/server/src/canvas/service.ts`、`packages/authoring/src/canvas.ts`）。改了题组，已有成绩就对不上新方案。
  - 第五关清单里的教学正文和提示作为 `resource` 依赖进入配置指纹（`packages/authoring/src/session.ts`）。改一个字，已做好的作品就变成"旧方案做的"。学习者看到的文字放在前端，不在这里。
- **画布上限**（`canvasBudgetLimits`）：以 v1 清单的 `challenge.limits` 为基数，覆盖为模型调用默认 4（可选 2–6）、工具调用 4、最长 300 秒。单次回复上限按预算策略取：现行策略 8192；旧策略四关分别是 512 / 1024 / 512 / 2048。不传策略时按旧策略算。
- **第五关上限**：模型调用默认 6、可选 2–8（`SESSION_CONTROL_ADJUSTABLE_MODEL_CALLS`）；其余来自 contracts 的 `sessionControlLimits`。清单里公开的是最大值 8，执行配置里是默认值 6，`validatePackage` 检查两者对应。
- **第五关作品**（`SESSION_ARTIFACT_LIMITS`）：原文 24000 字；题号 64、题干 400、选项 80、解析 400、常见错误 200、知识点 200。每个主题 2 道固定题，题干一字不改。完整规则见 [第五关文档](../../docs/levels/05-session-and-control.md)。
- **方案继承不带历史。** `importBuildLoopExecution` 把课程题自带的历史消息清空；`importSessionToContext` 只接受带交付记录的第五关通关快照。
- **只支持清单版本 `1.0.0`**，`maxAgents` 都是 1。

## 测试

- 位置：`packages/levels/tests/`。只跑这个包：`corepack pnpm exec vitest run packages/levels`。
- `connection`、`compose`、`tools`、`build-loop` 四个测试通过 `tests/fixtures/` 下的测试应用走完整的后端流程，所以间接依赖 `apps/server`。
- 全部通过。`session-control.test.ts` 有 5 个用例需要一份第四关通关快照，现在用 `tests/fixtures/level04/completion.ts` 现场生成（原来读的真实快照不在仓库里，2026-12-14 决定不取回，见[实施计划](../../docs/plans/browser-only/implementation-plan.md) 9.9 节）。

## 纯网页版迁移：做到哪了，还要改什么

依据[实施计划](../../docs/plans/browser-only/implementation-plan.md)第 2.2、2.4 节和阶段 1–3。

- **阶段 1（2026-12-14）已做完**：
  - `server/index.ts` 的 `dependency()` 和 `server/build-loop.ts` 的 `buildLoopTrustedPages` 改用 `contracts` 的 `sha256Hex`，参与摘要的内容不变。
  - `ApplicationRegistration`、`RetainedAttempt` 等类型搬到了 `contracts` 的 `registration.ts`，`server/` 不再引用 `apps/server`。
  - 新增 `src/course-webpages.ts`。`tests/course-webpages.test.ts` 检查：第 1–4 关题目里出现的 docs.python.org 地址和这个列表完全一致；正式的快照目录存在时，快照要和列表一一对应、都是真实抓取的、摘要对得上。**正式快照目录 2026-12-14 时还不存在**，后一条检查暂时不运行。
  - `src/` 和 `server/` 都进了边界检查（`pnpm lint`）：不能导入 Node 模块和后端代码。
- **`server/` 这个目录名**：按目标架构，本地后端在浏览器里运行并直接使用本包，`server/` 的代码也会进前端包。[评测设计](../../docs/evaluation.md)已明确不防作弊，所以可以这样做，但目录名和"浏览器代码不要导入"的说法要跟着改。
- 课程和关卡目录改为前端直接从本包导入，不再经过 `/courses`、`/levels` 两条路由。
- 测试里的 `node:crypto`（`randomUUID`）、`node:fs/promises` 和对 `tests/fixtures` 测试应用的依赖要一并改写。
- 后续关卡（第 6–11 关）建在第五关这一套上，阶段 6 会把第五关专用的轮次、文案和交付检查抽成通用框架；到时本包的 `session-control.ts` 是主要改动对象。
