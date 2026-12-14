# tests/ 说明

这里放跨模块的测试、测试夹具，以及历次交付留下的一次性验收脚本。各模块自己的单元测试在 `packages/*/tests`、`apps/*/tests` 和 `apps/web/src/**`，不在这里。

项目正要迁移成纯网页版，`apps/server` 会被删除（见[实施计划](../docs/plans/browser-only/implementation-plan.md)）。这个目录的大部分内容直接或间接依赖它，动手前先看最后一节。

## 怎么跑

用 Node 24.19.0，在仓库根目录执行。

| 目的 | 命令 |
| --- | --- |
| 全部单元测试 | `corepack pnpm test`（即 `vitest run`） |
| 单个文件 | `corepack pnpm exec vitest run <路径>` |
| 第五关端到端 | `corepack pnpm test:e2e` |

- `vitest run` 的范围写在根目录 `vitest.config.ts`：
  - 收 `packages/`、`apps/`、`tests/` 下的 `*.test.*` 和 `*.spec.*`；
  - 排除所有 `e2e/` 目录，以及 `integration/canvas-workbench/course.spec.ts`、`integration/canvas-loop/course.spec.ts`、`integration/workshop-guidance/*.spec.ts`。被排除的都是 Playwright 用例。
- 全仓库有 121 个文件在 `vitest run` 里，其中 19 个在 `tests/` 下。
- `test:e2e` 只跑 `integration/level05/e2e/course.spec.ts`，用本机的 Edge。细节见 [integration/README.md](integration/README.md)。
- 不在 `vitest run` 里的文件仍然参与 lint 和类型检查：eslint 覆盖全部 `js/mjs/ts/tsx`，`tsconfig.json` 收了 `tests/**/*.ts`。

## 目录

"引用 apps/server"一栏是直接写了 `apps/server` 路径的文件数（`grep -rl "apps/server" tests`）。合计 38 个：`architecture` 1、`fixtures` 17、`integration` 19、`release` 1。其中 36 个是 import，2 个只是路径字符串。

| 位置 | 内容 | 在 `vitest run` 里 | 引用 apps/server |
| --- | --- | --- | --- |
| `architecture/` | `composition.test.ts`：编译器和运行引擎的组合测试，`fixtures.ts` 是它的辅助。`verify-boundaries.mjs`：历史验收脚本，拿旧提交号做 `git diff` | 1 个文件 | 1（`verify-boundaries.mjs`，路径字符串） |
| `fixtures/` 顶层 | `canvas.ts`：画布服务的测试替身。`apps/server/tests`、`apps/web` 的测试、现行端到端测试和教学录像都在用。`canvas-crash-child.ts`、`canvas-budget-recovery-child.ts`、`canvas-budget-host.cs`：子进程夹具 | 被测试引用 | 3 |
| `fixtures/level04/` | `application.ts`：第四关的应用夹具和参考方案，第五关的测试也用。其余 3 个是历史的检查脚本和真实模型冒烟脚本 | 被测试引用 | 2 |
| `fixtures/level05/` | `application.ts`、`submission-application.ts`：接了测试替身的完整后端。`session-artifact.ts`、`sse-transport.ts`、`real-ledger.ts`：小工具。其余 `real-*`、`measure-*`、`provider-probe.ts` 等是历史的真实模型验收脚本 | 被测试引用 | 5 |
| `fixtures/g01/` | 给 `integration/g01` 用的应用夹具，带一个 `server.ts`（3187 端口） | 被测试引用 | 3 |
| `fixtures/n07/`、`n08/`、`n09/` | 用 v1 课程包搭的应用夹具，分别装了第 1 关、第 1–2 关、第 1–3 关。各带一个 `server.ts`（3197、3198、3199 端口） | 被测试引用 | 1、1、2 |
| `integration/` 顶层 `*.test.ts` | 5 个：第五关的会话编译、会话服务、交付；输出上限兼容；教学单例 | 5 个文件 | 3 |
| `integration/level05/` | 第五关的集成测试 6 个。`e2e/` 是现行端到端测试，`production/e2e/` 是历史脚本 | 6 个文件 | 3 |
| `integration/level04/` | 第四关的后端、前端集成测试。`e2e/` 是历史脚本 | 2 个文件 | 1 |
| `integration/` 其余子目录 | 历史验收脚本，其中 5 个 `*.test.ts` 仍在跑。逐个说明见 [integration/README.md](integration/README.md) | 5 个文件 | 12 |
| `release/` | 早期发布验收脚本：启动 `dist/server/index.js` 做审计、兼容性和真实模型路径检查。`e2e/` 复用 `fixtures/n09` | 否 | 1（`audit.mjs`，路径字符串） |

在跑的 19 个文件里，8 个直接导入 `apps/server`，9 个经 `fixtures/` 间接依赖。只有 `architecture/composition.test.ts` 和 `integration/level05/real-ledger.test.ts` 两条路都不走。

## 已知基线（2026-12-14）

`corepack pnpm test` 的结果：

- 121 个测试文件：111 通过，9 失败，1 跳过。
- 1195 个用例：1172 通过，15 失败，8 跳过。

**跳过的 8 个用例**：`integration/output-budget-compatibility.test.ts` 里 4 个，`integration/teaching-singletons.test.ts` 里 4 个（整个文件）。它们要靠环境变量 `BUDGET_BASELINE_FIXTURE`、`SINGLETON_BASELINE_FIXTURE` 和 `SINGLETON_EVIDENCE_ROOT` 指向外部的基线样本目录，没设就跳过。

**失败的原因只有两类，都和代码逻辑无关。**

第一类：测试读取 `docs/work-products/` 下的夹具文件，而这个目录不在仓库里。

| 测试文件 | 失败用例 | 读取的路径（都以 `docs/work-products/` 开头） |
| --- | --- | --- |
| `packages/levels/tests/session-control.test.ts` | 5 | `level-04-build-loop/g01/real/completion-proof.json` |
| `tests/integration/level05/frontend.test.ts` | 2 | 同上 |
| `tests/integration/canvas-onboarding-gate/reward-compatibility.test.ts` | 1 | 同上 |
| `tests/integration/level05/real-ledger.test.ts` | 3 | `level-05-session-control/g01/` 下三个目录里的 `level05-real-ledger.jsonl`：`provider-probe-after-proxy/`、`real-commandcode/`、`real-commandcode-repair-arithmetic/` |
| `packages/integrations/tests/context-sizing.test.ts` | 1 | `level-04-build-loop/n01/` 下的 `introduction.json`、`controlflow.json`、`capacity.json` |
| `packages/integrations/tests/level05-context-sizing.test.ts` | 1 | `level-05-session-control/n01/` 下的 `measurement.json`、`introduction.json`、`controlflow.json` |
| `packages/runtime/tests/continuation.test.ts` | 1 | `level-04-build-loop/n01/composite-continuation-input.json` |
| `apps/web/src/tutorials/catalog/catalog.test.ts` | 整个文件加载失败 | `canvas-teaching-content-refinement/n04/page-media-map.json`（在模块顶层读取） |

第二类：`apps/server/tests/real-call-budget.test.ts`（1 个用例）把 `node.exe` 硬链接到临时目录时报 `EPERM`。代码只在报 `EXDEV` 时才退回成复制。

夹具是怎么来的：

- 两个 `n01/` 目录里的网页提取结果由 `scripts/measure-level04-context.ts`、`scripts/measure-level05-context.ts` 生成。它们会真实访问 docs.python.org。测试里写死了当时的字符数，重新抓取未必对得上。
- `page-media-map.json` 由 `scripts/tutorials/render-diagrams.mjs` 写到 `TUTORIAL_EVIDENCE_DIR` 指的目录。

怎么处理还没有决定，见[待决定的事项](../docs/plans/browser-only/open-questions.md)第 1 条。决定之前：

- 把这些失败当作已知基线，不要为了让测试变绿去跳过、放宽或删除它们。
- 验证标准是"除这些以外没有新的失败"。

## 迁移成纯网页版时怎么处理

依据实施计划的 2.3 节、阶段 2、3、5，第 6 节和 9.4。计划只定了原则，没有逐个文件点名。

| 对象 | 计划里的处理 |
| --- | --- |
| 引用 `apps/server` 的 38 个文件 | 改写或删除。`packages` 下另有 5 个测试文件引用 `apps/server/credentials`，同样处理 |
| 前端加后端的集成测试 | 阶段 2 改成"本地后端作为传输层"。现成的写法在 `apps/web/tests/connection-http.test.ts`，它把服务端应用当作传输层交给前端 |
| 第五关端到端测试 | 阶段 3 改成对静态页面运行，用 Playwright `page.route` 拦截模型请求。现有用例要移植过去，移植后保留 |
| `integration/` 下的历史验收脚本 | 阶段 5 一次性删除，要找回就看 git 历史 |
| `apps/server` 自己的测试 | 阶段 5 随 `apps/server` 删除，包括基线里的 `real-call-budget.test.ts` |
| 要新增的测试 | 第 6–11 关每关至少一条从头到通关的端到端用例；每关的演示回放一条；每关的交付检查要有通过和不通过的单元测试 |

动手时要知道的事实：

- 现行端到端测试的 `server.ts` 经 `fixtures/canvas.ts` 和 `fixtures/level05/submission-application.ts` 启动真实的服务端应用。`course.spec.ts` 自己只从 `apps/server/src/canvas/protocol` 导入一个类型；阶段 1 会把这些类型移到 `contracts`。
- `course.spec.ts` 和 `scripts/tutorials/recording/record.mjs` 都导入 `integration/canvas-onboarding-gate/read-tutorial.mjs`。删历史目录之前，先把这个文件挪到别处。
- `fixtures/canvas.ts` 还被 `apps/web` 的测试和 `scripts/tutorials/recording/server.ts` 使用，不能和历史脚本一起删。
- 直接调用 `createProductionApplication` 的在跑测试有 4 个：`integration/g01/application.test.ts`、`integration/level04/backend.test.ts`、`integration/level05/production-authentication.test.ts`、`integration/level05/production-ledger-gate.test.ts`。计划 2.1 节把签名、cookie 会话、来源校验列为可以删的防伪机制。
- `integration/level05/real-ledger.test.ts` 测的是真实验收的费用台账，实施计划第 10 节的建议是直接删。
- `course.spec.ts` 第 310 行断言页面出现"连接代次 2"，依赖"刷新后接回同一次运行"。这件事在纯网页版里怎么办还没定，见[待决定的事项](../docs/plans/browser-only/open-questions.md)第 2 条。
