# 开发说明

给要改代码的人。只想学课程，看[根目录的 README](../README.md) 就够了。

## 现状

- 版本 0.11.0，纯网页版：没有服务器，没有安装包，构建出来是一组静态文件。
- 十一关都能学完。第九到十一关的测试在浏览器里的 Pyodide 沙箱里真跑。
- 线上地址是 `https://agentstep.cn/`，发布办法见[通过 GitHub 部署到 EdgeOne](deploy-edgeone.md)。
- 每一步做了什么、验证了什么，记在[实施计划](plans/browser-only/implementation-plan.md)第 10 节和各轮走查的文档里，从[文档索引](README.md)找。

## 从哪里读起

1. [架构说明](architecture.md)：代码怎么组织、一次运行怎么走、数据存在哪。
2. [课程主线](curriculum.md)：十一关各学什么，设计原则是什么。
3. [纯网页版实施计划](plans/browser-only/implementation-plan.md)：目标、已确认的决定、进度记录。
4. [待决定的事项](plans/browser-only/open-questions.md)：要项目负责人拿主意的事，不要自己替他决定。
5. [文档索引](README.md)：其余文档在哪、哪份管什么。
6. 要动哪个模块，先读那个目录下的 README。

## 约定

- 从最新的 `main` 开分支，做完提 PR，由项目负责人审阅和合并。不要强制推送。
- 大改一关以前，先写细案交给项目负责人确认，再写代码。
- 文档冲突时以日期新的为准。代码和文档不一致时以代码为准，并顺手改掉文档。
- 学习者看到的文字，按[学习体验规范](plans/learner-experience/standards.md)的术语表；界面按[视觉与交互规范](plans/ui-refresh-b/visual-spec.md)；开发用语按 [CONTEXT.md](../CONTEXT.md)。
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

打开 `http://127.0.0.1:5173`，按 Ctrl+C 停止。

第九关跑测试用的沙箱会同时开在下一个端口 `http://127.0.0.1:5174`，不用单独启动。开发时可以打开 `http://127.0.0.1:5173/sandbox-check.html` 看沙箱的自检。

构建静态文件（输出在 `dist/web`，测试沙箱在旁边的 `dist/web-sandbox`）：

```powershell
corepack pnpm build
```

在本地看构建后的页面，地址 `http://127.0.0.1:4173`（沙箱在 4174）：

```powershell
corepack pnpm preview
```

`dist/web` 可以放到任何静态网站服务上，要放在域名的根路径。第九关的测试沙箱要放在另一个域名（比如子域名）的根路径，构建前设好 `VITE_SANDBOX_ORIGIN`，见 [apps/sandbox](../apps/sandbox/README.md)。

## 检查

提 PR 前跑快检查：代码检查、类型，加上这次改动牵到的单元测试。改的是哪一关，后面带上关号，比如 `check:quick 5`：

```powershell
corepack pnpm check:quick
```

一批 PR 合完，跑一次整套。依次是 lint、边界检查、类型检查、单元测试和构建：

```powershell
corepack pnpm check
```

端到端测试另外跑。它用 Playwright 的 Chromium，没装就用本机的 Edge：

```powershell
corepack pnpm test:e2e
```

这些都不联网，不产生付费的模型请求。什么时候跑哪个、怎么排队，见 [tests/README.md](../tests/README.md)。

## 目录

| 位置 | 内容 |
| --- | --- |
| [`apps/web`](../apps/web/README.md) | 整个应用：首页、画布工作台、会话页、剧情、演示，和页面里的[本地后端](../apps/web/src/local-backend/README.md) |
| [`apps/sandbox`](../apps/sandbox/README.md) | 第九关的测试沙箱：另一个来源的页面，用 Pyodide 跑项目的测试，读不到主站的数据，也不能联网 |
| [`packages/contracts`](../packages/contracts/README.md) | 共享的类型和数据校验 |
| [`packages/levels`](../packages/levels/README.md) | 课程与各关的定义 |
| [`packages/capabilities`](../packages/capabilities/README.md) | 能力组件：消息组装、模型调用、工具执行等 |
| [`packages/authoring`](../packages/authoring/README.md) | 把学习者的方案校验并编译成可执行的描述 |
| [`packages/runtime`](../packages/runtime/README.md) | 运行引擎：调度、状态、上限、停止、运行记录 |
| [`packages/environments`](../packages/environments/README.md) | 任务环境与单次运行 |
| [`packages/evaluation`](../packages/evaluation/README.md) | 判分 |
| [`packages/integrations`](../packages/integrations/README.md) | 模型服务和网页读取的接入 |
| [`scripts`](../scripts/README.md) | 边界检查、课程网页库、教学素材和分享预览图的生成 |
| [`tests`](../tests/README.md) | 端到端测试、跨模块的测试和共用夹具 |
| [`docs`](README.md) | 文档 |

## 数据与密钥

- 学习数据都在学习者自己的浏览器里，存在哪个库见[架构说明](architecture.md)。
- API key 默认只留在页面内存里。勾选“记住连接”后存进浏览器的 IndexedDB，**没有加密**。
- key 只由浏览器直接发给学习者选的模型服务，不写进草稿、运行记录和日志。
- 页面默认只能连本站和[名单里的模型服务](../packages/integrations/README.md#默认名单)。别的地址要学习者先点“信任这个地址并重新加载”。
- 导出的凭据文件含明文密钥，不要提交到 Git。
