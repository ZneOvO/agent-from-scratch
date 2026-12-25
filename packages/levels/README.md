# levels：课程目录、各关定义和任务数据

术语见 [CONTEXT.md](../../CONTEXT.md)，各关的现行行为见 [docs/levels](../../docs/levels/01-connect-model.md)。

## 它做什么

- 提供课程目录：已发布十一关（`connect-model`、`compose-messages`、`call-tools`、`build-loop`、`session-control`、`context-management`、`skills-resources`、`long-term-memory`、`coding-permissions`、`subagents`、`integrated`）的关卡清单、先修关系和课程版本（课程 `1.3.0`，产品 `0.11.0`；加第七到十一关没有改课程版本，前几关的方案指纹不变）。`UPCOMING_LEVELS` 现在是空的。
- 提供第 1–4 关画布用的练习轮数和正式题。
- 提供会话关卡的定义写法和登记表，以及第五到十关的定义：五轮方案推进、参考接线、示例输入、作品格式和固定题。
- 提供关与关之间的方案继承：把上一关通过的方案变成下一关的起点，不带对话和密钥。
- `server/` 把清单配上任务环境、判定和执行配置，组成后端注册用的关卡包。

## 对外入口

### `src/index.ts`：公开数据，前端和后端都导入

- 课程目录：`publishedPackages`、`courseMetadata`、`createLevelCatalog(packages?, metadata?)`，以及默认目录的 `getCourse` / `getLevel` / `getTeaching` / `getHint`。读取都返回副本，按 `id@version` 精确匹配。
- 画布题组：`getCanvasTaskSet(levelId)`、`getCanvasTask(levelId, caseId)`、`canvasFixedInput(currentInput, history?)`、`canvasLevelNumber(levelId)`、`CANVAS_LEVEL_IDS`、`CANVAS_TASKSET_VERSION`、`CANVAS_EVALUATOR_VERSION`。
- 画布上限：`canvasBudgetLimits(levelId, maxModelCalls?, policy?)` 算出一次运行的全部上限；`canvasPolicyForLimits(levelId, limits)` 反查一份旧上限属于哪套预算策略。
- 第五关方案：`importBuildLoopToSession(completion)` / `importBuildLoopExecution(solution)`（从第四关方案生成起点）、`advanceSessionSolution(previous, round)`（进入下一轮，方案原样：组件由学习者自己拿）、`sessionReached(solution)`（方案接到了第几轮，按接出来的效果算）、`sessionRoundReference(source, round)`（参考接线，先用学习者已经拿的）、`sessionRoundScope(solution, round)`（这一轮能改哪些端口）、`sessionControlRules(round?, maxModelCalls?, solution?, budgetPolicy?)`。
- 第五关画布：`sessionShelf(round)`（组件箱能拿哪几种、每种最多几张）、`sessionOpenedPorts(solution, round)`（带来的组件上能改的收数据的口）。
- 第五关看结果：`practisedByResult(round, steps, archive, archives)`（这个会话把这一轮做成过没有）、`provenSteps(solution, archives)`（现在这样接，真的跑出过效果的几步）。
- 第五关文字和输入：`sessionRoundInput(round, topic)`、`sessionArtifactFormat(topic)`、`sessionRoundLesson(round)`、`sessionFixedInput(...)`、`SESSION_ROUNDS`。
- 第五关作品：`SessionArtifactSchema`、`parseSessionArtifact(output, expected?)`、`compareSessionArtifacts(exercise, final)`、`sessionArtifactView`、`SESSION_PUBLIC_QUESTIONS`、`SESSION_ARTIFACT_LIMITS`。
- 会话关卡框架：`defineSessionLevel(definition)`、`SESSION_LEVELS`、`getSessionLevel(levelId)`、`roundOfSolution(definition, solution)`（方案做到第几轮：关卡写了 `reached` 就用它，没写按方案里有哪些组件算，也就是 `roundOfComponents`）、`roundPractised(definition, round, archive)`（这一轮算不算做过）、`completedRuns(archive)`（正常跑完的运行和它用的方案，给关卡自己判断用）。第五、六关的定义是 `sessionControlDefinition`、`contextManagementDefinition`。
- 第六关：`RAIN_NIGHT_INPUTS`（七条示例文字）、`nextRainInput(round, archive)`（这一步用哪条）、`materialReads(archive)`（读过哪些资料）、`COMPACTION_TRIALS`、`keptRequirements(messages)`（要求清单）、`parseRainNotice(output)`、`checkRainNotice(notice, output)`。
- 示例 Skill：`EXAMPLE_SKILLS`、`getExampleSkill(name)`。
- 第七关：`SKILLS_INPUTS`（三条示例文字）、`skillsReference(source, round)`（参考接线）、`withReadSkill(source, declaration)`（写好 read_skill 并同时登记到执行工具，传 `null` 是去掉）、`readSkillReady`、`runCalls` / `modelRequests` / `skillsInContext`（从存档里认出请求和读进上下文的正文）、`skillsDefinition`。
- 第八关：`MEMORY_INPUTS`（四段示例文字，第 4 段 `MEMORY_PROMPT` 是交付原文）、`memoryReference(source, round)`、`withMemoryTool`（加一个记忆工具并同时登记到执行工具）、`memoryToolReady`、`memoryCalls` / `notesOfRun`（一次运行里的记忆工具调用、第一次请求带了哪几条）；回信判定 `checkLetter`。
- 第九关：`DISPATCH_DRAFTS`（派件程序的三份底稿）、`initialProject`；`CODING_INPUTS`（五封示例信，`CODING_PROMPT` 是交付用的便条原文）、`PROJECT_TOOL_GROUPS` / `PROJECT_TOOL_EXAMPLES`（看程序的三样、改程序的两样）、`projectToolDeclaration` / `withProjectToolDeclaration` / `projectToolEnabled` / `withProjectToolEnabled`、`withProjectTool`（加一个并同时登记到执行工具）、`codingReference`、`testsLocked` / `dataGuarded` / `dataLocked`（测试锁上了、改和删派件记录要先问或者拒绝、都拒绝）、`DATA_RULE`（任务 5 加的那条规则）；权限策略的读写 `permissionPlacement`、`withPermissionSettings`、`withAddedPermissionRules`；从运行记录读请求的 `projectRequests`、`permissionRulesAdded`、`executedChangesUnder`、`lastTests` / `firstTests`、`sameAfterAddedRules`（方案只差确认卡上加的规则时算同一份）。
- 第十关：`YEAR_END_MATERIALS` / `YEAR_END_BOOKS`（三本意见簿和每本提得最多的三件事）；`SUBAGENTS_INPUTS`（四封示例信，`SUBAGENTS_PROMPT` 是交付用的便条原文）、`subagentsReference(source, round)`、`referenceRoster(round)`；帮手卡的读写 `rosterPlacement`、`rosterProblems`、`withRosterSettings`、`withAddedHelperRules`、`HELPER_EXAMPLES`（三张示例帮手卡）、`withDelegateToolUse` / `withDelegateTool`；旧方案里的“帮手名册”搬过来用 `withoutOldRoster`；帮手权限体检 `helperCheckup`、`crossEditsDenied`；从运行记录读帮手的 `runHelpers`、`helperChanges`、`mergedHelpers`、`testsAfterMerges`、`splitMerged`、`ranTogether`；定义 `subagentsDefinition`。
- 第七关的问答：`PARCELS_FAQ_PROMPT`（交付用的任务原文）、`parseParcelsFaq`、`checkParcelsFaq(faq, materials)`（逐条判定）。
- 第 1–4 关 v1 清单配套的函数（输入构造与校验、骨架、结果解析）：`connectModelInput`、`composeMessagesInput`、`parseLearningPlan`、`callToolsInput`、`normalizeTaskUrl`、`buildLoopSkeleton`、`buildLoopRules`、`parseKnowledgeCards`、`importCallToolsToBuildLoop` 等。

### `server/index.ts`：只在后端用，浏览器代码不要导入

- `BackendLevelPackage`：一关的公开内容 + 任务环境 + Judge + 执行配置（`ExecutionProfile`）+ `resolveCases`。
- `createCourseRegistration(options?)`：校验并注册全部关卡包，返回目录、环境注册表、Judge 注册表，以及 `resolveProfile` / `resolveAuthoring` / `resolveSessionLevel` / `validateRetainedInput` / `getExecutionProfile`。可以注入局部关卡包做测试。
- `createConnectModelPackage` 等五个工厂；`createSessionControlPackage(budgetPolicy?)` 可以取旧预算版本。
- `createSessionLevelPackage(definition, options)`：由会话关卡的定义生成关卡包。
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
| `src/session-level.ts`、`session-levels.ts` | 会话关卡的定义写法和登记表 |
| `src/session-control.ts` | 第五关：清单、五轮推进、参考接线、示例输入、教学正文，和它的定义 `sessionControlDefinition` |
| `src/session-results.ts` | 第五关看跑出来的结果：一轮做成没有 `practisedByResult`、规则认不出的接法有没有跑出过效果 `provenSteps` |
| `src/session-roles.ts` | 按接在哪认组件，不看编号：每一步接对没有 `sessionSteps`、第四关带来的一圈还在不在 `carriedLoop`、替做一步 `applySessionStep`、刚拿出来的一张卡 `newSessionCard`。第五关的参考方案（`session-control.ts`）从它搭 |
| `src/session-artifact.ts` | 作品格式、固定题、作品解析和前后对比 |
| `src/course-webpages.ts` | `COURSE_WEBPAGES`：课程会读到的真实网页地址，照这个列表生成快照（`corepack pnpm webpage-library:build`）。前五关换成驿站主线以后是空的。`ORIGINAL_WEBPAGES`：自己写的虚构资料，网址对应哪份原文（`corepack pnpm exec tsx scripts/build-original-webpages.ts`） |
| `src/context-management.ts` | 第六关：清单、五个任务的推进、参考接线、示例文字、每个任务怎样算做完、教学窗口和上限，和它的定义 |
| `src/context-roles.ts` | 第六关：看执行线认出循环里哪张 LLM Call 是叫她的、哪张是写摘要的，压缩那一串接到哪了 |
| `src/context-results.ts` | 第六关：从运行记录里认出压缩真的跑通过没有 |
| `src/rain-notice.ts` | 第六关的公告：交付用的任务原文、格式、逐条判定 |
| `src/rain-night.ts` | 第六关的判分数据：三份资料的名字和网址、13 个标准时间、两个标准答案 |
| `src/station-cabinet.ts` | 驿站资料柜的判分数据：五份资料的名字、主题和网址，10 条有标准答案的事实，4 道固定题。第 3–5 关的题面、判分和第五关的固定题都从这里取 |
| `src/skills-level.ts` | 第七关：清单、三个任务的推进、参考接线、read_skill 的设置、每个任务怎样算做完，和它的定义 `skillsDefinition` |
| `src/memory-level.ts` | 第八关：四段示例文字、三个记忆工具的设置、“长期记忆”放在哪、每个任务怎样算做完，和它的定义 `memoryDefinition` |
| `src/system-chain.ts` | 第七、八关：从系统提示顺着线走到消息组装，看“Skill 清单”和“长期记忆”在不在中间，先后不论 |
| `src/memory-letter.ts` | 第八关的回信：开头、字数、出处、保管天数、收不收钱，和判断哪条习惯是“称呼”“钱”的那两条 |
| `src/coding-level.ts` | 第九关：五轮推进（只把 Tool Use 换成 2.1.0，权限策略由学习者自己拿）、组件箱里给什么、五个项目工具的设置、参考答案、每轮怎样算做完、上限，和它的定义 `codingDefinition` |
| `src/dispatch-program.ts` | 第九、十关的派件程序：第九关三份底稿、第十关两份，原文在 `materials/dispatch-program/` |
| `src/modules.ts` | 画布上的四个模块（上下文组装、工具执行、答复处理、上下文压缩）：各有哪几个输入输出 `MODULES`、按任务露哪几个口 `modulePorts`；看组件做什么认出圈到哪 `findModules`、`moduleParts`，不看编号，也不和参考比；学习者选中几样，够不够、哪张不算 `recognise`，不够时的那句话也在这里 |
| `src/module-wires.ts` | 模块里外两段线。方案一直是卡接卡，`moduleWires` 把它读成画面上的线；接 `connectModuleWire`、剪 `cutModuleWires`、删卡 `dropModuleCards` 再写回方案。只接了一头的口有哪些 `openModulePorts` |
| `src/permission-settings.ts` | 第九关：找方案里的“权限策略”、读它和改它；每个 Tool Use 都接上没有 `guardSteps`，替做接上 `applyGuardStep` |
| `src/project-run.ts` | 第九关：从一次运行的记录里读出碰程序的请求、各自怎样了、测试结果、确认卡上加的规则；第十关：帮手的记录、帮手在副本里的改动、合并以后她跑的测试 |
| `src/subagents-level.ts` | 第十关：五轮推进、Tool Use 换 2.2.0、参考答案、每轮怎样算做完、上限、帮手权限体检，和它的定义 `subagentsDefinition` |
| `src/roster-settings.ts` | 第十关：读写 Tool Use 设置里的帮手卡和“同时几个”、写好并勾上“派发子代理”、把确认卡上加的规则写回帮手卡、三张示例帮手卡 |
| `src/old-roster.ts` | 旧方案里的“帮手名册”：打开时把卡搬进 Tool Use，再把这张卡拿掉 |
| `src/known-parts.ts` | 存着的旧方案现在还认不认得：组件还在不在，线接的口还在不在。认不得的，草稿从这一关的开头重来，通关记录不算，以前那次用的方案不给看 |
| `src/year-end.ts` | 第十关的三本意见簿：原文在 `src/year-end/`，生成的资料在 `materials/year-end/` |
| `src/parcels-faq.ts` | 第七关的问答：交付用的任务原文、格式、逐条判定 |
| `src/example-skills.ts` | 第七关的两份示例 Skill：`notice-card` 写告示、`faq-card` 出问答。`EXAMPLE_SKILLS` 里每份带着 `SKILL.md` 原文和读出来的名称、用途、正文。现在还没有关卡用它 |
| `materials/` | 虚构资料的原文。怎么写、改之前要看什么，见 [materials/README.md](materials/README.md) |
| `server/index.ts` | 关卡包类型、第一关关卡包、课程注册、依赖摘要 |
| `server/compose-messages.ts`、`call-tools.ts`、`build-loop.ts` | 第 2–4 关的 v1 Judge 和关卡包 |
| `server/session-level.ts` | 由定义生成会话关卡的关卡包 |
| `server/context-management.ts` | 第六关关卡包 |
| `server/skills-resources.ts` | 第七关关卡包 |
| `server/memory.ts` | 第八关关卡包 |
| `server/coding.ts` | 第九关关卡包 |
| `server/subagents.ts` | 第十关关卡包 |
| `server/session-control.ts` | 第五关关卡包 |
| `server/validation.ts` | 关卡包一致性检查 |

## 依赖谁、被谁依赖

- `src/` 依赖：`@agent-learning/contracts`、`zod`、`../authoring/src`（`expandFlow`、`canvasExplorationLimits`）、`../capabilities/src`（`createCapabilityRegistry`、`stableJson`）。
- `server/` 另外依赖：`../environments/src`、`../evaluation/src`。不用 Node 内置模块。
- 被依赖：
  - `apps/web/src`：画布工作台、第五关页面、方案继承、连接校验（都导入 `src/`）。
  - `apps/web/src/local-backend/`：课程目录、关卡登记（`server/`）、画布题组。
  - `packages/evaluation/src`：`canvas.ts`、`session-submission.ts`。
  - `scripts/tutorials`、`tests/`。
- 注意有一个环：`levels/server` → `evaluation/src` → `levels/src`。

## 关键规则与上限

- **两套关卡体系并存。**
  - v1 课程包：`LevelManifest` 加 `server/` 关卡包。它提供课程目录、关卡先修、方案继承和上限基数；第五关完全跑在这一套上。
  - v2 画布体系：`canvas-tasks.ts`。第 1–4 关实际用它，题组和判定版本都是 `4.0.0`。
  - 第 1–4 关的判分在 `packages/evaluation/src/canvas.ts`，不走 `server/` 里的 v1 Judge。
  - 第五关关卡包里的 Judge 只返回 `inconclusive`；真正的交付检查是 `createSessionSubmissionService`。
- **第 1–4 关画布数据**（`src/canvas-tasks.ts`）：练习 1 / 3 / 2 / 2 轮，正式题每关 1 道。第一关的那轮练习是任务 2，那道题是任务 3，两封来信在 `CONNECT_LETTERS`。第四关练习的两轮是同一个任务的两段，来信在 `LOOP_LETTERS`。
- **清单里残留的旧文字不是现行规则。** 第 1–4 关清单的 `teaching`、`hints`、`challenge.restrictions` 和 `server/` 里 v1 Judge 的提示语，写的是画布改版前的流程。例如第一关写着回复达到长度上限也通过，现行行为是这次运行直接失败。`courseMetadata.futureRoute` 里第 6–11 关的顺序和"导出"也是旧的。现行规则以 `canvas-tasks.ts`、evaluation 的画布判分和 [关卡文档](../../docs/levels/01-connect-model.md) 为准。
- **改文字会改身份。** 该改就改，旧成绩不用保，见[以前的成绩可以作废](../../docs/architecture.md#以前的成绩可以作废)。
  - 画布题组整份（含标题和要求文字）作为 `scenario` 依赖进入方案身份 `methodHash`（`apps/web/src/local-backend/canvas-service.ts`、`packages/authoring/src/canvas.ts`）。改了题组，已有成绩就对不上新方案。
  - 第五关清单里的教学正文和提示作为 `resource` 依赖进入配置指纹（`packages/authoring/src/session.ts`）。改一个字，已做好的作品就变成"旧方案做的"。学习者看到的文字放在前端，不在这里。新的会话关卡不把教学文字算进去。
  - 课程目录也在第五关的指纹里，所以固定成 0.5.0 的内容（`server/index.ts` 的 `COURSE_IDENTITY`）。目录文字、产品版本号可以随便改，这个常量不能改。
- **画布上限**（`canvasBudgetLimits`）：以 v1 清单的 `challenge.limits` 为基数，覆盖为模型调用默认 4（可选 2–6）、工具调用 4、最长 60 分钟。单次回复上限按预算策略取：现行策略最多 131072（默认 32768）；旧策略四关分别是 512 / 1024 / 512 / 2048。不传策略时按旧策略算。
- **第五关上限**：模型调用默认 6、可选 2–8（`SESSION_CONTROL_ADJUSTABLE_MODEL_CALLS`）；其余来自 contracts 的 `sessionControlLimits`。清单里公开的是最大值 8，执行配置里是默认值 6，`validatePackage` 检查两者对应。
- **第五关作品**（`SESSION_ARTIFACT_LIMITS`）：原文 24000 字；题号 64、题干 400、选项 80、解析 400、常见错误 200、知识点 200。每个主题 2 道固定题，题干一字不改。完整规则见 [第五关文档](../../docs/levels/05-session-and-control.md)。
- **方案继承不带历史。** `importBuildLoopExecution` 把课程题自带的历史消息清空。会话关卡之间的继承在 `apps/web/src/workspace/session-start.ts`：只用通关快照里的方案和模型选择。画布上摆的位置、起的名字、收好的模块也带过去，没收的替他收好。
- **每一关有自己的清单版本**：第 1–4 关是 `1.0.0`，第 5–11 关是 `3.0.0`（2026-12-23 循环里换成“本轮新增上下文”和“更新本轮上下文”，后面几关以前的会话接不上了）。先修关按课程里现在开放的那一版找，不要求和自己同版。以后要让一关以前的会话作废，就升它的版本。`maxAgents` 都是 1。

## 加一关会话关卡

先写好关卡细案并得到确认，再动手。

1. **定义**：在 `src/` 加一个文件，用 `defineSessionLevel({ … })` 写出轮次、主题、示例输入、交付选哪几次运行、继承哪一关和上限。轮次之间靠“新开放的组件”区分：方案里有第几轮的组件，就算做到第几轮。组件由学习者自己拿的关（现在是第五关）另写两样：`reached(solution)` 看接出来的效果说做到第几轮，`spares` 写哪几种没接线的当没放。没有新组件的轮次，`opens` 写空的，再写 `practised(archive)` 说明怎样算做完；有新组件的轮次也可以写，写了就听它的。一轮里有好几步、每步用不同示例文字的，写 `nextInput(round, archive)`。`scope()` 里写了 `focusNodeIds`，接线页就默认只显示这些组件。登记到 `src/session-levels.ts` 的 `SESSION_LEVELS`。
2. **课程目录**：清单加进 `src/index.ts` 的 `publishedPackages`，同时从 `UPCOMING_LEVELS` 删掉这一关。
3. **服务端包**：在 `server/` 调用 `createSessionLevelPackage(definition, …)`，加进 `server/index.ts` 的登记列表。`teachingInIdentity` 不要开。
4. **交付规则**：在 `packages/evaluation/src/` 写一份 `DeliveryRule`，登记到 `session-delivery.ts` 的 `DELIVERY_RULES`。记录对不对得上、运行有没有跑完、方案是不是同一个，公共检查已经做了，这里只写作品本身的要求。
5. **页面**：在 `apps/web/src/levels/session/level-NN/` 写一份 `SessionLevelPage`：每轮的文字、作品怎么读怎么显示。可选的有 `nextStep`（比框架更具体的下一步）、`context`（压缩和对比）、`story`（剧情和员工反应），第六关三样都用了。登记到 `pages.ts`。
6. **教学页和演示**：`apps/web/src/tutorials/` 加这一关的教学，`apps/web/src/demo/` 加回放。

`tests/integration/session-level-framework.test.ts` 会核对登记齐不齐。`tests/fixtures/session-level/notes.ts` 是一个最小的例子。

## 测试

- 位置：`packages/levels/tests/`。只跑这个包：`corepack pnpm exec vitest run packages/levels`。
- 各关从练习到通关的完整流程不在这里测，在 `apps/web/tests/local-backend-*.test.ts` 和 `tests/e2e/`。
- `session-control.test.ts` 要一份第四关通关快照，用 `tests/fixtures/level04/completion.ts` 现场生成。

## 以后要知道的

- **`server/` 这个目录名是旧的。** 里面是关卡登记、环境和判分器的装配，由页面里的本地后端直接使用，会进前端包。没有服务端了，名字还没改。
- 第 1–4 关的清单（`src/{connect-model,compose-messages,call-tools,build-loop}.ts`）里还留着画布改版前的教学文字和规则，和现行行为相反。画布和教学页不读它们，清单只提供课程目录和上限基数。
- `src/course-webpages.ts` 列出课程用到的网址。改了题目里的网址，要同时改它并重新生成网页库，`tests/course-webpages.test.ts` 会核对。
- 第六关起的新组件登记在 `packages/capabilities`，定义里的 `opens` 写上就行。
- 要上下文管理的关卡，在 `limits()` 里写 `contextWindowTokens`，其余由框架来做（见[本地后端的 README](../../apps/web/src/local-backend/README.md) “上下文和压缩”）。`tests/fixtures/session-level/compaction.ts` 是一个五轮的例子，参考接线、每轮放什么、怎样算做完都有。
- 要一次处理超过 2 个工具请求的关卡，要放宽 `tools.execute` 的配置上限，现在是 2。
