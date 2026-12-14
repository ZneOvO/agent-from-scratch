# n01-preview — 组件箱首帧预览边界修复

分支 `codex/canvas-onboarding-n01-preview`，基线 `d399ea45f0a04c0a10561eb6fac8976fb0d0a4f2`。工作树 `D:/CodexWorktrees/canvas-onboarding-refinement/n01-preview`。这是 Manager 明确派发的 V02 定向返工；不改批准计划、n04-visibility、g01 工作树或媒体。

## 根因与实现

组件预览一直以指针作为主体中心。真实窄组件箱的指针 x≈95 时，zoom 1/1.5/2 分别得到预览 left=-3/-52/-101；节点原宽度之外还有 socket 装饰，且主体中心锚点未计下方 52 单位标题区。旧首帧测试仅断言预览存在，漏掉视窗裁切。

只修改 `apps/web/src/editor/sharedcanvas/TeachingCanvas.tsx`：通过现有 `dropReady` 区分有效画布和外侧。在外侧对浮层 left/top 用 CSS `clamp()` 限定到视窗，横向预留既有 `PORT_DECORATION_RADIUS * zoom` 和 4px 余量，纵向计入完整 `geometry.height`（包含标题）。CSS 在首次绘制直接解析，无 DOM 测量后的 effect、异步位置纠正或首帧跳动。仍复用真实 `ComponentGraphic`、socket、caption；整个层保持 `pointer-events:none`。

进入有效画布立即使用原中心锚点，即使在画布边缘也不以视窗夹取篡改预览落点。原 pointer、screenToFlowPosition、节点位置、add/undo/redo、graph/store、methodHash 和业务运行路径没有修改。新增测试中的画布边缘入口与最终 dropped header 坐标均与原预览中心一致。

## 自验结果

准确命令/环境/退出码在 `docs/work-products/canvas-onboarding-refinement/n01-preview/commands.json`。全部临时目录位于 D 盘，独立 node_modules，固定 Node 24.19.0 / pnpm 11.19.0；5193 经 g01 Owner 确认独占，仅前端 fixture，未启动业务服务或原生窗口。

| 检查 | 实际结果 |
| --- | --- |
| 新增 `harness/preview-viewport.mjs`，修复前 | 退出 1；31 条裁切失败保存在 `before/`，含原始截图，未改写 |
| 同一 harness，修复后 | 退出 0；31 条通过，`after/results.json` / `summary.json` |
| 原 `onboarding-journey.mjs` | 退出 0；30 组通过，`original-journey/` |
| sharedcanvas Vitest | 退出 0；5 文件 / 25 测试，报告时长 8.68s |
| `tsc --noEmit` / 两文件 ESLint / diff check | 均退出 0 |

新增 31 条包括：1440×900、1366×768 × LLM/history/ToolUse × .8/1/1.5/2 共 24 组；在阈值 pointermove 之前注册 RAF 观测，断言第一可绘制帧主体、完整标题、每个实际 socket 伪元素连同 border/outline 均在视窗内；另查外侧左/右/顶/底、入画布原锚点、全过程 graph/changes 未写、真实 pointer hit test 不受预览遮挡、落点单 add 与一次 undo/redo。七组取消为外部释放、Esc、pointercancel、blur、运行锁、教学暂停、越出应用，均无节点或 history 残留。修复前七取消组是在首帧完整性断言失败，不误报为取消语义失败。

原 30 组继续覆盖真实 pointer 拖入、节点移动取消、越界超过 500ms 逐帧 viewport 稳定、暂停、点击/键盘、11 组件和 128/512 上限。所有 UI 证据为 Chromium 153.0.8010.12 headless / DPR1 / 新隔离 context；外部 model/web 请求 0，不声称完成 native 或最终 ZIP 验收。

已直接看图确认 `after/1366-llm.call-2-first.png` 和 `after/1440-tools.execute-1-first.png` 的左右插槽、主体、标题完整。`evidence-manifest.json` 给出本节点证据准确字节 SHA256；本目录局部 `* -text` 保留字节。

## 后继接入

g01 在更新的原生包复核相同窄箱首帧，沿用已经完成的 12 组合/有效落点方法；无需改业务 fixture。native Windows 可见性修复来自独立提交 `85397d81cf398c424e9a4b494c92d2cbdd84d074`，不在本树重复。

Manager 已明确之后由独立 n03-media 路径刷新 `l1-connect.webm` 与 poster，crop 必须包含完整预览左插槽。本提交不制作媒体；其余五片 hash/source 应保持原值，不能用全局 source 标签把未重录镜头改成新来源。计划 LF 恢复导致的 M 状态未 stage/reset；未 merge/push/publish。
