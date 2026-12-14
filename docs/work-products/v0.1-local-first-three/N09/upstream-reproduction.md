# N09 首次异常矩阵发现的共享边界问题

此文件是中间诊断记录，不是 N09 最终验收。初次实现尚未提交时运行，日志内测试集为 30 项；之后增加两项非法参数，最终集将为 32 项。所有 wire、key 和公网 DNS 均为明确的隔离测试输入，真实模型请求 0。

三个公开时间上限保持 60,000 / 30,000 / 90,000 ms，并由测试断言。复现只复制局部测试包，将 profile、authoring.rules 与 challenge 的同一对应时限同步缩短，调用正式 HTTP → 编译 → runtime → model/webpage adapter → EvidenceSource → evaluation 链。

```
pnpm exec vitest run packages/levels/tests/tools.test.ts -t timeout
pnpm exec vitest run packages/levels/tests/tools.test.ts -t disconnect-tool
```

第一组对 modelTimeoutMs/toolTimeoutMs 使用 80 ms，故意延迟外部 body 400 ms；整体测试使用 maxDurationMs 100 ms，延迟模型 1400 ms。三项都在判定器执行前出现 EVIDENCE_INTEGRITY / Call is not the finalized runtime record，evidence=null，评测 incomplete/null。见 upstream-timeout-failure.log。Owner 没有在本关绕过证据检查，已退回 Manager 协调 N03/N04/N05。

第二组让无压缩网页响应体实际抛出中断。当前共享 network 层返回 BODY_DECODE_FAILED（响应体不完整或无法解压），缺少“明确网络中断”与“内容解压失败”的区别，导致关卡按协议错误记 failure。见 upstream-disconnect-failure.log，已退 N04。明确断连必须保持 inconclusive；真正解压失败应仍为协议失败。

N03 已向 Manager 确认单调用超时的正式 runtime 状态为 interrupted，整体超时为 failed。N09 判定器已把权威 CALL_TIMEOUT/EXTERNAL_TIMEOUT/DURATION_LIMIT/source=limit 识别放在一般 interrupted 之前；用户 cancelled 仍为未完成。证据修复后必须用上述正式矩阵闭环，而非人工构造报告冒充运行结果。

正常矩阵目前已通过 26/30；剩余四项为上述共享缺陷。浏览器两个场景已通过（初步未提交构建）：三关衔接、亲手定义、独立消息、多调用零网页、原快照保留、正文代码缩进、三关结束页、刷新、停止迟到、零调用输入上限与窄屏。初步 screenshot/JSON 不作为最终 SHA 验收，修复集成并固定实现后会生成最终证据。
