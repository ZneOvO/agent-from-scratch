# n01 handoff · 会话内核与公共协议 v1.0.0

Owner 状态：实现、自验、无模型真实网页容量采集完成，待 Manager 验收合入任务分支。不是第五关产品或 g01 已通过声明。

- 获批计划：level-05-session-control v1.1.0，输入提交 a21c6a3126de0700763bf3b14136b73a083fce15。
- 独占工作树：C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/level05-n01。
- 分支：codex/level-05-session-control-n01。
- 实现与证据提交：d47b79ccdc2a2aeb7d28c0591f6a95b03a2724fb；本 handoff 随后单独提交，最终 HEAD 由 Owner 回报。
- 未改主工作区、其他工作树、计划/state/events、前端、课程注册、凭据服务或签名实现；未管理工作树、委派、扫描凭据、调用模型或升档。

## 公共能力与实际运行入口

contracts/src/session.ts 是新数据族唯一来源；所有新语义按 SESSION_CONTROL_VERSION=1.0.0 注册，旧能力、旧 strict schema 与展示回读保持原有含义。RunPurpose 新增 session，但只有可信 profile 显式 allowedPurposes 包含 session 才可编译；通用 /runs 不能靠浏览器 purpose 注入会话权限。

| 能力 | 输入 | 输出 | 出口 |
| --- | --- | --- | --- |
| session.load | 无，平台注入所选受控会话 | history:messages、head:SessionHistory | next |
| session.save | response:ModelResponse、可选 results:ToolResult[]（有工具时必须接完整结果） | acknowledgement:SaveAcknowledgement、revision:number | next |
| session.takeSupplements | messages:Message[]、response:ModelResponse | messages、inputs、consumption | supplements / empty |
| session.nextTask | response:ModelResponse | intent:NextTaskIntent或null | task / empty |
| session.control | 实际通关 flow / resultNodeId 配置 | result:json | done |

前三者和 nextTask 的 config 都是严格空对象。session.control 的 SessionControlConfig 要求真实 finish 及所有会话原语；展开原始图，不生成固定标准图。所有定义有 config、端口/输出 schema、validator、presentation、projectNode，编译器验证全部控制出口与数据可用性，SourceMap 保留组件位置。投影仍调用同一 RuntimeService。

RuntimeDependencies.sessionPort 注入 run-scoped SessionPort。Runtime 的受控 session handle 是 load()、save(response,results?)、takeSupplements(messages,response)、nextTask(response)；executor 不拿跨会话可伪造 ID。RunSession 固定 workspace/session/runChain/runId/fence/fingerprint。

- prepareRun 在任何模型/工具派发前完成初始/选中任务消费账本确认，独立于历史保存接线；不能返回空消费或重投旧 consumed 输入。
- load 只返回所选会话完整组。只有图把 history 接进 messages.build 才进入请求；Runtime 不帮用户补历史。
- save 从本 Run 不变原响应、实际 ModelRequest 和受控完整工具结果构造增量完整组。工具结果按原调用顺序关联；半批、截断、重复/缺失结果和错 scope 拒绝。每个新 input 只随首个完整后继组追加一次。group/checkpoint ID 使用 runId+callId 摘要，跨 Run 的相同 callId 也不冲突。
- takeSupplements 必须在普通完整回复或 trusted batch.appended 后执行。普通回复先保留，再追加各条独立 user。工具批次先全部结束；messages 必须与受控完整 append 一致。消费按照服务端 sequence，未确认接受的输入不可消费。已消费尚未实际 sent 的输入仍不是已生效。
- recordRequest 只在真实 adapter 的 CallRecord.status=sent 记录 inputIds 和完整历史 groupIds；不把已保存历史中相同用户文本误认本次新 input。unverifiable 历史可读、可进入上下文，但不会冒充可信 requestGroupIds。
- save await 是持久屏障：匹配 checkpoint/digest/revision/fence/当前 connectionGeneration 的 ack 才返回。save 抛错永久封住本 Run；重试写入不能让旧栈恢复。每次外部调用前 beforeDispatch、取消、原预算和原总时钟均核对；活动单次调用可返回，不能继续本批后续工具。
- nextTask 必须是完整无工具回复、其保存确认已完成，所有消费输入已有完整保存后继。端口再原子裁决待补充/队列暂停。仅产生意图：n02 等当前 Run 真正 completed 后按同租约/fingerprint/chain3 兑现新 Run，不能在节点返回时抢先启动。
- 缺任何能力不由 Runtime、IntegrationHost、UI 或 adapter 暗补。旧 scheduler 固定 Run 容量队列仍独立于 follow-up。

## 身份、保存材料与重连

SessionExecutionIdentity = workspaceId + agentSessionId + runChainId + runId + runLeaseFence + configurationFingerprint。SessionConnection 另加 connectionGeneration。短暂重连只增加 connectionGeneration，运行 fence、runId、checkpoint、消费记录、预算和总时钟不变。port.connection(runId) 始终返回当前代次；旧代次确认拒绝。有界等待由 n02 的公开宽限期/保存期限执行，AbortSignal 必须有效；明确失败、超时或取消封住后续 dispatch。

InputConsumption 包含消费身份、boundary、独立 inputs、savedRevision、digest、persisted:true，只有浏览器必要账本事务确认后才能 resolve。SaveCheckpoint 包含完整 group、全部必要 consumption、CAS expected/next revision、固定执行身份和 digest。

SessionCheckpointBundle 是正式完整持久材料：checkpoint + evidence[{envelope,content}] + archiveDigest。n02 在真实服务端生成点通过 IntegrationHost.EvidenceSource.getCallRecords/readContent 取得完整请求/工具/响应材料、签发认证封装，然后提供 bundle；客户端不能传任意内容要求签名。n03 一次 IDB 事务持久写 group/history/head、消费记录、完整 evidence/content，再发 ConfirmSessionSaveRequest(acknowledgement,archiveDigest)。n02 核对完整 bundle digest 才解除 SessionPort.save；SSE展示、文本摘要和seq都不能代替 ack。确认丢失可 GET 同 checkpoint 重发确认；绝不新建 checkpoint/Run。

全部内容摘要统一为 SHA256(UTF8(stableJson(value)))：对象键按码位排序，数组顺序不变；sessionContentDigest 从 authoring 导出可在浏览器/Node 使用。checkpoint.digest = 上述算法对 checkpoint 除 digest 的所有字段；group.contentDigest 对 group.messages；consumption.digest 对 consumption 除 digest。bundle.archiveDigest 对 {checkpoint,evidence}；n02 必须将该摘要与 ConfirmSessionSaveRequest.archiveDigest 比对。认证封装内容摘要也用同一算法，HMAC 算法/key/验证责任属 n02。

## 完整 HTTP 家族与下游接法

API_ROUTES 合并 SESSION_API_ROUTES 与 SESSION_ARCHIVE_UPLOAD_ROUTES，前缀仍 /api/v1。SessionApiClient 定义方法和对应精确请求/响应；其所有 schema 在 session.ts 导出，也提供常用 TS aliases。

- list/read/create/rename/delete：AgentSessionListQuery/Response、AgentSessionReadQuery/Response、Create/Rename/DeleteAgentSessionRequest；read 返回完整 SessionArchive。
- submitInput/confirmInput/editInput/withdrawInput/command：Submit/Confirm/Edit/WithdrawSessionInputRequest、SessionCommandQuery/Result，按同 commandId 查询/重试。修改/撤回用 expectedRevision；消费先赢返回 SESSION_INPUT_CONSUMED 和真实 currentInput。
- start/status/workspaceStatus/stop/reconnect/heartbeat：StartSessionRunRequest、SessionRunResponse、WorkspaceSessionRunResponse、Stop/ReconnectSessionRunRequest、SessionHeartbeatRequest。start 明确 levelId/levelVersion/purpose=session、现有 bindingRefs generation、实际 solution、允许模型次数和 fingerprint；n02 用可信 profile/原绑定授权核对，客户端不提交 Program。
- checkpoint/confirmSave/confirmConsumption/rejectPersistence：SessionCheckpointResponse(bundle完整读取)、ConfirmSessionSaveRequest、ConfirmConsumptionRequest、RejectSessionPersistenceRequest。未决 checkpoint/consumption 也在 SessionRunState 中可定位。
- archiveContent/restore：SessionArchiveContentResponse、RestoreSessionArchiveRequest/Result。历史读回不等于来源已验证；恢复只验签不补签，保留不可验证 IDs 和诊断。
- 大归档 beginArchiveUpload/uploadArchiveChunk/completeArchiveUpload：BeginSessionArchiveUploadRequest、SessionArchiveChunkRequest、CompleteSessionArchiveUploadRequest。新路由独立body≤16MiB；单chunk≤1MiB、总归档≤64MiB、最多64连续chunks；整体digest/schema验证后才恢复旧封装。不要解除全局旧512KiB限制。
- events：SessionEventsQuery/Response、SessionProtocolEvent，固定 session/run/input/checkpoint/call/activation 与连接代次，gap时回读实际状态/材料。不是持久确认通道。
- submitWorks/submission：SubmitSessionWorksRequest、SubmissionSnapshot/Report、SessionSubmissionResponse。材料包括两份实际 final/exercise 输出/响应/请求/报告、完整历史与认证证据，以及共同实际 solution/program/bindings/limits/fingerprint；n04 处理结构和公开题判定，不产生新模型调用。

SessionStore 给 n03 规定 list/create/rename/delete/read、persistInput、persistConsumption 和原子 persistCheckpoint。具体 IndexedDB/多标签租约与服务端两重登记由 n02/n03 实现。

SessionErrorCodeSchema/SessionApiErrorSchema 分离 domain错误，不改旧通用 ApiError。端口拒绝应带既有 Diagnostic：scope/group/ack/command/revision异常一般 protocol；队列/input超限为limit；缺线/缺保存为configuration；stale lease/cancel为cancellation；存储失败/确认或连接期限为platform，Runtime归 interrupted。精确枚举还覆盖 workspace_active、chain_limit、evidence_invalid、window_unverified/model_window。恢复证据不可验不影响旧已获通关快照。

## 指纹、真实继承与窗口

configurationFingerprint 与 canonicalSessionConfiguration 为统一实现；同方案 A/B、不同运行输入及重绑定临时generation不会改变指纹。保留规范化 actual solution、展开 Program/图/循环/绑定、注册依赖完整 content、limits、关卡版本。排除 SourceMap代码/展示位置、依赖 digest 展示串，以及 execution-profile/<level> 的 cases/input、每任务 scenarioConfig/evaluatorConfig；后两者的注册 scenario/evaluator dependency内容仍保留，因此判定/能力版本没有被丢掉。对象键排序、依赖按稳定身份排序；其余数组顺序保持实际语义。

n02 首选 compileSessionForExecution({solution,baseline,rules,capabilities,bindingDescriptions,fixedInput,profile})：可信 profile 显式允许session、limits一致，沿用 compileForExecution 原可编辑/绑定验证，仅注入不含动态input的execution-profile配置依赖。不要将真实 Session 输入伪装成 prepareEvaluation 的评分case。canonicalSessionConfiguration 同时兼容旧准备路径含cases的Program，但会剔除这些任务内容；原快照全内容仍保存，不覆盖旧证据。

inheritSessionCapability 复制真实 accepted kernel 与现有非敏感绑定配置，声明 createEmptySessions:true。第四→五及第五→六都保留原模型、工具、消息与循环配置；不要求重建前四关凭据文件/模型配置。实际凭据绑定仍复用旧 CredentialFiles/CredentialSession.loadAndBind；旧输入与第五关A/B历史不带入下一关。n04/n06用实际第四关 accepted snapshot 构造转换；本节点 fixture只是确定性验证，不冒充真实通关材料。

sessionControlLimits 统一第五关2–8/default6、工具2/4、120/30/600秒、4096输出tokens、2MiB HTML；toolLoopLimits仍2–6/default4原值。BuildRules/ExecutionProfile的 adjustableModelCalls 是两个严格literal声明的union，旧EvaluationRule仍只有1/1和4/5。SessionModelWindow、validateSessionModelWindow 区分已核验/不支持/未知，tokens与字符独立；RuntimeDependencies.validateModelContext 供可信已知窗口/分词预检，在预算和dispatch前拒绝。未知窗口由下游明确呈现，g01核对用户已绑定模型官方限制及实际逐调用用量，不能承诺任意模型。

## 下游测试入口

- packages/runtime/testing 导出 MemorySessionPort（只测试，无生产网络/签名权威）。它支持初始/补充消费确认、保存pending/重复确认/失败、连接断开/换代、有界期限、先预接收再confirm、CAS编辑/撤回、队列3+3/chain3及sent关联。autoAcknowledge/autoConfirmConsumption 可关闭；onCheckpoint可接事务mock；acknowledge/confirmConsumption/failPersistence/disconnect/reconnect用于时序控制。
- packages/authoring/fixtures/session.ts 提供 sessionKernelFixture/sessionFixtureInput/sessionFixtureLimits，是显式真实工具循环扩展图（仅参考/测试，不覆盖学习者实际图）。load/save/take/next可分别关闭，composite/projection和缺线可独立核对。
- n05 直接 createCapabilityRegistry + SessionControlConfig + compile/renderCode 获取端口、出口、诊断与sourceMap。n03通过 SessionApiClient/schema 接 n02；MemorySessionPort 是执行协议假端口，不是完整HTTP应用替身，浏览器事务/multi-tab fake须忠实封装它并按 DTO 两阶段确认。
- 定向命令：node node_modules/vitest/vitest.mjs run packages/runtime/tests/session.test.ts packages/authoring/tests/session.test.ts packages/contracts/tests/session.test.ts packages/integrations/tests/level05-context-sizing.test.ts。

## 验证证据与容量边界

准确命令/结果在 docs/work-products/level-05-session-control/n01/verification.json；采集与容量细节在该目录 README.md、measurement.json、完整两页JSON、capacity.json/capacity-replay.json。

- Windows/PowerShell、Node24.19.0；PATH的pnpm11.25 engine拒绝后，使用精确pnpm11.19.0 dlx按 frozen lock安装，266包原store复用，锁/依赖版本未修改。
- 两篇指定教程受控真实采集通过，sent:true；正文16039/35642code points，无截断、无模型、无凭据。
- 五模块回归25files/272tests通过。
- 全仓回归46files/529tests通过（72.44s）。之后补“消费但绕过补充后继”guard和1个反例，最终4files/32tests全部通过；不将重叠次数相加。
- 最终整仓tsc --noEmit、eslint .、check-boundaries、git diff --check全部通过。生产构建/正式浏览器门禁属于后续集成/g01，本节点未宣称完成。
- R02/R04–R07/R09/R13/R15/R17：缺线、缺能力不暗补，完整工具组/取消半批/重复save/错scope，三补充独立顺序/实际sent，普通答案后继续，保存确认丢失/旧连接拒绝/失败/取消，同Run重连预算不变与原deadline不延长，2/6/8最后成功和下一调用超限，队列/chain3/暂停，无next不接续，加载既有组且新输入不重复，composite+生成代码等价、sourceMap、指纹A/B输入等价与配置变更不等价、真实配置复制和旧套件。

候选上下文290816来自完整网页+公开synthetic answer allowance的五轮正常峰值232079×1.25向上取1024。正常API估算峰值650166bytes、归档3700821bytes；详细材料>5MiB，所以新会话路由有界扩大body，并将完整历史/证据独立存放。stress A/B376533/622665code points明确超候选，不静默裁剪。g01仍须真实五轮逐请求校准：inputTokens、所选模型官方窗口/输出预留、输出完整性、actual HTTP/API/归档字节、IDB物理体积和event/details材料；所有inputTokens目前unknown。不是“模型窗口已验证”或真实两份作品已通过。

## 残余责任

本节点无已知阻塞。n02负责HMAC密钥/签发/验证、真实HTTP、串行消费/结束/接续裁决、工作区服务端租约与安全停止/重连期限；n03负责IDB原子确认与浏览器双标签锁；n04/n06负责课程与真实已获成果判定/配置继承；g01负责真实模型、实际存储/传输及最终容量校准。发现公共契约缺口仍退n01串行修复，下游不要暗加私有字段或adapter补线。

## Manager授权的旧入口兼容补齐（n02启动阶段）

统一公开 WORKSPACE_ID_HEADER='x-agent-workspace-id' 与 WorkspaceIdentityHeaderSchema=IdSchema；旧strict StartRun/StartEvaluation DTO不变。新客户端给所有旧run/evaluation入口携带同一稳定workspace头。服务端将cookie principal关联workspace，已有绑定不能通过改头或省头绕过活动锁；头不授予读取他人会话/归档权限。无头旧客户端在该cookie存在Agent工作区活动时保守拒绝；新Session启动也检查该cookie已存在legacy运行/评测。多cookie使用stableworkspace登记检查。n02必须覆盖省头/改头/多cookie反例，n03必须带统一头。此补齐由Manager明确授权串行写n01，不改产品范围、版本、评分或旧schema。

Manager 授权的启动未知结果取消补齐：CancelSessionStartRequestSchema 使用独立 commandId/startCommandId，cancelSessionStart POST 先线性化目标启动 tombstone，迟到启动永远拒绝。响应 CancelSessionStartResponseSchema 仅允许 settled=true/state=null，或准确实际 Run state。真实 Run 的 false 响应可通过既有 status/workspaceStatus 追踪终态与租约释放；同幂等取消响应可能仍是原 false，客户端必须使用该真实 Run 句柄。后端重启后先恢复归档建立 ownership，再取消旧 start，不重新投递旧 start。请求头本身不授予读取/恢复所有权。

Manager 授权的双作品正式完成材料接入：EvaluationSnapshot.optional sessionSubmission 保存版本化 SubmissionSnapshot 的 A/B 两份 final/exercise 实际 Run、请求、响应与认证来源；组合仍严格 1/1，不新增 2/2。AcceptedResult.runId 是 arithmetic.finalRunId 的实际作品锚点，不产生合成 Run。EvaluationReport 校验实际锚点、提交 ID、两份已完成作品和固定配置；SessionSubmissionResponse 必含 nullable evaluationReport，并核对它与本次 snapshot/两作品结论一致。n04 的纯 check 返回 {report,evaluationReport}，n02仅验证/保存，不运行模型或代造评分。n03沿原 applyCompletion 原子事务保存完整 evaluationSnapshot，其 sessionSubmission 不能因会话删除/重命名而消失。相关旧 contracts/evaluation 和新组合测试一起运行；循环 import 通过 z.lazy 延迟必要 schemas。

## Manager授权的真实Session预编译补齐

新增 API_ROUTES.compileSession='/session-compile'，独立 SessionCompilationClient.compileSession，旧 SessionApiClient 和 /compile DTO不变。SessionCompilationRequest 为 schemaVersion/workspaceId/levelId/levelVersion/solution/bindingRefs/maxModelCalls/topic/currentInput；solution 用既有 DraftSolutionSchema，允许半成品/未填配置进入结构诊断，不要求先伪造可启动方案。bindingRefs为原CredentialSession generation。请求没有Run、session、租约、消费或命令身份。

SessionCompilationResponse 为 {schemaVersion,result:CompileResult,configurationFingerprint:null|string,configuration:null|SessionConfigurationSnapshot}。失败 result.ok=false 时两项强制null；成功两项必有，configuration的program/solution必须与真实CompileResult一致。前端显示result.code/program/规范solution/sourceMap与limits；Start使用成功solution/fingerprint、原bindingRefs和预算，但服务端必须重新可信编译核验，预编译不是授权或执行。topic/currentInput仅供可信profile验证，动态输入不进入指纹。

n02须复用正式registration/profile/rules与actual describeBinding，同origin/cookie/workspace与绑定generation核查；零Run、零租约、零输入消费、零checkpoint/HMAC证据、零provider探测或外部dispatch。本公共补丁验证：node node_modules/vitest/vitest.mjs run packages/contracts/tests/session-compilation.test.ts packages/contracts/tests/session.test.ts，2files7/7；全仓tsc与两文件ESLint均exit0。基线由Manager同步至496980bae91ad9637277b451feacfbfd1da6f388，未修改后端或web。