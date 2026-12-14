# n02 服务端会话协调交接

状态：已完成本节点实现与自验，供 Manager 核验合入。Owner：Sol high，未升档。初始 base `36363ce288bf9ef0a9a8a87e1327f2c62a8786ae`；公共依赖由 Manager 同步至 `31f6e2f9624a43bc23852ae3f59fbe729ea5ada4`，包含 workspace header、cancelStart、双作品正式完成材料补齐。未改 web、课程、评分、state/events；无付费模型调用、外网调用或真实凭据读取。

## 实现与注入

- `apps/server/src/agent-sessions/coordinator.ts`：工作区独占、输入与命令线性化、原 Run 重连、持久屏障、正常接续和终态。
- `authentication.ts`：本机 HMAC、完整内容/来源/请求关联校验与只读 EvidenceSource 恢复。
- `routes.ts`：全部公共 SessionApiClient/SessionArchiveUploadClient HTTP 路由及 SSE，使用 `API_PREFIX + API_ROUTES`，没有任意签名入口。
- `submission.ts`：固定已有作品、认证、规范指纹核验及纯服务注入。`SessionSubmissionService.check(snapshot)` 返回 `{ report: SubmissionReport, evaluationReport: EvaluationReport | null }`；入参深冻结，没有 runtime/evaluation/adapter 句柄。未注入时明确 503 `SESSION_NOT_SAVED`。
- `createApplicationCore` / `createProductionApplication` 接受 `agentSessionUserDataDirectory`、`submissionService`、`sessionModelContextValidator`。测试装配另外接受 clock/timing/受控准备与消费边界 barrier，生产拒绝测试 barrier。
- `trackIntegrationSessionSources` 只在真实 adapter Promise 前后记录在途调用，不替换结果；保留原真实来源认证，并在实际调用前再次核查受控原始 sources。

n04 的 profile/authoring resolver 收到 `FixedInput.task = {currentInput, topic, maxModelCalls}`，purpose=`session`。可信编译使用 `compileSessionForExecution`，不注入动态 cases/input 依赖。当前绑定沿用原 CredentialSession，Start 的 level/version、全部 bindingRefs generation、profile/rules/limits、规范 configurationFingerprint 都由服务端重新核对。无需重建前四关配置。

## HTTP 接法与成功含义

全部沿用原 same-origin、cookie 身份和脱敏检查。workspace 字符串只用于协调，不能授予其他 cookie 的归档读取权。命令正文同幂等 ID 重发返回原结果；改变正文返回 `SESSION_COMMAND_CONFLICT`。每会话命令上限 4096。

| 调用 | 成功含义与客户端下一步 |
| --- | --- |
| create/list/read/rename/delete | CRUD 严格按 cookie + workspace + agentSession 归属；删除要求无活动 Run。read 返回完整 archive。 |
| submitInput | 服务端预接收为 pendingSubmit；仍未允许消费。浏览器先持久化命令/输入，再 confirmInput。 |
| confirmInput | 激活该确切 revision/sequence。编辑或连接接管先赢时，旧确认被拒绝。 |
| editInput/withdrawInput/command | CAS 判定消费前后赢家；查询原命令可定位消费 Run，不能将 unknown 当作终止证明。 |
| start | 先同步领取工作区租约，再可信编译；初始消费仍等待浏览器账本确认，尚不代表已 dispatch。 |
| status/workspaceStatus/heartbeat | 返回当前真实连接、消费/checkpoint 候选与状态；workspace active 直到终态且底层在途 adapter 已完成清理才为空。 |
| checkpoint | 取回完整 bundle：checkpoint + 全部 envelope/content + archiveDigest，供 IDB 同事务保存。 |
| confirmConsumption | 仅在账本事务成功后发，匹配 identity/id/digest；之后才开放实际 dispatch。 |
| confirmSave | 仅在完整组、ledger、envelope/content 事务成功后发；匹配 checkpoint/digest/revision/archiveDigest，服务端原子推进历史。 |
| rejectPersistence | 关闸，中断待执行步骤，暂停队列；不自动重放外部副作用。 |
| reconnect | 同 Run、同 runLeaseFence、原预算/计时；connectionGeneration 加一，旧连接命令/ack 拒绝，follow-up 保持暂停。 |
| stop/cancelStart | 仅是停止裁决，实际底层清理仍可能在途；必须看准确 Run 的终态及 workspace active 为空再释放浏览器租约。 |
| restore / chunk complete | 验证既有证据后恢复可读归档和只读证据源；不恢复原执行栈、不签发上传内容。 |
| submitWorks/submission | 固定并认证两份已有作品，调用纯 check，严格验证公共响应并存不可变材料；不启动 Run，不补调用模型。 |

GET query 与 n03 一致：command 保留 `schemaVersion=1.0.0&workspaceId=...`，agentSessionId/commandId 在 path；checkpoint 仅 `workspaceId/runLeaseFence/connectionGeneration`；read/status/content/submission 使用 workspaceId；workspaceStatus query 可空或带同一个 workspaceId。所有 path/body/nested connection 归属字段一致性都核查。

SSE 的每个 data frame 是完整 `SessionEventsResponse`，包含 events/nextSequence/gap/state，不是裸 event。日志 256 条，缺口由 gap 标记；每 cookie 最多 4 个流，写入遵守 backpressure。`session.nextTask` 携带真正新 Run 的 connection；终态 `session.saved` 携带 reportId/reportEnvelopeId，客户端必须 read/archiveContent 并持久保存完整实际 report + envelope/content，不能只把事件当成证据。`effectiveCallId` 只在真实 onSent 写入；恢复后以 read.archive 同步 paused/effective 字段。

## 时序与停止边界

| 阶段 | 服务端线性化点 | 浏览器责任 |
| --- | --- | --- |
| 输入准备 | 预接收输入/command；confirm 精确 revision/sequence 激活 | 本地提交后再 confirmInput |
| 消费 | 同步领取当前输入并发布 consumption | 账本落盘后 confirmConsumption；未确认前零外部 dispatch |
| 普通回复后补充 | 从本 Run 受控 EvidenceSource 读取 `boundary-${actualModelCallId}` 的实际完成 response；空普通 answer 与关闭补充入口同步裁决 | 确认先赢则原 Run 消费；关闭先赢收到 RUN_ENDED，保留未提交原文 |
| 工具批次 | 实际 toolBatch 空消费不关闭补充入口 | 后续模型边界仍可处理补充 |
| 保存 | 发布完整 checkpoint；准确 ack 后原子追加组/证据/revision | 同一事务保存 checkpoint、ledger、完整证据内容 |
| 接续 | 正常终态、已保存、连接有效、无停止、许可有效且链计数 <3 才同步领取新 Run | 初始 + 最多 3 个 follow-up，共 4 个独立预算 Run；第 4 个后续项暂停 |
| 停止 | 停止先关闸并暂停队列，adapter Promise finally 后才释放独占 | 等 status/workspaceStatus，不以 UI 标志、时间或租约过期释放 |

nextTask 另检查 pending supplements 作第二道防线，追加排队不会重置自动接续次数。断连/接管立即取消自动许可；短暂刷新原 Run 可接回，绝不因此启动 follow-up。

公开默认值 `SESSION_TIMING`：heartbeat 5000ms、15s 无心跳判断连、额外 30s 重连宽限、durable ack 30s。宽限从 lastSeen+15s 计，不从 sweeper 检测时刻计。确认期限只限制持久屏障；连接正常时不代替原 120s 模型/30s 工具超时，不延长 600s Run 总时限。停止仍等待真实 adapter 清理（受其原超时/总时限约束），不能用短的确认期限提前释放锁。新协议 mutations 独立 480/min，原 20/min costly mutations、origin/auth/read 等规则保持。

未知 start 使用独立 cancel commandId + 被取消 startCommandId。未启动/prepare 中可返回 settled=true,state=null，并持久写入 tombstone，迟到原 start 不能 dispatch。并发取消同一个目标也等待同一 fsync。若已启动，返回准确 state、settled=false，随后按其 Run status/stop 到终态；幂等取消响应不负责刷新状态。重启先 restore ownership，旧 Run status=404 `SESSION_RUN_ENDED` 且 workspace active=null 才是已结束证明；pending 无 Run ID 必须 cancelStart，不自动重投原 start。

旧 `/runs`、`/evaluations`、resume 使用统一 `WORKSPACE_ID_HEADER`。cookie 已绑定活动工作区时，省略/更改 header 仍拒绝；新 Session start 检查同 cookie 所有 legacy 活动以及所有 cookie 的 stable workspace 活动。未登记旧客户端按当前 cookie 保守兼容，headerless legacy 活动同样阻止该 cookie 开始 Agent Session；不同 cookie 的未登记旧客户端没有 stable workspace 关联。header 从不授予读取权。旧 purpose=session 返回 `SESSION_PORT_REQUIRED`，必须走正式 session 协议。

常见结构化错误：`SESSION_SCOPE`、`SESSION_WORKSPACE_ACTIVE`、`SESSION_COMMAND_CONFLICT`、`SESSION_REVISION_CONFLICT`、`SESSION_INPUT_CONSUMED`、`SESSION_CONNECTION_STALE`、`SESSION_LEASE_STALE`、`SESSION_RUN_ENDED`、`SESSION_SAVE_FAILED`、`SESSION_SAVE_TIMEOUT`、`SESSION_SAVE_ACK`、`SESSION_EVIDENCE_INVALID`、`SESSION_NOT_SAVED`。原临时授权失效沿用 HTTP 401 `SESSION_EXPIRED`；协议/持久故障终态按 runtime 定义为 interrupted，不伪称教学通过。

## 密钥、证据和容量

默认目录 `%LOCALAPPDATA%/AgentLearning`（缺失时 user AppData/Local），可显式注入；测试必须隔离临时目录。`session-authentication-v1.json` 使用随机 32-byte 本机 key、独占 hard-link 原子发布；8 个并发创建测试得到同一 keyId。坏文件 fail closed，不自动轮换。`session-start-cancellations-v1.jsonl` 仅存 workspace/session/startCommandId 的持久取消元数据，fsync 后才能宣称 settled；无模型 key，无正文、历史或报告持久库。这些文件不入 git/log。

归档全部原始内容在浏览器；服务端内存副本/命令结果在进程重启后消失。HMAC 覆盖版本、归属、origin、内容摘要、原配置、request group 清单及父证据。验证实际 request 包含所列完整历史组、assistant 等于实际 model response、所有有序工具结果等于实际 ToolResult；可恢复工具 error 的完整结果组合法。模型 Call 使用 group.callId，工具 Call 使用 sourceCallIds，两者均签入 bundle。

服务端导出 `ArchivedCallSchema/ArchivedRequestSchema/ArchivedGroupSchema/ArchivedReportSchema`，内容包括原 configuration 和不可变 session topic/scope；客户端存取完整 content，但不能自行签名。恢复保留可读坏证据，标记不可验证组，不把它们用于提交；缺 key/不同 key、来源或归属不匹配同样不可验证。测试完成了同 key 重启验证与内容损坏传播；真实生产模型来源的端到端恢复留给 g01。

canonical digest 使用 `SHA256(UTF8(stableJson(value)))`，与 sessionContentDigest 一致；chunk 的 value 是 text 字符串，包含规范 JSON 引号，whole 的 value 是 archive 对象。totalBytes 是 JSON.stringify(archive) 的实际 UTF8 字节。新 body 16MiB、chunk 内容 1MiB（wire escaped JSON 另有界）、whole archive 64MiB；每 cookie 2 个 upload、5min TTL。旧全局 512KiB 保持。

作品校验只要求选中的 R5 final/exercise 实际认证材料共同规范指纹；允许 R2/R3/R4 旧配置真实历史来源，不修改旧指纹。SourceMap 展示差异不额外 raw-digest 拒绝。正式 EvaluationReport 由 n04 返回：保留严格 1/1，AcceptedResult.runId 锚定 A 真 finalRunId，EvaluationSnapshot.sessionSubmission 自包含 A/B 全套，绝不合成 Run。

无可信 token preflight 时 `session.connection` 明确 modelWindow=unknown + `SESSION_WINDOW_UNVERIFIED`，仍执行已量测 Unicode wire 限制；可信 `sessionModelContextValidator` 在实际请求前执行。n01 的容量实测与 CP 候选保持；真实 tokenizer/实际模型窗口、输出上限适配及 real 模型两作品校准仍待 g01，fixture 不能证明这些项。

## 验证与下游

命令均在 n02 独立工作树、Node 24.19.0 执行。依赖由锁文件使用 pnpm 11.19.0 离线安装，未改版本或锁文件。准确记录见 `docs/work-products/level-05-session-control/n02/verification.json`。

- 最新专项：`node node_modules/vitest/vitest.mjs run tests/integration/level05-session-server.test.ts`：1 文件，19/19 通过。
- 相关回归：`node node_modules/vitest/vitest.mjs run tests/integration/level05-session-server.test.ts packages/integrations/tests/session-tracking.test.ts tests/integration/level04/backend.test.ts tests/integration/g01/application.test.ts`：4 文件，63/63 通过（当时专项 18 项；新增 prepare 取消及最终微修后只重复必要专项/静态检查）。
- 全仓 typecheck、目标 lint、`node scripts/check-boundaries.mjs`、`git diff --check` 均通过。

Manager 指定反例均有专项证据：旧配置来源+R5双作品、模型 Call/Request 与 recoverable tool error 完整保存、初始+3接续且第4后续暂停、普通空消费封闭与确认竞争/工具空消费开放。另覆盖 prepare/unseen/真实启动中取消、在途停止锁、旧省/换 header、编辑前后赢家、保存/消费 ack 丢失和失败、重连代次、失联/确认期限、授权过期、chunk digest/大小、重启验证和篡改。

n03/n06 可调用 `tests/fixtures/level05/application.ts` 的 `sessionApplicationFixture`，它启动完整 Fastify HTTP 装配、隔离用户目录、明确 test-origin 确定性 wire transport；含 send/create/add/start/status/acknowledge/finish/until 等 helpers。fake judge 测试只证明固定材料与零新增外部调用，正式评分留 n04。n06 负责真实浏览器 IDB/SSE/controller join、崩溃窗口与已有完成事务材料保留；g01 负责真实模型容量与课程两作品校准。当前没有已知失败，未宣称第五关整体通过。

## 串行联调返修（base ac2ca67c）

自动接续 prepare 中 workspaceStatus 提供的准确 `starting-*` connection 现在也可用于 heartbeat/stop/reconnect。run() 只额外匹配当前 workspace 的同 principal、同 session 对象、准确 runId，沿用原 fence/generation 检查；没有创建虚构实际 Run。prepare 接管保留新代次/owner；停止释放未派发的准备占有，迟到 prepare 仍被 stopped 检查阻断。后端新增三参数用例分别证明 heartbeat 跨原15s窗口、reconnect拒绝旧代次、stop及迟到prepare零新增dispatch；n03负责重跑浏览器join反例。

提交准备缺少实际已保存终态/完整模型记录时 HTTP409 `SESSION_NOT_SAVED`，诊断明确交付尚未准备好，不伪造 SubmissionSnapshot/成绩。已声称存在的签名report/group/call/request验真失败则 `SESSION_EVIDENCE_INVALID`。完整固定snapshot中的来源缺口仍交纯check判 incomplete。新增HTTP反例证明缺终态不调用check，也不dispatch。最终专项命令同上：23/23（24.24s），全仓tsc与三修改文件target lint通过；本轮不重复旧大回归。

terminal→签名→接续窗口也已闭合：runtime已终态但workspace仍准确持有旧Run时，stop/rejectPersistence关闭auto、暂停待办，保持真实锁直至签名finalize完成。若同链/同fence/同连接代次的继任者已领取，则返回并停止准确继任者；不同链或新代次不能被旧句柄控制。测试专用beforeTerminalArchive gate在生产被拒绝，用于复现实际await签名窗口；stop与reject两例都证明late finalize无接续dispatch且未提前释放锁，另例证明领取先赢返回真实starting继任者。最新专项26/26（23.81s），tsc与 `node node_modules/eslint/bin/eslint.js apps/server/src/agent-sessions/coordinator.ts apps/server/src/application.ts tests/fixtures/level05/application.ts tests/integration/level05-session-server.test.ts` 通过。

## 真实页面编译接入的串行补齐（依赖2b6c6a5）

Manager统一纳入n01公开契约后，新增 POST `API_PREFIX + API_ROUTES.compileSession`（`/api/v1/session-compile`）。使用 cookie/same-origin + stable workspace；有 WORKSPACE_ID_HEADER 时必须与 body.workspaceId 一致。workspace只用于本人的编译身份，不授予其他会话/档案读取权。独立 SessionCompilationClient.compileSession 不改变旧 /compile 或 SessionApiClient fakes。

请求严格为 `{schemaVersion,workspaceId,levelId,levelVersion,solution,bindingRefs,maxModelCalls,topic,currentInput}`，solution是已有DraftSolution，bindingRefs仍CredentialSession原代次。无需AgentSession/Run/租约/commandId，A/B尚未创建也能检查。响应 `{schemaVersion,result:CompileResult,configurationFingerprint,configuration}`；真实编译/草稿结构失败为HTTP200的result.ok=false且后两项null，完整保留诊断path/nodeId/port定位。成功含规范solution/program/sourceMap/code及真实SessionConfigurationSnapshot/limits。HTTP身份、错误refs、过期/改变的绑定代次等明确拒绝，绝不返回可用配置；仍使用既有结构化HTTP错误族。

`application.ts` 的共享内部 `compileTrustedSession` 被预编译与 start.prepare 两处复用：课程profile/rules/dependencies来自正式registration，预算声明再次一致性检查，authorize只核查本人的CredentialSession代次，actual model.describeBinding是本机支持信息，不探测provider。topic/currentInput用于profile验证但不参与规范指纹。预编译只建立本地adapter对象以读description，不取EvidenceSource，不authenticate，不创建PreparedRun、HMAC/key文件、Run、lease、输入消费、checkpoint或外部证据；有界body16MiB，沿新协议480/min预算。

n06 Start接法：从成功result传规范solution和configurationFingerprint，保留同一level/version/maxModelCalls与当前bindingRefs；其余inputId/ownership/fence/chain/revision由n03控制器生成。start仍通过同helper重编译并比较；图/实际模型/限制变化或generation变化后，旧预编译不能授权派发。预编译不是Run启动，也不说明模型token窗口已经验证。启动正常以后消费落盘确认仍是第一dispatch屏障。

新 `tests/integration/level05-session-compilation.test.ts` 使用正式第五关production profile的隔离test-origin真实HTTP fixture：2/6/8均预编译→实际start→取回真实签名configuration完全一致；两主题/不同文本同指纹；半成品端口及草稿地址错误返回定位诊断+null；改图旧指纹及改绑定旧generation拒绝；未知provider模型本地拒绝且零探测。初次预编译前后临时目录不变、AgentSession列表/activeRuns/workspace active为空、model/tool请求计数为0。测试等真实workspace清理/终态签名后读档案，不以runtime终态提前推断持久完成。

增量验证详见 `docs/work-products/level-05-session-control/n02/session-compilation-verification.json`：新6项+既有26项协调2files32/32；正式双作品成功路径定向1/1（其余4项跳过）；公共契约+旧g01 HTTP 2files15/15。全仓tsc、target ESLint、boundary、production build、diff check通过。未扩大课程/前端/公共shape，无收费模型或外网请求；真实模型窗口/最终浏览器接壳仍分别留g01/n06。
