# 教学素材的制作与核对

这里是教学页的内容源文件，以及生成图解、录像和素材清单的工具。产品只读取生成好的目录和随包素材，运行时不依赖这个目录。

- 现在的规模：2 关（第五、六关），15 页入场教学，11 个主题共 31 页，合计 46 页；登记了 2 段录像，都等重录（见第三节），现在没有在用的录像。`contentVersion` 第五关是 2.3.3，第六关是 1.1.0；`introRevision` 第五关是 3，第六关是 1。
- 第一到第四关没有教学页，讲解写在 `apps/web/src/levels/canvas/`。第一关原来的内容和 3 段录像、第二关原来的内容和 1 段录像（`l2-history`）、第三关原来的内容和 1 段录像（`l3-results`）、第四关原来的内容和 1 段录像（`l4-layers`），2026-12-17 删了。
- 产物：目录 `apps/web/src/tutorials/catalog/tutorials.json`；素材 `apps/web/public/tutorials/`（图解 `diagrams/v4`，清单 `media-manifest.json`；现在没有录像文件，重录的发布到 `video/v7`）。

## 文件

| 文件 | 作用 |
| --- | --- |
| `intro-content.mjs`、`topics-content.mjs` | 内容源：入场教学和各主题的文字、图解定义 |
| `level-06-wirings.mjs` | 第六关三张接线图：画哪些组件、接哪些线、各放在哪 |
| `content-data.mjs` | 把两者组合成目录，带上公开资料来源、`uiSourceCommit` 和 `levelSourceCommits` |
| `generate-diagrams.mjs`、`render-diagrams.mjs` | 生成图解和目录。前者是入口，经 tsx 加载后者 |
| `capture-session-cards.mjs`、`source-captures/v4/` | 第五关四类卡片的截图脚本和截图 |
| `make-manifest.mjs` | 重建素材清单 |
| `recordings.json` | 2 段录像的登记表 |
| `recording/`、`encode-recording.mjs` | 录像流程：`record.mjs`、`publish.mjs`、`verify-playback.mjs`。`encode-recording.mjs` 把帧编码成视频，`record.mjs` 在用 |
| `evidence/`、`evidence.mjs` | 核对记录和它的默认位置 |
| `verify-dist.mjs` | 构建后核对 `dist/web` 里的素材和清单与源文件逐字节一致 |

## 通用前提

- Node 24.19.0，在仓库根目录运行。
- **先开页面**：要用浏览器打开页面的脚本（捕获卡片、录制、核对播放）都连 `corepack pnpm dev` 起的 `http://127.0.0.1:5173`。换地址就设 `TUTORIAL_BASE_URL`。
- **浏览器**：默认用 Playwright 的 Chromium。没装就设 `TUTORIAL_BROWSER_CHANNEL=msedge` 用本机的 Edge。
- **核对记录**放在 `evidence/`（`evidence.mjs` 里的默认值，可以用 `TUTORIAL_EVIDENCE_DIR` 改）。`playback-evidence.json` 和 `recording/` 进仓库，因为重建清单要读；其余每次重写，不进仓库。
- `uiSourceCommit` 写在 `content-data.mjs` 里，是图解所依据的产品源码提交，不是素材自己的提交号。界面有变化时，先提交界面，再把它改成那次提交，然后重新捕获卡片：`render-diagrams.mjs` 要求两边一致。后加的关卡如果画了那次提交里还没有的组件，在 `levelSourceCommits` 里单独写它的提交（现在是第六关），前面几关的来源和截图就不用动。

## 一、改了文字或图解定义

1. 改 `intro-content.mjs` 或 `topics-content.mjs`。
   - 版本每关自己写，在 `topics-content.mjs` 里每一关的开头。这一关有任何改动就升 `contentVersion`；入门导览的改动需要学习者重读时，`introRevision` 加一。
2. 生成图解和目录：`node scripts/tutorials/generate-diagrams.mjs`。
   - 第五关的 4 张卡片 PNG 每次重新渲染，没改卡片也可能差几个字节。这时用 `git checkout` 还原它们，再做第 3 步。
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

图里不写学习者会量到的数，该写数的地方画灰块；横条的长短只是示意。第六关的教学窗口和默认阈值是固定的，直接写出来。

| `template` | 画什么 | 另外要写的字段 |
| --- | --- | --- |
| `tokens` | 把问题和回答切成一块块 token | `input`、`output`：用 `\|` 标出切在哪里 |
| `usage` | “运行结果”里回答下面的那行用量 | `sample`：问题和回答 |
| `context` | 一次调用的“上下文”：横条加各部分的清单 | `shares`：各部分的长短；`focus`：每一步突出 `bar`、`list` 或某一部分；可选 `open`（展开的原文）、`numbers`、`position`（第几次调用） |
| `contextRows` | 几次调用的横条上下对比 | `bars`：每条按发送先后列出各部分，`again` 标出哪一段是再发一遍的；可选 `againLabel`、`limit`（上限虚线的位置）、`limitLabel`、`threshold`（再画一条线：`at`、`label`）、`scale`（整个宽度代表多少）。每条上可以写 `frame`：它要放进的窗口有多大，写 `open` 就一直画到图外 |
| `contextWindow` | 第六关的“上下文”：已用、各部分、空闲，还有“下次运行”那一行 | `window`：窗口多大；`shares`：每一步各部分的长短；`focus`：每一步突出 `used`、`nav`、`next` 或某一部分；可选 `threshold`、`next`、`position`、`caption` |
| `compaction` | 一次压缩：压缩前的横条、再调用一次模型、压缩后的横条 | `before`、`after`：两条横条；`old`：哪一段是旧内容 |
| `settings` | 上面是“压缩设置”，下面是压缩以后的横条 | `bar`；`marks`：每项设置管横条的哪一段 |

各部分的名字和颜色写在 `render-diagrams.mjs` 的 `PARTS` 里，要和产品的“上下文”（`apps/web/src/context/`）一致。

另外两个通用的：

| `template` | 画什么 | 另外要写的字段 |
| --- | --- | --- |
| `table` | 小表格，用来并排比较。`labels` 一行一条，写成 `行名\|第一栏\|第二栏`；“还在”“丢了”会画上勾和叉 | 可选 `columns`（表头）、`widths`（各栏宽窄）、`focus`、`undo` 和 `actions`（按钮）、`note` |
| `wiring` | 几个真实组件和它们之间的线 | `wiring`：`level-06-wirings.mjs` 里的一张；`show`：每一步突出哪几条线 |

## 二、重新捕获第五关的卡片

第五关的四类卡片是真实 `SessionKernelEditor` / `LoopEditor` 的只读截图，放在 `source-captures/v4`。

运行 `node --import tsx scripts/tutorials/capture-session-cards.mjs`。脚本先用 `git diff` 核对编辑器源码、`style.css` 和设计令牌与 `uiSourceCommit` 一致，不一致就停。之后做第一节的第 2、3 步。

## 三、重录录像

登记的录像都是真实界面的实录，模型的回复来自演示的回放脚本，示例 key 是无效的。

第 1–5 关换成驿站主线以后（2026-12-16），有 3 段录像里还看得到旧题面：`l3-results`、`l5-sessions`、`l5-model-connection`，`l3-results` 后来随第三关的教学页一起删了。它们在 `recordings.json` 里标成了 `stale`，文件已经从 `public/tutorials/video/` 删掉，对应的页面先用图解。重录并核对以后把状态改回 `verified`。`l4-layers` 看不到旧题面，一直在用，2026-12-17 随第四关的教学页一起删了。第五关的 4 张卡片截图也要在有浏览器的电脑上重新生成（第二节的 `generate-diagrams.mjs`）。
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

2026-12-15 按纯网页版重录过第五关的模型连接，等再录。
