# 从零开始的 Agent 学习

一门闯关课程：学习者亲手搭一个 Agent——连接模型、组装消息、调用工具、搭建循环、管理会话，再往后学上下文压缩、Skill、长期记忆、编程工具与权限、子 Agent。面向有少量编程基础、没搭过 Agent 的人。

## 现状（2026-12-14）

- **已有的版本是 0.4.0**：Windows 桌面窗口（WinForms + WebView2）加本地 Node 服务，第 1–5 关可以学完。桌面版停在 0.4.0，不再更新。
- **正在改成纯网页版**：只依赖浏览器，删除服务端和桌面外壳，第 1–11 关全部可学，并提供不需要 API key 的体验模式。计划已批准，**还没有开始写代码**。在 `browser-only` 分支上进行。
  - [实施计划与进度](docs/plans/browser-only/implementation-plan.md)
  - [为什么这样做](docs/adr/0005-browser-only-runtime.md)

所以现在仓库里的代码仍然是 0.4.0 的桌面版结构，下面的运行说明也是针对它的。

## 课程

十一关，前五关已实现，后六关已设计。见[课程主线](docs/curriculum.md)，通关规则见[评测设计](docs/evaluation.md)，术语见 [CONTEXT.md](CONTEXT.md)。

## 从源码运行

需要 **Node 24.19.0**。pnpm 锁定为 11.19.0，用 Node 自带的 corepack 取得，不用另外安装：

```powershell
corepack pnpm install --frozen-lockfile
```

```powershell
corepack pnpm dev
```

`dev` 同时启动前端（`http://127.0.0.1:5173`）和后端（3000 端口），按 Ctrl+C 停止。

注意：在普通浏览器里打开开发页面，**第 1–4 关进不去**，因为画布依赖桌面窗口启动时传入的工作区身份。要在浏览器里完整预览，用测试服务（模型和网页由本地测试替身应答，不花钱）：

```powershell
node node_modules/tsx/dist/cli.mjs tests/integration/level05/e2e/server.ts
```

它在 `http://127.0.0.1:30905` 提供一个前四关已通关、第五关已开放的环境。这个问题会随纯网页版一起解决。

## 检查

```powershell
corepack pnpm check
```

依次执行 lint、类型检查、单元测试和构建，不会产生付费的模型请求。

2026-12-14 在新电脑上的基线：类型检查通过；单元测试 1195 个里 1172 个通过、15 个失败、8 个跳过。失败都是已知原因，和代码逻辑无关，详见[实施计划的进度记录](docs/plans/browser-only/implementation-plan.md#10-进度记录)。

端到端测试只有第五关的一套在维护：`corepack pnpm test:e2e`（使用本机 Edge）。`tests/integration/` 下其他目录是历次交付留下的一次性验收脚本，现状见[该目录的说明](tests/integration/README.md)。

## 数据与密钥（0.4.0）

- API key 不写进草稿、运行记录和日志。
- "记住连接"默认关闭；勾选后用 Windows DPAPI 加密保存在本机。
- 显式导出的连接文件含明文密钥，自己保管好，不要提交到 Git。
- 桌面版的学习数据在 `%LOCALAPPDATA%\AgentLearningDesktop`。纯网页版不迁移这些数据。

## 目录

| 位置 | 内容 |
| --- | --- |
| `apps/web` | 界面：画布工作台、第五关的内核编辑与会话页、教学页 |
| `apps/server` | 本地后端：路由、画布服务、会话调度、凭据。纯网页版里会被删除 |
| `packages/contracts` | 共享的类型和数据校验 |
| `packages/levels` | 课程与各关的定义 |
| `packages/capabilities` | 能力组件（消息组装、模型调用、工具执行等） |
| `packages/authoring` | 把学习者的方案校验并编译成可执行描述 |
| `packages/runtime` | 运行引擎：调度、状态、上限、停止、运行记录 |
| `packages/environments` | 任务环境与单次运行 |
| `packages/evaluation` | 判分 |
| `packages/integrations` | 模型服务和网页读取的接入 |
| `scripts` | 构建、打包、教学素材生成，以及历史验收脚本 |
| `tests` | 跨模块的测试和验收脚本 |
| `docs` | 文档，从 [docs/README.md](docs/README.md) 进入 |
