# 内存运行内核

服务器进程创建一个 `createRuntimeService()`（`MemoryRuntimeService`），将其作为共享的 `RuntimeService` 注入环境/任务运行服务。模块仅导入共享 contracts 和 Node crypto，不依赖关卡、判定器、模型供应商或 N02 产品能力。

```ts
import { createRuntimeService } from './packages/runtime/src/index';

const runtime = createRuntimeService();
const started = runtime.start(preparedRun, dependencies);
if (started.ok) {
  const report = await runtime.wait(started.value.runId);
}
```

`PreparedRun` 来自受信任后端编译。内核在 start 检查 schema/版本、能力注册、基本图引用与输出可用性证明存在；支配关系和证明正确性由编译器负责。公共 HTTP 入口不得直接接受客户端 Program。每次 start 都复制固定输入和绑定，每个 Agent 实例和节点激活独立分配 ID。配置、输入和 state 读取返回独立副本；只有校验成功的 `StepResult` 能在终态检查后同步提交 stateChanges 和输出。

运行出口以注册的声明及 Program 控制边为准；有对应边继续，无对应边完成。内核不识别 `finish` 等产品能力名。当前路径只读取仍有效的已提交输出；回边开启区域下一迭代并移除区域内旧输出、重置子区域迭代，区域外支配输出保留。显式 state 可跨轮持有累积数据。

`start` 同步返回 queued 句柄，执行在 microtask 中开始。每会话至多一个预留/活动位置和两个排队位置，进程至多两个活动位置。队列中的其他会话可使用空闲位置，不被当前会话队首阻塞。容量不足返回可重试 `RUN_CAPACITY` 诊断，不调能力/适配器。

`cancel` 幂等地立即锁定 cancelled 报告、传播 AbortSignal 并释放调度位置。`wait` 等待逻辑终态，不等待忽略中止的外部实现真正结束；已发送的外部动作可能无法撤回，不自动重发。迟到调用记录留在旧运行事件中，不能改已定稿报告、状态、预算或控制流。`wait` 的可选 signal 只停止该观察者等待。`interrupt` 用于主机中断；`cancelSession` 用于应用会话撤销/过期，应用另负责资源清理和凭据撤销。

所有能力持有同一运行预算来源和取消来源下的激活句柄。授权按固定 bindingId/kind 在每次调用前检查，应用注入的 authorize 闭包必须固定 credential generation。授权、参数、绑定能力/上下文/输出上限检查后预留模型或工具次数，再同步调用适配器；次数表示已获准的适配器调用预留，适配器内部未发网络的拒绝不能伪造真实发送记录。已发送调用不因停止退还预算。步骤按节点激活计，整次时长从 running 开始，排队时间不占执行时长；contextCodePoints 记录已检查消息 content 合计的峰值。输入与 system/user 字符限制按 Unicode code points；token 用量来自服务，任何缺失的调用用量都使总量保持 unknown/null。

整次时长、步骤或调用预算耗尽时直接锁定 failed，能力捕获异常不能绕过硬限制。网络/协议/供应商/平台/环境异常产生 interrupted；配置/方案/能力/限额产生 failed。`RuntimeFault` 可携带结构化 Diagnostic，其他适配错误可带 `diagnostic` 属性；普通 Error 来源记 platform，不猜供应商状态。可恢复结果由能力显式返回声明出口，内核不从异常猜出口；ModelResponse 的 complete/incomplete 和 ToolResult 的 success/error 保持原语返回语义，最终判定由评测核验证据。

`observe(runId, afterSeq)` 给出单调 seq、唯一 eventId、身份与激活来源。`nextSeq` 是本次已到达的最后序号，可直接存为下次 afterSeq；被移出窗口时给明确 gap，读取不会重放外部请求。默认展示缓冲最多 10 MiB，大于 64 KiB 的事件 payload 替换为 `contentRef`，完整脱敏 JSON 独立保留，`getContent(runId, contentId)` 可读。它与报告/事件一起在终态后 30 分钟删除；读取、启动和定时器均触发过期检查。HTTP/SSE 层须先检查会话归属，内核不是会话授权路由。

`EventJournal` 独立支持未知展示事件的原版本和类型，不会把它当成可执行 Program。原始事件数据先通过注入 redactor，再进入缓冲或内容库；redactor 抛错/输出敏感字段时关闭该内容展示。能力的 `emit` 用于诊断，调度生命周期、预算与可信调用事件由运行内核和受控适配入口产生。可信调用身份与 origin 由运行时固定的 adapter 重写，不接受能力注入的调用证据。真实 request/result 引用内容由适配器证据仓库负责；运行时大内容库只管理自身展示 payload。

针对性验证：`pnpm exec vitest run packages/runtime`。所有能力/适配均在 `tests/fixtures.ts` 明确标为 test，仅使用可控 Promise 和虚拟时间，不发网络，不读取凭据。`RuntimeOptions` 提供缩小队列/保留和时间注入的测试边界，默认值始终是公开平台配置。
