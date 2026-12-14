# tests/integration/ 说明

这个目录里有两类东西，可信程度不同：

- **现行的**：按 0.4.0 界面维护，现在还在跑。
- **历史的**：历次交付时为取得验收证据写的一次性脚本，没有随 0.4.0 的界面改版更新。

整个 `tests/` 的总览、已知基线和迁移时的处理办法，见 [../README.md](../README.md)。

## 现行：第五关端到端测试（`level05/e2e/`）

| 文件 | 状态 |
| --- | --- |
| `course.spec.ts` | 现行。两个用例：五轮教学、接线、运行、A/B 交付；恢复、跨标签页锁定、停止后的队列、保存重试。途中也会经过前四关的入场教学和目录 |
| `server.ts` | 现行。测试服务：Vite 从源码提供前端（30905 端口），后面接真实的服务端应用（30906 端口）；模型和网页请求由本地测试替身应答 |
| `playwright.config.ts` | 现行。用本机的 Edge，无界面运行 |
| `boundaries.spec.ts` | **不能用**，也不在 `test:e2e` 里。准备步骤按更早的产品结构写：打开的是旧数据库名 `agent-learning-workspace`（现在是 `agent-learning-workspace-v2`），要点击的"凭据与配置文件"在 `apps/web/src` 里已经找不到。要用得先重写准备步骤 |
| `teaching-reading.spec.ts` | 不在 `test:e2e` 里。没设 `LEVEL05_RESUME_SCENE` 时自动跳过；它要接着 `course.spec.ts` 用 `LEVEL05_RETAIN_SCENE` 留下的现场跑，单独运行没有意义 |

**运行**：`corepack pnpm test:e2e`。

- 第一个用例的超时预算是 11 分钟，其中有三次 61 秒的限流等待；第二个是 3 分钟。
- 配置里启动测试服务的默认命令是 `pnpm exec tsx tests/integration/level05/e2e/server.ts`，要求 PATH 上有 `pnpm`。没有的话，用下面的 `LEVEL05_SERVER_COMMAND` 换掉，再直接调用 Playwright：
  `node node_modules/@playwright/test/cli.js test -c tests/integration/level05/e2e/playwright.config.ts course.spec.ts`
- 端到端测试还没有在 2026-12-14 换的新电脑上跑过。

**环境变量**：

| 变量 | 作用 |
| --- | --- |
| `LEVEL05_SERVER_COMMAND` | 启动测试服务的命令。例如 `"<node.exe 的路径>" node_modules/tsx/dist/cli.mjs tests/integration/level05/e2e/server.ts` |
| `LEVEL05_EVIDENCE_DIR` | 截图等输出写到哪里。不设时 `course.spec.ts` 写到 `docs/work-products/level-05-session-control/n06/browser`（已被 `.gitignore` 忽略）。建议指到 `test-results/` 下 |
| `LEVEL05_TEST_TIMEOUT_MS`、`LEVEL05_RECOVERY_TIMEOUT_MS` | 两个用例各自的超时预算，默认 660000 和 180000 |
| `LEVEL05_RETAIN_SCENE`、`LEVEL05_RESUME_SCENE` | 保留、接续一次运行留下的现场（存在 `test-results/level05-scene/`） |
| `LEVEL05_FRONTEND_PORT`、`LEVEL05_FIXTURE_PORT` | `server.ts` 的两个端口，默认 30905 和 30906。Playwright 配置里的地址写死为 30905 |

**当预览环境用**：`server.ts` 可以单独启动，得到一个前四关已通关、第五关已开放、可以发起运行的环境，不花钱。

```powershell
node node_modules/tsx/dist/cli.mjs tests/integration/level05/e2e/server.ts
```

地址是 `http://127.0.0.1:30905`。

## 各子目录

"在跑"指其中的 `*.test.ts` 在 `vitest run` 里。除 `level05/e2e/` 外，所有 Playwright 用例和 `.mjs` 脚本都属于历史。

| 目录 | 类别 | 内容 |
| --- | --- | --- |
| 顶层 5 个 `*.test.ts` | 在跑 | 第五关的会话编译、会话服务、交付；输出上限兼容；教学单例 |
| `level05/` | 在跑 + 现行端到端 | 6 个集成测试；`e2e/` 见上；`production/e2e/` 是历史，对着 `pnpm start` 起的生产服务跑 |
| `level04/` | 在跑 + 历史 | 后端、前端集成测试在跑；`e2e/` 是历史 |
| `architecture/` | 在跑 | `recovery.test.ts`：运行报告写入本地历史和重启后的恢复 |
| `g01/` | 在跑 + 历史 | `application.test.ts` 测服务端的会话隔离、限流、停止、SSE 等机制；`e2e/` 是历史 |
| `canvas-loop/` | 在跑 + 历史 | `session-projection.test.ts` 在跑；第四关到第五关的 Playwright 用例和桌面窗口驱动是历史 |
| `canvas-onboarding-gate/` | 在跑 + 历史 | `reward-compatibility.test.ts` 在跑；入场教学的验证和录制脚本是历史。**`read-tutorial.mjs` 是现行依赖**，见下 |
| `canvas-visual-n02/` | 在跑 | `persistence.test.ts`：画布的保存、编译、运行、判分和重新打开 |
| `canvas-workbench/` | 历史 | 前四关画布工作台的 Playwright 用例和桌面窗口驱动。它的 `server.ts`、`journey.mjs`、`component-connection.mjs`、`workbench-pages.mjs` 被别的历史脚本共用 |
| `canvas-g01/` | 历史 | 驱动解压后的桌面包，另有压缩包审计和 DPI 检查 |
| `canvas-onboarding-content/` | 历史 | 教学页、图解和录像的预览、录制、核对脚本 |
| `canvas-onboarding-native/` | 历史 | 在桌面包里验证入场教学、指针操作、恢复和故障等，见下 |
| `canvas-visual/`、`canvas-workshop/` | 历史 | 画布外观和工作台的无界面浏览器检查脚本 |
| `workshop-guidance/` | 历史 | 8 个 Playwright 用例和 2 份配置；`session.config.ts` 是换了地址再跑一遍 `level05/e2e/course.spec.ts` |
| `n06/` | 历史 | `e2e/`：长内容阅读的用例；`perf/`：性能测量脚本，含 `isolated_desktop.py` |
| `n07/`、`n08/`、`n09/` | 历史 | 对着 `tests/fixtures/` 下同名夹具服务跑的 Playwright 用例 |

两点补充：

- **`canvas-onboarding-gate/read-tutorial.mjs`**：公用的"读完入场教学"辅助函数。它在真实界面上逐页翻、点"开始搭建"、等进度存好，不直接写阅读记录。`level05/e2e/course.spec.ts`、`scripts/tutorials/recording/record.mjs` 和很多历史脚本都导入它。
- **`canvas-onboarding-native/`**：脚本用 `--desktop-test=<配置名> --test-cdp=<端口>` 启动解压后的 `Agent学习.exe`，再经 CDP 连接窗口。本地服务固定占用 3210 端口，所以只能一个一个跑。当时要求通过 `n06/perf/isolated_desktop.py` 在独立的 Windows 桌面里启动。输出根目录由 `WORKSHOP_G01_ROOT` 指定，默认值是原作者电脑上的路径。

## 用历史脚本之前要知道

仓库别处也有同类的历史脚本：`apps/web/src/**/harness/*.mjs`，以及 `scripts/` 下的 `*-browser.mjs`、`g01-*.mjs` 等（见 [scripts/README.md](../../scripts/README.md)）。它们的共同点：

- 按当时的界面写死了选择器、文案、颜色和尺寸。例如纸色 `rgb(255, 253, 248)`、第五关的"课程目录""全屏工作区"按钮。
- 大多用 Playwright 自带的浏览器，或经 CDP 连接真实的桌面窗口。
- 很多脚本把输出写到 `docs/work-products/` 下，或者写死了原作者电脑上的路径。
- **没有随 0.4.0 的界面改版更新，在新界面上不能直接通过。**

**不要把这些脚本过去的通过记录当作当前界面的验收结论。**

0.4.0 改版时保留了它们普遍依赖的类名和 `data-*` 属性，所以要复用某一个时，通常只需改它写死的那几处。要查改版保留了什么、去掉了什么，看旧的改版实施计划第 10 节：

```powershell
git show b864570:docs/plans/ui-refresh-b/implementation-plan.md
```

按[实施计划](../../docs/plans/browser-only/implementation-plan.md) 9.4，这些历史脚本在阶段 5 一次性删除；第五关端到端测试移植后保留。
