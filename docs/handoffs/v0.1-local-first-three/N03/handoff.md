# N03 交接：运行内核、预算与事件

状态：节点范围完成，待 Manager 核验与合入。

- 分支：`codex/v0.1-local-first-three-N03`
- node_base_commit：`d4d669b6ed4eb2753965d92c2ff18bcc3db49d66`
- result commit：`47879ca6b7dca507f3c63e8536b0b7fb8b6581eb`
- 工作树：`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N03`
- 本文件为独立交接提交；result SHA 包含已验证源码、测试及证据，不包含本交接。

## 交付与接口

`packages/runtime/src/index.ts` 导出 `createRuntimeService(options?)` / `MemoryRuntimeService`，实现 N01 冻结的 `RuntimeService.start/cancel/observe/getReport/wait`。模块仅依赖 contracts、Node crypto 和模块内源码，没有根清单、锁文件、共享契约、课程或供应商改动。

服务器进程共享一个实例，以实现进程最多 2 个活动运行；每会话 1 个活动位置、最多 2 个排队。start 复制 PreparedRun 后返回 queued 句柄，通过 microtask 开始执行；能力和模型/工具适配全部注入。每次运行 Agent ID、每次激活 activationId 独立，只有通过端口/出口校验且未触发终态的 StepResult 能同步提交状态与可见输出。按 Program 边选择后继，无后继的声明出口正常完成；不按产品能力名称硬编码。

输出读取必须有编译可用性元数据，并且执行当下确实存在有效输出。按 loopRegions 回边失效旧区域输出，重置子区域迭代；外部支配输出保持可读。编译证明正确性归 N02，内核不复制支配分析。

额外服务器公开方法：`interrupt(runId)`、`cancelSession(sessionId)`、`getContent(runId, contentId)`。前两项用于应用中断/会话失效；调用方另负责环境清理和凭据撤销。getContent 返回内核大展示 payload 的完整脱敏 JSON，真实适配 request/result 引用由 N04 证据仓库负责。

## 状态、预算与停止语义

queued → running → completed/failed/cancelled/interrupted；queued 也可直接 cancelled。单向终态闩锁先置位再通知 AbortSignal，防止同步 abort listener 重入覆盖结论。`cancel` 幂等且立即给逻辑终态、释放队列名额；`wait` 不等待忽略取消的外部 Promise 真正结束。迟到适配记录只追加旧运行轨迹与诊断，不能改已定稿报告、状态、预算或启动后继。已发送动作可能无法撤回，不自动重发。wait 自身 signal 只结束该观察者等待。

所有能力共享运行预算和取消来源下的激活句柄。调用前先校验固定绑定、授权/credential generation、模型支持与参数/上下文限制，随后同步预留次数并调适配。已发送请求停止后不退次数；预留数是适配调用预算，内部未真正发网络的拒绝仍必须由 adapter 如实记 rejected，不能伪造 sent。步骤按实际节点激活计；总时长从 running 开始，排队不占执行时间；contextCodePoints 是消息 content Unicode code points 合计的峰值。缺失/未完成调用的 token 用量使总量保持 null，不把部分值冒充总值。

步骤/时长/次数硬限额立即终止 failed，即便能力吞掉异常也不能提交状态。结构化 `RuntimeFault(diagnostic)` 或异常的 `diagnostic` 字段保留原事实与来源。配置/方案/能力/限额错误为 failed，网络/协议/供应商/平台/环境中断为 interrupted，取消为 cancelled；不从一次错误推断服务宕机。可恢复行为由能力显式返回已声明出口，内核不猜错误出口。返回的模型完整性/工具结果状态保持原语语义，最终判定由 N05 核验证据。

## 事件与保留

默认活动展示窗口为最新 10 MiB，终态后最多保留 30 分钟。seq 单调、eventId 唯一，激活完成/状态变化/调用/delta 有对应 Agent/节点/activation 与 parentEventId。窗口缺失返回精确 retention gap 和摘要；nextSeq 是下次 afterSeq，续读不触发重放。

`EventJournal` 支持未知展示类型/版本；Program 未知执行版本拒绝启动。大于 64 KiB 的 event payload 先脱敏、独立保留，再在 `DisplayEvent.payload` 用 `{contentRef, summary}` 包装代替。展示层应先识别此包装，再按事件 type 渲染；包装不表示可直接按已知 RunEvent 原 payload 解码。getReport 保留完整脱敏结果，不受展示裁剪影响。大内容与报告/事件一同过期，HTTP/SSE/内容读取须由 G01 先检查会话归属。

capability context 的 emit 接收诊断；生命周期、预算及可信调用记录由内核/受控适配入口产生。recordCall 的身份和 origin 由固定后端 adapter 覆盖，能力不能自行写可信调用证据。所有事件、报告内容和错误在保留前使用注入 redactor；redactor 失败或留下敏感字段时关闭该内容展示。

## 自验与证据

| 检查 | 结果 |
| --- | --- |
| `pnpm install --frozen-lockfile` | 成功，根锁定依赖不变 |
| `pnpm typecheck` / `pnpm lint` | 通过 |
| `pnpm test` | 40/40；N03 27 项、已有 contracts 13 项 |
| `pnpm build` | 通过（N01 应用壳构建，不声称完整路由已装配） |
| runtime 静态导入审阅 | 仅 contracts / node:crypto / 模块相对导入 |
| `git diff --cached --check`、`git diff HEAD^ HEAD --check` | 通过（已清理测试日志尾部空行） |

具体用例、修复事实和日志在 [验证记录](../../../work-products/v0.1-local-first-three/N03/verification.md)。用例覆盖顺序/分支、两轮输出/旧分支输出失效、嵌套循环、运行隔离、排队取消/容量、活动取消释放名额、外部取消及迟到记录、终态只一次、预算/权限/超时、用量未知、来源覆盖、事件序号/缺口/大内容/过期。使用说明见 [runtime README](../../../../packages/runtime/README.md)。

## 未验项与后续接入

没有真实服务或付费调用，没有读取个人/环境 key。所有能力与适配均显式 test；未将任何确定性实现注册为生产能力。N02 的实际原语/投影 helper、N04 真实模型/网页适配、N05 环境/判定与浏览器联验由 G01/G02 组合验证；本节点不导入其模块。authorize 必须由应用固定 credential generation，路由/会话归属/幂等/SSE/真实内容引用仓库尚不在本节点范围。

全部验证为后台命令，没有 Computer Use、用户桌面键鼠、前台窗口激活或显示/输入/辅助设置修改。Owner 在此分支保留返修上下文；无未解决契约缺口。

## 2026-09-09 附录：N09 超时证据问题定位移交

本次 repair_base 为 `3bc5b66f2734c520d40ca2bb3fc686543e19d9fa`，原 node_base 不变。诊断资产 result commit：`f4d367b08ff1c1134551bc3b1e8831841aca8b36`。本附录为随后独立提交，没有产品源码修改。

以已接受的 runtime、N04 test adapter/受控传输、N05 collectCallEvidence 构造最小复现。model/tool/overall 三种 80 ms 超时两轮都 3/3 红，原样触发 `Call is not the finalized runtime record.`。已确认 runtime 固定的 incomplete 观察记录与 adapter 仓库的 sent→迟到 incomplete 状态不同，具体 completedAt/error/resultRef 不能按全字段相等处理；请求引用保持一致，迟到期间 runtime 报告不变。

Manager 已转 N05 修复不完整运行的证据收集语义：保留稳定身份/请求锚点、来源认证、终态不可变及迟到成功不能进入当前结果，不引入 N01 协议改动。本 N03 交付是定位完成，不声称缺陷已修复。关联 N04 safeFailure 将 RuntimeFault 超时误标 CANCELLED 已一并报告；不在 N03 跨改适配模块。

复现文件移到 `.test.ts.txt`，默认 check 不会注册失败用例。恢复命令、字段对照、红色日志与范围说明见 [timeout-repair/diagnosis.md](../../../work-products/v0.1-local-first-three/N03/timeout-repair/diagnosis.md)。N05 可恢复为正式回归测试。已移除临时 DEBUG 源码，staged whitespace 检查通过；未重复全套测试/浏览器。真实模型请求 0、费用 0，未读取个人/环境凭据，全部后台隔离操作。等待 Manager 将诊断资产交给 N05/N04。
