# L5 模型入口布局证据

生产修改仅 `apps/web/src/editor/session/session.css` 的局部按钮规则。交接说明在 `docs/handoffs/canvas-teaching-content-refinement/n03-l5-entry/handoff.md`；大日志、15 张截图和几何证据在 `D:/CodexTaskData/canvas-teaching-content-refinement/n03-l5-entry`。

本目录 harness 从 n05 隔离 fixture 适配，使用独立 3197 与数据目录。复现前重新申请端口租约，执行 `pnpm exec vite build`、`pnpm exec tsx docs/work-products/canvas-teaching-content-refinement/n03-l5-entry/renderer-server.ts`，再执行 `node docs/work-products/canvas-teaching-content-refinement/n03-l5-entry/renderer-journey.mjs`。可用 `N03_DATA` / `N03_EVIDENCE` 指定新的隔离数据目录。完成后停止自己的服务并核对端口释放。

三个尺寸仅模拟 renderer viewport，不代表 native DPI；浏览器请求限 loopback，连接使用无效 fixture 值。最终几何和 UI 路径由真实产品组件产生，不以 CSS 镜像单测代替。证据中的 sourceCommit 是施工基线，实际构建内容以 evidence-index 内的源 hash 与最终交付 SHA 为准。
