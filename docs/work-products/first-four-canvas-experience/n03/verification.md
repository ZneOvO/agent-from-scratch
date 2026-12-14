# n03 自验

状态：节点范围 **PASS**。全部外部模型/网页由 fake wire 提供，真实用量 **0模型 / 0课程网页 / 0辅助DNS HTTP**。没有读取真实凭据、没有浏览器/桌面键鼠操作、没有 pnpm check/build/真实官网验收。后者由 g01 对最终整合包完成。

环境：Node **24.19.0**；所有 pnpm 命令显式使用 `pnpm dlx pnpm@11.19.0`；Windows PowerShell；工作树 `C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/first-four-canvas-n03`。固定原始 base `359576e3e1ace1e6aa66b497d24ae291615a806f`；Manager送入 n02 输入计量修复 `324ada986c12f7282b7a4c5b77518989b02a31d7`（source `78f7d596764394ea6f2b76ffc91e6d7b5ad92115`）。n03没有改共享runtime文件或提高任何限制。

## 检查命令与实际结果

- 受影响集合命令见 [affected-tests.log](affected-tests.log)：`pnpm dlx pnpm@11.19.0 exec vitest run apps/server/tests packages/evaluation/tests packages/levels/tests packages/integrations/tests tests/integration/g01/application.test.ts tests/integration/level04/backend.test.ts tests/integration/level05/production-authentication.test.ts tests/integration/level05/production-ledger-gate.test.ts tests/integration/level05/http-budget-gate.test.ts tests/integration/level05/archive-recovery.test.ts`。其中32文件410测试通过；新增 canvas-runs 文件因添加证据 capture 时重复 import join 导致 parse 失败。该失败如实保留。
- 修正重复 import，并修复Manager指出的dead-PID guard并发恢复窗口后，`pnpm dlx pnpm@11.19.0 exec vitest run apps/server/tests/canvas-runs.test.ts apps/server/tests/real-call-budget.test.ts`：**2文件12测试全通过**，[targeted-final.log](targeted-final.log)。其中包括全部8个canvas-run用例及4个账本用例。
- 因预算文件3个原用例在上述两次执行中重复，最终受影响覆盖为 **33文件419个唯一测试全部通过**（31文件407个其他测试 + 最终2文件12个测试）。没有把初轮parse失败伪称为一次全绿命令。
- 将retention证据大小从SQLite文本字符数改为实际UTF-8 blob字节后，定向重跑 `pnpm dlx pnpm@11.19.0 exec vitest run apps/server/tests/canvas-durability.test.ts -t 'keeps more than 50'`：**1通过/17明确跳过**，[retention-final.log](retention-final.log)。其余durability用例已在受影响集合通过，不扩大重跑。
- `pnpm dlx pnpm@11.19.0 exec tsc --noEmit`：通过，[typecheck.log](typecheck.log)。
- 受影响TS源/测试的显式 ESLint 命令：通过，[lint.log](lint.log)。
- `git -c core.longpaths=true diff --check`：通过；README尾空行已修正。无package/lock/React/原生UI改动。

## 充分证据

| 不变量 | 实际证据 |
|---|---|
| 九题正例、N/N各差一题不得通关 | witnesses/positive-*.json；2/3/2/2同方法累积，只有最后一题产生completion |
| 九题反例与零调用评测 | witnesses/negative-*.json；空输出、写错目标/数值、实际读取错误URL、正确JSON的静态展开均失败；before/after评测计数相同 |
| 当前方法、切题、布局、失败重试 | canvas-runs测试：语义变化独立进度、恢复旧方法自己的分数、latest不串题、布局不改hash、后续失败不抹已过题、失败题新Run可再通过 |
| 真实机制与实际来源 | L2断开history路径失败；L3调用ID/URL/transport原始内容关联；L4假tool_call_id、缺transport、静态链反例失败，实际user repeat+内部backedge+append状态被后续模型消费才成功 |
| completed未评测，真正进程终止后恢复 | child fixture `tests/fixtures/canvas-crash-child.ts` 在after-complete-commit、before-ack、after-ack执行 **process.exit(77)**，不是同进程替换对象；新Node进程重开SQLite后仍能评同一Run，0新增调用，见crash-*.json |
| pending崩溃不重发 | before/after-reserve、before/after-evidence、before-complete-commit子进程终止；新进程为interrupted，相同启动键不再调用 |
| accepted/N/N/布局原子 | before/after-evaluate-commit进程终止：要么1/2无completion，要么2/2且完整布局；并发重试只有一个判定和completion |
| auth失败不修复调用 | missing/wrong key、foreign workspace、test数据库复制到real、改方法/输入/题组版本、篡改/缺payload，均拒绝且0新增调用 |
| 磁盘错误/容量 | before-evidence模拟SQLITE_FULL不报completed，drain失败；原未评测证据仍可重启评测 |
| retention隔离 | [retention.json](witnesses/retention.json)：**53**个完整Run、**17,732,759 bytes**，超过50条/5MiB，原Run仍可恢复评测，零新调用 |
| 完整长正文/三页闭环 | [long-three-page-capacity.json](witnesses/long-three-page-capacity.json)：每页45,000字fixture正文，可信round1→round2无裁剪，三页3模型/3工具、2个实际回边，最大body **145,516 bytes**；2000/197632/512KiB边界保留 |
| 生产宿主计账开关 | unchanged LocalService.cs实际启动owned Node子进程，确认AGENT_LEARNING_REAL_CALL_LEDGER继承、production/3210；无窗口/端口/用户输入操作；fixture不宣称最终WebView2验证 |
| 持久真实预算hook | 每跳先append+fsync，拒绝0dispatch，48/24、dns单列、错误/未结算预留跨重启保留、非官方目标拒绝、异常账本不重置、结果审计不含header/body/secret |
| 并发dead-owner恢复 | [budget-concurrent-recovery.json](witnesses/budget-concurrent-recovery.json)：2个真实子进程均读同一旧dead owner后barrier放行，只有1 owner，另一个fail-closed，原账本不变且保留预留 |
| 原有应用与L5 | 原evaluation/levels/integrations、G01真实loopback HTTP、L4 backend、L5认证/permit/body预算/归档恢复均通过；L5仍原5次4过 |

可直接阅读 [persistent-run-demo.json](witnesses/persistent-run-demo.json) 查看API形态、完整I/O、公开receipt作用域及单题进度。它是显式fixture，不是生产真实通关。证据不含receiptKey/任何dummy模型secret/Authorization头；相关字符串扫描无匹配。

## 待下游验收

n05消费exact连接预选与宿主恢复；恢复成功后GET `/session`的credentials[]获取generation，零探测。n06/n07消费可信teaching、available、逐题进度、lastPassed及实际I/O；L4→L5取last-passed.execution中的验证投影适配。g01执行最终整合ZIP、实际WebView2关闭/重启、官方DeepSeek教学与9题、5个官方页完整容量、真实Run重启同次评测以及最终pnpm check。上述未由n03冒称通过。

guard正常dead-PID恢复已串行化；若恢复本身在极小窗口崩溃留下损坏guard/recovery companion，会明确fail-closed保留账本，由g01检查无owner后处理该独立guard，不能删/重置ledger。该保守失败是避免预算双写，不触发模型升档或隐式重发。
