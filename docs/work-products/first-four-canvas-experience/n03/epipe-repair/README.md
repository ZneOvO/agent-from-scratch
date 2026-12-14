# n03 — g01 EPIPE 定向修复

施工基点为已验收的 `8f5ad43a5ae9889ae77e871a7cfe5b9468b16930`，分支 `codex/first-four-canvas-n03`，原始 base `359576e3e1ace1e6aa66b497d24ae291615a806f` 保留。此次只修改预算恢复测试、子进程 fixture 与本节点证据/交接，没有生产代码变更。

## 原因与修复

g01 的全检查虽然 87 文件、929 条测试断言全部通过，仍因 `real-call-budget.test.ts:64:95` 的未处理 `write EPIPE` 退出 1。原测试在收到两个 JSON 回复后，按 `!child.killed && child.exitCode === null` 向两个 contender 广播 `release`。拒绝恢复的进程回复后立即退出；操作系统已关闭其管道时，父进程可能尚未处理退出事件，`exitCode` 仍是 `null`。这个值不能证明进程仍在等待输入。

父进程现在只向 `opened: true` 的唯一 winner 写入 release，并等待写回调，再结束其 stdin。子进程和三个标准流的错误持续收集到 `close`，最后严格断言为空；stderr 为空、两个进程均以 code 0 / signal null 关闭也成为断言。没有按错误码忽略 EPIPE 或其他错误。JSON 解析失败、spawn 错误、未回复就退出和回复超时都进入失败路径；回复 Promise 从创建时就有拒绝观察者，避免等待 stale-owner 屏障期间产生未处理拒绝。清理会销毁输入流、终止仍存活的 fixture 并等待 `close`。

fixture 在公布 winner 前安装 release/EOF/error 监听，并等待 stdout 写回调。只有获取预算时的异常会输出 `opened: false`；获取后输入/关闭预算的异常会使子进程非零退出，由父测试检出。

新增 `exit-before-parent-event` 变体：两个 contender 仍先读取同一个旧 guard。拒绝者回复后等待文件屏障；父进程拿到全部回复后同步放行它，在最多 5 秒内通过 `process.kill(pid, 0)` 的 ESRCH 确认真实 OS 进程已退出，同时暂不让父进程的 exit/close 回调运行，断言 `exitCode === null`、`killed === false`。旧广播在这个确定窗口稳定触发真实 `write EPIPE`。修复后的 winner 单独握手通过。该同步等待只用于强制回归时序，不改生产恢复机制。

两种时序都保留同时观察 stale guard、唯一 winner、失败原因属于 `REAL_LEDGER_RECOVERY_BUSY` / `REAL_LEDGER_ALREADY_OWNED`、原账本逐字节不变、重开 usage 为 `{model: 1, webpage: 0, dns: 0}` 的断言。这里的 model 1 是临时账本的 fixture 预留，没有真实外发。

## 验证

所有命令在 n03 工作树运行；Node `v24.19.0`，每条 pnpm 命令均显式使用 `pnpm dlx pnpm@11.19.0`。

| 证据 | 命令/场景 | 结果 |
| --- | --- | --- |
| [上游全检查摘录](upstream-full-check-excerpt.log) | g01 原始全检查；本节点只读取现成日志 | 87 文件 / 929 测试断言通过，1 unhandled EPIPE，退出 1 |
| [原版独立复现](baseline-targeted.log) | `pnpm dlx pnpm@11.19.0 exec vitest run apps/server/tests/real-call-budget.test.ts -t 'linearizes two dead-owner recovery processes'`，修改前 | 1 测试断言通过 / 3 skip，1 unhandled EPIPE，退出 1 |
| [确定性旧广播反例](deterministic-before-fix.log) | `pnpm dlx pnpm@11.19.0 exec vitest run apps/server/tests/real-call-budget.test.ts -t 'exit-before-parent-event'`，fixture/错误收集已加入，仍保留旧广播 | 1 测试失败 / 4 skip；错误数组含真实 `write EPIPE`，退出 1；未处理错误为 0 |
| [目标文件最终检查](targeted-tests.log) | `pnpm dlx pnpm@11.19.0 exec vitest run apps/server/tests/real-call-budget.test.ts` | 5/5 通过，退出 0，未处理错误为 0 |
| [恢复时序重复检查](recovery-stress.log) | 10 次顺序运行 recovery-only 命令，每次包含两种时序 | 每轮 2/2 通过 / 3 skip，共 20 次成功执行，10 次命令均退出 0 |
| [类型检查](typecheck.log) | `pnpm dlx pnpm@11.19.0 exec tsc --noEmit` | 退出 0 |
| [改动文件 ESLint](changed-eslint.log) | `pnpm dlx pnpm@11.19.0 exec eslint apps/server/tests/real-call-budget.test.ts tests/fixtures/canvas-budget-recovery-child.ts` | 退出 0 |
| [diff 检查](diff-check.log) | `git diff --check` 与提交前 staged diff 检查 | 退出 0 |

5 条是本文件的唯一测试数；重复检查的 20 次执行不累计成新测试。没有重跑全量 `pnpm check`。全检查及其原始失败证据仍由 g01 独占。

两种时序的独立见证在 [正常退出](witnesses/budget-concurrent-recovery.json) 和 [OS 已退出但父事件未派发](witnesses/budget-concurrent-recovery-exit-before-parent-event.json)。后者显示实际 loser、winner、两个 code 0 关闭、零生命周期错误、账本字节与 usage 保留。

## 诊断尝试记录

[首版强制夹具](fixture-initial-attempt.log) 在等待 stdin close 的方案中没有完成回复，发生超时及未处理拒绝；这不是原 EPIPE 的有效反例，也不是通过证据。[直接关闭 fd 0 的方案](fixture-closed-input-no-repro.log) 在 Windows 上没有重现，不能证明修复。这两个尝试已经被真实 OS 退出屏障替代，日志保留以说明证据边界。

[首次 staged diff 检查](diff-check-initial.log) 仅发现 6 份原始输出日志末尾的多余空行，退出 2；提交前只去掉日志 EOF 的空行、保留一个末尾换行，测试文本和结果不变。最终 worktree/staged 检查均通过，见 `diff-check.log`。

## 调用与范围

真实模型 **0**、真实课程网页 **0**、辅助 DNS/HTTP **0**。所有预算数据仅使用安全清理的 `canvas-n03-*` 临时目录；没有读写全局任务 ledger、读取真实凭据、绑定 3210 端口或更改 Manager 状态。原有 LocalService 继承测试的 fixture 仅启动写文件后退出的 Node 子进程，不监听端口。没有 merge、push、master 修改或模型升档/子委派。
