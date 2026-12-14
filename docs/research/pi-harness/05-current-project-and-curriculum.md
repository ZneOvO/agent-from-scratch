# 05 · 本项目的当前事实基线与课程依赖

核查日期：2026-09-24。本文以本次调研开始时的工作区为基线，包括用户尚未提交的改动；没有用 Git HEAD 覆盖这些内容，也没有修改现有关卡、设计或实现。本文只盘点项目事实及待核实差距，不自行确定未来关卡路线。

本文中的“已实现”表示存在正式注册和相应源码；“发布已验收”引用项目现有发布记录，不表示本次重新运行了真实模型、浏览器或费用测试。行号对应本次阅读版本，后续修改可能使行号移动。

## 1. 当前产品是什么

项目面向“有少量编程基础、尚未搭建过 Agent”的学习者，让学习者通过配置、消息组织、能力组件和接线构建平台内的个人 Agent 作品。当前交付形式是本机 Node 服务加浏览器界面，浏览器保存草稿与成绩，后端执行模型与网页调用。项目 README 将产品标记为 **0.1.0，发布验收通过，开放前三关**；后五关没有可执行入口。[项目定位](../../../CONTEXT.md#L3)、[当前发布范围](../../../README.md#L3)

现有课程路线是七个机制教学关加一个综合开放关。跨会话记忆和多 Agent 被列为后续扩展，当前完整路线仍未全部实现。[课程路线](../../curriculum.md#L3)

现有“学习作品”与未来“学员亲手实现精简 harness”之间有一个需要明确的交付边界：现行课程明确只在平台内运行，只读查看代码，不导出独立代码项目；代码投影实际仍调用平台同一 `RuntimeService`。因此，只读代码已经存在，并不等于学员目前拥有可脱离平台运行的 harness。[学习成果边界](../../curriculum.md#L50)、[投影实现](../../../packages/authoring/src/projection.ts#L65)

### 事实资料存在时间差

`docs/level-design.md` 的进度表仍把第二、三关写作待实现，部分模块 README 也保留了分阶段施工时的文字。当前正式公开注册已包含 `connect-model`、`compose-messages`、`call-tools`，根 README 则记录三关发布完成。因此本次实施状态优先以当前正式注册、源码与发布入口为依据，旧设计文档用于理解教学决定，不将过期进度描述直接当成当前状态。[旧进度表](../../level-design.md#L7)、[正式公开注册](../../../packages/levels/src/index.ts#L11)、[正式课程说明](../../../packages/levels/README.md#L3)

此外，2026-09-24 工作区将公开 DeepSeek 样例型号调整为 `deepseek-flash`。此前 0.1.0 的发布验收不能自动证明这次未提交的型号变更已重新通过真实调用验收；本文不把二者混为一项证据。[型号变更记录](../../levels/01-connect-model.md#L44)、[当前适配声明及验证边界](../../../packages/integrations/README.md#L25)

## 2. 逐关目标、实现状态与依赖

| 关卡 | 学习者需要理解或亲手完成的事 | 当前事实状态 | 输入依赖及后继能力 |
| --- | --- | --- | --- |
| 1. 连接模型 | 填服务地址、模型名称和 API key，完成一次真实请求，观察输入、流式回复、用量和只读代码 | 正式课程、前后端实现与发布入口存在；每次点击一次模型调用，正常收到非空文本即可通过 | 无先修；通关保存模型绑定，解锁单次模型调用，凭据独立管理 |
| 2. 组织消息 | 亲手组织 system、历史 user/assistant、当前输入；四轮累积 Python 学习目标、30 分钟、每周三次和 JSON 格式要求 | 正式注册实现；前三轮教学，第 4 轮评测同一次回复；并非自动 Agent 循环 | 继承第一关模型绑定；通关解锁消息组装和自动历史，后关不继承 Python 练习历史 |
| 3. 调用工具 | 填工具用途、`url` 参数说明并理解 schema，让模型生成实际工具参数，观察真实网页读取 | 正式注册实现；每次一模型加一网页，工具结果只展示；没有回传或自动总结 | 继承模型配置和消息结构；解锁工具定义/绑定、单次工具执行；第四关开启新任务对话 |
| 4. 构建循环 | 回传带工具调用的 assistant 消息与对应 tool 结果，继续模型调用，按有无工具请求分支循环或结束 | 设计讨论中；两页 Python 文档任务、三轮递进与接线已确认；正式课程未注册；通用循环原语及测试夹具已存在 | 继承第三关配置与工具；具体骨架、每轮推进、错误行为、限额、通关判定和第五关奖励尚未确定 |
| 5. 加载 Skill | 按任务需要读取技能指令 | 课程级目标，尚无独立关卡设计或正式实现 | 概念上承接可运行循环；具体先修关系、任务、奖励未定 |
| 6. 管理上下文 | 在容量约束下保留关键信息、压缩历史 | 课程级目标；已有消息长度硬限制，但没有正式上下文整理/压缩能力 | 原八关顺序置于 Skill 后；具体摘要模型、触发条件、保留规则和评价未定 |
| 7. 接入 MCP | 自主寻找并连接支持范围内的远程服务 | 课程级目标及外部接入设计；没有 MCP 客户端或正式关卡 | 原设计限远程 HTTP 等已定支持范围；具体服务、工具清单、鉴权及稳定任务未定 |
| 8. 综合挑战 | 组合已学能力完成变化任务，并接受重复评测 | 课程级目标；通用 5 次/至少 4 次成功评测协调器已实现，具体综合课程未注册 | 固定方案与模型、每例独立环境；原设计通关后开放平台内自由试运行 |

表格依据：[八关目标](../../curriculum.md#L13)、[第一关教学与奖励](../../levels/01-connect-model.md#L5)、[第一关通过条件](../../levels/01-connect-model.md#L84)、[第二关正式内容与判定规则](../../../packages/levels/src/compose-messages.ts#L6)、[第三关正式控制流](../../../packages/levels/src/call-tools.ts#L33)、[第四关当前确认范围](../../levels/04-build-loop.md#L3)、[第四关待决定事项](../../levels/04-build-loop.md#L62)、[后四关待讨论状态](../../level-design.md#L14)、[评测协调器](../../../packages/evaluation/README.md#L13)。

### 前四关教授的边界目前很清楚

1. 第一关证明一次模型请求能够完成，不教授服务端自动记忆。
2. 第二关证明“本次请求里有什么，模型才能看到什么”；自动历史只保存之后的完整问答，不自动再调用模型。
3. 第三关把“工具声明”“模型的调用请求”“程序真实执行”拆开展示；工具结果显示出来仍不代表已发送给模型。
4. 第四关才把这些机制组成能够自续的模型—工具循环；接线缺失时，平台不得代替学习者自动补齐。

这四个边界有正式课程源码和第四关设计支持，是后续对齐 harness 时可以保留的教学基础。[第一关独立请求](../../levels/01-connect-model.md#L64)、[第二关自动历史范围](../../../packages/levels/src/compose-messages.ts#L62)、[第三关独立运行规则](../../levels/03-call-tools.md#L37)、[第四关接线约束](../../levels/04-build-loop.md#L29)

### 第四关“已有内核能力”不等于“关卡已实现”

当前生产能力库已经注册 `messages.appendToolResults`、`state.write` 和 `branch`；编译器、运行时已有显式循环支持，测试夹具有 `toolLoopFixture`、`nestedLoopFixture`。不过第四关的可视接线编辑、教学轮推进、完整正式课程包、真实模型循环验收并未因此自动完成。第四关文档也明确区分两页文档的 HTTP 检查和真实循环验证。[生产能力表](../../../packages/capabilities/README.md#L3)、[循环夹具范围](../../../packages/authoring/README.md#L28)、[第四关资料检查边界](../../levels/04-build-loop.md#L17)

## 3. 现有模块分工

整体是模块化单体后端、浏览器构建界面、版本化关卡包和可组合运行内核。教学、执行、外部调用和评分已分开，不能把所有职责都理解为一个 `Agent` 类。[总架构](../../architecture.md#L9)

| 层/模块 | 已有职责与数据 | 关键边界 |
| --- | --- | --- |
| `contracts` | SolutionSpec、Program、Message、绑定、能力注册、运行事件、报告、评测、工作区及 API schema | 共享契约；当前严格限制一个 main Agent，不能因 schema 有 `agents` 数组就宣称已支持多 Agent |
| `levels` | 正式公开课程、教学、starter、允许编辑范围、限制、奖励；后端 profile、环境与 Judge 注册 | 浏览器只拿公开内容；真实判定实现只存在后端；当前公开可执行包仅前三关 |
| `authoring` | 校验 SolutionSpec、可编辑槽位、能力版本和图；展开复合能力；生成 Program、SourceMap、TypeScript 投影 | 纯编译，无网络、凭据、关卡分支或运行调度；正式运行时必须由后端按可信 starter 重新编译，不接受客户端 Program |
| `capabilities` | 单次模型调用、消息组装、提取/执行工具请求、回传结果、state、branch、finish、复合 conversation.call | 能力只解释自身步骤；不拥有另一套调度器，不按关卡 ID 分支；只显式回传节点会添加工具消息 |
| `runtime` | 执行固定 Program、节点激活、运行内状态、循环区域输出失效、排队、共享预算、取消、终态、事件缓冲 | 只按步骤出口及控制边前进；不认识产品层的 finish 名称；不自动补循环、记忆或工具回传 |
| `integrations` | Chat Completions 流式适配、公开静态网页读取、网络限制、凭据访问、真实调用证据 | 当前无 MCP/本地脚本；已知工具能力不等于已完成真实调用；受控 adapter 是真实调用证据入口 |
| `environments` | 为单次尝试准备独立固定输入/环境，调用共享 runtime，收集证据并清理 | 当前是固定输入与只读网页两类环境；不评分，不运行桌面浏览器，不偷偷注入上一例消息 |
| `evaluation` | 冻结方案、模型与案例，协调尝试和有效槽位，调用 Judge，处理手动补测/取消 | 读取可信执行证据；不能把流式文本或模型自称完成当事实；失败不会被重试洗掉 |
| `workspace`（浏览器） | 草稿、对话修订、通关快照、解锁、轨迹回看、自动保存、冲突处理、凭据文件句柄 | 主要持久化归属在 IndexedDB；不执行能力；不保存密钥；后关已有草稿优先，不被旧关重玩覆盖 |
| `application`（本地 server） | HTTP/SSE、session、同源与归属检查、幂等、内容查询、生产注册及所有模块装配 | 一个运行调度服务供所有尝试共享；服务端决定规则、profile、案例和可信凭据 generation |

对应依据：[contracts 的单 Agent 与 Program](../../../packages/contracts/src/solution.ts#L12)、[levels](../../../packages/levels/README.md#L3)、[authoring](../../../packages/authoring/README.md#L3)、[capabilities](../../../packages/capabilities/README.md#L19)、[runtime](../../../packages/runtime/README.md#L15)、[integrations](../../../packages/integrations/README.md#L23)、[environments](../../../packages/environments/README.md#L3)、[evaluation](../../../packages/evaluation/README.md#L5)、[workspace](../../../apps/web/README.md#L25)、[application](../../../apps/server/README.md#L5)。

## 4. 一次运行真实经过哪些边界

```text
浏览器关卡草稿 SolutionSpec + 本次固定输入 + 凭据 generation 引用
  → application 选择可信关卡、规则、profile 与案例
  → authoring.compileForExecution
  → 固定 EvaluationSnapshot / PreparedRun / Program
  → TaskAttemptRunner 准备独立环境
  → RuntimeService 排队并逐节点激活
  → capability 调受控 model/tool 句柄
  → integrations 发真实请求并记录调用证据
  → RuntimeReport 终态 + 环境收集 EvidenceBundle
  → Judge / EvaluationReport
  → workspace 原子保存通关快照与奖励
```

源码和接口文档均要求正式启动使用同次编译的方案、Program、SourceMap 与代码；后端不接收客户端自带 Program、profile、limits 或评分来源。能力调用受到同一运行预算及 AbortSignal 约束。[正式编译要求](../../../packages/authoring/README.md#L12)、[应用可信装配](../../../apps/server/README.md#L7)、[环境执行生命周期](../../../packages/environments/README.md#L5)、[评测准备与同次快照](../../../packages/evaluation/README.md#L9)、[完成事务](../../../apps/web/README.md#L48)

模型/工具调用返回不直接产生通关。运行完成、任务成功、评测完成是不同事实：第一关接受非空回复；第二关检查纯 JSON 的公开目标字段；第三关核对目标 URL 的真实读取与正文。教学关是一次成功；综合规则是 5 个有效结果中的至少 4 个成功，外部中断留下未完成槽位。[评测规则](../../evaluation.md#L5)、[第二关公开结果 schema](../../../packages/levels/src/compose-messages.ts#L10)、[第三关证据判定](../../levels/03-call-tools.md#L70)

## 5. 图编排内核与模型驱动循环的准确关系

### 5.1 当前执行语义是预先定义的控制图

`SolutionSpec` 有节点、输入引用与 `{from, exit, to}` 控制边。`Program` 保留这些结构，并加入展开、依赖、来源映射、自然循环区域及输入可用性证明。运行时从 `entryNodeId` 开始，调用当前节点 executor，取得 `StepResult.exit`，寻找匹配控制边，没有边则完成；遇到编译识别的回边，清除循环区域的旧输出，显式 state 可跨迭代保留数据。[方案/Program schema](../../../packages/contracts/src/solution.ts#L5)、[编译循环验证](../../../packages/authoring/README.md#L18)、[逐节点执行](../../../packages/runtime/src/runtime.ts#L277)、[出口与回边处理](../../../packages/runtime/src/runtime.ts#L323)

这意味着模型不会在运行时自行修改 Program 的图，也不会因为返回 `tool_calls` 就被内核无条件执行工具。工具请求只是模型响应中的结构化数据；是否执行、如何回传、是否再次调用模型取决于方案中相应节点和连线。

### 5.2 固定控制图可以表达真正的模型驱动工具循环

固定的 `调用模型 → 检查工具请求 → 执行/回传 → 调用模型` 控制图，不意味着工具次序是固定脚本。每次调用时，模型仍可决定调用哪个已提供的工具、参数是什么、有几个请求、何时直接回答；条件节点读取真实响应决定分支。因此需要区分“固定了循环算法”与“提前固定了任务动作”。第四关计划教授的正是前者，让模型决定循环中的具体动作。[第四关目标图](../../levels/04-build-loop.md#L33)、[工具请求提取](../../../packages/capabilities/src/primitives.ts#L26)、[真实分支谓词](../../../packages/capabilities/src/primitives.ts#L77)

当前前三关实际公开方案尚未组装这个闭环。第三关的正式图到 `tools.execute → finish` 为止；第二关的自动历史属于浏览器的对话保存策略，不是运行内继续推理的调度器。[第三关实际图](../../../packages/levels/src/call-tools.ts#L37)、[自动历史边界](../../../packages/capabilities/README.md#L19)

### 5.3 已有代码投影复用平台运行时

代码投影生成节点回调、`program` 元数据和 `start`，后者继续调用注入的同一 `RuntimeService`。这确保显示代码与平台运行语义一致，但它不是把当前图导出成一份不依赖平台的手写 `while` loop。若最终交付要求学习者亲手实现独立 harness，需要另行规定学习者实际拥有、编写或导出的代码范围，不能用已有投影功能替代这一决定。[投影的职责声明](../../../packages/authoring/src/projection.ts#L17)、[生成 start 与固定 Program](../../../packages/authoring/src/projection.ts#L96)

## 6. Run、Session、对话历史和 trace 的现状

| 概念 | 当前含义 | 保存位置与恢复能力 |
| --- | --- | --- |
| Run | 某份固定方案在一次固定输入与环境中的实际执行；有 runId、Agent 实例、节点 activation、预算、状态和报告 | 后端 `MemoryRuntimeService` 内存；终态后保留 30 分钟；本地可保存显示记录；不支持进程崩溃续跑 |
| 应用 Session | 浏览器与本地服务的访问/凭据/运行归属边界；含 run、evaluation、bindings 与请求幂等记录 | 后端内存 Map，随机 cookie 标识；空闲期限、绝对 8 小时；到期取消任务并撤销凭据 |
| ConversationRevision | 浏览器草稿关联的消息历史修订，具有 generation，支持 CAS 与发送前回退 | 浏览器 IndexedDB；不是后端长期 Agent 会话，也不是 runtime 自动追加的全局历史 |
| Evaluation | 固定方案/模型/案例的若干有效测试槽位，以及每槽多次尝试 | 运行中在后端内存；浏览器保存报告/恢复视图；服务重启不能拼接旧局部成绩恢复同一轮 |
| Trace / events | 运行过程的展示事实，带单调 seq、eventId、run/agent/activation 身份 | 后端默认 10 MiB 事件窗口，超过 64 KiB payload 用内容引用；浏览器最近 50 次，每次详细轨迹最多 5 MiB；缺口必须显式展示 |
| 可信调用证据 | adapter 记录的真实 model/tool 请求、结果和来源；供环境与 Judge 核对 | integrations 的会话证据仓库；与 runtime 大内容展示仓库分开；本地展示事件不能冒充证据 |

依据：[领域中的运行实例](../../../CONTEXT.md#L58)、[runtime 内存与终态保留](../../../packages/runtime/README.md#L3)、[运行事件保留策略](../../../packages/runtime/README.md#L27)、[session 内存实现](../../../apps/server/src/session.ts#L18)、[session 期限与访问边界](../../../apps/server/README.md#L15)、[浏览器存储表](../../../apps/web/README.md#L27)、[对话回退与 CAS](../../../apps/web/README.md#L13)、[评测重启边界](../../../packages/evaluation/README.md#L17)、[证据与展示的区分](../../../packages/environments/README.md#L9)。

这些能力实现了可回看、可观察和会话有效期内重连；没有实现持久化 Agent 会话树、从历史节点继续执行、跨进程恢复执行或跨会话记忆。已存 trace 的回放只显示已记录内容，不重新发模型或工具请求。[轨迹回看](../../../apps/web/README.md#L50)、[当前产品恢复范围](../../../README.md#L20)、[架构中的未来记忆](../../architecture.md#L428)

## 7. 对齐精简 harness 时需要审查的事实差距

以下是候选审查点，尚不是改造决定。是否成为独立关卡，以及放到哪一关，由其余 pi 调研与最终课程方案共同决定。

| 审查维度 | 已有基础 | 尚未由当前产品交付的部分 |
| --- | --- | --- |
| 模型驱动循环 | 单次模型/工具原语、工具消息关联、条件分支、state、自然循环编译与运行 | 第四关正式课程及真实闭环验收；循环中的错误恢复与结束语义仍待逐关确定 |
| 编程工具 | 固定工具 adapter 边界、参数 schema、预算/取消、只读网页工具 | 本地文件读写、编辑、搜索、命令运行，以及可重置代码工作区和测试产物 |
| 工具权限 | 会话授权、固定凭据 generation、网络出站规则、每次受控调用授权 | 本地进程/文件系统执行边界；现有公网网页政策不能直接充当本地代码执行策略 |
| Skill | 原八关目标；架构规定第一版仅文字指令加载 | 正式 loader、元数据/正文组织、发现与按需载入、具体练习和测试；当前生产能力未注册 Skill |
| 上下文 | 明确消息历史与工具关联；请求长度硬限制；服务 token 用量 | 摘要/压缩、摘要后继续任务、溢出后的恢复、可追踪的上下文选择策略 |
| 长期 Session | 浏览器对话修订、草稿/通关快照、会话内运行与可回看轨迹 | 对话作为长期执行对象的持久化、分支、恢复、压缩记录及继续执行协议 |
| 扩展 | 能力注册、工具 adapter、关卡包与版本化 schema | 运行时扩展事件/钩子体系、动态工具注册、扩展生命周期；MCP 也尚未实现 |
| 模型抽象 | Chat Completions 的统一内部响应、工具请求及流式 delta | 不同供应商协议适配、图像/富内容/思考块，以及跨协议会话转换策略；是否需要取决于精简范围 |
| 最终作品 | 平台内方案可运行、只读 TypeScript 与执行语义一致 | 学员独立拥有的 harness 工程和平台之外的运行入口；现行成果边界明确没有代码项目导出 |
| 编程综合验收 | 可信证据、版本化 Judge、独立环境、固定方案、多槽位重复评测 | 编程任务集、初始仓库快照、文件变更与测试结果证据、任务环境清理及成功标准 |

支持这些差距的直接依据：[当前能力注册范围](../../../packages/capabilities/README.md#L3)、[当前消息内容类型](../../../packages/contracts/src/model.ts#L4)、[当前集成范围](../../../packages/integrations/README.md#L35)、[当前环境范围](../../../packages/environments/README.md#L3)、[Skill/MCP 的设计范围](../../architecture.md#L391)、[未来本地执行边界](../../architecture.md#L432)、[最终作品边界](../../curriculum.md#L50)。

需要注意，目前 `maxContextCodePoints` 是消息字符容量检查，模型返回的 token usage 是用量事实，两者不是同一个计量单位。不能把已有字符长度检查称为已经实现 token 感知的上下文管理。[限制 schema 与默认值](../../../packages/contracts/src/runtime.ts#L8)、[runtime 的消息检查](../../../packages/runtime/src/runtime.ts#L421)、[用量口径](../../../packages/runtime/README.md#L23)

## 8. 本轮已确认的方向与仍待确定的事

本轮用户已经确认：最终目标是**学员亲手实现精简 harness**，不直接基于 pi 开发；综合验收围绕**编程 Agent**，底层保持通用。上述是本次会话的新方向，尚未因为写入本文而改变旧八关路线、原有“平台内作品”约束或任何运行实现。

因此，当前事实盘点支持继续核对以下问题：平台内接线/配置与学员自己实现核心机制如何衔接；最后是否交付可独立运行工程；Skill、上下文、长期 Session、扩展与本地编程工具分别承担何种学习目标；哪些是必修终点，哪些应保持扩展范围。后续章节应将建议和已确认决定分开记录。

前四关既有职责边界和当前模块分层可以作为继续讨论的起点。本文没有发现“为了研究 pi 必须先重写前三关或整体架构”的事实依据；它也不预先保证未来所有 harness 机制都能不改契约地装入现有实现。
