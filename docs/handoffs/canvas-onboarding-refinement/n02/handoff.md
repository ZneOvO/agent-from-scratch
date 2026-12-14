# n02 handoff — 教程播放器与独立阅读状态

状态：节点范围完成，可集成。无阻塞、无未解决测试失败。

- 基线：`088f1492fe7c48916ee7edbbabf7c1ccd94d813b`。
- 分支：`codex/canvas-onboarding-n02`。
- 工作树：`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/canvas-onboarding-n02`。
- 实现与验证提交：`b8f89726932a4090e8731cddfb67983350e2965e`；后续 handoff-only 提交见该分支 HEAD，Manager 集成时包含两者。
- 批准包摘要：`459011f41a2778abe48ddfb88292999499e0a7ff395784727b18e9445429109b`。未修改或暂存计划文件；工作树可能仍显示 Manager 原样回拷批准包造成的 CRLF 状态，实际 git diff 无计划内容变化。

## 交付

新目录 `apps/web/src/tutorials/` 包含 typed schema/registry、受控 TutorialPlayer、统一媒体生命周期、纯阅读状态机、独立 IndexedDB store、React hook、代表性本地媒体与可复跑 harness。没有修改 sharedcanvas、WorkspaceApp、CanvasWorkbench、SessionWorkspace、课程规则/运行数据/旧 store。

正式 API 以 `apps/web/src/tutorials/README.md` 和 `index.ts` 为准；在节点施工早期已冻结给 Manager。关键类型：

- LevelTutorial：levelId/title/contentVersion/introRevision/intro（恰好3页）/topics（有序）。Slide 有稳定 id、title、1–3句 body、必需 media；topic 有独立稳定 id 和有序 slides。
- Media：illustration 本地 src；video 本地 src/poster/mimeType；motion 至少两帧 `{src,alt,caption,durationMs}` 与 poster。三者均必需 alt、完整 fallbackSteps、source。注册拒绝缺媒体、重复 ID、远程素材；定位校验拒绝未知页面。
- TutorialPlayer：tutorial/mode/progress/onProgressChange/onComplete/onExit；可选 onPageVisible、target、visible、persistence、persistenceMessage、onRetrySave、returnFocusRef、exitLabel/completeLabel、onMediaEvent。
- TutorialProgress：visitedPageIds/currentPageId/completedAt/topicPageIds。首次 visited 为空，导航不算访问；媒体或完整回退实际显示且可见、两绘制帧后才计访问。未读顺序前进，已读可回跳；末页且所有页访问后点击开始才完成。Esc 不完成。
- TutorialProgressStore：load/save/getSnapshot/subscribe/retry/flush。scope 为 workspaceId/origin/levelId/introRevision，单独 DB；contentVersion 修正不重读。读写错误明确报告，完成保留在本会话；flush 返回 `{ok,failures}`，不伪造成功。

## 给 n03

在 `tutorials/catalog/` 增加正式教材并用 `createTutorialRegistry` 校验。成品推荐放 `apps/web/public/tutorials/…`，引用 `/tutorials/…`，随既有构建复制。当前 `harness/fixture.ts` 可作完整格式样例；其中视频是自制因果图解，**不能作为正式关卡的真实新界面操作实录**。

motion 使用静态 SVG 关键帧，清楚表现消息流动、请求/结果、分支或 A/B 归属变化；不要把独立 SMIL/CSS 动画写进 SVG，否则播放器无法保证暂停。每帧短 caption 加完整 fallbackSteps；复杂内容拆页，16:9 媒体 object-fit contain。资产清单另记来源/实录 UI commit/hash/时长/尺寸，正式视频需要按 n01 最新界面制作。

初版 introRevision=1；只修文案/素材时更新 contentVersion，保留 page/topic ID 与 intro 顺序。不把 UI 教材版本写进课程 method/manifest。

## 给 n04

1. 应用生命周期保持一个 TutorialProgressStore；用 useTutorialProgress(store,scope,tutorial) 读取。snapshot 未就绪时 gate 保持关闭；改变 scope 时以 tutorialScopeKey 为播放器 key，禁止短暂使用前一关 completion。
2. 先检查原关卡解锁与 L5 活动/恢复状态，再决定是否显示必读；本模块不取消/恢复/启动 Run。底层图和 L5 controller 保持挂载。
3. 原生 dialog 提供浏览器背景 inert 与 focus trap；外层仍需 interactionSuspended、全局捕获快捷键/运行命令守卫。必读 onExit 返回目录；onComplete 接收到真实会话完成即可解锁，不等待磁盘成功。
4. onProgressChange 必须立即接纳；提供的 hook/store 已先同步内存、后异步落盘。关闭播放器后，外层继续呈现保存错误与 retry，避免提示跟着 modal 消失。
5. 必读 returnFocusRef 指向目录控件；可选教学默认还给原触发按钮。target `{topicId,pageId?,requestId}` 可从提示定位，更新 requestId 可再次定位同一页。
6. 接宿主 visible（隐藏时 false）；模块也监听 document.visibilitychange。只切换媒体页组件，不根据 timeupdate、保存快照或后台 poll 重挂载播放器。
7. 桌面关闭流程加入 `await store.flush()` 并处理 ok:false；不要用读取失败/写失败重置业务数据库。清图、恢复通过版、换方法与 reading DB 无关联。

## 自验结果

所有检查的进程级 Node=24.19.0、pnpm=11.19.0。命令和真实 exit code 见 `docs/work-products/canvas-onboarding-refinement/n02/verification-report.md` 与各日志：

- `pnpm typecheck`：exit 0。
- `pnpm exec eslint apps/web/src/tutorials`：exit 0。
- `pnpm exec vitest run apps/web/src/tutorials/progress.test.ts`：exit 0，11/11。
- `node apps/web/src/tutorials/harness/verify.mjs`：exit 0，真实 Chromium 流程通过。
- `node apps/web/src/tutorials/harness/verify-reduced-motion.mjs`：最终媒体控制修复后 exit 0。
- staged `git diff --check`：exit 0。

真浏览器覆盖 V04–V09 的模块部分：完整代表 intro/topic、未读末页跳转负例、退出/重开/全部已见但未开始、冷启动视频恢复、全循环、切页/隐藏/关闭清理、暂停/继续/重播、OS/手动减少动态效果、缺文件/play拒绝回退、写失败/retry/flush、scope隔离、Tab/ShiftTab/Escape/焦点返回、原生背景 inert、poll与timeupdate不重挂载、精确topic/page定位。IndexedDB close/reopen与异步旧读/串行写/版本边界由11单测验证。

无手势冷启动：同隔离 profile 关闭整个浏览器后重新 launchPersistentContext，新 browser process/document，恢复 `n02-isolated/fixture/fixture-first-call/revision1`；goto(auto)后零点击/键盘/focus，playing 事件出现，currentTime **0.122702→0.784073**、muted=true、volume=0。完整轨迹见 browser-results.json。

截图实看且 Manager 抽查：1440×900 与1366×768；额外800×600。footer bottom分别860/748/590，无横向溢出。动态图/视频三阶段、more A/B容器、完整错误步骤均可读。媒体总243305 bytes，WebM228502 bytes、960×540、实测7.926548s、VP9、无音轨，SHA256为 `eec23a7063a533a993eb0d028193912594dc6511cf32962af9aa54860bfc87ae`。代表媒体清单在 harness/assets/manifest.json。

## 交接后的验证边界

真实模型/网页工具调用0，未读个人key/profile，未登录账号；浏览器临时/profile只在D:/CodexTaskData/canvas-onboarding-refinement/n02。独占开发端口5192，节点结束关闭。未修改全局DPI、网络或autoplay策略。

本节点没有声称完成五关生产内容、真实入口/运行锁/旧资料升级、正式 Windows WebView2 的隐藏事件/codec、物理DPI、ZIP离线与最终全量 check。分别由n03、n04、g01按既定DAG接续；本节点所有模块要求已有可审查实现和真实过程证据。未合master、push、发布或打Windows包。
