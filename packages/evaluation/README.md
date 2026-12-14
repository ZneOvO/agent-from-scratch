# 固定方案评测

第五关另用 `createSessionSubmissionService`：n02先验真并固定两份已有作品，纯check返回SubmissionReport及正式1/1 EvaluationReport。服务没有runtime、model/tool或签名key，未完成材料不能制造成绩；原startEvaluation与4/5规则保持。`evaluationSnapshot.sessionSubmission`保留实际A/B各final/exercise Run，AcceptedResult.runId仅锚定实际A finalRunId，不生成合成Run。

正式入口导出 `prepareEvaluation`、`createEvaluationService`、`createJudgeRegistry`，没有内置按 levelId 分支的判定器。各关包提供版本化 Judge 与私有 ExecutionProfile；普通练习直接使用 environments 的 TaskAttemptRunner，不生成成绩。

## G01 装配

1. 创建进程共享 N03 runtime、环境注册和 Judge 注册。创建 N04 `createRealIntegrations(vault.transport)`，每次用固定授权 `host.forRun(sessionId,authorizations)` 取得 model/tools/authorize，保存 `host.evidence.forSession(sessionId)` 作为 EvidenceSource。
2. 创建 `createTaskAttemptRunner({runtime})`，再 `createEvaluationService({runner,environments,judges,verifyRealSessionSources})`。生产 verifier 使用 N04 正式入口提供的对象身份核验；自称 `origin:'real'` 不足以认证。服务在开始、补测、接受既有尝试及判分前验证同一真实 host/session 的来源。不得把常量 true 或测试策略注入正式装配。
3. 后端解析已注册 level 的 starter、BuildRules、ExecutionProfile 和案例，调用 `prepareEvaluation({solution,baseline,rules,capabilities,bindingDescriptions,fixedInput,profile})`。这里实际调用 N02 compileForExecution，且逐案例验证输入，不发能力探测。每个 profile 必须带 course/level/scenario/evaluator 的实际版本内容；能力、工具内容由 N02 固定。profile.scenarioConfig 先作为默认值合入每个 case.scenarioConfig，案例自身值优先，然后整个内容冻结。
4. 使用返回的同一 `{snapshot,preparedRun,profile}`，附加 requestId、runtime dependencies、evidenceSource 调用 startEvaluation。不要复制 snapshot、接受浏览器 Program，或另拼原方案与编译输出；服务用进程内发行记录验证关联。snapshot 保存编译结果的原方案、Program、SourceMap、实际 bindings、完整依赖内容、输入/对话版本、规则与案例。执行限制必须与 BuildRules 完全一致。
5. getEvaluation 返回冻结副本；waitEvaluation 等待本轮当前执行批次，不轮询或重发。运行中的 slot.attempts[].runId 在 runner start 后立即更新。HTTP/SSE/内容读写归属、session+operation+requestId 状态码和会话过期仍由 G01 负责；service 的内存去重不能替代路由归属检查。不要将后端私有场景/判定内容注册为公开课程或 Agent 输入。

`startEvaluation` 固定方案、模型、案例并顺序执行 1/1 或 5/4。所有槽位有且仅有一个 acceptedResult 后才有 completed 与 passed/not_passed；已有四次成功或两次失败都继续执行剩余案例。每次尝试有新环境和消息副本，五槽要求五个不同 caseId。结果接受的 evaluationId/slotId/attemptId 在最后一个 await 之后同步提交，不能替换有效失败。

`resumeEvaluation(evaluationId,requestId,slotIds)` 只处理没有有效结果的槽位；每槽初次加最多两次额外手动尝试。整个请求预检，包含有效结果或超限槽位则全请求拒绝；保持原声明案例顺序，不随传入 slotIds 改序。它不会自行补测，也不会给前三关创建公开综合评测按钮。活动运行/清理未结束时拒绝并发补测；固定凭据授权失效时原轮仍未完成，应新开完整轮次。

`cancelEvaluation` 停止活动/排队运行和后续案例，保留已接受结果，活动迟到成功不得覆盖取消。尚未开始的案例可在显式 resume 后首次运行。后端重启后对象/receipt/去重记录失效，旧轮无法用浏览器局部成绩拼接恢复。

额外 `disposeSession(sessionId)` 供 G01 会话到期使用：中止该会话活动尝试，遗忘轮次和幂等记录；旧尝试仍进入自己的 finally 清理。G01 同时取消非评分运行、撤销 vault 和清理 N04 evidence，不能只删除 cookie。

## 第二关复用已完成第四轮

先用同一 prepareEvaluation 结果执行非评分 `runner.executeAttempt`，服务端保存其原始返回对象。完成时调用 `acceptExistingAttempt(evaluationStartRequest,attemptId,originalResult)`。只接受本会话、同一源/适配器、固定方案和单槽案例匹配的真实 runner receipt，并重新核验可信引用；不会执行 prepare/start 或调用模型。重复同一 request 返回同一评测；同一 run 换 request 再评分拒绝。复制/上传 receipt、换模型或方案后拿旧响应评分都拒绝。前三轮仅保留 TaskAttemptResult，不调用这个接口。

Judge 收到冻结 RunReport、EvidenceBundle、CasePlan 和 evaluatorConfig，返回结构化 success/failure/inconclusive、摘要、诊断和已存在的 evidenceRefs。环境/来源失效、异常判定或取消留下未完成；具体最终答案及限额错误分类由关卡规则决定。清理诊断保存在 attempt.cleanup，普通释放失败不改写已充分证明的结果。正式 success 还必须有关联的真实 completed 调用；测试实现和测试 profile 无法进入生产评分器。

超时或取消时，证据使用环境模块核验后的内核观察截止：仍未完成的模型/工具调用保留 incomplete 和原终态错误，迟到传输结果不纳入。因而版本化 Judge 可读取 CALL_TIMEOUT/DURATION_LIMIT 等已证明事实并应用本关规则，不会仅因源仓库稍晚结束清理而被跳过。此次截止规则不改变 Judge 评分语义、运行终态、来源认证或 acceptedResult 去重；停止后依旧不能接受成功。

`testing/index.ts` 单独导出 createTestEvaluationService，严格要求 profile/adapters/preparedRun 均为 test。它使用相同协调器和真实 N02/N03，仅外部传输确定性；生产入口不导出该工厂。N04 verifier 的身份机制不需要网络即可联验，真实 DeepSeek 端到端仍是 G01 任务。
