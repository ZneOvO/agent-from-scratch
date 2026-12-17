# catalog：正式教学内容

正式教学页的文字和媒体引用。现在哪一关都没有教学页，`tutorials.json` 是空数组：第一到第四关的讲解在右侧引导里（`levels/canvas/`），第五到第八关在会话页右侧的引导里（`levels/session/`）。播放器和阅读进度见[上一级的 README](../README.md)。

## 文件

| 文件 | 内容 |
| --- | --- |
| `tutorials.json` | 教学内容。**由脚本生成，不要手改** |
| `index.ts` | 用 `levelTutorialSchema` 校验 `tutorials.json`，导出 `productionTutorials`、`tutorialRegistry`、`getLevelTutorial(levelId)` |
| `catalog.test.ts` | 内容检查，见最后一节 |
| `harness.tsx` | 用正式内容单独打开播放器，入口是 `apps/web/tutorial-content.html`（参数 `level`、`page`）。目录空着时没有内容可开 |
| `.gitattributes` | `* -text`：不做换行转换。`media-manifest.json` 里记了 `tutorials.json` 的 SHA-256 |

## tutorials.json 的结构

一个数组，顺序就是课程顺序，现在是空的。每一项：

- `levelId`、`title`；`contentVersion`；`introRevision`，加一会让学习者重读这一关的入门导览；
- `intro`：入门导览的页；`topics`：主题，每个有 `id`、`title`、`slides`。

每一页：`id`、`title`、`body`（1–3 段）、`media`，可选 `layout`（`split` 或 `recording`）和 `notice`。`media` 有三种：`illustration`、`motion`、`video`，都带 `alt`、`fallbackSteps`、`source`。

现在的数量（从 `tutorials.json` 数出，和 `apps/web/public/tutorials/media-manifest.json` 的 `counts` 一致）：

| 关卡 | 入门导览页 | 主题 | 主题页 |
| --- | --- | --- | --- |
| 合计 | 0 | 0 | 0 |

- 共 0 页。有教学页的关，入门导览第一页是 `…-intro-idea`（为什么），最后一页是 `…-intro-task`（任务）。
- 每个主题至少有一页不是静态图解。每页至少 3 条文字步骤。
- 主题 id 被界面用来直接打开某个主题，改名前先搜调用处。

## 内容从哪里来

源头在 `scripts/tutorials/`，完整流程见[那里的 README](../../../../../scripts/tutorials/README.md)。录像的脚本要用 Playwright 的浏览器或本机的 Edge。

1. `intro-content.mjs`（入门导览）和 `topics-content.mjs`（各主题）：文字和图解模板。`content-data.mjs` 把两份合成一份目录。
2. `generate-diagrams.mjs`（实际逻辑在 `render-diagrams.mjs`）：
   - 读产品里真实的 `ComponentGraphic`、`nodeGeometry` 和 `tokens.css`，画出图解，写进 `apps/web/public/tutorials/diagrams/v4/`；
   - 把录像登记（`recordings.json`）并进来，写出 `tutorials.json`。`contentVersion` 和 `introRevision` 取自 `topics-content.mjs`，每关自己写；
   - 把每页画了哪个组件、哪些端口写到 `scripts/tutorials/evidence/page-media-map.json`（不进仓库）。
3. `make-manifest.mjs`：重建 `media-manifest.json`（数量、字节数、每个文件的 SHA-256），发现没被引用的素材会报错。

## 媒体资源

- 都在 `apps/web/public/tutorials/` 下，页面里用 `/tutorials/...` 引用。现在没有素材文件，只有清单 `media-manifest.json`。
- 图解写进 `diagrams/v4/`，录像发布到 `video/v7/`。目录名里的 `v4`、`v7` 是版本。界面变了要重做素材时换一个新的版本目录，避免用到缓存里的旧文件。

## catalog.test.ts 检查什么

五个用例：

- 目录是空的：`tutorialRegistry` 里没有关卡，内容源 `content-data.mjs` 的 `levels` 也是空的；
- `tutorials.json` 的页面顺序、标题和正文与内容源一致；
- 图解里画的端口都是组件真实存在的端口；
- 接线图只连真实的端口；
- 引用的每个媒体文件都存在，SVG 里没有脚本、动画标签和外部链接；素材清单列的正好是这些文件，`catalogSha256` 是这份 `tutorials.json` 的。

目录空着时，后四条在空列表上照样跑。阅读进度、入口和重看的测试用 `apps/web/src/tutorials/harness/fixture.ts` 里的示例教学，不依赖正式内容。

"每页画了哪个组件、哪些端口"直接取自内容源 `scripts/tutorials/content-data.mjs`。`scripts/tutorials/` 下的内容源文件现在被测试导入，改名或挪位置前先看这个测试。
