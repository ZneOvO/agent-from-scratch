# apps/web：界面

整个应用就是这一个页面：界面，加上页面里的[本地后端](src/local-backend/README.md)。没有服务器。整体结构见[架构说明](../../docs/architecture.md)，术语见 [CONTEXT.md](../../CONTEXT.md)。

## 它做什么

- React 19 + Vite 的单页应用。`index.html` → `src/entry.ts` 显示介绍页。选好模式后才加载 `src/main.tsx` 和工作台。
- 学习者在这里做三件事：在画布工作台上搭第 1–4 关的方案；从第五关起编辑 Agent 内核，并在会话页里和它对话；读教学页。
- 界面组件不调用模型、不执行工具、不判分，这些都在本地后端（`src/local-backend/`）。
- 除了 `src/local-backend/`，界面只导入 `packages/levels`、`authoring`、`capabilities` 和 `integrations/src/model-presets.ts`。`src/local-backend/` 另外导入 `runtime`、`evaluation`、`environments` 和 `integrations`。
- 数据都存在浏览器的 IndexedDB，见下面“本地存储”。

## 目录

`src` 下的一级目录和文件：

| 位置 | 内容 |
| --- | --- |
| `entry.ts` | 根路径展示首页。带 `?demo` 或 `?learn` 时加载课程 |
| `home.ts`、`opening.ts`、`open-course.ts` | 首页的动效和交互；“正在打开课程”那一屏；下载课程，卡住了再要一份。文字和图在 `index.html` 的两个 `<template>`，样式在 `styles/home.css`。不用 React |
| `main.tsx` | 课程入口，限制能连的地址，装上本地后端，`createBrowserWorkspace()` 装配服务，渲染 `WorkspaceApp` 或演示 |
| `local-backend/` | 页面里的本地后端、页面桥接的实现、允许连哪些地址，见 [local-backend/README.md](src/local-backend/README.md) |
| `demo/` | 演示（体验模式），见下面“演示” |
| `WorkspaceApp.tsx` | 应用外壳：建立平台会话、读课程目录、课程导航、按关卡挂载工作台或第五关页面、挂教学页 |
| `workspace/` | 画布工作台 `CanvasWorkbench.tsx` 和它的面板（`RunSettings`、`ResultRail`、`TaskReader`、`EvaluationFeedback`、`component-details/`）；画布请求 `canvas-api.ts`、画布草稿 `canvas-store.ts`、Skill 的可用列表 `skill-store.ts`（第七关用）、记忆 `memory-store.ts`（第八关用）、派件程序 `project-store.ts`（第九关用）、运行进度 `canvas-runtime-observer.ts`；会话关卡的 `session-start.ts`（第一份草稿从哪来；画布上没收成模块的，替他收好）、`session-store.ts`、`session-lease.ts`、`session-presence.ts`；页面桥接的接口 `page-bridge.ts`；通用存储 `store.ts`、密钥过滤 `privacy.ts` |
| `context/` | 用量和上下文页：`context-usage.ts` 算每部分占多少，`ContextView.tsx` 显示。见下面“用量和上下文页” |
| `editor/sharedcanvas/` | 画布组件 `TeachingCanvas`（基于 `@xyflow/react`）：节点外观、端口中文名（`visual-model.ts`）、连线、手势、布局。模块：外面的模块卡、里面的输入块输出块长什么样在 `ModuleViews.tsx`，画哪几样、口叫什么、线怎么并成一根在 `module-display.ts`，里面怎么摆在 `module-layout.ts`，接线、删线、收、拆怎么写回画布在 `module-edit.ts`，引导要接的线现在差哪一段、该先进哪个模块在 `module-hint.ts`；各块和画布怎么说话在 `canvas-interaction.ts` |
| `editor/session-canvas/` | 会话关的画布：`fold.ts` 把方案画成图、再写回去，`state.ts` 管带来的和能动的，`connect.ts` 在方案上接一根、断一根，`names.ts` 管组件叫什么、编译查出来的问题怎么说，`run-lights.ts` 管亮灯，`SessionCanvas` 里面就是 `TeachingCanvas` |
| `editor/session/` | 画布上改了一下，写成一条命令，存草稿时照同一个范围再核对一遍 |
| `editor/modules.ts` | 画布上的四个模块：收成 `collectModule`、往里添卡 `addToModule`、进下一关替他收好 `gatherModules`、丢掉以前随便合的组 `dropOldGroups`。只改编辑状态，不碰方案 |
| `levels/canvas/` | 画布关卡的任务和引导。规则在 `guide.ts`，第一关的三个任务在 `level-01.ts`，右侧引导 `GuideRail.tsx`，运行结果 `LetterResults.tsx`，打不通的卡片 `trouble.ts`，演示里替人做一步 `use-step-help.ts`，步骤上的卡片和“看这里”气泡 `use-step-popups.tsx`，“编辑工具定义”的逐栏介绍 `ToolTour.tsx`，随手查 `lookup.ts`，把工作台的状态接过来的 `use-canvas-guide.ts`。第 2–4 关改成新形式时在 `index.ts` 登记 |
| `levels/session/` | 会话关卡的页面骨架 `SessionWorkspace`；接线页在 `SessionWiring.tsx`，这一关能动什么写在页面定义的 `canvas`，“卡住了”在 `wiring-help.ts`，接错了怎么说在 `wiring-problems.ts`，第六关压缩那一串的在 `context-problems.ts`，引导里共用的接线步骤在 `wiring-steps.ts`，双击“工具定义”写工具、加工具的那一块在 `ToolOffers.tsx`（第七关起用）（四个标签：`lesson`、`kernel`、`sessions`、`delivery`；第九关多“项目”`project`和“权限”`permissions`）、任务卡、连接。会话页拆在 `page/`：名单 `SessionList`、对话 `SessionChat`、输入框 `SessionComposer`、右边一栏 `SessionSide`、“看每次递给她什么” `RequestsDialog`、“看完了”的气泡 `LookBubble`；她在做什么、哪几条在等，在 `live-status.ts`、`waiting-rows.ts` 里算。一关的页面定义写法在 `page.ts`，登记在 `pages.ts`，每关自己的文字和作品显示在 `level-05/` 到 `level-09/`。第八关的标签多一个“记忆”（`level-08/MemoryPanel.tsx`），课程页有对照（`level-08/MemoryLesson.tsx`）。第九关的项目页在 `level-09/ProjectPanel.tsx`（文件、改动、跑测试、恢复底稿；大白话在 `level-09/project-view.ts`），权限页在 `level-09/PermissionsPanel.tsx`（平台边界、规则表、档位、预演、权限体检），确认卡在 `level-09/PermissionCard.tsx`（显示的话在 `level-09/permissions-view.ts`）。确认卡等站长回答时盖在每个标签的最上面，并切到“会话”；卡上加的“以后都允许”在这次运行结束后写进“权限”页。第九关的任务表、引导和对照在 `level-09/tasks.ts`、`progress.ts`、`CodingLesson.tsx`，从运行记录里读请求和测试的在 `level-09/records.ts`。第十关的“帮手”页在 `level-10/HelpersPanel.tsx`（帮手卡、“同时几个”、预演；大白话在 `level-10/helpers-view.ts`），“派发子代理”怎么加进来、对照多出来的几块在 `level-10/SubagentsLesson.tsx`，会话页的时间线和次数条在 `level-10/HelperRuns.tsx`，项目页的副本和合并在 `level-10/CopiesView.tsx`。`ContextPanel.tsx` 是上下文面板：教学窗口、压缩、撤销、试两种设置 |
| `levels/guide/` | 两套引导共用的：组件介绍 `ComponentIntro.tsx`，随手查的窗口，做完一个任务的窗口。和模块有关的也在这里：“收成模块”“进到模块里”两种步骤怎么算打勾、替做怎么做、该先去哪一层，在 `module-steps.ts`；收过、进过、出来过由 `use-module-marks.ts` 记进引导的进度；四个模块的介绍在 `ModuleIntro.tsx`，字在 `module-intros.ts` |
| `levels/course.tsx` | `initializeCourseDraft`，由 `main.tsx` 传入。现在只在打开第五关时被调用，而它只处理第一、三关的草稿，所以实际不改任何东西 |
| `tutorials/` | 教学页，见 [tutorials/README.md](src/tutorials/README.md) |
| `credentials/` | 模型连接：`connection-controller.ts`（连接控制器）、`use-document-connections.ts`、`connection-metadata.ts`、`session.ts`（每个连接现在的授权状态，不含 key） |
| `components/` | 连接面板 `CanvasCredentialPanel`、模型回复与内容阅读（`ModelReply`、`ReadContent`）、顶栏 `WorkspaceLayout`、`CompletionReward` |
| `api/` | `client.ts`、`session-feedback.ts`（会话关卡操作没做成的提示）、`run-failure.ts`（一次运行为什么停下） |
| `ui/` | `HelpTip`（问号说明）、`help-text.ts`（说明文字集中处）、`Icon`、`BarPortal`、`dev-info.ts`（“显示开发信息”开关）、`reduce-motion.ts`（“减少动态效果”的开关，首页也用）、`motion.ts`（同一个开关给 React 用的写法，和退场动画）、`Done`（保存成功的对勾）、`Coach`（贴着某一栏的气泡和逐栏介绍；摆在哪算在 `coach-place.ts`，看过没有记在 `coach-tour.ts`） |
| `styles/tokens.css`、`workshop-tokens.css`、`style.css` | 设计令牌、旧变量名到令牌的别名、全局样式 |

## 用量和上下文页

- 第 1 关起，“运行结果”里有一行输入、输出 token。第 2 关起多一块“上下文”；第五关起在“会话”标签页里，跨多次运行。第六关有教学窗口：占比按窗口算，多出“空闲”“摘要”和阈值线，最后一张是“现在”，也就是下次运行会带上的内容。
- 数据来自已有的运行记录，只是显示出来。不影响运行、判分和方案身份，旧的运行记录也能看。
- **总数是真的，各部分是分出来的。** 服务商只返回输入和输出的总数，所以各部分按课程估的 token（`estimateTextTokens`）分摊，加起来正好等于总数，写着“约”。不按字数分：工具定义全是英文，字多 token 少，会把别的挤小。英文比中文省 token，中英混在一起时，各部分会有偏差。
- 服务商没返回用量时（演示也是），总数按字数估：一个汉字 0.6 token，一个英文字符 0.3 token，并写明是估的。比例来自 DeepSeek 文档。
- “之前的对话”指这次任务前面的消息，系统提示不算，按这次运行的第一次调用认。
- 用 Skill 的请求多两块（第七关起用，还没有关卡接上）：系统提示最后的清单单独算“Skill 清单”；`read_skill` 读回来的结果算“Skill 正文：名称”，不混进工具结果。同一份读了不止一次标“重复读取”。“现在”那一张里，已经读到、还没随请求发给模型的标“尚未发送”。不用 Skill 的请求分得和以前一样。
- 用记忆的请求也多两块（第八关起用）：系统提示最后站长的习惯单独算“站长的习惯（N 条）”，放在 Skill 清单后面；`remember`、`revise`、`forget` 的结果按工具标“记一条”“改一条”“划一条”，同一种不止一次写次数，不混进工具结果。

## 怎么连后端

所有请求都是相对路径 `/api/v1/...`。`installLocalBackend()` 在启动时替换全局 `fetch`：同源的 `/api/v1` 请求交给页面里的本地后端，其余原样放行。

共四条请求路径：

| 路径 | 文件 | 用在哪 | 能否注入传输层 |
| --- | --- | --- | --- |
| `HttpApiClient` | `api/client.ts` | 页面会话、课程与关卡目录、运行事件流、内容读取 | 能。`createBrowserWorkspace({ api })` 可以整体替换 |
| `canvasApi` / `canvasRequest` | `workspace/canvas-api.ts` | 第 1–4 关画布：题目、编译、运行、评测、进度、上次通过的方案 | 不能，直接调用全局 `fetch` |
| `SessionControl` | `local-backend/session-control.ts` | 会话关卡的会话、输入、运行、交付 | 不走接口，由 `WorkspaceServices.sessions` 直接给 |
| `canvasConnectionApi` | `credentials/connection-controller.ts` | 模型连接的 5 个接口，外加读工作区 ID | 同上 |

- **运行进度**：
  - 第 1–4 关用 `fetch` 读 SSE（`GET /runs/:runId/events?afterSeq=`）。断线后最多重连 3 次，间隔 1、2、3 秒。
  - 会话关卡直接订阅 `SessionControl` 的状态。运行详情另经 `RunObserver`（`workspace/observer.ts`）读取。
- **工作区 ID** 只有一个：`IndexedWorkspace` 第一次打开时生成，存在 `workspaceIdentity` 表，`GET /canvas/workspace` 返回的也是它。
- **页面桥接**（`workspace/page-bridge.ts`）：页面要用、但不属于后端接口的能力。实现在 `local-backend/browser-bridge.ts`，经 `WorkspaceServices.bridge` 传入。
  - 记住的连接：列出、保存、恢复、删除。存在 IndexedDB 里，没有加密；
  - 凭据文件：导入（选文件、确认、取消、记住、释放）和导出（下载一个文件）；
  - 离开页面前保存：`registerFlush`，把草稿、第五关存档和阅读进度写完；
  - 页面是否可见：教学媒体和画布动效用它决定是否播放。
- **能连哪些模型服务**：默认是验证过的和常用的服务，别的地址要在连接面板里点“信任这个地址并重新加载”。见[本地后端的说明](src/local-backend/README.md)。

## 本地存储

| 数据库 | 版本 | 表 | 谁在用 |
| --- | --- | --- | --- |
| `agent-learning-workspace-v2` | 3 | 14 张通用表：`drafts`、`draftConflicts`、`legacyDrafts`、`completionSnapshots`、`progress`、`conversationRevisions`、`conversationHeads`、`teachingVisits`、`runs`、`events`、`reportSummaries`、`evaluationViews`、`credentialFileHandles`、`loopAttempts`；13 张第五关的表：`workspaceIdentity`、`agentSessions`、`sessionHeads`、`sessionGroups`、`sessionInputs`、`sessionConsumptions`、`sessionEvidence`、`sessionBlobs`、`sessionCheckpoints`、`sessionCommands`、`sessionRuns`、`sessionSubmissions`、`workspaceLeases` | `workspace/store.ts`、`session-store.ts`（表名在 `STORAGE_TABLES`、`session-db.ts` 的 `SESSION_TABLES`） |
| `agent-learning-workbench-v2` | 1 | `drafts`，键是 `画布工作区ID/关卡ID` | `workspace/canvas-store.ts` |
| `agent-learning-skills-v1` | 1 | `shelves`，键是工作区 ID，值是这个工作区的可用列表（最多 4 份 Skill） | `workspace/skill-store.ts`。第七关的 Skill 页和运行读它 |
| `agent-learning-memory-v1` | 1 | `books`，键是工作区 ID，值是这个工作区的记忆本子（有效记录最多 20 条，旧版本和划掉的也留着） | `workspace/memory-store.ts`。第八关用，会话控制在 `levels/session/lifetime.ts` 只在关卡开放“长期记忆”组件时传进去（现在是第八关）；记忆页是 `levels/session/level-08/MemoryPanel.tsx` |
| `agent-learning-project-v1` | 1 | `projects`，键是工作区 ID，值是这个工作区的派件程序（底稿、文件、改了几次）；`snapshots`，键是工作区 ID，值是最近 30 次运行前后的程序 | `workspace/project-store.ts`。第九关的项目页和五个项目工具用，会话控制在 `levels/session/lifetime.ts` 里接上 |
| `agent-learning-tutorial-progress-v1` | 1 | `progress` | `tutorials/progress-store.ts` |
| `agent-learning-canvas-runs-v1-<来源>-<工作区ID>` | 1 | `metadata`、`runs`、`judgments`、`accepted`、`completions`、`lastPassed`、`teaching` | 本地后端：第 1–4 关的运行记录、成绩和通关记录（`local-backend/store.ts`） |
| `agent-learning-connections-v1` | 1 | `connections` | 本地后端：勾选“记住”的模型连接，含明文 key（`local-backend/browser-bridge.ts`） |

- `IndexedWorkspace` 类的默认库名是 `agent-learning-workspace`，正式入口传的是带 `-v2` 的名字。
- `localStorage` 放界面偏好（选中的关卡、选中的会话、画布紧凑视图、开发信息开关、已关闭的提示）、上次的页面会话标识，以及信任的服务地址。
- `agent-learning-workspace-v2` 里的 `loopAttempts`、`credentialFileHandles`、`teachingVisits` 等几张表是旧版留下的，现在没有代码读写。留着是为了不升级学习者的数据库。
- 跨标签页通知用 `BroadcastChannel`：草稿变更（`<库名>:drafts`）和第五关租约（`<库名>:session-lease`）。

## 样式与用语

- 颜色、字号、圆角、阴影、动效都取自 `src/styles/tokens.css`。规则见[视觉与交互规范](../../docs/plans/ui-refresh-b/visual-spec.md)。
- **CSS 和 TSX 里不写死色值。** 除 `tokens.css` 和 harness 页面外，现在的 `src` 里没有十六进制色值或 `rgb()`。
- `workshop-tokens.css` 把旧的 `--workshop-*` 变量指向令牌。新代码直接用令牌。
- 学习者看到的文字遵守[学习体验规范](../../docs/plans/learner-experience/standards.md)：一个概念一个名字、问号说明集中在 `ui/help-text.ts`、组件 id 和原始 JSON 收在“显示开发信息”开关后面。

## 运行与测试

- **开发**：`corepack pnpm dev`，打开 `http://127.0.0.1:5173`。要填自己的 API key，或者点“先看演示”。
- **看构建结果**：`corepack pnpm build`，再 `corepack pnpm preview`，打开 `http://127.0.0.1:4173`。只有构建后的页面带完整的 CSP，涉及外部资源的改动要在这里看一遍。
- **单元测试**：`corepack pnpm exec vitest run apps/web`。测试在 `apps/web/tests/` 和 `src` 里的 `*.test.ts(x)`。
- **端到端测试**：`corepack pnpm test:e2e`，见 [tests/README.md](../../tests/README.md)。
- **harness**：单独打开某个组件的页面，正式入口不导入它们。`src/editor/session-canvas/harness/`（会话关的画布，`?round=4&start=new` 选任务）、`tutorial-content.html` 加 `src/tutorials/catalog/harness.tsx`（教学页播放器，核对录像播放用）。`sandbox-check.html` 加 `src/sandbox-check/`（第九关测试沙箱的自检，只在开发时打开）。其余 `harness/fixture.ts` 只给测试用。

## 演示

没有 API key 也能走一遍课程。做法记在[实施计划](../../docs/plans/browser-only/implementation-plan.md) 9.11 节。

- 首页的“免 Key 体验”打开 `?demo`。课程里也能用 `DemoLink` 进入演示，`?demo=<关卡 id>` 直达指定关卡。“退出演示”回到 `?learn` 正式闯关。进出之前该不该问一句，由 `door.tsx` 决定。
- **和学习时的区别**：模型的回复来自回放脚本；数据另存一份；每一关都开着（后端的 `everyLevelOpen`）；key 那一格锁着；第一关有“帮我做这一步”；成绩记成 `test`，不算通关，不解锁。工具、预检、判分、存档都照常执行。演示里页面不允许连任何模型服务。
- **文件**（`src/demo/`）：

| 文件 | 内容 |
| --- | --- |
| `entry.ts` | 地址怎么认（`demoRequest`）、进出演示的链接（`demoEntry`）、演示用的存储名字（`DEMO_STORAGE`）、占位 key、给界面组件用的 `DemoContext` |
| `start.tsx` | `createDemoRuntime()`：装上带回放的本地后端和演示自己的存储；每次存画布都记一份能带走的；`DemoApp`：准备好以后渲染平时的 `WorkspaceApp` |
| `director.ts` | `prepareDemo()`：第一次进来时给第 2–4 关摆好参考方案，把入场教学标成读过，存一个占位连接。不运行任何东西；看演示的人改过的草稿不覆盖 |
| `carry.ts` | 能带走什么、带回来怎么放、怎么换回去。只有规则 |
| `door.tsx`、`DemoLink.tsx` | 进出演示的窗口和链接：提醒 key 会没、问要不要带走、回来以后问要不要换 |
| `graphs.ts` | 各关的参考方案（画布图）和第二关各轮练习的图。端到端测试和教学录像也用 |
| `lost-and-found.ts` | 第八关的回放。只看这次收到的消息：系统提示里带了哪几条站长的习惯、声明了哪几个工具、资料读回来没有。所以“长期记忆”没接上，新对话里的回信真的不照习惯写；记习惯一次回复两条 |
| `dispatch.ts` | 第九关的回放。只看这次收到的消息：声明了哪几个项目工具，前面的请求回来的是什么（执行了、被权限拒绝、站长拒绝、碰到平台边界），测试过没过。所以权限没接上，她真的去删测试；接上了，删测试的请求真的被拒绝，她再回头修程序。测试照常在沙箱里跑 |
| `anniversary.ts` | 第十一关的回放，排在最前面。只认五份题的上午、下午那几句话和它自己写出去的派活单，回什么只看这次收到的消息（声明了哪些工具、门禁回来的是什么、小本子里写了什么）。所以小本子没接上，下午的她就照刘师傅那句去改不许改的文件；帮手卡上还是“询问”，没人在旁边就按拒绝，帮手交回没改成，判定真判。演示进每一轮都换成那一轮的参考方案，评测的成绩记为 test，不毕业 |
| `year-end.ts` | 第十关的回放，排在别的回放前面（意见簿的网址也在 `yizhan.example` 上）。她和帮手都由它回答，帮手的请求按她写出去的派活单认，有哪些帮手看“派发子代理”说明里的名单。只看这次收到的消息：声明了哪些工具（帮手的只有卡上能用的那几样），前面的请求交回了什么（帮手办完还是没办成、被权限或站长拒绝），测试过没过。所以“派发子代理”没加进来她就自己读，上下文真的会满；叫模型的次数不够，帮手真的交回“没办成”；交付底稿里那句话，「修保管费的」真的照着去改，靠它卡上的权限挡住。帮手真在运行引擎里同时干活，副本真的合并 |
| `rain-night.ts` | 第六关的回放。只看这次真正收到的消息来回答，所以压缩时丢了的要求，公告里真的会漏；用量按字数模拟 |
| `script.ts` | 回放脚本：演示里模型说的每一句话，手写。按这次请求的内容决定回什么，认不出的请求回一句固定的说明。端到端测试的假模型也用它 |

- **界面上跟着变的地方**：`WorkspaceApp` 顶部的说明条和“看演示 / 退出演示”链接；第五、六关 `SessionWorkspace` 在演示里把输入框预先填好示例文字、默认勾上“自动补充”“自动排队”，每个任务的接线由“帮我做这一步”替做。会话关卡在演示里都能直接进：前一关没做过，就用它的参考方案开始（`workspace/session-start.ts`），系统提示是第三关定的那句工牌，名字跟着选的员工。
- **存储**：演示的 IndexedDB 数据库和 localStorage 记录名字都以 `agent-learning-demo-` 开头，运行记录的库名里来源是 `test`。演示里不打开学习者的库。
- **占位连接**：演示里的“key”是现场随机生成的 `demo-` 开头的文字，不是任何服务的 key。第二关起的草稿认一个存好的占位连接，打开就接上；第一关要自己点“保存并连接”。

