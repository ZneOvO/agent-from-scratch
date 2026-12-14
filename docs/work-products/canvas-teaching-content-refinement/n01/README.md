# n01 证据索引

实现提交：`2ec584e739d5070b8055dc1d1fb574c150b6e602`。基线：`08bdff2274cce648fe8bd2c22aa06acbeead32e4`。验证对象是真实 `TeachingCanvas` React renderer，使用新建的 headless Chromium 153.0.8010.12 context、隔离 fixture 和独立 IndexedDB namespace。Node 24.19.0、pnpm 11.19.0；真实模型和网页工具调用均为 0。

## 结果

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| V01 几何、箭头和外观 | 11组件、96组线端测量、0.8/1/1.5/2缩放通过 | `evidence/arrow-measurements.json`、`evidence/silhouettes.json`、`screenshots/arrows-*.png` |
| V02 拖出/越界 | 30项通过；43帧、702ms画布外停留，viewport及实际transform均未漂移 | `evidence/pointer-summary.json`、`evidence/outside-frame-trajectory.json` |
| 首帧和双窗口预览 | 31项通过，1440×900 / 1366×768、四档缩放、3类组件 | `evidence/preview-viewport-summary.json`、外部 `preview-viewport-final/results.json` |
| 完整指针旅程 | 21项通过；拖形、双端重接、错误类型拒绝、同类型可接错、删除/撤销、数据/执行分层、11/20与30/60 | `evidence/regression-summary.json`、外部 `regression-final/pointer-trajectory.json` |
| 重接/缓存专项 | 12项通过；手动点保留，preview path与提交path完全相等，取消不提交；真实位置/手动点/图编辑使缓存失效 | `evidence/wire-summary.json`、外部 `wires-final/results.json` |
| 方法和布局不变 | 完整MethodRevision、graph/editor深等；11类历史外部宽高不变 | `evidence/method-invariance.json`；`verify-method.ts`可复现 |
| 静态和单元检查 | 5文件26测试、TypeScript和受影响ESLint通过 | `evidence/checks.json` |

截图来自 renderer 的 DOM 截图，不是桌面合成截图；逻辑尺寸分别为1440×900、1366×768，DPR=1。未测实际Windows系统缩放、WebView2桌面合成或原生前台手感，不将模拟DPR当作原生证据。g01保留正式原生及最终包门禁。

## 已观察的性能边界

`evidence/wire-performance.json`保留逐帧间隔。30/60接近目标阶段最大19.7ms，持续同目标抖动最大19.6ms；128/512接近/首次吸附阶段最大142.3ms，同目标持续抖动最大22.4ms。前者阶段包含指针移动、状态发布、路由及绘制，不能解释为单独路由函数耗时。上限图仅证明有限工作量和这次有限旅程，不宣称与常用图同等流畅。

完整10秒旅程的常规图最大帧间隔40.6ms，30/60拖动85ms，未隐藏或重挂节点。128/512仍沿用原路由降级提示及32,000批次展开上限；不隐藏接口或边。

前两次上限指针检查失败分别为350.9ms、262.5ms。修复了重复路线计算、相同预览状态发布和不必要的整图订阅更新。失败的`results.json`和trace保留在外部`wires/`、`wires-attempt-2/`；不能以最终通过覆盖失败历史。初期TypeScript的可选route字段类型错误和harness未用global lint错误也已修复并通过最终检查。

## 复现

从本节点树运行，先将指定Node目录加入当前命令的PATH。依赖使用锁定pnpm安装；所有命令及退出码见`evidence/checks.json`。

```powershell
$env:PATH='C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin;'+$env:PATH
$env:CANVAS_HARNESS_ORIGIN='http://127.0.0.1:5186'
$env:CANVAS_SERVICE_ORIGIN='http://127.0.0.1:3196'
$env:CANVAS_FIXTURE_PORT='3196'
$env:CANVAS_EVIDENCE_RUNTIME='D:/CodexTaskData/canvas-teaching-content-refinement/n01/runtime'
# 各开一个独立终端；不要占用其他Owner端口。
node_modules/.bin/vite.cmd --host 127.0.0.1 --port 5186
node_modules/.bin/tsx.cmd apps/web/src/editor/sharedcanvas/harness/interaction-server.ts
# 每个验证命令前将CANVAS_EVIDENCE设为本次的新输出目录。
node apps/web/src/editor/sharedcanvas/harness/refinement-geometry.mjs
node apps/web/src/editor/sharedcanvas/harness/refinement-wires.mjs
node apps/web/src/editor/sharedcanvas/harness/onboarding-journey.mjs
node apps/web/src/editor/sharedcanvas/harness/preview-viewport.mjs
node apps/web/src/editor/sharedcanvas/harness/interaction-journey.mjs
node_modules/.bin/tsx.cmd docs/work-products/canvas-teaching-content-refinement/n01/verify-method.ts
```

`interaction-journey.mjs`会调用本地替身服务的编译/运行/评测；其余四个浏览器harness不需要模型服务。原生Windows检查、全量`pnpm check`和交付包未由n01执行。

## 外部数据

完整截图、逐帧轨迹、before/after图、trace ZIP及失败轮次保存在`D:/CodexTaskData/canvas-teaching-content-refinement/n01/`。`evidence/external-artifacts.json`列出144个文件的绝对路径、大小和SHA256。仓库只保留14张关键截图、小型结果及可复现harness；外部trace未塞入提交。

旧`onboarding-geometry.mjs`针对13-unit最大光圈，已不适合本轮箭头契约，应运行新`refinement-geometry.mjs`。旧视觉辅助脚本中`.component-graphic`表示小型图标，现在完整实体的选择器是`.component-assembly`；`.canvas-node-caption`已保留为内部标题的兼容别名。正式媒体脚本里硬编码13-unit端口外圈的测量应改用真实样式或`PORT_SOCKET_RADIUS=5`。
