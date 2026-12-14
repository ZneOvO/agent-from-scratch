# 集成与验收脚本的现状

这个目录里的脚本分两类，可信程度不同。

## 现行、按 0.4.0 界面维护的

| 位置 | 内容 | 怎么运行 |
|---|---|---|
| `level05/e2e/course.spec.ts` | 第五关端到端测试：五轮教学、接线、运行、交付、恢复、跨标签页锁定，也会经过前四关的入场教学与目录 | `pnpm test:e2e`。使用本机 Edge；模型与工具请求由 `server.ts` 里的本地测试替身应答。完整跑一遍约十多分钟，其中有三次 61 秒的限流等待 |

同目录的另外两个文件不在 `pnpm test:e2e` 里：

- `boundaries.spec.ts` 的准备步骤是按更早的产品结构写的（旧的本地数据库名、全局凭据面板、"进入下一关"按钮），在 0.4.0 改版之前就已经无法通过，每项都在准备阶段两秒内失败。要用它需要先重写准备步骤。
- `teaching-reading.spec.ts` 依赖 `course.spec.ts` 用 `LEVEL05_RETAIN_SCENE` 留下的现场，单独运行没有意义；它里面与界面有关的步骤已按 0.4.0 更新，但没有实际运行过。

本机的 pnpm 版本与仓库锁定版本不一致时，用环境变量 `LEVEL05_SERVER_COMMAND` 指定启动测试服务的命令，例如 `"<node.exe>" node_modules/tsx/dist/cli.mjs tests/integration/level05/e2e/server.ts`，再用 `node node_modules/@playwright/test/cli.js test -c tests/integration/level05/e2e/playwright.config.ts` 运行。证据默认写到上一轮交付的目录，运行前用 `LEVEL05_EVIDENCE_DIR` 指到别处，以免覆盖。

`server.ts` 也可以单独启动，当作一个前四关已通关、第五关已开放、可以发起运行的预览环境（`http://127.0.0.1:30905`）。

## 历史：各次交付留下的一次性验收脚本

其余目录（`canvas-*`、`workshop-guidance`、`g01`、`level04`、`n06`–`n09`），以及 `apps/web/src/**/harness/*.mjs`、`scripts/` 下的 `*-browser.mjs`、`g01-*.mjs` 等，是每次交付时为取得验收证据而写的脚本。它们：

- 按当时的界面写死了选择器、文案、颜色和尺寸（例如纸色 `rgb(255, 253, 248)`、顶栏 76px、右侧结果竖条、组件详情是原生弹窗、第五关的"课程目录""全屏工作区"按钮）；
- 大多依赖 Playwright 自带的浏览器，或通过 CDP 连接真实桌面窗口；
- **没有随 0.4.0 的界面改版更新，在新界面上不能直接通过。**

0.4.0 改版时保留了它们普遍依赖的类名与 `data-*` 属性（见 `docs/plans/ui-refresh-b/implementation-plan.md` 第 10 节各阶段的"保持不变"），所以要复用其中某一个时，通常只需改它写死的那几处。改版去掉或改变的东西，同一节各阶段的"去掉的东西""已知遗留"里逐条列了。

不要把这些脚本过去的通过记录当作当前界面的验收结论。
