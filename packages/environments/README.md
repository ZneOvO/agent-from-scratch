# 任务环境与单次运行

生产入口 `src/index.ts` 提供 `createModelInputEnvironment()`、`createReadonlyWebpageEnvironment()`、`createEnvironmentRegistry()` 和 `createTaskAttemptRunner({runtime,onCleanupDiagnostic?})`。进程共享的 N03 RuntimeService 由应用注入，本模块不创建另一套调度器，不判分。环境只有版本化固定输入和只读网页证据两种；不创建桌面浏览器、不执行网页脚本。

`executeAttempt({attemptId,preparedRun,scenario,environment,dependencies,evidenceSource,signal})` 依次 prepare、start、wait、collectEvidence，并在 finally 中执行 dispose 和所有已注册资源清理。EnvironmentContext.registerCleanup 在分配资源时立即登记；每项仅执行一次，倒序释放，单项失败继续释放其它项。prepare 部分失败、排队取消和收集失败同样清理。dispose 本身须幂等，清理失败独立返回，不覆盖已经充分证明的运行结果；提供者异常原文不进入诊断。

每次准备产生新 environmentId，独立复制 FixedInput。scenarioConfig 与私有参考只在服务端 lease 内保存，Program 只得到 input.task/messages 等公开输入；环境不得注入上次消息或替换案例数据。runner 比较环境输入与 PreparedRun/scenario 的完整固定输入，改变则不启动。取消信号传播至实际 runtime.cancel，wait 仍等待内核逻辑终态，不等待迟到网络实现；资源准备/清理实现必须观察 signal 并及时结束自己的等待。

EvidenceSource 必须由会话服务端注入。模型/工具请求、结果、完成状态和调用身份从源仓库读取，逐项与 N03 定稿报告对应，不能用流式展示事件或浏览器内容替代。网页环境额外形成 requestedUrl/finalUrl/fetchedAt/contentDigest 的只读观察摘要；完整安全正文仍在 ToolResult 和内容引用中。没有调用时 bundle 采用 PreparedRun 的固定 origin，这不产生真实调用证明。

终态报告是本次观察的截止。模型/工具超时、运行总限额或取消时，N03 会把当时仍 sent 的调用冻结成 incomplete；N04 可能仍在清理，随后才产生 partial 或成功结果。collector 只为这一类截止记录作有限匹配：运行必须 failed/interrupted/cancelled；记录无 resultRef/finishReason；completedAt 等于报告 endedAt；error 与最后的终态诊断完全相同且来源符合运行状态。callId/runId/agentId/activationId/bindingId/kind/origin/requestedAt/requestRef 全部保持原锚点，N04 v1 JSON 请求的 SHA-256、字节长度及实际内容也须一致。源记录只可仍为没有任何终态字段的 sent，或成为字段一致且完成时间不早于 requestedAt 的 completed/incomplete；rejected、完成早于请求和锚点变化拒绝。调用关闭早于报告构造，响应 abort 很快的传输可能在 endedAt 之前定稿，阻塞 body 则在之后；因此不把 endedAt 误作源终态时间的下界，也不使用任意毫秒容差。

这类 EvidenceBundle.calls 始终保留内核截止的 incomplete、错误与时间，artifacts 只保留截止时已有的引用，迟到 resultRef/部分文字/成功内容不进入本次成绩。再次 collect/verify 得到相同的 calls/artifacts/modelResponses/toolResults，不等待不响应 abort 的 body。普通完成、适配器已定稿的 incomplete 或其它记录仍逐字段精确匹配；没有内核已发送锚点时，不会为凑齐仓库计数而制造调用。SHA-256 检查只消费当前 N04 的 JSON 证据格式，不新增共享格式或升级承诺。生产工厂身份认证、请求固定绑定核验和 runner receipt 仍是必经边界。

`subscribeRunStarted((attemptId,handle,preparedRun)=>...)` 是本模块的额外观察口，返回取消订阅函数。它在 start 成功后立即回调，排队运行也有 runId，可供 G01 建立会话归属及 SSE，而不用等模型结束。用完须取消订阅；观察者异常不影响运行。EvaluationService 在每次尝试结束时自动取消自己的订阅。应用的非评分 runs 路由也使用同一 executeAttempt；它只得到 TaskAttemptResult，没有判断或成绩字段。

runner 返回冻结结果及不可复制的进程内 receipt。第二关第 4 轮服务端保存原始 receipt、同一次 prepareEvaluation 返回值、原 adapters/EvidenceSource，完成后交给 `acceptExistingAttempt`，不再次运行。对象复制/浏览器反序列化后的结果没有该身份；服务重启后旧 receipt 不能恢复。

`testing/index.ts` 的 `createFixtureEnvironment` 提供独立案例资源及受控故障点，永远不从生产入口导出。测试使用实际 N02/N03 和 N04 的显式 test transport，不发网络。
