# v0.1 跨节点执行契约

计划版本：1.0.0。此文件是本次具体实施约定，补齐原架构留给开工计划的字段和状态边界。N01 将其转成共享 schema/接口；其他节点消费 N01 已合入的接口。类型名称可作不改变含义的局部调整，序列化字段、状态含义、限制和兼容性改变须回报。

## 1. 发布组合与注册

- 初始版本分别为 course、level、capability、solutionSchema、program、event、API protocol 的 `1.0.0`，产品版本为 `0.1.0`；版本独立记录，当前只支持经过发布清单验证的组合，不承诺任意混配。
- 稳定公开关卡 ID 为 `connect-model`、`compose-messages`、`call-tools`。先修依次衔接，公开可执行集合仅包含这三项。后续路线可用说明文本展示，不注册不存在的执行包。
- LevelManifest 公开教学、骨架、可编辑槽位、可用能力、限制、奖励、环境/判定版本引用；私有 ExecutionProfile 由后端解析环境实现、判定实现和案例。浏览器不能提交自选判定器覆盖它。
- 关卡源数据采用受 schema 校验的 JSON/TypeScript 数据文件，教学正文使用 Markdown 加本地静态图片；受信任视图通过 `view.kind/version` 注册。未注册视图、能力、环境、判定或缺少代码投影在内容检查时失败。
- 生产注册与测试注册有独立入口。测试夹具、内部五槽关卡和确定性模型不能被生产课程路由或模型下拉框访问。

## 2. 可保存与不可保存的数据

| 对象 | 最小字段及约定 |
| --- | --- |
| SolutionSpec | schemaVersion、agents、entryAgentId、bindings；恰好一个角色 main；节点包含 id/kind/version/config、控制边和类型化数据输入 |
| BindingSpec | 稳定 bindingId、kind、非敏感 endpoint/model/options 或 tool/schema 描述；不保存临时 credentialRef |
| Draft | draftId、levelId/version、solution、editorState、revision、baseSnapshotId、teachingStateRef、updatedAt；不完整方案可保存 |
| ConversationRevision | revisionId、generation、teachingRound、system、history、currentInput、sourceRunIds；独立于 SolutionSpec 保存真实运行历史 |
| EvaluationSnapshot | snapshotId、原方案、编译内容、SourceMap、绑定实际内容、所有依赖版本及资料、固定任务输入/消息版本、案例计划；可由摘要定位到实际内容 |
| CompletionSnapshot | snapshotId、evaluationId、EvaluationSnapshot 的持久内容、levelId/version、通过证据摘要；创建后不可变 |

方案中的消息数据通过引用或配置表达。实际第二关发送的历史既属于本次 PreparedRun 固定输入，也以独立 ConversationRevision 记录，不能把可变全局消息放进方案。通关快照保存当时固定输入；下一关 `starter.imports` 只选择非敏感模型配置、消息结构和允许能力，不导入前关练习对话。

## 3. 节点、能力和编译

N01 固定以下输入引用联合类型：常量 `{kind: constant, value}`；任务输入 `{kind: input, path}`；当前 Agent 状态 `{kind: state, key}`；上游输出 `{kind: output, nodeId, port}`。路径只做已验证的数据访问，不执行脚本。配置 schema 和端口 schema 由能力注册提供。

基础能力至少包括 messages.build、llm.call、tools.requests、tools.execute、messages.appendToolResults、state.write、branch、finish。第二关自动历史封装为明确配置的消息组件行为，不改变 llm.call 单次调用语义。messages.appendToolResults 保留原 assistant 工具请求与 tool_call_id 的对应关系。

`execute(config, resolvedInputs, context) -> {outputs, exit, stateChanges}`。context 仅提供当前 Agent 状态的受控读、模型/工具调用句柄、预算、AbortSignal 和脱敏事件写入；能力不直接提交全局状态、不取得密钥、不启动调度器以外的循环。错误可走声明的错误出口。

Program 保存 programVersion、展开节点、控制边、入口、固定依赖、SourceMap 和循环区域元数据。每条控制边指定 from/exit/to。有限谓词包含工具请求存在、计数比较、结果状态比较；不使用 eval。

编译验证节点/引用/端口、入口唯一、出口覆盖、所有必经路径输入已定义、版本兼容和公开限制。v0.1 接受单入口可归约循环：回边必须指向支配其来源的循环头；回到循环头时开启新迭代并清除该循环区域上次迭代的可见节点输出，循环外支配节点输出保持可见。编译器生成区域与输入可用性元数据，内核执行；嵌套循环按区域层次失效。不能证明可见性的引用给出字段诊断，跨轮累积通过显式 state 读写。

每次执行节点分配新 activationId，已提交输出记录所属 Agent、nodeId、activationId 和当前区域迭代。读取当前路径最新且仍有效的输出；旧激活不得成为新循环未执行分支的隐式默认值。

复合能力使用具名输入/输出及子流程模板展开，命名空间改写内部节点 ID，并保留用户组件→原语→代码位置映射。手工流程与同等模板展开后在同一假模型/工具下产生相同模型输入、调用顺序、状态和产物。

代码投影从 Program 生成 TypeScript，可依赖平台运行 helper，不承诺脱离平台运行。N02 提供共同 fixture；G02 在测试隔离环境运行投影所用 helper 并比对可观察行为，避免仅比对字符串。密钥始终为占位符。

## 4. 运行、限制、事件与错误

运行状态：queued → running → completed / failed / cancelled / interrupted；queued 可直接 cancelled。终态只接受一次，停止后迟到结果不能提交 stateChanges、覆盖报告或启动节点。

RunHandle 提供 runId；start 快速返回，内存队列异步执行；cancel 幂等；observe(runId, afterSeq) 返回后续事件或显式缺口；getReport 查询运行状态与已定稿报告。

预算集中在受控句柄按调用前预留：模型次数、工具次数、步骤数、整次时间、上下文容量各自记录。外部未真正发出时可记录 rejected，不伪造调用证据；已发送请求不因中断返还调用次数。步骤和外部调用都观察同一取消源，平台硬限制不能被复合能力绕过。

| 参数 | v0.1 默认值/口径 |
| --- | --- |
| 关卡 1 | 输入 2,000 Unicode code points；输出 512 tokens；模型 1 次、60 秒 |
| 关卡 2 | system 与每条新增 user 输入各 2,000 code points；整份消息 content 合计 24,000 code points；输出 1,024 tokens；每次点击模型 1 次、60 秒 |
| 关卡 3 | 模型 1 次/60 秒/512 tokens；网页 1 次/30 秒；HTML 解码前网络实体与解压后内容均至多 2 MiB；请求消息容量采用公开展示的第二关结构上限 |
| 平台本地硬上限 | 单次 256 步、16 次模型、16 次工具、600 秒；前三关使用更严格的已定配置，编译/启动不得悄悄降低关卡承诺 |
| 队列 | 每会话 1 个活动运行、最多 2 个排队；进程最多 2 个活动运行；超额返回可重试的容量诊断，不发外部请求 |
| 会话 | 滑动闲置 30 分钟、绝对 8 小时；活动任务计作使用；过期停止、清理并撤销凭据 |
| 事件 | 活动时保留最新 10 MiB；终态后保留最多 30 分钟；大内容独立会话引用；逐帧流式 token 可批量成 delta 事件 |
| 本地轨迹 | 默认最近 50 次详细轨迹、单次最多 5 MiB；缩减轨迹保留摘要/缺口标记，不删除草稿和通关快照，不作为判定证据来源 |
| 请求保护 | JSON 请求体 512 KiB、每会话每分钟最多 20 次启动/凭据变更；其他读取有限流，SSE 不按每个事件计请求 |

这些是计划默认值，N01 声明为配置并 N06 真实呈现有效限制；无证据不要追加更小限制。若真实样例无法在安全体积内运行，由所属 Owner 给测量证据并反馈调整，不能偷偷截断。

事件信封沿用总体架构：schemaVersion、eventId、runId、seq、timestamp、type、payload，以及适用的 agentId、agentSpecId、parentAgentId、nodeId、activationId、parentEventId。seq 单调，客户端按 eventId 去重、seq 排序；SSE 支持 afterSeq 或 Last-Event-ID 对应序号。缺失窗口返回 gap 与摘要，不触发外部重放。

错误包括配置、能力不支持、方案执行/参数、限额、网络/协议、供应商状态、平台/环境、取消。记录来源与已知事实，不从一次超时推断供应商宕机。模型/工具超时及断连产生不完整调用；第一、二关按未完成；第三关超出已公开规则上限为失败，明确外部服务中断或主动停止为未完成，错误分类由关卡判定应用，不能硬编码到适配器。

## 5. 真实接入和证据

ModelAdapter 接收标准 role/content/tool_calls/tool_call_id 消息、固定模型绑定、输出上限、能力需求及受控上下文，产生增量事件与终态响应。callModel 恰好一次 HTTP 模型请求，禁用 SDK 自动重试；参数校验和 describeBinding 为纯操作。工具参数分片在完整响应后组装校验，不能提前执行半条请求。

DeepSeek 样例配置使用设计文档已定地址/型号，关闭思考的协议参数在 N04 依据官方现行格式验证后固定。其他兼容绑定明确声明 known/unknown/unsupported 能力；第三关缺失所需工具调用支持时运行前定位诊断。不得暗中调用探测模型或替换服务；支持范围随验证清单发布。

`read_webpage` 接收 `{url: string}`，固定执行器 schema 独立于学习者提供给模型的教学声明，调用前两层都校验。输出 requestedUrl、finalUrl、redirectChain、title、textContent、可安全展示的正文结构、fetchedAt、内容摘要和调用记录引用。禁用 DOM 脚本与资源加载，展示用文本或经过清理的 HTML，代码块可读。页面 HTTP 错误、非 HTML、空正文、体积超限给明确结果，不制造内容。

出站允许公开 HTTP:80/HTTPS:443；携带模型 key 的目标必须 HTTPS。禁止 userinfo、含秘密的查询配置、环回/私网/link-local/云元数据、混合或非法 DNS 解析。验证每次重定向与实际连接使用的地址（保留 HTTPS 主机/SNI 校验）；不能只查表单或 DNS 后另走未受控连接。重定向最多 5 跳，令牌不跨源透传。访问策略及 IP 解析由成熟库完成，并用受控传输测试验证重绑定场景。

第三关 URL 判定以平台给定目标和实际请求来源链为准。规范化 scheme/host 大小写、默认端口和片段；保留 path 与 query 的任务含义；允许目标请求后的受控重定向并记录 finalUrl，不能把模型请求另一个页面视为目标完成。网页内容会变化，因此记录实际标题、正文、时间，不固定标题答案。

可信调用记录至少包含 callId、runId、agentId、activationId、bindingId、origin（real/test）、requestedAt/completedAt、request/result 引用、结束原因和错误来源。只有后端真实适配入口能标 real，客户端不能上传该标识作为事实。用量缺失保持 null/absent，展示“服务未提供”，不估人民币金额。

## 6. 单次任务生命周期与评测

TaskAttemptRunner 归属 packages/environments 的应用服务层，依赖 runtime 的公开接口。executeAttempt 接收固定 PreparedRun 及 scenario 绑定，管理 prepare → start/wait → collectEvidence → finally dispose，返回 RunReport 与 EvidenceBundle；不判分。评测和非评分试运行复用它。prepare 部分失败与 collect 失败均清理已租资源，dispose 幂等，清理问题单独记载。

EvaluationSnapshot 必须来自同一次后端编译的原方案/Program。轮次状态 preparing/running/incomplete/completed；槽位包含 caseId、固定输入/种子、attempts 与至多一个 acceptedResult。一次判定 success/failure/inconclusive；完整轮次才有 passed/not_passed。

机制关 trials=1、requiredSuccesses=1；内部综合样例 trials=5、requiredSuccesses=4，五项不同案例顺序执行。接受结果按 evaluationId/slotId/attemptId 原子去重；已有有效失败不得补掉。用户修改方案、模型、工具 schema 或固定输入创建新轮次。

内部补测由显式 resumeEvaluation 发起，仅用于没有有效结果的槽位，每槽位最多 2 次额外尝试（初次共 3 次）；取消也保留可补测槽位，但不自动补测。每次使用相同案例和新环境，绑定不兼容/服务重启时旧轮保持未完成，重新开展完整一轮。该 API 不给前三关增加自动重复运行或公开综合评测按钮。

第一关必须关联真实完成且非空文本；finish_reason=length 仍可通过并提示。第二关前三教学轮通过非评分任务运行推进，第 4 轮的同一次真实响应进入 1/1 评测，不能额外调用模型。第三关必须有指定 URL 的真实读取、非空标题与正文、关联模型请求/工具记录；无调用、未知工具、参数错、多调用均不得成功，多调用全部不执行。

第二关最终 schema：`{goal: string, sessionsPerWeek: number, minutesPerSession: number, activities: string[]}`；字段必需、拒绝类型强转，额外字段不参与评分。goal 去首尾空白后忽略 ASCII 大小写等于 Python；次数/分钟严格为 3/30；activities 恰好三项且每项 trim 非空。整段回复 trim 后直接 JSON.parse，不自动剥代码围栏、补全、纠错或评分模型修复；提示明确要求纯 JSON。具体活动内容自由。

## 7. 应用、会话与凭据

公共 API 统一 `/api/v1`。最小操作：创建会话；读取公开课程/关卡/教学/提示；compile 校验与代码；创建/查询/停止运行；创建/查询/补测/停止评测；订阅运行事件；绑定/撤销凭据。N01 固定请求/响应 DTO，G01 实现路由，不把 Program 直接执行或内部 judge/credential resolve 暴露给浏览器。

启动请求携带 requestId、levelId/version、solution、binding refs、固定任务输入/消息版本、purpose。后端解析可信规则；请求方提供的 purpose 也受已注册运行模式限制，不能借诊断模式越过关卡权限。

会话用不可猜测 HttpOnly、SameSite cookie，生产 HTTPS 设置 Secure，本地 loopback HTTP 按浏览器能力兼容。检查 Origin 与 Host；仅同源浏览器 API 请求有效，CORS 不通配。幂等键作用域为会话+操作+requestId；相同内容返回同一句柄，异内容返回 409。读取、停止、事件与大内容引用都查归属，失效对象返回可识别的会话/运行失效错误。

后端凭据绑定 sessionId、bindingId、origin、generation 与有效期，resolve 仅在受控适配内部可用。撤销/替换递增 generation，阻止旧授权启动后续调用并取消相关活动请求。明文 key 与会话 token 在日志、错误、事件产生处过滤，不能先写入再擦除。

凭据文件 schema 为 configVersion 与 connections（稳定 bindingId、endpoint/model 及用户明确保存的 secret）；文件只经用户点击保存写出，读取后重新绑定后端。不随自动保存写入浏览器存储。已授权文件句柄可保存，读取时检查权限；失效提示授权，移动/删除提示重选，取消文件对话框不丢草稿。非支持浏览器使用凭据文件导入/导出，不扩展为作品导入导出。

## 8. 工作区、历史和恢复

IndexedDB 逻辑表：drafts、completionSnapshots、progress、conversationRevisions、teachingVisits、runs/events/reportSummaries、credentialFileHandles。纯作品事务不接触秘密。编辑后约 500ms 合并保存并提供真实保存状态；页面离开尽力 flush，但失败明确提示，不承诺浏览器强退前未提交内容已保存。

saveDraft 用 expectedRevision 在本地事务比较并提交；跨标签用 BroadcastChannel 通知；冲突保留本地副本和已存版本供恢复，不能静默覆盖。applyCompletion 把被测快照、进度、奖励一次事务写入，以 evaluationId 去重。第二关自动开关解锁属于通关后的草稿/偏好更新，不改被测快照。

手动历史追加与自动追加均按 runId/消息 ID 去重。自动只加入开关启用之后、服务完成且文本完整的 user/assistant 对；完整错误答案可入历史，中断部分只留记录。回退恢复任意教学轮发送前 system/history/currentInput，递增 generation；先停止旧运行，迟到回调只能追加旧运行记录，不能写新 conversationRevision。不自动调用下一轮。

第三关每次尝试重建本关任务输入，排除第二关练习历史及此前未回传工具对话；自动历史能力解锁不改变该模式。结果仅展示，用户方案无回传或再次调用就不发生对应行为。

刷新后查询会话活动任务，从已持久化 seq 续读；SSE 断连不等同模型请求中断，先按服务端状态恢复。后端重启/过期则将旧活动视图标未完成，保留已保存草稿、记录、旧成绩并提示重新绑定。不从浏览器缓存拼接后端旧评测分数。

v0.1 固定 schema 支持表和迁移注册；未知执行版本阻止启动，未知展示事件保留原文并提示。升级草稿通过确定性副本迁移，失败保留原稿；G02 用合成旧版本验证路径，不虚构已存在的历史产品。
