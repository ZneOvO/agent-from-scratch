# n05 handoff · LOGIC-02 / UX-05

计划：real-player-remediation-2026-10-11 v1.1.0，APPROVED。节点完成，2026-10-11。

- 工作树：`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/real-player-n05`
- 分支：`codex/real-player-remediation-n05`
- 固定输入：`3abe9b1ffcbad4cc9f0c4e4feab54a144f37709d`
- 实现提交：`5382dfe42dfa55be854f7d2fdec81adcf2786c02`
- 本交接和证据另作紧随其后的文档提交；集成时两提交都需要。
- 证据目录：[n05 work products](../../../work-products/real-player-remediation-2026-10-11/n05/)

## 实际修复

**LOGIC-02**：原 stop 仅更新 attempt 后 detach observer，留下 running report、旧耗时、active=true 和等待停止提示。现在取消响应确认清理后，自动读取终态事件尾部，保存最终 run summary，把同一个权威 report 投射到 attempt、observation、日志计时、顶部提示、节点活动和按钮状态。无需手动查询续接。新 start 清除旧观察，避免下一次准备阶段带上上次取消的日志状态。

启动 pending 的 preparing/pending 屏障保留。停止失败或恢复前停止未确认时保持 busy 和固定图，保留可再次停止的操作。恢复只在 stop 确认后解除锁。observer 在迟到 getRun / getContent 返回后先检查 generation，再保存 summary，防止旧 running 报告把已取消记录改回活动状态。

**UX-05**：LoopEditor 先按端口 kind、scope 可编辑范围和注册定义识别合法源；源点击始终选择/改选，目标点击才调用 connect。错误旁显示当前源、直接改选说明和取消入口。错误后直接点击另一源会清除原错误，选源、同源重选、改源均不调用 onChange；只有合法 connect 写入真实 solution。沿用 Enter/Space、Esc、只读、方向/类型/重复连接检查，第四/五关使用同一实现。

## 经 Manager 协调的写集扩展

Manager 在执行消息中明确授权 n05 最小修改 `apps/server/src/application.ts` 的 legacy cancelRun/cancelEvaluation 与 dispatch drain 对接，并通知 n01 避免该文件。没有修改其他禁止写文件、根依赖、评分规则或存档/schema。

服务端原 runtime cancelled 和 evaluation incomplete 都早于适配器清理。现在取消 HTTP 响应等待相应 runner/evaluation settled，以及对应 `prepare()` 适配器组的 drain。保留原平台 session/workspace 的 legacyAfterDrain 释放策略，取消等待不扩大成同平台 session 所有运行的等待。

曾用 principal 范围等待的首轮实现被现有 HTTP 队列测试捕获：先取消排队 Run 却等待另一活动 Run，导致后续队列额外 dispatch（2 vs 1）。已改为 preparation 范围，现有队列/容量测试通过。相关失败保留在 `cancel-http-tests.log`，最终修复以 `targeted-tests.log` 的 43/43 为准。

## 复现和验证证据

| 验收 | 证据与结果 |
| --- | --- |
| 原始停止矛盾 | `baseline-red.log`：attempt.cancelled，而 observation.running、elapsedMs 为旧值；精确反例在修复前失败 |
| 原始无法改源 | 同一 RED 日志：类型错误后改选 execute.results，aria-pressed 仍 false |
| 第三轮权威停止 | `frontend.test.ts` 新测试断言 attempt.report 与 observation.report 相等、active=false、projectRun terminal/已停止、activities={}、runningBefore=null、busy=false、saved summary cancelled |
| 慢清理 | 可控 test adapter 保持模型 dispatch pending；服务端 Run 已 cancelled 时 stop Promise 仍未完成、busy=true、再 start 不增调用；释放 adapter 才允许返回与解锁 |
| 停止失败/恢复 | 模拟一次丢失取消响应，restore 保持锁和可行动中文提示；显式 stop 重试后确认终态再解锁 |
| 迟到身份隔离 | 旧 getRun 的 running 响应延迟到 stop+新 start 后才返回；新 observation/runId/active/busy 不变，旧 summary 仍 cancelled，只有2个 attempts，无重复历史；2次 test model、1次 test tool |
| pending start / restore | 既有 late tool、pending handle、start-save、旧 content-finally 与恢复 CAS 测试全部保留并通过 |
| 第四关正式页面 | `browser-course/stopped-state.json`、`stopped-state-1920.png`；第三轮取消后顶部和日志已停止、停止按钮0个、节点活动0个、运行按钮可用；随后正常重试、通关测试快照、恢复和刷新通过 |
| 错误后直接改源 | 正式课程先 call.text → append.messages 产生类型错误，直接 messages.messages → append.messages 成功；独立 editor 键盘重选与同源重选期间 JSON 不变 |
| 第五关共用 | `SessionKernelEditor.test.tsx` 验证 session.load.history 改源后只提交1条合法命令；浏览器第五关夹具改选响应并连接保存端口，命令计数0→1，活动只读时不增加 |
| 键盘/只读/窄屏 | `editor-e2e.log` 8/8，Enter/Space/Esc、重复/方向/类型错误、替换、隐藏端口、390/420/1440 视口、480局部容器继续通过 |

记录的第三轮取消 Run：`run-7a1cbd32-d233-4795-9097-a26265e91779`，cancelled，134 ms，test model/tool=1/0。截图显示0.1秒。浏览器 fixture 的累计7/5计数还包含 seed 与此前测试，不是该取消 Run 的调用数。

## 命令与退出码

所有 pnpm 命令先设置：

```powershell
$env:PATH='C:\Users\23985\Documents\Codex\2026-10-11\new-chat\work\toolchain\node_modules\.bin;' + $env:PATH
```

实际 Node 24.19.0、pnpm 11.19.0。未改 engines、.npmrc、lockfile。

| 命令 | 退出码 / 结果 |
| --- | --- |
| `node --version` / `pnpm --version` | 0，24.19.0 / 11.19.0 |
| `pnpm install --frozen-lockfile` | 0 |
| `pnpm exec vitest run tests/integration/level04/frontend.test.ts apps/web/src/editor/loop/editor-state.test.tsx -t 'confirmed round-three\|switches directly' --pool=threads --maxWorkers=1`（修复前） | 1，2个预期反例失败，`baseline-red.log` |
| `pnpm exec vitest run tests/integration/level04/frontend.test.ts apps/web/tests/run-presentation.test.ts apps/web/src/editor/loop/editor-state.test.tsx apps/web/src/editor/session/SessionKernelEditor.test.tsx tests/integration/g01/application.test.ts --pool=threads --maxWorkers=1` | 0，5文件43测试通过，`targeted-tests.log` |
| `pnpm exec vite build` | 0，`web-build.log`；仅已有大小提示 |
| `pnpm exec playwright test --config tests/integration/level04/e2e/playwright.config.ts` | 0，3/3，`course-e2e.log` |
| `pnpm exec playwright test --config apps/web/src/editor/loop/e2e/playwright.config.ts` | 0，8/8，`editor-e2e.log` |
| `pnpm exec eslint` 后附本提交9个 TS/TSX 文件的精确路径 | 0，`affected-lint.log` |
| `pnpm exec tsc --noEmit` | 0，`typecheck.log` |
| `git diff --check` | 0 |

浏览器证据重定向：`LEVEL04_EVIDENCE_DIR=docs/work-products/real-player-remediation-2026-10-11/n05/browser-course`；`LOOP_EDITOR_EVIDENCE_DIR=docs/work-products/real-player-remediation-2026-10-11/n05/browser-editor`。两套既有配置都是 Chromium(msedge channel) headless，使用隔离 context，未抢焦点或使用桌面输入。

首轮默认 forks 的 Vitest 在导入阶段很慢（RUN 后长时间无结果），与 Manager/n01确认后改用 threads/maxWorkers=1，反例稳定约5.5秒完成。未把该环境现象认作业务死锁。课程前两轮测试驱动失败分别为 Node APIRequest 缺少同源标头，以及新增取消尝试使“重新读取评测”出现2个按钮；已改为浏览器同源 fetch 和选择最后一次评测，失败日志保留。首轮 lint 提示 throw 需要 cause，已修正并通过。

## 下游必须保持的接口

1. ObservationView 无字段变更。`trace.runId` 与 `report.runId` 必须一致；确认终态必须同时保持 `active=false`、最终 report/budget、已停止 message，不能用缓存初始 report 替换。n06 的 Markdown 阅读层不能改变该投射。
2. `busy` 是停止/清理和保存屏障，不能因为 runtime status 已 cancelled 或 observer detach 就清掉。HTTP cancel 返回才表示本路径已完成相应 cleanup/drain；GET Run 的终态本身仍不是清理确认。
3. observer generation 和 controller epoch/viewEpoch 负责迟到隔离；旧异步响应既不能覆盖当前画面，也不能回写旧 run 的 running summary。
4. LoopEditorState 和 solution 格式不变，源改选只写 presentation。SessionKernelEditor 继续复用 LoopEditor，不建立第二套接线状态机。

## 调用、风险与后续门禁

- 本节点真实模型请求 **0**，真实网页工具请求 **0**。未读取凭据文件。所有模拟来源显式 test，未把测试通关当真实通关。
- 未执行全仓 `pnpm check` 或前五关真实复验；唯一 g01 门禁仍需执行。新的服务端取消完成语义影响共享 legacy endpoints，已跑受影响 HTTP assembly 全文件，最终合并后由 g01 再完成全量检查。
- 如果外部适配器一直不清理，停止将继续等待而不提前解锁；网络请求失败保留锁并允许显式停止重试。没有 sleep 后假定成功、清库、重播或放宽评分。
- Markdown、长内容布局和全局CSS未修改，交给 n06。截图中的英文 runtime 原始诊断未改动；状态标签与操作反馈已中文一致。
