# tests/ 说明

这里放跨模块的测试、端到端测试和共用夹具。各模块自己的单元测试在 `packages/*/tests`、`apps/web/tests` 和 `apps/web/src/**`。

## 怎么跑

用 Node 24.19.0，在仓库根目录执行。

| 目的 | 命令 |
| --- | --- |
| 全部单元测试 | `corepack pnpm test`（即 `vitest run`） |
| 单个文件 | `corepack pnpm exec vitest run <路径>` |
| 端到端测试 | `corepack pnpm test:e2e` |
| 一条端到端用例 | `corepack pnpm test:e2e course.spec.ts -g 记住连接` |

都不联网，不需要 key，不产生费用。

## 目录

| 位置 | 内容 |
| --- | --- |
| `e2e/` | 端到端测试，见下 |
| `integration/` | 会话关卡框架：用一个只在测试里存在的关卡证明它不依赖第五关；第五关的预检和交付；第六关五轮从头走到通关；画布到第五关的方案继承；画布的保存、运行、判分和重新打开；第七到九关各自从头走到交付（`level07.test.ts`–`level09.test.ts`） |
| `architecture/` | 编译器和运行引擎的组合测试 |
| `fixtures/canvas.ts` | 第 1–4 关的参考画布、回答模型和网页请求的假线路、接着假线路的画布服务 |
| `fixtures/level04/` | 第四关的参考方案；现场生成的第四关通关快照 |
| `fixtures/level05/` | `page.ts`：一个“页面”，也就是一份本地后端、一个会话控制和假线路；`session-artifact.ts`：练习卷和自测卷的样例 |
| `fixtures/session-level/` | 测试用的会话关卡。`notes.ts`：两轮、一个主题、交一份笔记；`compaction.ts`：五轮的上下文压缩，教学窗口 1,000 token。压缩的规则用它测，第六关的内容另测 |

夹具用的就是页面里的本地后端（`apps/web/src/local-backend/`），数据存在 `fake-indexeddb` 里。"假线路"来自 `packages/integrations/testing`：只换掉 `fetch`，传输层是正式代码。

## 端到端测试（`e2e/`）

对构建后的静态页面运行，模型请求由 Playwright 的 `context.route` 拦截应答，回复用演示的回放脚本（`apps/web/src/demo/script.ts`）。构建输出在 `test-results/e2e-web`，不动 `dist/web`。

| 文件 | 覆盖什么 |
| --- | --- |
| `demo.spec.ts` | 演示：第一关从空画布一路“帮我做这一步”到通关，带走以后用自己的 key 通关；自己搭了一半时不盖掉；第 2–4 关各从上一关搭好的开始，一路“帮我做这一步”到通关；第 5–10 关一路“帮我做这一步”走完每个任务，交付通过、收好信或收工（第九关在确认卡上替您点“拒绝”，第十关替您点“只允许这一次”）；没有模型请求，不建学习者自己的库 |
| `course.spec.ts` | 第一关从开场、选员工、401 再改对做到通关，接线的几种手势，解锁、刷新后保留什么；记住和删除连接；前四关依次解锁；从下拉框选一家常用服务就能连；自己填的服务地址要先信任 |
| `context.spec.ts` | 第六关：通过第五关后解锁，五轮自己接线、装满、压缩、对比、自动压缩，公告退回后重做通过，刷新后都在 |
| `session.spec.ts` | 第五关：五轮用键盘接线并运行，A/B 交付通过、改坏、重做；运行中刷新；两个标签页 |
| `sandbox.spec.ts` | 第九关的测试沙箱：另一个来源，读不到主站存的东西，从页面、Worker、Python 都连不了外网；跑测试的几种结果，死循环超时停下后还能接着跑。它不用 `support.ts` 的 `test`：那里拦下主站以外的所有地址，沙箱在下一个端口 |
| `support.ts`、`session-page.ts`、`pass-levels.ts`、`read-tutorial.mjs` | 共用：假模型、常用操作；会话关卡的建会话、键盘接线、评测；用接口做完前四关；读完入场教学。后两个教学录像也用 |

- 每个用例结束时都核对：页面没有报错，没有被 CSP 拦下的内容，没有发往模型服务以外的请求。`sandbox.spec.ts` 自己核对：页面没有报错，没有请求发到主站和沙箱以外（沙箱自检故意触发的 CSP 拦截不算）。
- 默认用 Playwright 自带的 Chromium，没装就用本机的 Edge。想指定就设 `E2E_BROWSER_CHANNEL`（例如 `msedge`）。端口用 `E2E_PORT` 改，默认 41730，测试沙箱在下一个端口。
- 全部跑完约 4 分半。第五关演示那条最慢（两分半左右），因为回放是一小段一小段给的。

`apps/web/src/editor/{loop,session}/e2e/` 还有两套只测编辑器组件的 Playwright 用例，不在 `test:e2e` 里。它们写的是更早的界面，2026-12-15 试跑时大部分不过，要用得先改。
