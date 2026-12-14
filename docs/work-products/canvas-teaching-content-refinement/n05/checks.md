# n05 成片检查记录

环境：Node 24.19.0（bundled Node 实路径），Playwright Chromium headless；Web renderer DPR=1。所有浏览器 context 新建且只允许 127.0.0.1 网络；后端隔离 fixture transport，无真实模型/网页工具请求。无用户桌面键鼠或前台操作。

下面路径均相对本 n05 工作树；大日志均在 `D:/CodexTaskData/canvas-teaching-content-refinement/n05/`。使用 Node 命令前将 bundled Node 目录放到命令级 PATH。未跑完整 pnpm check、Windows 打包、原生最小化或 DPI 门禁。

| 实际命令/动作 | 退出码与结果 |
| --- | --- |
| `node --import tsx scripts/tutorials/render-diagrams.mjs`，设置 `TUTORIAL_EVIDENCE_DIR=docs/work-products/canvas-teaching-content-refinement/n05` | 0；83页、8影片、0 pending；最终5个wide录像页复用已有recording布局 |
| `node node_modules/vite/bin/vite.js build`（e936 新冻结源、41705fb 新冻结源分别执行；最终注册后再执行） | 各0；最终日志 media-build.log；大chunk提示保留，未改拆包 |
| `node docs/work-products/canvas-teaching-content-refinement/n05/record.mjs l1-connection,l1-connect`，record-v4 | 0；画布片采用；连接片后来因真实状态缺陷拒收 |
| `node .../n05/record.mjs l4-layers,l5-sessions`，record-v6 | **1**；L4子任务独立完成、编码0，后续L5选择器超时。L4最终文件另经逐秒审阅/自然播放/hash验证通过；不把整条命令写成0 |
| `node .../n05/record.mjs l1-connection,l2-history,l5-sessions`，record-v9 | 0；三片最终采用 |
| `node .../n05/record.mjs l3-results`，record-v12 | 0；最终采用 |
| `node .../n05/record.mjs l1-connection-independent`，record-v13 | 0；最终采用 |
| `node .../n05/record.mjs l5-model-connection`，record-v15 | 0；最终采用；v14编码0但取景不合格，已拒收 |
| `python docs/work-products/canvas-teaching-content-refinement/n05/extract-review.py <各最终片目录>` | 8次均0；只从最终编码文件提取每整数秒及全部阶段帧，实际ffmpeg命令/exitCode见各review-index.json |
| `node .../n05/preview-final-candidates.mjs`，player-v2 | 0；7片候选1366/1024取景；发现wide最小窗口缩小，改媒体引用布局 |
| `node .../n05/verify-playback.mjs`，playback-v2 | 0；7片自动静音自然整循环、暂停/重播、hostVisible停止、切页卸载、减少动态、坏媒体与重试 |
| `node .../n05/verify-playback.mjs l5-model-connection`，playback-v3 | 0；最后L5片同项通过；无需重跑其他7片相同字节和播放器实现 |
| `node .../n05/finalize-media.mjs` | 0；核对每片最终sha/整循环/停止状态/编码审阅sha/poster阶段后，才置8 verified |
| `node scripts/tutorials/make-manifest.mjs` | 0；194活动资产+195历史资产=389，全部本地 |
| `N05_PRODUCTION_MEDIA=1 N05_PREVIEW_ROOT=.../player-final node .../n05/preview-final-candidates.mjs` | 0；正常生产catalog，8片各阶段1366及最小1024/滚动；无videoTrial候选标签 |
| `node .../n05/verify-pages.mjs` | 0；83实际渲染页，22主题均有过程媒体；无pageerror/横向溢出；1440×900固定footer可达 |
| `TUTORIAL_DATA_ROOT=.../pages-final python docs/work-products/canvas-teaching-content-refinement/n04/contact-sheets.py` | 0；生成11联系表，全部逐张查看；原n04脚本只读复用，输出n05 |
| `node node_modules/vitest/vitest.mjs run apps/web/src/tutorials/catalog/catalog.test.ts apps/web/src/tutorials/progress.test.ts` | 0；2文件19测试（tutorial-tests.log） |
| `node node_modules/typescript/bin/tsc --noEmit` | 0（typecheck.log） |
| `node node_modules/eslint/bin/eslint.js docs/work-products/canvas-teaching-content-refinement/n05/*.mjs docs/work-products/canvas-teaching-content-refinement/n05/*.ts scripts/tutorials/topics-content.mjs scripts/tutorials/render-diagrams.mjs scripts/tutorials/make-manifest.mjs apps/web/src/tutorials/catalog/harness.tsx` | 首次1，仅harness未使用变量/全局声明；修正后0（lint-final.log）；新增audit脚本再单独lint |
| `node node_modules/eslint/bin/eslint.js docs/work-products/canvas-teaching-content-refinement/n05/audit-media.mjs` | 0（lint-audit.log） |
| `node .../n05/audit-media.mjs` | 0；8片/389资产/6旧片/397dist文件；目录正文、标题、introRevision对比41705fb完全相同；源/manifest/dist字节一致 |
| 按本节点PID和命令行停止服务，核查3196/5187 | 0；ports-released.json，无剩余监听 |

其他失败均保留：record-v10等待节点不足；record-v11 L3使用错误toolCallId选择器；早期record-v1..8相机/初态/断言问题见review.md。player-v1在复制新增视频时Vite Windows watcher EBUSY，后改为停服复制再启动；playback-v1坏媒体拦截glob误匹配带src参数的页面，改为URL pathname精确匹配后全通过。第一次直接运行render-diagrams漏`--import tsx`而退出1，正确命令退出0。它们不被当成产品通过证据。

浏览器 hostVisible=false 验证的是原TutorialPlayer可见性入口，不是实际Windows最小化。正式宿主冷启动无激活播放、最小化、DPI、DPAPI和最终ZIP由g01实际执行。
