# 架构说明

2026-12-15，按 0.5.0 的代码写，2026-12-16 补上第六关（0.6.0）和第七关（0.7.0），2026-12-17 补上第八关（0.8.0）。为什么只在浏览器里运行，见 [ADR 0005](adr/0005-browser-only-runtime.md)；以后要怎么改，见[实施计划](plans/browser-only/implementation-plan.md)。

## 整体

没有服务器。构建出来是一组静态文件，编译方案、运行引擎、判分、存储都在学习者的浏览器里。

```
浏览器页面
├─ React 界面（apps/web/src）
│    └─ 请求 /api/v1/...  ── fetch 垫片 ──┐
├─ 本地后端（apps/web/src/local-backend）◄─┘
│    ├─ 画布服务：第 1–4 关的编译、运行、评测、解锁
│    ├─ 会话服务：会话关卡的控制、存档、交付检查（页面直接调用，不走接口）
│    ├─ 凭据保管：key 只在这个模块的内存里
│    └─ 引擎（packages/*）
│         ├─ 模型请求 ── fetch ──► 模型服务商（只限默认名单和学习者信任的地址）
│         └─ read_webpage ── fetch ──► 本站的 webpage-library/
└─ IndexedDB：草稿、运行记录、成绩、会话存档、阅读进度、记住的连接
```

界面和本地后端之间保留 HTTP 的形状（路径、请求和响应结构、SSE 事件流），所以界面不知道后端在页面里。以后想把后端搬进 Worker，只换传话的那一层。

## 一次运行怎么走（第 1–4 关）

1. 学习者在画布上搭好方案，点“运行”。界面发 `POST /api/v1/runs`，带上整张图、题目和连接的编号，不带 key。
2. `canvas-service.ts` 检查这一关有没有解锁、练习做完没有，把图编译成可执行的程序（`packages/authoring`），在 IndexedDB 里先占一行。
3. `packages/runtime` 按程序执行节点。`llm.call` 经 `packages/integrations` 的模型适配器发请求：从凭据保管处取 key，加到请求头里，流式读回复。`tools.execute` 读课程网页库的快照。
4. 运行过程写成事件，界面用 SSE 读，边跑边显示。
5. 运行结束，完整的运行记录存进 IndexedDB。走完了但调用不完整（工具失败、回复被截断），这次运行算失败。
6. 点“评测”：`packages/evaluation` 只读已保存的记录来判分，不再调用模型。一关的正式题用同一个方案全部通过，才算通关，下一关解锁。

第五关起另有一套：方案在“接线”页里改，任务在“会话”页里发。接线页和前四关是同一张画布，组件自己从组件箱拿；第十、十一关不用接线，画布照上一关的样子带过来。一次会话可以有多次运行，运行中可以补充、排队、停止。见[第五关说明](levels/05-session-and-control.md)。第六关在这上面多了上下文压缩，见[第六关说明](levels/06-context-and-compaction.md)。第七关多了“Skill”页：可用列表存在浏览器里，运行开始时拿一份快照，“Skill 清单”组件和 read_skill 工具都读这份快照，见[第七关说明](levels/07-skills-and-resources.md)。

## 会话关卡框架（第五关起）

第 6–11 关都建在这一套上。一关只写四样，其余由框架来做：

| 一关要写的 | 位置 |
| --- | --- |
| 关卡定义：轮次、每轮开放的组件和待接线位置、会话主题、交付选哪几次运行、继承哪一关、上限 | `packages/levels/src/session-level.ts` 里的 `SessionLevelDefinition` |
| 服务端包：由定义生成 | `packages/levels/server/session-level.ts` |
| 交付规则 | `packages/evaluation/src/delivery-check.ts` 里的 `DeliveryRule` |
| 页面：学习者看到的文字，作品怎么读怎么显示；可选：上下文教学、剧情、每一步的提示 | `apps/web/src/levels/session/page.ts` 里的 `SessionLevelPage` |

- **控制只有一份。** `apps/web/src/local-backend/session-control.ts` 的 `SessionControl` 管会话、输入、运行、存盘和刷新恢复。页面直接调用它，中间没有接口和确认协议。
- **先存盘，再往下走。** 每次改动先写 IndexedDB，写成功才算数。运行里存不下，就停止这次运行，留着等学习者重试。
- **同一时间只有一次运行**，几个会话关卡、几个标签页都算在一起，靠库里的一行占用标记和 Web Locks。
- **一次运行里可以有几个 Agent（第十关起）。** 帮手卡存在 Tool Use 2.2.0 自己的设置里。编译时把帮手的名单接到“派发子代理”（`delegate`）的用途后面，方案里存的还是学习者写的那句（`packages/authoring/src/compiler.ts` 的 `withHelperList`）。她回复里的 `delegate` 请求由运行引擎（`packages/runtime/src/runtime.ts`）处理：按帮手卡起一个帮手，帮手有自己的消息、工牌、次数和上下文，跑平台写好的标准循环，办完把交回的话放回那次派活的结果里。几个帮手排队或同时干，共用这次运行的总次数，最后 2 次留给她；帮手的权限叠在她的权限后面，两道取严的。能用的工具里有项目工具的帮手在工作副本里改（`packages/integrations/src/working-copies.ts`），交回时一个文件一个文件三方合并，一处合不上这个帮手的改动一处也不合。帮手的调用记录带 `helper-` 开头的 agentId，和她的分开算。

怎么加一关，见 [levels 的 README](../packages/levels/README.md)。

## 启动

`apps/web/src/entry.ts` 在根路径展示首页（`home.ts`）。只有地址带 `?demo` 或 `?learn` 时才加载 `apps/web/src/main.tsx`，脚本到齐以前先放“正在打开课程”（`opening.ts`）。下载卡住了，过 15 秒换个地址再要一份，35 秒再要一份，谁先到用谁，课程只启动一次；50 秒还没好就给“再试一次”（`open-course.ts`）。首页会趁空把课程的脚本和样式下载进浏览器缓存，不执行；文件名由 `vite.config.ts` 的 `courseFiles` 在构建时写进首页。课程启动分四步。

1. 看地址里有没有 `?demo`，决定进学习页面还是演示。
2. 限制页面能连哪些地址（`local-backend/endpoint-policy.ts`）。
3. 装上本地后端：替换全局 `fetch`，同源的 `/api/v1` 请求交给它，其余放行；有运行在进行时离开页面，浏览器先提示。
4. 渲染界面。

演示用的是同一个页面和同一个本地后端，只换四样：模型的回复来自回放脚本、数据存进另一组数据库、记录的来源标成 `test`、每一关都开着。见 [apps/web/README.md](../apps/web/README.md)。

## 包之间的依赖

| 包 | 做什么 | 依赖 |
| --- | --- | --- |
| [contracts](../packages/contracts/README.md) | 共享的类型、数据校验、同步 SHA-256 | 只有 `zod` |
| [capabilities](../packages/capabilities/README.md) | 能力组件和它们的配置校验 | contracts |
| [authoring](../packages/authoring/README.md) | 校验方案，编译成程序 | contracts、capabilities |
| [runtime](../packages/runtime/README.md) | 执行程序：调度、上限、停止、事件 | contracts、capabilities |
| [integrations](../packages/integrations/README.md) | 模型服务和网页读取；调用记录；脱敏 | contracts |
| [environments](../packages/environments/README.md) | 任务环境与单次运行的证据 | contracts |
| [evaluation](../packages/evaluation/README.md) | 判分和会话关卡的交付检查 | 以上多数，加 levels |
| [levels](../packages/levels/README.md) | 课程、题目、各关的规则 | authoring、capabilities；`server/` 另依赖 environments、evaluation |

`apps/web` 依赖全部。`pnpm lint` 里的边界检查保证：要进浏览器的代码不能导入 Node 模块，`contracts` 只依赖 `zod`，“正式来源”的登记处只有正式宿主能用。

## 数据存在哪

全部在当前浏览器里，换浏览器、换电脑或清除站点数据就没了。

| 数据 | 位置 |
| --- | --- |
| 画布草稿 | `agent-learning-workbench-v2` |
| Skill 的可用列表（第七关） | `agent-learning-skills-v1` |
| 记忆：站长的工作习惯（第八关） | `agent-learning-memory-v1` |
| 第 1–4 关的运行记录、成绩、通关 | `agent-learning-canvas-runs-v1-<来源>-<工作区ID>` |
| 第五到七关的方案、会话、压缩记录、运行记录、交付 | `agent-learning-workspace-v2` |
| 教学页阅读进度 | `agent-learning-tutorial-progress-v1` |
| 记住的连接，**含明文 key** | `agent-learning-connections-v1` |
| 信任的服务地址、界面偏好 | `localStorage` |
| 演示 | 名字以 `agent-learning-demo-` 开头的另一组；运行记录的来源是 `test` |

## 重走这一关

每一关顶栏上有“重走这一关”。点了先问一句，说清会清掉什么、留下什么；确认以后，这一关回到第一次进来时的样子。正在运行、正在存的时候点不了。

| | 清掉 | 留下 |
| --- | --- | --- |
| 第 1–4 关 | 草稿、练习轮次。以前的运行不删，只是不再当成“最近一次”（`teaching` 那一行的 `after`） | 通关记录和给它作证的运行；上次通过的方案 |
| 第 5–11 关 | 草稿、这一版的会话、交付记录，在一次事务里做完（`IndexedSessionStore.restart`） | 通关快照 |
| 第 7 关、第 8 关 | 另外清 Skill 可用列表、记忆。几关共用一份，只有头一回用到它的那一关清 | |
| 第 9、10 关 | 派件程序换回这一关开头的底稿 | 每次运行前后的快照 |
| 第 11 关 | 练习和彩排的记录、练习用的小本子和项目；最近一轮评测不再算“最近” | 以前的几轮，毕业那一轮还从里面找 |

- 开头长什么样，用的就是第一次进这一关时的那段代码：画布关在 `CanvasWorkbench` 打开草稿时，会话关是 `sessionLevelDraft`。所以从上一关带来什么，跟第一次一样。
- 模型连接和 key 不是成绩，都留着；同一个 LLM Call 接着用现在连的那家。
- 通关过的画布关，重走的草稿带着 `rewalking`：引导不拿以前的通关给这一遍打勾，再通关一次就去掉。
- 这一关的开场、收尾、头一回讲的组件、模块和卡片会再放一遍（`levels/first-time.ts`）。前面的关讲过的不会。
- 第 11 关毕业以后重走，自由试运行要再毕业一次才能用：它用的是现在的方案，重走时那份还没搭好。

代码从 `WorkspaceApp.tsx` 的 `restartLevel` 看起，按钮和弹窗在 `workspace/restart-level.tsx`，会话关的在 `levels/session/restart.ts`。以后加一关，只要它有自己另存的东西，就要在这里清，并写进弹窗。

## 安全

- **key**：默认只在页面内存里，刷新就没了；勾“记住连接”才存进 IndexedDB，没有加密。界面拿不到 key 本身，只拿到“第几代授权”。key 只加在发往绑定来源的模型请求上，不进草稿、事件、运行记录；内容存下来之前会把 key 抹掉。
- **CSP**：构建时写进 `index.html` 的一条管脚本、样式、图片、录像，都只能来自本站（`vite.config.ts`）；页面启动时再加一条，只允许连本站、默认名单里的模型服务和学习者信任的地址。两条同时生效。
- **成绩不防伪**：判分代码和参考答案都在页面里，学习者看得到，也改得了自己浏览器里的数据。只保留来源标记：`real` 才算通关。

## 以前的成绩可以作废

2026-12-16 项目负责人定的：**改课程时，不用保住以前通过的成绩、做好的作品和练习进度。** 它们都是测试时留下的，一点都不重要。

方案的身份（第 1–4 关的 `methodHash`、会话关卡的配置指纹）是把组件定义、运行上限、题目和连接一起算出来的，改一个字就会变，旧成绩就对不上新方案。这没有关系：

- 组件定义、运行上限、题面、教学文字，该改就改。不用为了身份不变而另出一个新版本的组件，也不用留着没用的字段。
- 不写让旧成绩接着有效的兼容代码，也不用测试把身份钉住。
- **只有一条要守**：浏览器里存着旧数据时，页面要能正常打开，不能白屏或卡住。不用弹窗说明成绩作废了、要重做（2026-12-22 负责人定）。
- 学习者存下的连接和 key 不是成绩，不要弄丢。
- 会话关的方案里有认不得的组件或口（`packages/levels/src/known-parts.ts`），就当没有这一份：草稿从这一关的开头重来，通关记录不算。

要让一关以前的草稿和会话作废时（第四关起用过两回：2026-12-22 重做，2026-12-23 换成“更新本轮上下文”）：画布关升“第几版”（`packages/levels/src/canvas-tasks.ts` 的 `canvasLevelEdition`），会话关升清单版本。草稿、会话、练习进度和通过记录都按版本找，旧的留在浏览器里，不删也不读。对学习者说一次的那段话在 `apps/web/src/workspace/redesign-notice.tsx`。

别处的文档和注释如果还写着“改了会让做好的方案作废，所以不能动”，以这里为准。

## 测试分几层

- 各包的单元测试：`packages/*/tests`。
- 本地后端和界面：`apps/web/tests`，用“假线路”代替网络，数据存在内存版 IndexedDB 里。
- 端到端：`tests/e2e`，真实浏览器打开构建后的静态页面，只拦截模型请求。见 [tests/README.md](../tests/README.md)。
