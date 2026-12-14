# 教学素材的制作与核对

这里是教学页的内容源文件，以及生成图解、录像和素材清单的工具。产品只读取生成好的目录和随包素材，运行时不依赖这个目录。

- 现在的规模：5 关，26 页入场教学，22 个主题共 54 页，合计 80 页；8 段录像。`contentVersion` 2.1.0，`introRevision` 2。
- 产物：目录 `apps/web/src/tutorials/catalog/tutorials.json`；素材 `apps/web/public/tutorials/`（图解 `diagrams/v4`，录像 `video/v6`，清单 `media-manifest.json`）。

## 文件

| 文件 | 作用 |
| --- | --- |
| `intro-content.mjs`、`topics-content.mjs` | 内容源：入场教学和各主题的文字、图解定义 |
| `content-data.mjs` | 把两者组合成目录，带上公开资料来源和 `uiSourceCommit` |
| `generate-diagrams.mjs`、`render-diagrams.mjs` | 生成图解和目录。前者是入口，经 tsx 加载后者 |
| `capture-session-cards.mjs`、`source-captures/v4/` | 第五关四类卡片的截图脚本和截图 |
| `make-manifest.mjs` | 重建素材清单 |
| `recordings.json` | 8 段录像的登记表 |
| `recording/`、`encode-recording.mjs` | 录像流程：`server.ts`、`record.mjs`、`focus-frames.py`、`publish.mjs`、`verify-playback.mjs`。`encode-recording.mjs` 把帧编码成视频，`record.mjs` 在用 |
| `verify-dist.mjs` | 构建后核对 `dist/web` 里的素材和清单与源文件逐字节一致 |

## 通用前提

- Node 24.19.0，在仓库根目录运行。
- **必须设置 `TUTORIAL_EVIDENCE_DIR`**：脚本把核对记录写到这里，没设就报错。发布录像、核对播放、重建清单这三步要用同一个目录，因为 `recordings.json` 会记下其中 `playback-evidence.json` 的路径。
- 浏览器：需要 Playwright 的 Chromium。本机没有装的话，设 `TUTORIAL_BROWSER_CHANNEL=msedge` 用已安装的 Edge。生成、捕获、录制和核对播放的脚本都认这个变量。
- `uiSourceCommit` 写在 `content-data.mjs` 里，是图解所依据的产品源码提交，不是素材自己的提交号。界面有变化时，先提交界面，再把它改成那次提交。

## 一、改了文字或图解定义

1. 改 `intro-content.mjs` 或 `topics-content.mjs`。
2. 生成图解和目录：`node scripts/tutorials/generate-diagrams.mjs`。
   - 所有图解写进同一个版本目录（`render-diagrams.mjs` 里的 `version`，现在是 `v4`）。
   - 颜色全部取自 `apps/web/src/styles/tokens.css`。SVG 经 `<img>` 显示时读不到页面的自定义属性，所以生成时把每个 `var()` 换成实际值。
   - 卡片样式按整条规则从 `canvas.css` 读取。节点的位置、缩放和连线端点由 `nodeGeometry` 算出：产品里节点尺寸变了，重新生成即可，不用改坐标。
   - 已核对的录像优先于图解，对应页面不生成图解文件。
   - 它同时重写 `tutorials.json`，并把 `page-media-map.json` 写到 `TUTORIAL_EVIDENCE_DIR`。
3. 重建清单：`node scripts/tutorials/make-manifest.mjs`。
   - 它计算目录的哈希，以及每个素材的引用、字节数和 SHA256。
   - 只有目录引用到的素材随包分发。发现没被引用的文件时脚本会报错并给出数量；确认后设 `TUTORIAL_PRUNE=1` 再跑一次，就会删掉它们。
   - 没有变化的素材沿用原来的来源和 `uiSourceCommit`。

## 二、重新捕获第五关的卡片

第五关的四类卡片是真实 `SessionKernelEditor` / `LoopEditor` 的只读截图，放在 `source-captures/v4`。

1. 启动一个从源码提供前端的开发服务，例如 `tests/integration/level05/e2e/server.ts`，把它的地址填进 `TUTORIAL_BASE_URL`（不设时用 `http://127.0.0.1:5295`）。
2. 运行 `node --import tsx scripts/tutorials/capture-session-cards.mjs`。脚本先用 `git diff` 核对编辑器源码、`style.css` 和设计令牌与 `uiSourceCommit` 一致，不一致就停；通过后把截图和 `manifest.json` 写回 `source-captures/v4`。
3. 再做第一节的第 2、3 步。卡片按原比例放进 520 高的画布，过高时等比缩窄。

## 三、重录录像

8 段录像是产品真实界面的实录，现在这批是学习体验改版后按新界面重录的。每次重录换一个新的版本目录（`publish.mjs` 里的 `version`，现在是 `v6`），免得桌面应用的 WebView 拿缓存里的旧视频。

| 环境变量 | 用在哪 | 含义 |
| --- | --- | --- |
| `TUTORIAL_RECORD_DATA` | `server.ts` | 一个新的空目录，放这次录制的数据 |
| `TUTORIAL_RECORD_ROOT` | `record.mjs` | 录制输出目录 |
| `TUTORIAL_FFMPEG` | `record.mjs` | ffmpeg 的路径。用 Playwright 自带的那个，通常在 `<Playwright 浏览器目录>/ffmpeg-1011/ffmpeg-win64.exe` |
| `TUTORIAL_PYTHON` | `record.mjs` | 装了 Pillow 的 Python |
| `TUTORIAL_RECORD_PORT` | 三个脚本 | 可选，前端端口，默认 5295 |

1. **先提交产品源码。** `record.mjs` 要求 `apps/web/src`、`apps/server`、`packages` 没有未提交的改动，并把当时的 HEAD 记为每段录像的源提交。
2. **启动隔离服务**：`node node_modules/tsx/dist/cli.mjs scripts/tutorials/recording/server.ts`。
   - 它用真实的应用核心、注册表和桌面后端。模型和网页请求由本地替身应答。"已保存连接"放在内存里，有 alpha、beta 两个示例，密钥是无效的。
   - 前端由 Vite 从源码提供，地址 `http://127.0.0.1:5295`。
3. **录制**：`node scripts/tutorials/recording/record.mjs [片段,片段…]`，不带参数录全部。
   - 每段都用真实的指针和键盘事件操作真实界面，截取 Chromium 实际产生的帧，按量出来的区域裁剪，编码成 VP8/WebM、25fps、无音轨。画面里只多了一个跟随真实指针的标记，不替换任何控件或内容。
   - 每个阶段留一张原始截图 `raw-<阶段>.png`；海报取自登记的阶段。
   - 每段的 `recording.json` 里有 `apiFailures`，记下录制期间失败的接口请求。画面上出现报错条时，用它查是哪个请求。
4. **审片**：逐段看各阶段截图和海报，也要看整段时间轴上均匀取的画面，不能只看海报。Playwright 自带的 ffmpeg 滤镜很少，拼联系表要先用 ffmpeg 逐帧取图，再用 Pillow 拼。
5. **发布**：`node scripts/tutorials/recording/publish.mjs <本次输出目录>`。
   - 把成片和海报复制到版本目录，把每段的小结写到 `TUTORIAL_EVIDENCE_DIR` 的 `recording/` 下，并更新 `recordings.json`。图注和文字步骤不动。
   - 有页面报错、外部请求，或者发生过真实模型、网页调用的片段会被拒绝。
6. **重新生成目录**：`node scripts/tutorials/generate-diagrams.mjs`。
7. **核对播放**：`node scripts/tutorials/recording/verify-playback.mjs`，隔离服务要开着。
   - 它在真实的 `TutorialPlayer` 里不拖动进度地播放每一段，直到自然循环；再检查暂停、重播、宿主隐藏时停止、减少动态效果、卸载，以及加载失败后的文字回退。
   - 它写出的 `playback-evidence.json` 是 `make-manifest.mjs` 的输入。
8. **重建清单**：`node scripts/tutorials/make-manifest.mjs`。旧版本目录的录像会被判为未引用，用 `TUTORIAL_PRUNE=1` 删除。

## 现在直接跑会碰到的问题

- `uiSourceCommit`（`9b2629e…`）不在这个仓库的 git 对象库里。`capture-session-cards.mjs` 的 `git diff` 核对要等它改成现有的提交才能过。改了之后必须重新捕获卡片：`render-diagrams.mjs` 要求 `source-captures/v4/manifest.json` 里记的提交和它相同。
- `recordings.json` 里每段录像的 `playbackEvidence` 指向 `docs/work-products/learner-experience/media/playback-evidence.json`，仓库里没有这个文件，`make-manifest.mjs` 读不到。按代码，把 `TUTORIAL_EVIDENCE_DIR` 设成这个目录再跑一遍 `verify-playback.mjs`，就会重新写出它。
- `apps/web/src/tutorials/catalog/catalog.test.ts` 读的 `page-media-map.json` 是第一节第 2 步的产物，但它读的是写死的旧路径，见 [tests/README.md](../../tests/README.md)。
- 录像流程依赖将被删除的代码：`recording/server.ts` 导入 `apps/server` 和 `tests/fixtures/canvas.ts`，`record.mjs` 导入 `tests/integration/canvas-onboarding-gate/read-tutorial.mjs`。按[实施计划](../../docs/plans/browser-only/implementation-plan.md)阶段 5，要重录受影响的 4 段（第一关 3 段、第五关 1 段），届时这两个脚本要先改。

## 更早一轮留下的脚本

`extract-posters.mjs`、`focus-recording.py`、`contact-sheets.py`、`verify-git-bytes.mjs`、`verify-targeted-media.mjs` 是更早一轮录制流程留下的，已被上面的流程取代。其中的端口、目录和版本号以当时为准。那一轮的流程说明不在本文里；本文改写前的版本可以用 `git show b864570:scripts/tutorials/README.md` 查看。
