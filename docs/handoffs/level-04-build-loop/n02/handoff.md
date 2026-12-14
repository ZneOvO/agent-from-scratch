# n02 handoff

状态：后端独立施工和自验完成；n02 不因已知 n01 R11 上游返修而宣称全部门禁通过。没有读取密钥、真实模型调用或新增付费请求。工作分支 codex/level-04-build-loop-n02，base 50b4fa797ff5e90cca3a45f2854d8ba957935635。

## n04 可直接调用的公开接口

从 `packages/levels/src` 导入：

- `buildLoopLevel`, `buildLoopTeaching`, `buildLoopHints`, `BUILD_LOOP_ROUNDS`, `BUILD_LOOP_URLS`, `BUILD_LOOP_PROMPTS`, `BUILD_LOOP_SYSTEM`：manifest、三轮目的/边界/新增槽位、任务和提示。
- `buildLoopSkeleton(round)`：唯一实际 `SolutionSpec`。初稿缺少待学线，必须明确接好才会编译。`buildLoopRules(round, maxModelCalls = 4)`：相应可信编辑槽位和本次有效限制。`advanceBuildLoopSolution(previous, 2|3)`：保留已学配置并执行下述公开迁移；不含会话、历史、知识卡、轨迹或凭据。
- `buildLoopInput(round, {maxModelCalls?, history?, sourceRunId?, revisionId?, generation?})`：第一/第三轮固定新任务；第二轮必须传第一轮保存的完整原消息组和来源 runId，再添加固定续问。`buildLoopInputProblem(input, purpose?)`：纯输入诊断，不认证浏览器提供的来源。
- `buildLoopSavedMessages(report.outputs.result)`、`buildLoopTeachingResult(1|2, report)`：教学呈现/推进检查。第一轮结果是完整消息数组；第二轮结果是文本。前两轮 `/runs` purpose=teaching，不产生 CompletionSnapshot。只有保存成功后推进；服务器会再次认证第二轮来源，不可把 display helper 当作证明。
- `buildLoopResultText(report.outputs.result)`：第三轮 finish 返回原完整 ModelResponse；该 helper 只读同次 `message.content`。`KnowledgeCardsSchema`、`parseKnowledgeCards(text)`：完整 JSON 和四个准确答案，不剥围栏/修补。`knowledgeCardsForDisplay(cards, trustedPages)`：标题取可信 WebpageResult，原模型 JSON 保留可查；找不到可信页时不给模型标题冒充页面标题。
- `importCallToolsToBuildLoop(passedSolution)`：只复制通过第三关的模型、网页绑定/声明、参数说明与普通历史配置，新任务无旧消息。来源选择和“已通过”判断仍由工作区 completion 控制。
- `buildLoopRewardTemplate(passedThirdRoundSolution)`：返回实际第三轮图包入 `tool.loop@1.1.0` 的可展开方案，外层 finish 接 loop.result/done；目标关卡负责自己的输入和限制。当前外接出口有下述 n01 缺陷，不能当作 R11 已通过。

服务端 `createBuildLoopPackage`, `buildLoopJudge`, `buildLoopTrustedPages`, `verifyBuildLoopHistory` 在 `packages/levels/server/build-loop.ts`；生产 `createCourseRegistration()` 已注册第四关、view/scenario/judge。公开 route 白名单包含 build-loop；第五关仅接收测试，不注册生产内容。

## 图和迁移

| 轮 | 实际稳定节点 | 平台固定 | 待学习者连接 |
| --- | --- | --- | --- |
| 1 | messages, call, requests, execute, append, finish | messages→call→requests→execute→append→finish；模型/工具/请求线已接 | append.messages←messages.messages；append.response←call.response；append.results←execute.results |
| 2 | 保留轮1全部节点与边；新增 round-entry, messages.resume, continue, response-check, finish-continue | round-entry 为可见 branch@1.0.0，固定 input.task.round==1；已校验 round2 走 false→messages.resume→continue→response-check→finish-continue。messages.resume 是 nodeId，能力 messages.build@1.0.0。旧路径仍静态可达，不重执行 | continue.messages←messages.resume.messages |
| 3 | 复用 messages, call, requests, execute, append, finish, continue；新增 initialize, response.first, response.next, has-requests, save-history，共12节点 | 移除上一任务专属 round-entry/messages.resume/response-check/finish-continue；新任务 messages→initialize→call→response.first→requests，continue→response.next→requests。原 call→requests 拆成显式 response 状态写入；请求/执行读取该原 response。execute→append 保留，append 的已学数据语义映射到显式 loop.messages/loop.response 状态，保留原结果ID | 选择 hasToolRequests(value)，requests→has-requests，true→execute，false→finish，append→save-history→continue；branch.value←requests.requests；save-history.value←append.messages；continue.messages←state(loop.messages) |

平台不暗补待学线，不隐藏执行图。`Draft.solution.flow` 就是上述运行图；n03 editorState 只存呈现。第三轮的固定 response 写入保持原 ModelResponse 身份，跨迭代消息只经显式 append/save-history 更新。第二轮末尾文本可作为普通问答观察；第三轮每次输入始终是新两页任务，不带第一轮或单页笔记。

## 调用、快照和信任

`TOOL_LOOP_FIXED_LIMITS` 是唯一公开固定配置：context197632 code points，模型默认4/可调2–6、工具总4/每批2、单模型60秒/工具30秒、整体300秒/输出2048tokens；其余下载/解码/重定向沿用 n01。manifest/rules 公布 hard max6 和 default4 声明，服务器先验证唯一选择，再解析有效 rules/profile。实际执行编译、program 的 execution-profile 依赖、PreparedRun、profile、evaluation snapshot 都固定同一 actual maxModelCalls 和 wireMessages 测量策略。已启动请求不随后续草稿改变。

`/compile` 的冻结公共 shape 没有 input；该入口做当前 solution 可识别轮次的静态诊断，默认模型4。n04 运行前的本次代码/限制展示应使用 `buildLoopRules(round, selected)` 的同一编译投影；不要把默认4静态预览称为所选2/6的执行快照。`/runs` 或 `/evaluations` prepare 会按实际 input 重新编译并拒绝非法限制，第三轮直接 `/evaluations` purpose=evaluation 一次运行，judge 不新增请求。

`build-loop-input` 环境将实际请求放入既有 observations.callRequests；可信 profile 的 wireMessages 触发 `verifyEvidence` 对请求、调用、结果、ref/来源的重取比对，然后 judge 消费此已认证 bundle，不新增读取通道。第二轮 sourceRunId 只查询当前会话拥有且尚未过期的服务器 SavedAttempt，再认证第一轮的报告/原response/请求/结果和精确消息组；失效明确 LOOP_HISTORY_EXPIRED，不补造 real。第三轮仅接受本 run 对两目标页的成功读取、真实请求URL/binding/tool_call_id/callId、非空标题正文及正文摘要和 refs；纠错后的成功可用，旧 run 不能替代。

## 自验与恢复

见 [verification.md](../../../work-products/level-04-build-loop/n02/verification.md)。卡内命令 17 files /221 tests 通过；最后针对新增helper/认证反例定向2 files /56 tests通过；typecheck与改动范围 eslint通过。两组计数不相加。前三关原机制断言保持，仅课程范围/版本断言变为四关/course1.1.0。product0.2.0，旧 level/capability/storage/API/solution 默认版本不变，原成绩schema可读。

n01 R11 普通返修：`docs/work-products/level-04-build-loop/n02/upstream-composite-repro.ts` 与 `.json` 保存最小实际图。恢复命令（进入集成候选或本节点并使用固定 Node/pnpm PATH）：

```powershell
pnpm exec tsx docs/work-products/level-04-build-loop/n02/upstream-composite-repro.ts
```

当前退出1，EXIT_COVERAGE 指向 loop/finish 的外层 done 边；期望 tool.loop.done→outer finish 与 outer finish.value←tool.loop.result 在同一实际展开图可编译并运行。未改 authoring/runtime 绕过，也没有以单终点 whole-template 限制替代可组合能力。Manager 已安排复用 Owner 回 n01 返修，无升档。n01 真实两页容量测量直接引用其已接受 handoff/证据，无新公网尝试。前端整合和真实模型 g01 仍由后续节点负责。
