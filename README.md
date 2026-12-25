# 从零开始的 Agent 学习

一门闯关课程，带学习者亲手搭出一个 Agent。面向有少量编程基础、没搭过 Agent 的人。

学习者不写代码：在画布上拖组件、连线、填配置，运行后看真实的模型请求和工具调用，再按公开规则判定是否通关。

| 关 | 学什么 | 状态 |
| --- | --- | --- |
| 1 连接模型 | 完成第一次模型调用 | 已实现 |
| 2 组装消息 | 系统提示、对话历史、当前输入怎样组成一次请求 | 已实现 |
| 3 调用工具 | 向模型说明工具，执行模型提出的工具请求 | 已实现 |
| 4 搭建循环 | 把工具结果交回模型，继续调用，正确结束 | 已实现 |
| 5 会话与运行控制 | 同一会话承接多次运行；停止、补充、排队 | 已实现 |
| 6 上下文管理与压缩 | 放不下时用"摘要 + 近期消息"继续 | 已实现 |
| 7 Skill 与项目资源 | 按需读取指导资源 | 已实现 |
| 8 长期记忆 | 跨会话的、有来源的记忆 | 已实现 |
| 9 编程工具与权限 | 让 Agent 改代码跑测试，用权限管住它 | 已实现 |
| 10 子 Agent | 委托与并行 | 已实现 |
| 11 综合挑战 | 组合前十关的能力 | 已实现 |

完整说明见[课程主线](docs/curriculum.md)。

## 现状

- **代码是 0.11.0：纯网页版。** 没有服务器，没有安装包，构建出来是一组静态文件。第 1–11 关可以学完（第七、八关还没有入场教学页，第七关也还没有演示）。第十一关交付评测通过就毕业：毕业页、能存成图片的毕业作品卡，毕业以后能自由试运行。第九到十一关的测试在浏览器里的 Pyodide 沙箱里真跑。第十关的帮手在同一次运行里排队或同时干，改程序的帮手在工作副本里改，交回时逐段三方合并（`node-diff3`），两边改到同一处、改得不一样才算冲突。另有不需要 API key 的演示（地址后面加 `?demo`）。
- **验证到什么程度**：第 1–6 关和演示都有端到端测试，第七、八关只有单元和集成测试，在真实的 Edge 里通过，模型回复是假的。第九、十关的端到端测试写好了，还没在真浏览器里跑过；第十一关还没有端到端测试；单元和集成测试里，测试沙箱换成了假的。第 1–3 关用真实模型通关过；第六关用真实模型走通过五轮，数字按实测调过（[记录](docs/plans/browser-only/phase7-checklist.md)）；第四、五关还没有，等项目负责人用自己的 key 走一遍（[清单](docs/plans/browser-only/phase3-checklist.md)）。
- **接下来**：第一关已经换成新形式（剧情、教学、任务合成一条线，[细案](docs/plans/browser-only/level-01-redesign-spec.md)），项目负责人看过以后，后面的关一关一关照着改。第 1–5 关已经换成“AI 驿站”主线，题目、资料、台词和员工卡都接上了（[设定](docs/plans/browser-only/storyline.md)，[细案](docs/plans/browser-only/levels-01-05-storyline-spec.md)）；第七关照[细案](docs/plans/browser-only/level-07-spec.md)做好了关卡本身，还差入场教学页和演示回放；第八关照[细案](docs/plans/browser-only/level-08-spec.md)做好了关卡本身，演示回放也做了，还差入场教学页；第九关照[细案](docs/plans/browser-only/level-09-spec.md)做好了关卡本身和演示回放；第十关照[细案](docs/plans/browser-only/level-10-spec.md)做好了关卡本身和演示回放；第十一关照[细案](docs/plans/browser-only/level-11-spec.md)做好了关卡本身、毕业页、自由试运行和演示回放。第 6–11 关都建在会话关卡的通用框架上，每关动手前先写一页关卡细案，确认以后再写代码。进度见[实施计划](docs/plans/browser-only/implementation-plan.md)第 10 节。
- 还没有部署到公网，要等域名备案。旧的桌面版（0.4.0）在 git 历史里。

## 接手开发，从这里开始

按顺序读：

1. [纯网页版实施计划](docs/plans/browser-only/implementation-plan.md)：目标、现状调研、目标架构、14 个阶段、已确认的决定。**第 10 节最后一条进度记录是交接说明**。
2. [待决定的事项](docs/plans/browser-only/open-questions.md)：需要项目负责人拿主意的事，不要自己替他决定。
3. [架构说明](docs/architecture.md)：现在的代码怎么组织、一次运行怎么走、数据存在哪。
4. [文档索引](docs/README.md)：其余文档在哪、哪份管什么。
5. 要动哪个模块，先读那个目录下的 README。

几条约定：

- 按计划的阶段顺序做，每个阶段结束时在实施计划第 10 节追加一条进度记录：做了什么、验证了什么、没验证什么。
- 每个阶段做完就把 `browser-only` 推送到 GitHub，并提一个合并到 `main` 的 PR，由项目负责人审阅和合并。不要自己合并，不要强制推送。
- 第 6–11 关每关写代码之前，先写一页关卡细案交给项目负责人确认。
- 文档冲突时以日期新的为准；现在最新的是 `docs/plans/browser-only/` 下的文档。代码和文档不一致时以代码为准，并顺手改掉文档。
- 学习者看到的文字，按[学习体验规范](docs/plans/learner-experience/standards.md)的术语表；界面按[视觉与交互规范](docs/plans/ui-refresh-b/visual-spec.md)；开发用语按 [CONTEXT.md](CONTEXT.md)。
- 文档用中文，短句，写大白话；只写核实过的事实。过时的文档直接删，git 历史就是归档。
- 不要把真实的 API key 写进代码、测试、日志或文档。需要真实模型的验证由项目负责人自己在页面上操作。
- 新增依赖要先说明名称、来源和大小，得到同意后再装。

## 运行

需要 **Node 24.19.0**。pnpm 锁定为 11.19.0，用 Node 自带的 corepack 取得，不用另外安装。

```powershell
corepack pnpm install --frozen-lockfile
```

```powershell
corepack pnpm dev
```

打开 `http://127.0.0.1:5173`，按 Ctrl+C 停止。在页面上填自己的 API key，或者点“没有 API key？先看演示”。

第九关跑测试用的沙箱会同时开在下一个端口 `http://127.0.0.1:5174`，不用单独启动。开发时可以打开 `http://127.0.0.1:5173/sandbox-check.html` 看沙箱的自检。

构建静态文件（输出在 `dist/web`，测试沙箱在旁边的 `dist/web-sandbox`）：

```powershell
corepack pnpm build
```

在本地看构建后的页面，地址 `http://127.0.0.1:4173`（沙箱在 4174）：

```powershell
corepack pnpm preview
```

`dist/web` 可以放到任何静态网站服务上，要放在域名的根路径。第九关的测试沙箱要放在另一个域名（比如子域名）的根路径，构建前设好 `VITE_SANDBOX_ORIGIN`，见 [apps/sandbox](apps/sandbox/README.md)。

## 检查

提 PR 前跑快检查：代码检查、类型，加上这次改动牵到的单元测试。改的是哪一关，后面带上关号，比如 `check:quick 5`：

```powershell
corepack pnpm check:quick
```

一批 PR 合完，跑一次整套：

```powershell
corepack pnpm check
```

依次执行 lint、边界检查、类型检查、单元测试和构建，不联网，不产生付费的模型请求。

什么时候跑哪个，见 [tests/README.md](tests/README.md)。

端到端测试另外跑，约 3 分半。它用 Playwright 的 Chromium，没装就用本机的 Edge：

```powershell
corepack pnpm test:e2e
```

**基线（2026-12-16，Windows 11）**：全部通过，没有失败，没有跳过。单元测试 134 个文件、1139 个用例；端到端 15 条。细节见 [tests/README.md](tests/README.md)。

## 目录

| 位置 | 内容 |
| --- | --- |
| [`apps/web`](apps/web/README.md) | 整个应用：画布工作台、第五关起的内核编辑与会话页、剧情、教学页、演示，和页面里的[本地后端](apps/web/src/local-backend/README.md) |
| [`apps/sandbox`](apps/sandbox/README.md) | 第九关的测试沙箱：另一个来源的页面，用 Pyodide 跑项目的测试，读不到主站的数据，也不能联网 |
| [`packages/contracts`](packages/contracts/README.md) | 共享的类型和数据校验 |
| [`packages/levels`](packages/levels/README.md) | 课程与各关的定义 |
| [`packages/capabilities`](packages/capabilities/README.md) | 能力组件：消息组装、模型调用、工具执行等 |
| [`packages/authoring`](packages/authoring/README.md) | 把学习者的方案校验并编译成可执行的描述 |
| [`packages/runtime`](packages/runtime/README.md) | 运行引擎：调度、状态、上限、停止、运行记录 |
| [`packages/environments`](packages/environments/README.md) | 任务环境与单次运行 |
| [`packages/evaluation`](packages/evaluation/README.md) | 判分 |
| [`packages/integrations`](packages/integrations/README.md) | 模型服务和网页读取的接入 |
| [`scripts`](scripts/README.md) | 边界检查、课程网页库生成、教学素材生成 |
| [`tests`](tests/README.md) | 端到端测试、跨模块的测试和共用夹具 |
| [`docs`](docs/README.md) | 文档 |

## 数据与密钥

- 学习数据都在这个浏览器里。换浏览器、换电脑、清除站点数据，进度就没了。
- API key 默认只留在页面内存里，刷新或关掉页面就没了。勾选“记住连接”后存进这个浏览器的 IndexedDB，**没有加密**，公用电脑上不要勾。
- key 只由浏览器直接发给你选的模型服务，不写进草稿、运行记录和日志。
- 页面默认只能连本站和[名单里的模型服务](packages/integrations/README.md#默认名单)：DeepSeek、Command Code，以及 Kimi、阿里云百炼、OpenAI 等常用服务。别的地址要先点“信任这个地址并重新加载”。
- 名单里的服务每一关都能用，也都能选思考模式和思考强度。只有 DeepSeek 和 Command Code 用真实 key 试过工具调用，别的还没试过。第三关起要用工具，请选支持工具调用的型号。
- 导出的凭据文件含明文密钥，自己保管好，不要提交到 Git。
- 0.4.0 桌面版的数据不迁移。

