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
| 6 上下文管理与压缩 | 放不下时用"摘要 + 近期消息"继续 | 已设计 |
| 7 Skill 与项目资源 | 按需读取指导资源 | 已设计 |
| 8 长期记忆 | 跨会话的、有来源的记忆 | 已设计 |
| 9 编程工具与权限 | 让 Agent 改代码跑测试，用权限管住它 | 已设计 |
| 10 子 Agent | 委托与并行 | 已设计 |
| 11 综合挑战 | 组合前十关的能力 | 已设计 |

完整说明见[课程主线](docs/curriculum.md)。

## 现状

- **代码是 0.4.0**：浏览器界面 + 本地 Node 后端 + Windows 桌面外壳（WinForms + WebView2）。第 1–5 关可以学完。桌面版停在这个版本，不再更新。
- **下一步是改成纯网页版**：只依赖浏览器，删除后端和桌面外壳，做完第 6–11 关，并提供不需要 API key 的体验模式。计划已批准，在 `browser-only` 分支上进行，做到了阶段 4：引擎已经不依赖 Node，第 1–5 关可以只靠浏览器运行，并且有不需要 API key 的演示（地址后面加 `?demo`）。第 1–3 关在真实浏览器里用真实模型通关过；第四、五关和演示只用测试验证过。**还欠着的确认**：第五关等项目负责人用真实 key 走一遍（[清单](docs/plans/browser-only/phase3-checklist.md)）；演示等项目负责人在真实浏览器里看一遍（[清单](docs/plans/browser-only/phase4-checklist.md)，不需要 key）；第五关的端到端测试还没有改成网页版，演示也还没有端到端用例。桌面版和默认的开发方式仍然用本地 Node 后端，阶段 5 才删。进度见[实施计划](docs/plans/browser-only/implementation-plan.md)第 10 节。

## 接手开发，从这里开始

按顺序读：

1. [纯网页版实施计划](docs/plans/browser-only/implementation-plan.md)：目标、现状调研、目标架构、14 个阶段、已确认的决定。**第 10 节最后一条进度记录是交接说明**，写了环境、测试基线和读代码时发现的出入。
2. [待决定的事项](docs/plans/browser-only/open-questions.md)：需要项目负责人拿主意的事。现在没有等着决定的；以后有的话写在这里，不要自己替他决定。
3. [文档索引](docs/README.md)：其余文档在哪、哪份管什么。
4. 要动哪个模块，先读那个目录下的 README，里面有一节讲纯网页版迁移：做到哪了，还要改什么。

几条约定：

- 现在**阶段 1（引擎去 Node 化）的代码已做完**，下一步是阶段 2。有两件事还欠着，都要项目负责人在自己的机器上做：阶段 0 的真实浏览器检查（步骤见 [apps/web/phase0/README.md](apps/web/phase0/README.md)）；生成正式的课程网页快照（`corepack pnpm webpage-library:build`，要能访问 docs.python.org）。按计划的阶段顺序做，每个阶段结束时在实施计划第 10 节追加一条进度记录：做了什么、验证了什么、没验证什么。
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

`dev` 同时启动前端（`http://127.0.0.1:5173`）和后端（3000 端口），按 Ctrl+C 停止。这样启动的页面用 Node 后端。

**只开前端（纯网页版的路）**：

```powershell
corepack pnpm dev:web
```

打开 `http://127.0.0.1:5173`。`/api/v1` 的请求由页面里的本地后端回答，不需要 3000 端口。现在有第 1–5 关，要在页面上填自己的 API key。第三、四关读网页要先生成课程网页库：在能访问 docs.python.org 的机器上运行 `corepack pnpm webpage-library:build`。

用 `dev` 启动时，在普通浏览器里直接打开开发页面，**课程进不去**：界面启动时要先向后端取工作区身份，而这个身份只有桌面窗口启动时才会传入。要在浏览器里预览带第五关的完整课程，用测试服务：

```powershell
node node_modules/tsx/dist/cli.mjs tests/integration/level05/e2e/server.ts
```

它在 `http://127.0.0.1:30905` 提供一个前四关已通关、第五关已开放的环境。模型和网页由本地测试替身应答，不花钱。这个限制会随纯网页版一起消失。

## 检查

```powershell
corepack pnpm check
```

依次执行 lint、类型检查、单元测试和构建，不会产生付费的模型请求。

**已知基线（2026-12-14）**：lint、类型检查、构建通过。单元测试 1199 个用例里 1189 个通过、2 个失败、8 个跳过。失败的 2 个都在 `apps/server/tests/real-call-budget.test.ts`，它测的是桌面版本地服务，依赖 Windows（在 Windows 上这个文件失败 1 个）。阶段 5 它会随 `apps/server` 一起删除。验证标准是"除了这个文件，全部通过"。

这些数字是在 Linux 云端机器上跑出来的。原先缺测试夹具的那些用例已于 2026-12-14 处理完，见实施计划 9.9 节和第 10 节最后一条记录。

端到端测试只有第五关的一套在维护：`corepack pnpm test:e2e`，默认用本机的 Edge。其他测试和脚本的现状见 [tests/README.md](tests/README.md) 和 [scripts/README.md](scripts/README.md)。

## 目录

| 位置 | 内容 |
| --- | --- |
| [`apps/web`](apps/web/README.md) | 界面：画布工作台、第五关的内核编辑与会话页、教学页 |
| [`apps/server`](apps/server/README.md) | 本地后端：路由、画布服务、会话调度、凭据。纯网页版里会被删除 |
| [`packages/contracts`](packages/contracts/README.md) | 共享的类型和数据校验 |
| [`packages/levels`](packages/levels/README.md) | 课程与各关的定义 |
| [`packages/capabilities`](packages/capabilities/README.md) | 能力组件：消息组装、模型调用、工具执行等 |
| [`packages/authoring`](packages/authoring/README.md) | 把学习者的方案校验并编译成可执行的描述 |
| [`packages/runtime`](packages/runtime/README.md) | 运行引擎：调度、状态、上限、停止、运行记录 |
| [`packages/environments`](packages/environments/README.md) | 任务环境与单次运行 |
| [`packages/evaluation`](packages/evaluation/README.md) | 判分 |
| [`packages/integrations`](packages/integrations/README.md) | 模型服务和网页读取的接入 |
| [`scripts`](scripts/README.md) | 构建、打包、教学素材生成，以及历史验收脚本 |
| [`tests`](tests/README.md) | 跨模块的测试和验收脚本 |
| [`docs`](docs/README.md) | 文档 |

## 数据与密钥（0.4.0）

- API key 不写进草稿、运行记录和日志。
- "记住连接"默认关闭；勾选后用 Windows DPAPI 加密保存在本机。
- 显式导出的连接文件含明文密钥，自己保管好，不要提交到 Git。
- 桌面版的学习数据在 `%LOCALAPPDATA%\AgentLearningDesktop`。纯网页版不迁移这些数据。
- 纯网页版（`dev:web`）：key 默认只留在页面内存里，刷新或关掉页面就没了。勾选"记住连接"后存进这个浏览器的 IndexedDB，**没有加密**。学习数据也在这个浏览器的 IndexedDB 里。
