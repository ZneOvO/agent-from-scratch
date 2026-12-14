# n01 repair-01：停止与重连代次交接

修复起点 `c89c0d0df568aae75035997925009f50ad557d31`；节点固定 base 仍为 `3abe9b1ffcbad4cc9f0c4e4feab54a144f37709d`。本次只修改 session-controller 和真实 HTTP join 测试。原 n01 故障副本、截图、test signer、evidence-manifest.json 全部冻结，不改写其首次交付身份。本目录源摘要及日志仅对应本次返修。

输入是 n02 `claimed-trace.log` 中确证的请求序列：后继已经领取，重连将 generation 1 改成 2，回应尚未交给前端；stop 从本地旧 lease 读取 generation 1，服务端拒绝 409 SESSION_CONNECTION_STALE。旧/新代次消费 ACK 被边界门闩扣住，后继尚未 dispatch；这时停止必须能先于 ACK 完成，不能等待整个 recover/synchronize。

最小反例通过实际应用 HTTP 路由、真实 coordinator、运行器和持久存储；仅测试 adapter 和响应/ACK 门闩是可控测试来源。首次 RED 在原产品上返回准确的 409（red.log），没有改造任意坏状态。GREEN 断言只发一条 stop、generation 2、HTTP 200；在 ACK 释放前 stop 已返回，随后释放旧 ACK 也不会增加模型调用；最终 workspace idle、两份 report 签名落盘。补充相邻矩阵覆盖本地已知后继和本地仍持有前一个 Run 两种状态。

修复：登记独立的 reconnect flight，范围仅包含 HTTP 重连和权威 lease 的 CAS 接收。stop 立即记录意图，等待这段代次交接再读取 lease；不等待恢复/同步中的消费 ACK。`stopRequested` 在任何异步等待前置为 true；消费仍按原流程持久化，但确认前检查该意图，不再发送本控制器的新 ACK，避免恢复流程抢先授权后继 dispatch。已经在途的旧 ACK 不被当作撤销完成证明，仍由服务端停止与代次校验处理。该标记由下一次显式 start 重置，不修改消费/input 状态来假装撤回。已有清理、签名、保存、代次拒绝与工作区释放流程未变，未增加 DTO/存储迁移，没有后端或 n02 输入语义改动。

| previousLocalRun | 基线可达状态 | 最终结果 |
| --- | --- | --- |
| false | 本地已采用后继 gen1，旧 ACK 在途；新页 reconnect 返回前点击 stop | 通过；单 stop gen2/200，在 ACK 释放前完成；总 dispatch=1，后继=0 |
| true | 本地仍持有上一个 Run，远端已领取后继且等待消费确认 | 通过；CAS 采用后继 gen2；单 stop gen2/200，总 dispatch=1，后继=0 |

## 命令与日志

所有命令 cwd 为 `C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/real-player-n01`，每条 PowerShell 命令先设置：

```powershell
$env:PATH='C:\Users\23985\Documents\Codex\2026-10-11\new-chat\work\toolchain\node_modules\.bin;' + $env:PATH
```

- RED / GREEN：`pnpm exec vitest run apps/web/tests/session-http-join.test.ts -t 'stop during reconnect' --pool=threads`。red.log：1 failed / 24 skipped，exit 1，准确 SESSION_CONNECTION_STALE；green.log：1 passed / 24 skipped，exit 0。
- 相关回归：`pnpm exec vitest run apps/web/tests/session-control.test.ts apps/web/tests/session-http-join.test.ts tests/integration/level05-session-server.test.ts tests/integration/level05/archive-recovery.test.ts --pool=threads`。regression.log：85 passed，exit 0。加入前一个本地 Run 矩阵后 regression-final.log：4 files / 86 passed，exit 0，42.84 秒。
- `pnpm exec tsc --noEmit` 与 `pnpm exec eslint apps/web/src/workspace/session-controller.ts apps/web/tests/session-http-join.test.ts`：各自完整输出及退出码见 tsc.log / eslint.log。
- stdout/stderr 由 `2>&1 | Tee-Object` 完整保存，文件末行是独立取得的 `$LASTEXITCODE`，不把摘要当作原始日志。

本节点未启动 30905/30906 浏览器服务；独立 HTTP 回归用隔离 fixture。真实模型/网页调用为 0；反例模型总 dispatch=1（原 Run），后继 dispatch=0。没有重新制造 120 秒基线故障，没有读取凭据，没有使用 xhigh。n02 在集成补丁后复跑其原始浏览器反例与 course；g01 在最终集成版本复用原冻结存档并执行全量检查。本次不声称已在 n02 混合变更上完成浏览器验收。
