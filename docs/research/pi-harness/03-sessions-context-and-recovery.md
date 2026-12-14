# 03．会话、上下文投影与恢复

调研日期：2026-09-24。固定源码基线：[`7c696c00f34cf773c86d33093de8d5711994c5e4`](https://github.com/earendil-works/pi/tree/7c696c00f34cf773c86d33093de8d5711994c5e4)。本章追踪 coding-agent 当前 `AgentSession` / `SessionManager` 主路径；新 AgentHarness 和实验服务端的边界另见 [09．上游演进](09-upstream-evolution.md)。本次仅静态阅读上游代码和官方文档，没有运行上游依赖或模型调用。

## 1．核心结论与对象边界

Pi 的 session 是可分支的持久会话记录，模型上下文是它在当前分支上的投影；二者都不同于一次运行的事件轨迹。恢复 session 的含义是重新构造历史与配置以继续对话，不能据此推导进程中断后的工具一定只执行一次。取消运行也不会回滚已经发生的文件或外部系统副作用。

| 对象 | 它负责什么 | 不应赋予它的含义 |
| --- | --- | --- |
| `Agent` / agent loop | 一次模型响应、工具执行、后续 turn、队列与取消信号 | 整个产品会话的持久化与恢复策略 |
| `AgentSession` | 把循环、会话记录、扩展、上下文、压缩、重试接在一起 | 数据库事务、工作目录快照、外部副作用回滚 |
| `SessionManager` | JSONL 条目树、活动 leaf、上下文投影、分支与历史 | 流式 token 事件全集或可靠任务队列 |
| `AgentSessionRuntime` | 创建、切换、fork、导入会话及其绑定资源的生命周期 | 新实验 `pi-server` 的网络服务 |
| JSON/RPC/SDK event stream | 向宿主发送运行与流式进度 | session 文件格式，也不是重放执行保证 |

SDK 实际以 `existingSession.messages` 初始化 `Agent`，再创建持有它的 `AgentSession`；`AgentSessionRuntime` 切换会话时重建相应服务和绑定。不要因为 agent 包中也出现了新 `Session`、`AgentHarness` 名字，就推定上述 CLI 主路径已经被完全替换。[SDK 构造](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/sdk.ts#L380-L445)、[运行时切换](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/agent-session-runtime.ts#L206-L260)、[上游演进边界](09-upstream-evolution.md)。

## 2．持久化的是条目树，而不是 messages 数组快照

当前会话格式为 v3 JSONL。第一行是 session header，包含会话 ID、版本、时间、`cwd` 以及可选的父会话路径。其后条目有自己的 `id`、`parentId`、时间戳和 `type`。`parentId` 连出的路径才是一条对话分支；文件中的物理追加顺序包含所有分支。系统提示词和工具集合也可以作为 system message 保存在会话中，之后的 system message 记录变化，而非另存一份脱离历史的 prompt 状态。[条目契约](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/session-format.md#L27-L112)。

重要条目可按用途分组：

| 条目 | 进入未来模型上下文吗 | 作用 |
| --- | --- | --- |
| `message` | 是，但受投影规则影响 | system/user/assistant/toolResult 等完成消息 |
| `compaction` | 转成 system checkpoint 和压缩摘要 | 取代较早历史在上下文中的位置 |
| `branch_summary` | 转成分支摘要 | 把离开分支的经验带到新路径 |
| `context_edit` | 自身不进入，修改目标条目的投影 | 隐藏或替换某个条目的模型可见内容 |
| `custom_message` | 是 | 扩展发送给模型的内容，显示与否另行控制 |
| `custom` | 否 | 扩展的持久状态，可另行渲染 |
| `model_change` / `thinking_level_change` | 不是对话文本 | 恢复模型与思考等级 |
| `usage` / `label` / `session_info` | 否 | 费用统计、书签、名称等 |

这个区分直接来自条目到消息的投影实现：`custom`、`usage` 等返回空消息列表，`custom_message` 才变成上下文消息。[投影代码](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/session-manager.ts#L418-L465)。

### 2.1 写入时点与崩溃边界

`AgentSession` 订阅底层事件，在 `message_end` 追加最终消息；`message_update` 不是每个 token 都写一次 session。还要注意顺序：此函数先向扩展和公共监听器发送事件，再处理 session 持久化，因此“某个 UI 已收到完成消息”本身不能作为严格的磁盘提交确认。[事件处理与写入](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/agent-session.ts#L894-L972)。

普通新会话在尚未出现 assistant 消息时通常先保留于内存；首次 assistant 出现后，`_persist()` 创建文件并写出已有条目，之后逐条 `appendFileSync()`。已存在或明确创建过的文件有不同分支，不能简单表述成“所有用户输入都立即落盘”。本段代码也没有提供工具副作用与 JSONL 的原子提交协议。[写入实现](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/session-manager.ts#L1160-L1193)。

加载器按 LF 读记录，跳过无法解析的行；验证 header 后，会给末尾非换行内容补一个换行，避免后续追加直接粘在残缺记录后。它是实用的记录加载与尾部修补机制，不能等同于事务日志、写前日志或完整性校验系统。[JSONL 加载](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/session-manager.ts#L616-L669)。

### 2.2 tree、fork 与 clone

`branch(id)` 只移动活动 leaf；下一条记录从该 ID 生长，不删除原来的路径。`branchWithSummary()` 则先移动 leaf，再追加对离开路径的摘要。`createBranchedSession()` 将根到某个 leaf 的路径抽出到新会话。[分支实现](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/session-manager.ts#L1566-L1625)。

在产品层，`/tree` 留在同一 session 文件内导航；`/fork` 从较早用户消息建立独立会话；`/clone` 复制当前活动分支。这里的“分支”是**对话历史分支**，不是 Git 分支或文件系统快照。若前一分支已经改了文件，单纯切换会话分支不会恢复这些文件。[官方会话操作](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/sessions.md#L19-L35)。后一句是依据这些函数只操作会话记录得出的边界判断。

## 3．模型上下文是有来源的投影

```mermaid
flowchart LR
  A[JSONL 全部条目] --> B[沿当前 leaf 回溯到根]
  B --> C[选择最新 compaction 与保留尾部]
  C --> D[应用 context_edit]
  D --> E[带 sourceEntry 的会话投影]
  E --> F[请求前扩展 context 变换]
  F --> G[convertToLlm]
  G --> H[provider 适配与模型请求]
```

具体算法分三步：

1. `buildSessionPath()` 从 leaf 沿 `parentId` 回溯，再倒序得到活动分支。它不会把其他分支送给模型。
2. `buildContextEntries()` 找该路径上的最新 `compaction`。结果先放压缩条目，再放 `firstKeptEntryId` 开始的保留段，最后加压缩之后的新条目；保留段内旧的 system message 被压缩 checkpoint 取代。
3. `buildSessionProjection()` 应用所选上下文条目中的最新 `context_edit`，保留 `sourceEntry` 与投影消息的对应关系，再产出扁平 messages 以及模型/思考配置。

[分支与压缩选择](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/session-manager.ts#L390-L511)、[投影与来源](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/session-manager.ts#L519-L582)。

`context_edit` 是追加式的上下文编辑：`replacement: null` 使目标不再进入模型上下文；非空替换只改变内容，角色、来源和元数据保留。原始记录、UI 历史与统计不因此被改写。回到 edit 之前的分支位置，又能看到原来的投影。它适合解释“保留审计事实”和“调整下一次模型输入”为何应是两套操作。[条目语义](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/session-format.md#L137-L145)。

在当前实现里，每次 `prepareRequest` 都从 `SessionManager.buildSessionProjection()` 重新取得规范上下文。直接改 `session.agent.state.messages` 不能可靠替代会话历史。可执行工具来自运行时 registry，提供给模型的工具声明则由 system messages 表示；这也是为什么工具实现与工具声明必须分开。[请求投影](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/agent-session.ts#L608-L632)、[下一 turn 的 prompt/tool 更新](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/agent-session.ts#L687-L717)。

### 3.1 请求时变换与持久变换不同

扩展的 `context` hook 接收不含 system 的对话消息，Pi 在变换之后恢复 prompt/tool 状态。`context_with_system` 才接收完整 transcript，输出由扩展负责；丢掉首个 system message 会报告诊断。runner 从 `structuredClone(messages)` 开始，因此这种请求时变换与追加一个持久 `context_edit` 是不同操作。[两阶段 context hook](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/extensions/runner.ts#L1185-L1247)。

之后 `convertToLlm()` 把 coding-agent 自有角色变成 provider 通用消息：`custom`、压缩摘要、分支摘要变成 user 内容；直接执行的 `bashExecution` 通常也变成 user 文本，`excludeFromContext` 时跳过；system/user/assistant/toolResult 保留。这不是把所有本地对象不加选择地发送给模型。[转换函数](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/messages.ts#L148-L196)、[循环内变换顺序](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/agent-loop.ts#L381-L395)。

## 4．Compaction 是更新上下文视图

默认自动压缩在 `contextTokens > contextWindow - reserveTokens` 时触发；此版本默认 `reserveTokens=16384`、`keepRecentTokens=20000`，并可按 provider/model 覆盖。数值是上游当前产品默认值，不是本项目必须照搬的教学要求。[默认值与阈值](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/compaction/compaction.ts#L141-L152)、[判定函数](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/compaction/compaction.ts#L284-L292)。

压缩准备先使用规范投影，而不是原始文件全部消息；从尾部估算 token 并找合法切点，保留近期内容。若切点落在同一用户请求展开出的长过程内部，会分别处理历史和该过程前缀；会携带先前摘要，并提取读过、改过的文件信息。这样做比“按字符截掉前一半 messages”更完整，但摘要仍是有损的模型输出。[压缩准备](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/compaction/compaction.ts#L824-L957)。

压缩完成后追加的条目包含摘要、`firstKeptEntryId`、`tokensBefore`，以及当前完整 system prompt/tool checkpoint，可带 usage 和 details。下一次投影用它取代旧上下文，原始消息仍然存在于会话文件。[写入压缩条目](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/session-manager.ts#L1259-L1284)。

自动压缩至少有三个不同场景，不能统一解释成“失败就清理历史再重试”：

| 场景 | 处理 | 是否再请求模型 |
| --- | --- | --- |
| context overflow 错误，或可恢复的 length 截断 | 从未来上下文中省略最后失败尝试，压缩 | 最多进行一次相应的压缩恢复尝试 |
| 成功回答但检测到已超配置窗口 | 保留成功回答，压缩历史 | 不因该回答自动重做 |
| 正常使用量或估算使用量超过阈值 | 压缩历史 | 不因阈值重做已完成回答 |

源码还会防止上个模型的错误、上次压缩之前的旧 usage 等触发错误恢复；usage 无效时会估算，而不是直接把上下文使用量当作零。[场景与恢复预算](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/agent-session.ts#L2580-L2734)。

`session_before_compact` 可取消默认压缩或提供自定义摘要，手动 `/compact` 和自动路径均有扩展边界；关闭自动压缩不禁用手动压缩。摘要生成本身也是模型工作，可能失败、取消或重试，应有独立状态与费用记录。[压缩扩展契约](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/compaction.md)、[摘要重试事件](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/agent-session.ts#L3332-L3359)。

分支摘要与 compaction 解决不同问题：前者保存从旧 leaf 到共同祖先之间那段离开路径的工作经验，附到目标路径；后者缩小当前路径后续请求的上下文。二者都不是长期知识库，也不是持久工具执行检查点。[分支摘要官方解释](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/compaction.md#L169-L204)。

## 5．重试、取消与恢复必须分开理解

### 5.1 Agent-level retry

底层一次 `agent_end` 之后，`AgentSession._handlePostAgentRun()` 仍可能处理重试、压缩恢复和新排队消息。可重试模型错误会经过预算与可取消退避；上下文溢出被排除在普通重试外，交给压缩处理。此版本普通 agent 重试默认最多 3 次，基础延迟 2000ms；provider 自己的超时和重试设置又是另一层，不应无意中叠出无限预算。[运行后处理](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/agent-session.ts#L1468-L1528)、[重试实现](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/agent-session.ts#L3322-L3425)、[配置分层](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/settings-manager.ts#L932-L970)。

值得借鉴的新细节是：失败尝试保留在原始历史中，通过持久 `context_edit` 从未来模型投影省略。它没有悄悄改写已有失败消息；UI 和诊断仍可解释此前发生了什么。[恢复省略逻辑](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/agent-session.ts#L1015-L1030)、[退避前写入 edit](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/agent-session.ts#L3375-L3418)。

### 5.2 Abort

`abort()` 标记会话运行取消，取消 retry、compaction、branch summary，再调用 `agent.abort()`，最后等待 idle。它表达停止/协作取消，不是回滚。工具若已改写文件或完成网络请求，这些副作用不会因这个函数恢复；工具忽略信号时，等待 idle 也不能被理解成强制终止任意外部工作。[取消路径](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/agent-session.ts#L2072-L2091)。这些限制是根据取消实现与外部副作用的独立性作出的推论，不是经过崩溃实验确认的恢复承诺。

### 5.3 Restart/resume

重新打开 session 可以重建已保存的历史、配置与活动分支，然后接受新的请求。它不能恢复 JavaScript 调用栈、未完成的 stream、所有在途工具进度或内存队列。尤需区分：工具可能已完成副作用，但相应结果尚未来得及写入 session；重启后只看到缺失结果，无法据此断定工具未执行。本次主路径未发现使任意工具副作用与 JSONL 写入实现原子提交的机制，故**不能宣称 exactly-once**。[消息写入边界](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/agent-session.ts#L921-L943)、[文件写入](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/session-manager.ts#L1160-L1193)。

新 durable/server/client 代码提出更丰富的持久与附着能力，但其保证要按各自接口和状态机判断；不能把“durable”一词借给此处的普通 CLI 会话恢复。见 [09．上游演进](09-upstream-evolution.md)。

## 6．完成边界和 trace 边界

一次用户请求可能跨越多个底层 agent run：

```text
prompt
  → agent run → agent_end
  → 可选：退避 / overflow compaction / continue / 排队消息
  → agent_before_settle（扩展最后一次可请求继续的边界）
  → agent_settled（当前会话级工作不再自动继续）
```

`agent_before_settle` 可以返回新的会话条目和一次 continuation；`agent_settled` 用于最终通知。因此 Web 宿主若在 `agent_end` 立刻标记整个任务成功，会把恢复过程截断。`agent_settled` 也不是业务成功：仍要检查最后结果、错误和验收条件。[settle 控制流](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/agent-session.ts#L1468-L1552)。

SDK/JSON/RPC 事件可含 token delta、工具进度、队列和重试；session JSONL 是 header 加条目树。即使两者都使用 JSONL，它们也不是同一协议。`message_end` 是最终消息；网络流的 delta 需要前端组装并用最终消息校正。不能把一份 JSON 事件文件直接当会话持久库，不能把 UI trace 当作后续模型上下文权威来源。[事件协议](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/json.md#L1-L95)、[会话投影权威](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/sdk.md#L26-L56)。

## 7．对本项目后续关卡的启示

以下是依据上游机制提出的教学建议，不是把上游实现直接搬进本项目的决定；最终范围见 [方向决策](08-direction-decisions.md)。

| 学习目标 | 精简 harness 应验收的能力 | 可以延后的完整 Pi 能力 |
| --- | --- | --- |
| Session 与 Run 分离 | 同一会话多次运行；新运行能重建已完成历史 | 树形 UI、全部历史格式迁移 |
| 原始证据与模型上下文分离 | 一个明确投影函数；可解释为什么某条消息进入或退出模型输入 | prompt/tool delta 的全部 provider 兼容优化 |
| 工具成对关系与压缩 | 不拆坏 tool call/result；保留近期工作与关键摘要 | 分支摘要、复杂上下文编辑协议 |
| 恢复语义 | restart 后只恢复已知完成内容；对在途副作用标记不确定 | 分布式 exactly-once、自动故障续跑 |
| 完成与取消 | UI 区分运行中、恢复中、停止中、最终结束；abort 不等于 rollback | 全部 TUI 命令和复杂队列操作 |
| 编程 agent 综合验收 | 跨多轮修改代码并执行验证；可观察失败、重试与上下文变化 | 大规模会话管理与远程 worker |

前几关仍可只实现基本 loop。到后段引入 session 时，最重要的新增契约是“谁拥有历史、谁构造模型输入、谁判定本次运行真正结束”，并不要求重构已有整体架构。

## 8．证据范围与未验证项

本章覆盖固定 SHA 的源码控制流和官方契约；没有实测不同 provider 的压缩质量、进程强杀、断电持久性、并发多进程写同一 session，亦没有证明所有第三方扩展遵守取消信号。文中关于 exactly-once、回滚和安全边界的限制，是由公开实现的边界推导；这些性质若成为本项目验收要求，需要单独故障注入与副作用测试。
