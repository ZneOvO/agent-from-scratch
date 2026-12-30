# tests/ 说明

这里放跨模块的测试、端到端测试和共用夹具。各模块自己的单元测试在 `packages/*/tests`、`apps/web/tests` 和 `apps/web/src/**`。画出整个页面、照学习者一步一步点的，在 `apps/web/tests/modules-by-hand.test.tsx`（第三到第六关，四个模块都收、都进）和 `modules-by-hand-later.test.tsx`（第七到第九关），只接了一头就刷新、就换关的在 `modules-half-wires.test.tsx`，刚挪完卡就换关的在 `session-canvas-leave.test.tsx`，共用的动作在 `modules-walk.tsx`。两套引导叫他收成模块、进到模块里的，在 `module-guide-page.test.tsx`（第二到第四关）和 `module-guide-session-page.test.tsx`（第四到第五关）：各关还没换上新步骤，步骤由测试自备，自己动手、全点“帮我做这一步”各走一遍。人还在模块里就刷新、就换关，浏览器存不进东西的，在 `module-guide-interrupted.test.tsx`（第三关、第五关）。用的是演示的回放，前几份里接线、收模块、进模块一步也不点“帮我做这一步”；第三到第六关还试了从上一关的完成页接着进，不刷新。各关换上模块的说法以后，一关一份：`levels-02-04-by-hand.test.tsx` 从第二关连着走到第四关；`level-05-modules.test.tsx`、`level-06-modules.test.tsx`、`level-07-modules.test.tsx`、`level-08-modules.test.tsx`、`level-10-modules.test.tsx`、`level-11-modules.test.tsx` 从前一关的完成页进来，和模块有关的步骤自己动手，故意接错几处看提示；`level-09-by-hand.test.tsx` 从第八关的完成页进来，自己动手走到通关。卡拿错了一层、照引导挪回去的，在 `module-misplaced-card.test.tsx`；“卡住了”先叫他挪、自己接自己说得清的，在 `wiring-stuck.test.tsx`（第七关）。第十关任务 1 的“对照”窗口（她手里的东西），每种情形都用真的本地后端跑出记录，在 `level-10-hands.test.tsx`。浏览器里还存着以前随便合的组、第十一关老接线页那时候的草稿，都打得开，在 `old-groups-open.test.tsx`、`old-level-eleven-open.test.tsx`。

## 怎么跑

用 Node 24.19.0，在仓库根目录执行。

| 目的 | 命令 |
| --- | --- |
| 提 PR 前的快检查 | `corepack pnpm check:quick`，见下面 |
| 整套：代码检查、类型、全部单元测试、构建 | `corepack pnpm check` |
| 全部单元测试 | `corepack pnpm test`（即 `vitest run`） |
| 单个文件 | `corepack pnpm exec vitest run <路径>` |
| 端到端测试 | `corepack pnpm test:e2e` |
| 一条端到端用例 | `corepack pnpm test:e2e course.spec.ts -g 记住连接` |

都不联网，不需要 key，不产生费用。

另有一条要联网、不算测试的：`corepack pnpm check:links`，挨个打开“真实产品怎么看？”里的原文链接，看打不打得开、依据的那一节和那句原话还在不在，几秒钟。改了 `apps/web/src/levels/guide/real-products.ts` 要跑，平时隔一两个月跑一次；查出问题就打开原文重新核对，把核对日期也改掉。

### 什么时候跑哪个

| 什么时候 | 跑什么 |
| --- | --- |
| 写代码的时候 | 只跑手上那一两份：`corepack pnpm exec vitest run <路径>` |
| 提 PR 前 | `corepack pnpm check:quick`，改的是哪一关就带上关号。审的人不重跑 |
| 每批 PR 合完 | 在最新的 `main` 上跑一次整套：`corepack pnpm check` |
| 全部做完 | 端到端跑一次：`corepack pnpm test:e2e` |

### 快检查：`check:quick`

```powershell
corepack pnpm check:quick
corepack pnpm check:quick 5 6
```

- 先同时跑代码检查、依赖边界、类型。有一样没过就停，打出报错，不接着跑测试。
- 再跑这次改动牵到的单元测试：和 `origin/main` 分叉以后改过的，加上还没提交的。从别的分支分出来的，用 `--base <那个分支>`。不会自己去拉最新的 `main`。
- 从头走到尾的长测试默认不跑，最后列出没跑哪几份。带上关号，那几关的都跑。自己新加的、直接改过的长测试，不带关号也跑。
- 长测试的名单是 `scripts/check-quick.ts` 里的 `LONG_TESTS`：单份超过 10 秒的，每份写着走到哪几关。新加了长测试就补一行；忘了补，跑完会提醒，不算失败。
- 只改了文档（`docs/` 和 `*.md`）不跑测试。`packages/levels/materials/` 里的 `.md` 是题目资料，照跑。
- 牵到的超过 150 份会建议跑整套，牵到的照样跑完。改了依赖、`vitest.config.ts` 或者 `vite.config.ts`，就算全部牵到。
- 它不构建，也不跑端到端。测试照样排队。

### 几套一起跑：排队

几个工作目录（或者几个会话）同时跑测试，会把 CPU 占满，测试开始超时。所以整台电脑共用一个队：每 4 个核同时跑一套，8 核就是两套，后来的打印“[排队]”，等前面的跑完自动开始。单元测试和端到端排同一个队，做法在 `setup/queue.ts`。

- 只点名 1–3 个测试文件时不排队，马上跑。平时改哪里就跑哪几个文件，提 PR 前再跑一次 `check:quick`。
- 不要把一套拆成几份（`--shard`）同时跑：每一份都占一张号牌，拆了也不会更快。
- 想改同时跑几套，设 `TEST_SLOTS`，写 0 就不排队。
- 只有带着 `setup/queue.ts` 的分支会排队。旧分支先合并 `main`。

## 目录

| 位置 | 内容 |
| --- | --- |
| `e2e/` | 端到端测试，见下 |
| `integration/` | 会话关卡框架：用一个只在测试里存在的关卡证明它不依赖第五关；第五关的预检和交付；第六关五个任务从头走到通关；画布到第五关的方案继承；画布的保存、运行、判分和重新打开；模块收不收，运行、判分和方案指纹都一样（`modules-on-screen-only.test.ts`）；第七到九关各自从头走到交付（`level07.test.ts`–`level09.test.ts`） |
| `architecture/` | 编译器和运行引擎的组合测试 |
| `setup/queue.ts` | 整台电脑共用的排队，单元测试和端到端开跑前都先走它 |
| `setup/check-quick.test.ts` | 快检查怎么挑测试（`scripts/check-quick.ts`）：只改文档、改了某一关、带关号、新加长测试 |
| `fixtures/canvas.ts` | 第 1–4 关的参考画布、回答模型和网页请求的假线路、接着假线路的画布服务 |
| `fixtures/level04/` | 第四关的参考方案；现场生成的第四关通关快照 |
| `fixtures/level05/` | `page.ts`：一个“页面”，也就是一份本地后端、一个会话控制和假线路；`session-artifact.ts`：练习卷和自测卷的样例 |
| `fixtures/round/` | 新做法的一圈（`round.context`、`round.append`）：第四关的画布、第五关各任务接好的方案，改接线和真的跑一遍的几样工具 |
| `fixtures/session-level/` | 测试用的会话关卡。`notes.ts`：两轮、一个主题、交一份笔记；`compaction.ts`：五轮的上下文压缩，教学窗口 1,000 token。压缩的规则用它测，第六关的内容另测 |

夹具用的就是页面里的本地后端（`apps/web/src/local-backend/`），数据存在 `fake-indexeddb` 里。"假线路"来自 `packages/integrations/testing`：只换掉 `fetch`，传输层是正式代码。

## 端到端测试（`e2e/`）

对构建后的静态页面运行，模型请求由 Playwright 的 `context.route` 拦截应答，回复用演示的回放脚本（`apps/web/src/demo/script.ts`）。构建输出在 `test-results/e2e-web`，不动 `dist/web`。

| 文件 | 覆盖什么 |
| --- | --- |
| `modules.spec.ts` | 四个模块在浏览器里各走一遍（1920×1080）：选中几样点“收成模块”，双击进去，在里面拿、用鼠标拖线，回到上一层接外面那半根，跑一次。第三关收上下文组装，第五关进工具执行，第六关进答复处理、收上下文压缩 |
| `demo.spec.ts` | 演示：第一关从空画布一路“帮我做这一步”到通关，带走以后用自己的 key 通关；自己搭了一半时不盖掉；第 2–4 关各从上一关搭好的开始，一路“帮我做这一步”到通关；第 5–10 关一路“帮我做这一步”走完每个任务，交付通过、收好信或收工（第九关看她问的是哪件事再点：改程序点“允许这一次”，改派件记录点“拒绝”；第十关替您点“只允许这一次”）；没有模型请求，不建学习者自己的库 |
| `by-hand.spec.ts`、`by-hand.ts` | 第七到第十关自己动手：从组件箱拿、用鼠标拖线、双击“工具定义”写工具加工具、自己写规则和帮手卡，各跑一次打上勾，全程不点“帮我做这一步”。替做是直接改方案的，页面上做不成的事它也做得成，所以另有这几条看着。`by-hand.ts` 里另有收成模块 `collect`、进去 `intoModule`、出来 `outOfModule`，画布关和会话关都能用 |
| `levels-02-04-by-hand.spec.ts` | 第二关连着走到第四关，全用鼠标自己动手，中间不刷新：收成“上下文组装”，第三关进去改工牌，第四关收成“工具执行”，进第五关两个都收着；要接的口亮在看得见的地方 |
| `level-05.spec.ts` | 第五关从任务 5 走起，前面的线都没接，照引导一步步接回去：“保存会话”拿在了外面再收进去，里外都接好，四样收成“答复处理”，跑一次 |
| `level-06-modules.spec.ts` | 第六关：收成“上下文压缩”以后每张都露得全，单独点“压缩”能用；任务 4 里外两头都接上才打勾；没收过模块的旧进度也走得下去 |
| `level-07-by-hand.spec.ts`、`level-08-by-hand.spec.ts` | 第七、八关各自从头自己动手走到通关，进“上下文组装”里拿卡、删线、换成两根。共用的删线、看对照、收好信在 `level-by-hand.ts` |
| `level-09.spec.ts` | 第九关任务 4、5 自己动手：她照 README 改了派件记录；换成“编辑前询问”她来问，答错了走得回来；写成规则、换成“自动编辑”，交付通过。测试真的在沙箱里跑 |
| `level-10-modules.spec.ts` | 第十、十一关的接线页在 1920×1080 里量：外面十一样、四个模块里面，一屏看得全，字不小于 60%，谁也不压着谁。第十关点“整理”以后量，第十一关一打开就量，再点“写死检查” |
| `level-11-guide.spec.ts` | 第十一关的引导在 1920×1080 里量：题目页本站那份自己展开、气泡贴着它；任务 2 自己滚到“预演”、再滚到“没人在旁边那组”；题目页、交付页的字不顶着左边 |
| `no-skipping.spec.ts` | 导入和“先跑一次”不给跳过，跑到一半断了再点一次能接着走：第四关导入（服务商拒绝、自己点停止、跑着的时候刷新），第十关导入点“停止”，第十一关彩排点“停下彩排” |
| `course.spec.ts` | 第一关从开场、打招呼（先打不通再改对）、选员工、401 再改对做到通关，接线的几种手势，解锁、刷新后保留什么；记住和删除连接；前四关依次解锁；从下拉框选一家常用服务就能连；自己填的服务地址要先信任 |
| `context.spec.ts` | 第六关：通过第五关后解锁，五个任务自己拿卡接线、读到放不下、压缩、两种设置对比、自动压缩，公告退回后重做通过，刷新后都在 |
| `restart-level.spec.ts` | “重走这一关”，用自己的 key：第一关走到一半重走，key 不用重填；通关以后重走第二关，标记和后面的关都在；第五关重走，会话删掉 |
| `session.spec.ts` | 第五关：五轮用键盘接线并运行，A/B 交付通过、改坏、重做；运行中刷新；两个标签页 |
| `session-height.spec.ts` | 会话页整页不滚：第九、十、十一关每个任务做完、引导最长的时候，1920 宽，1080、945、768 三种高度各量一次 |
| `lookup.spec.ts` | 引导头部的“随手查”和“重看开场”：第一关、第五关各看一遍，那一页盖满引导、翻过去再翻回来；API 文档的每个网址点一遍，去的都是名单里写的地址（测试自己应答，不联网）；引导收成一条时，从气泡和问号的链接点开那一条。设了 `E2E_SHOTS`（一个文件夹）就把画面存下来 |
| `sandbox.spec.ts` | 第九关的测试沙箱：另一个来源，读不到主站存的东西，从页面、Worker、Python 都连不了外网；跑测试的几种结果，死循环超时停下后还能接着跑。它不用 `support.ts` 的 `test`：那里拦下主站以外的所有地址，沙箱在下一个端口 |
| `support.ts`、`session-page.ts`、`pass-levels.ts`、`read-tutorial.mjs` | 共用：假模型、常用操作；会话关卡的建会话、键盘接线、评测；用接口做完前四关；读完入场教学。后两个教学录像也用 |

- 每个用例结束时都核对：页面没有报错，没有被 CSP 拦下的内容，没有发往模型服务以外的请求。`sandbox.spec.ts` 自己核对：页面没有报错，没有请求发到主站和沙箱以外（沙箱自检故意触发的 CSP 拦截不算）。
- 默认用 Playwright 自带的 Chromium，没装就用本机的 Edge。想指定就设 `E2E_BROWSER_CHANNEL`（例如 `msedge`）。端口用 `E2E_PORT` 改，默认 41730，测试沙箱在下一个端口。
- 全部跑完约 4 分半。第五关演示那条最慢（两分半左右），因为回放是一小段一小段给的。
