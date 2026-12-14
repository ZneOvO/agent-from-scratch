# tutorials：教学页

每关有一份教学内容，分两部分：

- **入门导览**（`intro`）：第一次进入这一关必须按顺序读完，读完才能操作本关。界面上的按钮叫“继续入场教学 / 重看入场教学”。
- **更多教学**（`topics`）：按主题分组的操作说明，随时可以打开回查。

教学页只展示内容，不改学习者的方案、配置和运行记录。内容本身在 [catalog/](catalog/README.md)。

## 各文件做什么

| 文件 | 内容 |
| --- | --- |
| `TutorialGate.tsx` | 和工作区的接口。`useWorkspaceTutorial` 决定现在要不要弹出教学、能不能操作本关；`TutorialEntry` 是顶栏的“教学”菜单；`TutorialGate` 在需要时渲染播放器 |
| `TutorialPlayer.tsx` | 播放器，一个模态 `<dialog>`：翻页、主题切换、键盘操作、焦点管理、“减少动态效果”开关 |
| `TutorialMedia.tsx` | 一页里的媒体：图解、动态图解、录像；暂停、重播、载入失败时的文字步骤 |
| `progress.ts` | 阅读进度的规则，纯函数：哪一页算读过、能不能翻到某页、能不能完成 |
| `progress-store.ts` | 阅读进度的保存：`TutorialProgressStore`（内存状态、串行写入、重试、`flush`）和 `IndexedDBTutorialBackend` |
| `schema.ts` | 教学内容的 zod 结构和 `createTutorialRegistry` |
| `useTutorialProgress.ts` | 进度的 React hook。现在只有 `harness/` 在用，`TutorialGate.tsx` 自己订阅 store |
| `index.ts`、`tutorials.css`、`gate.css` | 对外导出；播放器和入口的样式 |
| `harness/` | 用自带的示例内容单独打开播放器的页面（端口 5192），和检查布局、阅读、减少动态效果的脚本。不是正式课程内容 |

## 怎么工作

**挂载**：`WorkspaceApp.tsx` 创建一个 `TutorialProgressStore`，对当前关卡调用 `useWorkspaceTutorial`，再渲染 `TutorialGate`。

**必读门槛**：
- 入门导览没读完时，`required` 为真，`WorkspaceApp` 据此禁用画布工作台和第五关页面的操作。
- 第五关有运行在进行、在恢复或有结果没保存时，先不弹出（`sessionTutorialReady`），等空闲后再读。
- 中途退出必读导览会回到课程目录。进度没存好时关页面，浏览器会提示（`beforeunload`）。

**读过的判定**：
- 一页的媒体载入完成，并且弹窗、页面和窗口都可见，才记为读过。
- 没读完之前只能一页一页往后翻，或者跳回读过的页。全部读过并停在最后一页，才能点完成。
- 窗口是否可见看 `document.visibilityState`；桌面版另外看桌面桥接（`bridge.getTutorialVisibility`）。不可见时媒体停止播放。

**媒体**（`TutorialMedia.tsx`）：
- `illustration`：一张图。`video`：静音、循环、自动播放的录像。
- `motion`：几帧图轮流显示，每帧有自己的时长和说明；开了“减少动态效果”时只显示封面。
- 载入失败或 8 秒没载入，改为显示这一页的文字步骤（`fallbackSteps`）和“重试媒体”。
- 媒体路径必须是随站点发布的本地路径，`schema.ts` 会拒绝带协议头或 `..` 的路径。

**进度保存**：
- IndexedDB 数据库 `agent-learning-tutorial-progress-v1`，表 `progress`。
- 键是 `[workspaceId, origin, levelId, introRevision]`。前两项来自 `GET /api/v1/canvas/workspace`。`introRevision` 加一，这一关的入门导览就要重读。
- 保存的内容：读过的页、当前页、完成时间、每个主题停在哪一页。
- 保存失败不挡学习：本次阅读照常进行，界面给出“重试保存阅读进度”。

## 测试

- `progress.test.ts`：进度规则和保存。
- `apps/web/tests/tutorial-gate.test.tsx`、`tutorial-reopen.test.tsx`、`tutorial-host-visibility.test.tsx`：门槛、重新打开、窗口可见性。
- `catalog/catalog.test.ts`：正式内容的检查，现在无法加载，见 [catalog/README.md](catalog/README.md)。
- 运行：`corepack pnpm exec vitest run apps/web/src/tutorials apps/web/tests/tutorial`。

## 相关文档

- 文字怎么写：[学习体验规范](../../../../docs/plans/learner-experience/standards.md)。版式和教学素材：[视觉与交互规范](../../../../docs/plans/ui-refresh-b/visual-spec.md)。图解和录像怎么生成：[scripts/tutorials/README.md](../../../../scripts/tutorials/README.md)。
- 纯网页版迁移时要改的：教学页里关于“加密保存在这台电脑”的文字、受影响的 4 段录像；工作区 ID 合并后，进度键里的 `workspaceId` 也跟着变。见[实施计划](../../../../docs/plans/browser-only/implementation-plan.md)阶段 2、5。
