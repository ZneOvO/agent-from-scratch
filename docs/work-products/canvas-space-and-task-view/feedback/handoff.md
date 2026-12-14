# 单题评测与确认交接

分支 `codex/canvas-space-feedback`，起点 `3610b9ae3f8e0af8d2446b2c92d019c9d170922a`，独立工作树 `D:/CodexWorktrees/canvas-space-and-task-view/feedback`。交付限于前四关的工作台、结果呈现与测试。服务器签名、成绩、判题、题库、方法定义和第五关源码沿用原实现。

## 如何核验

- 点击运行并等候持久证据，只显示运行状态。点击“评测本次结果”后，工作台按本次动作、草稿修订和 scope，在读取最新 Run、编译、评测、刷新已保存判定及草稿保存的异步边界检查身份。只有响应和最新 Run 的判定相符、workspace / origin / level / 当前题或教学轮 / 方法 / 输入 / Run 均一致，才发布成功反馈。成绩读取与历史评测使用独立入口。
- `dialog[data-feedback-dialog][open]` 提供 `data-run-id` 和单次动作的 `data-evaluate-action`。`[data-task-key]` 为 layout 的当前题身份。公开题反馈显示服务器摘要、当前题、同方法进度和目录中下一道未通过题；当次从已选题之后查找并回绕。“留在画布”或 Esc 返回评测按钮；确认只选题，焦点回“查看任务”。整关只有一个综合窗口；重评已完成方法如实显示当前通过和本关状态，不再宣称新解锁。
- 成功回包到达期间若任务、设置、组件或入场教学打开，反馈等当前阅读结束，并再次检查身份。失效动作在重载、换题、换方法后不复现。证据缺失/身份不符有重读入口；服务器 failure 或 inconclusive 分别显示未通过或证据不足，并保留诊断。失败、被停止、运行中断和读取失败各由现有运行/证据状态区分。
- 第二关前三轮的反馈只打开真实问答设置。玩家亲手按“将本次真实问答加入历史并进入下一轮”，追加此已保存 Run 实际传输的 user/assistant 消息。第四关前两轮同样只打开原有保留作品操作；保留时图和布局逐值相等，第二轮从第一轮 Run 读取真实历史。最后教学轮方可通过反馈启动公开验收题。第四关最后一题仍进入第五关必读教学和既有 Session 工作区。

## 自验与反例

证据根目录 `D:/CodexTaskData/canvas-space-and-task-view/feedback`。所有浏览器都是独立的 headless Chromium，1440×900 为主要尺寸，通关画面另有 1366×768。工作区 ID `53a1f0b4-bc9f-4392-b24f-b79d01ca1461` 属于本地 test fixture。

| 证据（相对证据根目录） | 覆盖 |
| --- | --- |
| `verification/current-evaluation-trace.json`、`verification/playwright/current-evaluation-current-895fd-vances-once-on-confirmation/trace.zip` | 11 个带 scope、选题、Run、动作、进度及网络计数的检查点，对应完整 Playwright 回放。先做第二题；关闭、重复评测后双击确认，从 2→1 回绕，确认前后仍为 2 个运行 POST / 3 个评测 POST。 |
| `verification/{teaching,middle-wrap,complete,missing-evidence}.png` | 本轮教学通过、1/2 等待确认、2/2 综合反馈、缺失证据的主窗截图。中间题的 Run 为 `run-48b83d09-2cad-44d0-adc4-51ab1355cbec`。 |
| `verification/feedback-result.json`、同目录的 `terminal-before-durable.png`、`read-failure.png`、`start-unknown.png` | 终态先于证据、读取失败与恢复、启动不确定、修改输入、SSE workspace 身份与评测零增量。 |
| `feedback-retry.log`、`save-rollback-before-fix.zip` | 注入 IndexedDB 写入失败后原稿恢复。发现旧逻辑清空了 compilation 却没有重新检查同一图，修复后同一 Run 可主动重评；通过窗只在重试成功后展示。另复现双击确认的第二击落在背后的组件；工作台现拦截属于已关闭反馈的后续双击，避免误开组件。 |
| `course/` 和 `course-final.log` | 真实用户入口贯穿 L1–L4 所有教学轮、九道公开题、失败/重试、暂停、恢复旧版、跨方法和第五关继承/两份独立会话。`browser-journey.json` 与分阶段截图包含第四关两次保留动作前后的图及来源 Run。 |
| `early-final/browser-journey.json`、`early-final.log` | 前三关七道公开题，以及 L2 历史每次与相应 Run 的实际 user/assistant 消息逐项比较。 |
| `build.log`、`lint.log`、`typecheck.log`、`vitest.log` | Vite 构建、lint、类型检查、3 文件 24 项定向单测。签名的测试服务记录来自仓库既有 fixture；原始会话仅存在任务专属目录。 |

从空工作区到第五关的整条回放用时约 6 分钟。最后计数为 33 个本地模型替身请求、15 个本地网页替身请求和 2 次停止。第四关两次显式保留均指向第一轮 `run-e51873a6-9467-4547-b65a-c4f216c5c6fa`，两道公开题共用 `sha256:1b5b70cdaebac437a2524700d61f8820880d1fb08483cc4d39d9128c94d2e64d`。

专项的旧题回包用另一题真实的 HTTP 响应替换当前评测响应；另测已判定的回包到达前重载并换题。缺失证据通过隔离路由以真实 Run 配合空 evidence 触发。正常端到端流程经过真实服务编译、签名、持久化、读回和评测；模型/网页由本地 fixture 供给，外部模型、网页、DNS 均为零。服务通常在持久化前即拒绝不完整证据，inconclusive 文案另以协议分支单测覆盖。

## 复现

使用 Node 24.19.0、pnpm 11.19.0，在独立工作树将批准的 `toolchain/bin` 加入 PATH，指定任务专属 TEMP/TMP。每次完整课程、专项验证分别使用新的 `CANVAS_UI_DATA`。不要覆盖个人存档或复用一个正在运行的 fixture 的端口。

```powershell
pnpm.cmd install --offline --frozen-lockfile
pnpm.cmd lint
pnpm.cmd typecheck
pnpm.cmd exec vitest run apps/web/src/workspace/evaluation-feedback.test.ts apps/web/src/workspace/attempt-state.test.ts apps/web/src/workspace/canvas-output-limits.test.tsx
pnpm.cmd exec vite build
# 完整课程。Playwright 自动启动该端口的 fixture；端口此时须空闲。
$env:CANVAS_UI_PORT='5392'
$env:CANVAS_UI_ORIGIN='http://127.0.0.1:5392'
$env:CANVAS_UI_DATA='<任务目录>/fresh-course-store'
$env:CANVAS_LOOP_EVIDENCE='<任务目录>/course'
pnpm.cmd exec playwright test -c tests/integration/canvas-loop/playwright.config.ts
# 专项。一个 shell 启动 fixture，另一个 shell 使用相同 origin 运行 Playwright。
$env:CANVAS_UI_PORT='5393'
$env:CANVAS_UI_ORIGIN='http://127.0.0.1:5393'
$env:CANVAS_UI_DATA='<任务目录>/fresh-feedback-store'
pnpm.cmd exec tsx tests/integration/canvas-workbench/server.ts
# 客户端设置 N04_EVIDENCE 后再执行
pnpm.cmd exec playwright test -c tests/integration/workshop-guidance/playwright.config.ts --trace on current-evaluation.spec.ts feedback.spec.ts
```

历史脚本曾在第四关用两个 output，现使用唯一 output；第二轮的工具分支沿 append.next→current.enter 返回，无请求出口进入文本输出；第三轮再显式搭建 history.loop 的 repeat。保留步骤本身不改图。gate 应核对相关教学/录制文案对单 output、返回路径与反馈确认的描述。宿主窗口、完整 pnpm check、重新打包及 Windows ZIP 的正式门禁由 gate 负责。
