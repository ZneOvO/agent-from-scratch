# 模型边界、Agent 循环、工具与运行控制

核查日期：2026-09-24。实现基线：官方 `earendil-works/pi` 提交 **`7c696c00f34cf773c86d33093de8d5711994c5e4`**。本文主要解释**默认 CLI 实际使用的经典 Agent**，末节专门区分新 `AgentHarness`。只读源码核查，没有运行模型请求或上游测试；伪代码是便于学习的归纳，不是可直接复制的 API 示例。包/版本边界见 [架构地图](01-upstream-architecture.md)。

## 1. 四种容易混淆的对象

| 对象 | 所属边界 | 表示什么 |
| --- | --- | --- |
| `Message` | `pi-ai` | 模型边界的规范消息；当前包含 `system / user / assistant / toolResult` |
| `AgentMessage` | `pi-agent-core` | `Message` 加应用自定义消息；UI 通知等未必能进入 provider |
| `AgentEvent` | 经典 Agent | 运行和展示事件；描述消息、工具、回合发生了什么 |
| provider 原生 payload/event | Provider/API adapter | OpenAI、Anthropic 等真实网络协议；不直接成为 loop 的控制协议 |

`AgentMessage[] → transformContext → AgentMessage[] → convertToLlm → Message[] → normalizeContext → provider` 是实际调用前处理顺序。`transformContext` 可以裁剪/注入上下文；`convertToLlm` 决定哪些应用消息成为模型消息；两者既不是同一职责，也不必修改原始会话记录。[调用边界源码][stream-boundary]、[AgentMessage 定义][agent-types]

**README 有滞后描述**：agent README 的 Core Concepts 仍称 LLM 只理解 user/assistant/toolResult，但本次 SHA 的 `Message` 联合、`defaultConvertToLlm` 和 loop 都明确包含 system。判断当前行为应以源码为准。[README 原文][agent-readme]、[Message 类型][messages]、[默认转换][default-convert]

## 2. System prompt 与工具声明已经进入 transcript

当前 `SystemMessage` 不只是开头一段 system string：首条声明基线；后续 `content` 增加指令，`sections` 按名称替换或删除 prompt 段，`toolsAdded/toolsRemoved` 更新模型可见工具集。按时间顺序重放 system messages 能重建当前 prompt 与工具声明。支持中途 system message 的 provider 原地发送；其他 provider 需要重建有效 system 状态。[SystemMessage 定义及契约][messages]

因此有两份不同性质的工具信息：

- `AgentContext.tools` 是**宿主可以实际执行的实现集合**。
- transcript 中的工具声明是**模型被告知可以请求的 schema 集合**。

`declareToolChanges` 比较两者，把实际差分写入待发送的 system message；若已有待提交 system message，就把它的工具字段规范为与可执行集合一致的差分。这避免“界面开关改了工具，但模型仍看到旧工具”成为隐形状态。[工具声明差分][tool-declarations]

对课程的推论：学习者至少要知道“工具声明”和“工具实现”不同。精简 harness 可以先在每次请求中传当前工具 schema，无需一开始复制 system delta 协议；一旦支持动态工具/恢复历史，就必须明确工具集的真相来源。

## 3. 从用户输入到停机：经典运行生命周期

`Agent` 是有状态包装：持有 messages、model、thinkingLevel、tools、队列、AbortController、运行中标记和订阅者。`prompt()` 在已有 active run 时直接拒绝，提示使用 `steer()` 或 `followUp()`；不是悄悄开第二个共享历史的循环。[Agent 输入与继续][prompt]

一次典型执行过程如下：

1. 文本输入规范成 user message；创建本次 AbortController，设置 `isStreaming=true`，清除上一轮 error/partial 状态。
2. 从当前 state 建立浅拷贝的 messages/tools 快照；loop 先补工具声明差分，再 emit `agent_start → turn_start`，为输入消息发 start/end。
3. 初始读取 steering 队列；后续回合按需调用 `prepareNextTurn`，它可以完成压缩等较长准备，并替换 context/model/thinkingLevel。
4. 把准备消息和当前选中的队列消息追加到 context；执行 `prepareRequest`。此 hook 每次模型请求前都会运行，包括第一轮。
5. 转换上下文、解析凭据，调用注入的 `streamFn`。流式更新期间发 message update；最终得到完整 AssistantMessage。
6. 若 stopReason 为 `error/aborted`，本次运行硬退出；否则从**完整内容块**中提取 toolCall，按批次执行并生成匹配的 toolResult。
7. `finishTurn` 在 assistant 与所有工具结果之后、`turn_end` 之前运行；它可明确 end，或确保再有一次模型请求。正常情况下有工具结果或 steering 就继续。
8. 无工具后续、无 steering 时才轮询 follow-up；没有 follow-up 和显式 continuation，发 `agent_end`。
9. Agent 等全部 `agent_end` 订阅者执行完，才清除运行状态并让 `waitForIdle()` 完成。[loop 生命周期][loop-run]、[Agent 运行结算][run-settlement]

```text
run(input):
  reject if another run is active
  acquire run ownership + abort signal
  append input and current tool declarations
  emit agent_start / turn_start / input message lifecycle
  while work remains:
    if this is a later turn: prepare next turn
    append selected pending messages
    prepare request
    assistant = await stream one complete assistant response
    if assistant is error or aborted:
      finish turn; emit turn_end, agent_end; stop
    if assistant contains tool calls:
      if response is truncated: synthesize error results for all calls
      else: validate and execute this tool batch
      append results
    decision = finishTurn(...)
    emit turn_end
    if decision is end: stop
    prefer normal tool continuation / steering
    when otherwise idle: select follow-up
    otherwise honor explicit continue once, or stop
  emit agent_end
  await final observers; release run ownership
```

**Turn 不等于用户一轮问答。**这里一个 turn 是一条 assistant response，加它产生的工具执行及结果；一次用户 prompt 的 run 可以有多个 turn。`agent_end.messages` 是本次 run 产生的消息，不是全部会话历史。[事件定义][events]、[runAgentLoop][loop-run]

经典 loop 未在自身实现固定 `maxTurns`/预算限额；终止主要来自上述协议和 hook。课程仍应保留自己的轮数、时间或用量限制，这是可验收和失控保护需要，不必为了“像 Pi”删掉。[loop 主控制流][loop-run]

## 4. 事件协议、流式显示和最终消息

### 4.1 经典 Agent 事件表

| 事件 | 触发时机 | 正确用途/边界 |
| --- | --- | --- |
| `agent_start` | run 开始 | 建立本次运行视图 |
| `turn_start` | 每次模型 turn 开始 | 计数和回合时间线 |
| `message_start` | system/user/assistant/toolResult 消息开始 | 不只 assistant 才有 message 事件 |
| `message_update` | assistant 文本、thinking、toolcall 流式变化 | 中间态展示；还不等于完成消息 |
| `message_end` | 一条消息完成 | Agent 将它加入持久会话所需的内存 messages；上层可据此记录 |
| `tool_execution_start` | 工具调用开始进入处理 | 包括后续校验失败/被阻止的调用，不能据此认定副作用已发生 |
| `tool_execution_update` | 工具 `onUpdate` 回调 | 工具执行中局部反馈；不是模型 toolResult |
| `tool_execution_end` | 工具结果完成并经过 after hook | 含 result/isError；并行时按完成顺序出现 |
| `turn_end` | assistant 与该批结果完成 | 含本 turn 的 message/toolResults |
| `agent_end` | loop 不再产生正常后续事件 | 订阅者尚可能执行；此刻不等于 Agent 已 idle |

事件联合来自 [types.ts][events]，state reducer 来自 [agent.ts][run-settlement]。订阅回调按注册顺序 await，会对运行产生背压。慢的数据库写入/插件/界面监听会延长 prompt 的完成时间；这也使“消息已保存后再声明 idle”可以形成明确顺序。

### 4.2 模型 stream 的粒度更低

`AssistantMessageEvent` 的协议是 `start`，随后各内容块的 `text_* / thinking_* / toolcall_*`，以 `done` 或 `error` 结束。setup 失败允许不经过 start 直接 error。`partial` 是**共享、可变的 response-so-far 辅助对象**，不是事件产生时的不可变快照；工具参数 delta 是逐步 JSON 更新。[流事件契约][stream-events]

`streamAssistantResponse` 根据底层事件更新 partial，最后用 `response.result()` 的完整 AssistantMessage 替换，并发 `message_end`。它发给 Agent 事件的 `{...partial}` 也是浅拷贝，不能据此保证嵌套 content 已冻结。需要历史流快照的消费者，应自行复制，或记录增量并重放。[流转换实现][stream-boundary]

课程应明确区分：展示 token、流式 toolcall 参数、最终 assistant message、最终工具执行结果。这四者有不同生命周期。尤其不能在 toolcall 参数刚好暂时组成合法 JSON 时就执行副作用。

## 5. 工具调用并非任意 JSON 直接执行

### 5.1 具体流水线

经典 loop 对每个调用执行以下步骤：[工具预检][tool-preflight]、[工具执行与 after hook][tool-execution]

1. 通过 tool name 查找实际实现；未知工具生成 error toolResult。
2. 可选 `prepareArguments` 先做工具特定兼容转换。
3. `validateToolArguments` 按 schema 检查，得到规范化后的参数。
4. `beforeToolCall` 获取校验后的 args，可 `block`，也可以为该结果标记 `terminate`。
5. 检查 abort，执行 `tool.execute(toolCallId, args, signal, onUpdate)`。
6. 工具抛错转成 `isError=true` 的结果；正常返回的 content 即便写着“失败”也不自动变错误，工具契约要求失败时 throw。
7. `afterToolCall` 可覆盖 content/details/usage/isError/terminate；它自己抛错也转换成 error result。
8. 发 `tool_execution_end`，建立带相同 `toolCallId` 的 `ToolResultMessage`，再发 message start/end。[结果构造][tool-result]

工具 `content` 面向模型，包括 text/image；`details` 用于结构化 UI/日志，`usage` 是工具自身用量，并不归入主模型上下文 token accounting；不要把展示细节默认等同为发送给模型的正文。[ToolResultMessage][messages]、[AgentToolResult][agent-types]

### 5.2 校验会做兼容转换

当前校验器先 clone 参数，规范可选字段的 null，调用 TypeBox conversion，并对普通 JSON Schema 做兼容 coercion，最后以编译 validator 检查。它不是“字符串 3 必然拒绝”的纯严格检查器。例如普通 schema 的 number 分支会尝试把非空数值字符串转成数字；缺少必填字段则产生带路径和接收参数的错误文本。[参数验证实现][validation]、[具体 coercion 规则][validation-coercion]

对课程的推论：应把 schema 验证明确教授，并自行决定是否允许 coercion。不能将 Pi 的兼容策略误写成 JSON Schema 的天然语义，更不能因此省略本项目已有预检。

### 5.3 截断响应有独立处理

当 AssistantMessage 的 `stopReason === "length"` 且含 toolCall，loop **一项也不执行**，为所有调用返回错误，提示模型重发完整参数。理由是流式 JSON salvage 可能把被截断的调用恢复成语法合法、甚至 schema 合法的对象，但语义已经不完整。[截断处理][truncated]

这是值得纳入后期验收的失败情景：合法 JSON ≠ 完整模型指令。它比只测“少一个必填字段”的校验更接近真实运行风险。

## 6. 并发的真实规则

经典 `Agent` 默认 `toolExecution="parallel"`；若配置 sequential，**或该批任意工具声明 `executionMode="sequential"`，整批转为顺序执行**。[执行策略选择][tool-policy]、[Agent 默认配置][agent-defaults]

并行路径并不是每遇到一个 toolcall 就立即启动：先依源码顺序逐项做 preflight，包括 await before hook；允许执行的调用暂存为函数；全部预检完后 `Promise.all` 并发启动。错误/阻止项也有完成事件。各工具完成时立即 emit `tool_execution_end`，但全部结算后才按 assistant 原始 toolcall 顺序 emit toolResult messages。[并行实现][parallel]

因此“B 先完成、A 后完成”的时间线可以是：

```text
assistant: toolCall A, toolCall B
tool start A → tool start B
tool end B → tool end A
message toolResult A → message toolResult B
next assistant request
```

这区分了两种顺序：**观测事件按发生顺序**，**模型历史按源调用顺序**。本项目初期顺序执行同一响应的多次工具调用完全合理；并行是后期可选策略，不是正确 tool protocol 的必要条件。

整批提前停止的判定也不是“任一工具要求停就立刻中止同伴”，而是**已最终结算的结果非空，且每一个都 `terminate===true`**，才阻止工具结果自然引发下一轮模型请求。steering、follow-up 或 finishTurn 的选择仍有自己的调度逻辑。[批次 terminate][batch-termination]、[loop 调度][loop-run]

## 7. Steering、follow-up 与 abort 是三种机制

| 操作 | 生效边界 | 不能误认为 |
| --- | --- | --- |
| `steer(message)` | 入 steering 队列；当前完整 assistant turn 及其工具批次结束后，下一次模型请求前选入；运行起始/后续准备之后也有轮询 | 不会打断当前 token 流，也不会因排队而跳过该批尚未执行工具 |
| `followUp(message)` | agent 原本将停机，即无工具后续且无 steering 时才选入 | 不是每个 turn 都会混入 |
| `abort()` | 对本次 run 的 AbortController 发 signal；provider、工具、hook/订阅者协同响应 | 不是撤销已经写盘的文件，不保证不合作的工具立即停止 |
| `waitForIdle()` | 当前 run 和 awaited listeners 均完成 | 不是只等收到 agent_end 字样 |

依据：[队列 API][queues]、[loop 的轮询位置][loop-run]、[订阅与结算][run-settlement]。

经典 Agent 的 steering/followUp 默认都是 `one-at-a-time`；可改 `all`。队列 mode 控制**一次出队多少条消息**，不是工具执行并发。`continue()` 通常要求尾消息是 user/toolResult；若当前尾消息是 assistant，它会先尝试消费队列形成新 prompt，否则拒绝继续。空历史或仅 system 历史也不能继续。[队列实现][queue-implementation]、[输入与继续][prompt]

顺序工具路径在每项完成后检查 abort，可能停止处理剩余调用；并行路径在预检和并发启动边界检查，并把 signal 传进所有已启动执行。实现中没有通用“事务回滚文件写入”机制。课程的停止验收应分别检查：不再发新模型请求、工具是否响应取消、运行何时 idle、已产生的真实副作用是什么，而不是只检查 UI 按钮变灰。[顺序/并行工具实现][parallel]

## 8. 错误边界和恢复责任

| 错误位置 | 本次核查到的处理 | 上层仍需负责 |
| --- | --- | --- |
| 找不到工具、参数无效、before block、execute throw、after throw | 变成带 call ID 的 error toolResult，通常允许模型下一轮修正 | 控制反复失败的预算、对用户解释 |
| provider 正常协议输出 stopReason error/aborted | finishTurn 后直接 turn_end/agent_end，不能被 continue decision 复活 | 是否重试、何时重试、如何整理上下文 |
| `streamFn` 或 loop hook 意外 throw | 低层 loop 本身没有通用兜底；`Agent.runWithLifecycle` 捕获并合成 error/aborted assistant message 及结束事件 | 自定义回调遵守契约、日志、不能把所有故障当模型业务错误 |
| Agent 事件监听器 throw | 因为 await listener，可能打断正常路径并进入 Agent failure path；失败事件监听再 throw 仍可向调用方传播 | 监听器自身隔离、容错和避免重复副作用 |
| 上下文变换/转换、getApiKey、队列回调失败 | 类型文档明确要求这些回调不 throw/reject，提供安全 fallback | 回调设计与自定义实现的异常责任 |

证据：[预检/执行][tool-preflight]、[run lifecycle catch/finally][run-settlement]、[hook 契约][loop-config]。不能用“Agent 自动恢复一切错误”总结这套设计。特别是低层 `agentLoop()` 的 EventStream wrapper 仅把成功完成接到 `stream.end`；直接调用低层 API 时必须遵守其回调契约，不能假定有与高层 Agent 一样的正常 error 事件序列。[低层入口][low-level]

## 9. Provider / Model / API / Auth 的分工

### 9.1 不是单个 OpenAI-compatible base URL

`Model` 描述模型 ID、provider、api、baseUrl、输入类型、contextWindow、maxTokens、cost、thinking 映射及协议兼容字段。**provider** 是供应商/凭据/模型目录归属，**api** 是具体协议实现；一个 provider 可以使用多个 API，一种 API 也可以被多个 provider 复用。[Model 定义][model-type]、[Provider 定义][provider-type]

当前 `Models` collection 负责注册/查询 provider、解析认证，并调用 owning provider 的 stream/streamSimple；Provider 负责模型目录、认证语义与实际请求行为，具体 API adapter 负责网络协议和消息转换。`stream` 接受 API-specific options，`streamSimple` 提供统一选项；`complete/completeSimple` 本质上等待对应 stream 的 `.result()`，不是另建一套完成请求引擎。[Models dispatch][model-dispatch]

经典 Agent 接受注入 `streamFn`，也可由宿主显式设置 fallback；没有配置 streamFn/fallback 时抛错。core 不需要硬编码完整 provider 目录。默认 CLI 在 SDK 中注入 `modelRuntime.streamSimple`。[streamFn 默认边界][stream-fn]、[SDK 装配][sdk]

### 9.2 认证在请求边界解析

低层 loop 支持每次请求调用 `getApiKey(provider)`，用于长工具执行之后刷新短期 token，再回退配置中的 apiKey。默认 CLI 更高层的 Models runtime 还会解析 API key/OAuth、headers、environment 和认证提供的 baseUrl。[loop 认证点][stream-boundary]、[Models applyAuth][model-dispatch]

当前 Models auth 的优先关系有明确约束：显式 request API key（provider 支持时）优先；否则读存储 credential；有存储时由它决定认证，不会因 OAuth refresh 失败而悄悄换环境变量里的身份；只有没存储 credential 才查 ambient/env。OAuth 剩余有效期不足默认五分钟时，通过 credential store 的 modify 锁内再次检查后刷新，保存轮换凭据；刷新调用带 15 秒 timeout。[认证解析][auth]

调用者还要区分直接 provider/API `streamSimple` 与 Models 包装：类型契约允许直接 streamSimple 缺认证时同步 throw；Models 会通过 lazy stream 包装异步 auth/dispatch，setup 失败会转为 error 事件。写通用适配器时应同时处理“尚未拿到 stream 就失败”和“已得到 stream 后 error 终止”。[stream 契约][stream-events]、[Models dispatch][model-dispatch]、[lazyStream 实现][lazy-stream]

本项目后期可以先实现单 provider adapter，但应独立保留：模型能力、请求转换、结果/usage 归一化、凭据获取、错误分类五个概念。统一接口不等于每个模型都支持相同 thinking、缓存和参数；兼容字段本身正说明差异需要有归属。[模型兼容元数据][model-type]

## 10. 新 AgentHarness 与经典 Agent 的关系

`pi-agent-core` 根入口已导出 `AgentHarness` 和 `harness/session`，但**默认 CLI 仍构造经典 Agent/AgentSession**；新 Harness 创建出现在 experimental worker 路线。它不是别名，也不是经典 loop 自动升级后的唯一实现。[根导出][core-exports]、[SDK][sdk]、[架构地图](01-upstream-architecture.md)

新 API 的外层 `AgentHarness` 管理一个 Session、Models、工具与资源、重试和压缩设置、Hooks/Events，以及命名 Lane。Lane 管理自己的 tip、model/thinking/tools、inbox 与 Operation；公开了 `accept → drive`、prompt、compact、navigateTree、resume、abort、steer/followUp/nextRun、watch 和运行检查等操作。`AgentHarness.create` 返回 harness **以及 open operations**，由宿主决定后续驱动，而非构造时直接重放外部副作用。[新 public API][harness-api]、[无 effect attach][harness-create]

其独立 `driveOperation` 对持久状态分派：

```text
starting → checkpoint → assistant.ready → assistant.effect_pending
                          ↓ result                 ↓ recovery
                        tools → checkpoint / settled
          另有 retry_wait、deferred.suspended、summary.*、navigation.*
```

这是精简结构示意，并非所有边的完整 FSM。实现对每一步要求前进；若 state 不变且未进入取消状态，会抛 SessionInvariantError。effect_pending 使“已记录即将发起的副作用，但外部结果未知”能成为恢复时可辨认的状态。[drive 状态机][harness-drive]

新 Harness 默认 steering/followUp 为 **all**，经典 Agent 默认 **one-at-a-time**；两者工具默认都是 parallel。新工具恢复会考虑原已保存及当前工具声明的 `replay="safe"`，而不是随意重做未知结果的副作用。不要把经典事件表、队列默认值或 abort 行为未经逐项核查套进新 API。[新默认值][harness-defaults]、[工具恢复判断][harness-replay]

再强调：这里的 Session 来自 `pi-agent-core/harness/session`。独立 `pi-durable` 当前公开的是另一轮 Pico 演进的存储和 records；新 AgentHarness 和 `pi-durable` 不是同一个实现的两个名字。[新 API Session import][harness-api]、[pi-durable README](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/durable/README.md#L1-L30)

## 11. 值得转成课程验收的行为

以下是调研建议，具体关卡取舍应结合课程总设计：

- 学习者能拿一条完整轨迹指出 input、assistant toolCall、匹配 toolResult、下一次模型请求和停机原因；前期顺序执行足够。
- 不把中间 token/partial tool arguments 当已完成消息；在截断、无效参数和未知工具时不产生不该发生的副作用。
- 把工具错误回传与运行基础设施错误分开；模型有机会修正错误，但总预算能保证结束。
- 能说明 transcript、请求上下文和 UI 事件不同，并用事件观察执行，而不是只看最终回答。
- 支持运行中追加新意图与取消时，给 steering/follow-up/abort 明确语义；证明终止后无新请求，承认已发生副作用。
- 在毕业编程任务中展示 read/edit/write/命令执行与验证的闭环，再解释会话保存、恢复、上下文管理和扩展如何围绕同一个 loop 装配。
- 将持久 effect intent、Lane、多客户端、deferred provider 等放在进阶研究方向，避免把主线变成复制上游实验状态机。

## 来源索引

[agent-types]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/types.ts#L370-L476
[messages]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/ai/src/types.ts#L505-L577
[agent-readme]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/README.md#L51-L72
[default-convert]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/agent.ts#L38-L45
[tool-declarations]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/agent-loop.ts#L317-L376
[stream-boundary]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/agent-loop.ts#L378-L464
[prompt]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/agent.ts#L370-L445
[loop-run]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/agent-loop.ts#L100-L315
[run-settlement]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/agent.ts#L507-L612
[events]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/types.ts#L478-L500
[stream-events]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/ai/src/types.ts#L693-L748
[tool-preflight]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/agent-loop.ts#L689-L771
[tool-execution]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/agent-loop.ts#L773-L860
[tool-result]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/agent-loop.ts#L863-L898
[validation]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/ai/src/utils/validation.ts#L310-L350
[validation-coercion]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/ai/src/utils/validation.ts#L59-L139
[truncated]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/agent-loop.ts#L463-L504
[tool-policy]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/agent-loop.ts#L506-L520
[agent-defaults]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/agent.ts#L247-L253
[parallel]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/agent-loop.ts#L527-L657
[batch-termination]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/agent-loop.ts#L685-L687
[queues]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/agent.ts#L256-L351
[queue-implementation]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/agent.ts#L143-L174
[loop-config]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/types.ts#L187-L339
[low-level]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/agent-loop.ts#L33-L98
[model-type]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/ai/src/types.ts#L1061-L1105
[provider-type]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/ai/src/models.ts#L135-L217
[model-dispatch]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/ai/src/models.ts#L831-L904
[lazy-stream]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/ai/src/api/lazy.ts#L40-L58
[stream-fn]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/stream-fn.ts#L1-L20
[sdk]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/sdk.ts#L380-L445
[auth]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/ai/src/auth/resolve.ts#L27-L174
[core-exports]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/index.ts#L43-L91
[harness-api]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/harness/agent-harness.ts#L518-L622
[harness-create]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/harness/runtime/harness.ts#L374-L408
[harness-drive]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/harness/runtime/drive.ts#L28-L106
[harness-defaults]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/harness/runtime/harness.ts#L59-L79
[harness-replay]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/harness/runtime/drive/tools.ts#L520-L560
