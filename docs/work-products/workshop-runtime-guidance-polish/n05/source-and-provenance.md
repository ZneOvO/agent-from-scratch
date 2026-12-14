# 来源与复现边界

最终产品 UI 源：0e56796c389fcc2c8dfef992ccfa37d70e7626e3。record.mjs 录制前强制比对 apps/web/src（只排除 tutorial catalog）、apps/server、packages 均无生产差异。n05 仅改教材域与 catalog 测试 harness 的 v3 试片白名单。

所有 8 片来自生产 WorkspaceApp/CanvasWorkbench/SessionWorkspace，1440×900 headless Chromium，实际输入/点击/拖动/接线/运行。镜头按 DOM 边界等比例裁取；960×680 为 24:17 长表单，1120×520 为 28:13 宽镜头。实际屏幕区域和时间戳逐帧在 capture.json / regions；最终编码 VP8、25fps、yuv420p、无音轨。encoder.log 保留完整参数与结果，最终可播放时长/宽高/字节/SHA 以 media-audit 的 encoded/asset 和 playback-evidence 为准（25fps 会舍入 CDP 总时长）。

renderer-server.ts 只建本轮 service-v1 隔离 profile。teachFixtureCanvas 和真实 fixture run/evaluate 提前完成课程与公开任务，再构造双 LLM 的 L4 通过材料，使 L5 call/review 都存在。这些旧成绩和初始完整接线是准备资料；L2 画面“此方法 3/3 / Fixture”等不表示全新零成绩旅程。录制 context 每次新建，教程通过动态 readTutorial 真实阅读。key 为 demo/dummy 无效值，保存使用 fixture bridge 模拟主机持久化，restore 使用真实生产 binding 授权；不伪写已绑定/通过旗标，不访问外部模型或网页。此材料不作为正式课程成绩/真实服务质量证据。

共享图解直接调用真实 ComponentGraphic/ComponentIcon 和 nodeGeometry、生产卡片 CSS。端口按当前教学示例规格绘在同一几何锚点，只保留名称不重复次行 type。L5 原手绘 sessionNode 已替换：capture-session-cards.mjs → scripts/tutorials/source-captures/v3 的真实只读完整 LoopEditor 卡片（deviceScaleFactor 2，source/hash/原尺寸见 manifest）→ 与原解释组合在 680×520 画布 → headless 生成 1360×1040 PNG。PNG 最终 hash 在 media-manifest/media-audit 与 diagrams-final-v4/results.json；没有运行时 data URI 或远程依赖。

保留 389 原资产的 path/hash/source/uiSourceCommit/license；55 页媒体引用原字节。不是把全部来源改成新 HEAD。新增 45 资产仅位于 v3；4 源卡 PNG 是制作输入，目录不引用它们，运行所需 PNG/视频/poster/SVG 都在 public 随包。早期未采用本轮素材另存 D 根，不覆盖旧历史素材。官方资料来源及原核查日期原样继承，本轮外部网页工具预算 0，未新增在线事实核查声明。

逐页映射：page-media-map.json；83 页决定：page-audit.md；逐资产精确 hash/来源：media-audit.json；8 片：recording-audit.md、visual-review.md；原始来源对照 original-catalog/manifest/recordings.json。外置素材与全部失败目录由 artifact-sha256.json 封存。
