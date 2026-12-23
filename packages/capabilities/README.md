# capabilities：能力组件的定义、校验和执行函数

## 它做什么

- 注册全部能力组件。每个组件有：定义（端口、出口、配置结构、给界面用的字段说明）、配置和端口的校验器、执行函数或展开模板、代码投影。
- 提供唯一的内置注册表。[authoring](../authoring/README.md) 编译时查它，[runtime](../runtime/README.md) 执行时也查它。
- 定义第 1–4 关画布上的 11 个教学组件和它们的端口，提供连线是否合法的检查。
- 提供几个公用工具：`stableJson`（键排序后的规范 JSON）、`matchesSchema`（JSON Schema 子集校验）。
- 组件执行函数只通过 runtime 给的句柄（`context.model`、`context.tools`、`context.session`）接触外部。自己不联网，不重试，不保存历史。

## 对外入口

`src/index.ts` 导出：

- `createCapabilityRegistry()`：内置注册表。`builtinRegistrations()`：全部注册项。`StaticCapabilityRegistry`：注册表的实现类，测试里用它建自定义注册表。
- 配置校验器：`MessagesConfig`、`ModelConfig`、`ToolsConfig`、`StateConfig`、`BranchConfig`、`ConversationConfig`、`LoopToolsConfig`、`ToolLoopConfig`、`SessionControlConfig`、`CanvasModelConfig`、`CanvasSystemConfig`、`CanvasToolsConfig`、`PermissionToolsConfig`（Tool Use 2.1.0，在 `src/permissions.ts`）。
- `stableJson`、`matchesSchema`。
- 画布：`TEACHING_COMPONENTS`（第 1–4 关的）、`CANVAS_COMPONENTS`（再加会话关的）、`ROUND_COMPONENTS`、`teachingComponent(kind, version)`、`teachingComponentsForLevel(level)`、`canvasPort`、`canvasConnectionError`、`connectCanvasEdge`（给 `fanIn`，执行线的一个入口能收好几根；会话关开，第 1–4 关不开）。
- 画布数量规则：`TEACHING_SINGLETON_KINDS`、`teachingQuantity`（给 `limits`，就照关卡给的每种最多几张）、`teachingQuantityDiagnostics`。

别的包还直接导入 `src/schema`（`stableJson`、`javascriptLiteral`、`parseArguments`、配置校验器）和 `src/teaching`。其中 `javascriptLiteral`、`parseArguments` 没有从 `src/index.ts` 导出。

## 已注册的组件（共 46 项）

| 版本 | 基础组件 | 复合组件 |
| --- | --- | --- |
| 1.0.0 | `messages.build`、`llm.call`、`tools.requests`、`tools.execute`、`messages.appendToolResults`、`state.write`、`branch`、`finish` | `conversation.call` |
| 1.0.0（会话） | `session.load`、`session.save`、`session.takeSupplements`、`session.readSupplements`、`session.nextTask` | `session.control` |
| 1.0.0（上下文） | `context.read`、`context.split`、`context.update`、`context.check` | `context.management` |
| 1.0.0（Skill） | `skills.list` | `skills.resources` |
| 1.0.0（记忆） | `memory.notes` | `memory.longTerm` |
| 1.0.0（权限） | `tools.permissions` | `coding.guarded` |
| 1.0.0（帮手） | `agents.roster` | `agents.delegated` |
| 1.1.0（工具循环） | `tools.requests`、`tools.execute`、`messages.appendToolResults` | `tool.loop` |
| 2.0.0（画布） | `input.current`、`input.history`、`system.prompt`、`messages.build`、`tools.define`、`llm.call`、`tools.execute`、`round.context`、`round.append`、`history.read`、`branch.tools`；`messages.appendToolResults` 还登记着，画布不认了 | — |
| 2.1.0（第九关的 Tool Use） | `tools.execute` | — |
| 2.2.0（第十关的 Tool Use） | `tools.execute` | — |

- 同一个 id 的不同版本是不同的组件，行为不同，按节点的 `version` 取。
- **两个组件都叫“本轮新增上下文”，不是一回事。** 画布上的是 `round.context`，只放东西；往里加的是 `round.append`（更新本轮上下文）。`messages.appendToolResults` 是旧的，收两样、替人组装，关卡里没人用了，和老形状一起删。怎么换见[细案](../../docs/plans/learner-experience/session-canvas-spec.md)。
- “读取补充”用的是 `session.readSupplements`：没有输入，交出的补充单独算一种（`supplements`），出口 `take`、`empty`。旧的 `session.takeSupplements` 还登记着，关卡里没人用了。
- 画布上的"循环历史"（`history.loop`）和"实际输出"（`output`）不是注册组件，由 authoring 编译时翻译成 `state.write` + `history.read` 和 `finish`。

## 主要文件

| 文件 | 内容 |
| --- | --- |
| `src/registry.ts` | 组装全部注册项；`StaticCapabilityRegistry`；`conversation.call`、`tool.loop` 的展开模板 |
| `src/primitives.ts` | 1.0.0 和 1.1.0 基础组件的执行函数 |
| `src/schema.ts` | 配置校验器、`matchesSchema`、`stableJson`、`javascriptLiteral`、`parseArguments` |
| `src/metadata.ts` | 把 Zod 校验器转成公开的 JSON Schema 子集；配置字段的中文标签和说明 |
| `src/session.ts` | 五个 `session.*` 组件和 `session.control`；学习者能拿的四种在画布上的样子是 `SESSION_COMPONENTS`，并在 `CANVAS_COMPONENTS` 里 |
| `src/round.ts` | “本轮新增上下文”和“更新本轮上下文”；它们在画布上的样子是 `ROUND_COMPONENTS`，并在 `TEACHING_COMPONENTS` 里 |
| `src/context.ts` | 四个 `context.*` 组件和 `context.management` |
| `src/skills.ts` | `skills.list`（Skill 清单）和第七关的通关奖励 `skills.resources` |
| `src/memory.ts` | `memory.notes`（记忆）和第八关的通关奖励 `memory.longTerm` |
| `src/permissions.ts` | `tools.permissions`（权限设置）和第九关的 Tool Use 2.1.0（`tools.execute`，多一个“权限”输入） |
| `src/teaching.ts` | 教学组件清单和端口、连线检查、2.0.0 组件的注册 |
| `src/teaching-quantity.ts` | "每张画布只能有一个"的组件清单和诊断 |

## 依赖谁、被谁依赖

- 依赖：`@agent-learning/contracts`、`zod`。
- 被依赖：
  - `packages/authoring`（`src` 和 `fixtures`）、`packages/runtime/src`（`runtime.ts`、`session.ts`）。
  - `packages/evaluation/src/session-submission.ts`、`packages/levels/src`（`canvas-budget.ts`、`session-control.ts`）、`packages/levels/server/index.ts`。
  - `apps/web/src`：编辑器、工作台、第五关页面和 `local-backend/`。

## 关键规则与上限

- **注册表**（`registry.ts:74`）：构造时逐项校验，`id@version` 重复就抛错；构造之后不能增删。
- **口按种类对**：两头一样才接得上。输入口写了 `accepts` 的，收它列出的几种。全部的口里只有 `round.append` 的 `content` 写了：她的话、工具结果、补充。整叠的消息（`messages`）接不上。
- **`stableJson` 是摘要的基础**：authoring 的方案身份和配置指纹、runtime 的会话摘要都对它的输出求哈希，很多相等比较也靠它。改它的排序或格式会改变所有这些摘要。
- **配置不做默认值填充，也不做类型转换**：所有配置校验器都是严格对象，多一个字段就不通过。
- **工具请求数**：`tools.execute` 各个版本的设置里都没有“每次回复最多几条”这一项（2026-12-21 去掉了 `maxRequests`）。一次运行一共能处理几条由运行引擎按本关的 `maxToolCalls` 管。旧数据里存着的 `maxRequests` 用 `teaching.ts` 的 `dropStaleRequestCap` 在打开时拿掉。
- **1.0.0 的 `tools.execute`**：先整批检查数量、重复 id、工具名、参数；有一条不合法，整批都不执行，全部返回错误结果。
- **1.1.0 和 2.0.0 的 `tools.execute`、`messages.appendToolResults`**：自己不执行，转交 `context.tools.executeBatch` / `appendResults`。句柄不存在时报 `TOOL_BATCH_HANDLE` / `TOOL_APPEND_HANDLE`。
- **`messages.appendToolResults`（2.0.0，画布上原来叫“本轮新增上下文”）**：只收 LLM Call 的“原始响应”和 Tool Use 的“工具结果”，只交出这一圈新增的几条：她的回复，后面是每条工具结果。1.1.0 的旧版本还多一个 `messages` 输入，交出的是整串。
- **`state.write` 的三种做法**：`set` 整份换掉；`append` 把一串接在已经存着的那一串后面，没有存过就报错，不当成空的；`delete` 删掉。
- **模型回复检查**（`primitives.ts:35`，1.1.0 的 `tools.requests` 和 2.0.0 的 `llm.call` 都会走）：被截断（`finishReason` 为 `length`）报 `MODEL_OUTPUT_LENGTH`，来源记为 `limit`；回复不完整报 `MODEL_RESPONSE_INCOMPLETE`；`finishReason` 只接受 `stop` 和 `tool_calls`。
- **2.0.0 的 `llm.call`**：`messages` 和 `text` 必须恰好给一个；配置里的 `tools` 必须是空数组，工具从 `tools` 端口传入（`teaching.ts:46`、`:61`）。
- **`llm.call`（1.0.0）**：只调用模型一次。不追加历史，不执行工具。
- **`tool.loop`**（`schema.ts:15`）：内部节点的种类只能是 1.0.0 那 8 种基础组件，并且必须含 1.1.0 的 `tools.requests`、`tools.execute`、`messages.appendToolResults`。
- **`session.control`**（`session.ts:8`）：内部必须含全部四个 `session.*` 组件；另外允许 6 种 2.0.0 画布组件。`session.*` 组件执行时没有 `context.session` 就报 `SESSION_PORT_REQUIRED`。
- **上下文组件**（`context.ts`）：都通过 `context.session.context` 做事，关卡没开教学窗口时报 `CONTEXT_UNAVAILABLE`。
- **Skill 清单**（`skills.ts`）：把这次运行的可用列表里每份 Skill 的名称和用途接在系统提示后面，正文不在里面。可用列表通过 `context.session.skills` 拿，一次运行只问一次；关卡没给可用列表时报 `SKILLS_UNAVAILABLE`。清单的写法在 contracts 的 `skill.ts`（`skillListText`）。没有设置。

  | 组件 | 输入 | 输出 | 出口 | 设置 |
  | --- | --- | --- | --- | --- |
  | `context.read` 读取上下文 | — | `context` | `next` | — |
  | `context.split` 划分历史 | `context` | `old`、`recent` | `next` | `keepRecentTokens` 0–3000、`keepUserMessages` |
  | `context.update` 更新上下文 | `summary`、`recent` | `context` | `next` | — |
  | `context.check` 检查用量 | — | `usage` | `over`、`under` | `thresholdPercent` 50–95 |

  设置不填默认值，关卡的起始方案要写全（默认值在 contracts 的 `CONTEXT_BOUNDS`）。“保留用户原话”留下的原话不走连线：`context.split` 记着，`context.update` 按“用户原话、摘要、近期对话”的顺序放好。
- **记忆**（`memory.ts`）：把现在有效的记录接在系统提示后面，一般接在 Skill 清单后面。记录通过 `context.session.memory` 拿，组件每走一次就重新读一次，不存快照；接在“消息组装”前面时，一次运行只走一次。本子是空的，系统提示原样输出；关卡没给记忆时报 `MEMORY_UNAVAILABLE`。接上去的写法在 contracts 的 `memory.ts`（`memoryText`）。输入 `system`（可不接），输出 `system`，出口 `next`，没有设置。
- **权限设置**（`permissions.ts`）：没有输入，输出 `permissions`，出口 `next`。设置就是 contracts 的 `PermissionSettingsSchema`（档位和规则），存在方案里，评测看的也是它。界面上两个字段：档位、规则。
- **Tool Use 2.1.0**（`permissions.ts`）：和 2.0.0 一样转交 `context.tools.executeBatch`，多一个可不接的输入 `permissions`；接了就把设置一起交过去，没接交 `null`，只有平台边界管用。逐条判断和询问时停下等站长都在 runtime 里。
- **教学组件的开放关卡**（`teaching.ts:12`）：到第 1 关 3 个，到第 2 关 6 个，到第 3 关 8 个，到第 4 关 11 个。`teachingComponentsForLevel` 的参数类型只有 1–4。
- **画布连线**（`teaching.ts:32`）：必须从输出连到输入，两端类型相同；控制线只能连控制端口。`connectCanvasEdge` 保证一个输入只留一条来源、一个控制出口只留一条去向。
- **只能有一个的组件**（`teaching-quantity.ts:5`）：`input.current`、`input.history`、`tools.define`、`output`。这是前四关的编辑规则，不是运行规则。

## 测试

- 位置：`tests/capabilities.test.ts`，19 个用例，覆盖 1.0.0 基础组件、上下文组件、Skill 清单、记忆和权限设置的定义；第六关以前的 28 个组件，定义的摘要钉在测试里。只跑这个包：`corepack pnpm exec vitest run packages/capabilities`。2026-12-19 全部通过。
- 工具循环、会话、上下文、画布组件的行为在 runtime 和 authoring 的测试里验证。

## 后面几个阶段要改的地方

- `teachingComponentsForLevel` 只管第 1–4 关。会话关的组件箱有什么由关卡给（`packages/levels` 的 `sessionShelf`）。
