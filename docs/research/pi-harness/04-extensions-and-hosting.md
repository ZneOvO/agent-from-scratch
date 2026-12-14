# 04．扩展、资源与宿主接入

调研日期：2026-09-24。固定源码基线：[`7c696c00f34cf773c86d33093de8d5711994c5e4`](https://github.com/earendil-works/pi/tree/7c696c00f34cf773c86d33093de8d5711994c5e4)。本章区分 coding-agent 的当前默认 CLI 运行模式、进程内扩展、资源包与上游实验服务化；实验内容见 [09．上游演进](09-upstream-evolution.md)。本次仅静态阅读上游代码和官方文档，没有安装或执行第三方扩展。

## 1．核心结论与职责划分

Pi 的 TUI、print、JSON 和 stdin/stdout RPC 复用会话能力，扩展代码也可以在这些模式加载。Extensions 是有执行能力的同进程模块；skills、prompt templates 是模型输入资源；packages 是分发这些资源的容器。扩展与 agent 具有同一操作系统权限，不能把 hook 或项目 trust 机制当成操作系统沙箱。

| 机制 | 所在边界 | 它解决的问题 |
| --- | --- | --- |
| Extension | 进程内 TypeScript/JavaScript 执行模块 | 注册工具、命令、hook、provider、UI、状态 |
| Skill | `SKILL.md` 与关联文件 | 按需给模型一套操作知识 |
| Prompt template | 可展开的 Markdown 文本 | 把重复提示变成带参数的命令 |
| Context file | 项目/用户指令 | 为当前工作目录增加背景与约束 |
| Theme | TUI 资源 | 改变呈现样式 |
| Pi package | npm/git/本地目录分发单元 | 安装和选择上述资源 |
| SDK / CLI mode | 宿主接入方式 | 决定谁提供输入、如何取回状态与结果 |

这些类别来自官方资源模型；并不是每种资源都意味着独立 agent、可执行插件或权限边界。[资源总览](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/how-pi-works.md#L39-L49)、[资源分发](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/packages.md#L1-L21)。

## 2．四种 CLI 模式和一个 SDK

| 接口 | 输入与输出 | 生命周期 | 关键限制 |
| --- | --- | --- | --- |
| Interactive / TUI | 终端编辑器、命令、事件渲染 | 持续到退出 | 完整终端组件依赖这一模式 |
| Print | 启动时 prompt；stdout 最后回复 | 单次调用 | 不输出完整中间事件；错误/取消的最终回复可导致非零退出 |
| JSON | 启动时 prompt；header + JSONL 事件 | 所给 prompts 完成后退出 | 单向流，不接受后续 RPC 命令；业务错误须检查事件 |
| RPC | stdin 命令；stdout 响应、事件和 UI 消息 | 长驻子进程 | 接纳 prompt 的响应不等于运行完成 |
| SDK | 同进程 TypeScript 方法、状态、订阅 | 由宿主管理 | 宿主负责创建、绑定、清理生命周期 |

默认直接运行且终端可交互时使用 TUI；输入或输出被管道/重定向时可以自动选择 print。所有 CLI 模式复用 agent、session、resource、tool 能力，区别是入口与呈现。[模式契约](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/cli-integration.md#L1-L87)。

实际 CLI 主路径先建立 `AgentSessionRuntime`，再根据模式调用 `runRpcMode`、`InteractiveMode` 或 `runPrintMode`。不能根据某一 mode 的 UI 代码倒推核心循环必须依赖终端。[主入口模式分发](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/main.ts#L849-L855)、[mode 分支](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/main.ts#L934-L982)。

### 2.1 SDK 的可替换边界

`createAgentSession()` 可以注入 `ModelRuntime`、模型、`SettingsManager`、`SessionManager`、`ResourceLoader` 和工具配置。默认使用文件配置、持久 session 和常规发现；宿主也可提供内存 session 或完全自定义资源加载器。`AgentSessionRuntime` 进一步负责 new/switch/fork/import，每次替换失效的会话资源并给宿主重新绑定的机会。[SDK 契约](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/sdk.md#L26-L114)。

CLI 的服务层先按目标 `cwd` 建立模型、配置和资源服务，加载扩展注册的 provider，再创建会话；diagnostics 由服务返回，是否显示或中止交给 app 层。这个结构的借鉴点是：环境选择和依赖组装在宿主完成，核心模型循环只面对明确服务。[服务创建](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/agent-session-services.ts#L130-L200)。

### 2.2 RPC 是协议适配，不是新增 agent

RPC 是 stdin/stdout 上的严格 JSONL：以 LF 分帧，可接受 CRLF；不要用会把 U+2028/U+2029 也当换行的 reader。stdout 只承载协议，日志走 stderr；客户端须持续消费输出并遵守背压。命令可带 ID，响应沿用 ID，不能依赖异步响应的到达顺序。[RPC framing 与关联](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/rpc.md#L22-L56)。

`prompt` 成功只表示已接纳、排队或被处理，provider 仍可能稍后失败。`agent_end` 是一个底层 run 的结束，`agent_settled` 才表示本次会话级工作不再自动继续。应先订阅再发送 prompt，避免极快完成造成丢失；`RpcClient.promptAndWait()` 已封装这个顺序。关闭 stdin 请求有序关闭 runtime，意外进程退出仍由客户端处理。[RPC 生命周期](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/rpc.md#L58-L93)。

这与新 `pi-client/pi-server/pi-protocol` 的实验 CBOR/路由协议是两条线。当前研究不建议本项目为了“看齐 pi”替换已有 HTTP/SSE 接口；先保持相同核心可由不同宿主驱动的边界即可。[09．上游演进](09-upstream-evolution.md)。

## 3．资源发现与加载顺序

### 3.1 位置与配置

用户级 agent 目录默认为 `~/.pi/agent`，包含 settings、models、auth、extensions、skills、prompts、themes 及系统提示文件；项目级资源通常位于当前目录 `.pi/`。`SYSTEM.md` 替换默认 system prompt，`APPEND_SYSTEM.md` 追加内容；受信任项目对应文件优先于用户对应文件，同名文件并非自动拼接。[配置位置](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/configuration.md#L1-L45)。

Context files 是另一条路径：先取 agent 目录指令，再按从祖先到当前目录的顺序加入；同目录的 `AGENTS.override.md` 替代同目录常规文件，但不压掉别的目录。此路径不受 project trust 控制，除非显式禁用 context loading。[context 发现实现](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/resource-loader.ts#L175-L211)、[配置语义](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/configuration.md#L39-L45)。

### 3.2 一次 reload 的真实路径

```text
个人/显式 CLI extensions 预加载
  → 决定 project trust
  → 按 trust 重新读取 settings
  → 解析 package 与显式资源路径
  → 加载最终 extension 集合
  → skills / prompt templates / themes
  → context files 与 system prompt 文件
  → 创建会话并绑定宿主 UI/动作
  → session_start
  → resources_discover 补充 skill/prompt/theme 路径
```

这是 CLI 提供 trust resolver 时的两阶段流程：预加载阶段强制项目不受信任，因此项目扩展不能先运行再替自己批准；最终加载复用已加载的个人/CLI 扩展，不重复运行其 factory。没有 trust resolver 的自定义宿主应自己明确 policy，不能假设任何 SDK 调用都等价于交互式 CLI 的提示流程。[两阶段 reload](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/resource-loader.ts#L435-L459)、[复用预加载实例](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/resource-loader.ts#L639-L690)。

具体排序不能概括成一个“全局配置总是覆盖项目”的口号：

- package resolver 先收集项目 packages，再收集用户 packages，对同一 package identity 去重时项目优先；显式本地资源也先项目后用户，再加自动发现资源。
- ResourceLoader 合并 extension 路径时，显式 CLI 路径排在解析出来的 enabled extensions 前；inline factories 最后进入最终扩展列表。
- extension factory 按路径顺序逐个 `await`；运行事件按扩展顺序及注册顺序派发。
- 不同资源有自己的冲突规则，例如同名 extension 工具取首先注册者，extension 工具又能覆盖同名内置工具；不能把工具规则推给所有配置字段。

[package 顺序](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/package-manager.ts#L913-L965)、[CLI 路径合并](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/resource-loader.ts#L483-L527)、[inline 顺序](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/resource-loader.ts#L675-L681)、[工具冲突](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/extensions/runner.ts#L586-L596)。

`bindExtensions()` 先绑定 UI、mode、命令上下文动作、取消与关闭处理器，再发 `session_start`；随后 `resources_discover` 可增加技能、模板、主题并重建 prompt。这意味着“模块导入完成”和“会话已经可以调用宿主 UI/动作”是两个阶段。[绑定与资源发现](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/agent-session.ts#L2919-L2965)。

## 4．Extensions 如何从声明进入执行

### 4.1 加载与注册

扩展导出接收 `ExtensionAPI` 的默认 factory。Pi 用 `jiti` 加载本地 TypeScript，并等待异步 factory。factory 调用 `pi.on()`、`registerTool()`、`registerCommand()`、`registerProvider()` 等建立本扩展的能力集合；加载失败会丢弃 loader 管理的待提交 API 注册变化并记录错误。这种局部回收不会撤销扩展在 factory 中自行执行的任意 OS 副作用。[模块加载](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/extensions/loader.ts#L479-L513)、[注册 API](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/extensions/loader.ts#L228-L284)、[factory 与逐个加载](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/extensions/loader.ts#L536-L635)。

长生命周期资源应在 `session_start` 或实际使用时创建，在 `session_shutdown` 幂等清理；不能在 factory 里随手启动进程、socket 或 watcher，因为某些命令只需要加载扩展定义，并不会开始会话。reload 会替换 runtime，旧 context 随之失效。[官方生命周期约束](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/extensions.md#L44-L67)。

### 4.2 工具执行并非“extension 自己再跑一个循环”

```text
factory 注册 ToolDefinition
  → extension runner 收集工具
  → 转成 AgentTool（为 execute 提供 ExtensionContext）
  → 与内置工具组成 registry / 选择 active tools
  → 模型返回 tool call
  → agent-core 查找工具并验证参数
  → Agent.beforeToolCall → extension tool_call handlers
  → tool.execute(..., signal, update, ctx)
  → Agent.afterToolCall → extension tool_result handlers
  → 最终 toolResult message → 会话写入和下一次请求
```

尤其不要沿用旧版本分析：此 SHA 的 wrapper 只负责适配执行上下文，`tool_call` / `tool_result` 拦截由 `AgentSession._installAgentToolHooks()` 安装到 Agent 的 before/after hook。hook 执行时动态读取当前 runner，因此 reload 可以替换 runner 而不重新安装这两个 hook。[wrapper](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/extensions/wrapper.ts#L1-L26)、[工具 hook 安装](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/agent-session.ts#L521-L575)、[core 参数校验](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/agent-loop.ts#L703-L762)。

`tool_call` handlers 可以变更 input 或阻止调用；返回 block 会短路，handler 抛错也会阻止工具执行。`tool_result` handlers 依次看到此前 handler 的变更，可修改 content、details、isError、usage；其异常报告后尽量继续。不同事件的返回值和异常语义不同，不能设计一个“任何 hook 返回 false 都取消”的通用理解。[tool_call/tool_result runner](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/extensions/runner.ts#L1082-L1152)。

工具集合也分“已注册”和“已激活”：`setActiveTools()` 在已注册集合里选择给模型使用的工具；未知名称不能凭空生成实现。内置工具先进入 registry，extension 工具随后按同名覆盖；因此 override 内置工具是显式扩展能力，但不是额外安全隔离。[工具 registry](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/agent-session.ts#L3194-L3234)、[动态工具契约](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/extensions.md#L143-L150)。

无覆盖配置的新会话默认激活内置 `read/bash/edit/write`。`grep/find/ls/powershell` 虽有内置定义，不能因此说默认都会发给模型。运行时先构造全部内置定义，再按 allowed/excluded 限制建立 registry；`defaultTools` 调整初始选择，显式 `tools` 还承担允许集合的作用。初始 runtime 同时允许加入已加载扩展的工具，故“默认四工具”描述的是无额外配置时的内置工具选择，不是限制整个扩展生态最多只有四个工具。[默认 active 与 allow/exclude](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/sdk.ts#L258-L265)、[全部内置定义](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/tools/index.ts#L182-L192)、[runtime 初始扩展工具](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/agent-session.ts#L441-L445)。

工具返回还应区分三类信息：`content` 面向模型，`details` 面向 UI 渲染/状态重建，`usage` 记录工具内部额外模型工作。自定义工具应返回 `details`，没有结构信息时显式 `undefined`；要失败应抛异常，不能只返回一段写着“error”的普通对象就期望状态自动变成失败。`terminate: true` 也不是强制取消整个批次，而是当该批所有已完成工具都同意时跳过自动 follow-up。[工具结果契约](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/extensions.md#L130-L142)。

Pi 的输出预算在工具实现中就开始生效：公用默认上限为 2000 行或 50 KiB，以先达到者为准。`read` 保留文本头部并提示下一次 offset；shell 工具保留输出尾部，截断时把完整输出存临时文件，在 content 中给出路径，details 保存截断结构与路径。这与之后对整个会话做 compaction 是两道不同机制。扩展大输出需要自己遵守预算，并告知如何取回完整内容；宿主不应认为任何自定义工具都天然受到相同限制。[公用上限](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/tools/truncate.ts#L1-L44)、[read 截断](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/tools/read.ts#L147-L188)、[shell 截断与完整输出](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/tools/bash.ts#L314-L338)。

### 4.3 并发与事件顺序

同一个事件的 handlers 顺序执行，不意味着同一 assistant 消息中的所有工具串行执行。此版本 `Agent` 默认 `toolExecution="parallel"`，当配置选择 sequential，或该批包含要求 sequential 的工具时走串行路径。因此不能让一个并行 sibling tool 假设另一个 sibling 的结果已经存在；共享内存状态要指定顺序或自己同步，文件 read-modify-write 要锁住完整操作。[Agent 默认值](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/agent.ts#L245-L256)、[工具批次选择](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/agent-loop.ts#L509-L521)、[扩展并发约束](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/extensions.md#L111-L137)。

这也影响 steering 的解释：应按当前 loop 的批次边界理解其进入时点，不能从旧页面“打断剩余工具”字样推断已经并行启动的工具会被撤回。详细循环顺序见 [02．核心循环](02-agent-core-and-model-api.md)。

### 4.4 输入、上下文与运行边界

普通 prompt 的主顺序是：匹配 extension command → `input` hook → skill command 展开 → prompt template 展开 → 根据运行状态进入 steer/followUp 或新请求 → `before_agent_start` → 模型请求。命中的 extension command 可直接处理输入而不产生模型 prompt，且自身负责后续交互。[输入路径](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/agent-session.ts#L1606-L1665)、[before_agent_start](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/agent-session.ts#L1693-L1742)。

`context` 是每次请求前的临时投影变换，`message_end` 可以替换同角色的最终消息，`turn_end` 和 `agent_before_settle` 是有验证的条目追加/继续边界，`agent_settled` 是最终通知。hook 是会话状态机中的受定义接点，而非任意时刻随意改一份共享数组。[事件契约](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/extensions.md#L92-L117)、[会话边界实现](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/agent-session.ts#L635-L684)。

## 5．扩展状态与 UI 能力

| 状态需求 | Pi 推荐存储方式 | 恢复含义 |
| --- | --- | --- |
| 跟随活动分支的工具状态 | tool result 的 `details` | 从当前分支结果重建 |
| 持久但不送模型的数据 | `pi.appendEntry()` | 加入 custom entry |
| 需要送模型的自定义内容 | `pi.sendMessage()` | custom message，显示与否另设 |
| 跨 session 数据 | 扩展自己的外部存储 | 自行管理生命周期与一致性 |

分支敏感状态要从 `getBranch()` 重建，不能扫描整个文件把已经放弃的备选路径也算进去。UI 展示和模型 content 是不同对象；`details` 适合恢复或渲染，不自动进入模型请求。[扩展状态契约](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/extensions.md#L169-L182)、[会话与投影](03-sessions-context-and-recovery.md)。

extensions 在 TUI、RPC、JSON、print 都可以加载。TUI 有完整终端 UI；RPC 只能代理受支持的对话框/通知，不能承载任意终端组件；JSON/print 没有 UI。用 `ctx.mode === "tui"` 限制终端专用功能，用 `ctx.hasUI` 判断交互能力，并把工具逻辑与渲染分离。命令 handler 获得的 `ExtensionCommandContext` 比生命周期 hook 的 context 更强，含等待 idle、切换会话、reload 等操作；这些操作若直接嵌入某些运行 hook 可能死锁。[UI 与 context 契约](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/extensions.md#L156-L200)。

## 6．Skills、模板与 packages 并不是不同名字的工具

### 6.1 Skill：渐进加载知识

启动时 skill 的名称、描述、路径进入 system prompt；完整 `SKILL.md` 默认由模型在相关任务中通过读取工具按需加载。这个路由依赖模型，可能遗漏；`/skill:name` 则直接读文件、去 frontmatter、带 location/base directory 包装后展开成输入。`disable-model-invocation: true` 使 skill 不进入自动选择目录，但仍可显式调用。[技能行为](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/skills.md#L41-L65)、[显式展开实现](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/agent-session.ts#L1792-L1820)。

skill 目录可携带脚本、参考文档和资产，但加载 Markdown 不会自动把脚本变成注册工具或安全执行域。即使规范存在 `allowed-tools` 等字段，也不应推定这些文字等价于本项目运行时的授权系统；实际权限由执行边界决定。[技能结构与字段](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/skills.md#L9-L39)、[frontmatter 与运行权限](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/skills.md#L67-L85)、[安全边界](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/security.md#L1-L19)。

### 6.2 Prompt template：确定性文本展开

模板以文件名成为 `/command`，支持位置参数、全部参数、默认值与参数切片；展开发生在模型接收前。它适合复用“审查哪些内容”的提示，不承担新工具执行协议；同名 extension command 先有机会消费命令。[模板语法与顺序](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/prompt-templates.md#L1-L59)。

### 6.3 Package：分发单元

Pi package 可以是 npm 包、git 仓库或本地目录。它使用 `extensions/skills/prompts/themes` 约定目录，或在 package.json 的 `pi` 字段指定资源路径与 glob。settings 中的资源过滤只能缩小包声明的集合，不会暴露包未声明的资源。project/local 声明与 user 声明按 package identity 合并，版本化 npm 规格以及 git tag/commit 可固定来源。[package 规范](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/packages.md#L29-L72)、[过滤和 identity](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/packages.md#L94-L127)。

包可携带 runtime dependencies；Pi 自己提供的库应声明为 peerDependencies，避免物理复制导致重复 registry 或类实例。不同包有独立 module roots，不能依赖碰巧共享依赖实例。这是应用扩展的依赖卫生，并非沙箱隔离。[包依赖](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/packages.md#L76-L92)。

## 7．核心、内置扩展、示例与外部生态

| 能力 | 本次固定版本的位置/状态 | 研究时应怎样表述 |
| --- | --- | --- |
| session、compaction、retry、tool hooks、resource loader、SDK/RPC | coding-agent 主路径 | 当前核心会话/宿主能力 |
| read/bash/powershell/edit/write/grep/find/ls | 内置工具类型与构造器 | 有内置实现，实际 active 集合仍由配置决定 |
| llama.cpp provider 管理 | `src/extensions/index.ts` 的 hidden inline extension | 当前 CLI 随附的内置扩展 |
| permission gate、protected paths、sandbox | `examples/extensions` | 可加载的参考实现，不能说默认开启 |
| subagent、plan-mode、todo | `examples/extensions` | 可用扩展表达的产品策略，不是核心循环必有步骤 |
| npm/git 第三方包、可能的 MCP 桥接 | 外部安装的扩展生态 | 按具体包另行审计；不能从支持扩展推定默认自带 |
| 新 client/server/protocol、Chord facets | 上游演进线 | 按 [09](09-upstream-evolution.md) 说明成熟度和调用路径 |

[内置工具集合](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/tools/index.ts#L94-L114)、[当前内置扩展列表](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/extensions/index.ts#L1-L4)、[CLI 注入内置扩展](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/main.ts#L563-L568)、[示例索引](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/examples/extensions/README.md#L1-L56)。

对外部生态，本次没有安装、运行或逐个核验 package gallery，因此不列第三方包为本项目基础依赖。对 MCP 的结论限于：本次已核的内置工具集合和 CLI 内置扩展列表没有提供“默认 MCP 工具桥”的证据；MCP 关卡是否保留，应由本项目希望教授的协议边界决定，而非对齐一个未经核验的 Pi 功能清单。

## 8．安全边界：project trust、hook 与 OS 隔离不同

Pi 官方明确：默认不会在每次工具调用前询问批准；它使用启动用户的操作系统权限，扩展和子进程也具有这些权限。`cwd` 决定发现位置和工具默认目录，却不会禁止访问目录外路径。prompt injection 可以来自文件、命令输出、注释和模型内容；看日志或打开 trust 并不产生隔离。[官方安全说明](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/security.md#L1-L21)。

project trust 的目标是防止陌生项目在启动时静默加载可执行扩展、配置和包。CLI override 优先，其次个人/CLI 扩展的决策，再用已保存最近祖先路径的决策，最后按 defaultProjectTrust 处理；print/JSON/RPC 不显示内置 trust prompt，未获得决策且默认 ask/never 时跳过受保护项目资源。还存在明确例外：`sessionDir` 在 trust 前已经读取，context files 也不被这道 gate 阻断。[trust 范围和优先级](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/security.md#L27-L80)。

权限 gate hook 能检查和阻止走该工具入口的调用，但扩展自身仍可直接访问 Node API；只把内置工具重定向到容器，也不能隔离仍在宿主进程执行的扩展。完整进程放进容器/VM/沙箱和“仅工具远程执行”是不同保证。这里值得学习的是准确描述保护范围，而非照抄 Pi 的默认权限策略到教学平台。[隔离范围](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/docs/security.md#L9-L23)。

## 9．对自建精简 harness 的启示

以下建议服务于“自己实现可理解的精简 harness，最后用编程 agent 综合验收”，不要求集成 Pi SDK 或兼容全部上游扩展。

1. **保留现有产品外壳，明确宿主适配层。** HTTP/SSE 与现有 Web UI 可继续使用；模型循环不应读取浏览器组件状态，事件流由宿主转给界面。
2. **先做小而明确的 hook 协议。** 优先选择请求前 context、工具执行前、工具结果后、运行终止等有限接点，写清输入、输出、错误策略和能否继续运行。无需一次实现 Pi 的全部事件。
3. **区分声明、执行与知识。** 工具 registry 管执行；skill catalog 管按需知识；prompt template 管文本复用；不要都塞进一个动态脚本插件接口。
4. **先用可信本地注册。** 本项目可先以显式 registry 展示扩展能力，延后任意 npm/git 安装、jiti 热加载和完整第三方依赖治理。
5. **把 UI 与工具逻辑分离。** 同一编程任务应能由无 UI 的宿主运行并取回事件；这比完整复刻终端界面更能证明底层架构成立。
6. **把安全放在能力边界。** 工作区可访问范围、工具授权、取消语义、环境清理沿用本项目实际执行环境，不能用 skill 文字或 extension trust 标签替代。

可作为后段验收的最小综合案例：通过一个扩展注册工具或 context hook，不修改 agent loop；通过同一后端完成读取代码、修改、运行验证、失败修复；前端展示真实进度，无 UI 测试同样可完成；重启后恢复已完成消息，并明确标出未确定的外部副作用。这组能力覆盖 harness 的组合价值，而不是把关卡变成 Pi 配置教程。

## 10．证据范围与不确定性

本章以固定 SHA 为准；没有运行不同 mode 的完整端到端实例、加载第三方扩展、安装包或验证 package gallery。默认加载列表、hook 路径和上述模式契约都有源码/官方文档依据；外部生态的兼容性、性能、恶意扩展隔离和模型是否主动选择 skill 未做实证。上游持续变更时，应重新对照入口、registry 和已发布 manifest，而不是仅更新文档上的版本号。
