# n04-session-layout — L5 首屏空白修复

基线：`0abec2d81ed88aeb3765e7b0dfc732e834a0f165`。生产改动只有 `apps/web/src/tutorials/gate.css` 一行：第二个 selector 从任意 `.legacy-session-lock` 收窄到 `.graphical-workspace > .legacy-session-lock`，第一个 selector 保留。L5 前方的空 fieldset 不再获得 100% 高度；L1–4 仍保留满高布局。没有改 JS/controller/Session/课程数据/媒体/计划。

## 实际 renderer 证据

`renderer-server.ts` 从已验收 n05 fixture server 只改来源说明、3197 端口及本修复数据目录。先修课程由真实 fixture 执行器与评测器运行、验收，绝非写完成 Run。新 headless context 通过真实课程目录按钮进入五关，顺序阅读全部 26 页并点击开始；没有写阅读进度或 Run 标记。浏览器禁止非 127.0.0.1 请求，真实模型/网页工具请求均 0。

`verify-layout.mjs` 在当前真实产品 renderer 中临时加载基线原始 gate.css 来重现旧 cascade，随后移除测试 style 测量实际修复 CSS。这是明确标注的 CSS 前后几何对照，不冒称独立旧构建或 Windows 原生结果。先通过真实阅读、业务恢复与保存状态，再在 scrollY=0 和两次 RAF 后测量。

| 尺寸 | L5 空 fieldset 旧→新 | L5 workspace top / status bottom | L1–4 footer bottom |
| --- | --- | --- | --- |
| 1440×900 | 987.797→0 | 211.984 / 372.813 | 892 |
| 1366×768 | 987.797→0 | 211.984 / 372.813 | 763 |
| 1008×661 | 987.797→0 | 211.984 / 372.813 | 656 |

15 组全部通过。L1–4 graphical/fieldset/canvas/footer 的旧新矩形逐项深等，canvas 正好延伸到 viewport 底；三尺寸 L5 标题、状态与入口在首屏。1008×661 是 renderer viewport 模拟，不是本节点的原生 DPI 证明。外部 `renderer-v1/geometry.json` 和对应 PNG 保留前后值；已实际查看旧空白、新 L5 1440/1008、L1 1008、L4 1366、两条视频对应全屏布局截图。

## 两条 L5 成片无需重录

n05 `record.mjs` 两个 job 都在开始编码录制之前点击“全屏工作区”。`.session-workspace.fullscreen` 是 `position:fixed; inset:0`，本修复只影响其外部空兄弟的普通流高度。实际 renderer 对 Session 会话（1024×768）、内核入口和模型表单（1366×768）做三组基线/修复 CSS 对照，相关工作区、标题、状态、tabs、列表、入口、表单/底部区域矩形全部深等；退出全屏后普通流首屏也正常。

| 成片 | bytes | SHA256 |
| --- | --- | --- |
| l5-sessions | 1142829 | 9cb9be1655a67822520c705640ab4b56b00379250c67eb677dc4a401103019b1 |
| l5-model-connection | 982998 | 5f2d0afee2a6549cb6a92a295892a57fa89eccb7039b5c7f4b3060546d6dccb6 |

两片与基线 git blob、当前 manifest 完全一致，旧真实 sourceCommit 保留，没有改视频/注册/标题/媒体状态。此处验证布局影响与字节，不重复 g01 已通过的原生媒体播放。

## 命令与限制

进程 PATH 使用 bundled Node 24.19.0、只读 pnpm 11.19.0 wrapper；安装仅本树。工作目录为本修复树，大日志在 `D:/CodexTaskData/canvas-teaching-content-refinement/n04-session-layout/`。

| 实际命令 | exit / 结果 |
| --- | --- |
| `pnpm install --offline --frozen-lockfile` | 0；install.log |
| `node node_modules/vite/bin/vite.js build` | 0；build.log，保留已有 bundle size 警告 |
| `node --import tsx docs/work-products/canvas-teaching-content-refinement/n04-session-layout/renderer-server.ts` | 成功监听租约 3197，验证后按 PID/命令行停止；server.log/ports-released.json |
| `node docs/work-products/canvas-teaching-content-refinement/n04-session-layout/verify-layout.mjs` | 0；15几何组、3全屏组、2视频hash，pageerror/外网请求0；renderer-v1.log |
| `node node_modules/vitest/vitest.mjs run apps/web/tests/tutorial-gate.test.tsx apps/web/tests/session-teaching-presentation.test.tsx` | 0；2 files / 7 tests；tests.log |
| `node node_modules/eslint/bin/eslint.js docs/work-products/canvas-teaching-content-refinement/n04-session-layout/verify-layout.mjs docs/work-products/canvas-teaching-content-refinement/n04-session-layout/renderer-server.ts` | 0；lint.log |
| `git diff --check` | 0 |
| `node docs/work-products/canvas-teaching-content-refinement/n04-session-layout/collect-evidence.mjs` | 0；源码、构建与外部证据大小/SHA256 索引 |

没有失败尝试被覆盖；旧 CSS 空白反例截图和 g01 原始 native JSON 的引用/hash 均保留。未跑全量 check、原生、重录或打包；3197 已释放，未使用3210、用户桌面或个人凭据。g01 合入后重建正式 ZIP 并做受影响原生几何门禁。
