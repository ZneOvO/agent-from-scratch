# 当前教材制作与验证

内容源为 intro-content.mjs 与 topics-content.mjs，content-data.mjs 组合目录及既有公开来源。当前 contentVersion 2.1.0、introRevision 2；26 入场页、22 主题、83 页的结构未改。生产包只读取 catalog 和随包资产，不依赖制作工具。

使用 Node 24.19.0，从工作树根运行。必须显式设置 TUTORIAL_EVIDENCE_DIR 到本轮证据目录（界面改版这一轮是 docs/work-products/ui-refresh-b/media）。uiSourceCommit 写在 content-data.mjs 里，是图解所依据的产品源提交，不是媒体提交号：界面有变化时，先提交界面，再把它改成那次提交。

本机没有 Playwright 自带的浏览器时，设置 TUTORIAL_BROWSER_CHANNEL=msedge 使用已安装的 Edge；生成与捕获脚本都认这个变量。

1. 图解的颜色全部取自 apps/web/src/styles/tokens.css。SVG 经 `<img>` 显示时读不到页面的自定义属性，所以生成时把每个 var() 换成实际值；卡片样式按整条规则从 canvas.css 读取。节点的位置、缩放和连线端点都由 nodeGeometry 算出，产品里的节点尺寸变了，重新生成即可，不需要改坐标。
2. L5 四类卡片是真实 SessionKernelEditor / LoopEditor 的只读截图，放在 source-captures/v4。重新捕获：启动提供源码的开发服务（例如 tests/integration/level05/e2e/server.ts，地址填进 TUTORIAL_BASE_URL），运行 `node --import tsx scripts/tutorials/capture-session-cards.mjs`。脚本会先核对编辑器源码、style.css 与设计令牌和 uiSourceCommit 一致。卡片按原比例放进 520 高的画布，过高时等比缩窄。
3. `node scripts/tutorials/generate-diagrams.mjs` 通过 tsx 读取真实 ComponentGraphic、nodeGeometry 和生产样式，把所有当前图解写进同一个版本目录（现在是 diagrams/v4）。已验证录像优先于图解，对应页面不生成图解文件。
4. `node scripts/tutorials/make-manifest.mjs` 计算目录 hash、当前引用、字节和 SHA256。只有目录引用到的素材随包分发：发现没有被引用的文件时脚本会报错并列出数量，确认后用 TUTORIAL_PRUNE=1 再运行一次即删除它们（旧版本仍在 git 历史里）。没有变化的素材逐项继承原来的 source / uiSourceCommit。
## 录像（recording/）

8 段录像是产品真实界面的实录。2026-11-23 学习体验改版（分支 learner-experience）后按新界面全部重录，放在 `video/v6`；每次重录换一个新的版本目录，免得桌面应用的 WebView 拿缓存里的旧视频。流程在 `scripts/tutorials/recording/`：

1. **先提交产品源码。** 录制脚本要求 `apps/web/src`、`apps/server`、`packages` 没有未提交的改动，并把当时的 HEAD 记为每段录像的源提交。
2. **启动隔离服务**：`TUTORIAL_RECORD_DATA=<新的空目录> node node_modules/tsx/dist/cli.mjs scripts/tutorials/recording/server.ts`。它是真实的应用核心、注册表和桌面后端；模型与网页请求由本地替身应答，"已保存连接"放在内存里（alpha、beta 两个示例，密钥无效）。前端由 Vite 从源码提供，地址 `http://127.0.0.1:5295`。
3. **录制**：`node scripts/tutorials/recording/record.mjs [片段,片段…]`，不带参数录全部。需要的环境变量：`TUTORIAL_RECORD_ROOT`（输出目录）、`TUTORIAL_FFMPEG`（Playwright 自带的 ffmpeg，通常在 `<Playwright 浏览器目录>/ffmpeg-1011/ffmpeg-win64.exe`）、`TUTORIAL_PYTHON`（带 Pillow 的 Python）。浏览器用 Playwright 自带的 Chromium（`PLAYWRIGHT_BROWSERS_PATH`），或用 `TUTORIAL_BROWSER_CHANNEL=msedge`。
   - 每段都用真实的指针和键盘事件操作真实渲染器，截取 Chromium 实际产生的帧，按量出来的区域裁剪后编码成 VP8/WebM、25fps、无音轨。画面里只多了一个跟随真实指针事件的指针标记，不替换任何控件或内容。
   - 每个阶段（`mark`）会留一张原始截图 `raw-<阶段>.png`；海报取自登记的阶段。
   - 每段的 `recording.json` 里有 `apiFailures`：录制期间失败的接口请求。画面上出现报错条时，用它查是哪个请求。
   - 审片：逐段看各阶段截图和海报，也要看整段时间轴上均匀取的画面。不能只看海报。Playwright 自带的 ffmpeg 只有最少的滤镜（没有 fps、tile），拼联系表要用 ffmpeg 逐帧取图、再用 Pillow 拼。
4. **发布**：`TUTORIAL_EVIDENCE_DIR=… node scripts/tutorials/recording/publish.mjs <本次输出目录>` 把成片和海报复制到 `publish.mjs` 里写的版本目录（现在是 `video/v6`），把每段的小结写到证据目录的 `recording/`，并更新 `recordings.json`（图注和文字步骤不动）。
5. **重新生成目录**（`generate-diagrams.mjs`），再运行 `node scripts/tutorials/recording/verify-playback.mjs`：在真实 TutorialPlayer 里不拖动进度地播放每一段，直到自然循环，然后检查暂停、重播、宿主隐藏时停止、减少动态效果、卸载和加载失败后的文字回退。它写出的 `playback-evidence.json` 是 `make-manifest.mjs` 的输入。
6. **重建清单**（`make-manifest.mjs`，旧版本的录像会被判为未引用，用 `TUTORIAL_PRUNE=1` 删除）。

本机的 Playwright 浏览器和 ffmpeg 不在默认的 `%LOCALAPPDATA%\ms-playwright`，而在 Codex 应用的数据目录里（`%LOCALAPPDATA%\Packages\OpenAI.Codex_*\LocalCache\Local\ms-playwright`）；上一轮脚本里写的默认路径是应用内部看到的同一个位置。

`extract-posters.mjs`、`focus-recording.py` 和下面的条目是上一轮（n05）流程留下的，已被上面的流程取代，保留作参考；其中的端口、目录和版本号以当时为准。
4. 实际录制脚本在 docs/work-products/workshop-runtime-guidance-polish/n05/record.mjs，隔离业务服务为同目录 renderer-server.ts。本轮独占前端 5295、fixture 5306；再次运行前先协调端口并使用新的数据根。Vite 的 CHOKIDAR_USEPOLLING=true 避免 Windows 在新 WebM 发布时的 watcher EBUSY。旧 5187/旧任务默认路径不可直接复用。
5. 每次录制使用 N05_RECORD_ROOT 新目录，启动真实 WorkspaceApp，先通过动态 readTutorial 阅读，使用真实点击、输入、接线、运行及持久化。fixture 预先用执行器和评分器建立课程材料/旧通过记录；画面里的旧成绩是真实预备资料，不代表从零零成绩旅程。key 均是无效示例，host 加密保存采用隔离模拟桥；实际绑定仍由生产授权接口完成。不得直接写“已绑定/已通过”状态。
6. focus-frames.py 只按实测目标区域等比例取景；encode-recording.mjs 以真实 CDP 时间编码 VP8/WebM、25fps、yuv420p、无音轨。extract-review.py 从最终编码文件取逐秒全时轴和阶段图。逐秒联系表审阅完整时间范围，再用 verify-playback.mjs 在真实 TutorialPlayer 不 seek、不提前结束地播放到自然循环，记录 timeupdate 和生命周期；只看 poster 不算完整审阅。
7. recordings.json 当前 8 片均 verified，均为 /tutorials/video/v3/。每片有源提交、录制/fixture 脚本、camera/recording/review/playback 证据、posterPhase、回退步骤。extract-posters.mjs 只根据最终 review-index 的阶段时间提取当前 v3 poster，拒绝覆盖历史路径。发布视频、更新 registry、重新验证 hash/playback 后，再运行生成器及 manifest。
8. apps/web/src/tutorials/harness/verify-layout.mjs 覆盖全部页面和五种窗口；n05 的 verify-fit.mjs 追加最终长表单的顶部/底部滚动可达证据。短窗允许正文区滚动，标题/tabs/footer 保持固定；不能仅用媒体高度宣称控件可达。自动静音、暂停重播、隐藏停止、减少动态效果、错误回退和卸载停止均单独检查。
9. verify-git-bytes.mjs 必须设置 TUTORIAL_DATA_ROOT 与 TUTORIAL_EVIDENCE_DIR；只导出当前索引到新的本轮目录，逐项比较工作树/索引 blob/checkout-index 字节，包含 catalog 与 manifest hash。它不会默认写旧任务。

本轮大证据在 D:/CodexTaskData/workshop-runtime-guidance-polish/n05。逐页/逐片结论见 n05 page-audit.md、recording-audit.md 和 media-audit.json。所有失败版本保留，不覆盖旧 profile、旧素材或旧证据。真实外部模型/网页请求为 0。只做受影响生成、类型/lint/测试；最终全量检查和正式 Windows 原生播放由 g01 执行。
