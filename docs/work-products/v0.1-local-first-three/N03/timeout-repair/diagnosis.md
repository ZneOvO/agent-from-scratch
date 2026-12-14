# N09 超时证据不一致：N03 定位交付

日期：2026-09-09。原 N03 node_base 不变；本次 repair_base 为 `3bc5b66f2734c520d40ca2bb3fc686543e19d9fa`。工作树为 `C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N03`，分支 `codex/v0.1-local-first-three-N03`。

结论：已复现并确定跨层语义问题，本次没有产品修复。Manager 已决定转 N05 处理不完整运行的证据收集语义，保留 runtime 终态不可变和来源/身份/固定请求真实性；不修改 N01 协议，不在 N03 修改环境或适配器模块。

## 最小复现与结果

复现只使用已接受的 N03 runtime、N04 `createTestIntegrations` 及其受控传输、N05 `collectCallEvidence`。不导入 N09 产品。注入 body 等待可控 Promise，80 ms 超时后由 runtime.wait 取得报告；无评分器也能触发原症状。

在工作树根目录恢复和运行：

```powershell
Copy-Item -LiteralPath 'docs/work-products/v0.1-local-first-three/N03/timeout-repair/repro.test.ts.txt' -Destination 'packages/runtime/tests/timeout-evidence.test.ts'
pnpm exec vitest run packages/runtime/tests/timeout-evidence.test.ts
Remove-Item -LiteralPath 'packages/runtime/tests/timeout-evidence.test.ts'
```

恢复前应确认目标测试文件尚不存在；N05 可将此文件正式纳入回归并扩充安全断言。当前 `.txt` 产物不进入默认 Vitest/TypeScript 集合。

- 首轮 model/tool/overall：3/3 失败，均为 `Call is not the finalized runtime record.`；[red.log](./red.log)。测试执行约 0.39 秒，Windows 依赖导入后整命令约 11 秒。
- 只增加字段快照探针，释放 body 后再次收集：仍 3/3 同样失败；[differences.log](./differences.log)。探针同时断言迟到记录没有改变 runtime.getReport，断言通过后才在证据收集处失败。
- 使用固定假凭据（已有 N04 test fixture），没有读取个人/环境 key，没有真实 DNS/HTTP/模型请求，真实请求数 0、费用 0。

## 差异证据

三项的身份/请求引用锚点保持一致，分歧来自不同终止时刻：

| 情况 | 不可变 runtime report.calls | source 在 wait 后立即读取 | source 在旧 body 恢复后读取 |
| --- | --- | --- | --- |
| modelTimeoutMs=80 | incomplete；CALL_TIMEOUT/network；completedAt 已设置；无 resultRef | sent；completedAt=null；无 error/resultRef | incomplete；CANCELLED/cancellation；另一个 completedAt；有 resultRef |
| toolTimeoutMs=80 | incomplete；CALL_TIMEOUT/network；completedAt 已设置；无 resultRef | sent；completedAt=null；无 error/resultRef | incomplete；CANCELLED/cancellation；另一个 completedAt；有 resultRef |
| maxDurationMs=80 | incomplete；DURATION_LIMIT/limit；completedAt 已设置；无 resultRef；运行状态 failed | sent；completedAt=null；无 error/resultRef | incomplete；CANCELLED/cancellation；另一个 completedAt；有 resultRef |

`sameRequestRef=true` 在三项中均被探针确认。准确时间、错误来源和结果引用存在性保存在 differences.log；未打印密钥/请求正文。

## 假设与归属

1. 已确认：runtime.finish 对观察截止时仍 sent 的记录合成 incomplete，N04 仓库独立保存传输状态，N05 collectCallEvidence 却要求整个序列化 CallRecord 完全相等。即使没有任何迟到回调，sent 与合成 incomplete 就已失败。
2. 已确认：旧传输继续清理后，N04 再写独立 completedAt、error 和 resultRef；因此把 runtime 临时改成保存 sent 也不能解决迟到证据与固定报告的全字段不一致。等待忽略取消的 body 会破坏及时停止，改写定稿报告会破坏不可变性，均不是 N03 的正确修法。
3. 已确认的关联缺陷：N04 safeFailure 在已 abort 时只接受 IntegrationFault 实例，N03 RuntimeFault 的 CALL_TIMEOUT/DURATION_LIMIT 被改成 CANCELLED。应由 N04 保留可信结构化 Diagnostic，而非让内核依赖供应商模块的错误类。

N05 建议：明确报告是终态观察截止，严格验证稳定身份、origin、固定 requestRef 与合法记录状态演进；已完成调用仍完整精确核对，不把迟到成功纳入当前结果，不删除证据或跳过 verifyEvidence/来源认证。Manager 负责安排 N05 执行；本节点不提前宣称该设计已实现或通过。若仍要求双仓全部字段一致，必须有共同终态协议，现有 `ExternalCallContext.recordCall(record): void` 无法单由 N03 原子更新 N04 私有仓库。

另一个 N04 问题 `network.ts` 将无压缩网络 iterator 异常统一包装为 BODY_DECODE_FAILED/protocol，与本次记录不一致相互独立；本次只读确认关联位置，未修改。

## 交付范围与检查

只提交本目录复现文本、两轮红色日志和诊断文档，以及 N03 handoff 附录。原始临时测试已移出默认测试目录；所有 DEBUG 探针从可恢复源码移除，仅历史诊断日志保留。没有改任何产品源码、公共 contracts、依赖或 Manager 执行记录。不重复整套测试或浏览器验证；本次准确声明为“诊断完成，缺陷待 N05/N04 定向修复”。全部工作为后台命令，没有前台窗口、桌面键鼠或系统设置操作。
