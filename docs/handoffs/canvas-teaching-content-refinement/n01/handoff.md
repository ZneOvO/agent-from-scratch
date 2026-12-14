# n01 handoff — 端口、组件实体与开口箭头

状态：READY。计划`canvas-teaching-content-refinement` v1.0.0，n01；未修改计划、Manager state/events、凭据/desktop/server、工作台配置或教程。

实现提交：`2ec584e739d5070b8055dc1d1fb574c150b6e602`。本handoff所在后续提交仅增加证据/说明及纠正一条state.ts注释。两提交均在`codex/canvas-teaching-n01`，基于`08bdff2274cce648fe8bd2c22aa06acbeead32e4`。无需master合并或push。

## 实现与约束

- `nodeGeometry`唯一提供逻辑socket中心。曲线、吸附、重接、拖出预览、Handle和命中共用；视觉缩短不改endpoint身份。
- 196宽及每类历史总高度保留；原外置标题空间转为实体内标题/说明和端口行。用户positions、已有手动点、graph/schema、方法计算实现均不改，不自动排图。
- 11组件沿用7类可辨轮廓及各自图标，消息、记忆、组装、模型、工具、分支、输出都含真实接口。高端口数逐行显示；紧凑模式只缩小标签，不隐藏标签或所需接口。数据圆点与控制方点继续区别。
- socket外半径5；默认线宽2、选中2.5；开口箭头8×6，描边1.6。输出线起点在socket外缘，输入箭头的实际描边与外缘约2屏幕px间距。高亮在socket/内侧标签范围内；24屏幕px重接目标透明，仅绘socket大小圆圈。整条边zIndex仍为0，`elevateEdgesOnSelect=false`。
- 吸附预览在内存中使用同一个边ID和未来事务路由，提交前不写图/历史。缓存键包含逻辑目标、graph及editorState引用；相同目标复用，位置/手动点/图更新均失效。稳定Interaction context及派生nodes/edges，避免每个光标坐标更新整图。
- `connectDocument`重接保留当前边已有控制点；被占用输入的旧边及其控制点删除。发生冲突显示既有降级提示，用户可显式重置路线。取消不提交，撤销恢复两边及其原有点。连接替换仍是一个事务，没有重复边。

## n03 新增/删除实例接缝

`TeachingCanvas`的`add(component, position?)`在生成稳定node id后只调用一次`emit(...,'add',true)`；点击、键盘、拖出落下共用。`createConfig(component)`目前只返回节点config，不足以原子新增`graph.bindings`，也收不到刚生成的node id。n03应在此既有新增事务中整合实例binding分配，不能在预览或effect里预建binding，否则会改hash/多次添加。不要另造拖出逻辑。

`remove(ids, edgeIds)`唯一调用`removeElements`再单次`emit(...,'delete',true)`，直接删除按钮、Delete和删除所选均共用；目前`removeElements`删节点/相关边/layout，保留graph.bindings。n03把本次约定的binding清理放在同一个文档变换中并保留撤销；它不代表忘记保存连接，也不应删除其他实例的授权/保存项。

`CanvasTransactionHandle.commit(transform, change)`提供外部配置的同步原子事务及同一undo历史；回调须使用传入的最新document，并正确标记semantic。`semanticLocked`阻止语义编辑、仍允许布局；`interactionSuspended`取消手势并禁止所有编辑，不卸载节点/业务观察。暂停/恢复API不变。

fallback详情中的“复制此组件”目前仍复制旧config及bindingId，不是本轮已实现的独立binding分配；生产外部详情用`onInspectNode`接管。n03若保留该复制入口，必须纳入其独立实例策略，不可遗漏。`defaultConfig`默认选首个model binding的旧行为也留给n03。

## n04/n05 视觉复用及选择器

`ComponentGraphic({kind, geometry:nodeGeometry(component.ports), title?})`现在返回真实实体、内部标题/说明和轮廓SVG；无geometry时仍是原小图标，用于缩略图。实际端口/标签由CanvasNodeView绘制，媒体应直接录制TeachingCanvas；图解需要端口时按同一个`geometry.ports`和`portNames/portTone`呈现，不自行猜坐标。

完整实体选择`.component-assembly`；轮廓`.component-silhouette`；标题`.component-heading`（兼容`.canvas-node-caption`）；socket `[data-port="node:direction:name"]`；拖出`.canvas-component-preview`；实际预览线`.canvas-preview-path`。新增预览复用同一实体及标签，随compact状态一致。

旧`onboarding-geometry.mjs`针对13-unit高亮圈，不再是本轮门禁；用`refinement-geometry.mjs`。旧`visual-check.mjs`中完整图形查询需从`.component-graphic`调整为`.component-assembly`。`record-ui.mjs`等若硬编码13-unit外圈，n05按实际10-unit socket测量；勿将旧截图/教程影片当新来源。

## 自验及证据

详细命令、退出码、复现步骤和截图索引：`docs/work-products/canvas-teaching-content-refinement/n01/README.md`与`evidence/checks.json`。

- `vitest run apps/web/src/editor/sharedcanvas`退出0：5文件26测试。
- `tsc --noEmit`退出0；受影响ESLint退出0；`git diff --check`退出0。
- `refinement-geometry.mjs`退出0：96组端点/箭头/24px命中与重接一致性测量，四档缩放及正常、选中数据、选中控制、诊断、兼容、吸附状态。
- `onboarding-journey.mjs`退出0：30项，越界43帧跨702ms无漂移；拖出首帧/中途/落下，取消、一次添加/撤销等。
- `preview-viewport.mjs`退出0：31项，两窗口、四缩放、3组件，首帧全体可见及视窗边界。
- `interaction-journey.mjs`退出0：21项，11/20、30/60、拖形、双端重接、撤销、类型、分层、10秒连续指针、节点保留，替身运行/评测。
- `refinement-wires.mjs`退出0：12项，两端保留手动点且preview path=提交path，取消零事务，真实键盘位置/手动点/图变更缓存失效。
- `verify-method.ts`退出0：真实完整MethodRevision以及graph/editor深等，历史外部尺寸不变；结果在`evidence/method-invariance.json`。

30/60接近/首次目标阶段最大帧间隔19.7ms，同目标持续抖动19.6ms；128/512分别142.3ms与22.4ms。142.3ms是阶段内最大帧间隔，包含首次吸附等工作，不能当纯routeCanvas耗时。常规10秒连续旅程40.6ms、30/60拖动85ms。上限仅按原schema有界场景验证，不宣称上限与常用图同等流畅。失败轮次350.9ms/262.5ms完整留存，见外部索引；已修复重复整图重绘后最终通过。

全部浏览器证据来自后台隔离headless Chromium 153.0.8010.12，1440×900和1366×768逻辑px、DPR1。零真实模型/网页工具调用；本地替身服务运行均显式标记测试来源。未读取个人凭据，未操作用户桌面，未前台抢焦点或发系统键鼠。

## 留给g01的正式门禁

n01未进行WinForms/WebView2实际桌面合成、实际系统DPI、原生重启或最终ZIP验证，未执行全量`pnpm check`。这些仍由g01在最终集成源码上完成。14张关键截图和小型报告已入库；完整144文件的路径/大小/SHA256索引在`evidence/external-artifacts.json`，大日志/trace位于`D:/CodexTaskData/canvas-teaching-content-refinement/n01/`。旧任务、worktree、包和数据保留。
