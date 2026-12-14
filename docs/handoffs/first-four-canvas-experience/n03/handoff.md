# n03 handoff — complete

- 实现与全部fixture证据提交：`468e2d6ca968aa45fa03a207f5cbccdca82b4f12`。
- 本handoff在随后独立文档提交；同一提交只规范化三份测试日志的尾空白，没有改测试事实或生产代码。Manager应合入实现与handoff两个提交。
- 分支：`codex/first-four-canvas-n03`；固定原base：`359576e3e1ace1e6aa66b497d24ae291615a806f`。
- Manager送入依赖补丁：`324ada986c12f7282b7a4c5b77518989b02a31d7`，source=`78f7d596764394ea6f2b76ffc91e6d7b5ad92115`。该修复已在候选集成，合入n03时不要重复它；n03没有自己改runtime。
- 批准digest：`d8b669bd9f6e44d558583a07cd9f291e0ff88fc713b613e77e5f3cfdbb6ad1ee`。
- 范围：server/application/desktop业务回调、evaluation、levels公开目录、SQLite存储、经Manager确认的integrations每次dispatch预算seam及非前端测试/文档。无React、原生UI、根package/lock、原工作区、Manager state/events、merge/push/publish修改。
- 模型按获批Sol max执行，无升档、无子委派。真实调用 **0模型 / 0课程网页 / 0辅助DNS HTTP**；全局真实账本未读写；未读真实凭据。

## 交付结果

可信Canvas Run在启动时冻结方法、任务/教学输入、依赖、绑定代次与图/布局。生产桌面workspace/私有receiptKey由n01 bootstrap提供，DPAPI验证根不进入renderer、JSON或日志。SQLite使用Node24 DatabaseSync串行队列、WAL/FULL事务；完整report、执行与transport证据、内容引用、HMAC收据同事务先落盘，再显示completed/SSE终态。新session可恢复同workspace的Run，依靠持久认证而非旧进程WeakMap。

目录为固定 **2/3/2/2共9题**。只有同方法N/N原子写accepted cases、completion、lastPassed及当次已验证布局；教学只推进轮次，部分题和最后教学轮不解锁下一关。L1/L3各1个实际教学运行轮，L2四轮、L4三轮；L3原用途/schema确认是UI步骤，不能变成三次额外付费调用。方法语义变化独立计分，布局/线形不改methodHash；失败新Run可重试，后续失败不抹已过题。

evaluate-existing只读持久完整证据和当前公开目录/编译版本，不创建runner、不调用model/tool、不修补JSON。实际输入producer activation、SourceMap用户边、模型/工具原callId与transport内容均校验；L4每个工具组须经实际append→history update、用户repeat和内部backedge被后续模型接收，再从无工具分支结束。静态展开即使答案正确也失败。L2验证历史供给，未声称证明模型内部注意力。

pending重启为interrupted且相同启动键不重发。完整未评测/成绩引用/最后通过证据位于新namespace，不受普通50条/5MiB trace淘汰。fixture持久53个完整Run、17,732,759实际UTF-8字节后仍能评原Run。磁盘满、缺blob、篡改、缺/错key、foreign workspace、test→real复制、方法/输入/题组/依赖错配均显式拒绝，不补发调用。

第五关现有认证范围、会话控制和原 **5次4过** 保留。新版namespace不迁移旧记录，不删除旧目录。

## API与下游入口

完整字段、最小图JSON、存储/事务、retention、原因码和正式计账说明见 [api-and-storage.md](../../../work-products/first-four-canvas-experience/n03/api-and-storage.md)。DTO入口为 `apps/server/src/canvas/protocol.ts`，可供前端type-only复用；公共题组为 `packages/levels/src/canvas-tasks.ts`。

- GET `/api/v1/canvas/workspace`：受控workspaceId与实际gateway origin；用户query/body不能自授workspace。
- GET `/canvas/levels/:levelId/tasks`：taskSet、可信teaching、available/prerequisite/lockedReason。空画布不必先算methodHash。
- POST `/canvas/compile`：`{canvasVersion:'2.0.0',workspaceId,levelId,graph,maxModelCalls,target}`。case target为 `{kind:'case',taskSetVersion:'2.0.0',caseId}`；teaching为 `{kind:'teaching',round,currentInput,history,sourceRunId?}`。零探测。
- POST既有 `/runs`：在compile请求上加requestId/editorState/bindingRefs。GET `/runs/:id`与SSE支持持久v2，`/evidence`给完整真实I/O，`/content`可读持久call引用；cancel等待真实transport与终态落盘。
- POST `/runs/:id/evaluate`：`{canvasVersion,workspaceId,methodHash,input:run.input,requestId,editorState:currentLayout}`。返回judgment/progress/completion；externalCalls固定0/0。同Run并发、重启重提同evaluationId/判定。
- POST `/canvas/latest-run`：compile同形请求，按level+method+input+教学轮隔离，不显示上一题结果。
- GET `/canvas/levels/:id/progress?workspaceId=...&methodHash=...`：当前方法passed/required/methodCompleted与历史levelCompleted/lastPassedMethodHash分开。test成绩不授予生产解锁，DesktopContext.test隔离profile里的真实gateway仍为real。
- GET `/canvas/levels/:id/last-passed`：completion（含方法/布局）及execution.solution/program/sourceMap。n07可用这个验证过的投影做L4→L5适配，不要把CanvasGraph当旧Solution，也不要沿用旧initialize节点ID假设。

主要诊断：READY、RUN_IN_PROGRESS、RUN_NOT_COMPLETED、PROCESS_INTERRUPTED、EVIDENCE_MISSING/INVALID/LIMIT、STORAGE_WRITE_FAILED、METHOD_MISMATCH、INPUT_MISMATCH、TASK_VERSION_MISMATCH、DEPENDENCY_VERSION_MISMATCH、EVALUATOR_VERSION_MISMATCH；机制原因带可见nodeId和字段path，前端不用猜成绩。

L4 round2必须使用已完成且已通过的持久round1 `sourceRunId`。history=[]由服务端装入全部真实原文；若给非空history，必须逐条完全相同。篡改/foreign/missing来源拒绝，重启仍可续问，不重读旧网页。n02定向计量修复使45k工具正文按完整197632上下文计量，新current仍2000、角色限制不变；n03另用现成validateModelContext在外发前核对完整UTF-8模型body≤512KiB。

## n05连接和宿主回调

application已注册production active/cancel/drain/restore：包含全部owned canvas/legacy/evaluation/L5 session工作；abort真实调用并等待原transport finally、证据/事务和归档完成。

n05先 POST `/canvas/connection` 精确选择 `{canvasVersion,workspaceId,bindingId,connection:{id,provider,endpoint,model,options}}`，再调用宿主restore/两阶段import确认。私有restore核对live session、受控workspace与选中配置全等才vault.bind，零probe。桥保留 `{restored:true}` 窄返回；成功后GET `/api/v1/session`，从credentials[]按bindingId读严格CredentialBindingStatus/generation，零外联。不要放松exact-match来兼容旧单阶段导入；n01_repair_import正单独修桥，原Owner只读n03接口。

## g01真实预算与正式包

正式同一业务构建的index支持 `AGENT_LEARNING_REAL_CALL_LEDGER=<绝对账本路径>`；只允许显式隔离desktop test profile启用，真实production gateway/origin仍为real。n01 LocalService不清空该env；已用不改LocalService.cs的真实owned Node子进程启动fixture验证继承，无UI、无用户焦点和端口操作。

beforeDispatch会先append+fsync预留，48模型/24课程页硬上限；redirect每跳与任何失败/未结算崩溃预留占额，Undici idempotent:false阻止隐藏重发。既有DoH fallback每次HTTP单列dns审计，不占48/24。结果行只记录响应头状态/dispatch错误和sent事实，后续body失败仍已占额。model限定api.deepseek.com、课程页docs.python.org，已有异常账本/写失败/超额/并发owner均外发前阻断，不重置。

dead-PID自动恢复由原子wx的独占recovery companion保护，重新核对当前guard/PID后才回收。确定性双子进程反例中两者先读相同旧owner再同时放行，仅1 owner、原账本字节及预留不变。若恢复本身崩溃留下损坏/残留companion，明确fail-closed保留ledger；g01核验无owner后仅处理该guard工件，不得删除/重置账本。

全局账本仍由g01独占。n03只测试temp账本，真实用量0/0/辅助0；真实官方教学/9题、实际五页容量、正式WebView2、最终ZIP和pnpm check未在本节点冒称完成。

## 检查与证据

[verification.md](../../../work-products/first-four-canvas-experience/n03/verification.md)与[verification.json](../../../work-products/first-four-canvas-experience/n03/verification.json)给命令、日志和证据索引。最终受影响覆盖 **33文件419个唯一测试通过**；35个新canvas/预算测试。初轮32文件410通过且1文件parse重复import失败已如实保留；修正后最终2文件12测试全通过，其中3个预算旧例重叠，不重复凑总数。retention字节度量改为实际BLOB长度后单独重跑1通过/17显式跳过。tsc、changed-file ESLint及最终diff-check通过，没有重复全量pnpm check。

真实进程终止证据：`canvas-crash-child.ts`在10个预留/证据/完成/评分事务边界调用 **process.exit(77)**，随后新Node进程打开同SQLite，而非同进程对象替换。after-complete-commit、before-ack、after-ack的completed未评测Run可零新调用评测；pending中断，评分事务要么全有要么全无。另覆盖并发双击/重复评测、全部9题正反例、假tool_call_id/缺transport/静态展开、失败重试、53条retention、45k完整三页、磁盘失败和认证篡改。

直接入口：[持久Run演示](../../../work-products/first-four-canvas-experience/n03/witnesses/persistent-run-demo.json)、[三页完整容量](../../../work-products/first-four-canvas-experience/n03/witnesses/long-three-page-capacity.json)、[并发账本恢复](../../../work-products/first-four-canvas-experience/n03/witnesses/budget-concurrent-recovery.json)、witnesses下全部positive/negative/crash文件。它们全为明确fixture，证据不含私有receiptKey、dummy模型secret或Authorization头。

无节点内未解决阻塞。剩余工作为既定下游连接UI/工作台/最终真实与正式包验收；普通开发浏览器没有受控bootstrap时v2明确DESKTOP_WORKSPACE_REQUIRED，隔离server fixture须显式canvasStorage配置，不能把浏览器缓存当可信成绩。

## g01 全检查后的 EPIPE 定向修复

本次接替 Owner 从已验收 `8f5ad43a5ae9889ae77e871a7cfe5b9468b16930` 追加窄修复，原始 base 保留。g01 的 87 文件 / 929 测试虽断言全通过，仍因预算恢复测试向已退出的拒绝 contender 广播 release，出现 unhandled `write EPIPE` 并使全检查退出 1。n03 已在原代码上独立复现原样故障；没有发现或修改生产恢复机制问题。

仅修改 `real-call-budget.test.ts` 与 `canvas-budget-recovery-child.ts`：release 只给唯一 opened winner、等待写回调并结束 stdin；持续观察流/进程错误，等待并断言 code 0 的 `close`、空 stderr。fixture 在公布 ready 前安装输入监听并冲刷回复，获取后的异常不再伪装为获取拒绝。新增真实子进程已经 OS 退出但父进程 exitCode 仍 null 的确定性时序；旧广播稳定触发真实 EPIPE，新逻辑通过。同读 stale guard、唯一 winner、拒绝 code、原 ledger 字节和重开 usage 的断言全部保留，没有忽略 EPIPE 或无关错误。

目标文件最终 **5/5** 通过，两个 recovery 场景顺序重复 **10 轮 / 20 次执行** 全通过，tsc、changed-file ESLint 与 diff-check 通过。未重跑全量 check；g01 保留其唯一门禁职责。真实模型/课程网页/辅助 DNS HTTP 均 **0**，全局任务 ledger 未读写、无 3210 监听、无升档或子委派。原因、原始非零复现、确定性红例、最终绿例、废弃夹具尝试及见证均见 [epipe-repair/README.md](../../../work-products/first-four-canvas-experience/n03/epipe-repair/README.md) 与同目录 `verification.json`。
