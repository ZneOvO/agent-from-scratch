# n01-restore-fix 命令和退出码

工作目录始终为 `D:/CodexWorktrees/workshop-runtime-guidance-polish/n01-restore-fix`。下文 pnpm 是 `C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/docs/execution/canvas-onboarding-refinement/toolchain/bin/pnpm.cmd`（11.19.0，Node24.19.0）。大证据根 D=`D:/CodexTaskData/workshop-runtime-guidance-polish/n01-restore-fix`。不启动端口、浏览器或真实外部 transport。

| 日志 | 实际命令及环境 | 真实退出码/结果 |
| --- | --- | --- |
| install.log | `pnpm install --offline --frozen-lockfile` | 0 |
| red.log | `CANVAS_RESTORE_EVIDENCE_ROOT=$D/red`；`pnpm exec vitest run apps/server/tests/canvas-last-passed.test.ts -t 'restores rebuilt edge IDs'`；原产品逻辑 | 1；1 failed/15 skipped，原EVIDENCE_MISSING409 |
| green-v1.log | `CANVAS_RESTORE_EVIDENCE_ROOT=$D/green-v1`；`pnpm exec vitest run apps/server/tests/canvas-last-passed.test.ts` | 0；17tests |
| green-v2.log | `CANVAS_RESTORE_EVIDENCE_ROOT=$D/green-v2`；同命令，补两种完整合法但错误关联的Run和匹配source先出现反例 | 0；19tests |
| compatibility.log | `BUDGET_BASELINE_FIXTURE=D:/CodexTaskData/workshop-runtime-guidance-polish/n01/baseline-v2`，`BUDGET_COMPAT_EVIDENCE=$D/legacy-compatibility.json`；`pnpm exec vitest run tests/integration/output-budget-compatibility.test.ts apps/server/tests/canvas-runs.test.ts` | 0；2files/13tests |
| typecheck.log | `pnpm exec tsc --noEmit` | 0 |
| lint.log | `pnpm exec eslint apps/server/src/canvas/service.ts apps/server/tests/canvas-last-passed.test.ts` | 0 |
| n04-source.log | `pnpm exec tsx docs/work-products/workshop-runtime-guidance-polish/n01-restore-fix/verify-source.ts` | 0；真实原Run恢复成功，逻辑rows无变化，零fixture调用 |
| source-lint.log | `pnpm exec eslint docs/work-products/workshop-runtime-guidance-polish/n01-restore-fix/verify-source.ts` | 0 |

原 red 失败是预期产品缺陷，未覆盖日志。red 后修正新测试尚未执行到的字段访问（Program.agents，不存在 Program.solution）和 CanvasFault.status 断言；没有借此改正例或放松断言。green-v1 后新增负例再运行最终19tests。初次只读 `rg --files -g AGENTS.md` 因无文件返回1，不是测试失败。无其他失败验证命令。

源数据复制：Manager确认原n04服务停止后，以 PowerShell `Get-ChildItem -LiteralPath $sourceRoot -Recurse -File`/`Get-FileHash` 构建摘要；整个目录 `Copy-Item -Recurse` 到新的 `$D/n04-source`，逐项核副本hash并再次核源hash；再复制归档目录到 `$D/n04-working-copy`。此命令EXIT0。未单独盲拷贝活动SQLite文件。source-index.json保存了完整源路径与三文件摘要；working-copy打开时可能checkpoint，归档未打开，详见handoff。

`verify-source.ts` 固定只访问这一个工作副本，不读取源数据库。验证六表runs/judgments/accepted/completions/last_passed/teaching全部rows的摘要；close后再次断言相等。只读操作不重签、不重跑、不评测。输出 `$D/n04-actual-source.json` 记录原接受Run与选中材料。

封存时重新核 source-index 中源/归档均一致；用 n01 已提交 large-artifact-index 的 baseline-v2 条目逐个核原签名基线；各文件path/bytes/SHA256写入 artifact-sha256.json。任何新文件只在返修树与专用D根。旧树和Manager管理state/events未写。
