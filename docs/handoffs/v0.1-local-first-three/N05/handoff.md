# N05 交接：环境、单次任务与评测

状态：节点范围完成，待 Manager 核验接受。

- 分支：`codex/v0.1-local-first-three-N05`
- 工作树：`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N05`
- node_base_commit：`2e42b4fd027460b7e6116ff72b9f78c426419f92`
- 最终依赖刷新：`b7a1ad8fb470640c5d137ded20abd04f1a4003a9`（已接受 N06 与 N04 来源认证修复）
- result commit：`70fb299a86c8fa7a9a75768a657a6498b7e10b95`
- 本文件为独立交接提交；result 已包含全部产品源码、测试与证据，不包含本交接。

## 交付与 G01 接法

`packages/environments/src/index.ts` 提供 model-input / readonly-webpage 两个版本化环境、环境注册、createTaskAttemptRunner。prepare 创建新 environmentId、固定输入独立副本及后端私有 lease；Program 不得到 scenarioConfig/reference。collectEvidence 读取 N04 会话源的真实记录和 request/result ContentRef，逐项对照 N03 定稿报告、绑定与完成状态；网页另有来源链/时间/摘要观察。dispose 幂等，runner 的 registerCleanup 在部分准备失败、排队取消、证据失败及正常路径都 finally 释放，倒序逐项执行。

应用注入同一个 N03 RuntimeService，非评分练习/教学直接 executeAttempt，返回 RunReport/EvidenceBundle/cleanup，不创建成绩。`subscribeRunStarted((attemptId,handle,preparedRun)=>...)` 是模块本地观察口，start 后立即给 runId，支持排队/SSE；返回取消订阅函数，G01 用完必须调用。评测自己订阅并在尝试 finally 解除。观察者异常不影响执行。清理失败单独记录，普通资源释放故障不改写充分证明的成功。

`packages/evaluation/src/index.ts` 提供 prepareEvaluation/createEvaluationService/createJudgeRegistry。G01 先从正式关卡注册解析 profile/baseline/rules/cases，用 prepareEvaluation 实际调用 N02 compileForExecution，验证每个案例并冻结同一次编译的 solution/Program/SourceMap、bindings、输入/消息版本、全部依赖实际内容与规则。course/level/scenario/evaluator 内容必须由后端提供，能力/工具固定由 N02完成；profile.scenarioConfig 作为默认配置合入案例后冻结。BuildRules 与执行限制不一致则拒绝。

保留原始返回 `{snapshot,preparedRun,profile}`，加 requestId/dependencies/evidenceSource 传 startEvaluation。复制/客户端上传 snapshot 没有进程内发行身份，无法另拼 Program 与方案。对已知会话秘密的固定输入/快照在启动前拒绝，不把被脱敏后的内容冒充实际被测输入。

生产装配必须注入 N04 正式 `verifyRealSessionSources`：同一个 `createRealIntegrations(vault.transport)` 的原始 model/tools/source 对象、同 host/session 才能认证；不要 spread/freeze/修改这些对象。deps 外层可复制/冻结。N05 仅依赖通用认证函数签名与 contracts，不在产品模块导入厂商。模型/工具自称 origin=real、客户端伪证据或测试 factory 均不能生成正式成功。

getEvaluation 返回冻结副本，waitEvaluation 等当前执行批次。额外 `disposeSession(sessionId)` 供 G01 会话过期中止并遗忘评测/幂等记录；旧活动尝试仍 finally 清理。G01 另负责非评分运行取消、vault/证据库清理、cookie/路由/事件/内容归属与活动对象期限，不能将服务方法直接当 HTTP 授权。后端私有场景/判定内容不能注册为 Agent 输入或公开课程。

## 状态及单次复用

一槽1/1与五槽5/4共用顺序协调器；五项不同case均有有效acceptedResult后才completed并给passed/not_passed。四成功第五断连仍incomplete；第五手动补测失败后才4/5 passed。前两项失败仍跑完五槽。每次/补测是新环境和独立消息，案例、种子、模型与方案保持原内容。

结果在所有await之后按evaluationId/slotId/attemptId同步接受，至多一次，没有替换有效失败的路径。start/resume有操作幂等与内容冲突；补测只选未接受槽位，初次加最多两次额外手动尝试，整个请求预检。取消保留已接受结果、停止活动及后续案例，迟到结果不改分。绑定失效或服务重启后旧轮不能用局部成绩继续拼接，需新开完整轮次；不会自动给前三关增加综合评测或重试。

第二关前三轮仅executeAttempt。第4轮同样先执行其固定PreparedRun，并在服务端保留原始TaskAttemptResult receipt、同次prepareEvaluation返回值、原adapters/source。完成后调用 `acceptExistingAttempt(request,attemptId,result)`，只判分，不再次prepare/start或调用模型。相同request返回同一评测；同run换request再次评分、复制receipt或换方案/模型后拿旧响应评分均拒绝。评分重新读可信引用，核对receipt、固定Program/bindings/limits/case输入，再交给版本化Judge。

判定器只通过插入点接收冻结报告/证据/案例/配置。实际各关答案及限额分类由 N07–N09 的关卡包实现，本节点没有 levelId 分支或第一二三关的假通过规则。测试规则、受控fixture环境和createTestEvaluationService只从独立testing入口使用，生产入口不导出测试注册。

## 验证和边界

- N05定向31/31通过，实际N02/N03与N04显式test transport覆盖规定单槽/五槽/去重/冻结/独立资源/取消/清理/第四轮复用/伪证据矩阵。
- 实际只读网页链：N02工具方案 → N03 → N04测试HTTP/HTML提取 → 环境证据 → 判定，模型一次+网页一次，没有第二次模型或自动回传。
- N04正式factory实物认证无网络联验：原始同host/session对象可创建轮次，同tick取消后attempts=0；浅拷贝model与跨session source拒绝。
- 最终`pnpm check`：lint/共享边界、typecheck、218/218 tests（18文件）、build通过。root配置/锁/contracts/apps未编辑，result提交前`git diff --cached --check`通过。
- 原始日志、实际被冻结的报告/请求/环境与已知限制见[验证记录](../../../work-products/v0.1-local-first-three/N05/verification.md)，详细API见[环境README](../../../../packages/environments/README.md)及[评测README](../../../../packages/evaluation/README.md)。

没有专用真实模型key/费用授权，没有读取个人或环境秘密，没有付费请求或真实网页重读。本节点不声称真实DeepSeek、前三关产品或最终发布通过；G01应先合入固定产品候选再做跨端和真实模型验收，G02还需完整循环/复合/五槽正式装配验证。未重复N06浏览器/原生文件权限矩阵。

全部工作为后台命令；没有Computer Use、前台窗口激活、用户桌面键鼠或显示/输入/辅助设置改动。Owner保留原分支用于返修，无未解决上游接口缺口。

## 2026-09-09 定向返修：终态观察截止证据

repair_base 为 `78c225b6318e80d5b4288a37f0265099fd3d3af2`，原 node_base 不变；依赖已接受 N04 分类/未发送仓库修复候选 `49d2f98d07d5f3c138c18bc7a107100a14293267`。本次实现 result **`46382daba47316542d345501926257b6ed9e5041`**，先提交产品/正式测试，再在该固定 SHA 上验证；本附录和证据独立后续提交。

旧 collector 误将 N03 截止 incomplete 与源尚 sent/后续终态的全部字段差异视为伪证据，模型/工具/整次超时均在 Judge 前失败。已从 N03 复现得到3/3红并修复。产品仅调整 environments/evidence.ts：普通完成记录仍全部精确匹配；只允许报告中真实截止形状（incomplete、无resultRef/finishReason、completedAt=endedAt、原最后诊断及状态分类匹配）的有限状态演进。全部稳定身份/origin/requestedAt/requestRef与N04 v1 JSON实际请求SHA-256/字节长度严格核验；源仅可sent或合法completed/incomplete，不能补出不存在的sent调用。实际headers反例证明源完成可比报告endedAt早4ms，故只要求完成不早于requestedAt，不用任意时间容差。

bundle始终保留原报告的截止calls/error/time；源稍后产生的成功或部分结果及refs不进入当前成绩。collect/verify晚到前后相同，原report/grade不变。生产source对象认证、内部receipt、固定绑定、完整计数和已接受结果防线保留，无Runtime/共享协议/评分规则改动。N04另修复未发送且abort的rejected只入旧run迟到轨迹；联合验证source=[]、dispatch=0、collect/verify稳定成功，N05未放宽计数。

固定result上 **58/58（N05及G02相关6文件）**、typecheck/lint通过；包括本次17项正式回归和原五槽/环境/来源/循环/投影/恢复。原始记录、红→绿、headers时间反例与未发送前后事实见[timeout-repair/verification.md](../../../work-products/v0.1-local-first-three/N05/timeout-repair/verification.md)。额外运行旧G02 verify-boundaries.mjs由于硬编码旧N07/N04/N05候选零差异而显式失败；Manager已确认是历史证据不可直接复用，未改脚本或伪报通过，本次实际组合/恢复测试已通过。最终跨端审计另由相应节点评估。

没有合入N09未接受产品，待Manager接受修复后由N09同步复验其原四项。没有真实key、公网/付费请求、无关浏览器或用户桌面操作；未改Manager记录/master、未push部署。
