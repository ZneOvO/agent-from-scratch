# catalog：正式教学内容

第 1–5 关教学页的全部文字和媒体引用。播放器和阅读进度见[上一级的 README](../README.md)。

## 文件

| 文件 | 内容 |
| --- | --- |
| `tutorials.json` | 教学内容。**由脚本生成，不要手改** |
| `index.ts` | 用 `levelTutorialSchema` 校验 `tutorials.json`，导出 `productionTutorials`、`tutorialRegistry`、`getLevelTutorial(levelId)` |
| `catalog.test.ts` | 内容检查，现在无法加载，见最后一节 |
| `harness.tsx` | 用正式内容单独打开播放器，入口是 `apps/web/tutorial-content.html`（参数 `level`、`page`） |
| `reading-harness.tsx`、`reading.html` | 单独验证必读门槛和进度保存 |
| `.gitattributes` | `* -text`：不做换行转换。`media-manifest.json` 里记了 `tutorials.json` 的 SHA-256 |

## tutorials.json 的结构

一个数组，五项，顺序就是课程顺序。每一项：

- `levelId`、`title`；`contentVersion`，现在都是 `2.1.0`；`introRevision`，现在都是 `2`。加一会让学习者重读这一关的入门导览；
- `intro`：入门导览的页；`topics`：主题，每个有 `id`、`title`、`slides`。

每一页：`id`、`title`、`body`（1–3 段）、`media`，可选 `layout`（`split` 或 `recording`）和 `notice`。`media` 有三种：`illustration`、`motion`、`video`，都带 `alt`、`fallbackSteps`、`source`。

现在的数量（从 `tutorials.json` 数出，和 `apps/web/public/tutorials/media-manifest.json` 的 `counts` 一致）：

| 关卡 | 入门导览页 | 主题 | 主题页 |
| --- | --- | --- | --- |
| `connect-model` | 5 | 4 | 12 |
| `compose-messages` | 5 | 4 | 8 |
| `call-tools` | 4 | 4 | 8 |
| `build-loop` | 5 | 5 | 11 |
| `session-control` | 7 | 5 | 15 |
| 合计 | 26 | 22 | 54 |

- 共 80 页：41 页图解、31 页动态图解、8 页录像。每关的入门导览第一页是 `…-intro-idea`（为什么），最后一页是 `…-intro-task`（任务）。
- 每个主题至少有一页不是静态图解。每页至少 3 条文字步骤。
- 主题 id 被界面用来直接打开某个主题，改名前先搜调用处。

## 内容从哪里来

源头在 `scripts/tutorials/`，完整流程见[那里的 README](../../../../../scripts/tutorials/README.md)。脚本要设置环境变量 `TUTORIAL_EVIDENCE_DIR`，并且要用 Playwright 的浏览器。

1. `intro-content.mjs`（入门导览）和 `topics-content.mjs`（各主题）：文字和图解模板。`content-data.mjs` 把两份合成一份目录。
2. `generate-diagrams.mjs`（实际逻辑在 `render-diagrams.mjs`）：
   - 读产品里真实的 `ComponentGraphic`、`nodeGeometry` 和 `tokens.css`，画出图解，写进 `apps/web/public/tutorials/diagrams/v4/`；
   - 把录像登记（`recordings.json`）并进来，写出 `tutorials.json`。`contentVersion` 和 `introRevision` 写死在这个脚本里；
   - 把每页画了哪个组件、哪些端口写到 `TUTORIAL_EVIDENCE_DIR` 下的 `page-media-map.json`。
3. `make-manifest.mjs`：重建 `media-manifest.json`（数量、字节数、每个文件的 SHA-256），发现没被引用的素材会报错。

## 媒体资源

- 都在 `apps/web/public/tutorials/` 下，页面里用 `/tutorials/...` 引用。现在 190 个文件：`diagrams/v4/` 174 个（170 个 SVG、4 个 PNG），`video/v6/` 16 个（8 段 WebM 录像和 8 张封面 PNG）。
- 目录名里的 `v4`、`v6` 是版本。界面变了要重做素材时换一个新的版本目录，避免用到缓存里的旧文件。

## catalog.test.ts 现在无法加载

- 它在文件顶部读取 `docs/work-products/canvas-teaching-content-refinement/n04/page-media-map.json`。这个文件已经不在仓库里，所以整个测试文件加载失败，三个用例都不运行。
- 三个用例检查：关卡顺序、每关页数、主题 id 和禁用的旧说法；图解里画的端口都是组件真实存在的端口（只有这一条要用 `page-media-map.json`）；引用的每个媒体文件都存在，SVG 里没有脚本、动画标签和外部链接。
- 修法：重新运行 `generate-diagrams.mjs` 得到 `page-media-map.json`，放到固定的测试夹具位置，再改测试里的路径。背景见[实施计划](../../../../../docs/plans/browser-only/implementation-plan.md)第 10 节的基线记录。
