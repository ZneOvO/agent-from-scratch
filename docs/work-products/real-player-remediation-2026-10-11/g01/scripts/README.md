# 本轮门禁驱动

所有命令从 g01 工作树执行，使用批准的 Node/pnpm 工具链。普通浏览器 headless，PERF 使用独立 Windows desktop；不要与 PERF 并跑重型浏览器。

- `browsers.ps1`：八个受影响正式配置的串行首轮，不因一个配置失败丢弃后续独立覆盖。
- `browsers-followup.ps1`：定向 n07、L4、L5 非零 restart offset、生产兼容、零调用 helper、旧故障副本。失败已保留，修正后的单项命令另见 logs，不能把此脚本早期 exit 1 当最终通过。
- `retained1080.ps1`：先保留本轮 course 的预交付 profile/signer，再复用已提交 n02 原 profile/signer，正式配置只读验证 A/B 普通/全屏四视图、一次 Tab 和旧记录逐字哈希，零派发。
- `final-checks.ps1`：生产过期恢复单项、三个输出路径修正的 unit 文件、最终 lint/typecheck。
- `perf.ps1`：新 `g01-final` label，代表/更大样本各 minimal/integrity；`node .../perf-check.mjs` 验证硬指标和导出 SHA。隔离 runner 保留 30 秒外部 PID watchdog。
- `production-preflight.mjs`：30925 生产构建、独立空 profile，只有自动平台会话 POST；读取注册课程、检查空配置，零模型/工具/凭据读取。

## 收费路径防护

`real-course.mjs` 默认禁用。收费执行前必须已通过零调用预检/helper，且源码已提交冻结。通过 `node node_modules/tsx/dist/cli.mjs <driver> --enable-real` 运行，一份固定的 `g01/real/cumulative-ledger.jsonl`，已有文件即拒绝再次完整运行；没有复用旧任务 runner/ledger。

手动 starts（Run、Evaluation、Session Run）和同 Session 后继消费 ACK 前，`ledger.mjs` 将原 Run 上限预留 fsync 到磁盘。Evaluation 只有一个 case；未授权的 `/evaluations/:id/resume` 在网络发送前明确拒绝。同 Session 后继验证 workspace、Session、chain、已提交 follow-up 和权威服务器 Run 身份，最大两个 Run。其他未知/额外 starts 拒绝。

只有完整权威终态、精确 Run 清单、每条 call 的唯一身份/起止/来源，且 model/tool call 清单数与权威 budget 一致，才结算未用预留。取消、失败和已启动调用均计数；失联/unknown 全额冻结，不用空 calls 退款。实际 model/tool 各调用最终展开为独立账本记录，usage 和费用缺失时记 unknown。`ledger-check.mjs` 的离线反例不触发真实请求。

失败保留本轮 profile 和 ledger，不自动重新开始。完整带认证 cookie 的 profile 只在 ignored `test-results/g01-real-private`；提交的 profile 去除 cookies，业务 IndexedDB 保留。指定 API key 只在进程内桥接绑定请求，证据写入前检查不得包含该 secret。

## 故障升级复用

`replay/browser.spec.ts -g candidate` 必须设置 `N01_CANDIDATE=1` 和当前 `N01_PRODUCT_ROOT`；其 baseline 生成函数仅保留作为原驱动来源，g01 不执行。输入仍为 n01 已提交的 timeout-cleanup-settled 与 archive-fault 两份 gzip。公开 test signer 复制到 ignored `test-results/g01-upgrade-signer`。origin 固定 30905/API30906；无清库、无 workspace 替换，恢复阶段调用增量为零。

`continue-legacy.ts` 在已恢复的同一 profile 中通过公开界面配置第一关、键盘接线第四关并显式启动新任务，单列 test 派发；逐 object-store key → 原记录 SHA 验证旧 A/B、来源和成绩保持，新合法记录可以追加。

## 明确的 L4 suffix 恢复

首次真实链已完成 L1–L3（6 model / 1 tool），在 L4 首次 dispatch 前因未打开模块面板而停止。`--resume-l4-selector` 仅接受这一固定 34 行账本 tail、六份原权威 report、完整 call/终态/budget 与精确 6/1 累计；成功、unknown、缺报告、损坏、重复恢复均拒绝。原账本字节不动，只追加恢复原因和新源码提交。恢复同一受控 profile/workspace，继续 L4/L5，不回放前三关，不计为第二次全流程或额外 Session 修复链。

`real-l4-selector-preflight.mjs` 在原 profile 的独立副本中拒绝所有 POST，只检查当前公开 L4 入口与真实键盘接线，原 private profile 不写回。`ledger-resume-check.mjs` 验证前缀字节保持、累计预算与全部拒绝边界。生产续行命令仍需显式 `--enable-real --resume-l4-selector`，不能用于其他失败。

第一次 suffix 在新浏览器内尚未重新绑定，因此公开 UI 返回“请填写 API key。”，仍无 L4 请求。`--resume-l4-rebind` 仅接受保存的精确 37 行 tail 与同样完整 6/1 对账；复用已保存的三条线，公开重绑后继续。第三次解除锁及任何 provider/unknown/success 恢复均拒绝。`real-l4-rebind-preflight.mjs` 只允许一次绑定 API，全部 dispatch 路径阻断，读回六个真实终态报告验证仍为 6/1。

## 唯一明确的 Session 修复链 1

`--repair-l5-b-round2` 仅接受已冻结74行tail。原B round2被门禁因本地GET429而公开停止，已权威核实 cancelled / 1个incomplete模型call / 0工具；完整原证据仍保留。恢复先逐原report/call/终态核对并append取消调用和未用额度结算，累计从保守19/9变为实际14/5。仅B round2重新显式启动一个新的同Session链（派发前fsync修复链计数1），不重复L1–L4或L5 A。后续正常round3–5沿原计划。未知/其他failure/重复恢复不能使用该入口；修复链总上限2，第三条拒绝。

Session观察改为本地已持久终态，再读取权威报告；不重复每500ms向本地API查Run。GET429只对同一只读请求按服务Retry-After（1–60秒）等待一次、最多2次GET，独立记录，无provider重试或服务限额修改。最终UI与gate GET计数分开记录，无法从旧失败补造精确请求分摊。正常旧archive restore/reconnect须经签名/持久化屏障，不能靠隐藏按钮绕过。
