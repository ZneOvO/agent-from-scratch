# 纯网页版实施计划

- 状态：**已批准，进行中**（2026-12-14 批准，第 9 节 8 项全部按默认做法执行）。阶段 0–6 的代码已做完；阶段 7 的第六关也做完了，版本 0.6.0，还剩把第 1–5 关换成“AI 驿站”主线。第 1–6 关和演示在真实的 Edge 里有端到端测试；第 1–3 关和第六关用真实模型走通过（[第六关校准记录](phase7-checklist.md)），第四、五关还没有（[清单](phase3-checklist.md)）。接手时先读第 10 节最后一条进度记录
- 日期：2026-12-14
- 依据：[可行性调研](feasibility.md)、[后续关卡设计](later-levels.md)，以及对 master（`a0dd1de`）源码的调研
- 等着决定的事有两件：体验模式的几处做法，见[待决定的事项](open-questions.md)第 3 条和 9.11；第 1–5 关换主线的[细案](levels-01-05-storyline-spec.md)，见第 5 条。自己填的服务地址已决定要先信任才能连，见 9.12；缺失的测试夹具已决定不取回，见 9.9；第五关刷新页面的行为已决定为"刷新就是结束"，见 9.10

## 1. 目标与范围

**目标**：把课程做成只依赖浏览器的网站。先在本地 localhost 运行，以后部署到备案域名。第 1–11 关全部可学，没有导出功能，并提供无 key 的体验模式。

**范围内**：
- 把第 1–5 关搬到浏览器里运行。
- 体验模式。
- 按 [later-levels.md](later-levels.md) 实现第 6–11 关。
- 删除桌面版、服务端和打包流程。
- 同步更新课程文档。

**范围外**（已决定）：
- 桌面版：暂停。
- 学习存档备份：暂不做。
- 公网域名部署：等备案完成后再做。
- MCP 扩展专题：暂缓。
- 账号和跨设备同步：不做。
- 防作弊：不再承诺。

## 2. 现状结论

以下来自对源码的调研（三份调研报告的要点）。

### 2.1 服务端在做什么

- **路由**：`apps/server` 共有约 60 条路由。现在的前端实际只用到其中一部分：
  - 平台会话（3 条）；
  - 第 1–4 关画布（约 12 条）；
  - 连接与凭据（5 条）；
  - 第五关会话（约 25 条），外加 3 条旧路由；
  - 课程和关卡目录（2 条）。

  其余（旧的 `/compile`、`/evaluations`、`/teaching`、`/hints` 等）只有一个没被挂载的旧界面 `levels/loop-controller.ts` 在调用，可以直接删。
- **画布业务逻辑大多可以原样搬走**：关卡解锁（上一关 N/N）、教学轮次、编译、运行、判分、"最后通过版"。
- **只有防伪机制可以删**：HMAC 签名、证据摘要复核、cookie 会话、来源身份校验、绑定代数检查。
- **有一条语义必须保留**：解锁和通关都要求来源是 `real`。浏览器版的真实运行继续标为 `real`；体验模式标为 `test`，这样它天然不计成绩、不解锁。
- **存储**：画布运行记录存在 `node:sqlite` 的 6 张表里（runs、judgments、accepted、completions、last_passed、teaching），可以一一对应到 IndexedDB。
- **第五关**：会话的教学语义都要保留，包括输入的种类和状态、补充只在模型调用之间生效、排队上限 3、自动续跑最多 3 次、交付检查。

  可以删的部分：签名、断线重连、心跳租约、存档上传恢复，以及"浏览器先存盘再确认"的握手。其中心跳必须删：同一页面里不存在"断连"，但后台标签页的计时器会被浏览器降频，保留心跳反而会误判断线、中断运行。

### 2.2 引擎包里依赖 Node 的地方

- **同步 SHA-256（关键）**：有 18 处 `createHash` 和 `createHmac`。其中三类必须是同步计算，而且算法要和浏览器原生的 WebCrypto 结果一致：
  - 调用证据的内容摘要（`integrations/src/evidence.ts`，在 `createCall` 里同步计算）；
  - 判分时的摘要复核（`evaluation/src/canvas.ts`）；
  - 关卡依赖摘要（`levels/server/index.ts`，会参与 `methodHash` 的计算）。

  所以需要自带一个同步 SHA-256 实现。
- **其他 Node 用法**：
  - `randomUUID`、`Buffer`、计时器的 `.unref()`：都有简单的浏览器替代。
  - `network.ts` 用到 undici、DNS、zlib、IP 固定，`webpage.ts` 用到 jsdom：整体换成 fetch 传输层和课程网页库。
- **反向依赖服务端**：
  - 前端从 `apps/server/src/canvas/protocol.ts` 导入了类型。
  - `evaluation/src/session-submission.ts` 在运行时从 `apps/server/.../authentication.ts` 导入了存档校验结构。

  这些都要先移到 `contracts`。
- **现成的接缝**：模型适配器只依赖 `PublicTransport` 和凭据访问接口（`integrations/src/host.ts` 里的 `createHost`）。提供一个基于 fetch 的传输层加一个简单的 key 存储，就能接上。

### 2.3 前端怎么连服务端

- **请求路径**：前端有四条请求路径。
  - 只有 `HttpApiClient` 能真正注入传输层。
  - `canvas-api.ts` 直接调用全局 fetch。
  - 另外两条虽然接受传输层参数，但调用时都用了默认值。
  - 所有请求都是相对路径 `/api/v1/...`。
  - **最省事的做法**：启动时装一个 fetch 垫片，拦截 `/api/v1`，其余请求放行。测试里本来就是这么做的（`vi.stubGlobal('fetch')`）。
- **运行进度**：
  - 第 1–4 关通过 fetch 读取 SSE 流，断线会重连。
  - 第五关以 5 秒轮询为准，SSE 只用来提前唤醒轮询。
  - 本地后端只要返回一个 `text/event-stream` 格式的 `Response` 就能兼容。
- **工作区 ID 有两个**：浏览器本地 ID 和桌面分配的画布 ID。浏览器版合并成一个。
- **桌面桥接**：只有一个接口（`desktop/bridge.ts`），负责记住连接、凭据文件导入导出、关窗前保存。连接控制器只依赖这个接口的类型，所以在浏览器里实现同一个接口即可，控制器不用改。
- **现在的浏览器预览打不开第 1–4 关**：画布路由依赖桌面启动时传入的工作区信息。本地后端会顺带解决这个问题。
- **测试**：`apps/web/tests/connection-http.test.ts` 已经有"把应用当作传输层"的写法，可以照搬成"本地后端作为传输层"。
  - 另外有 38 个 `tests/**` 文件引用了 `apps/server`，需要改写或删除。
  - 还有 5 个 packages 测试文件引用了 `apps/server/credentials`，同样处理。

### 2.4 加新关卡要动哪些地方

- **两套关卡体系并存**：
  - v1 课程包（`LevelManifest`）提供课程导航，第五关完全跑在这套上。
  - v2 画布体系（`canvas-tasks.ts`、`CanvasService`、`CanvasWorkbench`）是第 1–4 关实际用的。
- **后续关卡应该建在第五关的"内核编辑 + 会话页"上**。只有这一套支持多轮、多会话、运行中途等待用户（第五关的补充输入、存盘确认）。课程文档也写明后续关卡沿用它。第五关代码里还预留了接第六关的位置（`importSessionToContext` 等）。
- **但第五关的实现是专用的**：轮次定义、文案、交付检查都只为它自己写。需要先把它抽成通用的"会话关卡框架"。
- **引擎的硬上限要放开**：
  - 现在每次回复最多 2 条工具请求、每次运行最多 4 次工具调用，都写死在 runtime 里（`TOOL_LOOP_BOUNDS`）。
  - 画布关模型调用最多 6 次。
  - 编程关要更多次，所以改成按关配置，第 1–5 关保持不变。
- **运行引擎是单 Agent**：合约里 agents 数组长度固定为 1，runtime 只执行 `agents[0]`。子 Agent 需要改动合约、编译器、runtime 和判分。
- **工具批次要整体处理**：runtime 要求一次回复里的全部工具请求作为一批执行，并且每条都要有结果。所以权限判定只能在批次内部逐条进行，见 9.8。
- **"询问"需要暂停运行**：现在 runtime 没有通用的"等待用户决定"机制，第五关的存盘确认是最接近的先例。另外，等待期间运行时长不能继续计时。
- **评测规则**：目前只支持 1/1 和 5/4，"3 次 2 过"需要修改合约。

## 3. 目标架构

```
浏览器页面（主站来源）
├─ React 界面（现有 apps/web，基本不动）
│    └─ 请求 /api/v1/...  ── fetch 垫片 ──┐
├─ 本地后端（新，apps/web/src/local-backend/）◄┘
│    ├─ 路由：只实现前端实际用到的接口
│    ├─ 画布服务（由 CanvasService 移植，删掉防伪）
│    ├─ 会话服务（由第五关 coordinator 移植，之后与前端控制器合并）
│    ├─ 存储：IndexedDB
│    ├─ 模型传输：fetch 直连服务商；体验模式换成回放适配器
│    ├─ 工具：课程网页库、Skill、记忆、虚拟项目（之后几关陆续加入）
│    └─ 引擎：现有 packages（runtime / authoring / evaluation / levels …）
└─ 沙箱 iframe（另一个来源，第九关起使用）
     └─ Web Worker 里的 Pyodide：跑测试，禁止联网，读不到主站数据
```

- **本地后端先放在主线程**：对外仍然是 fetch 形状的接口，以后如果需要，可以整体搬进 Worker，界面不用改。
- **课程网页库**：
  - 构建时用 jsdom + Readability 把 5 个 Python 文档页面提取成 `WebpageResult` 快照，存成 JSON 静态文件。
  - 运行时通过 HTTP 读取同站文件，再填上 `requestedUrl`、`callId`、`fetchedAt`。
  - 没有快照的网址，返回"可恢复"的网页错误，不让整次运行失败。

## 4. 实施阶段

每个阶段结束都跑完整检查，并在第 10 节记下做了什么、验证了什么、没验证什么。

**第 6–11 关的流程**：每关开工前，先写一页"关卡细案"给你确认，内容包括：
- 具体任务数据；
- 教学轮操作；
- 上限数值；
- 判定细则；
- 界面草图。

细案确认后再写代码。

### 阶段 0 · 准备与技术验证（小）

- 从 `main` 新建 `browser-only` 分支。**已完成**，见第 10 节。
- 写一个技术验证页面，确认四件事。**页面已写好**（`apps/web/phase0/`），四项已在真实浏览器（Edge）里全部通过，见第 10 节：
  1. 在真实浏览器里，用 fetch 流式调用 DeepSeek 并完成一次工具调用。这一步需要真实 key，见 9.5。
  2. 自带的同步 SHA-256 和 WebCrypto 的计算结果一致。
  3. 第三关的参考方案能在浏览器里完成编译、运行、读取网页库快照和判分。
  4. 模型流式输出在后台标签页里不会中断。
- 完成标志：四项都通过，确定继续。

### 阶段 1 · 引擎去 Node 化（中）

- 同步 SHA-256 放在 `packages/contracts/src/sha256.ts`，不新增依赖。随后替换全部 `createHash` 和 `createHmac`，并保证每处参与摘要的输入内容和原来逐字节一致。
- 其余 Node 用法的替换：
  - `randomUUID` → `crypto.randomUUID()`；
  - `Buffer` → `TextEncoder`；
  - `.unref()` 改成先判断再调用。
- 新的 `PublicTransport`（fetch 版）：
  - 模型请求禁止跳转；
  - 保留响应体字节上限；
  - 去掉 DNS、IP 和解压相关代码；
  - 网络错误或 CORS 错误映射成现有的错误码。
- 课程网页库：生成快照的构建脚本加上 5 个快照文件，网页工具改为读取快照。
- 把 `canvas/protocol.ts` 的类型和存档校验结构移到 `contracts`。
- 加强边界检查：`packages/*/src` 和 `apps/web/src` 不能导入 `node:*`，也不能导入 `apps/server`。
- 完成标志：`packages` 不再依赖任何 Node API；原有测试全部通过。

### 阶段 2 · 本地后端与第 1–4 关（大）

- **本地后端**：
  - 路由只实现第 2.3 节列出的接口；
  - 画布服务移植过来，删掉防伪，保留来源为 `real`；
  - IndexedDB 存储；
  - 运行事件以 SSE 格式输出。
- **连接与凭据**：
  - key 默认只保存在页面内存里；
  - 勾选"记住"后存进 IndexedDB；
  - 实现浏览器版桌面桥接接口：凭据文件导入沿用现有的 `CredentialFiles`，导出改为下载文件；
  - 工作区 ID 合并为一个。
- **启动**：
  - 启动时装上 fetch 垫片；
  - 课程和关卡目录改为直接从 `packages/levels` 导入；
  - 关页面前，如果有运行在进行，弹出提示。
- **测试**：把 `connection-http` 这类测试改成以本地后端作为传输层。
- 完成标志：只开 Vite 就能把第 1–4 关从头玩到尾，体验和现在一致（用测试替身验证）；你用真实 key 跑一遍第一关和第三关。

### 阶段 3 · 第五关（中）

- 把 coordinator、交付检查和存档恢复移植到本地后端：
  - 签名改为不签名（保留证据结构，交付检查要读这些结构）；
  - 删除心跳和断线判定；
  - 恢复时直接接受本地存档。
- 第五关端到端测试改成用静态页面 + Playwright `page.route` 拦截模型请求。
- 完成标志：第五关五轮教学和 A/B 交付都能完成，端到端测试通过；你用真实 key 走一遍。

### 阶段 4 · 体验模式（中）

- **回放适配器**：按调用顺序返回录好的 `ModelResponse`，并模拟逐字输出。工具、判分、权限都真实执行。
- **演示工作区**：来源标为 `test`，和学习者的草稿、成绩完全分开。播放的是该关的参考方案，所以调用顺序一定对得上。
- **回放内容**：第 1–5 关的回放脚本，默认手写，见 9.6。
- **界面入口**：
  - 首页加"没有 API key？先看演示"；
  - 每关加"看演示"按钮。
- 完成标志：没有 key 也能完整看完第 1–5 关的演示，而且不影响通关进度。

### 阶段 5 · 清理与本地发布 0.5.0（中）

- **删除**：
  - `apps/server`；
  - `scripts/launcher`、`package-windows.mjs`、`server-bundle.mjs`；
  - 只服务于服务端的依赖：fastify、@fastify/*、undici、ipaddr.js；jsdom 和 Readability 改为只在构建时使用；
  - 历史验收脚本，见 9.4；
  - 没有被挂载的旧界面代码。
- **脚本**：
  - `pnpm dev` 只启动 Vite；
  - `pnpm build` 输出纯静态文件；
  - 新增 `pnpm preview` 用于本地预览。
- **安全**：页面加上 CSP，只允许连接课程站自身和已验证的模型服务商；用户自行填写的服务地址另行放行。
- **文案与文档**：
  - 修改连接面板和教学页中关于"加密保存在这台电脑"的说明；
  - 更新 README 的运行说明；按纯网页版的实际结构写一份新的架构说明（旧的设计期架构文档已删除）；重写各模块目录下的 README。ADR 已经写好（[0005](../../adr/0005-browser-only-runtime.md) 取代 0003）。
- **教学录像**：重录受影响的 4 段，第一关 3 段、第五关 1 段。
- 版本号记为 0.5.0。

### 阶段 6 · 会话关卡框架（大）

- **抽出通用框架**：把第五关专用的代码抽成"会话关卡"框架。每关只需声明：
  - 轮次；
  - 每轮开放的组件和待接线的位置；
  - 会话与任务；
  - 交付检查；
  - 学习者看到的文案；
  - 继承哪一关的通关内核。
- **合并会话控制**：本地后端的会话服务和前端的 `SessionController` 合并成一个浏览器内服务，去掉它们之间的确认协议。以后每关加新的会话能力时，只需要改一处。
- **引擎能力**：
  - 按关配置调用和工具上限；
  - "N 次 M 过"的通用评测规则；
  - 运行中途等待用户时暂停计时；
  - 课程注册里可以登记第 6–11 关，未完成的显示"未开放"。
- 完成标志：第五关在新框架上运行，行为不变，端到端测试通过。

### 阶段 7 · 第六关 上下文与压缩（中）

- 按[第六关细案](level-06-spec.md)做：前五关补 token 和上下文页；第六关；再把第 1–5 关换成“AI 驿站”主线（[主线设定](storyline.md)）。
- 2026-12-15 拆成几块并行做，各自一个 PR：前五关界面、教学页、第六关资料、第六关引擎、员工和剧情组件。都合并以后再做第六关本身。第六关 2026-12-16 做完。
- 版本号记为 0.6.0。

### 阶段 8 · 第七关 Skill 与项目资源（中）

- `read_skill` 工具、Skill 导入和存储、"已在列表 / 正文已进入本次上下文"两种状态的展示、三轮教学、交付检查、教学素材、演示。
- 版本号记为 0.7.0。

### 阶段 9 · 第八关 长期记忆（中）

- 记忆工具（写入、检索、更正、删除，写入时带来源）、记忆面板、A/B 会话、交付检查、教学素材、演示。
- 版本号记为 0.8.0。

### 阶段 10 · 编程环境与第九关（大）

- **先做技术验证**：沙箱来源（开发时用另一个端口，以后用子域名）、Pyodide Worker、超时终止、禁止联网、主站数据不可读。
- **虚拟项目**：文件快照、重置、显示差异。
- **工具**：`list_files`、`read_file`、`edit_file`、`delete_file`、`run_tests`，加上对应的结果格式和可恢复错误码。
- **权限**：
  - 权限引擎：平台边界 → 规则 → 模式；
  - "权限设置"组件，接法见 9.8；
  - "询问"的暂停与确认卡；
  - 权限预演面板；
  - 判分里的权限体检。
- **关卡内容**：项目与 bug 题目、五轮教学、交付检查、教学素材、演示（回放的修改真实地跑测试）。
- 版本号记为 0.9.0。

### 阶段 11 · 第十关 子 Agent（大）

- **runtime 支持多个实例**：父子身份、独立消息、共享总预算、停止向下传递。
- **委托能力**："委托"组件、并行时间线、子 Agent 权限只能收窄。
- **工作副本与合并**：副本复制、三方合并、冲突演示。
- **可选**：`search_docs` 本地搜索工具。
- 交付检查、教学素材、演示。
- 版本号记为 0.10.0。

### 阶段 12 · 第十一关 综合挑战（中）

- A/B 会话、记忆、子 Agent 和编程环境组合使用。
- 3 次 2 过评测：每个槽位重置项目和初始记忆。
- 自动评测时"询问"按拒绝处理。
- 毕业，并开放自由试运行。

### 阶段 13 · 收尾 1.0.0（中）

- 第 1–11 关完整走查。
- 核对正式课程文档和实际实现一致：`curriculum.md`、`evaluation.md`、`levels/01–11`。这些文档已在 2026-12-14 按确认的设计改写过；每关的细案确认后随手写回对应的关卡文档，这里只做最后核对。
- 补齐教学素材。
- 在 Chrome 和 Edge 最新版上完整验证，Firefox 抽查。
- 版本号记为 1.0.0。

## 5. 依赖顺序

```
0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12 → 13
                 └─ 4（体验模式）只依赖 2，可以和 3 交替进行
```

第 7–9 关都建立在阶段 6 的框架上，彼此没有技术依赖，顺序按课程走。第十关的改码轮依赖第九关的编程环境。

## 6. 验证方式与验收标准

- **每个阶段**：
  - lint、类型检查、vitest、构建全部通过。
  - 用 `corepack pnpm` 运行（锁定的 11.19.0），或者直接用 node 运行 `node_modules` 里的工具。
- **边界检查**：前端和引擎包都不能导入 Node 或服务端代码。
- **端到端测试**：
  - 对构建后的静态页面运行 Playwright，模型请求用 `page.route` 拦截应答。
  - 第五关现有用例要移植过来。
  - 第 6–11 关每关至少一条从头到通关的用例。
- **体验模式**：每关的演示回放都要有一条端到端用例。
- **判分**：每关的交付检查都要有通过和不通过的单元测试，第九关还要覆盖越权调用。
- **界面走查**：每个阶段在内置浏览器里走一遍，附截图。
- **真实模型**：阶段 2、3 结束时，以及每一关完成时，用真实 key 验证一遍，方式见 9.5。

## 7. 风险与对策

| 风险 | 对策 |
| --- | --- |
| 移植第五关时行为走样 | 先求一致再精简：阶段 3 保留原有协议，阶段 6 再合并；全程用第五关端到端测试守住 |
| 引擎改动影响第 1–5 关 | 新能力（放开上限、暂停计时、多实例）都按关开启；第 1–5 关的上限和行为保持原样，回归测试守住 |
| 便宜模型改代码成功率低 | 题目小、测试报错清楚、上限放宽；关卡细案阶段用真实模型试跑，按结果调整 |
| Pyodide 体积大、启动慢 | 进入第九关时才预加载并显示进度；资源放在本站 |
| 沙箱需要第二个来源 | 本地开发用另一个端口；部署时用子域名，备案后统一配置 |
| 新增依赖需要联网下载 | 到对应阶段再下载，届时说明文件名、来源和大小，见 9.1 |
| 后台标签页计时器降频 | 删除心跳判定；运行时长按实际时间计算；必要时把本地后端搬进 Worker |
| 服务商改变 CORS 策略 | 连接面板只列出验证过的服务商，其余标为"可能不可用" |
| 新关卡的教学素材工作量大 | 复用现有的图解生成器；先做图解，录像按需补 |
| 浏览器数据被清除导致进度丢失 | 页面上明确提示；申请持久存储（`navigator.storage.persist()`） |

## 8. 不在本计划里的事

- 公网部署和备案。
- 学习存档备份。
- MCP。
- 多语言。
- 移动端适配：现在的界面按桌面浏览器设计。

## 9. 已确认的事项

2026-12-14：9.1 到 9.8 全部按各自的“默认”执行；9.9 是同一天后来加的决定，9.10 是 2026-12-15 加的决定。唯一的变化在 9.1：新电脑上用 corepack 就能取得锁定的 pnpm 11.19.0，所以不改锁定版本。

### 9.1 新依赖与 pnpm 版本

- **要新增的依赖**：
  - `pyodide`（阶段 10）；
  - `diff`，也就是 jsdiff（阶段 10）；
  - `node-diff3`（阶段 11）。

  三者都需要联网下载。
- **pnpm 版本**：保持锁定的 11.19.0，用 `corepack pnpm` 运行。（原先笔记本上装的是 11.25，和锁定版本不一致，曾打算改锁定版本；换电脑后不再需要。）
- **默认**：同意。到对应阶段再下载，届时会再告诉你文件名、来源和大小。SHA-256 自己实现，不新增依赖。

### 9.2 分支与提交

**默认**：
- 从 `main` 新建 `browser-only` 分支，在上面开发，每个阶段一个或几个提交。
- ~~什么时候合并回 `main`、什么时候推送到 GitHub，都由你决定。我不会自己推送。~~ **2026-12-14 改为**：每个阶段做完就推送 `browser-only`；需要合并时直接提 PR，由你审阅和合并。我不自己合并，不强制推送。
- `main` 是 2026-12-14 为 GitHub 新建的干净分支，见第 10 节。旧的 `master` 只留在本地作档案，不推送。

### 9.3 版本号

**默认**：
- 阶段 5 完成时记 0.5.0（纯网页版第 1–5 关 + 体验模式）。
- 之后每完成一关升一个小版本：0.6.0 到 0.10.0。
- 阶段 12 完成第十一关后，阶段 13 收尾时记 1.0.0。

### 9.4 删除旧代码

**默认**：阶段 5 一次性删除以下内容，删掉的东西都能从 git 历史找回：
- `apps/server`；
- 桌面启动器和打包脚本；
- `tests/integration` 下的历史验收脚本（第五关端到端测试移植后保留）；
- 没有被挂载的旧界面。

2026-12-15 已执行。当天项目负责人另外决定：`scripts/` 下的历史验收脚本、`apps/web/src` 各 harness 目录里同类的检查脚本、更早一轮的录像脚本，以及阶段 0 的验证页面，也一起删除。

### 9.5 真实模型验收怎么做

真实验收需要你的 API key。我不能把真实 key 填进页面。两种方式：

- **A（默认）**：每个阶段结束时，我准备好检查清单，你在页面上用自己的 key 操作。
- **B**：你指定一个 key 文件路径和费用上限，我用脚本跑接口层的冒烟测试，只覆盖不需要在页面上填 key 的部分。这沿用 README 里原有的真实测试规则。

### 9.6 体验模式的回放内容从哪来

**默认**：先手写确定性的回放脚本，免费、稳定、文字可控。以后可以改用真实模型录制，文字会更自然，但需要你的 key 和少量费用。

### 9.7 体验模式的范围

**默认**：
- 每关都有"看演示"，不受解锁限制，没通关的关卡也能看。
- 演示播放的是该关的参考方案。
- 不计成绩，不解锁关卡。

### 9.8 第九关"权限检查"改为挂在 Tool Use 上

运行引擎要求一次回复里的全部工具请求作为一批执行、一起回传，而一次回复里可能同时有允许的和要拒绝的请求。做成"允许 / 拒绝 / 询问"三个出口的分支节点会破坏这条规则。

**默认**：
- 改成"权限设置"组件，接到 Tool Use 上。
- Tool Use 对每条请求逐条判定：允许的执行，拒绝的生成"被权限拒绝，命中规则 ×××"的结果，询问的暂停等你决定。
- 所有结果照常回传给模型。

[later-levels.md](later-levels.md) 里说的几样都保留：模式、规则、预演面板、三条时间线对照、权限体检。真实产品也是这样，权限是包在工具执行外面的一层。第九关细案会给出具体接法和画布示意。

### 9.9 缺失的测试夹具：不取回

2026-12-14 项目负责人决定：`docs/work-products/` 下那几份没进仓库的测试夹具不从旧仓库取回。

- 依赖第四关通关快照的 8 个用例：改成用第四关参考方案现场生成快照（`tests/fixtures/level04/completion.ts`）。
- `catalog.test.ts`：改成直接读图解的内容源（`scripts/tutorials/content-data.mjs`）。
- 两组上下文容量测算、一次三轮续跑的重放、桌面版验收费用台账的 3 个用例：删除。
- 代价：少了"用当时保存的真实数据回归"这一层保护。上下文上限的数值仍写在代码里，只是不再有测试拿真实网页去重算。

### 9.10 第五关：刷新就是结束

2026-12-15 项目负责人决定：采用[待决定的事项](open-questions.md)第 2 条里的做法 A。

- 刷新或关闭页面时，正在进行的运行中断，记为"中断"，不自动重发。
- 已经保存的会话记录、排队的任务都保留。排队的任务暂停，等学习者回来后手动继续。
- 有运行在进行时，关页面前弹出提示（阶段 2 已有）。
- 教学页 `l5-recovery`、`l5-queue-paused` 讲这套行为；"连接代次"从界面上去掉；端到端测试的断言跟着改。
- 没有采用的做法：把后端放进 SharedWorker 或 Service Worker 让运行活过刷新（不可靠）；刷新后自动重发（会重复花钱）。
- 桌面版（默认模式）在阶段 5 删除之前，行为和按钮文字不变。例外：教学页只有一份，两种模式共用，所以桌面版里 `l5-recovery` 这一页讲的也是网页版的行为，和桌面版实际的"刷新后接回运行"对不上。桌面版不再更新，这一处没有另做一份。

### 9.11 体验模式怎么做（默认做法，等项目负责人确认）

9.6、9.7 只定了"手写回放、每关都有、不计成绩"。动手时还要定下面几件事。项目负责人没有逐条确认过，这里记的是阶段 4 采用的默认做法；其中可能想改的三处列在[待决定的事项](open-questions.md)第 3 条。

- **演示就是学习时的那个页面**，地址后面加 `?demo`（`?demo=<关卡 id>` 直接打开那一关）。只有模型的回复换成回放脚本，工具、判分、预检、存档都照常执行。只在网页版（`vite --mode web`）里有。
- **在同一个标签页里进出**。"看演示""退出演示"都是普通链接，点了会重新加载页面。
  - 代价一：没有勾选"记住连接"的学习者，从演示回来要重新填一次 key。
  - 代价二：有运行在进行时点"看演示"，浏览器会先弹"要离开吗"。
  - 没有用新标签页：从演示回到学习页面要关标签页，页面自己关不可靠；两个标签页同时开着第五关还会碰到"另一个标签页正在运行"。
- **数据单独存**。演示用自己的工作区（来源 `test`）、草稿库、阅读进度库、连接库和"上次看到哪一关"的记录，名字都以 `agent-learning-demo-` 开头。学习者的库在演示里不打开。
- **打开演示时先准备**：用参考方案把第 1–4 关的练习和正式题各跑一遍（18 次运行，不放慢），这样后面的关卡都能打开。同时把参考方案写进演示的草稿，把各关的入场教学标成读过，绑一个占位连接（不是 key）。准备过一次就不再重跑。
- **第 1–4 关**：画布上是参考方案，看演示的人自己点"运行"和"评测"。没有做成自动播放。
- **第五关**：页面和学习时一样。每一轮的接线已经接好（"进入第 N 轮"直接换成那一轮的参考接线），输入框里预先填好示例文字，"自动帮我发送"默认打开。看演示的人自己建会话、点运行。
- **回放脚本按内容找回复**，不是按第几次调用。脚本看这次请求里有什么（系统提示、问题、工具结果），决定回什么；认不出的请求回一句固定的说明。这样看演示的人改了方案再运行也不会错位。和计划里"按调用顺序返回"的写法不一样。
- **成绩**：演示里通过的题显示"本关完成（测试）"，不算通关，不解锁学习者的关卡。

### 9.12 自己填的服务地址：先信任，再连接

阶段 5 只写了"用户自行填写的服务地址另行放行"，没有定做法。2026-12-15 项目负责人确认采用下面的做法，按钮文字由"放行并重新加载"改为"信任这个地址并重新加载"：

- 页面只能连本站和默认名单里的模型服务。限制由浏览器按 CSP 执行，不是页面自己检查。
- 默认名单起初只有验证过的 DeepSeek 和 Command Code。同一天项目负责人要求多加一些常用的，又加了 19 个地址，见[名单](../../../packages/integrations/README.md#默认名单)。新加的没有用真实 key 跑过，也只能用在第一、二关，连接面板里会写明。
- 连接面板的"模型服务"从手填的名字改成下拉框，选一家就自动填好地址。3 段教学录像（`l1-connection`、`l1-connection-independent`、`l5-model-connection`）里这一格还是旧的文本框，位置和操作步骤没变，下次重录时一起换。
- 学习者填了别的地址：设置照常保存，连接面板里问"要信任这个服务地址吗？"，说明为什么和要付出什么，由他点"信任这个地址并重新加载"。
- 必须重新加载页面，因为 CSP 加上以后不能放宽。代价是没勾"记住连接"的 key 要重新填一次。
- 信任的地址记在这个浏览器里，"管理连接"里可以点"不再信任"。
- 演示里一个模型服务都不许连。
- 自己填的服务不带"思考模式"参数：这个参数只在验证过的服务上核实过，带着它运行会被拒绝。

## 10. 进度记录

### 2026-12-14 · 计划写成，待批准

尚未开始实施。

### 2026-12-14 · 为上传 GitHub 建立干净的 main 分支

**为什么要新建分支**：
- 原来的 `.git` 有 771 MB，其中约 711 MB 是 `docs/work-products` 里历次交付的验收证据，主要是浏览器存储快照 `.gz`、截图和 Playwright trace。
- 你选择给 GitHub 一份"干净的新历史"。

**做法**：
- 新建孤立分支 `main`，只有一次提交，内容是当时 master 的全部代码和文档。
- `docs/work-products` 只保留 md 报告，其余 5,441 个证据文件不进入 `main`，也从工作区移走。
- `.gitignore` 加了规则，防止这些证据以后再被提交。

**旧内容还在哪里**：
- 旧的 `master`、592 次提交和全部证据原样留在本地。
- 要找回某个证据文件，可以从 `master` 取回，例如 `git checkout master -- <路径>`。

**以后的开发**：从 `main` 开始。

### 2026-12-14 · 计划批准；换到新电脑；文档整理与交接

**这一条是接手时最先要读的。** 这次只做了文档整理和交接准备，没有写任何网页化的代码。下一步是阶段 0，等你说开始再动手。

#### 决定

- 计划批准，第 9 节 8 项全部按默认执行。
- 历次交付的过程记录、动工前的架构设计稿、桌面版发布说明：直接删除，不归档，git 历史就是归档。

#### 新电脑上的环境

- 项目目录是从 GitHub 下载的 zip，原本没有 `.git`。已经在原地初始化，并对齐到 GitHub 的历史：
  - 远端 `origin` = `https://github.com/ZneOvO/agent-from-scratch.git`；
  - 本地 `main` = `origin/main` = `b864570`，对齐时工作区和它逐字节一致；
  - `browser-only` 分支从 `b864570` 新建，这次的文档整理提交在它上面。
  - **没有推送过任何东西。** 以后推送 `browser-only` 就是在 GitHub 上新增一条分支；合并回 `main` 是普通的快进，不会有"两段不相干历史"的问题。
- 旧的 `master`（592 次提交）和全部验收证据文件仍然只在笔记本上，这台电脑和 GitHub 上都没有。
- Node 24.19.0 已安装。pnpm 没有单独安装，用 `corepack pnpm`（自动取得锁定的 11.19.0）。依赖已按锁文件装好。`gh` 命令行没有安装。
- 在浏览器里预览 0.4.0：`node node_modules/tsx/dist/cli.mjs tests/integration/level05/e2e/server.ts`，地址 `http://127.0.0.1:30905`。已实际启动确认能打开首页。

#### 基线（`b864570`，改文档之前）

| 检查 | 结果 |
| --- | --- |
| eslint、边界检查 | 通过 |
| 类型检查 | 通过 |
| 构建 | 通过（前端 JS 1.36 MB，gzip 后 413 KB） |
| vitest | 121 个文件：111 通过，9 失败，1 跳过。1195 个用例：1172 通过，15 失败，8 跳过 |
| 端到端测试、桌面打包 | 没有在这台电脑上跑 |

15 个失败用例和 1 个加载失败的测试文件，原因只有两类，都和代码逻辑无关：

1. **读不到验收证据文件**（14 个用例，加上 `apps/web/src/tutorials/catalog/catalog.test.ts` 整个文件加载失败）。这些测试直接读 `docs/work-products/` 下的 JSON，而建立干净的 `main` 时，那里的非 md 文件都没有带过来。
2. **权限问题**（1 个用例）：`apps/server/tests/real-call-budget.test.ts` 要把 `C:\Program Files\nodejs\node.exe` 硬链接到临时目录，这台电脑上报 `EPERM`。它测的是桌面版的本地服务，阶段 5 会随 `apps/server` 一起删除。

第 1 类缺的文件：

| 缺的文件（都在 `docs/work-products/` 下） | 用到它的测试 |
| --- | --- |
| `level-04-build-loop/g01/real/completion-proof.json` | `packages/levels/tests/session-control.test.ts`（5 个用例）、`tests/integration/level05/frontend.test.ts`（2）、`tests/integration/canvas-onboarding-gate/reward-compatibility.test.ts`（1） |
| `level-04-build-loop/n01/` 目录（`introduction.json`、`composite-continuation-input.json` 等） | `packages/integrations/tests/context-sizing.test.ts`、`packages/runtime/tests/continuation.test.ts` |
| `level-05-session-control/n01/` 目录（`measurement.json` 等） | `packages/integrations/tests/level05-context-sizing.test.ts` |
| `level-05-session-control/g01/` 下三个目录里的 `level05-real-ledger.jsonl` | `tests/integration/level05/real-ledger.test.ts`（3） |
| `canvas-teaching-content-refinement/n04/page-media-map.json` | `apps/web/src/tutorials/catalog/catalog.test.ts` |

**阶段 1 开工前要处理**，否则"原有测试全部通过"这个完成标志无从谈起。建议：从笔记本的 `master` 把这几个文件取出来，放进 `tests/fixtures/` 下的固定位置并改测试里的路径（它们是测试夹具，不该放在文档目录里）。其中 `completion-proof.json` 是第四关的通关快照，第五关的测试拿它当起点，迁移第五关时一定用得上；`real-ledger` 那三个测的是桌面版真实验收的费用台账，可以直接删测试。

#### 文档整理

- **删除 674 个文件**（`docs` 从 13 MB 降到 0.7 MB）：
  - `docs/handoffs`、`docs/execution`、`docs/work-products` 全部；
  - `docs/plans` 下 12 个已完成的计划包（保留 `browser-only`、`ui-refresh-b`、`learner-experience`）；
  - `docs/architecture.md`、`architecture-guide/`、`architecture-modules/`、`architecture-review-2026-09-08.md`、`development/`；
  - `docs/release/`；
  - `docs/roadmap.md`、`docs/level-design.md`（仍然有效的内容并进了 `curriculum.md`）、`docs/levels/05-load-skill.md`。
- **重写**：
  - `README.md`、`docs/curriculum.md`、`docs/evaluation.md`；
  - `docs/levels/01–05`：原来是 9、10 月的设计稿，没有跟上画布改版和 0.4.0。现在按代码写成"现行行为"，数值都从代码里读出并注明了来源文件；
  - `docs/levels/06–11`：按[后续关卡设计](later-levels.md)改写。第八、九关对调后文件改名为 `08-long-term-memory.md`、`09-coding-tools-and-permissions.md`。
- **新增**：`docs/README.md`（文档索引）、`docs/adr/0005-browser-only-runtime.md`（取代 0003）。
- **小改**：`CONTEXT.md`（去掉"精简 harness"和导出，加入体验模式、课程网页库、关卡细案、权限相关术语）；ADR 0002、0003、0004；本计划和另外两份方案文档里过时的引用；保留文档里指向已删文件的链接改成纯文字。全仓库 md 的相对链接检查通过，没有坏链。
- **同一天追加**（项目负责人确认后）：
  - 再删除 `docs/research/pi-harness/`、`plans/ui-refresh-b/implementation-plan.md`、`plans/learner-experience/` 下的问题清单和两份附录。
  - 各模块目录下的 README 全部按现在的代码重写，去掉了旧的施工编号；新增 `packages/contracts/README.md`、`tests/README.md`、`scripts/README.md`。
  - 两个待决定的问题单独写成 [open-questions.md](open-questions.md)。
- 第 1–5 关文档是读代码写的，没有运行应用逐项核对。每份文档里核实不了的内容都没有写。

#### 读代码时发现、本计划原先没写到的点

阶段 3（第五关）开工前要定：

1. **刷新页面。** 现在刷新后能接回同一次运行（连接代次加一），并且只暂停"下一任务"。教学页 `l5-recovery`、`l5-queue-paused`，`round-copy.ts:112`，以及端到端测试 `course.spec.ts:310` 的"连接代次 2"断言都依赖这一点。运行搬进页面后，刷新就等于运行结束，这部分教学内容和断言必须改。这和 2.1 节"教学语义都要保留"有冲突，需要你决定怎么改。
2. **跨标签页锁定。** 它不在 2.1 的删除清单里，但现在本地租约要等服务端答复"已结束 / 空闲"才释放（`apps/web/src/workspace/session-lease.ts`）。没有服务端以后，标签页崩溃会留下死锁，需要新的释放规则。
3. **排队上限**不是一个 3：补充和下一任务**各** 3 条，已暂停的也占名额。这个 3 在 `coordinator.ts:144,389,441` 是写死的，没有读 `SESSION_CONTROL_BOUNDS`。
4. **配置指纹包含关卡自带的教学文字**（`packages/authoring/src/session.ts:19-25`），改文字会改指纹。网页版不迁移旧数据，这条约束可以借机去掉，但要明确去掉。
5. **"先存盘再确认"的握手**：2.1 节把它列为可删，风险对策又说阶段 3 保留原协议。以后者为准：阶段 3 保留，阶段 6 合并服务时去掉。
6. 第五关的路由实际约 30 条（含 3 条存档分块上传），比 2.1 节写的"约 25 条外加 3 条旧路由"多；移植时以 `apps/server/src/agent-sessions/routes.ts` 为准逐条清点。

阶段 2（第 1–4 关）要注意：

7. **课程网页库**以本计划为准（构建时提取成快照）。可行性调研里写的"浏览器内用 DOMParser + Readability 解析"作废。
8. `packages/levels/src/{connect-model,compose-messages,call-tools,build-loop}.ts` 的关卡清单里还留着改版前的教学文字和规则（例如"回复被截断也算通过"），和现行行为相反。画布和教学页不读这些文字，但清单仍然提供课程目录和上限基数，清理时别当成现行规则。
9. 现行行为和旧设计不同的两处，迁移时按现行行为保留：回复被截断时运行直接失败；第四关只要有一次工具调用失败，这次运行就不能通过。
10. 界面和服务端还有没跟上[学习体验规范](../learner-experience/standards.md)的旧用语（`apps/server/src/canvas/service.ts` 的报错里有"教学轮""公开题组""最后通过版"；`CanvasWorkbench.tsx` 里有"此成绩属于原方法"）。移植画布服务时顺手改掉。
11. "运行设置"的说明文字和实际不符：写着"前三关每次运行只调用 1 次"，实际上限四关都是 2–6（只调用 1 次是评测规则）；第 1、2 关没有工具，却显示"工具调用 4 次"。

重写各模块 README 时又发现的（细节都写在对应目录的 README 里）：

12. **写死的上限不止一处。** `TOOL_LOOP_BOUNDS` 定义在 `packages/contracts/src/tool-loop.ts`，不在 runtime 里。同一组数字另有写死的副本：`capabilities/src/schema.ts:14`、`capabilities/src/registry.ts:61`（帮助文字）、`authoring/src/canvas.ts:12`、`evaluation/src/canvas.ts`（第四关判分，约第 132 行）。阶段 6 改成按关配置时要一起改。
13. **对 `apps/server` 的反向依赖比 2.2 节列的多。** `packages/levels/server/index.ts` 和 `build-loop.ts` 也从 `apps/server/src/registration` 导入类型；5 个 packages 测试文件经 `tests/fixtures.ts` 导入 `apps/server/credentials`，`packages/environments` 的测试间接依赖它们。
14. **Node API 的使用点比 2.2 节列的多。** 例如 `levels/server/build-loop.ts`、`runtime/src/events.ts`、`runtime/src/session.ts`、`environments/src/evidence.ts` 里的 `createHash`。完整清单在各包 README 的"纯网页版迁移要改的地方"。`environments/src/evidence.ts` 的摘要必须和 `integrations/src/evidence.ts` 写下的相等，两边要换成同一个实现。
15. **摘要复核删不删，2.1 和 2.2 两节说法不一。** 2.1 把"证据摘要复核"列为可删的防伪机制，2.2 又把判分里的摘要复核列为需要同步 SHA-256 的地方。建议：阶段 1 先逐字节保持原样，不改行为；阶段 2 移植画布服务时再决定去不去掉复核。`environments` 里的进程内回执同理。
16. **服务端的数字**：路由共 63 条（`application.ts` 33 条，`agent-sessions/routes.ts` 30 条）；画布用到的 `POST /runs`、`/runs/:id/cancel`、`/runs/:id/events`、`/content/:id` 不在 `/canvas/` 前缀下，清点时容易漏。SQLite 是 7 张表，比 2.1 节写的多一张 `metadata`。
17. **预设之外的模型服务只能做纯文本调用。** 只有两组"地址 + 型号"被标为支持工具调用，其他服务的请求一旦带工具，发出前就报 `MODEL_CAPABILITY_UNKNOWN`，也就是第三关起用不了。阶段 5 说的"用户自行填写的服务地址另行放行"要考虑这一点。
18. **改文字会改方案身份。** 第 1–4 关的正式题整份（含标题和要求文字）进入 `methodHash`；第五关的教学正文进入配置指纹。
19. **代码里还有和现行课程相反的文字。** `packages/levels` 的 `courseMetadata.futureRoute` 仍是旧的第 6–11 关顺序，并提到"独立导出"；`server/call-tools.ts` 的提示语还写着"512 tokens"。
20. **5 次 4 过的规则现在没有关卡在用**，对应的固定方案评测服务在前端只被没有挂载的 `levels/loop-controller.ts` 调用。阶段 6 做"N 次 M 过"时，先定这套服务是改造还是重写。
21. **没有被挂载的旧界面**不止 `loop-controller.ts` 一个文件，清单在 [apps/web/README.md](../../../apps/web/README.md)。
22. **阶段 5 删历史脚本前要先挪走两处现行依赖。** 第五关端到端测试和录像脚本都导入 `tests/integration/canvas-onboarding-gate/read-tutorial.mjs`；`scripts/tutorials/recording/server.ts` 导入 `apps/server` 和 `tests/fixtures/canvas.ts`。
23. **教学素材流程有两处现在跑不通**（只读代码推断，没有实际运行）：`content-data.mjs` 里的 `uiSourceCommit` 不在这个仓库的历史里，`capture-session-cards.mjs` 的核对过不了；`recordings.json` 的 `playbackEvidence` 指向不存在的文件。阶段 5 重录录像前要先修。教学页现在共 80 页（26 页入门导览，22 个主题 54 页）。
24. 9.4 节点名要删的历史验收脚本只写了 `tests/integration`。`scripts/` 下也有一批（`g01-*`、`budget-*`、`singleton-*`、`editability-*`、`debug/`），是否一并删除，到阶段 5 时问一下项目负责人。

#### 已删文档里，迁移时可能要查的

用 `git show b864570:<路径>` 查看：

| 路径 | 什么时候用 |
| --- | --- |
| `docs/work-products/first-four-canvas-experience/n03/api-and-storage.md` | 阶段 2 移植画布服务：接口、成绩规则、原因码、存储事务 |
| `docs/release/desktop-bridge-v1.md` | 阶段 2 实现浏览器版的桌面桥接接口 |
| `docs/plans/level-05-session-control/supporting/source-spec.md` | 阶段 3 核对第五关的原始设计意图 |
| `docs/architecture.md`、`docs/architecture-modules/` | 想了解某个模块最初的设计理由时 |

#### 在云端或别的电脑上接手时

- **Node 必须正好是 24.19.0。** `.npmrc` 开了 `engine-strict`，版本不对时 `pnpm install` 会直接拒绝。pnpm 用 `corepack pnpm`。
- **夹具文件拿不到。** 缺的那些文件只在项目负责人的笔记本上，见[待决定的事项](open-questions.md)第 1 条。
- **端到端测试写死了用 Edge**（`tests/integration/level05/e2e/playwright.config.ts` 里的 `channel: 'msedge'`），启动测试服务的命令默认是 `pnpm exec tsx …`。没有 Edge 或 pnpm 不在 PATH 上的环境里跑不起来：启动命令可以用环境变量 `LEVEL05_SERVER_COMMAND` 换掉，浏览器要改配置。阶段 3 本来就要把这套测试改成"静态页面 + Playwright 拦截模型请求"，到时一并改成不依赖 Edge。
- 上面的基线是在 Windows 11 上测的。换到 Linux 后，`real-call-budget.test.ts` 那个硬链接用例和其他依赖 Windows 的测试（桌面启动器、DPAPI）结果可能不同，先重新跑一遍基线并记下来，再开始改代码。
- 不能用真实的 API key。需要真实模型的验证（阶段 0 第 1 项、阶段 2 和 3 的收尾）由项目负责人自己在页面上操作，见 9.5：准备好检查清单交给他。

#### 下一步

阶段 0（技术验证）。"缺的文件"和上面第 1 点（刷新页面）需要项目负责人决定，已经单独写成[待决定的事项](open-questions.md)，里面有可选做法和"决定之前怎么办"。

### 2026-12-14 · 阶段 0：验证页面写好，等真实浏览器确认

**阶段 0 还没有完成。** 完成标志是"四项都在真实浏览器里通过"，而这次工作的云端环境里没有浏览器。页面和不开浏览器的自检已经做完，剩下的要项目负责人在自己的浏览器里跑一遍，步骤在 `apps/web/phase0/README.md`（阶段 5 已删）。

#### 环境

- 这次在一台 Linux 云端机器上做（Node 24.19.0，`corepack pnpm` 11.19.0，依赖按锁文件安装）。
- **这台机器装不了浏览器**：环境把 Playwright 的浏览器下载关掉了。所以端到端测试和任何"真实浏览器里"的检查这里都没跑。
- **这台机器访问不了 docs.python.org**（被网络设置拦截）。所以网页库快照用的是手写的占位内容。阶段 1 要生成真实快照时，得在能访问该站点的机器上运行生成脚本。

#### Linux 上的基线

和上一条记录里 Windows 上的基线相比：

| 检查 | 结果 |
| --- | --- |
| eslint、边界检查 | 通过 |
| 类型检查 | 通过 |
| 构建 | 通过（前端 JS 1,358.87 kB，gzip 后 412.65 kB，和改动前一样） |
| vitest | 122 个文件：112 通过，9 失败，1 跳过。1201 个用例：1177 通过，16 失败，8 跳过 |
| 端到端测试 | 没跑（没有浏览器） |

- 多出的 1 个文件和 6 个通过的用例，是这次新增的 `packages/contracts/tests/sha256.test.ts`。
- 失败用例比 Windows 多 1 个：`apps/server/tests/real-call-budget.test.ts` 在 Linux 上失败 2 个用例（Windows 上是 1 个）。一个要运行 `C:/Windows/Microsoft.NET/…/csc.exe`，一个依赖它启动的进程。都是桌面版本地服务的测试，阶段 5 随 `apps/server` 删除。
- 其余 14 个失败用例和 `catalog.test.ts` 加载失败，仍是[待决定的事项](open-questions.md)第 1 条里缺夹具的那些。
- 这次的代码写完后重跑了一遍，结果和上表完全相同：没有新的失败。

#### 做了什么

- `packages/contracts/src/sha256.ts`：同步 SHA-256，不依赖任何库。还没有从 `index.ts` 导出，引擎也还没用它。
- `apps/web/phase0/`：技术验证页面，`corepack pnpm phase0` 启动，地址 `http://127.0.0.1:5174/`。不进入正式构建。
- `vite.phase0.config.ts`：验证页面自己的构建配置。**引擎源码一行没改**，浏览器里跑不了的地方在打包时换成替身。替身清单见 `apps/web/phase0/README.md`（阶段 5 已删），它就是阶段 1 要正式改掉的地方。
- `scripts/phase0-verify.ts`（`corepack pnpm phase0:verify`）：不开浏览器的自检。
- `scripts/phase0-snapshots.ts`：生成两个占位网页快照，提取步骤用的是现有的 `extractWebpage`（jsdom + Readability）。

#### 验证了什么

都是在这台云端机器上、用 Node 运行得到的，**不是真实浏览器的结果**：

- **同步 SHA-256**：对 0 到 300 字节的每种长度、几个大输入、含中文和表情的字符串、孤立代理项，和 `node:crypto`、WebCrypto 逐一对照，没有不一致。2 MiB 输入约 40 到 50 毫秒。
- **浏览器包不依赖 Node 模块**：验证页面用到的全部引擎代码打成一个包（约 543 KB，未压缩），没有外部依赖，没有 Vite 给 Node 内置模块留的占位。
- **在去掉 `Buffer`、`process`、`require`，并让计时器返回数字的环境里**，这个包完成了：
  - 第三关参考方案的两道正式题：编译、运行、读网页库快照、判分，结果"通过"。模型用不联网的脚本代替，它按对话接口的流式格式回复，分片故意切在事件中间和多字节字符中间；解析用的是原来的对话接口适配器。
  - 快照里的内容摘要是 Node 的 `createHash` 算的，浏览器包用自带 SHA-256 重算后一致（两种实现在真实数据上的又一次对照）。
  - 没有快照的网址：运行正常结束，判分是"无法判定"（`CALL_NOT_COMPLETE`）。这和现在后端读网页遇到 HTTP 错误时的表现一样。
  - 第一关最小画布（检查 4b 要走的路）：通过。
  - fetch 传输层：用假的 fetch 返回真的 `Response` 流，请求地址、`Authorization` 头、禁止跳转、不带 cookie 都符合预期；整份结果里搜不到测试用的假密钥。
- **页面流程**：用 jsdom 加上同一套替身临时跑过一遍（自动运行两项、点四个按钮、复制结果），没有报错，复制出的结果里没有密钥。这个临时测试没有提交。
- 验证页面的开发服务器能启动，页面、快照文件和慢速流都能取到。

#### 没验证什么

- **计划里的四项，没有一项在真实浏览器里确认过。** 尤其是：
  - 第 1 项：DeepSeek 是否允许浏览器跨域直接调用（CORS）。这只有真实浏览器加真实 key 才能知道，也是纯网页版最大的前提。
  - 第 4 项：后台标签页里流式输出是否中断。
  - `AbortSignal.any`、`crypto.randomUUID`、流式读取等接口在目标浏览器里的实际表现。Node 里它们都可用，不代表每个浏览器都可用。
- 网页库快照是占位内容。真实页面的提取结果（长度、内容块种类）没有经过浏览器这条路。
- fetch 传输层的错误映射（断网、CORS、跳转被拒）只写了，没有触发过。
- 没有用过真实的 API key。

#### 读代码时确认或新发现的点

- 前四关的 `methodHash` 和输入摘要本来就用异步的 WebCrypto（`authoring/src/canvas.ts` 的 `semanticDigest`），不需要改。需要同步 SHA-256 的是调用证据摘要、网页 `contentDigest`、判分里的复核、运行时事件摘要和 `sessionDigest`。
- 判分器把"工具调用出错"一律判成"无法判定"。纯网页版里"没有快照的网址"会走到这里。学习者让模型读一个库里没有的网址时，看到的是"这次调用没有完整结束，请重新运行"，这句提示到时可能要改。留给阶段 1 或阶段 2 决定。
- `integrations/src/host.ts` 的 `createHost` 没有地方传入网页库。阶段 0 用模块级变量绕过，阶段 1 要给它一个正式的入口。
- `timedSignal` 用了 `AbortSignal.any`。它在 2024 年以后的 Chrome、Edge、Firefox、Safari 里才有，纯网页版的浏览器支持范围要把这一条算进去。

#### 决定

- 2026-12-14 项目负责人决定：以后每个阶段做完都推送；需要合并时直接提 PR，由他审阅合并。9.2 已按此修改。

#### 下一步

1. 项目负责人在真实浏览器里跑验证页面，把"复制全部结果"得到的文字带回来。四项都通过，阶段 0 才算完成。
2. 阶段 1 开工前，先请项目负责人决定[待决定的事项](open-questions.md)第 1 条（缺的测试夹具）。
3. 阶段 1 的网页库快照需要访问 docs.python.org。云端机器访问不了，要么放开这个站点，要么在项目负责人的电脑上运行生成脚本。

### 2026-12-14 · 阶段 1 开工前：处理缺夹具的测试

项目负责人决定不取回缺失的测试夹具（见 9.9），并说明真实浏览器验证之后自己在本地跑。阶段 0 的四项仍未在真实浏览器里确认。

#### 做了什么

- 新增 `tests/fixtures/level04/completion.ts`：`buildLoopCompletion()` 用第四关第三轮的参考接法，经正式的 `prepareEvaluation` 生成评测快照，再包成通关快照。模型端点和模型名沿用原来那份真实快照的值（`https://api.deepseek.com`、`deepseek-v4-flash`、无额外选项）。它没有经过真实运行，快照的说明文字里写明了这一点。
- `solvedBuildLoop` 从 `tests/fixtures/level04/application.ts` 挪到同目录的 `solved.ts`，原文件照旧导出。这样生成快照不用加载 `apps/server`。
- 三个测试文件改用这份快照：`packages/levels/tests/session-control.test.ts`（5 个用例）、`tests/integration/level05/frontend.test.ts`（2）、`tests/integration/canvas-onboarding-gate/reward-compatibility.test.ts`（1）。
  - `frontend.test.ts` 里有一处原来写死了真实快照的编号，改成和现场生成的快照比对。
  - 同一个文件的预检查用例加了 `budgetPolicy: SESSION_CURRENT_BUDGET`。原因：原来的真实快照是输出上限提高到 8192 之前留下的，配的是旧预算策略（请求里不写就是旧策略）；现场生成的快照用现行上限，要配现行策略，否则服务端按旧上限 4096 判它超限。
- `apps/web/src/tutorials/catalog/catalog.test.ts`：每页画了哪个组件、哪些端口，改成直接取自图解内容源。另加一个用例，核对 `tutorials.json` 的页面顺序、标题和正文与内容源一致。
- 删除的用例（共 6 个）：
  - `packages/integrations/tests/context-sizing.test.ts` 里重放真实网页提取结果的 1 个（同文件另外 2 个保留）；
  - `packages/integrations/tests/level05-context-sizing.test.ts` 整个文件（只有 1 个用例）；
  - `packages/runtime/tests/continuation.test.ts` 里重放三轮续跑的 1 个（另外 4 个保留）；
  - `tests/integration/level05/real-ledger.test.ts` 里读归档台账的 3 个（另外 10 个保留）。
- `scripts/level05-context-sizing.ts` 现在只被 `scripts/measure-level05-context.ts` 导入，没有测试用它了。脚本本身没动。

#### 验证了什么

Linux 云端机器，Node 24.19.0：

| 检查 | 结果 |
| --- | --- |
| eslint、边界检查 | 通过 |
| 类型检查 | 通过 |
| 构建 | 通过 |
| vitest | 121 个文件：119 通过，1 失败，1 跳过。1199 个用例：1189 通过，2 失败，8 跳过 |

- 用例数的变化：1201 减去删掉的 6 个，加上 `catalog.test.ts` 现在能加载的 4 个（原有 3 个加新增 1 个），得 1199。
- 剩下的 2 个失败都在 `apps/server/tests/real-call-budget.test.ts`：一个要运行 Windows 的 `csc.exe`，一个依赖它启动的进程。在 Windows 上这个文件原来只失败 1 个（硬链接 `node.exe` 报 `EPERM`）。它测的是桌面版本地服务，阶段 5 随 `apps/server` 删除。
- 从现在起，验证标准是"除了这个文件，全部通过"。

#### 没验证什么

- 现场生成的快照和原来那份真实快照是否逐项一致，无从比对：原文件不在仓库里。能确认的只是它通过了通关快照的结构校验，并且第五关五轮的参考接法都能在它上面编译。
- `reward-compatibility.test.ts` 第二个用例只有在设了 `REWARD_COMPATIBILITY_BASELINE` 时才和外部基线比对。没有那份基线，这次没有比对。
- Windows 上没有重跑。
- 端到端测试没跑（没有浏览器）。新装的 browser-use 插件在这台云端机器上也启动不了浏览器：机器上没有 Chrome，它自己下载 Chromium 也被环境拦住。这台机器的网络设置也不允许访问 api.deepseek.com。

### 2026-12-14 · 阶段 1：引擎去 Node 化

阶段 1 的代码做完了。有一处和计划的写法不一样，有一件事在这台机器上做不了，都写在下面。

#### 做了什么

- **摘要、随机编号、字节计数、计时器**。`packages/*/src` 和 `packages/levels/server` 里：
  - `createHash('sha256')` 全部换成 `packages/contracts/src/sha256.ts` 的 `sha256Hex`。参与摘要的内容没有改。这些目录里本来就没有 `createHmac`，签名用的那几处都在 `apps/server`，阶段 3 和阶段 5 处理。
  - `randomUUID` 换成 `crypto.randomUUID()`。
  - `Buffer` 换成 `packages/contracts/src/platform.ts` 的 `utf8Bytes`、`utf8ByteLength`（内部是 `TextEncoder`）。
  - `.unref()` 换成同一个文件里的 `unrefTimer`：有这个方法才调用。
- **共用结构搬进 `contracts`**：
  - `canvas-protocol.ts`：画布接口的请求和响应结构，来自 `apps/server/src/canvas/protocol.ts`。
  - `session-archive.ts`：第五关存档校验结构和交付检查服务接口，来自 `apps/server/src/agent-sessions/`。
  - `registration.ts`：课程登记接口，来自 `apps/server/src/registration.ts`。
  - `apps/server` 里原来的文件改成从 `contracts` 导入再转出，别处不用改。`packages` 不再反过来依赖 `apps/server`。`apps/web/src` 的三个源码文件改从 `@agent-learning/contracts` 导入。
- **fetch 传输层**（`packages/integrations/src/fetch-transport.ts`）：
  - 模型请求禁止跳转；不带 Cookie，不用缓存，不带来源页地址。
  - 响应体边读边数字节，超过上限报 `DOWNLOAD_LIMIT`。
  - 断网、CORS 拒绝、被禁止的跳转都映射成 `NETWORK_INTERRUPTED`；响应体读到一半断了是 `BODY_INTERRUPTED`。没有新增错误码。
  - 地址检查和"密钥只发往绑定的来源"沿用原来的函数（挪到了 `src/transport.ts`）。
- **课程网页库**：
  - 快照和索引的结构、读快照的代码在 `packages/integrations/src/webpage-library.ts`。
  - 课程用到的 5 个网址列在 `packages/levels/src/course-webpages.ts`。
  - 生成脚本 `scripts/build-webpage-library.ts`（`corepack pnpm webpage-library:build`），写到 `apps/web/public/webpage-library/`。提取正文用的还是桌面版那套代码（jsdom + Readability），所以快照内容和桌面版联网读到的一致。
  - `read_webpage` 的适配器（`src/webpage.ts`）不再自己联网，正文来自传进来的"网页来源"。`createHost` 为此多了第四个参数。
  - 库里没有的网址返回 `WEBPAGE_HTTP_ERROR`，属于可恢复的错误，运行不中断。
- **两个正式工厂**：
  - `packages/integrations/src` 的 `createRealIntegrations(credentials, { webpageLibraryUrl })` 现在是浏览器版：fetch 传输层加网页库。
  - 桌面版后端改用 `packages/integrations/node` 的 `createNodeRealIntegrations(credentials, { beforeDispatch })`，行为和原来一样。
  - "这个对象出自正式工厂"的登记处单独放在 `src/real-host.ts`，只有这两个工厂的入口文件可以导入。
- **边界检查**（`scripts/check-boundaries.mjs`，随 `pnpm lint` 运行）现在查三件事：
  - `packages/contracts/src` 只导入 `zod` 和同目录文件（原有）。
  - 浏览器侧代码不能导入 Node 内置模块、只能在 Node 里跑的库（`undici`、`jsdom`、`fastify` 等）和后端代码。范围：`packages/*/src`、`packages/levels/server`、`apps/web/src`（测试和 harness 除外）、`apps/web/phase0`，现在共 201 个文件。
  - `real-host.ts` 只有两个宿主入口在用。
  - ESLint 另加一条：同样的范围里不能用 `Buffer`、`process`、`require` 等 Node 专有的全局对象。
- **阶段 0 验证页面改用正式代码**：`apps/web/phase0/shims/` 和打包时的模块替换、源码改写都删了。页面和自检现在跑的就是引擎本身。
- 各包 README 的"纯网页版迁移"一节按现状改写。

#### 和计划不一样的地方

计划写的是"去掉 DNS、IP 和解压相关代码"，完成标志是"`packages` 不再依赖任何 Node API"。实际做法是把这些代码**挪到 `packages/integrations/node/`**，没有删：

- 原因：桌面版后端（`apps/server`）还在用它；几十个测试和测试用的后端也在用，多数是经由 `packages/integrations/testing`。现在删，这些测试要么一起删，要么大改，而它们要等阶段 5 才随桌面版一起退场。
- 现状：`packages/*/src` 和 `packages/levels/server` 里没有 Node API，边界检查保证以后也进不来。`packages/integrations/node/`、各包的 `tests/`、`testing/`、`scripts/` 仍然用 Node。
- 以后：阶段 5 删桌面版时，`node/` 里只留生成快照要用的部分（`webpage.ts`、`library-build.ts` 和它们用到的传输层）。`undici`、`jsdom`、`@mozilla/readability` 这三个依赖到时变成只有生成脚本在用。

#### 验证了什么

Linux 云端机器，Node 24.19.0：

| 检查 | 结果 |
| --- | --- |
| eslint、边界检查 | 通过 |
| 类型检查 | 通过 |
| 构建 | 通过 |
| vitest | 124 个文件：122 通过，1 失败，1 跳过。1223 个用例：1212 通过，2 失败，9 跳过 |
| `pnpm phase0:verify` | 全部通过。浏览器包 572 KB，外部依赖 0 个 |

- 失败的 2 个还是 `apps/server/tests/real-call-budget.test.ts` 里那两个，原因见上一条记录。
- 用例数的变化：1199 加上新增的 24 个，得 1223。新增的是 `packages/integrations/tests/fetch-transport.test.ts`（15）、`webpage-library.test.ts`（7）、`packages/levels/tests/course-webpages.test.ts`（2，其中 1 个现在跳过，见下）。原有用例一个没删，一个没放宽。
- 第一步（只换摘要、随机编号、字节计数）单独跑过一次全量测试，结果和改之前完全相同。这说明换掉的写法没有改变任何摘要和编号的格式。
- `webpage-library.test.ts` 里有一条对照：同一份 HTML，先按生成脚本的路做成快照再读出来，和桌面版联网读取的结果比，标题、正文、文字块和内容摘要都相同。
- 给边界检查做过反向测试：临时加一个导入 `node:fs/promises`、`undici`、`apps/server` 和 `real-host` 的文件，四处都被报出来。临时文件已删。

#### 没验证什么

- **正式的网页快照还没有生成**。这台云端机器不允许访问 docs.python.org，`webpage-library:build` 一次也没跑过。`apps/web/public/webpage-library/` 这个目录还不存在。
  - 要在能访问 docs.python.org 的机器上运行 `corepack pnpm webpage-library:build`，把生成的 6 个文件提交进仓库。
  - `course-webpages.test.ts` 里检查正式快照的那个用例，目录不存在时跳过；目录一出现它就会运行，要求快照齐全、是真实抓取的、摘要对得上。
  - 阶段 0 验证页面用的仍是 2 份手写的占位快照。
- **真实浏览器里一项也没跑**。fetch 传输层只用假的 `fetch` 测过。阶段 0 的四项检查仍等项目负责人在本地运行；验证页面现在用的是正式代码，到时一并验到。
- **没有调用过真实模型**。DeepSeek 是否允许浏览器直接调用（CORS），要靠阶段 0 的检查 1 确认。
- Windows 上没有重跑。端到端测试没跑（没有浏览器）。

#### 留给后面阶段的事

- 浏览器传输层没有接"发送前登记"（`beforeDispatch`）。桌面版用它记真实调用的费用台账。纯网页版要不要，做本地后端时再定。
- 浏览器里调用 `fetch` 之后就把调用记为"已发出"。浏览器不告诉网页请求是哪一刻真的发出去的，所以断网时也会记成"已发出但未完成"，而桌面版在连不上时记的是"未发出"。判分对这两种状态怎么区别对待，阶段 2 移植判分时要看一眼。
- 模型去读一个库里没有的网址时，运行能走完，但画布判分给的是 `CALL_NOT_COMPLETE`（阶段 0 的自检能看到）。学习者看到的提示该怎么写，阶段 2 一起定。
- 浏览器里的密钥存取（`TransportCredentials` 的浏览器实现）还没有，属于阶段 2 和阶段 4。
- `apps/web/src` 的 harness 和测试还在导入 `apps/server`，清单见 `apps/web/README.md`。

### 2026-12-14 · 阶段 2：本地后端与第 1–4 关

阶段 2 的代码做完了。完成标志里"用测试替身验证"的那一半做到了；"项目负责人用真实 key 跑一遍第一关和第三关"还没做，清单在 [phase2-checklist.md](phase2-checklist.md)。

#### 做了什么

- **本地后端**（`apps/web/src/local-backend/`，说明见该目录的 [README](../../../apps/web/src/local-backend/README.md)）：
  - `backend.ts`：第 1–4 关用到的 24 个接口，报错格式和服务端一样。运行事件以 SSE 格式输出。
  - `canvas-service.ts`：画布服务，从 `apps/server/src/canvas/service.ts` 移植。解锁、练习、正式题、评测、上次通过的方案这些规则没有改。
  - `store.ts`：IndexedDB 存储，对应原来的 SQLite 七张表。规则没有改：同一个运行请求只跑一次、完成记录不能替换、一次运行只判一次、通关要求全部正式题通过。
  - 删掉的防伪：记录签名、读取时的证据摘要复核。这就是本节“读代码时发现、本计划原先没写到的点”第 15 条留下的那个决定：存储层的复核去掉；判分器里对调用内容的摘要核对保留，它查的是记录有没有写坏。
  - 来源保留：页面正式用的接线是 `real`，通关和解锁要求 `real`。测试替身是 `test`，做完算"方案完成"，不算通关。
- **连接与凭据**：
  - key 默认只在页面内存里，刷新就没了。勾选"记住连接"后存进 IndexedDB，明文。
  - 浏览器版桌面桥接接口（`browser-bridge.ts`）：记住的连接、凭据文件导入（两种文件格式和报错码沿用桌面版）、导出（下载 `connection.json`）、关页面前保存。连接控制器没有改接口，只给网页版加了一句导出后的提示。
  - 工作区 ID 合并成一个：本地后端用的就是浏览器本地那个。
- **启动**：
  - `install.ts` 装 fetch 垫片：同源的 `/api/v1` 请求交给本地后端，其余原样放行。
  - 课程和关卡目录直接从 `packages/levels` 读。目录里只列第 1–4 关。
  - 有运行在进行时关页面，浏览器先提示。
- **报错文字**：本地后端里学习者能看到的报错，按[学习体验规范](../learner-experience/standards.md)的术语表重写了（练习、正式题、方案、上次通过的方案、运行记录、连接模型）。诊断码一个没改。`CanvasWorkbench.tsx` 里"此成绩属于原方法"那句也改了。`apps/server` 里的旧文字没动，它随桌面版一起删。
- **运行算失败时显示真正的原因**：一次运行走完了但调用不完整（工具调用失败、回复被截断），按现行规则这次运行算失败。服务端这时一律显示"证据未保存"。本地后端改成显示判分器给的原因。判分器里给"工具调用失败"单独加了一句提示。这就是阶段 1 留下的"读库里没有的网址时提示怎么写"。
- **测试**：新增 4 个测试文件和 1 个共用夹具，共 20 个用例，都把本地后端当作传输层（`apps/web/tests/local-backend-*.test.ts`）。`connection-http.test.ts` 的场景对着本地后端重写了一份；旧文件测的是服务端，留到阶段 5 一起删。
- 文档：根目录 README、`apps/web/README.md` 按现状改写；新增本地后端的 README 和真实 key 检查清单。

#### 和计划不一样的地方

- **默认仍然走服务端，纯网页版要明确选择。** 计划写的是"启动时装上 fetch 垫片"。实际做法：只有 Vite 的 web 模式才装（`corepack pnpm dev:web`，也就是 `vite --mode web`）。
  - 原因：第五关还没搬过来。仓库里有三十多个测试服务和验收脚本在普通浏览器里打开这个页面，它们都要服务端。默认换成本地后端，它们会全部悄悄换路。
  - 现状：`corepack pnpm dev`、`corepack pnpm build`、桌面版、各个测试服务都和以前一样。默认构建里不包含本地后端的代码（构建产物里搜不到它的报错码）。
  - 以后：阶段 5 删服务端时把默认值换过来。
- **路由数**：2.3 节没有逐条列接口。实际实现的是页面在第 1–4 关真正会请求的那些，清单在本地后端的 README 里。其他 `/api/v1` 路径返回 404。

#### 验证了什么

Linux 云端机器，Node 24.19.0：

| 检查 | 结果 |
| --- | --- |
| eslint、边界检查 | 通过。浏览器侧文件从 201 个变成 209 个，都没有导入 Node 模块或后端代码 |
| 类型检查 | 通过 |
| 构建 | 通过。默认构建的脚本 1376 KB；web 模式 1592 KB（压缩后 485 KB），多出来的是本地后端和引擎 |
| vitest | 128 个文件：126 通过，1 失败，1 跳过。1243 个用例：1232 通过，2 失败，9 跳过 |
| `pnpm phase0:verify` | 全部通过 |

- 失败的 2 个还是 `apps/server/tests/real-call-budget.test.ts` 里那两个。
- 用例数：1223 加上新增的 20 个，得 1243。原有用例一个没删，一个没放宽。
- 新测试覆盖的事：
  - 用测试替身把第 1–4 关从练习做到通关，逐关解锁。
  - 用页面正式的接线（来源 `real`）再做一遍，模型和网页库由假的 `fetch` 回答：四关都算通关；key 只随模型请求发出，不带 Cookie；读网页库的请求不带 key；运行记录和会话信息里搜不到 key。
  - 模型去读库里没有的网址：运行算失败，提示说的是工具调用没成功，没有为这个网址联网。
  - 接口：响应结构能被页面现有的客户端解析；报错格式；同一个运行请求重发不会重跑；事件流能从中间续读；取消；有运行在进行时不能换连接。
  - 刷新页面（同一个存储，新的后端）：运行记录和解锁还在，key 和会话不在。上次没跑完的运行标成"已中断"，不重跑；另一个标签页还开着时不动它。
  - 运行记录太大存不下时算失败，不留半截记录。浏览器存储打不开时给出能看懂的报错。
  - 连接控制器接上本地后端和浏览器版桥接：记住连接、刷新后自动恢复、凭据文件导出再导入、两种文件格式、导入确认只能用一次。
  - fetch 垫片：只拦同源的 `/api/v1`，别的站点上同名的路径不拦；卸掉后恢复原样。关页面前的提示只在有运行时出现。
- 启动方式实际看过：分别用 web 模式和默认模式启动 Vite，读它给出的 `main.tsx`，web 模式里是 `local`，默认模式里是 `server`；本地后端的 8 个源码文件 Vite 都能正常给出。web 模式的构建能完成。看完后进程都停了。

#### 没验证什么

- **没有在真实浏览器里打开过。** 页面能不能真的走完第 1–4 关，只有测试替身的证据。下面这些只能在真实浏览器里确认，都写进了[检查清单](phase2-checklist.md)：
  - 文件选择框和下载（测试里用的是假的）；
  - 关页面前的提示；
  - IndexedDB 在真实浏览器里的表现，包括存储空间不够；
  - 用 Web Locks 判断"另一个标签页还开着"（测试里用的是替身）。
- **没有调用过真实模型。** 完成标志里的"用真实 key 跑一遍第一关和第三关"要项目负责人做。
- **课程网页库还没有生成**（阶段 1 留下的事）。没有它，只开 Vite 时第三、四关的工具调用会失败。
- Windows 上没有重跑。端到端测试没跑（没有浏览器）。

#### 已知的缺口

- 用本地后端时，第四关通关后的"进入下一关"按钮点了没有反应。第五关在阶段 3 搬进来。
- 界面里还有几句提到桌面应用和课程服务的话（"重新连接课程服务""请重新打开应用"），只在出错时出现。教学页里"加密保存在这台电脑"的说明也还没改。
- 同时开两个标签页：每个标签页各有自己的会话和 key，"同一时间只跑一次"只在一个标签页内成立。
- 凭据文件导出后，页面不知道用户有没有取消保存，总是显示"已交给浏览器下载"。
- 桌面版导出凭据文件后，不管成没成功都显示"已取消导出"（`connection-controller.ts` 原来就是这样写的）。桌面版不再更新，这次没有动。
- "运行设置"里的说明文字和实际不符（同一份清单的第 11 条），这次没有改，因为完成标志要求体验和现在一致。

#### 阶段 1 留下的三件事，结论

- **断网时调用记成"已发出但未完成"**：判分不区分"未发出"和"已发出但未完成"，只要调用不是"完成"就判"无法判定"，所以不用改。区别只在于这次调用会算进本次运行的模型调用次数。
- **读库里没有的网址时的提示**：见上面"运行算失败时显示真正的原因"。
- **发送前登记（`beforeDispatch`）**：纯网页版不接。它是桌面版真实验收用来记费用台账的。

#### 下一步

1. 项目负责人按[检查清单](phase2-checklist.md)用真实 key 跑第一关和第三关。先要生成课程网页库。
2. **阶段 3 开工前**，请项目负责人决定[待决定的事项](open-questions.md)第 2 条：第五关刷新页面的行为。在那之前不改第五关的教学页（`l5-recovery`、`l5-queue-paused`）和"连接代次 2"那条断言。
3. 阶段 2 的提交在阶段 1 的 PR 合并之后再推送、再提 PR。

### 2026-12-14 · 在 Windows 上补做真实浏览器、真实网页、真实模型的验证

这次只做验证，课程和引擎的代码一行没改，只改了阶段 0 验证页面里 4b 的题目。在项目负责人的 Windows 11 电脑上做，分支 `browser-verification`，从 `browser-only`（`e8e2651`，已含阶段 1、2）切出。key 由项目负责人自己在页面里输入。

**结论**：DeepSeek 允许浏览器直接调用，纯网页版最大的前提成立。阶段 0 的四项在真实浏览器里全部通过，**阶段 0 完成**。第一、二、三关用真实模型通关。

#### 做了什么

- 生成了正式的课程网页库：`apps/web/public/webpage-library/`，5 份快照加 `index.json`，抓取时间 2026-12-14 15:27 UTC。
- 加长了阶段 0 检查 4b 的题目（`apps/web/phase0/checks.ts`）：从数到 400 改成数到 2000，这项检查的输出上限从 2048 调到 8192 token。判定规则没有改。
- 保存了项目负责人在 Edge 里“复制全部结果”的原文：
  - [phase0-result-2026-12-14.json](phase0-result-2026-12-14.json)：第一次，4a 和 4b 没有测到后台。
  - [phase0-result-2026-12-14-rerun.json](phase0-result-2026-12-14-rerun.json)：改完 4b 后重跑，四项全部通过。

#### 基线（Windows 11，Node 24.19.0，pnpm 11.19.0）

| 检查 | 结果 |
| --- | --- |
| eslint、边界检查 | 通过 |
| 类型检查 | 通过 |
| 构建 | 通过 |
| `pnpm phase0:verify` | 全部通过 |
| vitest | 128 个文件：126 通过，1 失败，1 跳过。1243 个用例：1234 通过，1 失败，8 跳过 |

- 唯一的失败在 `apps/server/tests/real-call-budget.test.ts`：把 `node.exe` 硬链接到临时目录时报 `EPERM`。和换电脑那次的 Windows 基线是同一个用例、同一个原因。所以这个文件在 Windows 上也有 1 个用例不过，不只是非 Windows。
- 生成快照之前是 1233 通过、9 跳过。多通过的 1 个是 `course-webpages.test.ts` 里检查正式快照的用例，它现在会运行了。

#### 网页快照检查了什么

- 5 份都是真实抓取（`source: live`），没有跳转，没有乱码，摘要对得上。
- 题目要用到的事实在正文里都找得到：`17 // 3` 和 `17 % 3`、`elif` 可以有多个且 `else` 可省略、`0.1 + 0.1 + 0.1 == 0.3` 为 `False`、`math.isclose`、`null` 对应 `None`、venv 默认隔离且不必激活。
- `library/json.html` 的函数签名和表格被拆成很多小段（473 个段落）。内容没有丢，但读起来零碎。

#### 阶段 0 四项（Edge 159，真实 key）

| 检查 | 结果 | 说明 |
| --- | --- | --- |
| 1 真实模型流式调用加一次工具调用 | 通过 | HTTP 200，判分 success；两次都通过 |
| 2 SHA-256 对照 | 通过 | 311 组，0 组不一致 |
| 3 第三关参考方案（脚本模型） | 通过 | 用的是页面自带的占位快照 |
| 4a 后台标签页，本机慢速流 | 通过（重跑后） | 后台期间 42 个分片、约 17 秒，最长停顿 415 毫秒 |
| 4b 后台标签页，真实模型 | 通过（加长题目后） | 后台期间 427 个分片、约 7 秒，最长停顿 83 毫秒 |

- **第一次 4a 没有测到后台**：流收完了，但页面一直处于可见状态。要切到同一个浏览器窗口里的别的标签页才算后台，切到别的程序窗口通常不算。
- **第一次 4b 不可能通过**：判定要求后台累计 5 秒以上，而 `deepseek-flash` 从 1 数到 400 只用了 1.7 秒（799 个输出 token），写满原来的 2048 token 也只要约 4.4 秒。经项目负责人同意加长题目，重跑用了约 9 秒（5000 个输出 token）。
- 后台只测到十几秒。运行时间更长、页面在后台待几分钟以上的情况没有测。

#### 阶段 2 清单

在 Claude 桌面应用的内置浏览器（Chromium 156）里做，`corepack pnpm dev:web`，真实 key。清单见 [phase2-checklist.md](phase2-checklist.md)。

| 清单项 | 结果 |
| --- | --- |
| 一、页面能打开 | 通过。没有发往 3000 端口的请求，第 2–4 关锁着 |
| 二、第一关 | 通过。练习和 2 道正式题都通过，第二关解锁；3 次模型请求都直接发往 `api.deepseek.com` |
| 二、运行中离开页面的提示 | 部分确认。运行中页面会拦截离开，空闲时不拦；内置浏览器不弹对话框，没看到真实的弹窗 |
| 二、刷新后进度和画布还在 | 通过 |
| 二、不勾“记住连接”，刷新后变回未连接 | 没做。填 key 时勾了“记住连接” |
| 三、勾“记住连接”，刷新后自动恢复 | 通过 |
| 三、导出、删除、导入凭据文件 | 没做。导出会把明文 key 写进文件，这次约定不这样做 |
| 四、第三关 | 通过。先用真实模型通过了第二关（4 轮练习、3 道正式题）；第三关练习和 2 道正式题都通过，第四关解锁。网页从本站 `webpage-library/` 读取，没有访问 docs.python.org |
| 五、停止运行、重新运行 | 通过。停止后提示“本次不计成绩，已通过题目保留”，可以重新运行 |
| 五、运行中断网、同时开两个标签页、第四关的“进入下一关” | 没做（清单里不算通过条件） |

全程浏览器控制台没有报错。

#### 发现的问题：长回复会超过接收上限（没有改）

- 一次模型调用最多接收 2 MiB（`maxDownloadBytes`、`maxDecodedBytes`），数的是流式回复的原始字节，不是正文长度。
- 实测 DeepSeek 的流式回复每个 token 约 287 字节，所以写到大约 7300 个 token，运行就会以 `DOWNLOAD_LIMIT`（“网络实体超过公开下载上限”）失败。而“单次回复上限”默认是 8192 token，也就是还没到上限就会失败。
- 怎么确认的：用假的 `fetch` 按真实大小返回 8192 个 token，运行以 `DOWNLOAD_LIMIT` 失败；5000 个 token（1.44 MB）正常完成，真实模型也验证了这一点。没有用真实模型触发过这个失败。
- 前四关的回复都很短，平时碰不到。后面回复更长的关卡会碰到。上限数值参与方案身份（`methodHash`），调整前要先由项目负责人决定。

#### 顺手看到的小问题（没有改）

- “本轮详情”里较长的网址会超出面板右边缘（LLM Call 和 Tool Use 都有）。
- 第三关的“运行结果”里，读到的网页默认折叠成 `result`，要逐层展开。`docs/levels/03-call-tools.md` 写的是“运行结果里是读到的网页标题和正文”。
- 清单里写的“取消”，页面上的按钮叫“停止”。
- 每次填 key 并勾“记住连接”保存，都会新增一条保存的连接，旧的不会清理，列表里只能看到编号。这次同一个服务留下了 3 条。

#### 没验证什么

- 上面标“没做”和“部分确认”的清单项。
- Chrome、Firefox、Safari 没有试。这台电脑上没有找到 Chrome。
- 第四关没有用真实模型跑。它会用到另外 3 份快照（controlflow、json、venv），这 3 份只检查了内容。
- 端到端测试没跑。

#### 下一步

1. 阶段 0 已完成，`apps/web/phase0/` 按它的 README 可以删掉。这次先留着，等项目负责人决定。
2. 请项目负责人决定接收上限要不要调高，见上面“发现的问题”。
3. 阶段 2 完成标志里的“用真实 key 跑一遍第一关和第三关”已做到。凭据文件的导出和导入，由项目负责人决定要不要自己试一遍。
4. 阶段 3 开工前，仍要先决定[待决定的事项](open-questions.md)第 2 条。

### 2026-12-14 · 放宽接收模型回复的上限

处理上一条记录里“长回复会超过接收上限”的问题。项目负责人选的做法：只放宽接收模型回复这一处，不动运行上限里的数值。

#### 做了什么

- `packages/integrations/src/model.ts`：模型请求的接收上限固定为 4 MiB（`MODEL_STREAM_BYTES`），不再用运行上限里的 `maxDownloadBytes`、`maxDecodedBytes`。
- 读取网页的上限没有变，仍是 2 MiB。“运行设置”里显示的“读取的网页大小”也仍然是对的。
- 桌面版和网页版共用这个文件，两边都生效。
- 更新了 `packages/integrations/README.md`，并改掉三份 README 里“正式快照还没有生成”的旧说法。

#### 为什么不直接改运行上限

那两个数值会写进每次运行的记录，也进入方案身份（`methodHash`）。读旧记录时要求和现在的规则完全一致（`canvasPolicyForLimits`），直接改成 4 MiB，以前通过的方案会报“运行上限不符合这一关现在的规则”，不能恢复，正式题的通过数也会从零算起。

#### 验证了什么

Windows 11，Node 24.19.0：

| 检查 | 结果 |
| --- | --- |
| eslint、边界检查、类型检查、构建、`pnpm phase0:verify` | 通过 |
| vitest | 128 个文件：126 通过，1 失败，1 跳过。1246 个用例：1237 通过，1 失败，8 跳过 |

- 失败的还是 `real-call-budget.test.ts` 的 `EPERM`。用例数比上一条多 3 个，都是这次新增的：
  - 写满 8192 个 token 的回复能完整收下；
  - 超过 4 MiB 的回复仍以 `DOWNLOAD_LIMIT` 停下；
  - 网页版整条路：长回复能跑完、存下、评测通过，记录里保存的上限仍是 2 MiB。
- 这 3 个用例在改代码之前都失败，原因是“网络实体超过公开下载上限”。
- **真实模型**（内置浏览器，`deepseek-flash`）：第一关练习让它从 1 数到 3000，输出 8000 个 token，按每个 token 287 字节估算约 2.2 MiB，超过原来的上限。15 秒跑完，3000 行一行不缺，评测通过。
- **旧记录**：改动前通过的第一关方案能恢复，成绩仍是 2/2。

#### 没验证什么

- 只用 DeepSeek 试过。别的模型服务每个分片可能更大，写满 8192 个 token 时会不会超过 4 MiB 不知道。
- 桌面版没有实际运行，只有测试覆盖。

### 2026-12-15 · 阶段 3：第五关搬进浏览器

阶段 3 的代码做完了。完成标志里只做到一半：

- "第五关五轮教学和 A/B 交付都能完成"：用测试替身验证了，没有在真实浏览器里试过。
- "端到端测试通过"：**没做**。端到端测试没有改成网页版，原因见"和计划不一样的地方"。
- "用真实 key 走一遍"：要项目负责人做，清单在 [phase3-checklist.md](phase3-checklist.md)。

开工前的状态：`main` 在 `8ea6508`（PR #7）。`browser-verification` 已经通过 PR #6 合并，接收上限 4 MiB 已经通过 PR #7 合并。`browser-only` 从 `main` 的这个提交接着做。

#### 做了什么

- **第五关的本地后端**（`apps/web/src/local-backend/session-*.ts`，说明见该目录的 [README](../../../apps/web/src/local-backend/README.md)）：
  - `session-coordinator.ts`：调度，从 `apps/server/src/agent-sessions/coordinator.ts` 移植。会话、输入、启动、停止、补充、排队续跑、存盘确认、存档恢复的规则没有改。
  - `session-evidence.ts`：运行记录的信封。结构不变，不签名：`algorithm` 写 `none`，`keyId` 写 `unsigned`，原来放签名的字段放信封内容的 SHA-256。`packages/contracts/src/session.ts` 的信封算法因此多了一个取值 `none`。
  - `session-submissions.ts`：A/B 交付检查的入口。检查规则在 `packages/evaluation`，没有改。
  - `session-routes.ts`：30 个接口，路径和结构同服务端。
  - `session-service.ts`：把上面几样装到一起，加上预检（可信编译）和页面看运行过程用的报告、事件、调用内容。
  - `backend.ts`：课程目录列第 1–5 关；第五关有运行时不能开画布的运行、不能换连接；`GET /runs/:runId`、`/runs/:runId/events`、`/content/:contentId` 也能查第五关的运行。
- **刷新就是结束**（9.10 节）：
  - 新页面的 `SessionController` 发现后端不认识本地记着的那次运行，就把它记为"中断"。运行记录留着，状态 `interrupted`，补上结束时间。不重发。
  - 已读取的输入保持"已读取"，排队的输入暂停，要手动继续。
  - 这一步在恢复存档之前做，所以后端里的存档和浏览器里存的是同一份。
- **两个标签页**（`apps/web/src/workspace/session-presence.ts`，用 Web Locks）：一个标签页在运行时，另一个显示"另一个标签页正在运行"，不能开始运行、发输入、停止、评测。对方运行结束或关掉后自动跟上；对方是直接关掉的，就把那次运行记为中断。
- **界面文字**（`apps/web/src/levels/session/refresh-copy.ts`）：网页版里，顶栏按钮叫"刷新会话状态"，不再显示"连接代次"，恢复过程的几步说明换成不提"连接"的说法。默认模式的文字没有动。
- **教学页**：`l5-recovery` 改成讲停止和刷新页面，标题"停止和刷新页面"；所在主题改名"停止、中断与评测作品"。`l5-queue-paused` 原文和新行为一致，没有改。
  - 源文件 `scripts/tutorials/topics-content.mjs`、目录 `tutorials.json`、4 张图解（`l5-recovery-{0,1,2,poster}.svg`）、`media-manifest.json` 都改了。
  - 图解和清单是手工改的：生成脚本要用 Chromium，清单脚本要读 `docs/work-products/learner-experience/media/playback-evidence.json`，这台机器上两样都没有。手工改的内容按脚本的规则算（字节数、SHA-256、目录摘要、总字节数）。
- **测试**：新增 3 个测试文件和 1 个共用夹具，共 23 个用例（`apps/web/tests/local-backend-session*.test.ts`、`session-presence.test.ts`）。页面这一侧用的是正式的 `SessionController`、`IndexedSessionStore`、`HttpSessionApiClient`。
- **文档**：9.10 节、[待决定的事项](open-questions.md)、[第五关说明](../../levels/05-session-and-control.md)、本地后端 README、根目录 README、`apps/web/README.md`、`tests/README.md`、`docs/README.md` 按现状改写；新增真实 key 检查清单。

#### 和计划不一样的地方

- **端到端测试没有改成网页版。** 计划写的是"改成静态页面加 Playwright 拦截模型请求"。这台云端机器没有浏览器，也下载不了，改了没法运行，所以没有动。现有的端到端测试仍然对着 Node 后端（默认模式），那一套的界面文字没有变，照理不受影响，但这次也没有跑。要点写进了检查清单第七节。
- **"删除心跳"做成了"心跳不再判断线"。** 心跳接口还在，只刷新租约时间。页面的控制器两种模式共用，仍然会发心跳；接口删掉要连控制器一起改，留到阶段 6。
- **"恢复时直接接受本地存档"做成了"按原协议上传，不验签名"。** 恢复存档的上传协议（含分块）原样保留，后端只做自洽检查（所属会话、来源、摘要、上下级记录对得上）。依据是第 7 节的风险对策：阶段 3 保留原有协议，阶段 6 再合并。"先存盘再确认"的握手和 30 秒超时、重连接口也因此保留。
- **页面的控制器改了，但只在网页版生效。** `SessionController` 和第五关的界面两种模式共用。新行为挂在一个只有网页版才传入的选项上（`presence`），界面文字按模式取。默认模式的行为和文字不变。
- **教学页是例外**：教学页只有一份，桌面版里这一页讲的也是网页版的行为（见 9.10 节最后一条）。

#### 验证了什么

Linux 云端机器，Node 24.19.0，全部在最终的代码上重跑：

| 检查 | 结果 |
| --- | --- |
| eslint、边界检查 | 通过。浏览器侧文件从 209 个变成 216 个，都没有导入 Node 模块或后端代码 |
| 类型检查 | 通过 |
| 构建 | 通过。默认构建的脚本 1379 KB；web 模式 1654 KB（压缩后 503 KB） |
| vitest | 131 个文件：129 通过，1 失败，1 跳过。1269 个用例：1259 通过，2 失败，8 跳过 |
| `pnpm phase0:verify` | 全部通过 |

- 失败的 2 个还是 `apps/server/tests/real-call-budget.test.ts` 里那两个。
- 用例数：改之前在同一台机器上是 1246 个（1236 通过，2 失败，8 跳过），加上新增的 23 个，得 1269。原有用例一个没删，一个没放宽。改了断言的只有两个用例：它们原来断言"目录里只有 4 关、第五关查不到"，第五关接通后改成 5 关，"查不到"换成用一个不存在的关卡来测。
- 默认构建里搜不到本地后端第五关的代码（`unsigned`）；web 模式的构建里搜不到"恢复连接与已保存会话"。
- 新测试覆盖的事（模型和网页都是测试替身）：
  - 五轮练习的参考方案都能通过预检并跑完。
  - 一次完整运行：记录带不签名的信封，页面存下来的和后端的一致。
  - 运行详情：报告、事件流、调用内容都能通过页面现有的客户端读到；不认识的运行返回 `RUN_EXPIRED`。
  - 运行期间工作区锁定；停止；排队的下一任务自动续跑和上限；运行中补充。
  - A/B 交付：通过；不通过后修改再交付；来源不是 `real` 时不算。
  - 运行中刷新：那次运行记为中断并留有记录，后端存档和本地一致，没有重发模型请求，排队的任务暂停，手动继续后能跑完；再刷新一次，两份记录都在。
  - 空闲时刷新；刚点启动还没开始就刷新。
  - 两个标签页：一个运行时另一个等待并自动跟上；运行的那个被关掉，另一个把运行记为中断。
  - Web Locks 那一层：用按规范行为写的替身。

#### 没验证什么

- **没有在真实浏览器里打开过第五关。** 页面能不能真的走完五轮练习和 A/B 交付，只有测试替身的证据。
- **没有调用过真实模型。**
- **端到端测试没跑，也没改。**
- Web Locks、关页面前的提示、IndexedDB 在真实浏览器里的表现，只有替身的证据。
- 教学页的图解是手工改的文字，没有在浏览器里看过排版；新文字比原来略长。
- 带 `HMAC-SHA256` 的旧信封（桌面版留下的存档）在网页版里恢复，没有专门的测试。网页版和桌面版的数据本来不互通。
- Windows 上没有重跑。

#### 已知的缺口

- 两个标签页都空闲时各自改第五关的会话，另一边要点"刷新会话状态"才看得到。
- 第五关的运行详情（事件、调用内容）只在页面开着期间查得到。刷新后页面读的是已保存的运行记录。
- 界面里出错时才出现的几句话还提到"连接""课程服务"，阶段 5 一起清理。
- 网页版的构建里还带着默认模式的文字（比如"连接代次"），只是不显示。阶段 5 删默认模式时一起去掉。

#### 下一步

1. 项目负责人按[检查清单](phase3-checklist.md)用真实 key 走一遍第五关。第五关要先通过第四关，第四关还没有用真实模型跑过。
2. 端到端测试改成网页版：要在有浏览器的机器上做。做完阶段 3 的完成标志才算齐。
3. 阶段 4：体验模式。

### 2026-12-15 · 阶段 4：体验模式

阶段 4 的代码做完了。完成标志"没有 key 也能完整看完第 1–5 关的演示，而且不影响通关进度"只有测试的证据，没有在真实浏览器里看过。

开工前的状态：`browser-only` 在 `0ce7082`（阶段 3）。阶段 4 做的时候 PR #8（阶段 3）还在等审阅，所以先只在本地提交；做完时 PR #8 已经合并，`main` 在 `fc5a4f4`，内容和 `0ce7082` 一样，阶段 4 的提交接在它后面。

#### 做了什么

做法的取舍记在 9.11 节。那是默认做法，项目负责人还没有逐条确认。

- **回放适配器**（`packages/integrations/src/replay.ts`）：`createReplayIntegrations()` 建一个来源为 `test` 的宿主。模型请求不出网，由脚本给回复，再变成和真实模型服务一样的流式响应：文字分成小段（给人看时每段最多 3 个字，准备演示工作区时不放慢），工具调用先给名字再分段给参数。请求被取消时停下。认不出的请求回一句固定的说明。
- **回放脚本**（`apps/web/src/demo/script.ts`）：第 1–5 关里模型说的每一句话，手写。知识卡片里的数字和真假值按课程网页库里的 Python 文档页面写。
- **参考方案**（`apps/web/src/demo/graphs.ts`）：五关的画布图，加上第二关各轮练习的图。
- **准备演示工作区**（`apps/web/src/demo/director.ts`）：用参考方案把第 1–4 关的练习和正式题各跑一遍并评测，共 18 次运行；把参考方案写成演示的草稿，停在第一道正式题；把五关的入场教学标成读过；绑一个占位连接。已经通过的不重跑，看演示的人改过的草稿不覆盖。工作区来源不是 `test` 时拒绝准备，一次模型请求都不发。
- **演示外壳**（`apps/web/src/demo/start.tsx`、`entry.ts`，`main.tsx` 里按地址分流）：地址带 `?demo` 时，装上带回放的本地后端和演示自己的五处存储，显示"正在准备演示（n/18）…"，准备好以后渲染平时的 `WorkspaceApp`。准备失败时显示"演示没有准备好"，有"再试一次"和"退出演示"。
- **界面入口**：
  - 连接面板"API key"旁边和课程导航里："没有 API key？先看演示"。
  - 每关顶栏："看演示"，打开演示里的同一关；演示里这个位置是"退出演示"。
  - 演示里顶部有一条说明：这是演示，回复是事先写好的，成绩不算数、不解锁。
- **第五关在演示里**（`SessionWorkspace.tsx`）：输入框预先填好示例文字；"自动帮我发送"默认打开；"进入第 N 轮"直接换成那一轮的参考接线。
- **顺带改的**：`CanvasWorkspaceStore` 的数据库名可以传入（默认值不变）；`WorkspaceApp` 可以接收外面传入的草稿库，"上次看到哪一关"的记录在演示里用另一个名字。
- **文档**：9.11 节、[检查清单](phase4-checklist.md)、根目录 README、`apps/web/README.md`（新增"演示"一节）、本地后端 README、`packages/integrations/README.md`、`tests/README.md`。

#### 和计划不一样的地方

- **回放按请求内容找回复，不是"按调用顺序返回录好的回复"。** 原因：看演示的人可以改方案、换题目、重复运行，按顺序放会错位。按内容找，方案连对了回复就对得上，把线拆掉回复也会跟着缺东西。
- **没有端到端用例。** 计划第 6 节写"每关的演示回放都要有一条端到端用例"。这台云端机器没有浏览器，写了没法运行。现在每关的回放有 vitest 用例，页面有 jsdom 里的页面级测试。
- **"首页"的入口放在了连接面板和课程导航里。** 这个应用没有单独的首页，打开就是关卡页面。没有 key 的人会停在连接面板，所以链接放在那里。
- **第 1–4 关没有做成自动播放。** 看演示的人自己点"运行"和"评测"。
- **演示只在网页版里有。** 默认模式（Node 后端）没有入口。

#### 验证了什么

Linux 云端机器，Node 24.19.0，全部在最终的代码上重跑：

| 检查 | 结果 |
| --- | --- |
| eslint、边界检查 | 通过。浏览器侧文件从 216 个变成 222 个，都没有导入 Node 模块或后端代码 |
| 类型检查 | 通过 |
| 构建 | 通过。默认构建的脚本 1384 KB；web 模式 1681 KB（压缩后 513 KB） |
| vitest | 136 个文件：134 通过，1 失败，1 跳过。1286 个用例：1276 通过，2 失败，8 跳过 |
| `pnpm phase0:verify` | 全部通过 |

- 失败的 2 个还是 `apps/server/tests/real-call-budget.test.ts` 里那两个。
- 用例数：阶段 3 是 1269 个，加上新增的 17 个，得 1286。原有用例一个没删，一个没改。
- 默认构建里搜不到回放脚本的文字；web 模式的构建里有。"先看演示"这几个字两种构建里都有，因为入口写在共用的组件里，默认模式下不显示。
- 改动和新文件里没有搜到像 key 的字符串。
- 新测试覆盖的事（网页用的是磁盘上的课程网页库，模型是回放）：
  - 回放适配器：文字分小段流出、拼起来等于脚本的原文；工具调用的分帧和不重复的编号；认不出的请求给固定说明；中途取消和已取消的请求。
  - 第 1–4 关：18 次运行全部完成并评测成功，来源是 `test`；每道正式题发给模型的每个请求，脚本都认得。
  - 再准备一次：0 次运行；改过的草稿保留；草稿是参考方案、停在第一道正式题、节点都有位置；五关的教学标成读过；占位连接只存一次。
  - 工作区来源不是 `test`：拒绝准备，0 次模型请求。
  - 第五关：手写的练习卷和自测卷通过正式的作品检查；五轮练习走完，A、B 交付通过。
  - 页面（jsdom）：不填 key 打开 `?demo`，先看到准备进度，再看到第一关和"这是演示"的说明，没有弹出教学；点"运行"看到回放的回复，点"评测本次结果"显示"本题通过"和"本关完成（测试）"。
  - 页面：`?demo=session-control` 直接打开第五关；建 A、B 会话，输入框里有示例文字，"进入第 2 轮"后接线是参考接线，开始运行能跑出结果。
  - 页面：学习页面上有"看演示"和"没有 API key？先看演示"，地址对；没有演示说明条。
  - 分开存：演示跑完以后，学习者的四个数据库一个都没有被打开，"上次看到哪一关"的记录没有被改。

#### 没验证什么

- **没有在真实浏览器里打开过演示。** 页面的样子、说明条和链接的排版、逐字输出的速度、进出演示时页面重新加载的过程，都没有人看过。清单在 [phase4-checklist.md](phase4-checklist.md)，不需要 key。
- **没有端到端用例**（见上）。
- 页面级测试只让第五关走到第 2 轮。第 3–5 轮和 A/B 交付在演示里走的是同一套代码，回放这一层有用例走完了五轮，但没有在页面上点过。
- 第二到四关在页面上只验证了"能打开"（靠准备阶段解锁），没有在页面上点运行。它们的回放在接口这一层跑通了。
- "把线拆掉，回复跟着缺东西"只照着脚本推过，没有测试。
- 浏览器不让存数据时（隐私模式等）"演示没有准备好"那个页面，没有测试。
- 有运行在进行时点"看演示"会弹离开提示，这是照阶段 2 的行为推的，没有测试。
- 演示和学习页面共用一条 localStorage 记录（`agent-learning-platform-session-v1`，平台会话的历史）。每次加载页面后端都是新的，照理没有影响，没有专门测试。
- Windows 上没有重跑。

#### 已知的缺口

- 没有勾选"记住连接"的学习者，看完演示回来要重新填 key（9.11 节）。
- 演示的数据没有"重置"按钮。想从头看，要在浏览器里手动删掉 `agent-learning-demo-` 开头的数据库。
- 回放脚本只认课程里现有的题目和示例文字。题目改了，脚本要跟着改，`demo-levels.test.ts` 会在脚本认不出请求时失败。
- 网页版的包大了 27 KB（压缩后 10 KB），演示的代码和学习页面打在一起，没有拆成单独的包。

#### 下一步

1. 项目负责人按[检查清单](phase4-checklist.md)在真实浏览器里看一遍演示，并定下[待决定的事项](open-questions.md)第 3 条。
2. 演示和第五关的端到端用例：要在有浏览器的机器上做。
3. 阶段 5：清理与本地发布 0.5.0。阶段 5 会删掉 `apps/server` 和桌面外壳（9.4 节），动手前第 1–5 关最好先在真实浏览器里确认过。

### 2026-12-15 · 阶段 5：清理与本地发布 0.5.0

阶段 5 做完了。在项目负责人的 Windows 11 电脑上做，分支 `browser-only-stage-5`，从 `browser-only`（`644c559`，阶段 4）切出。开工时阶段 4 的 PR #9 还在等审阅，所以没有推到 `browser-only`，免得两个阶段混在一个 PR 里。

#### 做了什么

- **删除**：`apps/server`、桌面启动器和打包脚本、`server-bundle.mjs`、历史验收脚本、阶段 0 验证页面、没有被挂载的旧界面，以及客户端里没人调用的方法。仓库从 1031 个文件降到约 680 个。
- **依赖**：去掉 `fastify`、`@fastify/cookie`、`@fastify/static`、`undici`。`jsdom` 和 `@mozilla/readability` 改为开发依赖，只有生成网页库和测试在用。没有新增依赖。
- **脚本**：`dev`、`build`、`preview` 都只是 Vite。两种后端的开关（`--mode web`、`dev:web`）没有了，默认就是网页版。`corepack pnpm check` 原来在没装全局 pnpm 的电脑上跑不起来，也改好了。
- **安全**：两条 CSP。构建时写进页面的一条管脚本、样式、图片、录像；页面启动时再加一条管能连哪些地址。自己填的地址怎么放行，见 9.12。
- **测试用的传输层换成了正式那一份**：原来测试经过 Node 的 DNS、固定 IP 和解压那一套，现在只把 `fetch` 换成假线路。生成网页库的脚本也改用它，重新抓了一遍，5 份快照的正文和摘要与仓库里的完全一致，所以没有更新文件。
- **服务端的测试没有一删了之**：规则还在用的，移到页面里的本地后端上跑，包括画布服务的规则、恢复上次通过的方案、连接沿用、第五关的调度、预检、交付和控制器联调。删掉的是只有服务端才有的东西：签名、Cookie、来源校验、限速、断线宽限、SQLite、DNS 和固定 IP、费用台账、旧的 `/evaluations` 接口。
- **端到端测试**：改成对构建后的静态页面运行，用 Playwright 拦截模型请求。补上了阶段 3、4 欠的：第五关学习流程，每一关的演示。见 [tests/README.md](../../../tests/README.md)。
- **文案**：连接面板、报错、教学页里关于桌面应用、课程服务、"加密保存在这台电脑"的说法都改了。课程目录里第 6–11 关的旧顺序和"独立导出"也改了。
- **教学录像**：重录了受影响的 4 段。录制流程改成直接对开发服务器录，不再需要 Python；核对记录放进仓库，重建清单不再缺文件。"读代码时发现"第 22、23 条说的问题都解决了。
- **文档**：新写了[架构说明](../../architecture.md)；README 全部按现状改写。

#### 顺手修的

- 换成自己的模型服务时，默认带的"思考模式"参数会让运行被拒绝。现在换地址时自动去掉它。
- 第五关开两个标签页，等待的那一个"新建会话"和"停止"还能点。现在都不能点。

#### 和计划不一样的地方

- **`ipaddr.js` 没有删。** 计划把它算作只服务于服务端的依赖，实际上页面检查服务地址也在用它。
- **自己填的地址要重新加载页面才能放行**，见 9.12。
- `packages/integrations/node/` 还在，只剩生成网页库用的两个文件。

#### 验证了什么

Windows 11，Node 24.19.0，pnpm 11.19.0，Edge 159，都在最终的代码上：

| 检查 | 结果 |
| --- | --- |
| eslint、边界检查、类型检查 | 通过 |
| 构建 | 通过。脚本 1673 KB，压缩后 511 KB |
| vitest | 118 个文件、1016 个用例，全部通过，没有跳过。阶段 4 是 136 个文件、1286 个用例，少的是上面说的服务端专有测试和依赖外部基线、一直跳过的用例 |
| 端到端 | 12 条全部通过，约 3 分钟 |

- 端到端覆盖的事：第一关从空画布做到通关；前四关依次解锁；刷新后保留什么；key 不在任何一个数据库里；记住和删除连接；自己填的地址放行之前连不上（直接调用 `fetch` 也被浏览器拦下）；第五关五轮用键盘接线、A/B 交付通过、改坏、重做；运行中刷新；两个标签页；每一关的演示。每条都核对没有页面报错、没有被 CSP 拦下的内容、没有多余的外部请求。
- 8 段录像都在真实的教学播放器里放完一整遍。
- 两个验证过的模型服务都允许网页直接调用：用不带 key 的预检请求查过。

#### 没验证什么

- **没有调用过真实模型。** 第四、五关仍等项目负责人用真实 key 走一遍（[清单](phase3-checklist.md)）。
- **Command Code 只查过跨域预检**，没有在网页版里真的用过。
- Chrome、Firefox、Safari 没有试，Linux 和 macOS 没有跑。
- 凭据文件的导出和导入只有单元测试，没有在真实浏览器里点过。
- 没有部署到真实的网站服务上，只在本机用 `pnpm preview` 看过。

#### 已知的缺口

- 第 7 节说要提示"清除浏览器数据会丢进度"，并申请持久存储（`navigator.storage.persist()`）。这两件都还没做，也没有排进任何阶段。
- 网页版的脚本是一整个 1.7 MB 的文件，没有拆分。
- `apps/web/src/editor/{loop,session}/e2e/` 两套只测编辑器组件的用例早就跟不上界面，大部分跑不过，也不在任何命令里，这次没有动。
- `contracts` 里旧的 `/compile`、`/evaluations`、`/teaching`、`/hints` 路由和请求结构已经没有人用，还没删。`packages/levels/server` 这个目录名也是旧的。
- 阶段 4 列的几条（演示没有"重置"按钮等）没有变。

#### 下一步

1. 项目负责人审阅并合并 PR。要先合并阶段 4 的 PR #9。
2. 项目负责人按[清单](phase3-checklist.md)用真实 key 走第四、五关，并定下[待决定的事项](open-questions.md)第 3 条。（第 4 条当天已决定，见 9.12。）
3. 阶段 6：会话关卡框架。

### 2026-12-15 · 阶段 6：会话关卡框架

阶段 6 做完了。分支 `session-level-framework`，从 `main`（`a5d1ff5`，PR #11 合并后）切出。版本号不变，还是 0.5.0：学习者看到的只有课程目录多了六行。

#### 做了什么

- **会话控制合成一份**：`apps/web/src/local-backend/session-control.ts` 的 `SessionControl`。原来后端一份调度、页面一份控制器，中间隔着 30 个接口和“存盘、确认”的握手；现在页面直接调用它，先写库，写成功再往下走。接口、重连、心跳、存档上传、30 秒超时都没有了。端到端里五轮接线那条，从约 1.3 分钟降到约 35 秒。
- **框架**：一关只写四样：关卡定义、服务端包、交付规则、页面。第五关改成了这样的一份定义。怎么加一关，写在 [levels 的 README](../../../packages/levels/README.md)。
- **引擎**：
  - 工具和模型上限按关配置，合约里只留天花板。
  - 评测规则是通用的“N 次 M 过”，最多 10 次。
  - 组件可以调用 `context.waitForUser()` 等用户决定，等的时间不算进运行时长。
- **课程目录**：第 6–11 关每关一行，标“未开放”。
- **方案身份的测试**：第 1–4 关的 `methodHash` 和第五关的配置指纹写死在 `tests/architecture/solution-identity.test.ts`，和合并前的 `main` 一致。以后谁不小心改了，测试会失败。

#### 学习者能感觉到的变化

- 输入没存成功，就不会出现在“已发送的输入”里，文字留在输入框。原来会留一条“没发出去”。
- 两个标签页都空闲时，一边改了会话，另一边自动看到。原来要点“刷新会话状态”。
- A 在运行时，可以给 B 先存一条任务。
- 0.5.0 做过的会话、运行记录和成绩都能接着用。

#### 读代码时发现、以后要记得的

1. **课程目录的文字和产品版本号也算在第五关的指纹里。** 不处理的话，这次登记第 6–11 关、以后改版本号，都会让学习者做好的作品变成“旧方案”。现在固定成 0.5.0 的内容（`packages/levels/server/index.ts` 的 `COURSE_IDENTITY`），不要改它。
2. **组件定义的每个字都算在方案身份里**，包括说明文字和端口的数据结构。所以有两处没用的东西故意留着：`tools.execute` 的 `maxRequests` 最多填 2，`SaveAcknowledgement` 里的 `connectionGeneration`。第九关要放宽工具请求数，出一个新版本的组件。
3. 几个会话关卡共用一个占用标记。刷新以后由哪一关先收尾都行，运行所在的那一关仍然显示“中断”。

#### 和计划不一样的地方

- **交付快照的结构改了。** 原来算术、条件分支各占一个字段，装不下别的关卡；现在是作品列表。0.5.0 存下的成绩读出来时自动换成新的样子，库里那份不动。
- **“课程注册里可以登记第 6–11 关”只登记了名字和一句话**，没有登记成半成品的关卡清单。没有内容的清单过不了登记检查，也会进方案身份。
- `importSessionToContext` 删了。它是给第六关留的口子，现在由框架统一处理继承。

#### 验证了什么

Windows 11，Node 24.19.0，pnpm 11.19.0，Edge 159，都在最终的代码上：

| 检查 | 结果 |
| --- | --- |
| eslint、边界检查、类型检查、构建 | 通过 |
| vitest | 117 个文件、957 个用例，全部通过，没有跳过 |
| 端到端 | 13 条全部通过，约 2 分半 |

- **框架不依赖第五关**：`tests/integration/session-level-framework.test.ts` 用一个只在测试里存在的关卡（两轮、一个主题、交一份笔记、上限和第五关不同）走完建会话、运行、交付；`apps/web/tests/session-level-page.test.tsx` 用它打开同一个页面，核对没有出现“第五关、A 和 B、练习卷”这些说法。
- 单元测试比阶段 5 结束时少了约 70 个：少的是只测接口、握手、重连、存档上传的，这些代码都删了。还有效的规则搬到了新测试里。
- 在 Edge 里看过第五关的四个标签页和课程目录，宽窄两种窗口。

#### 没验证什么

- **没有调用过真实模型。** 第四、五关仍等项目负责人用真实 key 走一遍（[清单](phase3-checklist.md)）。
- `waitForUser` 和“N 次 M 过”还没有关卡在用，只有单元测试。
- 还没有第二个正式的会话关卡。两个会话关卡同时在课程里，只在测试里见过。
- Chrome、Firefox、Safari 没有试。

#### 已知的缺口

- `packages/levels/server` 这个目录名是旧的，里面的代码早就在浏览器里跑了。
- 库里的 `sessionCommands` 表没有人用了，留着是为了不升级学习者的数据库。
- 阶段 5 列的几条没有变：没有提示“清除浏览器数据会丢进度”，脚本没有拆分，旧的编辑器用例跟不上界面。

#### 下一步

1. 项目负责人审阅并合并 PR。
2. 项目负责人按[清单](phase3-checklist.md)用真实 key 走第四、五关，并定下[待决定的事项](open-questions.md)第 3 条。
3. 阶段 7：第六关 上下文与压缩。先写一页关卡细案，确认以后再写代码。

### 2026-12-15 · 阶段 7（一）：前五关显示 token 和上下文

分支 `token-and-context-view`，从 `main`（`a56238a`，PR #12 合并后）切出。第六关的[细案](level-06-spec.md)和[主线设定](storyline.md)当天定稿，也在这个分支里。

#### 做了什么

- **用量**：第 1–4 关的“运行结果”里显示这次运行输入、输出各多少 token。
- **上下文页**：第 2 关起，按每次模型调用显示由哪些部分组成、各占多少，能前后翻看，能展开原文。第五关跨多次运行。
- **总数用服务商返回的真实值，各部分按字数分。** 没返回用量时按字数估，并写明是估的。演示就是这种情况。
- 数据一直存在运行记录里，只是以前没显示。方案身份、判分、已有成绩都不变。
- eslint 不再扫 `.claude/`：并行会话的工作区在那里面。

#### 验证了什么

Windows 11，Node 24.19.0，Edge：

- eslint、边界检查、类型检查、构建通过；vitest 120 个文件、974 个用例全部通过；端到端 13 条全部通过，假模型现在也返回用量。
- 在浏览器里用演示看过第 2、4、5 关，1440 宽和最小窗口 1008×661。
- 第四关两页卡片那道题，按字数估是 16,599 token；0.4.0 时期用真实模型跑的同一类题是 15,216。

#### 没验证什么

- **没有用真实模型看过。** 真实用量的显示只用假模型返回的数验证过。
- Command Code 在网页版里返不返回用量没有实测，旧的实测记录里是有的。

#### 下一步

另外几块在各自的分支上并行做：教学页、第六关资料、第六关引擎、员工和剧情组件。都合并以后做第六关本身。

### 2026-12-16 · 阶段 7（二）：第六关，版本 0.6.0

分支 `level-06`，从 `main`（`31ff805`，PR #13–#17 都合并后）切出。前五关的教学页、第六关的三份资料、压缩引擎、员工和剧情组件已经先合并，这个分支做第六关本身。现在的行为见[第六关文档](../../levels/06-context-and-compaction.md)。

#### 做了什么

- **关卡**：五轮任务、参考接线、跟着进度走的示例文字、公告的格式和逐条判定、交付规则、通关奖励。
- **上下文面板**：教学窗口、空闲、摘要、阈值线、“现在”那一张；压缩、撤销、试两种设置、要求清单；接线页里的压缩设置。
- **剧情**：开场、收尾、员工按模型名称出场，反应由真实状态决定（`level-06/progress.ts`）。台词仍然进不了发给模型的消息。
- **教学页**：导览 8 页，五个主题 13 页，79 张图解。现在全课 6 关、113 页。
- **演示**：第六关能直接进，五轮都能走完。会话关卡在演示里不再要求先过前一关。
- **框架多了几样可选的**：关卡定义里的 `nextInput`、`focusNodeIds`；页面定义里的 `context`、`story`、`nextStep`。第五关没有用，行为不变。
- 没有新增依赖。第 1–5 关的方案身份不变。

#### 顺手改的

- 几个会话关卡同时挂在页面上时，没显示的那一关里也有一份教学入口，重复了。现在只给正在看的那一关。
- 会话页“运行结束”那句话后面有两个句号。
- **第二个标签页可能一直锁住。** 它正在读存档时，正在运行的那个标签页刚好关掉，“它关了”的通知就丢了，要刷新才能用。第五关就有这个问题，端到端测试偶尔碰到。已修好，`local-backend-session-refresh.test.ts` 有能稳定复现的用例。
- 第四关演示的端到端测试偶尔失败：结果弹窗还没出来就按了 Esc。改成先等弹窗。

#### 验证了什么

Windows 11，Node 24.19.0，Edge：

| 检查 | 结果 |
| --- | --- |
| eslint、边界检查、类型检查、构建 | 通过 |
| vitest | 134 个文件、1137 个用例，全部通过，没有跳过 |
| 端到端 | 15 条全部通过，约 3 分半 |

- 端到端里第六关走了真实流程：通过第五关后解锁，用键盘接完两轮的线，装满、压缩、撤销、对比、自动压缩，交一份错的被退回，重做通过，刷新后都在。
- 在 Edge 里用演示看过五轮的每一步，1440×900、1280×720 和最小窗口 1008×661。

#### 没验证什么

- **没有用真实模型跑过。** 教学窗口 12,000 和阈值 80% 是按估算的 token 定的，要按[清单](phase7-checklist.md)校准。摘要写得好不好、会不会超过 1,200 字，也只有真实模型能看出来。
- Chrome、Firefox、Safari 没有试。

#### 已知的缺口

- Claude、GLM、Kimi 的员工还是灰色剪影，动态帧也没有，等图。
- 窄窗口（1100px 以下）只留员工头像，反应那句话看不到，点头像能看闲聊。
- 教学页第六关没有录像。

#### 下一步

1. 项目负责人审阅并合并 PR，按[清单](phase7-checklist.md)用真实 key 校准。
2. 把第 1–5 关换成“AI 驿站”主线。换题后第 1–4 关要重新通关，第五关的旧作品作废。
3. 第七关细案。

### 2026-12-16 · 阶段 7（三）：第六关用真实模型校准

分支 `level-06-calibration`，从 `main`（`540a75d`，PR #18 合并后）切出。量到的数和看到的现象见[校准记录](phase7-checklist.md)。

#### 做了什么

- 教学窗口 12,000 → 14,000 token；摘要上限 1,200 → 1,900 字，压缩要求里写“不超过 800 字”；按字数估 token 时，中文从 0.6 改成 0.75。教学页和图解跟着改。
- 会话关卡的运行失败以后，页面用中文说清原因和怎么办（`api/run-failure.ts`）。以前只写“运行失败”，第五关也是。
- 第六关：提醒“选了哪份，以后自动压缩也照它的设置来”。

#### 验证了什么

- DeepSeek 真实跑了三段：第一段在第 2 轮卡住，改完数字以后五轮走通、公告一次通过；第三段故意选甲，看到了丢信息以后会怎样。
- eslint、边界检查、类型检查、构建通过；vitest 134 个文件、1139 个用例全部通过；端到端 15 条全部通过。

#### 没验证什么

- 第四、五关还是没有用真实模型跑过。
- “运行失败”的新说明是看到真实失败以后加的，只用假模型测过。
- DeepSeek 以外的模型没有试。

### 2026-12-16 · 阶段 7（四）：第 1–5 关换主线的细案（待确认）

分支 `levels-01-05-storyline`，从 `main`（`ec8ca98`，PR #19 合并后）切出。只有文档，没有改代码。

#### 做了什么

- 写了[细案](levels-01-05-storyline-spec.md)：五关的新题面和期望值、五份驿站资料和判分用的事实、每关的台词、界面放在哪、对进度的影响、要改哪些文件，还有《寄信须知》的样稿。
- 有三件事要项目负责人定，记在[待决定的事项](open-questions.md)第 5 条。

#### 验证了什么

- 云端容器（Linux，Node 24.19.0）在 `main`（`ec8ca98`）上跑 `corepack pnpm check`：eslint、边界检查、类型检查、构建通过；vitest 134 个文件、1139 个用例全部通过。
- 细案里的台词每句不超过 30 个字，用脚本数过。

#### 没验证什么

- 端到端测试没有跑，云端没有浏览器。
- 细案里的新题面和资料没有用真实模型试过。

#### 下一步

1. 项目负责人确认细案，或者逐条改。
2. 按细案第九节的顺序做：五份资料 → 第 1–5 关换题 → 台词和员工卡接进前五关。
3. 第七关细案。
