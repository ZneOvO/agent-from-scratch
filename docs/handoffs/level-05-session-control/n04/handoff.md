# n04 五轮课程与纯双作品评测交接

完成实现与确定性自验，供 Manager 核验。Owner 为 gpt-6.1-sol high，未升档。初始 base `ac2ca67c4534420adeab5ce703cd06a594c23bed`；Manager 已同步串行后端修补依赖 `e34f5a73095e0076d481a6f1454aa97e994913df`。本节点不改 web/路由/公共 shape；无真实凭据读取、外网、模型收费调用或发布。

## n06 可直接使用的课程入口

公共入口统一从 `packages/levels/src` 导出：

| 导出 | 使用方式 |
| --- | --- |
| `sessionControlLevel` / `sessionControlTeaching` / `sessionControlHints` | 第五关 manifest、总指南加五轮中文教材、定位/概念/局部接线/完整参考四级帮助。view 为 session@1.0.0。 |
| `importBuildLoopToSession(actualCompletion)` | 必须输入实际第四关通关快照，复制实际模型/工具/消息/循环，可展开原 tool.loop；只将输出预算设为批准的4096。保留现有 binding，继续原凭据文件 loadAndBind，不重建配置。A/B 新建为空，不导入旧对话。 |
| `SESSION_ROUNDS` / `sessionRoundInput(round, topic)` | 五轮依次新建、保存、载入、当前补充、正常结束后接续；返回 initial/supplement/followUp。B 使用自己的完整 if 公开题，不复制 A。 |
| `advanceSessionSolution(previous, round)` | 从实际已完成的上一轮方案生成当前半成品；新能力输入/控制边断开，已有配置和接线保留。不能用参考答案后台补齐。轮1只是创建空 A/B。 |
| `sessionRoundReference(source, round)` | 四级帮助的完整接线参考；沿用 source 实际节点/状态键，不是假定固定模板重新造内核。 |
| `sessionRoundScope(solution, round)` | 直接提供 n05 SessionEditScope 所需 visibleNodeIds/editablePorts/pendingPorts/references；引用包含实际循环 messages 与 modelResponse 状态，数据线不用硬编码 state key。 |
| `sessionControlRules(round, maxCalls, solution?)` / `sessionFixedInput(topic, text, maxCalls)` | 可信能力范围和精确 FixedInput；预算2–8/default6，task仅 currentInput/topic/maxModelCalls。history 必须显式 load，不能在 input/messages 偷塞历史。 |
| `sessionControlRewardTemplate(solution)` / `importSessionToContext(completion)` | 奖励可展开实际完整内核；五→六返回实际 solution + createEmptySessions=true，测试接收 manifest 已验证，生产不注册第六关。 |

`sessionControlLevel.starter.template` 是公开参考，不替代真实第四关导入。编译器仍拒绝半成品，不存在 adapter/page 补线。课程首次熟悉度、逐轮观察、Session 操作、手动/教学预设、停止/刷新/保存失败及自由题语义边界已公开。教学预设沿既有投递入口、标 teachingPreset，不承诺固定延迟必提交。

## 作品格式和视图

`SessionArtifactSchema`、`parseSessionArtifact(output, {kind,topic})`、`compareSessionArtifacts(exercise, final)`、`sessionArtifactView(artifact)` 是公开入口。模型只填写作品字段，不填写平台 runId、sessionId、指纹或签名。

完整纯 JSON：formatVersion=1.0.0；kind=exercise/self-test；topic=arithmetic/conditionals；questions 恰4项，每项 id/prompt/options，options 恰4项且 key 为 A–D 各一个、text 为可见内容；answers 恰4项，每项 questionId/optionKey/explanation/commonMistake/sourceUrls，外键一一对应。exercise 有恰6项 knowledgePoints，self-test 可省略。禁止围栏、额外字段、隐藏 value。字段限额按 Unicode code points：id64、prompt400、option80、explanation400、commonMistake/knowledgePoint200、原始 JSON24000；每答案1–2个≤300字符的本主题教程 URL，可带 fragment。

公开真值由 `SESSION_PUBLIC_QUESTIONS` 与 `SESSION_BRANCH_CODE` 提供：A floor-division `19 // 4`→4、remainder `19 % 4`→3；B branch-zero x=0→零、branch-negative x=-2→负数。B 完整 if/elif/else 题干只规范化换行。检查可见选项值而非固定字母，算术等价数值不能伪装成两项不同正确答案；前序与最终的题号/题干/选项一致，允许显示排序变化。两道自由题及解析只校结构，view/report 均声明 freeTextSemanticsVerified=false。

诊断包括 SESSION_ARTIFACT_JSON/SCHEMA/LENGTH、SESSION_PUBLIC_QUESTION/PROMPT/ANSWER、SESSION_OPTIONS/QUESTION_IDS/ANSWER_REFERENCE、SESSION_SOURCE_URL、SESSION_EXERCISE_MISMATCH；path 定位 topic、final/exercise、具体字段。解析视图返回分开的 questions/answers，不能把本地编辑后的文本作为认证原作品。

## 正式 HTTP 与完成事务

`createSessionControlPackage()` 已加入生产 catalog，`createProductionApplication()` 默认注入 `createSessionSubmissionService()`。profile 为 production/real、wireMessages、purpose 仅 session；使用实际 compileSessionForExecution，不把动态 input 写入指纹依赖。原 /runs、/evaluations 不提供此关生成型评测。纯服务只有 check(snapshot)，没有 runtime/model/tool/签名句柄；重交不产生新调用。

沿 n03 HttpSessionApiClient、cookie 与 WORKSPACE_ID_HEADER 调用 `POST /api/v1/submissions`：

```json
{
  "schemaVersion": "1.0.0", "workspaceId": "stable-workspace",
  "commandId": "new-idempotency-id", "configurationFingerprint": "actual-fingerprint",
  "arithmetic": {"agentSessionId": "A", "exerciseRunId": "actual-A-exercise", "finalRunId": "actual-A-final"},
  "conditionals": {"agentSessionId": "B", "exerciseRunId": "actual-B-exercise", "finalRunId": "actual-B-final"}
}
```

这些 ID 均来自实际已持久的 Run/连接和服务端档案。响应 `{snapshot,report,evaluationReport}` 按 SessionSubmissionResponseSchema 校验并保存；GET `/api/v1/submissions/:submissionId?workspaceId=...` 取不可变旧版本。正式服务返回 evaluationReport，组合严格1/1，EvaluationSnapshot.sessionSubmission 自包含 A/B 实际前序、最终、请求、历史及认证证据。AcceptedResult.runId 仅锚定 A **实际** finalRunId，attempt 也不伪造 Run；通过仍逐项核验 A/B 全套，绝不是只看 A。n03 将完整 evaluationReport.snapshot 交原 applyCompletion 原子事务，删除 Session 后不能删通关材料。

分类必须区分两层：

- HTTP409 SESSION_NOT_SAVED：尚无可固定的完整已保存终态材料，包括真实 length 截断已被 runtime 阻断保存；显示“材料不完整，尚未交付”，没有固定 SubmissionSnapshot 或成绩。已有签名材料实际验真失败为 SESSION_EVIDENCE_INVALID，不能混同未准备好。
- 固定可信 snapshot 后缺必要页/前序/请求材料，或响应不完整：pure report=incomplete，正式 report.status=incomplete、conclusion=null、acceptedResult=null。缺网页证据不能猜规则违规，诊断明确不能区分未完成与材料缺失。
- 完整 stop 输出格式错/答案错/前序不一致，或完整可信材料确证指定来源规则失败：not_passed；完整有效双作品为 passed。围栏/非 JSON 不能借 incomplete 掩盖失败。

验真根仍为 n02 固定快照入口，judge 只复用其导出的内容 schemas，不提供 key/签发能力。选中的第五轮 exercise/final 四个实际 Run 必须共同规范 configurationFingerprint；旧 R2/R3/R4 真网页历史可保留原配置并复用。完整保存页还须实际进入本会话整理请求；来源串写 URL 不构成证明。同配置可以只修 B，新快照引用原 A；改模型/配置须双侧新第五轮作品，旧历史和失败/通过报告不可覆盖。sourceMap/展示改名不参与配置指纹。

## 验证与界限

准确命令、数量、结果在 `docs/work-products/level-05-session-control/n04/verification.json`。最新正式 HTTP 5/5；课程/解析/真实第四关继承13/13；相关旧套件9files151；tsc、target lint、boundary、build、diff check通过。HTTP 用 actual production profile/rules/env 装配及服务端认证档案，transport 明确 test-origin、隔离临时用户目录；绝不当作 real 模型证明。

反例映射：parser 用例覆盖缺公开题/重复ID/等价选项/可见值与字母不符/改题干和代码/假URL/截断JSON/只改最终卷；正式 HTTP 覆盖同一会话错误 scope、test 冒充 real、格式 stop 与 length 分支、缺作品/来源、配置混拼、只修B/双侧重验、旧页复用、旧报告不改、显示改名、零新增调用；公共 session-completion 测试拒绝合成锚点、B缺失、报告材料不关联、失败成绩篡改。签名篡改/重启/保存材料缺失不派发的既有 n02 专项证据由其 handoff 复用，未重复镜像测试。

Node24.19.0，固定 pnpm11.19.0 锁内离线安装，锁及依赖不改。真实第四关继承测试只读取既有 completion-proof.json 的非秘密配置，快照 completion-a2bba8db-bc25-422c-a5d1-a50abc809135。构建成功，前端580.54kB chunk有非阻断提示。

剩余由 n06 完成课程浏览器整合/编辑范围/既有完成事务；g01 校准真实模型窗口、完整五轮输出与两主题真实作品。290816 wire code points 沿 n01 网页采样候选；不是 token 窗口证明。产品0.3.0、课程1.2.0是候选元数据，不宣称已完成最终发布门禁；前四关1/1、4/5及旧成绩保持，第六关生产未注册。

## 教材精确类型补齐（依赖93704aa）

仅补 `session-control.ts` 公开总指南/逐轮教材及实际 R4/R5 initial/followUp 共用格式描述：knowledgePoints 是恰6项非空字符串数组、每项≤200，不能写对象；exercise 必填，self-test 可省略但提供时仍恰6项。question.id 是匹配 /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/ 的字符串、最长64。sourceUrls 是1–2项URL字符串数组、每项≤300，只填本主题指定教程（可带fragment）。同时写清 questions/options/answers 的对象数组形状、key/外键和文本类型/既有长度，模型无需猜字段类型。parser/题量/判定/4096输出/Run预算均不变，未改前端或后端。

现有课程/解析测试13/13（3.34s），全仓tsc和单文件ESLint通过；没有新增文案镜像测试。实际按 `[...text].length` 量测 R4/R5×A/B 的 initial/followUp 共8条：A初始771/793、A后续730；B初始938/960、B后续896，最大960 <2000。复现命令及逐项结果存 `docs/work-products/level-05-session-control/n04/format-disclosure-verification.json`。真实模型完整输出仍待g01，文案补齐不充当模型验证。

## n06 实际半成品参考返修

明确复现：`sessionRoundReference(advanceSessionSolution(importBuildLoopToSession(actualCompletion), 2), 2)` 原先因save节点已存在而跳过接线，仍是 EXIT_COVERAGE/MISSING_INPUT 半成品。现在 reference 只在克隆的显式帮助图中补齐当轮新节点的端口/配置/控制边，已有前轮节点不会因本轮帮助被重接；新能力尚未出现时仍可从真实第四关逐轮构造完整参考。当前新节点已存在也会补齐，因此2–5都能从实际半成品得到可编译参考。

第四轮断开的真实writer.value根据保留的实际消息状态key定位，回到原writer控制后继对应的真实continuation，不重建原模型节点；第三轮compose保留已有system等消息输入。原bindings、实际状态/config与已学节点保持。`advanceSessionSolution`仍输出缺线半成品，reference不修改参数，也不被启动/adapter自动调用；页面仅在用户显式打开完整参考时使用。

新增逐轮4项复现验证真实第四关配置、自定义状态key/模型配置、system输入、既有边保留，半成品仍失败、帮助编译成功且幂等。最终课程/解析17/17（3.87s），正式双作品HTTP成功路径定向1/1（21.45s，其余4项跳过），全仓tsc与两文件lint及cached diff检查通过。增量记录见 `reference-verification.json`，未改parser、backend或web。
