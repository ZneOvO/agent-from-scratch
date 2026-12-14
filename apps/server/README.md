# apps/server：本地后端（迁移后删除）

**这个目录会在[纯网页版迁移](../../docs/plans/browser-only/implementation-plan.md)的阶段 5 整体删除。** 其中的业务逻辑先移植到 `apps/web/src/local-backend/`，再删。本文描述 0.4.0 的代码。为什么删见 [ADR 0005](../../docs/adr/0005-browser-only-runtime.md)。

## 它做什么

- 一个只监听 `127.0.0.1` 的 Fastify 服务，给界面（[apps/web](../web/README.md)）提供 `/api/v1`，构建后也提供静态页面。
- 持有模型的 API key（只在内存），代界面调用模型和网页读取工具。
- 运行第 1–4 关的画布方案：编译、运行、判分、解锁、保存成绩。
- 调度第五关的会话运行：输入排队、补充、自动续跑、停止、存档签名、交付检查。
- 引擎本身在 `packages/*`：这里负责装配、HTTP、存储和防伪。

## 目录

| 位置 | 内容 |
| --- | --- |
| `src/index.ts` | 进程入口。普通模式用 3000 端口（`PORT` 可改）；带 `--launcher` 时用 3210，并从 stdin 读桌面外壳传入的工作区身份 |
| `src/production.ts` | `createProductionApplication`：接上真实的模型与网页传输、课程注册、交付检查 |
| `src/application.ts` | `createApplicationCore`：全部装配、请求校验、限流，以及 33 条路由 |
| `src/session.ts` | 平台会话（cookie 对应的那个）：创建、过期、限流计数 |
| `src/registration.ts` | `ApplicationRegistration` 接口：课程包向后端提供目录、环境、判分器 |
| `src/canvas/` | 第 1–4 关：`service.ts`（解锁、练习轮次、编译、运行、判分、上次通过的方案）、`storage.ts`（SQLite）、`protocol.ts`（请求与响应的类型，界面也导入） |
| `src/agent-sessions/` | 第五关：`coordinator.ts`（调度与队列）、`routes.ts`（30 条路由）、`authentication.ts`（存档签名与校验）、`submission.ts`（作品快照与交付） |
| `src/connection-selections.ts` | 每个平台会话当前选了哪个模型连接；进入下一关时沿用授权 |
| `src/launcher-control.ts` | 和桌面外壳之间的 stdin/stdout 协议：启动信息、是否有运行、取消、排空、恢复连接 |
| `src/real-call-budget.ts` | 真实调用台账，只在隔离的测试配置下启用 |
| `credentials/index.ts` | 凭据保险库：只在内存，只有传输层能取到 key |
| `tests/`、`credentials/credentials.test.ts` | 单元测试 |

## 路由

共 63 条，都在 `/api/v1` 下。路径常量在 `packages/contracts/src/api.ts` 的 `API_ROUTES`；画布和连接的路径直接写在 `application.ts` 里。

| 组 | 数量 | 路由 | 现在的界面是否在用 |
| --- | --- | --- | --- |
| 平台会话 | 3 | `GET /health`、`POST /sessions`、`GET /session` | 后两条在用；`/health` 是桌面外壳探活用的 |
| 课程与关卡目录 | 2 | `GET /courses/:version`、`GET /levels/:levelId/:version` | 在用 |
| 画布 | 9 | `GET /canvas/workspace`、`GET /canvas/levels/:levelId/{tasks,progress,last-passed}`、`POST /canvas/{compile,latest-run,latest-attempt}`、`POST /runs/:runId/evaluate`、`GET /runs/:runId/evidence` | 在用 |
| 连接与凭据 | 5 | `POST /canvas/{connection-scope,connection,connection-bind,connection-status,connection-unbind}` | 在用 |
| 运行（画布和旧流程共用） | 5 | `POST /runs`、`GET /runs/:runId`、`POST /runs/:runId/cancel`、`GET /runs/:runId/events`（SSE）、`GET /content/:contentId` | 在用。第五关用其中三条读运行详情 |
| 第五关会话 | 30 | 见 `agent-sessions/routes.ts`：21 条 POST、9 条 GET，含 3 条存档分块上传和 1 条 SSE | 在用，界面的 `HttpSessionApiClient` 一一对应 |
| 旧路由 | 9 | `GET /teaching/…`、`GET /hints/…`、`POST /compile`、`POST /credentials`、`POST /credentials/:bindingId/revoke`、`POST /evaluations`、`GET /evaluations/:id`、`POST …/resume`、`POST …/cancel` | 只有 `GET /evaluations/:id` 在启动时可能被调用。其余只有未挂载的旧界面（`apps/web/src/levels/loop-controller.ts`）在调，或没有调用方 |

`POST /runs` 靠请求体里的 `canvasVersion: '2.0.0'` 区分画布运行和旧流程，旧流程那一支只有旧界面在用。`GET /runs/:runId`、`/cancel`、`/events`、`/content` 先查这次运行是不是画布的，再决定走哪边。

## 存储

- **画布（第 1–4 关）**：`node:sqlite`，文件是 `<dataRoot>/canvas-v2/<real|test>.sqlite`。`dataRoot` 由桌面外壳传入。
  - 7 张表：`metadata`、`runs`、`judgments`、`accepted`、`completions`、`last_passed`、`teaching`。
  - 没有桌面外壳传入的身份时不创建这个存储，画布接口全部不可用。测试用 `canvasStorage` 选项注入。
  - 重新打开时，上次没跑完的运行标为 `interrupted`。单次运行的记录上限 64 MiB。
- **第五关**：会话状态只在内存里；存档由界面存进浏览器，需要时再传回来校验。磁盘上只有两个文件：`session-authentication-v1.json`（签名密钥）和 `session-start-cancellations-v1.jsonl`（已取消的启动）。
  - 目录：带 `--launcher` 时是 `<dataRoot>/level05`，否则是 `%LOCALAPPDATA%\AgentLearning`。
- **API key**：只在内存，不落盘。桌面版的“记住连接”由桌面外壳保存，不经过这里。

## 安全与防伪机制

- **只接受本机同源请求**：来源 IP 必须是回环地址，`Host` 必须在启动时给定的列表里。带 `Origin` 的请求要求它在列表里且和 `Host` 一致；不带的要求 `Sec-Fetch-Site: same-origin`。
- **cookie 会话**：`agent_learning_session`，HttpOnly、SameSite=Strict，路径 `/api/v1`。服务端只按 token 的 SHA-256 查找。闲置 30 分钟或总共 8 小时后过期，过期时取消运行并清掉凭据。
- **限流**（每个会话每分钟）：读 240、旧编译 60、启动类 20、停止类 120、第五关控制 480。建会话全局每分钟 20 次。每个会话最多 4 条 SSE。请求体 512 KiB，第五关接口 16 MiB。
- **幂等**：带 `requestId` 的操作按会话去重；同一个 id 内容不同返回 409。
- **key 过滤**：请求体里出现已登记的 key 就拒绝（`SENSITIVE_CONTENT`）。
- **HMAC 签名**：画布存储的每条记录带 HMAC-SHA256 标签，密钥由桌面外壳传入，读取时校验，不符报 `EVIDENCE_INVALID`。第五关的存档条目用上面的密钥文件签名，恢复和交付时校验。
- **摘要复核**：评测前重算输入摘要并比对；判分时再核对每次调用的请求和响应摘要（`packages/evaluation/src/canvas.ts`）。
- **绑定代数**：启动运行时比对凭据的代数，变了就拒绝（`BINDING_CHANGED`）。
- **来源 `real` / `test`**：正式入口只能是 `real`。解锁下一关要求上一关每道正式题的通过记录来源和当前一致。来源是 `real` 时，启动前和运行中都要通过真实来源校验（`verifyRealSessionSources`）。

## 迁移时：搬走什么、删掉什么

依据实施计划第 2.1 节和第 10 节的进度记录。

**原样搬到本地后端：**

- `canvas/service.ts` 的业务逻辑：关卡解锁（上一关 N/N）、练习轮次、编译、运行、判分、上次通过的方案。
- `canvas/storage.ts` 的表，一一对应到 IndexedDB；`canvas/protocol.ts` 的类型已在阶段 1 移到 `packages/contracts`（`canvas-protocol.ts`），这里的文件只剩转出。
- 第五关的全部教学语义：输入的种类和状态、补充只在模型调用之间生效、排队上限、自动续跑上限、交付检查。
- **来源语义**：真实运行标 `real`，体验模式标 `test`，这样体验模式天然不计成绩、不解锁。

**删除：**

- 防伪机制：cookie 会话、同源检查、HMAC 签名（保留证据的数据结构，交付检查要读）、摘要复核、真实来源校验、绑定代数检查。
- 第五关的心跳、断线判定和重连、存档上传恢复。“界面先存盘再确认”的握手在阶段 3 保留，阶段 6 合并服务时去掉。
- 旧路由和 `POST /runs` 的旧流程分支；`launcher-control.ts`、`real-call-budget.ts`、静态文件服务。

**容易漏的点：**

- **排队和续跑上限在 `coordinator.ts` 里是写死的 3**，没有读 `packages/contracts` 的 `SESSION_CONTROL_BOUNDS`：
  - 第 144 行：补充和下一任务**各** 3 条，等待提交、等待中、已暂停的都占名额；
  - 第 389、441 行：一次运行最多自动接 3 个任务。
- **第五关的路由要对着 `routes.ts` 逐条清点**，一共 30 条，比实施计划 2.1 节写的多。
- **共用路由别漏**：画布用到的 `POST /runs`、`/cancel`、`/events`、`/content` 不在 `/canvas/` 前缀下。
- **`packages` 反过来依赖这里**的问题已在阶段 1 解开（2026-12-14）：存档校验结构、交付检查服务接口、课程登记接口都搬到了 `packages/contracts`。`agent-sessions/authentication.ts`、`agent-sessions/submission.ts`、`registration.ts` 改为从 `contracts` 导入再转出。
- **出站请求**：`production.ts` 用 `packages/integrations/node` 的 `createNodeRealIntegrations`。`packages/integrations/src` 的 `createRealIntegrations` 现在是浏览器版，不要在这里用。
- `service.ts` 的报错里还有不符合[学习体验规范](../../docs/plans/learner-experience/standards.md)的旧用语，移植时改掉。

## 运行与测试

- `corepack pnpm dev`：同时启动界面和后端。只启动后端用 `corepack pnpm dev:server`。
- `corepack pnpm build` 后 `corepack pnpm start`：在 3000 端口同时提供页面和接口。
- 单元测试：`corepack pnpm exec vitest run apps/server`。`tests/real-call-budget.test.ts` 要给 `node.exe` 建硬链接，没有权限的电脑上会失败（见实施计划第 10 节的基线）。
- 不带 `--launcher` 启动时没有画布存储，界面打不开关卡。要在浏览器里完整预览，用 `tests/integration/level05/e2e/server.ts`，做法见[根目录 README](../../README.md)。
