# apps/web：界面

本文描述 `browser-only` 分支上的代码。[纯网页版迁移](../../docs/plans/browser-only/implementation-plan.md)做到了阶段 4：第 1–5 关已经能只靠浏览器运行（页面里的[本地后端](src/local-backend/README.md)），网页版另有不需要 API key 的演示（`src/demo/`）；桌面版和默认的开发方式仍然用本地 Node 后端（[apps/server](../server/README.md)）。术语见 [CONTEXT.md](../../CONTEXT.md)。

## 它做什么

- React 19 + Vite 的单页应用。入口是 `index.html` → `src/main.tsx` → `WorkspaceApp`。
- 学习者在这里做三件事：在画布工作台上搭第 1–4 关的方案；在第五关编辑 Agent 内核，并在会话页里和它对话；读教学页。
- 界面组件不调用模型、不执行工具、不判分，这些都在后端。后端有两个：页面里的本地后端（`src/local-backend/`，第 1–5 关），和 Node 后端（`apps/server`）。用哪个见下面“怎么连后端”。
- 除了 `src/local-backend/`，界面只导入 `packages/levels`、`authoring`、`capabilities` 和 `integrations/src/model-presets.ts`。`src/local-backend/` 另外导入 `runtime`、`evaluation`、`environments` 和 `integrations`。
- 用本地后端时，第 1–4 关的运行记录和成绩存在浏览器的 IndexedDB；用 Node 后端时存在后端。画布草稿、第五关的会话存档和通关记录、阅读进度一直存在浏览器的 IndexedDB。

## 目录

`src` 下的一级目录和文件：

| 位置 | 内容 |
| --- | --- |
| `main.tsx` | 入口：按 Vite 的模式决定用哪个后端，`createBrowserWorkspace()` 装配服务，渲染 `WorkspaceApp` |
| `local-backend/` | 页面里的本地后端和浏览器版桥接，见 [local-backend/README.md](src/local-backend/README.md) |
| `demo/` | 演示（体验模式），只在网页版里有，见下面“演示” |
| `WorkspaceApp.tsx` | 应用外壳：建立平台会话、读课程目录、课程导航、按关卡挂载工作台或第五关页面、挂教学页 |
| `workspace/` | 画布工作台 `CanvasWorkbench.tsx` 和它的面板（`RunSettings`、`ResultRail`、`TaskReader`、`EvaluationFeedback`、`component-details/`）；画布请求 `canvas-api.ts`、画布草稿 `canvas-store.ts`、运行进度 `canvas-runtime-observer.ts`；第五关的 `session-controller.ts`、`session-store.ts`、`session-lease.ts`、`session-recovery.ts`；通用存储 `store.ts`、密钥过滤 `privacy.ts` |
| `editor/sharedcanvas/` | 画布组件 `TeachingCanvas`（基于 `@xyflow/react`）：节点外观、端口中文名（`visual-model.ts`）、连线、手势、布局 |
| `editor/loop/`、`editor/session/` | 第五关的内核编辑器：`SessionKernelEditor` 里面用 `LoopEditor` |
| `levels/session/` | 第五关页面 `SessionWorkspace`（四个标签：`lesson`、`kernel`、`sessions`、`delivery`）、任务卡、输入列表、连接、各轮文案 `round-copy.ts` |
| `levels/course.tsx` | `initializeCourseDraft`，由 `main.tsx` 传入。现在只在打开第五关时被调用，而它只处理第一、三关的草稿，所以实际不改任何东西 |
| `tutorials/` | 教学页，见 [tutorials/README.md](src/tutorials/README.md) |
| `credentials/` | 模型连接：`connection-controller.ts`（连接控制器）、`use-document-connections.ts`、`connection-metadata.ts`、`files.ts`（凭据文件与 `CredentialSession`） |
| `components/` | 连接面板 `CanvasCredentialPanel`、模型回复与内容阅读（`ModelReply`、`ReadContent`）、顶栏 `WorkspaceLayout`、`CompletionReward` |
| `desktop/bridge.ts` | 桌面桥接接口，见下节 |
| `api/` | `client.ts`、`session-client.ts`、`workspace-identity.ts`、`session-feedback.ts`（第五关报错的提示文字） |
| `ui/` | `HelpTip`（问号说明）、`help-text.ts`（说明文字集中处）、`Icon`、`BarPortal`、`dev-info.ts`（“显示开发信息”开关） |
| `styles/tokens.css`、`workshop-tokens.css`、`style.css` | 设计令牌、旧变量名到令牌的别名、全局样式 |

`src` 之外还有一个 `phase0/` 目录：纯网页版阶段 0 的技术验证页面，用 `corepack pnpm phase0` 单独启动，不进入正式构建。见 [phase0/README.md](phase0/README.md)。

**没有被挂载的旧界面代码**（从 `main.tsx` 沿 import 走不到；不算测试和 harness）：

- `levels/loop-controller.ts`：旧的第四关控制器，只有 `tests/integration/level04/frontend.test.ts` 导入。
- `levels/modules.ts`、`credentials/validation.ts`：只被上面这条链和测试用到。
- `levels/compose.tsx`、`levels/tools.tsx`、`components/EventContent.tsx`、`workspace/run-presentation.ts`：没有源码导入，只有测试或历史验收脚本提到。
- `index.ts`：对外导出汇总，仓库里没有文件导入它。`components/TeachingMarkdown.tsx`、`editor/adapter.ts`、`workspace/autosave.ts` 只经它导出（`autosave.ts` 另有 `tests/store.test.ts` 在用）。
- `levels/loop-state.ts`、`levels/loop-evidence.ts`：现行代码只有 `workspace/store.ts` 用到其中一个类型（`LoopAttempt`），其余逻辑只服务 `loop-controller.ts`。
- `editor/sharedcanvas/persistence.ts`（`createCanvasDraftStore`）：只有 harness 和测试在用。

## 怎么连后端

所有请求都是相对路径 `/api/v1/...`，带 `credentials: 'same-origin'`。谁来回答，由 `main.tsx` 在启动时决定：

- **Node 后端**（默认）：请求由 Vite 代理到 `127.0.0.1:3000`（根目录 `vite.config.ts`），或者由后端自己提供页面。`corepack pnpm dev`、`corepack pnpm build`、桌面版、各个测试服务都是这样。
- **本地后端**（Vite 的 web 模式，`corepack pnpm dev:web`）：`installLocalBackend()` 替换全局 `fetch`，同源的 `/api/v1` 请求交给页面里的本地后端，其余请求原样放行。有第 1–5 关。

共四条请求路径，两种后端下都不用改：

| 路径 | 文件 | 用在哪 | 能否注入传输层 |
| --- | --- | --- | --- |
| `HttpApiClient` | `api/client.ts` | 平台会话、课程与关卡目录、运行事件流、内容读取 | 能。`createBrowserWorkspace({ api })` 可以整体替换 |
| `canvasApi` / `canvasRequest` | `workspace/canvas-api.ts` | 第 1–4 关画布：题目、编译、运行、评测、进度、上次通过的方案 | 不能，直接调用全局 `fetch` |
| `HttpSessionApiClient` | `api/session-client.ts` | 第五关会话的 30 个接口 | 构造函数接受，但调用处都用默认值 |
| `canvasConnectionApi` | `credentials/connection-controller.ts` | 模型连接的 5 个接口，外加读工作区 ID | 同上 |

- **`HttpApiClient` 里只有旧界面在用的方法**：`getTeaching`、`getHint`、`compile`、`startRun`、`startEvaluation`、`resumeEvaluation`、`cancelEvaluation`、`bindCredential`、`revokeCredential`。
- **运行进度**：
  - 第 1–4 关用 `fetch` 读 SSE（`GET /runs/:runId/events?afterSeq=`）。断线后最多重连 3 次，间隔 1、2、3 秒。
  - 第五关每 5 秒轮询一次并发心跳（`session-controller.ts` 的 `observe()`）。SSE（`.../events`）每来一批事件只是提前触发一次同样的轮询。运行详情另经 `RunObserver`（`workspace/observer.ts`）读 `GET /runs/:runId`、事件流和内容。
- **工作区 ID**：
  - 浏览器本地 ID：`IndexedWorkspace` 第一次打开时生成，存在 `workspaceIdentity` 表，经请求头 `x-agent-workspace-id` 发出。第五关用它。
  - 画布 ID：`GET /canvas/workspace` 返回。画布草稿的键、连接目标、阅读进度的键都用它。用本地后端时它就是浏览器本地 ID，两个合成了一个；用 Node 后端时由桌面外壳分配。
- **桌面桥接**（`desktop/bridge.ts`）：接口只有一个，实现有两个。WebView2 里（`window.chrome.webview`）是桌面外壳的实现，由 `createDesktopBridge()` 创建。用本地后端时是浏览器版（`local-backend/browser-bridge.ts`），经 `WorkspaceServices.bridge` 传入。两者都没有时是 `undefined`。它负责：
  - 记住的连接：列出、保存、恢复、删除。浏览器版存在 IndexedDB 里，没有加密；
  - 凭据文件：导入（选文件、确认、取消、记住、释放）和导出。浏览器版的导出是下载一个文件；
  - 关窗前保存：`registerFlush`，等草稿、第五关存档和阅读进度写完；
  - 窗口是否可见：教学媒体和画布动效用它决定是否播放；
  - `openExternal`、`writeClipboard`：已定义，界面没有调用。

## 本地存储

| 数据库 | 版本 | 表 | 谁在用 |
| --- | --- | --- | --- |
| `agent-learning-workspace-v2` | 3 | 14 张通用表：`drafts`、`draftConflicts`、`legacyDrafts`、`completionSnapshots`、`progress`、`conversationRevisions`、`conversationHeads`、`teachingVisits`、`runs`、`events`、`reportSummaries`、`evaluationViews`、`credentialFileHandles`、`loopAttempts`；13 张第五关的表：`workspaceIdentity`、`agentSessions`、`sessionHeads`、`sessionGroups`、`sessionInputs`、`sessionConsumptions`、`sessionEvidence`、`sessionBlobs`、`sessionCheckpoints`、`sessionCommands`、`sessionRuns`、`sessionSubmissions`、`workspaceLeases` | `workspace/store.ts`、`session-store.ts`（表名在 `STORAGE_TABLES`、`session-db.ts` 的 `SESSION_TABLES`） |
| `agent-learning-workbench-v2` | 1 | `drafts`，键是 `画布工作区ID/关卡ID` | `workspace/canvas-store.ts` |
| `agent-learning-tutorial-progress-v1` | 1 | `progress` | `tutorials/progress-store.ts` |
| `agent-learning-canvas-v2` | 1 | `drafts` | 只有 harness 用（`editor/sharedcanvas/persistence.ts`） |
| `agent-learning-canvas-runs-v1-<来源>-<工作区ID>` | 1 | `metadata`、`runs`、`judgments`、`accepted`、`completions`、`lastPassed`、`teaching` | 本地后端：第 1–4 关的运行记录、成绩和通关记录（`local-backend/store.ts`） |
| `agent-learning-connections-v1` | 1 | `connections` | 本地后端：勾选“记住”的模型连接，含明文 key（`local-backend/browser-bridge.ts`） |

- `IndexedWorkspace` 类的默认库名是 `agent-learning-workspace`，正式入口传的是带 `-v2` 的名字。
- `localStorage` 只放界面偏好：选中的关卡、选中的会话、画布紧凑视图、开发信息开关、已关闭的提示、上次的服务实例标识。
- 跨标签页通知用 `BroadcastChannel`：草稿变更（`<库名>:drafts`）和第五关租约（`<库名>:session-lease`）。

## 样式与用语

- 颜色、字号、圆角、阴影、动效都取自 `src/styles/tokens.css`。规则见[视觉与交互规范](../../docs/plans/ui-refresh-b/visual-spec.md)。
- **CSS 和 TSX 里不写死色值。** 除 `tokens.css` 和 harness 页面外，现在的 `src` 里没有十六进制色值或 `rgb()`。
- `workshop-tokens.css` 把旧的 `--workshop-*` 变量指向令牌。新代码直接用令牌。
- 学习者看到的文字遵守[学习体验规范](../../docs/plans/learner-experience/standards.md)：一个概念一个名字、问号说明集中在 `ui/help-text.ts`、组件 id 和原始 JSON 收在“显示开发信息”开关后面。

## 运行与测试

- **只开前端**：`corepack pnpm dev:web`（`vite --mode web`），打开 `http://127.0.0.1:5173`。用本地后端，能做第 1–5 关，要填自己的 API key。第 1–3 关在真实浏览器里用真实模型通关过（2026-12-14）；第四、五关只用测试验证过。第三、四关要先有 `public/webpage-library/`（见下面“纯网页版迁移”）。
- **前端加 Node 后端**：`corepack pnpm dev`，同时启动前端（`http://127.0.0.1:5173`）和后端（3000 端口）。这样启动的页面用 Node 后端。
- **用 Node 后端时，普通浏览器里进不去关卡**：画布工作区身份只在后端以 `--launcher` 启动时由桌面外壳传入。没有它，`/canvas/*` 接口返回 `WORKSPACE_SCOPE` 或 `DESKTOP_WORKSPACE_REQUIRED`。按代码，`WorkspaceApp` 启动时先请求 `/canvas/workspace`，这一步失败后课程目录也不会加载。
- **在浏览器里预览五关（Node 后端加测试替身）**：`node node_modules/tsx/dist/cli.mjs tests/integration/level05/e2e/server.ts`，打开 `http://127.0.0.1:30905`。前四关已通关，模型和网页由本地替身应答。
- **单元测试**：`corepack pnpm exec vitest run apps/web`。测试在 `apps/web/tests/` 和 `src` 里的 `*.test.ts(x)`。`src/tutorials/catalog/catalog.test.ts` 现在加载失败，原因见 [catalog/README.md](src/tutorials/catalog/README.md)。
- **harness 目录**：单独打开某个组件的页面，加上驱动它的脚本。正式入口不导入它们。
  - `src/editor/sharedcanvas/harness/`（画布）、`src/editor/loop/harness/`、`src/editor/session/harness/`（内核编辑器）、`src/workspace/component-details/harness/`（组件详情）、`src/tutorials/harness/`（教学页播放器）；
  - `src/tutorials/catalog/` 下的 `harness.tsx`、`reading-harness.tsx`、`reading.html`，以及 `apps/web/tutorial-content.html`（正式教学内容）；
  - `src/editor/loop/e2e/`、`src/editor/session/e2e/`：对着 harness 页面跑的 Playwright 用例；
  - `tests/connection-native/`（要由桌面外壳启动）、`tests/native/`（探测真实浏览器的文件访问）：不在 vitest 里跑的验证脚本。

## 演示

没有 API key 也能看第 1–5 关怎么跑。做法记在[实施计划](../../docs/plans/browser-only/implementation-plan.md) 9.11 节，是默认做法，项目负责人还没有逐条确认。

- **入口**：网页版里，连接面板和课程导航有“没有 API key？先看演示”，每关顶栏有“看演示”。都是普通链接，打开同一个页面加 `?demo`（或 `?demo=<关卡 id>`）。“退出演示”回到不带 `?demo` 的地址。默认模式里没有这些入口。
- **和学习时的区别只有三处**：模型的回复来自回放脚本；数据另存一份；成绩记成 `test`，不算通关，不解锁。工具、预检、判分、存档都照常执行。
- **文件**（`src/demo/`）：

| 文件 | 内容 |
| --- | --- |
| `entry.ts` | 地址怎么认（`demoRequest`）、进出演示的链接（`demoEntry`）、演示用的存储名字（`DEMO_STORAGE`）、给界面组件用的 `DemoContext` |
| `start.tsx` | `createDemoRuntime()`：装上带回放的本地后端和演示自己的存储；`DemoApp`：先显示准备进度，准备好以后渲染平时的 `WorkspaceApp` |
| `director.ts` | `seedDemo()`：用参考方案把第 1–4 关的练习和正式题各跑一遍（18 次运行），写草稿，把入场教学标成读过，绑占位连接。跑过的不重跑，看演示的人改过的草稿不覆盖 |
| `graphs.ts` | 各关的参考方案（画布图）和第二关各轮练习的图 |
| `script.ts` | 回放脚本：演示里模型说的每一句话，手写。按这次请求的内容决定回什么，认不出的请求回一句固定的说明 |

- **回放适配器**在 `packages/integrations/src/replay.ts`：把脚本的回复变成和真实模型服务一样的流式响应，一小段一小段地给。宿主的来源是 `test`。
- **界面上跟着变的地方**：`WorkspaceApp` 顶部的说明条和“看演示 / 退出演示”链接；第五关 `SessionWorkspace` 在演示里把输入框预先填好示例文字、默认打开“自动帮我发送”、“进入第 N 轮”直接换成那一轮的参考接线。
- **存储**：演示的 IndexedDB 数据库和 localStorage 记录名字都以 `agent-learning-demo-` 开头。演示里不打开学习者的库（`tests/demo-page.test.tsx` 有断言）。
- **占位连接**：演示绑一个 `demo-` 开头的占位连接，里面不是 key，只是为了让页面认为“已经连上”。回放不联网，这个值不会发给任何服务。

## 纯网页版迁移要改的地方

依据[实施计划](../../docs/plans/browser-only/implementation-plan.md)。

已做完（阶段 1–2，2026-12-14）：

- `src/` 下除了测试和 harness，不能导入 Node 模块和后端代码，由边界检查保证（`pnpm lint`）。
- `src/local-backend/`：第 1–4 关的路由、画布服务、IndexedDB 存储、浏览器版桥接。启动时装 fetch 垫片，关页面前有运行在进行时弹出提示。
- 第五关（阶段 3）：会话调度、交付检查、存档恢复搬进 `src/local-backend/session-*.ts`，不签名，没有断线判定。页面这一侧的 `SessionController` 两种后端共用，只在网页版多做两件事：刷新后把丢掉的那次运行记为“中断”；用 Web Locks（`workspace/session-presence.ts`）判断占着工作区的那个标签页还开不开着。顶栏按钮和恢复过程的说法按后端分两套，在 `levels/session/refresh-copy.ts`。
- 工作区 ID 合并成一个。课程和关卡目录直接从 `packages/levels` 导入。
- key 默认只在内存，勾选“记住”才存 IndexedDB；导出改为下载文件。`ui/help-text.ts` 里“记住连接”的说明在浏览器版下换了一段。
- 课程网页库：快照文件在 `public/webpage-library/`，随站点一起发布。2026-12-14 已生成；要更新就在能访问 docs.python.org 的机器上运行 `corepack pnpm webpage-library:build`。
- 演示（阶段 4，2026-12-15）：见下面“演示”。

还没做：

- **演示的端到端用例**：计划第 6 节要求每关的演示回放有一条端到端用例。这台云端机器没有浏览器，现在只有 vitest 里的页面级测试（jsdom）。检查清单见 [phase4-checklist.md](../../docs/plans/browser-only/phase4-checklist.md)。
- **第五关的端到端测试**：还是对着 Node 后端的那一套，没有改成“静态页面加拦截模型请求”。网页版第五关还没有在真实浏览器里打开过，检查清单见 [phase3-checklist.md](../../docs/plans/browser-only/phase3-checklist.md)。
- **不再从 `apps/server` 导入**的收尾：
  - harness：`editor/sharedcanvas/harness/server.ts`、`interaction-server.ts`、`workspace/component-details/harness/server.ts`；
  - 测试：`tests/connection-fixture.ts`、`connection-http.test.ts`、`session-http-join.test.ts`、`connection-native/server.ts`。`connection-http.test.ts` 的场景已经在 `local-backend-connection.test.ts` 里对着本地后端重写了一份，旧的随 `apps/server` 一起删。
- **文案**：`CanvasCredentialPanel.tsx` 和 `WorkspaceApp.tsx` 里提到桌面应用、课程服务的句子（“重新连接课程服务”“请重新打开应用”等，只在出错时出现）、教学页里“加密保存在这台电脑”的说明。
- **删除**上面列出的未挂载代码，以及 `HttpApiClient` 里只有旧界面在用的方法。
