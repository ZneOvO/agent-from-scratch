# n02 模块验证记录

2026-11-02；Windows NT 10.0.26200，Node 24.19.0，固定 pnpm 11.19.0。范围为新 tutorials 模块、隔离 harness 和本地代表媒体；不是五关生产内容、真实工作台门槛或 WebView2 包门禁。

## 已运行检查

所有命令工作目录：`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/canvas-onboarding-n02`。进程 PATH 最前为 `C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/docs/execution/canvas-onboarding-refinement/toolchain/bin`；浏览器 TEMP/TMP 为 `D:/CodexTaskData/canvas-onboarding-refinement/n02/temp`。不修改全局工具配置。

| 命令 | 实际结果 | 证据 |
| --- | --- | --- |
| `pnpm install --frozen-lockfile --offline` | exit 0；384 包使用缓存，独立 node_modules | 节点执行输出 |
| `pnpm typecheck` | exit 0，包含整个仓库 TS 与新模块 | typecheck.log |
| `pnpm exec eslint apps/web/src/tutorials` | exit 0 | lint.log |
| `pnpm exec vitest run apps/web/src/tutorials/progress.test.ts` | exit 0；1 文件、11 测试通过 | unit-check.log |
| `node apps/web/src/tutorials/harness/generate-media.mjs` | exit 0；9 SVG + 1 VP9 WebM，合计 243305 bytes | harness/assets/manifest.json |
| `pnpm exec vite --config apps/web/src/tutorials/harness/vite.config.ts` | 就绪于独占 5192，随后执行浏览器检查 | 测试环境入口 |
| `node apps/web/src/tutorials/harness/verify.mjs` | exit 0；真实浏览器阅读/媒体/焦点/存储流程 | browser-check.log、browser-results.json |
| `node apps/web/src/tutorials/harness/verify-reduced-motion.mjs` | exit 0；最后媒体控制边界修复后定向补测 | reduced-control.log、reduced-control-results.json |

初轮 harness 曾在尚未载入时直接读取 progress、以及窄窗背景调试 pre 溢出两处失败；已修正 harness 并完整重跑，最终结果如上。主流程通过后自查修正了“先手动播放、再开启减少动态效果”仍延续旧许可与默认减少动态效果下继续按钮的边界，定向浏览器补测通过。无未解决失败。

## V04–V09 的 n02 部分

| 约束 | 观察与反例 |
| --- | --- |
| V04 布局/内容协议 | 3 intro + 3 topic × 2 页，所有代表页实际显示；静态图、动态关键帧、真实 WebM 均有内容。schema 拒绝缺媒体/重复 ID/外部媒体，引用校验拒绝未知页。正式五关 15 intro + 22 topic 由 n03 制作。 |
| V05 自动播放/生命周期 | 正常 video.play promise 与 playing/time 事件；连续采样完整约 7.927s 视频并观察自动循环。切页旧 video 已暂停且移出 DOM；宿主 visible=false 时视频 currentTime 与 motion frame 停止；关闭清理；暂停/继续/重播可用。 |
| V06 阅读状态 | 初始化和导航不记访问；隐藏挂载不记访问，实际图/视频或完整错误回退出现后且可见、两绘制帧后才访问。未读末页圆点禁用；快速跳步纯函数拒绝；全部已见但未点开始保持未完成；Esc 后重开接续最后页，点击开始才完成。真实工作台锁交 n04。 |
| V07 更多教学 | 固定顺序 tabs、每 topic 独立页码；诊断 target 精确定位。原生 dialog showModal 使背景不能获焦；真实 Tab/ShiftTab 包围、方向键切 tab、Delete 不冒泡、Esc 回到更多教学触发按钮。业务轮询和 timeupdate 保持同一个 dialog/video DOM 与焦点。 |
| V08 本地媒体/回退 | 所有媒体来自 localhost，外部请求数组为空。OS 减少动态效果默认视频 paused/currentTime=0；poster/完整步骤可读，手动播放有效；之后开启减少动态效果撤销旧手动许可。缺文件与 play() 拒绝均显示完整步骤，仍可逐页学习。正式 codec、离线 ZIP 与原生隐藏事件交 g01。 |
| V09 持久化 | 真 IndexedDB close/reopen 保留完成/topic位置；workspace/origin/level/revision 独立；contentVersion 修正不重读；旧 course visit/成绩不算完成；旧异步 load 不覆盖新会话写；并发写保存最新版本。写失败保留会话完成、错误提示/重试，flush 实际 false；恢复后重试与 flush 实际 true。真实旧资料升级/关卡入口交 n04。 |

## 无手势冷启动媒体证据

主 harness 先在新隔离 profile 阅读到 `intro-task` 视频页并 flush，关闭整个 Chromium persistent context。随后重新 `chromium.launchPersistentContext` 启动新浏览器进程并创建新 document，复用该隔离 profile 的 IndexedDB；访问 `?auto` 后没有点击、键盘或显式 focus，直接读取 video。

恢复 scope：`workspaceId=n02-isolated`、`origin=fixture`、`levelId=fixture-first-call`、`introRevision=1`。`browser-results.json.coldStart` 记录 interactionsBeforeSampling=0、play-request、playing、time。实测 currentTime 0.122702 → 0.784073，paused=false、muted=true、volume=0，readyState=4，尺寸960×540，duration=7.926548s。完整循环逐样本轨迹位于 `.media`，逐事件轨迹位于 `.eventTraces`。

这是真实 headless Chromium 播放证据；未使用全局 autoplay 放行 flag。不是用户点击更多教学后才进行的自动播放观察，也不是只有 poster 的截图。

## 视觉复核

Owner 已实际查看 intro、视频三阶段、more A/B 容器、错误回退截图；Manager 已抽查两尺寸与正常/异常媒体画面。样例是自制图解，不冒充实际产品操作录屏。

| 浏览器逻辑尺寸 | DPR | footer bottom | 中央媒体/正文高度比 | 横向溢出 |
| --- | --- | --- | --- | --- |
| 1440×900 | 1 | 860 | 68.6% | 无 |
| 1366×768 | 1 | 748 | 71.4% | 无 |
| 800×600（额外受限窗口） | 1 | 590 | 64.2% | 无 |

截图：intro-1440x900.png、intro-1366x768.png、intro-800x600.png、intro-video.png、video-process-5.png / -14.png / -23.png、intro-motion-last-before-start.png、more-sessions-1440x900.png、more-sessions-1366x768.png、more-sessions-last-page.png、reduced-motion-readable.png、save-failure.png、missing-video-fallback.png、play-rejected-fallback.png。

## 边界与未声称项

- 应用模型调用、网页工具调用均 0；主 harness apiRequests/externalRequests/errors 均为空。未读取 key、个人 profile 或登录账号。
- 本节点只用无头浏览器；系统 DPI/物理合成、宿主最小窗口、真实 WebView2 document.visibilitychange、Windows ZIP codec 与发布包均未在这里验收，交 g01。
- `visible=false` 的宿主隐藏接缝已真实驱动媒体并检查停住；模块同时监听 document.visibilitychange，原生最小化路径仍需 g01。
- 没有修改 sharedcanvas、真实关卡入口、课程/运行数据或旧 store；没有合并 master、push、发布或打 Windows 包。
- 全量 `pnpm check` 与正式打包仅由 g01 运行；本节点不将局部通过写成最终门禁通过。
