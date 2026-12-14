# n01 自验与复用记录

基线产品：`74d94bfb650c5fed8e2bb2d1db8919d80d8a6657`；候选节点起点：`3abe9b1ffcbad4cc9f0c4e4feab54a144f37709d`。候选实现是本记录同一提交的 8 个产品/测试文件，准确摘要在 `evidence-manifest.json`。全部试验为 **test origin**，真实模型 dispatch=0、真实网页工具 dispatch=0；没有读取真实凭据。浏览器是 headless Edge、独立 context，未操作用户桌面。

## 检查命令与结果

命令均在 n01 工作树执行；依赖冻结安装另在 Manager 提供的只读产品基线工作树执行一次。PowerShell 每条命令前置：

```powershell
$env:PATH='C:\Users\23985\Documents\Codex\2026-10-11\new-chat\work\toolchain\node_modules\.bin;' + $env:PATH
```

| 命令 / 检查 | 结果 |
| --- | --- |
| `pnpm install --frozen-lockfile`（两工作树，Node 24.19.0 / pnpm 11.19.0） | exit 0；未改根依赖、engine 或 .npmrc |
| `pnpm exec vitest run apps/web/tests/session-control.test.ts apps/web/tests/session-http-join.test.ts tests/integration/level05-session-server.test.ts tests/integration/level05/archive-recovery.test.ts --pool=threads` | 83/83，exit 0，42.52 秒；含新增竞争、签名失败屏障、删除残留、完整 body 超时、重复 stop、drain 恢复 |
| `pnpm exec vitest run apps/web/tests/session-http-join.test.ts -t rejected --pool=threads` | 后补真实 signer.issue 拒绝测试 1/1，23 skipped，exit 0，4.36 秒；受影响测试共 84 项 |
| `pnpm exec tsc --noEmit` | exit 0 |
| 受影响源、测试、replay 的 `pnpm exec eslint`；`git diff --check` | exit 0；最后顶栏一行修正后 tsc / eslint 再次 exit 0 |
| 自有 Playwright：完整 C 生命周期基线 | 1/1，exit 0，约 1.3 分钟 |
| 自有 Playwright：实际 CALL_TIMEOUT 基线 | 1/1，exit 0，3.2 分钟（含服务退出）；实际单调用限制 120 秒，没有缩短产品超时 |
| 自有 Playwright：删除后丢响应基线 | 1/1，exit 0，53.0 秒 |
| 自有 Playwright：两项候选原样副本复用 | 2/2，exit 0，2.1 分钟；归档 55.7 秒，超时 53.9 秒 |
| 顶栏过期诊断修正后的 archive 候选复用 | 1/1，exit 0，1.0 分钟；包含恢复成功后顶栏没有 SESSION_REQUEST_TIMEOUT 断言 |
| `LEVEL05_EVIDENCE_DIR=docs/work-products/real-player-remediation-2026-10-11/n01/existing-browser` 下 `pnpm exec playwright test --config tests/integration/level05/e2e/playwright.config.ts tests/integration/level05/e2e/course.spec.ts -g recovery` | 1/1，exit 0，54.3 秒（测试 39.2 秒）；同 Run 重连、双标签锁、持久保存失败只重写、暂停输入、手动继续、停止、服务重启与 signer 变化全部通过；账本 initial=0 / final=4，保存重试和 stop dispatch=0 |

最初 3 个稳定反例在未修改产品上为红：查询后终态重连抛 SESSION_RUN_ENDED；终态认证异常后提前 idle；删除后仍留内存 run/observedRun 与持久 startRequest。候选变绿。第一次 Vitest forks 导入耗时较长，换 threads 后稳定；不是产品卡死。g01 负责全量 `pnpm check` 和真实模型验收。

## 故障来源与保留

`browser/baseline-ab-passed-*` 记录 A/B 已正式通过；第四关完成夹具与公开第五轮参考图是明确的测试前置，A/B 输入、工具、报告、签名、评分由真实产品 HTTP 路径运行 test adapter 产生。随后 C 创建、排队、刷新暂停、重绑、编辑继续、完成、改名、取消删除、确认删除、关页重开、切 A/B、刷新与第一关全部走正常 UI。

确认删除必须等弹窗关闭且 agentSessions 数量为 2。`baseline-after-delete` 的已释放 lease 仍有指向 C 的 startRequest，说明旧引用由旧版实际操作产生；但这一未注入链最终能恢复编辑，**没有复现原报告的持续重连**。该快照第一次旁路权威采集未带 Origin，状态文件如出现 403 是采集请求被同源门禁拒绝，不是产品恢复失败；后续故障及候选快照使用正确 Origin 并断言权威请求为 200。

LOGIC-03：基线从 A/B 已通过状态启动独立超时任务，第一次模型调用和一次工具成功，第二次模型调用实际等待到 CALL_TIMEOUT，adapter 清理刻意保持阻塞。点击恢复得到 SESSION_RUN_ENDED，刷新仍 unknown；释放 adapter 后服务端 active=null，但旧版 lease 和全局锁仍保留。`baseline-timeout-cleanup-settled-storage.json.gz` 是候选的原样输入。候选通过正常“建立新会话”恢复同一 origin/workspace，签名材料不变；清理旧 lease 后暂停，保护表全部摘要不变，恢复 dispatch=0。正常重绑后显式启动一项新任务 dispatch=1，能回第四关/第一关继续编辑。

LOGIC-05 受控路径：从**已确认落盘删除 C** 的基线副本重新打开，真实 archive restore/complete 请求由 `route.fetch()` 送到服务端完成（200），只在 HTTP 返回边界扣留首响应。18 秒后基线持续 reconnecting、恢复按钮 disabled，冻结 `baseline-archive-fault-storage.json.gz`。候选读取这份原样副本，在同样边界下 15 秒后明确 unknown，保持锁并显示“重新查询会话状态”；正常点击后恢复 paused。重试 commandId、请求摘要稳定；所有模型/工具恢复 dispatch=0，A/B 与正式成绩及原始数据保留。**此受控触发路径已复现/修复；原报告是否同因未证实。**

状态 JSON 含平台 session、workspace、agentSession、run、fence、connection generation、controller 显示状态、远端活动权、runtime report 与 dispatch ledger。`candidate-*-network/upgrade.json` 含 source gzip 摘要和保护表逐表摘要（含 sessionRuns、消费、输入、证据、blob、提交、正式快照、progress）；`evidence-manifest.json` 含文件字节摘要与各存储表行数。只清理租约/活动引用，不清库、不修改已完成任务数据。

manifest 额外核对 sessionHeads：所有原报告保留、其他 head 字段一致。超时恢复将基线 sessionRuns 已落盘的失败报告补入 head（该会话报告 2→3），没有制造新报告或重发调用；归档路径 head 完全一致。截图复核发现初版顶栏复制过期恢复错误，最后改为仅使用控制器的恢复诊断，成功时顶部与 Session 同步清除错误。

摘要同时记录试验时原始文件字节及文本 LF 规范化摘要；Git core.autocrlf 可能改变新 checkout 的文本换行，跨工作树可核验 lfSha256/sourceLfHashes。gzip、图片、原始存档摘要不受换行转换影响。

## g01 最小复用操作

保留 `browser/baseline-archive-fault-storage.json.gz`、`browser/baseline-timeout-cleanup-settled-storage.json.gz` 与 `test-signer/`，加 `replay/` 即可直接做候选升级验收。origin 必须是 `http://127.0.0.1:30905`、API 端口 30906。test signer 是本节点生成的测试认证私钥，不能用于生产。

在已集成候选源码的工作树根目录运行：

```powershell
$env:PATH='C:\Users\23985\Documents\Codex\2026-10-11\new-chat\work\toolchain\node_modules\.bin;' + $env:PATH
$env:N01_PRODUCT_ROOT=(Get-Location).Path
$env:N01_CANDIDATE='1'
pnpm exec playwright test --config docs/work-products/real-player-remediation-2026-10-11/n01/replay/playwright.config.ts -g candidate
```

脚本读取 gzip 到独立 context，正常建立新平台会话，不清除旧 IndexedDB；第二项开始前重启测试服务以隔离先前平台 principal，保留同一测试 signer。自动比较 11 张保护表并检查零重放，最后的显式新任务单独记账。此操作无需再等待 120 秒制造基线故障。

如确需完整重造基线，置 `N01_PRODUCT_ROOT` 为精确基线工作树、移除 `N01_CANDIDATE`，按 `-g 'full completed'`、`-g CALL_TIMEOUT`、`-g lost-response` 分三次调用同 config。产品基线源码无需任何修改；驱动和输出均留在 n01 工作树。每次测试服务从测试 signer 恢复，前两份状态分别作为后续输入。

权限矩阵、兼容接口与各状态可行动命令见 n01 handoff。没有消费条件 xhigh 升档；没有修改 Manager 状态。
