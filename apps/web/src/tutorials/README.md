# 教程模块 API（n02 冻结接口）

本模块只展示教学并记录阅读；不导入课程 store、图编辑器、运行或连接配置 API。正式教材由 n03 在本目录增加 `catalog/` 与 registry；应用入口由 n04 组合。所有对外导出来自 `./index`。

## 内容制作

`defineTutorial(value)` / `createTutorialRegistry(tutorials)` 在模块初始化时校验内容。注册表是按 `levelId` 查找的 `ReadonlyMap`。按数组顺序展示，不能靠字典顺序或标题排序。

```ts
type LevelTutorial = {
  levelId: string; title: string;
  contentVersion: string; // 文案/素材修正，如 1.0.1，不触发再次必读
  introRevision: number; // 初版 1，明确要求重读时才升级
  intro: TutorialSlide[]; // 至少一页；按实际数组长度显示与校验
  topics: TutorialTopic[];
};
type TutorialTopic = { id: string; title: string; slides: TutorialSlide[] };
type TutorialSlide = { id: string; title: string; body: string[]; media: TutorialMedia; layout?: 'split'|'recording'; notice?: string };
```

`body` 为 1–3 段，组件页说明职责、输入输出与使用，必要提醒放 `notice`。页面 ID 在整个关卡唯一；topic ID 在关卡唯一；ID 使用字母、数字、点、连字符、下划线且不能以标点开始。**同一 introRevision 内保留现有 page/topic ID 与 intro 顺序**。`assertTutorialLocation(tutorial, location)` 验证诊断入口的页引用，未知引用抛错。

三类 `TutorialMedia` 都有 `alt: string`、`fallbackSteps: string[]`（完整可读步骤）、`source: string`（素材来源/生成标识）。不支持 HTML、执行回调或远程媒体 URL。

| kind | 额外字段 | 制作要求 |
| --- | --- | --- |
| illustration | `src` | 本地 SVG/PNG/WebP 等静态图 |
| video | `src, poster, mimeType: 'video/webm' \| 'video/mp4'` | 本地静音演示；poster 是完整可读关键帧；无声音轨为宜 |
| motion | `poster, frames: {src, alt, caption, durationMs}[]` | 至少两帧；每帧 500–20000ms；逐步表达因果，带当前步骤说明 |

推荐 n03 将成品放 `apps/web/public/tutorials/…`，引用 `/tutorials/…`，由既有构建复制进 dist/ZIP。也支持 Vite 本地 import 返回的 URL。SVG 应是静态关键帧（不内嵌自主 SMIL/CSS 动画、外链或脚本）；运动由播放器管理，保证隐藏/暂停时完全停止。关键帧可展现消息进入、请求转结果、控制分支点亮、A/B 容器独立变化。`motion.poster` 是减少动态效果时的整体静态说明。`video` 默认自动静音循环；减少动态效果时不自动播放，可手动重播。

`harness/fixture.ts` 是可直接参考的完整 3 页 intro + 3 topic 示例；它不是正式五关内容。`harness/generate-media.mjs` 生成真实本地 SVG 与 WebM。

## 播放器与持久化

```tsx
const store = new TutorialProgressStore(); // 应用生命周期内稳定一次
// 在关卡组件中：
const scope = { workspaceId, origin, levelId: tutorial.levelId,
  introRevision: tutorial.introRevision };
const reading = useTutorialProgress(store, scope, tutorial);
// snapshot === undefined 时仍保持 gate 关闭，不短暂开放工作台。
const snapshot = reading.snapshot;
// 原课程关卡解锁/活动Run处置先于此；不能由教材修改它们。
return snapshot && <TutorialPlayer key={tutorialScopeKey(scope)}
  tutorial={tutorial} mode="intro" progress={snapshot.progress}
  persistence={snapshot.persistence} persistenceMessage={snapshot.message}
  onProgressChange={reading.onProgressChange} onRetrySave={reading.retry}
  onComplete={progress => { /* 会话已完成，可进入；不等待持久写成功 */ }}
  onExit={reason => { /* 必读未完成返回目录；可选教学关闭 */ }}
  returnFocusRef={directoryButtonRef} />;
```

`progress` 受控：`onProgressChange` 必须同步接纳最新值；上面 hook/store 会先同步更新内存，再异步写磁盘。不得仅在 save Promise 完成后更新，避免连续输入使用旧状态。

`TutorialProgress = { visitedPageIds: string[], currentPageId: string, completedAt: string|null, topicPageIds: Record<topicId,pageId> }`。首次 visited 为空。加载或导航不会计已读；媒体/完整失败回退出现后、窗口可见且实际绘制两帧才记录当前页。顺序前进/已读回看；最后页且全部已访问时点击开始才 complete。无计时或视频看完要求。more 不增加 intro 访问/完成状态。持久化 currentPageId/topicPageIds 保留历史位置，但当前显示使用独立会话游标：普通 More 从首主题首页，完成后的 intro 重看从首页，切主题从该主题首页；未完成的首次必读继续合法 currentPageId。重开不清 visitedPageIds/completedAt，也不提高 introRevision。旧课程 visit/成绩不参与判断。

可选 props：

- `target: {topicId, pageId?, requestId}`：mode=more 显式定位；每次重新请求改变 requestId。省略 pageId 到目标主题首页，未知主题/页回退该合法主题首页（未知主题回退首主题）。保留 pageId 是兼容原精确页预览/诊断调用；正式工作台定向入口使用 gate.openMore(topicId)，只传主题。注册精确页引用时可用 assertTutorialLocation 提前验错。
- `visible`（默认 true）：宿主隐藏时设 false；同时自动监听 document.visibilityState。切页/切 topic/关闭自动清理媒体。
- `onPageVisible(location)`：只读观察回调，intro `{mode:'intro',pageId}` 或 more `{mode:'more',topicId,pageId}`。
- `onMediaEvent(event)`：测试/诊断，含 `pageId`、type（play-request/playing/paused/time/error/frame）及可选 currentTime/frame/message。不会触发 Run。
- `exitLabel`、`completeLabel`：L5 等可覆盖“开始搭建”，不改变完成条件。
- `returnFocusRef`：必读必须指向目录控件；可选教学缺省回到触发按钮。外层先保证该目标存在、可聚焦。`onExit('escape'|'close')` 不会产生完成。

`showModal()` 提供真正 modal 与浏览器背景 inert；额外处理 Tab/ShiftTab 与冒泡快捷键。外层仍需按计划暂停画布手势/命令，捕获阶段全局快捷键必须守卫教学状态。左右方向键切页；主题 tabs 内左右键切主题；输入控件保留原按键语义。dialog 不因 timeupdate、业务 polling 或同 scope 阅读保存状态重挂载；显式打开请求使用递增 requestId，每次打开可重新建立显示会话。切关/切 workspace 会关闭旧可选会话，回关后不自动重开。

## Store 故障与关闭

`TutorialScope = {workspaceId, origin, levelId, introRevision}`，每字段独立参与 JSON tuple 键；fixture 与 real 的 origin 必须不同。独立 DB `agent-learning-tutorial-progress-v1`，不访问旧 store。新版不迁移旧成绩为已读。

- `load(scope,tutorial): Promise<TutorialProgressSnapshot>`：成功返回进度；读取故障/不可信记录返回初始进度 + error 提示，其他资料不变。异步旧读取不会覆盖会话新写。快照 `{progress,persistence:'saved'|'saving'|'error',message:string|null}`。
- `save(scope,tutorial,progress)`：同步接纳内存、按版本串行写；Promise 返回真实快照，故障保留会话完成。
- `getSnapshot(scope)` / `subscribe(scope,listener)`：稳定快照与 scope 订阅，通常由 hook 使用。
- `retry(scope)`：重试该 scope 未写入内容。
- `flush(): Promise<{ok:boolean,failures:{scope,message}[]}>`：等待载入/在途写并尝试脏记录；失败明确 `ok:false`。n04 必须将其加入关闭 flush，不能无条件称已保存；不阻止已完成者本会话继续学习。

播放器内置错误条和重试按钮。**完成后关闭播放器时，n04 需在外层继续呈现 snapshot.persistence==='error' 的提示/重试入口**，避免失败通知随 modal 一起消失。如果写入尚未结束，不宣称“已记住”。

`IndexedDBTutorialBackend(name?)` 可用于隔离测试 DB；`close()` 关闭测试连接。可注入 `TutorialProgressBackend {read(key),write(key,progress)}` 验证故障，生产默认 IndexedDB。纯状态函数导出供边界测试，不持有任何执行业务能力。

## 工作台重开接口与媒体布局（workshop-runtime-guidance-polish n02）

`useWorkspaceTutorial` 的 `openMore()`、`openMore(topicId)`、`openIntro()` 原调用保持兼容。分别打开首主题首页、指定主题首页、重看入场首页；required 时 `openIntro()` 仍是继续必读。`TutorialGate` 自行使用 `openRequestId` 区分显式打开，外层不应以 polling/宿主可见性改变 key，也无需更改 controller 生命周期。展示重置本身不产生保存；随后合法翻页仍保存恢复位置。异步写入完成/失败只更新持久状态，不驱动显示游标。

所有布局共用课程页头、常显主题导航、当前页标题和页脚。只有 `.tutorial-content` 滚动；页头、主题、页标题、关闭和翻页不会随内容滚动。video metadata / image load 设置真实源比例；recording 用该比例确定 stage 高度并 `object-fit: contain`。在 <=1200px 窗口将媒体与说明改为纵向且媒体铺满宽度；split 的 <=1100px 转纵向保留。长表单允许内容纵向滚动，不裁源片、不固定570/640px、不隐藏主题或页标题。

n05 继续交付本地静音 WebM/MP4、完整 poster/fallbackSteps。现有1120×520和960×680均保留整幅；测试要求目标尺寸源缩放至少0.7。高表单在短窗需要滚动，录制时关键动作宜保持在可见镜头区域，不依赖隐藏导航取得额外高度。最终素材仍应在播放器中取首帧/关键动作/结果审核；本节点不改源视频、目录正文、introRevision或媒体来源。

当前复用验证脚本支持 `TUTORIAL_BASE_URL`，旧默认5192保持；`harness/verify.mjs` 与 `verify-reduced-motion.mjs` 可通过 `TUTORIAL_EVIDENCE_DIR` 指向新隔离目录。`verify-layout.mjs <evidenceDirectory>` 检查83页与8录像多尺寸几何，`verify-reading.mjs <evidenceDirectory>` 顺序读取26入场页/22主题，并在新浏览器进程用真实More/主题/Next控制验证非首页录像自动播放（raw CDP userGesture:false）。这些均为浏览器证据；正式Windows宿主由g01验证。
