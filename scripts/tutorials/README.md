# 教学素材的制作与核对

这里是教学页的内容源文件，以及生成图解、录像和素材清单的工具。产品只读取生成好的目录和随包素材，运行时不依赖这个目录。

- 现在的规模：0 关。哪一关都没有教学页：目录 `tutorials.json` 是空数组，没有图解和录像文件，`recordings.json` 里也没有登记的录像。工具都还在，以后哪关再有教学页时用。
- 第一到第四关的讲解写在 `apps/web/src/levels/canvas/`，第五到第九关的讲解在右侧引导里，写在 `apps/web/src/levels/session/`。第一关原来的内容和 3 段录像、第二关原来的内容和 1 段录像（`l2-history`）、第三关原来的内容和 1 段录像（`l3-results`）、第四关原来的内容和 1 段录像（`l4-layers`），2026-12-17 删了。第五、六关原来的内容、2 段录像（`l5-sessions`、`l5-model-connection`）、第五关的卡片截图和第六关的接线图，也是 2026-12-17 删的。
- 产物：目录 `apps/web/src/tutorials/catalog/tutorials.json`；素材 `apps/web/public/tutorials/`（现在只有清单 `media-manifest.json`；图解会写进 `diagrams/v4`，录像发布到 `video/v7`）。

## 文件

| 文件 | 作用 |
| --- | --- |
| `intro-content.mjs`、`topics-content.mjs` | 内容源：入场教学和各主题的文字、图解定义 |
| `content-data.mjs` | 把两者组合成目录，带上公开资料来源、`uiSourceCommit` 和 `levelSourceCommits` |
| `generate-diagrams.mjs`、`render-diagrams.mjs` | 生成图解和目录。前者是入口，经 tsx 加载后者 |
| `make-manifest.mjs` | 重建素材清单 |
| `recordings.json` | 录像的登记表，现在是空的 |
| `recording/`、`encode-recording.mjs` | 录像流程：`record.mjs`、`publish.mjs`、`verify-playback.mjs`。`encode-recording.mjs` 把帧编码成视频。`record.mjs` 现在没有片段，要录时在它的 `jobs` 里加 |
| `evidence/`、`evidence.mjs` | 核对记录和它的默认位置 |
| `verify-dist.mjs` | 构建后核对 `dist/web` 里的素材和清单与源文件逐字节一致 |

## 通用前提

- Node 24.19.0，在仓库根目录运行。
- **先开页面**：要用浏览器打开页面的脚本（录制、核对播放）都连 `corepack pnpm dev` 起的 `http://127.0.0.1:5173`。换地址就设 `TUTORIAL_BASE_URL`。
- **浏览器**：默认用 Playwright 的 Chromium。没装就设 `TUTORIAL_BROWSER_CHANNEL=msedge` 用本机的 Edge。
- **核对记录**放在 `evidence/`（`evidence.mjs` 里的默认值，可以用 `TUTORIAL_EVIDENCE_DIR` 改）。`playback-evidence.json` 和 `recording/` 进仓库，因为重建清单要读；其余每次重写，不进仓库。
- `uiSourceCommit` 写在 `content-data.mjs` 里，是图解所依据的产品源码提交，不是素材自己的提交号。界面有变化时，先提交界面，再把它改成那次提交。后加的关卡如果画了那次提交里还没有的组件，在 `levelSourceCommits` 里单独写它的提交（现在没有），前面几关的来源就不用动。

## 一、改了文字或图解定义

1. 改 `intro-content.mjs` 或 `topics-content.mjs`。
   - 版本每关自己写，在 `topics-content.mjs` 里每一关的开头。这一关有任何改动就升 `contentVersion`；入门导览的改动需要学习者重读时，`introRevision` 加一。
2. 生成图解和目录：`node scripts/tutorials/generate-diagrams.mjs`。
   - 所有图解写进同一个版本目录（`render-diagrams.mjs` 里的 `version`，现在是 `v4`）。
   - 颜色全部取自 `apps/web/src/styles/tokens.css`，卡片样式从 `canvas.css` 读取，节点的位置和连线端点由 `nodeGeometry` 算出。产品里节点尺寸变了，重新生成即可，不用改坐标。
   - 已核对的录像优先于图解，对应页面不生成图解文件。
   - 它同时重写 `tutorials.json`。
3. 重建清单：`node scripts/tutorials/make-manifest.mjs`。
   - 它计算目录的哈希，以及每个素材的引用、字节数和 SHA256。
   - 发现没被引用的文件时会报错并给出数量；确认后设 `TUTORIAL_PRUNE=1` 再跑一次，就会删掉它们。
   - 没有变化的素材沿用原来的来源和 `uiSourceCommit`。
4. 构建后核对素材：`corepack pnpm build`，再 `node scripts/tutorials/verify-dist.mjs`。

### 画 token 和上下文的模板

图里不写学习者会量到的数，该写数的地方画灰块；横条的长短只是示意。现在没有页面用这些模板，留着给以后的教学页。

| `template` | 画什么 | 另外要写的字段 |
| --- | --- | --- |
| `tokens` | 把问题和回答切成一块块 token | `input`、`output`：用 `\|` 标出切在哪里 |
| `usage` | “运行结果”里回答下面的那行用量 | `sample`：问题和回答 |
| `context` | 一次调用的“上下文”：横条加各部分的清单 | `shares`：各部分的长短；`focus`：每一步突出 `bar`、`list` 或某一部分；可选 `open`（展开的原文）、`numbers`、`position`（第几次调用） |
| `contextRows` | 几次调用的横条上下对比 | `bars`：每条按发送先后列出各部分，`again` 标出哪一段是再发一遍的；可选 `againLabel`、`limit`（上限虚线的位置）、`limitLabel`、`threshold`（再画一条线：`at`、`label`）、`scale`（整个宽度代表多少）。每条上可以写 `frame`：它要放进的窗口有多大，写 `open` 就一直画到图外 |

各部分的名字和颜色写在 `render-diagrams.mjs` 的 `PARTS` 里，要和产品的“上下文”（`apps/web/src/context/`）一致。

## 二、重录录像

登记的录像都是真实界面的实录，模型的回复来自演示的回放脚本，示例 key 是无效的。

第 1–5 关换成驿站主线以后（2026-12-16），有 3 段录像里还看得到旧题面：`l3-results`、`l5-sessions`、`l5-model-connection`。它们后来随第三关和第五、六关的教学页一起删了（2026-12-17）。`l4-layers` 看不到旧题面，一直在用，2026-12-17 随第四关的教学页一起删了。现在没有登记的录像。
每次发布换一个新的版本目录（`publish.mjs` 里的 `version`，现在是 `v7`），浏览器缓存里的旧录像就不会被当成新的。

| 环境变量 | 含义 |
| --- | --- |
| `TUTORIAL_RECORD_ROOT` | 录制输出目录，放在仓库外面 |
| `TUTORIAL_FFMPEG` | ffmpeg 的路径。用 Playwright 自带的那个，通常在 `<Playwright 浏览器目录>/ffmpeg-1011/ffmpeg-win64.exe` |

1. **先提交产品源码。** `record.mjs` 要求 `apps/web/src`、`packages` 没有未提交的改动，并把当时的 HEAD 记为每段录像的源提交。
2. **录制**：`node --import tsx scripts/tutorials/recording/record.mjs [片段,片段…]`，不带参数录全部。
   - 先用页面自己的接口把前面的题真的做完，这段不录。
   - 每段都用真实的指针和键盘事件操作，截取 Chromium 实际产生的帧，按量出来的区域裁剪，编码成 VP8/WebM、25fps、无音轨。画面里只多了一个跟随真实指针的标记。
   - 每个阶段留一张原始截图 `raw-<阶段>.png`；海报取自登记的阶段。
3. **审片**：逐段看各阶段截图和海报，也要看整段时间轴上均匀取的画面（`focused/` 里是裁好的帧），不能只看海报。
4. **发布**：`node scripts/tutorials/recording/publish.mjs <录制输出目录>`。只处理这次录了的片段，把成片和海报复制到版本目录，小结写到 `evidence/recording/`，更新 `recordings.json`。有页面报错或外部请求的片段会被拒绝。
5. **重新生成目录**：`node scripts/tutorials/generate-diagrams.mjs`。
6. **核对播放**：`node scripts/tutorials/recording/verify-playback.mjs`。它在真实的 `TutorialPlayer` 里不拖动进度地播放每一段，直到自然循环；再检查暂停、重播、页面隐藏时停止、减少动态效果、卸载，以及加载失败后的文字回退。
7. **重建清单**：`TUTORIAL_PRUNE=1` 加 `node scripts/tutorials/make-manifest.mjs`。被换掉的旧录像会一起删除。

现在没有录像，`v7` 里还没有发布过文件。
