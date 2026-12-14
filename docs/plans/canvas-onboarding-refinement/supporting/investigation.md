# 只读调查与基线

日期2026-11-01（America/New_York）。本轮只调查，不安装依赖、不运行产品测试、不访问个人profile/key、不修改产品代码。

## 最新交付

主仓master仍为fccea5ce2fc102f86409c291e608a54e40ab48af，不包含上轮视觉施工。最新交付候选为8e0fdc02ad0c023e1f59005c35ef71ef83c027c7，位于C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/canvas-visual-task-r1，分支codex/canvas-visual-task-r1；调查时工作树干净，未发现适用AGENTS.md。

旧执行state为ready_for_user_merge_decision。新计划应从最新候选建立新任务树，不能从旧master重做，也不自动合并旧候选。旧计划、执行状态、profile、证据和工作树全部保留。

上轮ZIP：C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/canvas-visual-g01/release/AgentLearning-0.3.0-windows-x64-20261101T174718Z.zip，记录SHA256 fa53463de30732d79f8e3e386f7628a9839193dc564e1cf455c70b39aadeaee2，388924660 bytes。生产源797c8ac…，最终检查bf4dee3…：97测试文件/976测试、pnpm check退出0。另有19桌面专项、12原生交互组。该证据证明旧验收通过，不否定本次用户指出的具体体验缺口。

实测宿主Windows11、系统150%、DPI awareness0、WebView2 DPR1；实际逻辑客户区1440×900/1366×768分别对应物理2160×1350/2049×1152。旧PrintWindow黑边图不是150%桌面合成后的字体证据，100/125%未原生实测。新计划保持如实记录。

## 端口、箭头、拖出与回收

以下路径相对最新候选：

- sharedcanvas/geometry.ts的nodeGeometry固定宽196、输入x=0/输出x=196、垂直间距36。canvas.css中的透明容器无实体边框，图形居中：LLM宽90、默认108、组装124、分支116。模型实体两侧距锚点约53个画布单位，这是悬浮感的具体结构来源。
- routing.ts routeCanvas把路径终点画到socket中心。TeachingCanvas的BaseEdge marker为ArrowClosed、16×16、没有ref偏移。已核对本地@xyflow/react12.10.2依赖：顶点0,0、refX/refY=0、markerUnits默认strokeWidth，因此箭头尖端与端口中心重合。圆/方socket由canvas.css伪元素绘制，空间重合已证实；具体遮挡程度因选中态z-index变化，不能说所有状态完全遮住。
- 现有原生reference-llm-edit-1440x900.png可见端口和实体间留白、部分箭头重合，相关源文件从该包到候选没有差异。没有重新运行现场复现。
- TeachingCanvas组件箱HTML draggable只设置dataTransfer，未设置drag image，也无组件随指针overlay；实际add只在drop发生。不能据此断言宿主完全没有默认拖影，但没有应用控制的组件形状预览。
- onNodeDragStop命中insideShelf即removeElements；recycling状态/CSS/文案明确实现拖回删除。取消此功能还须改相应harness和教学文案。
- 候选未覆盖autoPanOnNodeDrag。同版本依赖默认true/speed15，@xyflow/system0.0.76在距边40px及越界仍计算平移，画布DOM不含组件箱。仅删回收不解决越界自动平移；具体视野方向为代码推导，尚未现场复现。

端口样式不能仅CSS平移：routeCanvas、endpointPoint、吸附/重接和几何都要共享同一socket中心；可见箭头终止于socket外缘前，而逻辑连接/重接仍以socket中心为准。

## 教学入口与数据

- WorkspaceApp.tsx openLevel及启动恢复是入口；第1–4关挂CanvasWorkbench，第5关SessionWorkspace。旧TeachingContent/firstVisitPrompt/saveTeachingVisit仅在LegacyLevelWorkspace使用，扩展旧教材组件无法覆盖当前主路径。
- CanvasWorkbench只有目标/提示等折叠区。其语义update会影响当前方法编译/评测，阅读标记不能经语义图更新写入。
- 服务端canvas/service.ts teachingProgress是基于真实Run评测的教学轮次；解锁和N/N有服务端校验。新“已读完”不得复用它或跳过实际任务。
- TeachingVisit旧schema仅draftId/contentId/position/updatedAt；没有页访问集、完成或内容版本。CanvasLearningDraft.teachingState已被L4使用，seenCompletion代表通关反馈，不是教程完成。
- 第五关controller以WorkspaceServices为生命周期，切离只隐藏、不卸载；旧sessionFamiliar仅熟悉程度。阅读覆盖层必须保留观察、停止/恢复和后台队列边界。
- 桌面固定origin/profile及flush支持本地持久记录。使用独立非语义TutorialProgressStore，以workspace+origin+level+introRevision隔离。Q4已确认：不把旧visit或成绩当已读，已有进度也补看一次新教程，保留全部原资料。

## 媒体与旧内容

已有public/teaching/connect-model下两SVG（request-flow、account-route）和一张official-sign-in.png；无视频。旧截图仅2026-09-09未登录页，不是完整注册/key创建实操。旧文包含单LLM骨架、底部教学、自动切tab等过时路径，新教学须按当前主路径重写。

TeachingContentSchema只有markdown/images，没有页/topic/video/poster/caption。建议新的结构化教程manifest，避免把video HTML塞进TeachingMarkdown。vite public→dist/web→Windows ZIP递归打包可复用；实际codec、静音自动播放、离线加载、暂停和异常回退尚需真实WebView2验收。

## 可复用测试

geometry.test.ts（缩放0.8/1/1.5/2与24px有效目标）、routing.test.ts（11/20、30/60和128/512有界路径）、gestures.test.ts（吸附与原子撤销）。现有harness/interaction-journey.mjs及tests/integration/canvas-g01/native.mjs有真实拖出/回收，需更新回收预期并新增拖动首帧、过程预览、越界期间viewport断言。旧pointer-journey使用旧edgeupdater选择器，不直接照搬。

ComponentDetails及其harness已有原生modal/focus trap/返回焦点/polling稳定；canvas-workshop、canvas-store、platform-initialization、session-control测试可覆盖教学阅读状态与恢复。增加intro不会改变旧方法/评分身份，原课程fixture需以真实阅读事件走过入口，不能仅给标记置true冒充端到端验证。
