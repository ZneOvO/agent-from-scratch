# n03 media-status evidence

本目录保留最小可复用产品 renderer 反例 harness 与哈希索引。详见 `docs/handoffs/canvas-teaching-content-refinement/n03-media-status/handoff.md`。大日志、8 张截图、隔离 profile 与 fixture 数据在 `D:/CodexTaskData/canvas-teaching-content-refinement/n03-media-status`，不进入 Git。

`renderer-server.ts` 只监听已分配的 3197，用 fixture bridge 控制保存失败和 picker / confirm-before / confirm-after / save 延迟。真实授权动作使用产品 backend；DNS 与外部 dispatch 均拒绝。`renderer-journey.mjs` 使用实际产品 UI，并只读观察草稿与服务端授权；不启动模型 Run。

复现前应重新申请端口租约。设置独立新目录 `N03_DATA`、`N03_EVIDENCE`，在本树执行 `pnpm exec vite build`、`pnpm exec tsx docs/work-products/canvas-teaching-content-refinement/n03-media-status/renderer-server.ts`，然后在另一后台进程执行 `node docs/work-products/canvas-teaching-content-refinement/n03-media-status/renderer-journey.mjs`。完成后停止自己的服务并核对 3197 释放。不要复用个人 profile 或其他 Owner 的服务。
