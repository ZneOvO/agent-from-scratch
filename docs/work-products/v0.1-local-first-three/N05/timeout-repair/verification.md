# N05 终态观察截止证据返修

日期：2026-09-09。原工作树 `C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N05`，原分支 `codex/v0.1-local-first-three-N05`。原 node_base 不变。

- repair_base：`78c225b6318e80d5b4288a37f0265099fd3d3af2`
- 已接受 N04 依赖候选：`49d2f98d07d5f3c138c18bc7a107100a14293267`，包含 N04 分类/未发送记录 result `5b7e3940b0fda39b359258a98fe25fb6ede290a7`。
- 本节点 result：`46382daba47316542d345501926257b6ed9e5041`。先提交实现与正式回归，再在此固定 SHA 上运行下面的最终验证。本目录证据与 handoff 附录为独立后续提交。

## 修前复现及归因

采用 diagnosing-bugs 的回归流程。N03 已完成诊断，因此未重复其假设搜索；先将其最小复现转为自有正式 `packages/environments/tests/timeout-evidence.test.ts`，模型、工具、整次时限三项 **3/3 红**：`Call is not the finalized runtime record.`，见 [red.log](red.log)。测试实际连接 N03 RuntimeService 与 N04 测试传输/仓库，不是手工拼接最终报告。

运行终态会把仍 sent 的调用冻结成 incomplete；源仓库可能尚 sent，也可能稍后写独立完成时间、错误与 resultRef。旧 collector 要求全部字段相等，导致正常超时证据在进入 Judge 前失败。等待不响应 abort 的 body 或修改定稿报告都不是本次修法。

初版还要求源完成时间不早于 report.endedAt。定向实际传输验证发现，等待响应头时模型/工具会先响应 abort 写出源 incomplete，再构造最终报告，完成时间各早 **4 ms**；body 等待路径则稍晚。两项红色反例在 [responsive-phase-probe.log](responsive-phase-probe.log)、[responsive-model-headers.json](responsive-model-headers.json)、[responsive-tool-headers.json](responsive-tool-headers.json)。因此去掉该错误下界，未引入任意毫秒容差。较早只测试 body 的两项通过记录也保留，未把探索过程改写为首次全绿。

## 最小语义与防线

产品仅修改 `packages/environments/src/evidence.ts`，另更新本节点 README 和测试。没有改变 Runtime、Source/共享 schema 或评分器。

- 普通完成或适配器已定稿的记录仍完整 canonical 相等；报告与源集合的唯一 callId、完整计数仍严格匹配。
- 有限例外只适用于 N03 终态截止形状：运行 failed/interrupted/cancelled；call 为 incomplete；没有 resultRef/finishReason；completedAt 等于 report.endedAt；error 与最后的终态 Diagnostic 完全相同，并且来源分类符合运行状态，requestedAt 不晚于 endedAt。
- callId/runId/agentId/activationId/bindingId/kind/origin/requestedAt/requestRef 必须全部与真实源锚点一致。截止请求还校验现有 N04 v1 JSON 的 mediaType、SHA-256、字节长度与读取正文；检查发生在 binding/request schema 转换前，没有新格式或升级承诺。
- 源只可仍处于干净 sent，或已成为合法 completed/incomplete；完成时间不能早于 requestedAt。调用关闭与报告构造不是同一时刻，源终态可在报告 endedAt 前或后。rejected、无效字段、请求前完成和锚点变化拒绝。模型完成须有结束原因，工具不额外套用模型的结束原因约束。
- EvidenceBundle.calls 使用报告原截止记录，不使用源后续结果。迟到 partial/success 的 resultRef、文本和工具结果都不进入当前 modelResponses/toolResults/artifacts；再次 collect/verify 保持这些字段一致。不等待 body，原 report 与 grade 不变。
- 原 verifyEvidence、固定绑定、真实工厂对象身份、服务端 preparation/attempt receipt 和 acceptedResult 去重均保留；取消仍不能接受成功。

## 未发送路径与 N04 联合修复

本节点另外给出 held DNS → timeout 的实际反例：dispatch=0、report.calls=[]，源却出现一条未被内核采纳的迟到 rejected，导致严格计数失败。原事实在 [unsent-before-source-repair.json](unsent-before-source-repair.json)，没有伪造 sent 或删除计数检查。

Manager 安排 N04 处理仓库归属：context 已 abort、此前从未 sent 的 rejected 只经既有 recordCall 留在旧运行的迟到展示轨迹，不进入权威调用集合。此修复接受后，本节点完整验证 source 在 wait/DNS恢复后均为空，collect/verify 成功且没有虚构调用，late trace 仍在；见 [unsent-after-source-repair.json](unsent-after-source-repair.json)。N05 没有编辑 N04 目录。

## 固定 result 上的验证

| 检查 | 结果 |
| --- | --- |
| `pnpm exec vitest run packages/environments packages/evaluation tests/architecture tests/integration/architecture` | **58/58，6 文件通过**，[affected-tests.log](affected-tests.log) |
| `pnpm typecheck` | 通过，[typecheck.log](typecheck.log) |
| `pnpm lint` | 通过，含 shared contracts 依赖边界，[lint.log](lint.log) |
| `git diff --cached --check` | 实现提交前与证据交接提交前通过 |
| 旧 `tests/architecture/verify-boundaries.mjs` | 如实保留历史候选失效，[architecture-boundaries.log](architecture-boundaries.log)；没有改脚本或宣称通过 |

本次新增 17 项回归覆盖三类已发送超时、响应 abort 的 body/headers、实际不合作模型/工具的迟到完成、原 report/证据前后稳定、稳定身份/来源/引用/正文/截止错误与时间伪造、正常 completed 字段精确性、未发送路径，以及实际 N02 compileForExecution → N03 → N04 → runner → collector/verify → Judge 的四类截止运行。已有 N05 五槽、独立环境、来源、清理、去重与 G02 循环/投影/组合/恢复矩阵一起复验。

[observations.json](observations.json) 是固定 result 上生成的实际跨层记录。模型/工具/整次超时各调用 Judge 一次，测试 Judge 依据截止报告接受 failure；取消为 inconclusive，没有成绩。body gate 在 Judge 与环境 finally 清理结束时仍未释放；释放后 report/grade 保持原值。CALL_TIMEOUT/DURATION_LIMIT/RUN_CANCELLED 在截止和 N04 后续来源中均保留正确分类。这是内部测试判定器接收事实的证明，不替代 N09 正式关卡规则复验。

旧 G02 审计脚本硬编码 N07/N04/N05 原 SHA，要求这些全部产品路径与旧版完全无差异，因此在已接受 N08/N04/本次修复后第一条即退出。这是旧证据不能直接复用的显式提示，不是本次模块导入边界失败。Manager 已确认不修改脚本或重跑无关浏览器矩阵；本次实际 G02 组合/恢复测试已绿，最终候选的跨端复用审计另行评估。

## 交付边界

原始 N09 未接受产品没有合入此工作树。Manager 接受本修复后，N09 Owner 再同步接受候选复验其原四项；当前不声称 N09 或最终发布完成。

全部传输、DNS 和响应均为明确 test fixture，实际公网请求 **0**、付费请求 **0**；没有读取个人/环境密钥。未跑无关浏览器、未激活用户前台或输入、未修改系统设置。没有持久调试输出；测试中的可选 JSON 捕获只写本节点诊断/证据目录，本目录保留早期红色事实。
