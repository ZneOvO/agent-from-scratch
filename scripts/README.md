# scripts/ 说明

这里有两类东西：

- **现在在用的**：`package.json` 的命令引用到的脚本、被测试导入的脚本、教学素材的生成工具。
- **历史的**：历次交付时写的一次性验收和调试脚本，没有随 0.4.0 的界面改版更新。

项目正要迁移成纯网页版。按[实施计划](../docs/plans/browser-only/implementation-plan.md)阶段 5，桌面启动器、打包脚本、`server-bundle.mjs` 和历史验收脚本都会删除。下面各表的"阶段 5"一栏标出了去向。

## 现在在用的

| 文件 / 目录 | 谁在用 | 做什么 | 阶段 5 |
| --- | --- | --- | --- |
| `dev.mjs` | `pnpm dev` | 同时启动后端（`tsx watch apps/server/src/index.ts`）和 Vite 前端 | 改成只启动 Vite |
| `build.mjs` | `pnpm build`，`package-windows.mjs` | Vite 构建前端；把服务端打成 `dist/server/index.js`；写出 `dist/server/runtime-packages.json` | 改成只输出静态文件 |
| `check-boundaries.mjs` | `pnpm lint` | 三条检查：`packages/contracts/src` 只导入 `zod` 和同目录文件；浏览器侧代码（`packages/*/src`、`packages/levels/server`、`apps/web/src` 除测试和 harness、`apps/web/phase0`）不能导入 Node 模块、只能在 Node 里跑的库和后端代码；`packages/integrations/src/real-host.ts` 只有两个宿主入口可以导入 | 保留 |
| `server-bundle.mjs` | `build.mjs`，`launcher/verify-*.mjs`，几个驱动桌面窗口的历史脚本 | 用 esbuild 把服务端入口打成单个文件，`jsdom` 留在外面 | **删除** |
| `package-windows.mjs` | `pnpm package:windows`，`pnpm package:windows:offline` | 打 Windows 便携包：先构建，再复制依赖和 Node、准备 WebView2、编译启动器、压成 ZIP，输出到 `release/`。`--offline` 额外带上 WebView2 Fixed Runtime | **删除** |
| `launcher/` | `package-windows.mjs`，`pnpm test:launcher`，`pnpm test:desktop` | 桌面启动器，见下 | **删除** |
| `level04-context-sizing.ts`、`level05-context-sizing.ts` | 前者：`packages/integrations/tests/context-sizing.test.ts`。后者：只有 `measure-level05-context.ts`，2026-12-14 起没有测试用它 | 按完整网页内容测算第四、五关的上下文容量。纯计算，不联网 | 计划没有点名 |
| `phase0-verify.ts` | `pnpm phase0:verify` | 纯网页版阶段 0 的自检：把验证页面的检查打成浏览器包，在去掉 Node 专有全局对象的环境里运行。见 [apps/web/phase0/README.md](../apps/web/phase0/README.md) | 阶段 1 做完后和验证页面一起删除 |
| `phase0-snapshots.ts` | 手动运行 | 生成验证页面用的占位网页快照（不是真实网页），写到 `apps/web/phase0/public/webpage-library/` | 随验证页面一起删 |
| `build-webpage-library.ts` | `pnpm webpage-library:build` | 生成正式的课程网页库：联网读取 `packages/levels/src/course-webpages.ts` 列出的网页，写到 `apps/web/public/webpage-library/`。全部成功才写文件。要在能访问 docs.python.org 的机器上运行；2026-12-14 时还没有运行过 | 保留 |
| `tutorials/` | 手动运行 | 教学页的内容源文件，以及图解、录像、素材清单的生成和核对工具。见 [tutorials/README.md](tutorials/README.md) | 保留；计划要求重录受影响的 4 段录像 |

`pnpm phase0` 直接调用 Vite（配置在根目录的 `vite.phase0.config.ts`）。`pnpm dev:web`、`dev:server`、`typecheck`、`test`、`test:contracts`、`test:e2e`、`start` 不经过这个目录。阶段 5 还会新增 `pnpm preview`。

### `launcher/`

| 文件 | 做什么 |
| --- | --- |
| `Launcher.cs`、`DesktopWindow.cs`、`DesktopSettings.cs`、`LocalService.cs`、`CredentialReferences.cs` | 桌面启动器的 C# 源码：窗口、设置、本地服务进程、凭据 |
| `NativeDialogFixture.cs` | 只在测试配置下启用的原生对话框替身 |
| `build-native.ps1` | 编译启动器 |
| `copy-dependencies.mjs`、`prepare-webview2.mjs`、`zip-directory.mjs` | 打包用：复制运行依赖和许可文件、准备 WebView2、生成 ZIP |
| `node-lock.json`、`webview2-lock.json` | 随包的 Node 和 WebView2 的版本、下载地址和校验值 |
| `licenses/` | 随包分发的许可文件 |
| `README.txt` | 随包分发的使用说明，打包时复制为 `使用说明.txt` |
| `verify-package.mjs` | `pnpm test:launcher` 和 `pnpm test:desktop` 都是它。参数是打好的 ZIP；脚本要求在 `tests/integration/n06/perf/isolated_desktop.py` 提供的独立桌面里运行 |
| `verify-import.mjs` | 针对连接文件导入的定向检查，不在 `package.json` 里 |
| `fixture-server.ts`、`fixture-renderer.ts` | `verify-package.mjs` 编进解压副本的测试替身，不随包分发 |

## 历史验收 / 调试脚本

都不被 `package.json` 引用，都不在 `vitest run` 里。实施计划阶段 5 把"历史验收脚本"列为删除对象（9.4 点名的是 `tests/integration` 下的，这里的属于同一类）。

| 文件 | 当时用来做什么 | 运行前提 |
| --- | --- | --- |
| `g01-*`（14 个，含 `g01-tsconfig.json`、两个 `.py`） | 前四关画布版在桌面包里的验收：窗口驱动、真实模型路径、费用台账、压缩包和密钥泄漏审计、DPI 检查 | 多个脚本写死了原作者电脑上的路径，包括费用台账和测试用 key 文件的位置；输出写到 `docs/work-products/` 下 |
| `budget-baseline.mjs`、`budget-browser.mjs`、`budget-migration-browser.mjs`、`budget-adoption-capture.mjs` | 调整单次输出 token 上限时的新旧兼容验证 | 环境变量 `BUDGET_BASELINE_SOURCE`、`BUDGET_BASELINE_OUTPUT`、`BUDGET_BASELINE_FIXTURE`、`BUDGET_BROWSER_OUTPUT`，指向仓库外的基线源码和样本 |
| `singleton-baseline.mjs`、`singleton-browser.mjs`、`singleton-history-locks.mjs`、`singleton-evidence-audit.mjs` | "部分组件每关只能放一个"规则的新旧兼容验证 | 环境变量 `SINGLETON_*`，同样指向仓库外的基线 |
| `editability-workbench.mjs`、`editability-session-fixture.ts` | 画布编辑相关的浏览器检查和配套夹具 | 环境变量 `N02_OUTPUT`、`N02_BASELINE` |
| `measure-level04-context.ts`、`measure-level05-context.ts` | 真实抓取两个 Python 文档页面，生成上下文容量测算数据；`--replay` 用已存的结果重算，不联网 | 默认输出到 `docs/work-products/` 下。原来有测试读这些输出，2026-12-14 已删除，见 [tests/README.md](../tests/README.md) |
| `debug/level05/` | 一次已暂停的网络诊断：`production-connector.test.ts` 加它自己的 `vitest.config.ts` | 见下 |

关于 `debug/level05/`：

- 它不在根目录 `vitest.config.ts` 的范围里，要跑得显式指定：`corepack pnpm exec vitest run -c scripts/debug/level05/vitest.config.ts`。
- 它不含凭据，也不发 HTTP 请求：只做 DNS 和 TLS 连接，拿到连接后立刻销毁。用 `DEBUG_MODE`（`abort`、`busy`）和 `DEBUG_CLOSE_SOCKET=1` 切换场景。
- 结果写到 `docs/work-products/` 下。它不属于课程验收。

## 删除之前要知道的依赖

- `budget-*.mjs`、`singleton-*.mjs` 里的浏览器脚本导入 `tests/integration/canvas-onboarding-gate/read-tutorial.mjs`，以及 `canvas-workbench/`、`canvas-onboarding-native/` 里的辅助文件。
- `tutorials/recording/record.mjs` 也导入 `read-tutorial.mjs`；`tutorials/recording/server.ts` 导入 `apps/server` 和 `tests/fixtures/canvas.ts`。删历史目录和 `apps/server` 时，录像流程要一起改。
- `server-bundle.mjs` 被 `build.mjs` 导入，删它之前先改 `build.mjs`。
- `level04-context-sizing.ts` 被 `packages` 的测试导入，不能和别的历史脚本一起删。`tutorials/content-data.mjs`（连同它导入的两个内容源）被 `apps/web/src/tutorials/catalog/catalog.test.ts` 导入。
- eslint 覆盖这个目录下全部 `js/mjs/ts` 文件，所以历史脚本也要过 lint。
