# n03 handoff — 五关教材与成品媒体

**状态：节点施工、自验、实现提交与新检出字节核验完成，可供Manager集成。**

基于获批候选 `5cd0593dc2e33f4aa76819b6ce51252185b8a94d`。真实录像 UI 来源也是该候选（n01+n02 集成）；本节点未改 WorkspaceApp、CanvasWorkbench、SessionWorkspace、课程规则或运行协议。

## 交付与接口

- `apps/web/src/tutorials/catalog/index.ts` 导出 `productionTutorials`、`tutorialRegistry`、`getLevelTutorial(levelId)`，同时从 tutorials/index.ts 统一导出；直接复用 n02 的 LevelTutorial / TutorialPlayer / TutorialMedia，无协议扩展、第二播放器或图自动应用。
- contentVersion `1.0.0`、introRevision `1`；15必读＋22有序topic/49详细＝64页；31动态图页、26静态图页、7实录位置，6独立片。每topic 2–3页且至少1动态/实录，第一关第一必读即真实操作视频。
- `catalog/README.md` 有全部topic ID；`docs/work-products/canvas-onboarding-refinement/n03/page-media-map.json` 是逐页目标/媒体/fallback映射，`content-review.md` 有逐页实际渲染索引。
- 内容源 `scripts/tutorials/content-data.mjs`；图解生成、录像/聚焦/编码、poster、内容/视频/包体验证均可复跑，步骤在 `scripts/tutorials/README.md`。public素材不依赖CDN、运行时编码或开发服务器。

## 成品版本与媒体

`apps/web/public/tutorials/media-manifest.json` 是最终素材清单，包含来源、许可、真实UI提交、格式、尺寸、时长、bytes、SHA256、页面与完整fallback。所有图为原创机制图；产品图标直接复用现有ComponentGraphic语义路径。所有录像来自真实React工作台与新隔离服务，只加跟随实际事件的指针注记和镜头裁切，无生成UI或fixture测试工具条。

| 实录 | 最终尺寸 | 秒 | bytes |
| --- | --- | --- | --- |
| l1-connect.webm | 1120×450 | 13.40 | 520025 |
| l1-connection.webm | 640×360 | 15.72 | 366958 |
| l2-history.webm | 640×360 | 10.56 | 248428 |
| l3-results.webm | 640×360 | 16.28 | 504183 |
| l4-layers.webm | 800×360 | 10.36 | 189171 |
| l5-sessions.webm | 640×360 | 16.24 | 356241 |

163媒体合计 **3,492,802 B**，manifest **179,754 B**；媒体ZIP增量估算 **3,039,013 B**（不是正式Windows包）。VP8 WebM、25fps、无音频流；所有视频muted/defaultMuted/volume0和自然循环已用真实currentTime核验。poster取实际结果帧，文本回退完整。

最终版本唯一以manifest SHA与 `playback/verification.json` 的对应SHA为准。`video-process/*.json` 指向每片最终CDP原始帧、指针阶段和编码结果；旧全窗口/中间版只在D盘first-pass-videos/second-pass-videos及各recording目录保留。`verification-before-focus-final.json` 明确为旧版，不能用来替代最终版本。

## 验证与证据

- V04：64页真实播放器全幅图、6张联系表；完整正文/回退经Owner与owner_n02只读事实审查。两P2（toolCalls位置、append消息上游）及词/图标返修已完成；Manager复看接受。
- V05内容：六片各自新浏览器context，无窗口点击/播放手势先决条件；持续采样一个完整自然循环，随后真实翻页，旧video暂停且src移除。L1第一必读覆盖冷启动auto场景。
- V08内容：外部网络请求0；坏编码显示完整可读回退；减少动态效果下64页使用静态方案，视频暂停0秒。163源素材与dist副本、manifest逐字节一致。
- 1440×900全部页面；1366×768与900×650共10项长文案/长端口/复杂回边/footer；另6片在1366×768实际解码，最小缩放0.8669。浏览器headless Chromium153.0.8010.12，DPR1；不声称原生WebView2/DPI或最终ZIP已验收。
- affected ESLint、完整typecheck、tutorials Vitest **2文件13测试**、Vite生产web build均exit0；详见 `commands.json` / `checks/engineering.json`。build仅有原有大chunk提示。初次失败及修复见 `verification-attempts.md`，没有把失败覆盖成通过。
- 实录服务真实编译/运行/评测/持久化使用本任务隔离fixture；先生成9题有效记录。录像里的L2为1模型0工具，L3为1模型1工具，保存的实际evidence在video-process；真实外部模型与网页工具请求始终0。未登录/注册/创建key/充值或读取个人profile。

## n04 接入与必须复核的录像区域

宿主按n02契约用真实workspace/origin/levelId/introRevision scope加载阅读进度；本节点不改入口。未知level返回undefined不能视为已读。详细topic不参与通关；重看自愿；教材只读，不把示例自动应用到学习者图。

- L1 connect：组件箱、拖影、端口与画布工具栏，当前局部裁切；header/工具栏高度或组件箱位置改变须重录。
- L1 connection / L2 history：真实折叠区与右侧设置/历史面板；入口、标签、面板位置或首次门槛改变须调整准备与镜头后重录。
- L3 results：运行入口、Tool Use双击、本轮详情、真实请求JSON/结果来源；若详情布局改变须更新。
- L4 layers：真实数据/执行/全部按钮与控制端口；“执行”会自动显示控制端口，录像最终保持显示。
- L5 sessions：真实Session标签、新建B、主题选择、准备输入、切回A；若n04取代旧熟悉度入口，录制准备要通过新教程门槛，不伪造已读。

n04必须逐片对照新候选：被录区域/路径/控件任何变化都需刷新对应实录、poster、过程/播放证据及manifest，uiSourceCommit改为实际录制提交。已有脚本可按clip ID只重录受影响项。g01仍需生产WebView2正常自动播放、外网不可达时本地读取与正式ZIP验证；不能拿n02代表VP9素材替代这六段VP8成品。

## 事实澄清、边界与提交

- 官方API事实由owner_n02于2026-11-02核对公开DeepSeek文档；API keys登录页403，登录后只画明确流程示意。应用preset deepseek-flash/https://api.deepseek.com/thinking disabled，不照搬官网启用思考样例。
- 批准catalog“当前内核5/4”未定义指代；Manager确认按现行L5模型2–8/default6、每Run工具4教学，不改内核预算。L4保持2–6/工具4/每响应2。
- 所有可见动作都在headless新context；未启动默认桌面可见窗口或发送系统键鼠。原始帧与fixture服务在D；早期浏览器临时profile继承OS临时目录，已关闭；maker脚本现有进程级D临时目录保护并实测，不改全局设置。
- 本节点不打正式Windows包、不push、不发布、不改获批计划/历史资料或Manager state。工具服务器5183/3193已通过各自会话Ctrl+C停止，端口复查无监听。
- 实现提交：`3725284e840b9c8d484559891b50bc7e024635bf`。字节核验exit0：452个已提交文件与工作树、git blob、D任务目录新checkout-index导出逐字节相同；没有新建worktree/branch。catalog/tutorials.json SHA256 `6052a3ff54e385ac3d28638b564148007c9d1fb21d3ef92ac43721363f0cf150`，与manifest.catalogSha256相同。完整结果见git-byte-verification.json；此后的封存提交只添加该结果及更新交接/命令/初测记录，未修改生产素材或catalog。
