# authoring：把学习者的方案校验并编译成可执行程序

## 它做什么

- 检查方案是否合规：结构、可用组件、工具和绑定、不许改的字段、接线、循环。
- 把复合组件展开成基础组件，找出循环区域，并证明"每条路径上这个输入都有值"。
- 产出 `Program`（交给 [runtime](../runtime/README.md) 执行）、源码映射，以及一份只读的 TypeScript 代码展示。
- 第 1–4 关的画布图有单独入口：先把画布图翻译成方案，再走同一个编译器。
- 第五关会话：计算配置指纹和内容摘要，压缩、展开会话存档里的证据。
- 纯计算。不联网，不读凭据，不调度运行，不替学习者修方案。

## 对外入口

`src/index.ts` 导出：

- `compile(solution, rules, registry, options?)`：编辑时用，返回 `CompileResult`。`validate(...)` 只返回诊断。
- `compileForExecution(...)`：运行前用。必须带 `baseline`、`bindingDescriptions`、`fixedInput`，缺一项返回 `EXECUTION_COMPILE_CONTEXT`。
- `compileSessionForExecution({ ..., profile })`：第五关用。`profile` 必须允许 `'session'` 用途，且 `profile.limits` 要和 `rules.limits` 一致。
- `compileCanvasForExecution(graph, rules, registry, { fixedInput, bindingDescriptions, dependencies? })`：第 1–4 关画布用，返回 `CanvasCompileResult`（含 `CanvasSourceMap`）。
- `canvasExplorationLimits(base, maxModelCalls?)`：画布运行的上限。
- `createMethodRevision(...)`、`canvasInputDigest(input)`、`semanticDigest(value)`：画布方案的身份和摘要，都是异步函数，摘要格式 `sha256:<hex>`。
- `expandFlow`、`renderCode(program, registry)`、`createProjectionHelpers(registry)`：展开复合组件、生成代码、执行生成的代码。
- `canonicalSessionConfiguration`、`configurationFingerprint`、`sessionContentDigest`、`inheritSessionCapability`：会话配置指纹和摘要。
- `compactSessionArchive`、`expandArchiveEvidence`、`expandEvidence`、`appendArchiveEvidence`、`archiveConfigurations`、`evidenceConfiguration`、`sameEvidenceEnvelope`、`isCompactEvidence`、`ConfigurationRegistry`：会话存档证据的压缩与展开。
- `deepFreeze`、`messageHistoryPolicies`、`resolveFixedPath`：小工具。

`fixtures/`（不经 `src/index.ts` 导出）：
- `index.ts`：样例方案 `connectModelFixture`、`composeMessagesFixture`、`callToolsFixture`、`compositeFixture`、`toolLoopFixture`、`nestedLoopFixture`，以及 `fixtureRules`、`fixtureInput` 和拼方案用的 `node` / `chain` / `solution`。
- `session.ts`：`sessionKernelFixture`、`sessionFixtureInput`、`sessionFixtureLimits`。`continuation.ts`：复合组件续接的样例和注册表。除了各包测试，`apps/web/src/editor/{loop,session,sharedcanvas}/harness/fixture.ts` 也导入 `index.ts` 和 `session.ts`。

## 主要文件

| 文件 | 内容 |
| --- | --- |
| `src/compiler.ts` | `compile` 主流程：结构校验、组件和绑定规则、不可改字段比对、端口和类型检查、依赖快照、冻结结果 |
| `src/expand.ts` | 复合组件展开，生成源码映射 |
| `src/graph.ts` | 可达性、循环区域识别、输出和 state 的可用性证明 |
| `src/projection.ts` | `renderCode` 生成代码；`createProjectionHelpers` 让生成的代码用同一套组件执行函数 |
| `src/canvas.ts` | 画布图 → 方案的翻译、画布专用检查、`CanvasSourceMap`、方案身份（`methodHash`） |
| `src/session.ts` | 会话配置的规范化文本、指纹、内容摘要、会话编译入口 |
| `src/session-archive.ts` | 存档证据的紧凑形式与完整形式互转 |
| `fixtures/capture-evidence.ts` | 离线脚本，不被任何文件导入 |

## 依赖谁、被谁依赖

- 依赖：`@agent-learning/contracts`；[capabilities](../capabilities/README.md)（`stableJson`、`javascriptLiteral`、各组件的配置校验器、`teachingComponent`、`canvasConnectionError`、`CanvasToolsConfig`）。
- 被依赖：
  - `apps/server`：`application.ts`、`canvas/service.ts`、`agent-sessions/` 下四个文件。
  - `apps/web/src`：`levels/loop-state.ts`、`levels/session/`、`workspace/session-controller.ts`、`session-recovery.ts`、`session-store.ts`，以及上面的 harness。
  - `packages/evaluation/src`（`preparation.ts`、`session-submission.ts`）、`packages/levels/src`（`canvas-budget.ts`、`session-control.ts`）。

## 关键规则与上限

- **只编译一个 Agent**：`compile` 只读 `solution.agents[0]`（`compiler.ts:51`）；画布入口生成的方案固定只有一个名为 `main` 的 Agent。
- **编辑能编译不等于可以运行**：运行前必须走三个 `…ForExecution` 入口之一。
- **结果不可变**：编译结果整体深度冻结。同样的输入和注册表得到同样的输出。
- **依赖快照的 `digest` 不是哈希**：是 `canonical-json:` 加规范化 JSON 全文（`compiler.ts:130`、`:133`，`session.ts:48`）。
- **出口**：每个出口正好一条控制边；`finish` 的 `done` 不能有出边，复合组件展开时映射出来的续接除外（`EXIT_COVERAGE`）。
- **输入**：引用声明为可选的输出一律拒绝（`OUTPUT_NOT_GUARANTEED`）。常量和固定输入要符合端口类型。
- **循环**（`graph.ts`）：每个环必须单入口（`IRREDUCIBLE_LOOP`、`LOOP_ENTRY`）；区域只能互不相交或完全嵌套（`OVERLAPPING_LOOPS`）；回边会清掉区域内输出的可用性，跨迭代传值只能用显式 state（`INPUT_NOT_AVAILABLE`、`STATE_NOT_AVAILABLE`）。
- **复合展开**（`expand.ts`）：子节点 id 是 `<用户节点 id>/<子节点 id>`；递归模板拒绝。
- **不超过关卡上限**：`llm.call` 的 `maxOutputTokens` 不能超过 `rules.limits.maxOutputTokens`；`tools.execute` 的 `maxRequests` 不能超过 `rules.limits.maxToolCalls`（`compiler.ts:155`、`:163`）。
- **画布专用**（`canvas.ts`）：
  - 节点 id 不能含 `/`；必须有"实际输出"节点。
  - `llm.call` 的 `messages` 和 `text` 只能接一个；"实际输出"只能接一种输入；一个输入只能有一个来源；一个控制出口只能有一个去向。
  - 图里有 `history.loop`、`branch.tools`、`messages.appendToolResults` 时，必须有学习者接的控制线（`EXPLICIT_CONTROL_REQUIRED`）。
  - 没有控制线时按数据依赖排序执行，只编译"实际输出"依赖到的节点，且只能有一个"实际输出"。
  - `history.loop` 翻译成两个 `state.write` 加一个 `history.read`；"实际输出"翻译成 `finish`。
- **画布运行上限**（`canvas.ts:11`）：模型调用是 2–6 的整数，默认 4；工具调用固定 4 次；时长固定 300 000 毫秒。
- **`methodHash`**（`canvas.ts:143`）：节点、连线、绑定排序后计算；连线 id 不参与；没有控制线时入口记为 `null`；编辑器状态和任务输入不参与。依赖快照、共享配置、上限参与。
- **配置指纹**（`session.ts:18`）：包含方案、展开后的程序（Agent、绑定、依赖快照的内容、循环区域、输入可用性）和上限；不含源码位置和依赖的 `digest`。`execution-profile/` 资源只取固定的 10 个字段，不含题目和判分配置。

## 测试

- 位置：`tests/`，6 个文件：`compiler`、`continuation`、`projection`、`session`、`session-archive`、`canvas-execution`。只跑这个包：`corepack pnpm exec vitest run packages/authoring`。2026-12-14 全部通过。
- `projection.test.ts` 和 `canvas-execution.test.ts` 用 `typescript` 检查并转译生成的代码，再实际执行；前者用了 `node:path` 和 `Buffer`，后者用了 `node:fs` 和 `node:path`。
- 测试用到 capabilities、runtime（含它的 `tests/fixtures.ts`）和 `packages/contracts/fixtures`。

## 纯网页版迁移要改的地方

依据[实施计划](../../docs/plans/browser-only/implementation-plan.md)。

- `src/` 没有用 Node API，也没有导入 `apps/server`。阶段 1 这里不用改。
- 摘要用的是异步的 `globalThis.crypto.subtle.digest('SHA-256', …)`（`canvas.ts:138`、`session.ts:27`），浏览器里原样可用。阶段 1 新增的同步 SHA-256 要和它算出同样的结果。
- `fixtures/capture-evidence.ts` 用了 `node:fs/promises`、`node:path`、`typescript`、`Buffer`，输出目录写死为 `docs/work-products/` 下一个已不存在的目录。它不在 `src/` 里，也没人导入；`apps/web/src` 导入的 `fixtures/index.ts` 和 `fixtures/session.ts` 不含 Node API。
- 后面几个阶段会碰到的写死之处：
  - 画布模型调用 2–6（`canvas.ts:12`）：计划要改成按关配置。
  - 单 Agent 假设（`compiler.ts:51`、`:198`，`canvas.ts` 固定生成 `main`）：子 Agent 关要改。
  - 配置指纹包含依赖快照的全部内容。计划的进度记录指出，关卡自带的教学文字因此会改变指纹；要不要去掉这条约束，需要明确决定。
- `session-archive.ts` 只搬运证据的 `envelope` 和 `content` 字段，自己不计算也不校验签名。计划在阶段 3 去掉签名、保留证据结构。
