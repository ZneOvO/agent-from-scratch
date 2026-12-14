# Canvas v2 后端交接

本节点只实现后端与非前端 fixture。公开 DTO/校验器入口为 `apps/server/src/canvas/protocol.ts`；浏览器可以 type-only 导入，实际运行数据仍必须由同源服务返回。共享 Canvas/Method/Case/Receipt DTO 沿用 n02 的 2.0.0。旧 Solution、旧教学路由与第五关 session 认证/5次4过不改为 N/N；旧记录不迁移、不删除。新版工作台只消费本文件的可信进度。

## 作用域与启动

生产从 `getDesktopContext()` 的私有 bootstrap 取 `workspaceId/dataRoot/receiptKey`，在 `dataRoot/canvas-v2/real.sqlite` 存储。`receiptKey` 不返回 HTTP、不写 JSON/日志/证据。DesktopContext.test 只隔离宿主 profile；正式 gateway 仍为 real，可在隔离 profile 产生可信 real 验收。fixture 使用 `test.sqlite`，不能产生生产解锁。

`createApplicationCore.canvasStorage` 仅供 test 工厂传入隔离目录、固定 workspace 与 dummy key；production 拒绝该注入。未受桌面 bootstrap 控制的普通浏览器开发入口返回 `DESKTOP_WORKSPACE_REQUIRED`，不伪造可跨重启身份。每个后端 cookie 都由服务端绑定当前受控 workspace；body/query/header 中的 workspaceId 只能核对，不能授予另一个 workspace。重启后同一受控 workspace 的新 cookie 可以读取和评测旧 Run，无须旧进程对象或旧 key 绑定。

## HTTP

所有路由继续 `/api/v1`、既有 same-origin/HttpOnly cookie 防护。API 错误保留原通用 error.code，具体原因在 `error.diagnostics[].code/message/path/nodeId`。

| 路由 | 作用 |
|---|---|
| GET `/canvas/workspace` | 当前受控 workspaceId、canvasVersion、真实 gateway origin |
| GET `/canvas/levels/:levelId/tasks` | 固定公开 taskSet、teaching、available/prerequisite/lockedReason；空画布也可读取 |
| POST `/canvas/compile` | 本地图校验、固定输入、编译投影与服务端 method/input 身份；零探测/零模型/零工具 |
| POST `/runs`，canvasVersion=2.0.0 | 冻结当前图、布局、任务输入、绑定代次与依赖后启动；独立于评测 |
| GET `/runs/:runId` | report、身份、receipt公开元数据、来源、eligibility、持久状态、既有判定；canvas 字段也含同一 v2 view |
| GET `/runs/:runId/evidence` | 当前/已保存的完整 actual activation I/O、输入来源、控制边、模型与工具证据 |
| GET `/runs/:runId/events?afterSeq=...` | 既有 SSE；重启显示 retention gap，读取持久 I/O；不重发调用 |
| POST `/runs/:runId/cancel` | 既有 CancelRequest，等真实 transport 和终态证据保存后返回 |
| GET `/content/:contentId?runId=...` | 同 workspace 的完整模型/工具 request/result 引用内容，重启后仍可读 |
| POST `/runs/:runId/evaluate` | 只评已完成的同次持久 Run，确定性判分；externalCalls 固定0/0 |
| POST `/canvas/latest-run` | 与 compile 相同请求，按关卡+methodHash+输入身份+教学轮次取最近 Run；切题不串结果 |
| GET `/canvas/levels/:levelId/progress?workspaceId=...&methodHash=...` | 当前方法 N/N、acceptedCases、历史通关/lastPassedMethodHash 与教学进度 |
| GET `/canvas/levels/:levelId/last-passed` | completion及验证过的执行 solution/program/sourceMap；可供 L4→L5 适配，零外部调用 |
| POST `/canvas/connection` | 明确选择精确非敏感连接元数据，供宿主私有 restore 核对 |

compile 请求：

```ts
{
  canvasVersion: '2.0.0', workspaceId, levelId: 'connect-model',
  graph, maxModelCalls: 4,
  target: { kind: 'case', taskSetVersion: '2.0.0', caseId: 'connect-explain' }
}
```

start 在上面加 `requestId`、严格 `CanvasEditorState` 的 `editorState` 与 `bindingRefs:[{bindingId:'model',generation:<当前代次>}]`。公共工具 generation 为 null/0。图使用 n02 的稳定节点/命名端口契约；下面是 L1 的最小可运行例子，组件 ID 没有评分特殊意义：

```json
{
  "version":"2.0.0",
  "nodes":[
    {"id":"user","kind":"input.current","version":"2.0.0","config":{}},
    {"id":"model-call","kind":"llm.call","version":"2.0.0","config":{"bindingId":"model","maxOutputTokens":512,"tools":[],"requiredCapabilities":["streaming"]}},
    {"id":"result","kind":"output","version":"2.0.0","config":{}}
  ],
  "edges":[
    {"id":"input-wire","kind":"data","from":{"nodeId":"user","port":"text"},"to":{"nodeId":"model-call","port":"text"}},
    {"id":"output-wire","kind":"data","from":{"nodeId":"model-call","port":"text"},"to":{"nodeId":"result","port":"text"}}
  ],
  "entryNodeId":null,
  "bindings":[{"bindingId":"model","kind":"model","endpoint":"https://api.deepseek.com","model":"deepseek-flash","options":{"thinking":"disabled"}}]
}
```

教学 target 为 `{kind:'teaching',round,currentInput,history,sourceRunId?}`，服务端将其构造成 `FixedInput.task.currentInput/history`，messages 为 []。L1/L3各1个可执行教学轮，L2四轮，L4三轮；L3原来的用途/schema类型/必填/说明确认步骤留在 UI，不能把它们改成三次额外付费运行。L4 round2 必须给 `sourceRunId`；history 可给 [] 让服务端装载，或给完全一致的消息组。服务端验证同 workspace/origin 的持久 round1 已通过、完整真实工具组，再装载全部原文。自报或改写历史拒绝。round2 只续问，不重发旧工具。

evaluate 请求：

```ts
{
  canvasVersion:'2.0.0', workspaceId, methodHash: run.method.methodHash,
  input: run.input, requestId, editorState: currentLayout
}
```

返回 `{judgment,progress,completion}`。judgment 含 success/failure/inconclusive、节点/字段诊断、teachingPassed、acceptedCase、methodCompleted、levelCompleted、firstCompletion、externalCalls:{model:0,tool:0}。同 Run 重复/并发提交只产生同一个 evaluationId 和判定；requestId 的作用域是该 Run。失败 Run 可用新 requestId 启动新 Run 重试，已接受题不会被失败擦除。首通标志表示“此 Run 创建了首个完整通关事件”；重复请求仍返回同一事件，UI 保存已读结果卡状态，不把重复 ACK 当新通关。

## 进度、资格与恢复

目录锁定 2/3/2/2：connect-explain/steps；compose-carry/override/transfer；tool-introduction/floatingpoint；loop-two/three-pages。输入只能从该版本服务端目录装载，题面与预期公开。教学判定只推进 completedRounds；最后教学轮只令 readyForCases=true。上一关当前版本 N/N 才让 available=true。test 成绩只解锁其隔离 test 课程；生产解锁与 levelCompleted 均要求 real。

progress.passed/required 和 methodCompleted 属于当前方法；levelCompleted/lastPassedMethodHash 描述历史通关。改变语义、模型/工具配置、依赖或限制产生新 methodHash；恢复同一方法可恢复其自身成绩。布局/曲线/视口不参与 methodHash；评测当次传入的布局经节点/边引用校验，只在 N/N 时与方法、completion 原子保存。

eligibility.code：READY；RUN_IN_PROGRESS；RUN_NOT_COMPLETED；PROCESS_INTERRUPTED；以及 EVIDENCE_MISSING/EVIDENCE_INVALID/EVIDENCE_LIMIT/STORAGE_WRITE_FAILED。评测错配用 METHOD_MISMATCH、INPUT_MISMATCH、TASK_VERSION_MISMATCH、DEPENDENCY_VERSION_MISMATCH、EVALUATOR_VERSION_MISMATCH；不会自动重跑。机制诊断包括 CURRENT_INPUT_PATH、HISTORY_ASSEMBLY_PATH、MESSAGE_ROLE_ORDER、SINGLE_MODEL_REQUIRED、TOOL_SOURCE_INVALID/TOOL_TARGET_URL、LOOP_BACKEDGE_REQUIRED/LOOP_RETURN_HISTORY、PLAN_VALUE、CARD_SOURCE/CARD_ANSWER。nodeId 是可见节点，path 是对应结果/端口字段。

评测会从实际 producerActivationId、用户数据边与 SourceMap 核验来源。L4 每个真实 tool group 都须经 append→history update、用户 repeat 边与实际内部 back edge，再被后续模型收到；实际 true/false 判断与最终输出也必须相连。正确 JSON 的静态展开链仍失败。L2只证明历史正确供给，不声称证明模型内部关注。

## 持久事务和 retention

`CanvasStore` 使用 Node24 DatabaseSync、单一串行 Promise 写/读队列、WAL、synchronous=FULL、busy_timeout；无并行同步写入。全量证据采用 SQLite 事务 blob 等效原子方案，避免外部文件引用与 commit 的双写窗口。每 Run 持久 payload 上限64MiB，runtime原证据上限32MiB；超限显式失败，无静默裁剪。运行还保持新输入2000、system/user单消息2000、L4完整wireMessages197632、网页下载/解码2MiB、输出/超时等已公开边界；v2额外在外发前核对实际模型 UTF-8 请求体≤512KiB。

1. 启动先提交签名冻结 intent，之后才允许 runtime 调模型；接到 runtime ID 后关联同一 intent。相同启动键冻结语义/输入不变，重启后不会创建第二次调用。
2. 完整 report、ExecutionEvidence、所有真实 transport CallRecord 及每个 request/result 的完整内容同 blob 保存。收据 HMAC 绑定 canvas-v2 域、workspace、origin、Run、method/input、依赖/判分版本、终态和完整 payload 摘要；snapshot 也签名。生产只接受工厂认证的真实 sources 发行它。
3. status=completed、blob、digest、receipt tag 同事务提交，完成确认和终态 SSE 在提交后才可见。存储失败显示失败且 drain 拒绝假 ACK。
4. 评测事务同时写唯一 Run judgment、唯一 method/case accepted、N/N completion、lastPassed及当次布局。通过题记录不被后续失败删除。
5. 重开将 queued/running 标为 interrupted；不恢复网络任务。已完成未评测 Run可在新 cookie评测，零新增调用。篡改/缺 blob/错误 key/foreign workspace/test→real复制均拒绝。

runs/judgments/accepted/completions/last_passed/teaching 属于独立新 namespace。没有沿用普通 trace 的50条/5MiB淘汰；所有完整未评测、accepted引用及最后通过证据保留，无自动清理API。磁盘满明确失败，不能截断后声称完整。fixture已验证52+个完整 Run与>5MiB后原 Run仍可重启评测。

## 桌面生命周期和连接

application 注册生产 active/cancel/drain/restore。active合并canvas启动/运行/评测/存储、原有Run/evaluation、L5 session与transport/final archive工作。cancel真正 abort；drain等待原transport finally、原子数据库队列和L5归档。SSE断线只重读；取消返回也晚于持久终态。

n05先 POST `/canvas/connection`：`{canvasVersion,workspaceId,bindingId,connection:{id,provider,endpoint,model,options}}`。再调用宿主 restoreConnection。私有 restore 验证 live session、受控 workspace 和所选 provider/endpoint/model/options 全等，才 bind vault；无探测。secret仅经宿主私管道和vault内存，renderer只得绑定结果。

## g01 正式预算入口

同一正式 ZIP 的 `index.ts` 支持显式环境变量 `AGENT_LEARNING_REAL_CALL_LEDGER=<绝对账本路径>`。仅宿主显式隔离 test profile可启用；普通/生产profile带此变量会失败。它仍创建真实 production application/real integrations，不切换 fixture host。n01 LocalService 不清空此变量，真实 C#启动fixture已验证继承。g01需在启动隔离宿主的子进程环境设置该变量，后端自动连接持久 hook。

每次实际 dispatcher 前 await reservation append+fsync。固定 model≤48、webpage≤24；redirect每跳计网页，错误/未结算崩溃预留均占额。Undici显式idempotent:false，无隐藏自动重送。DoH辅助HTTP使用独立dns类别审计，不占48/24；每次DNS fallback尝试仍记录。成功取得响应头或dispatch错误会写result事件，body后续失败仍已占额。未到dispatch的拒绝不会外发；ledger写失败/已有行损坏/超额/并发owner均阻断，不能重置账本。正常崩溃留下的死PID guard由独占wx recovery companion保护、重新核对当前owner后恢复；两个恢复者不能删除对方新guard。recovery companion自身损坏/残留会明确fail-closed，保留原账本，需g01核验无活跃owner后处理该单独guard工件，不能删除/重建账本。model只允许api.deepseek.com，课程页只允许docs.python.org，DNS只允许既有必要官方目标解析。

账本仅含 kind、URL、时间、序号、字节数、预留用量及传输结果；没有 header/body/secret。g01独占真实全局文件；n03仅使用temp fixture账本，真实用量始终 **0模型/0课程网页/0辅助DNS HTTP**。最后ZIP必须由g01验证实际隔离宿主、真实官方教学与9题、重启同次评测和账本，fixture不能代替这些验收。
