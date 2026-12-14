# 只读调查：组件、教程、任务与输出限额

2026-11-02，全部源码引用相对D:/CodexWorktrees/canvas-teaching-content-refinement/task，HEAD ca08e4b6017cd3824275450e5da7f89a3124dff2。两名事实调查代理均请求gpt-6-astra/xhigh；未执行实现。以下不是已通过的新产品验收。

## 教程定位

TutorialGate.tsx:36/40显式打开More/Intro不重置位置；TutorialPlayer.tsx:41默认首topic，:50仍读currentPageId/topicPageIds；:123切topic不归零。progress.ts保存visitedPageIds/currentPageId/completedAt/topicPageIds，完成事实不能因为主动重看而清空。首次必读顺序访问与末页显式开始保留；保存失败内存状态与flush错误继续透明。

recording布局8页：l1-connection-fields、l1-connection-reuse、l1-canvas-drag、l2-history-action、l3-result-details、l4-layers、l5-create-ab、l5-model-instance。

TutorialPlayer.tsx:52/117将recording主题tabs转成默认收起details；tutorials.css:90/96隐藏课程行及页内标题，:92绝对定位主题入口；stage最低570px，宽度<=1100改纵向640px。L2目标页目录tutorials.json:705–728，源生成scripts/tutorials/topics-content.mjs:339。源片1120×520/20.44s；8片中3片960×680，其余1120×520，不能统一巨幅固定高度。

旧1366×768截图D:/CodexTaskData/canvas-teaching-content-refinement/n05/player-final/l2-history-real-history-1366.png可见折叠导航；1024×662截图同目录l2-history-1024.png显示内部滚动。二者为历史证据，不是本轮重现。

旧测试需改：cold-resume.mjs:6、native/verify.mjs:49要求More恢复非首页，和新语义冲突；保持自然自动播放检查，改新入口路径。harness/verify.mjs:82–83同次切topic记页也需改；:75未完成首次续读保留。复用tutorial-gate、progress、tutorial-host-visibility；不能通过清空IndexedDB/修改completedAt实现归零。

旧83页检查仅1440×900、seek暂停帧，主要断言footer和横向溢出；未检查主题tabs/标题几何。新验收应对8recording页面在1440×900、1366×768、最小1008×661以及1100断点两侧检查页头/主题/页标题/关闭/翻页不被媒体覆盖；加载前poster、自然播放、展开正文、坏媒体、保存错误、缩放窗口均覆盖代表案例。只改布局无需重录未变源片；但组件/工作台样式改变后应逐片判定真实录像和图解是否过期，来源hash如实保留。

## 组件与真实运行

teaching.ts:12–24为11种真实组件。ComponentGraphic.tsx:22–43实际使用component-assembly，canvas.css:114–144才是主要样式；旧shape规则并非真实画布。geometry.ts宽196、port row36、最小编辑缩放0.8、命中至少24屏幕px。状态动画不能移动节点/Handle或改socket几何；保留用户布局、接线类型验证、双端重接和拖动首帧。

CanvasObservation(state.ts:50)无events；TeachingCanvas.tsx:336–339以最新activation.outputs与整体run.status推导状态，无法完整区分取消/断流等。CanvasWorkbench.tsx:218–220每500ms读完整证据。边没有观察态。

现有/events SSE支持Canvas（application.ts:535–560，100ms pump），有runId/seq/nodeId/activationId及started/completed/delta/diagnostic/terminal（contracts/runtime.ts:33–45）。observer.ts:41–78已有gap/cursor/generation隔离，但其旧IndexedWorkspace存储不能原样强塞新Canvas。

只读投影以runId+activationId区分循环执行；history.loop一个用户节点对应多个runtime角色。控制边用证据controlEdges+sourceMap.edges，跳过userEdgeId=null的编译内部边；数据线以消费者activation.sources.producerActivationId及sourceMap.dataEdges判定实际传递，不点亮未消费扇出。快速步骤可以“刚执行”短暂强调，不虚构running或延迟执行器。断流/gap停止宣称实时；终态、切关/Run、历史恢复清掉活动动画。

L5的SessionKernelEditor.tsx:85仍用LoopEditor；后者113–120原简单符号标题、DOM测量端口。SessionKernelEditor:63–71已有事件pending activation。统一视觉需覆盖此renderer及只读composite展开，不能替换成不支持反编译的sharedcanvas/session-adapter。

## 工作台任务和状态

CanvasWorkbench.tsx:398–409的workbench-controls拆成help/limits/tasks/input/tools，多数内容隐藏；canvas-workbench.css:24–27固定33px行，展开absolute右对齐580px覆盖。任务数据在packages/levels/src/canvas-tasks.ts，公开题有input/requirements/expected；教学提示来自Workbench与loop-teaching，需集中投影当前阶段而非硬编码一个关卡总目标。

setNotice在启动时写“本次运行已启动”（Workbench:248），运行终态来自reader刷新未同步该文案，:399同时显示两者，解释用户截图“运行失败”与过期启动提示共存。重整状态来源不应抹去持久化失败、启动未知、旧记录与评测阻断等重要区别。

任务卡推荐纯投影接口identity/title、phase/owner、带来源inputs、requirements、progressLabel、nextActions、helpTopicId。不新增业务命令或本地“完成”判断。公开题直接读服务端CanvasTask.input/requirements/expected，不回退教学draft.currentInput。L2前三轮必须从已通过Run真实target和response显式追加历史，下一轮清空输入的原行为保留；示例不是实际输入。L4第二轮history来自服务端校验sourceRunId，不能把客户端空history显示为没有历史。loopTeaching可提供纯显示目标/要求，原render及loopAdvance沿用锁/持久化/同轮校验。

旧栏能力必须有新落点：输入历史编辑、公开预设历史只读、L2追加下一轮、L4源Run/换轮、L3/L4共享工具用途/schema确认、连接状态/重试/定位、token非法值定位、探索调用预算及定向帮助。ComponentDetails的onRequestSharedSettings当前查details[data-settings]，需迁移到新入口，不能保留隐藏旧DOM骗过tests。

L5任务来自SESSION_ROUNDS、sessionRoundLesson(goal/action/observe/wiring)、sessionArtifactFormat；sessionRoundInput只是模板。SessionWorkspace:69的texts按selectedSession:round保存编辑原文，接受提交后清空；运行卡不能只绑定编辑框。已提交输入需从archive.inputs按agentSessionId+consumedByRunId+kind精确匹配，显示草稿/已提交/活动输入来源。选中B而A运行时分别标明，不拿B输入描述A；未选择会话不默认虚构A。轮次观察门槛不是第五轮正式交付，四份A/B材料仍需原同配置规则。

L5右侧卡应在教学/内核/会话/交付四tab共同父布局，保持SessionWorkspace与sessionControllerRef实例，不因切页或卡片重建Run/队列/草稿。会话页已有250px左列表，需检查三列小窗口的空间，不挤没中央工作区。原教程首屏修复选择器不能被新布局回退。

复用canvas-workbench/journey、canvas-loop/journey、session-input-presentation、session-teaching-presentation、level05/e2e/course及native/session行为，迁移旧折叠summary选择器；新增逐关/轮/当前题/A-B输入来源和异步scope反例。L2真实历史影片明确录了旧折叠栏，必需重录；L5影片是否重录取决于输入区实际变化，其余逐片核镜头。播放器CSS本身不构成全片重录理由，但变更后的真实UI需要对应成片。

## 输出限额与兼容

contracts/runtime.ts:15–19 L1/L3=512、L2=1024；contracts/tool-loop.ts:9 L4=2048；contracts/session.ts:23–25 L5=4096。CanvasWorkbench:409新LLM取关卡cap，sharedcanvas/state.ts:14 fallback512。旧starter与文本有硬编码，需要针对性更新，不全仓替换1024（大量为bytes/窗口尺寸）。

旧草稿config没有default provenance，不能把等于旧默认的值推定为未编辑。复制保留原token；跨关继承也保留，L2→L3原有1024>512会报错且测试要求不静默修正。L4→L5导入却在session-control.ts:62无条件写4096，必须调整以符合新默认/旧值保留策略。

限制贯穿详情校验configuration.ts:54、compiler.ts:155、runtime.ts:523、integrations/model.ts:102；最终原样发送max_tokens。schema可容纳8192，单改UI而不改cap会被拒。

前四关探索预算模型2–6次/默认4、工具4、总300s，单模型60s；L1–3 context24000 code points，L4 197632。L5模型2–8/默认6、工具4、总600s、单模型120s、context290816。没有Run总output token cap；请求体512KiB、事件10MiB、runtime证据32MiB及持久证据64MiB仍有界。此次提高token默认不自动扩大时间、调用次数、工具权限或context/body限制，length仍不能通过评测。

createMethodRevision(authoring/canvas.ts:143–149)把limits包含进hash；lastPassedExecution(service.ts:215–222)及evaluateRun(:233–234)用当前limits重编译并检查hash/program/sourceMap。因此直接改cap会使旧通过版导出、L4→L5继承和旧未评测Run失败。旧服务存储有可信HMAC快照及limits，可作为版本化预算兼容的输入；不能允许客户端任意送limits绕开限制。

L5configurationFingerprint(authoring/session.ts:14–23)还包含L5自身完整level、教学资源和course依赖内容。course内容实际仅为metadata及各关id/version（levels/src/index.ts:24），不是全五关manifest正文；仅改L1–4数值不会因其正文而改变L5，但改course元数据/版本/关卡版本会。L5自身level和教学以及execution-profile limits变化仍会改变指纹，仅回填旧4096不够；需设计可信旧profile依赖快照或受控legacy profile注册，不能从hash里删除limits或改写旧成绩来绕过。package validation及L5评分还固定level.version=1.0.0，不宜为预算直接升级整个关卡版本。

2026-11-02查阅DeepSeek官方Chat Completions文档：https://api-docs.deepseek.com/api/create-chat-completion/ 。当前max_tokens允许1–393216，非思考模式缺省8192；同时受输入加输出的模型上下文限制。它支持8192请求，不证明每次8192足够或所有自定义服务都支持。官方模型页https://api-docs.deepseek.com/quick_start/pricing/当前模型id为deepseek-flash；本轮不更改已正确的预设名，不改思考模式或偷偷做真实探测。

可复用canvas-output-limits、canvas-execution、canvas-durability、canvas-runs、SessionKernelEditor、reward-compatibility、context-sizing；应补旧未评测Run和完整L4通过版跨升级fixtures、显式低值保留、新建/复制/继承矩阵、8192真实出站字段与8193拒绝、L5旧指纹/现行执行预算隔离。所有请求使用离线fixture。
