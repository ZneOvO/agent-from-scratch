# 可恢复的原始工具输出

以下 stdout 是从 Owner 本轮 exec / write_stdin 工具结果复制的**摘录**，不是完整终端转储。省略了重复 NO_COLOR/FORCE_COLOR 环境警告；不补写不可恢复的早期 stdout。独立退出码记录见 `execution-results.json`。Manager 已接受这一范围，不为补日志重跑通过的测试。

## 基线真实超时和归档丢响应

exec session 76709，先 `-g CALL_TIMEOUT` 成功后才执行 `-g lost-response`，最终工具 exit_code=0。

```text
  ok 1 docs\work-products\real-player-remediation-2026-10-11\n01\replay\browser.spec.ts:97:1 › baseline actual CALL_TIMEOUT then reconnect and refresh freezes legacy fault (2.6m)

  1 passed (3.2m)

Running 1 test using 1 worker

  ok 1 docs\work-products\real-player-remediation-2026-10-11\n01\replay\browser.spec.ts:118:1 › archive lost-response baseline fault or candidate same-profile upgrade (45.7s)

  1 passed (53.0s)
```

## 候选复用两份最终旧副本

exec session 86725，`-g candidate`，最终工具 exit_code=0。

```text
Running 2 tests using 1 worker

  ok 1 docs\work-products\real-player-remediation-2026-10-11\n01\replay\browser.spec.ts:118:1 › archive lost-response baseline fault or candidate same-profile upgrade (55.7s)
  ok 2 docs\work-products\real-player-remediation-2026-10-11\n01\replay\browser.spec.ts:150:1 › candidate timeout old profile upgrades with preserved results and no replay (53.9s)

  2 passed (2.1m)
```

## 顶栏修正复核与既有 recovery

exec session 43865，先候选 `-g lost-response` 成功后才执行既有 course recovery，最终工具 exit_code=0。

```text
Running 1 test using 1 worker

  ok 1 docs\work-products\real-player-remediation-2026-10-11\n01\replay\browser.spec.ts:118:1 › archive lost-response baseline fault or candidate same-profile upgrade (54.6s)

  1 passed (1.0m)

Running 1 test using 1 worker

open fifth
HTTP FAILURE http://127.0.0.1:30905/api/v1/session 401 {"protocolVersion":"1.0.0","error":{"code":"SESSION_EXPIRED","diagnostics":[{"code":"SESSION_EXPIRED","message":"会话已失效，请建立新会话并重新绑定凭据。","source":"configuration","severity":"error","path":[],"retryable":false}],"requestId":null}}
  ok 1 tests\integration\level05\e2e\course.spec.ts:174:1 › actual browser recovery, global lease, stopped queue and write-only save retry (39.2s)

  1 passed (54.3s)
```

中间服务重启过程的 401/404 是该测试的预期失效场景，上段只保留一条 401 原始行；完整行为断言在既有测试中。

## 检查输出

session 64296：最后顶栏修正后的 `pnpm exec tsc --noEmit` 和 `pnpm exec eslint apps/web/src/WorkspaceApp.tsx docs/work-products/real-player-remediation-2026-10-11/n01/replay` 均没有 stdout/stderr；之后 inspect-evidence.py 的 stdout 原样如下，工具最终 exit_code=0。

```text
{"files": 39, "profiles": 10, "realModelDispatches": 0, "realToolDispatches": 0, "allProfilesCredentialFree": true}
```

完整浏览器回归后的 manifest 自验（session 71605）stdout：

```text
{"files": 55, "profiles": 10, "realModelDispatches": 0, "realToolDispatches": 0, "allProfilesCredentialFree": true}
```

该计数是加入本 logs 目录前的记录；后来新增日志使文件计数改变，不影响 10 份 profile 或保护表结果。

Get-NetTCPConnection 的 Listen 查询没有输出：30905/30906 已释放。暂存 diff check 曾发现 replay/browser.spec.ts 末尾多余空行，修正后 exit 0 才提交；仅格式变化，没有补跑产品测试。

## 早期输出缺口

83 项定向 Vitest、后补 signer.issue 拒绝 1 项、冻结安装与完整 C 删除链的早期 stdout 未另存文件，当前可恢复上下文只保留工具执行结果摘要。`execution-results.json` 明确标成 result-summary，不冒充完整 stdout；测试命令、退出码、数量与时间据原工具结果记录。g01 后续仍运行全量 check。
