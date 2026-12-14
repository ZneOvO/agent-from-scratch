# 待决定的事项

2026-12-14 记录。这两件事都需要项目负责人拿主意，**接手开发的人不要自己替他决定**：先按"决定之前怎么办"做，轮到对应阶段时把问题提出来。决定之后，把结论写进[实施计划](implementation-plan.md)第 9 节，并从这里删掉对应条目。

## 1. 缺失的测试夹具要不要取回

**影响：阶段 1 的完成标志"原有测试全部通过"。**

### 现状

单元测试 1195 个用例里有 15 个失败，另有 1 个测试文件加载失败。其中 14 个用例和那 1 个文件是同一个原因：它们直接读 `docs/work-products/` 下的 JSON 文件，而这些文件不在仓库里。

为什么不在：2026-12-14 为了上传 GitHub，从旧的 `master` 分支新建了只有一次提交的 `main`，`docs/work-products` 里的非 md 文件（约 711 MB 的验收证据）都没有带过来。旧 `master` 只在项目负责人的笔记本上，GitHub 和云端环境里都没有。

| 缺的文件（路径都以 `docs/work-products/` 开头） | 用到它的测试 | 它是什么 |
| --- | --- | --- |
| `level-04-build-loop/g01/real/completion-proof.json` | `packages/levels/tests/session-control.test.ts`（5 个用例）、`tests/integration/level05/frontend.test.ts`（2）、`tests/integration/canvas-onboarding-gate/reward-compatibility.test.ts`（1） | 一份真实的第四关通关快照。第五关的测试拿它当继承的起点 |
| `level-04-build-loop/n01/` 下的 `introduction.json`、`controlflow.json`、`capacity.json`、`composite-continuation-input.json` | `packages/integrations/tests/context-sizing.test.ts`（1）、`packages/runtime/tests/continuation.test.ts`（1） | 第四关上下文容量测算用的网页提取结果和一次三轮续跑的输入 |
| `level-05-session-control/n01/` 下的 `measurement.json`、`introduction.json`、`controlflow.json` | `packages/integrations/tests/level05-context-sizing.test.ts`（1） | 第五关上下文容量测算数据 |
| `level-05-session-control/g01/` 下 `provider-probe-after-proxy/`、`real-commandcode/`、`real-commandcode-repair-arithmetic/` 三个目录里的 `level05-real-ledger.jsonl` | `tests/integration/level05/real-ledger.test.ts`（3） | 桌面版真实验收时的费用台账 |
| `canvas-teaching-content-refinement/n04/page-media-map.json` | `apps/web/src/tutorials/catalog/catalog.test.ts`（整个文件） | 教学页与图解、录像的对应表 |

第 15 个失败用例和夹具无关：`apps/server/tests/real-call-budget.test.ts` 在 Windows 上硬链接 `node.exe` 时报 `EPERM`。它测的是桌面版的本地服务，阶段 5 会随 `apps/server` 一起删除。

### 可选的做法

- **A. 从笔记本取回（建议）。** 项目负责人在笔记本的旧仓库里把上表的文件取出来，放到 `tests/fixtures/` 下的固定位置并提交，再把测试里的路径改过去。它们是测试夹具，本来就不该放在文档目录里。
  - 取文件的方法：在笔记本的仓库里执行 `git show master:<路径> > <输出文件>`，或 `git checkout master -- <路径>`。
  - 至少要取回 `completion-proof.json` 和 `page-media-map.json`：前者迁移第五关时一定用得上，后者守着教学目录的完整性。
- **B. 不取回，改写或删除这些测试。**
  - `real-ledger.test.ts`：测的是桌面版真实验收的费用台账，直接删。
  - 两个 `context-sizing` 测试：重放的是当时的测算，可以删，上限数值已经固化在代码里。（这些网页提取结果原本由 `scripts/measure-level04-context.ts`、`measure-level05-context.ts` 生成，重新生成要真实访问 docs.python.org，页面内容变了结果就对不上，不建议重生成。）
  - 依赖 `completion-proof.json` 的测试：改成用参考方案现场生成一份第四关通关快照。
  - `catalog.test.ts`：改成从 `tutorials.json` 和媒体清单直接核对，不依赖那份对应表。
  - 代价：少了"用真实数据回归"这一层保护。
- 也可以 A、B 混用：取回那两个关键文件，其余按 B 处理。

### 决定之前怎么办

- 把这 15 个失败和 1 个加载失败当作已知基线，**不要**为了让测试变绿去跳过、放宽或删除它们。
- 每个阶段的验证标准暂时是"除基线里的这些以外，没有新的失败"。
- 开始阶段 1 之前，把这个问题提出来。

## 2. 第五关：刷新页面之后运行怎么办

**影响：阶段 3（第五关搬进浏览器）。**

### 现状

现在运行在本地后端里执行。学习者刷新页面后：

- 能接回同一次运行（界面上的"连接代次"加一）；
- 只有"下一任务"被暂停，等学习者确认后继续。

第五关有一部分教学内容讲的正是这件事，下面这些都依赖它：

- 教学页 `l5-recovery`、`l5-queue-paused`（`apps/web/src/tutorials/catalog/tutorials.json`）；
- `apps/web/src/levels/session/round-copy.ts:112` 附近的轮次文案；
- 端到端测试 `tests/integration/level05/e2e/course.spec.ts:310` 断言页面出现"连接代次 2"。

### 冲突

纯网页版里运行搬进了页面本身，刷新或关闭页面，运行就结束了，没有什么可以"接回"。实施计划 2.1 节同时写了两句话：

- "会话的教学语义都要保留"；
- "可以删的部分：……断线重连……"。

在刷新这件事上，这两句不能同时成立。

### 可选的做法

- **A. 承认"刷新就是结束"（建议）。**
  - 刷新或关闭页面时运行中断，记为"中断"，不自动重发；已经保存的会话记录、排队的任务都保留，排队任务暂停，等学习者回来后手动继续。
  - 有运行在进行时，关页面前弹出提示（计划阶段 2 已有这一条）。
  - 教学页 `l5-recovery`、`l5-queue-paused` 改写成讲这套新行为；"连接代次"这个概念从界面上去掉；端到端测试的断言跟着改。
  - 理由：和真实的网页聊天产品一致，实现最简单，也符合计划里"中断的请求不自动重发"的一贯做法。
- **B. 让运行在刷新后还活着。**
  - 把本地后端放进 SharedWorker 或 Service Worker。SharedWorker 只有在还有别的标签页连着它时才能撑过刷新；Service Worker 会被浏览器随时回收，不适合跑长时间的流式请求。
  - 能保留现在的教学内容，但行为不可靠，调试成本高。不建议。
- **C. 刷新后自动重新发起被打断的运行。**
  - 会重复花学习者的钱，也违背"中断的请求不自动重发"。不建议。

### 决定之前怎么办

- 阶段 0–2 不受影响，照常进行。
- 开始阶段 3 之前，把这个问题提出来。没有决定之前，不要改第五关的教学页和这条断言。

## 相关的小问题（不用单独决定，做到时处理）

这些记在[实施计划第 10 节的交接记录](implementation-plan.md#10-进度记录)里，这里只列标题：

- 跨标签页锁定现在靠服务端答复来释放；没有服务端后改用 Web Locks（标签页关闭或崩溃时浏览器自动释放）。
- 排队上限"补充和下一任务各 3 条"在 `coordinator.ts` 里是写死的。
- 配置指纹包含关卡自带的教学文字，网页版可以借机去掉这条约束。
- 界面和服务端残留的旧用语、"运行设置"里和实际不符的说明文字。
