# 09．上游近期演进：哪些值得理解，哪些暂时不应成为课程前提

调研日期：2026-09-24。源码基线：[`7c696c00f34cf773c86d33093de8d5711994c5e4`](https://github.com/earendil-works/pi/tree/7c696c00f34cf773c86d33093de8d5711994c5e4)。本章记录该版本的源码与文档事实，不将实验接口解释为稳定产品承诺。

## 1．为什么不能只读早期的三层架构介绍

从教学角度，模型适配、Agent 循环、会话与宿主仍是有用的三个职责层次。但当前仓库已经包含 Chord、新的 AgentHarness/Session、独立存储后端，以及实验性的 client/server/protocol。职责图可以简洁，实际包依赖却已经超过三个包。

尤其要区分以下几类设施：

| 源码中的线索 | 当前含义 | 容易发生的误读 |
| --- | --- | --- |
| `Agent`、`agentLoop` 与 coding-agent 的会话编排 | 可直接研究的循环与编码助手运行机制 | 把“核心很小”理解为整个产品只有一个循环 |
| `agent/src/harness` 下的 `AgentHarness`、Session 与后端 | 新的持久会话及运行能力接口，部分已从 agent-core 根入口导出 | 所有新代码都只是未来设计，或者已经完全替换现行 CLI |
| client/server/protocol | 对接 agent 包内新 Session/AgentHarness 的实验服务与连接机制 | 误以为它们使用独立 pi-durable 包，或已成为默认 CLI 的协议 |
| `durable` 下 Pico v5 | 另一轮演进的存储实现与记录契约 | 看见设计文档就推定全部运行机制已实现并接入普通 CLI |

判断是否处于实际调用链，应沿 `main.ts → createAgentSessionRuntime → services/session` 等入口追踪，不能仅依赖文件名或 export。[agent-core 入口](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/index.ts)、[CLI 入口](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/main.ts)、[运行机制章节](02-agent-core-and-model-api.md)、[会话章节](03-sessions-context-and-recovery.md)。

## 2．Chord：跨宿主的服务与扩展组合

Chord 是可独立使用的应用组合库，不依赖其他 Pi workspace 包。它把插件拆成可以运行于不同环境的 facets，提供服务 token、单例或按 key 区分的服务实例、插件依赖校验与生命周期、状态复制，以及取消和调用上下文。

其重要行为是：先声明全部依赖，再验证、绑定、按依赖激活，销毁时反向释放。状态生产者通过原子变更发布不可变快照；消费者断连后必须重新取得有效状态。传输服务使用严格 JSON 边界，但 Chord 本身不决定外层字节帧和路由。[Chord README](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/chord/README.md)。

对本项目的启发是**明确扩展的依赖、生命周期和状态所有者**。本项目已有模块化单体和注册表，没有证据表明当前需要采用 Chord、远程服务代理或状态增量编码。先把扩展放在现有 capabilities/integrations 接缝，比引入整套应用组合运行时更适合当前学习阶段。

## 3．pi-durable：不能把耐久存储等同于耐久执行

该包 README 明确说明，当前公开 API 提供记录契约及 Memory、JSONL、SQLite 存储实现。Pico v5 的规范与实施顺序另有设计文档；本次没有把设计文档中的全部能力视作已交付。

存储边界值得借鉴：

- 根入口保持运行环境中立，Node 文件系统与 SQLite 通过专门入口接入。
- JSONL 默认不启用 `fsync`；单个存储目录由一个 owner 串行写入，不提供跨进程锁与 ID 分配。
- Node SQLite 使用 WAL 和 `synchronous=NORMAL`；README 区分进程崩溃与断电/宿主故障的持久性保证。
- 多种后端共用存储一致性测试，验证提交、分页、分支遍历、历史读取与重新打开等语义。

这些事实说明，即使有磁盘记录，仍需分别回答“哪些内容已经提交”“谁有写权限”“恢复后从哪里继续”“已发生的工具副作用怎么处理”。它们不能由一个“支持恢复”的标签代替。[pi-durable README](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/durable/README.md)。

对课程，先教学可恢复的已完成消息、单写入者和不确定调用状态即可。跨进程一致性、历史文档版本与强耐久执行可以成为高阶研究题。

## 4．新协议和现有 RPC 是两件事

coding-agent 的 RPC 面向运行模式，使用 stdin/stdout 上的 JSON 协议，见[扩展与宿主章节](04-extensions-and-hosting.md)。新 `pi-protocol` README 则明确标为实验协议，当前版本号为 8，使用四字节长度前缀和 CBOR 编码，支持路由、请求关联、取消、订阅和 attachment 变化。

新协议的路由区分：

| 身份 | 含义 |
| --- | --- |
| `serverId` | 逻辑服务实例，不能当作网络地址 |
| `sessionId` | 持久会话身份 |
| `attachmentId` | 某次呈现端附着产生的路由身份，可拒绝过期调用 |
| 请求 ID | 某个请求与响应的关联，不自动保证业务 exactly-once |

协议只验证外层路由和严格 JSON 载荷。Chord 解释服务语义，应用服务解释业务含义。实验传输没有实现 peer authentication，也没有兼容性保证；不能直接拿来替代本项目现有 HTTP/SSE 接口。[pi-protocol README](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/protocol/README.md)。

## 5．多界面附着和“断连不等于停止”

实验 server 支持同一 Session 的多个呈现端 attachment，实际 Session 和 Harness 留在其 worker 进程内。应用提供 Session 的发现、管理和打开策略，服务端做路由；呈现端断连时，已被接纳的工作可能仍然执行。

实验 client 的 README 明确说明：断连后本地待处理请求会失败，但不自动重连，也不自动重放请求。恢复连接并重新附着后，只能主动重试已知安全的操作。这里非常适合说明“界面看到失败”与“远端没有执行”之间的区别。[pi-server README](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/server/README.md)、[pi-client README](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/client/README.md)。

本项目已有 SSE 和运行查询，不需要为教学立刻添加多 worker、Unix socket 或 CBOR。但应沿用上述语义纪律：刷新页面、取消请求、停止 Run、销毁环境和关闭服务是不同动作，恢复时不能盲目重发有副作用的工具。

coding-agent 的 package manifest 也提供成熟度线索：`./client` 和 `./experimental/plugin` 是 source 条件入口，对应 dist 目录排除在发布文件之外；`pi-client`、`pi-protocol`、`pi-server` 位于 devDependencies。这个事实只说明本次 manifest 的入口与打包安排，不代表其他包中所有新的 Session 能力都是实验代码。[coding-agent package.json](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/package.json)。

## 6．Telemetry 与 evals

`pi-telemetry` 提供显式上下文、span 和 schema，以及无操作和内存参考实现，不内置导出后端。其文档强调诊断信息与业务状态分离。对应本项目，应保持 RunEvent/调用证据、会话持久状态、性能诊断三者职责清楚。[telemetry README](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/telemetry/README.md)。

`evals` 包包括宿主评测和文档有无的成对比较。文档比较按 case、variant、model、runNumber 预先展开任务，在新环境中分别运行，缺失或被阻断的配对不产生完整 headline lift。这是实验设计的参考，不是本项目课程评分规则；本项目仍沿用已有“五次至少四次成功”的综合关约定。研究期间没有运行这些有模型费用和容器依赖的评测。[evals README](https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/evals/README.md)、[本项目评测](../../evaluation.md)。

## 7．建议的学习边界

| 必须理解的原则 | 可在当前项目逐步实现 | 留在高阶阅读或后续产品阶段 |
| --- | --- | --- |
| loop 与 session 的职责不同 | 会话消息、上下文投影、继续一次新 Run | 分布式耐久执行与自动故障续跑 |
| 运行可以脱离某个界面 | 现有 HTTP/SSE + 清晰的运行句柄 | 多呈现端服务复制与远程插件 facet |
| 插件有生命周期和明确权限 | 可信注册表、类型化 hook、可观察加载 | 第三方任意代码热安装 |
| 持久化有具体边界 | 单写入者、版本化记录、恢复已完成消息 | 多进程存储 owner 与强耐久提交 |
| 观察不改变业务事实 | 轨迹与评分证据分离 | 完整遥测后端与遥测平台建设 |

“看齐 pi”适合作为结构与机制的参照；不宜把当前上游主分支的全部产品演进当成入门课程必须追逐的功能清单。这是调研建议，后续路线是否扩关由[决策记录](08-direction-decisions.md)跟踪。
