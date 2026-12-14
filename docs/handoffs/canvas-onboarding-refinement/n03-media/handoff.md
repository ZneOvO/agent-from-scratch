# n03-media — L1 拖放接线实录定向刷新

状态：单片制作、播放器/工程自验完成，等待 Manager 集成后 g01 最终 ZIP 验证。分支 `codex/canvas-onboarding-n03-media`，真实录制产品基线 `cb2fce76fd2b93fbdfe24cc1ba788217112271c4`，已包含宿主媒体可见性与组件箱预览夹取修复。工作树 `D:/CodexWorktrees/canvas-onboarding-refinement/n03-media`。本节点未改产品 renderer、计划、课程规则、内容 JSON、contentVersion 或 introRevision。

## 交付

只替换 `apps/web/public/tutorials/video/l1-connect.webm` 及对应 `l1-connect-poster.png`。视频 **1120×450 / 15.4s / 25fps / VP8 WebM / 无音频 / 553,525 B**，SHA256 `d4079dbacd5383bfc8847c4abda400c521e8cda5bdf947a46792bade092a32e3`。海报来自真实结果帧 14.778482866s；准确 bytes/SHA 在 manifest。

镜头固定 `{x:0,y:313,width:1120,height:450}`，取自实际全窗 CDP 帧，不重画界面。完整呈现空画布 → 从箱中拖出三个真实组件（首帧、移动、有效落点）→ text 接线两次 → 结果。新夹取的 LLM 首个 drawable bounds x=17，计最大装饰半径的最左 socket x=4，标题 bottom=653.421875；全部处于 crop。录制脚本在阈值 pointermove 前注册 RAF，并断言三次拖出预览的主体、标题和插槽都在镜头内。实际源帧 197 张保留在 D 盘新任务目录，`recording-source.json` 有逐帧 SHA/时间；最终片解码后的第 93 帧另存 `video-process/l1-connect-encoded-preview-phase.png` 供核验真实裁切。

保留真实准备流程：先实际翻完 L1 教程并点击开始，再装载新 fixture 草稿；重进仍按真实阅读门槛。未直接设置教材 completed。录制前置 seed 独立生成 9 题证据（替身 model 22/tool 11）；**新录制应用会话 model 0/tool 0，外部 model/webpage 0**。所有数据/profile/帧均在 D 盘隔离路径，不读取个人 key/profile，不操作默认桌面。

## 来源与完整性

163 素材总 **3,420,213 B**（原 3,418,334 B，增加 **1,879 B**）；manifest 180,069 B，SHA256 `320d6fe3720dbcc6dc8a0f1089b04493a9476c30f31bc0a4c60c75c029bc73f2`。媒体 ZIP 增量估算 2,958,915 B，仅估算素材部分，不是正式 Windows 包。

`make-manifest.mjs l1-connect` 支持目标子集，仅这两素材采用本次 `cb2fce76...` 来源；五片旧视频与其海报仍为 `245dbf691023fa0ef7fab14778846e95bb569a33`，151 图解保留原来源。顶层 uiSourceCommit 保留旧完整批次基线，新增 uiSourceCommits 和明确混合来源说明，**逐 asset 来源为准**。同参数再生成清单字节不变。

`targeted-integrity.json` 实际对照录制基线 Git blob：**161 个非目标文件及其完整来源条目全部相同**；catalog/tutorials.json 和 content-data.mjs 原字节不变（catalog SHA `6052a3ff54e385ac3d28638b564148007c9d1fb21d3ef92ac43721363f0cf150`）。`dist-integrity.json` 验证 163 个素材与清单的源/dist 字节一致。实现提交 **`9089e43fe71734b9b2706f37c79b9c51f9a6e335`** 后，`verify-git-bytes.mjs` 已退出 **0**：**215 个受保护源码/素材/catalog/证据文件**在 Git blob、工作树及 D 盘新 checkout-index 三方逐字节一致。准确结果为 `git-byte-verification.json` / `sealing-result.json`。之后封存提交只增加这两份证明并更新本 handoff，不再改素材、清单、脚本或已有证据。

## 自验与证据

所有准确命令、退出码及失败尝试见 `docs/work-products/canvas-onboarding-refinement/n03-media/commands.json`。

| 检查 | 实际结果 |
| --- | --- |
| 单片 record-ui / 编码 / 结果帧海报 | 均退出 0，197 实际 CDP 帧 |
| 新 context 冷播放，无 click/focus/play 手势 | 退出 0；95 次 currentTime 样本，完整自然循环，翻页后旧 video paused 且 src=null |
| 1366×768 真实播放器 | 退出 0；scale 0.8669097，底部翻页可达 |
| 故障媒体回退 | 退出 0，完整可读步骤 |
| 最终 WebM 全解码至 D 盘 PNG | 退出 0；385 帧，25fps，无音频 |
| catalog/schema | 1 文件 / 2 测试，退出 0 |
| TypeScript / 受影响 8 文件 ESLint | 均退出 0 |
| Vite web build / 163 素材 dist 对照 | 均退出 0；原有大 chunk 提示 |

代表图：`contact-sheets/video-l1-intro-components.jpg`（8 个实际播放阶段）、`video-process/l1-connect-first-preview.png`（原全窗）、`video-process/l1-connect-encoded-preview-phase.png`（最终片解码）、`small-media/l1-intro-components.png`（1366 footer）。Owner 已直接查看；Manager 已审阅联系表、原全窗和 1366 图并接受视觉返修。完整自然循环与文件 SHA 位于 `playback/verification.json`。

失败记录未覆盖：首次录制早于服务 ready，页面真实 HTTP 502，未进入录制（保留新 attempt 空目录及命令说明）；精简 maker FFmpeg 不支持 null/image2pipe **输出** muxer，两个尝试失败日志保留，随后 image2 PNG 全片解码成功；一次 diff 检查发现受保护 maker 脚本 CRLF，统一本次修改文件为 LF 后通过。失败不被算作播放成功或产品故障。

## 工具与交接边界

maker 的必要改动仅为证据/临时目录和端口参数、单片 poster、局部 manifest、局部播放验收与完整性比对。用法见 `scripts/tutorials/README.md`。固定 Node 24.19.0 / pnpm 11.19.0，独立 node_modules；5184/3194 已协调使用并在检查后 Ctrl-C 停止，退出 1 是主动中断长期服务，非测试结果。

这里是 headless Chromium 的实际产品 UI 录制及真实 TutorialPlayer 验证，不冒充 WinForms/WebView2/生产 ZIP。g01 需在合入后的新 ZIP 冷启动播放此最终 SHA，并完成自然循环；其余五片 hash 不变，无需因本节点重录。没有全量 check、正式打包、merge/push/publish。旧树/旧证据未改，批准计划仅保留 LF 还原造成的 status M，不 stage/reset。
