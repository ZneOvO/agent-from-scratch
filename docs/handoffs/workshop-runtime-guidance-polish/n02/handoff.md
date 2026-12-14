# n02 交接：教程重开与媒体版面

状态：n02 实现和 V07/V08 自验通过，提交后树冻结待 Manager 核验。本节点不宣称最终跨模块/Windows 原生验收完成。

- 工作树：D:/CodexWorktrees/workshop-runtime-guidance-polish/n02
- 分支：codex/workshop-polish-n02
- base：250d4c78f6213d31ce9934597df49589806a22c2（产品 ca08e4b6017cd3824275450e5da7f89a3124dff2 加原字节获批计划）
- 批准计划：workshop-runtime-guidance-polish v1.0.0；Manager digest 8d55b7de7234c23ecd436bb3b01f4ee6e804d2e21bb08eb83c08d26523565d5e。
- 模型/强度遵循派发要求，未进一步委派。仅教程 Gate/Player/Media/CSS、域内 harness/tests/API 文档和此交接/证据索引有修改。

## 已实现与 n04 接口

原来的根因是持久化 currentPageId/topicPageIds 直接驱动每次显示；录像布局同时隐藏课程行/页标题、将主题改为折叠浮层，并强加570/640px高度。现在播放器保有独立显示游标，保存状态更新不会移动当前页。Gate 的递增显式打开序号只在用户打开时重建教程会话，不随宿主可见性、polling、save回调改变。

n04 继续使用现有接口，无业务调用点迁移需求：

| 调用/意图 | 显示起点 |
| --- | --- |
| gate.openMore() | 第一主题第一页 |
| gate.openMore(topicId) | 指定主题第一页；无效目标回首主题首页 |
| gate.openIntro()，已完成 | 入场第一页 |
| 同次点击/方向键切主题 | 该主题第一页 |
| 未完成 required 重新进入/冷启动/继续入场 | 原合法 currentPageId，保持顺序门禁 |

Gate 增加只读 openRequestId 供其自身key使用；外部无需读取或改动。TutorialPlayer 原 target 的 pageId 可选精确定位保留兼容，供旧诊断/逐页取景 harness；正式定向帮助应通过 openMore(topicId)，不传 pageId。目录逐页预览 harness 用真实页点完成其已完成 fixture 的精确取景。

重开/切主题本身不写进度、不清 visitedPageIds/completedAt、不提高 introRevision。合法翻页继续保存恢复位置；首次实际可见两帧才增加顺序访问，末页仍须显式开始。退出可选会话后切关不会复活旧弹窗。保存失败在内外继续可见并可重试；迟到旧写成功/失败均不覆盖新显示起点。

未改 progress schema/store 实现、sessionTutorialReady 判断、WorkspaceApp/CanvasWorkbench/SessionWorkspace/共享画布/预算/controller。真实 Run 生命周期和最终宿主行为仍由 n04/g01 集成复核。

## 版面与 n05 素材约定

所有页共用课程页头、常显主题tabs、当前页标题、独立可滚内容、固定翻页；recording 不再隐藏或浮盖导航。媒体从 loadedmetadata / image load 获得真实比例，以 contain 显示整幅。长表单在短窗通过内容滚动阅读；不裁源帧、不用小字号腾导航空间。

recording 在 <=1200px 转纵向并铺满内容宽度；split 保持 <=1100px 转纵向。首次40组导航几何虽通过，人工截图复核发现纵向 align-items:start 导致媒体收窄，随后已修复，并添加源缩放>=0.7断言、再次完成全矩阵。新增1199/1201断点及1008滚到底24组，最小实测源缩放0.723377。

n05 保持本地静音WebM/MP4、完整poster/文字回退，采用实际源比例即可；现有1120×520与960×680均通过。高表单在短客户区需要滚动，因此新录像关键动作应在可读镜头内，不依赖去掉导航取得高度。最终片仍需首帧/关键动作/结果及整片审核。L2旧折叠操作和其他最终UI变化对应素材由n05更新；本节点所有8片、目录正文、生成器和媒体manifest原字节保持。

## V07/V08 证据与结果

证据入口：docs/work-products/workshop-runtime-guidance-polish/n02/verification-summary.json、page-render-inventory.json、recording-geometry.json、commands.json、source-integrity.json、evidence-index.json。

大证据位于 D:/CodexTaskData/workshop-runtime-guidance-polish/n02；索引记录逐文件SHA256/大小/绝对路径。只用新隔离fixture/profile及5292本机服务，无个人凭据/业务库读取，无真实模型或网页工具请求（均0），无活动桌面键鼠。

- 受影响 Vitest：5 suites / 33 tests通过；入口close/Esc/完成后重开、重复定向/未知目标、主题键盘切换、scope切走返回、旧写成功/失败晚到、首读合法恢复、持久失败、host visibility等。
- 真实生产目录：五关26页逐页可见读取、22主题入口通过；未完成退出/重进/文档冷重载续读，已完成重看首页；旧revision事实和隔离业务identity不变。L5延后fixture与sessionTutorialReady原测试通过，不替代真实controller验收。
- 新浏览器进程持久恢复已完成进度后，用实际More→主题首页→Next到非首页l1-connection-reuse。raw CDP Runtime.evaluate userGesture:false；媒体0.142407→0.797659s，自然静音、volume0，前后hasBeenActive/isActive均false，无play/seek注入。
- 生命周期旧harness：首次未完成直接冷恢复到非首页fixture录像、完整自然循环、暂停/重播、隐藏/恢复不重挂载、减少动态、缺文件/拒绝播放文字回退、Tab/ShiftTab/方向键/背景inert及保存失败重试通过。
- 全83页1440×900渲染清单与7张联系表完成并目视复核。
- 8片×5尺寸40组：1440×900、1366×768、1008×661、1099×768、1101×768；真实视频加载/自然播放后测课程/主题/页标题/关闭/翻页矩形与中心命中，滚动前后导航固定，contain/源比例和缩放达标。
- 补测24组：8片×1199×768、1201×768、1008×661滚到底；记录全导航、暂停控制可达和截图。普通图解/split/最长正文展开、坏媒体/减少动态8个代表以及1008保存失败提示布局通过；另延迟真实WebM请求验证2个代表在metadata之前poster/导航可见，再解除延迟自然播放通过。
- 教程范围TypeScript检查、改动文件ESLint、git diff --check通过。未跑全量pnpm check或正式native，遵守g01独占最终全量门禁。

## 真实失败、修复与限制

commands.json保留每次命令、实际退出码及日志。初始入口4失败/1通过和L2标题高度0是预期红灯；第一修复的scrollTo在jsdom缺失，已改scrollTop；新阅读harness两次失败分别是模块初始化未等待、重载保留hidden夹具参数，已修正。ESLint新脚本globals/Buffer问题已修正。两份catalog harness曾被Python默认换行为CRLF，已恢复其原LF并通过diff检查。第一版窄窗缩小由人工图检发现，最终矩阵加强约束并重新通过。

layout-red.log保留原始失败测量；外置baseline/中的截图/geometry是第一次修复后的图（被当时复跑覆盖），不作为修复前截图证据。所有其余中间失败目录/日志保留，最终证据以layout-final/、reading-attempt3/、lifecycle/、reduced/、supplemental/为准。

所有截图是headless Chromium DPR1，非WinForms/WebView2实际窗口，未观察OS100%/125%缩放或系统合成字体。高表单滚动属于明确设计；浏览器证据不证明原生宿主的最后结果。旧native/cold-resume与native/verify的冲突断言已更新为首页再合法Next到录像，仅做ESLint/源码检查，执行由g01进行。

Manager可按候选提交cherry-pick并核验文件边界。不要将计划文件纳入变更；25个计划文件已经逐字节比对HEAD相同。计划在core.autocrlf=true下的stat提示按Manager指示仅刷新同blob索引。无merge master、push、发布、旧树/旧包清理或state.json/events.jsonl写入。
