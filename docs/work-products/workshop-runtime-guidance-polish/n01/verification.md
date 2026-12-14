# n01 验证与失败尝试

所有命令工作目录均为 `D:/CodexWorktrees/workshop-runtime-guidance-polish/n01`，Node24.19.0、pnpm11.19.0。下文 `pnpm` 指 `C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/docs/execution/canvas-onboarding-refinement/toolchain/bin/pnpm.cmd`。外部模型/网页请求总计0；网络adapter均fixture，浏览器拦截非127.0.0.1请求。

## 基线生成

`BUDGET_BASELINE_SOURCE=D:/CodexWorktrees/workshop-runtime-guidance-polish/baseline-n01 BUDGET_BASELINE_OUTPUT=D:/CodexTaskData/workshop-runtime-guidance-polish/n01/baseline-v2 pnpm exec tsx --tsconfig D:/CodexWorktrees/workshop-runtime-guidance-polish/baseline-n01/tsconfig.json scripts/budget-baseline.mjs`：exit0。独立基线和节点离线 frozen安装均exit0。第一次尝试从只读旧任务树import缺zod，exit1，未写旧树；第二次baseline-v1在未注入submission service时失败SESSION_NOT_SAVED，exit1，原件保留；v2补齐测试origin服务成功。生成脚本校验HEAD=ca08e4b，基线tracked源码未改。早期命令结果来自工具执行记录，未生成独立stdout文件；`baseline-provenance.json`为成功生成的原始摘要。

## 已运行检查

| 命令/日志 | 真实结果 |
|---|---|
| `pnpm exec vitest run apps/server/tests/canvas-runs.test.ts apps/server/tests/canvas-durability.test.ts apps/server/tests/canvas-http.test.ts packages/authoring/tests/canvas-execution.test.ts packages/authoring/tests/session.test.ts tests/integration/level05-session-compilation.test.ts tests/integration/level05-submission.test.ts tests/integration/canvas-onboarding-gate/reward-compatibility.test.ts apps/web/src/workspace/canvas-output-limits.test.tsx --reporter=verbose` / affected-checks-01.log | exit0，9文件76测试 |
| `pnpm exec vitest run apps/web/tests/session-component-connections.test.tsx --reporter=verbose` / session-ui-01.log | exit0，3测试 |
| `pnpm exec vitest run tests/integration/level05-session-compilation.test.ts apps/web/src/editor/sharedcanvas/state.test.ts apps/web/src/editor/sharedcanvas/TeachingCanvas.test.tsx apps/web/src/workspace/canvas-store.test.ts apps/web/src/workspace/canvas-output-limits.test.tsx --reporter=verbose` / affected-checks-02.log | exit1，2失败33通过；fixture重试未更新fence、保留canvas布局断言多了新策略字段；已修 |
| `BUDGET_BASELINE_FIXTURE=…/baseline-v2 pnpm exec vitest run tests/integration/output-budget-compatibility.test.ts tests/integration/level05-session-compilation.test.ts apps/web/src/editor/sharedcanvas/state.test.ts apps/web/src/workspace/canvas-output-limits.test.tsx packages/levels/tests packages/contracts/tests/session.test.ts packages/contracts/tests/session-compilation.test.ts packages/runtime/tests/session.test.ts packages/integrations/tests/context-sizing.test.ts packages/integrations/tests/level05-context-sizing.test.ts tests/integration/canvas-loop/session-projection.test.ts --reporter=verbose` / affected-checks-03.log | exit1，13失败195通过；旧默认值固定断言以及fixture重试chainId；兼容全部5项、context测试均通过 |
| `pnpm exec vitest run packages/levels/tests/connection.test.ts packages/levels/tests/compose.test.ts packages/levels/tests/tools.test.ts packages/contracts/tests/session.test.ts tests/integration/level05-session-compilation.test.ts --reporter=verbose` / affected-checks-04.log | exit0，5文件91测试，前项失败已修 |
| `BUDGET_BASELINE_FIXTURE=…/baseline-v2 pnpm exec vitest run tests/integration/output-budget-compatibility.test.ts apps/web/src/workspace/component-details/ComponentDetails.test.tsx apps/web/tests/session-component-connections.test.tsx apps/web/src/editor/sharedcanvas/TeachingCanvas.test.tsx --reporter=verbose` / compatibility-final.log | exit1，1失败21通过；ComponentDetails旧草稿夹具错误使用现行共享limits，已改用legacy resolver |
| `BUDGET_BASELINE_FIXTURE=…/baseline-v2 BUDGET_COMPAT_EVIDENCE=…/canvas-and-legacy-evidence.json BUDGET_SESSION_EVIDENCE=…/session-current-evidence.json pnpm exec vitest run tests/integration/output-budget-compatibility.test.ts tests/integration/level05-session-compilation.test.ts apps/web/src/workspace/component-details/ComponentDetails.test.tsx --reporter=verbose` / compatibility-02.log | exit0，3文件20测试；原始wire与历史身份输出到D盘 |
| `pnpm exec tsc --noEmit` / typecheck-03.log | exit2，Testing Library getByRole不接受exact；已修 |
| 同上 / typecheck-04.log、typecheck-05.log | 均exit0 |
| `pnpm exec eslint <git diff的受影响ts/tsx/mjs及五个新增脚本/源码>` / lint-01.log、lint-02.log | 均exit0 |
| `node scripts/check-boundaries.mjs` / boundaries-01.log | exit0 |
| `pnpm build` / build-01.log、build-02.log、build-03.log | 均exit0，保留既有chunk体积警告 |
| `git diff --check`；`git diff --cached --quiet -- docs/plans/workshop-runtime-guidance-polish` | 均exit0 |

另有首次UI策略测试把缺字段与规范化后的legacy字符串做直接比较，1/14失败，修为按原文档策略比较；随后affected-checks-01通过。早期类型检查曾发现generic非Session请求误加policy和nullable节点，编译器拒绝，后续修正后通过。一次PowerShell测试文本替换数组展平导致错误字符替换，未执行该中间源，立刻从HEAD还原受影响测试后重新施加明确补丁；typecheck/lint及对应测试通过。一次只读Python默认gbk解码中文源失败，exit1，改显式UTF-8后完成；无产品副作用。

## 浏览器

fixture服务：`CANVAS_UI_PORT=5291 CANVAS_UI_DATA=…/browser-v1/canvas-store pnpm exec tsx tests/integration/canvas-workbench/server.ts`。该数据库是原fixture独立副本；端口经Manager分配。无可见浏览器窗口、无用户桌面输入。服务在所有验收后核对PID17564及n01 loader绝对路径再关闭，5291已释放。

运行命令：`BUDGET_BASELINE_FIXTURE=…/baseline-v2 BUDGET_BROWSER_OUTPUT=…/browser-vN/evidence node scripts/budget-browser.mjs`。每次目录独立，失败截图/JSON未覆盖。

| 尝试 | 结果 |
|---|---|
| browser-01.log / v1 | exit1，复制仅在旧隐藏inspector里；获Manager批准接既有动作到工具栏 |
| browser-02.log / v2 | exit0，四关15动作 |
| browser-03.log / v3 | exit1，L5重开等待超时，密集GET触发原限流 |
| browser-04.log / v4 | exit1，增加响应记录确认canvas/workspace 429；延长等待没有绕过限流 |
| browser-05.log / v5 | exit1，按8秒重开已正常进入旧L5；断言误写1模型，fixture实际2模型 |
| browser-06.log / v6 | exit0，22动作，15编译请求，103.209秒，264总GET，任意60秒最多156；零429、零外部请求，截图9张 |

V6 JSON含每次GET UTC时间/path、每动作完整graph/solution及策略值；`browser-summary.json`只提取紧凑可审读字段。V4没有逐请求时间，429时间仅由捕获截图/证据文件和动作阶段限定，不伪造精确时间戳。失败窗口UTC08:20:13–08:20:59，最后30秒为等待断言；V6 UTC08:24:27.368–08:26:10.577。

## 重放与边界

先从 `large-artifact-index.json` 核对原件SHA。历史测试只在临时目录复制原数据库和profile；不要对baseline-v2直接启动server或写入。默认普通vitest没有 `BUDGET_BASELINE_FIXTURE` 时跳过四项大型签名fixture测试，g01必须显式设置该变量重放，白名单测试始终运行。不要用新代码重新生成“旧”样本。

最终全量pnpm check、正式宿主、DPI/最低窗口、打包与交付旅程由g01；本节点未冒充完成这些验证。n01浏览器功能矩阵在build-02上运行，build-03是补齐L3限制文案后的最终编译产物。

## Manager抽图后的局部修正

请求能力标题改为独立块行，未改CSS。`pnpm build` / build-04.log exit0；`pnpm exec eslint apps/web/src/workspace/component-details/ComponentDetails.tsx scripts/budget-adoption-capture.mjs` / lint-visual.log exit0。同样BUDGET_BASELINE_FIXTURE与BUDGET_BROWSER_OUTPUT变量运行 `node scripts/budget-adoption-capture.mjs` / browser-visual-final.log exit0，UTC08:32:37.815，按钮底部y505.5、请求能力块顶部y505.5，独立行；外部/model/tool计数全0。脚本只补指定组件截图，未重跑22动作矩阵。复开的5291服务PID60028也按命令路径和监听端口核验关闭。

封存时完整 `git diff --cached --check` exit1：仅原始vitest日志EOF空行与Vite stdout的行末空格；保持真实日志，不修改证据字节。源码/脚本/测试/handoff范围 `git diff --cached --check -- apps packages scripts tests docs/handoffs` exit0。

## 撤销快照范围返修（首交付提交后）

Manager指出旧组件撤销会覆盖后来普通草稿编辑。添加反例后先在旧实现运行：

`pnpm exec vitest run apps/web/tests/session-component-connections.test.tsx -t 'older component transaction' --reporter=verbose` → `undo-guard-before.log`，exit1，1失败/3跳过。真实IndexedDB差异显示后续调用预算3被退回6、8192退回4096。

随后只在 `SessionWorkspace.save` 增加快照失效语句及原因注释；普通编辑入队前清空旧组件撤销，禁止整份旧Draft覆盖后续编辑。修复验证：

- `pnpm exec vitest run apps/web/tests/session-component-connections.test.tsx --reporter=verbose` → `undo-guard-after.log`，exit0，4/4；包括立即撤销、失败回滚、取消/重开与新反例。
- `pnpm exec eslint apps/web/src/levels/session/SessionWorkspace.tsx apps/web/tests/session-component-connections.test.tsx` → `undo-guard-lint.log`，exit0。
- `pnpm exec tsc --noEmit` → `undo-guard-typecheck.log`，exit0。
- 这两份源文件的 `git diff --check` exit0。无服务器/浏览器启动，无外部请求，无旧证据覆盖；仍由g01负责最终全量check。
