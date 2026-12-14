# Pi 的架构地图与调研基线

核查日期：2026-09-24。本文是上游架构事实记录与课程设计参考，不代表本项目已实现相应能力。仅查阅官方仓库、源码和发布页面，没有安装依赖、构建 Pi 或调用模型。

## 1. 必须先固定“Pi”指什么

用户提到的 `badlogic/pi-mono` 当前重定向到官方仓库 `earendil-works/pi`。本次通过旧地址浅克隆，固定阅读提交 **`7c696c00f34cf773c86d33093de8d5711994c5e4`**，提交时间 **2026-09-24 11:33:45 +02:00**，提交标题为 `docs: revise Pico5 immutable revision design`。主要包的 `package.json` 版本均为 **0.87.1**，但这不表示 main 等于 0.87.1 release。[固定提交][commit]、[agent 包元数据][agent-package]

核查时最新正式 release 是 **v0.87.1**，发布页指向 **`f07218c`**，`git ls-remote` 核实完整 tag SHA 为 **`f07218c4d4bbc12bef056a7058c3dd49dfe41abe`**，发布日为 2026-09-22；与本次 main 的固定 SHA 不同。本文所有实现结论都针对固定 SHA，发布页仅用于区分版本。后文说“经典 CLI 路线”，指该 SHA 中默认 CLI 实际使用的运行链路，不是声称整个 main 都属于已发布稳定 API。[正式发布页](https://github.com/earendil-works/pi/releases/tag/v0.87.1)

这一区别会直接影响调研：仓库现在既有熟悉的 `pi-ai → Agent → AgentSession/CLI`，也有新的 `AgentHarness + Session + Lane`、独立的 Pico3 实验入口，以及 `pi-durable` 的 Pico5 存储实现。把所有目录合成一套“Pi 已经在默认使用的架构”，会得出错误课程目标。

## 2. Harness 的边界比循环宽

**Agent loop** 负责一次运行内的“准备请求 → 获取模型响应 → 执行工具 → 回传结果 → 决定下一轮”。**Harness** 还要给这个循环提供模型与凭据、工具与执行环境、上下文构造、会话保存恢复、用户排队与取消、扩展、错误处理和界面事件。默认 CLI 中，这些职责分布在多个模块里，不能只读 `agent-loop.ts` 就宣称理解了完整 harness。[循环实现][loop]、[SDK 装配][sdk]、[CLI 装配][main]

```mermaid
flowchart TB
  UI[交互终端 / print / JSON / RPC / TypeScript SDK]
  Session[经典 AgentSession：会话、扩展、重试、压缩、资源、工具装配]
  Agent[经典 Agent：状态、队列、取消、事件订阅]
  Loop[agent-loop：模型回合与工具批次]
  Models[pi-ai Models / Provider / API adapter]
  Tools[工具实现及宿主执行环境]
  UI --> Session --> Agent --> Loop
  Loop --> Models
  Loop --> Tools
  Session --> Store[经典 SessionManager / JSONL]
  UI --> TUI[pi-tui：终端渲染]
```

这是职责图，不是 npm 依赖图。默认启动实证链是 `main.ts → createAgentSessionRuntime(factory) → createAgentSessionFromServices → createAgentSession → new Agent(...) + new AgentSession(...)`。`createAgentSessionRuntime` 保存工厂用于 `/new`、`/resume`、`/fork` 等会话替换，本身不会切换到新 `AgentHarness`。[main 825–854 行][main]、[services 202 行起][services]、[sdk 380–445 行][sdk]、[runtime wrapper 416–439 行][runtime-wrapper]

## 3. 当前仓库包清单

以下存在性以固定 SHA 的 `packages` 目录为准，职责以该包 README 与导出为准；`dependencies` 是真实声明，不能据此推断每条依赖都会出现在默认 CLI 热路径。

| 目录 / 包 | 核心职责 | 与课程目标的关系 |
| --- | --- | --- |
| `ai` / `pi-ai` | 模型目录、Provider、认证、协议适配、流式消息与 usage | 底层模型边界；精简实现可以先固定一个 provider，但应理解边界 |
| `agent` / `pi-agent-core` | 经典 `Agent` 与 loop；也公开导出新 `AgentHarness`、Session、工具、压缩等 | 核心阅读对象；必须区分两条 runtime |
| `coding-agent` / `pi-coding-agent` | CLI/SDK、经典 AgentSession、资源加载、扩展与开发工具 | 编程 agent 的完整产品化参考 |
| `tui` / `pi-tui` | 差分渲染的终端 UI | 呈现层；学习目标不必复制 TUI |
| `telemetry` / `pi-telemetry` | 中立遥测契约、typed schema、参考 adapter | 观察/追踪的可扩展方向 |
| `chord` / `chord` | 服务组合、复制状态、RPC、插件基础设施 | 新服务化路线的基础，不是经典 loop 的必要教学前置 |
| `protocol` / `pi-protocol` | **实验性** routed envelope、CBOR、字节帧协议 | 新远程/多呈现层边界；不是经典 JSON RPC 模式的同义词 |
| `client` / `pi-client` | **实验性**服务协议客户端 | 配套新 protocol |
| `server` / `pi-server` | **实验性** Session/AgentHarness 本地 server 与 attachment routing | 新持久会话服务路线 |
| `session-backends/sqlite-node` | 新 Session 的独立 SQLite backend/Node adapter | 把数据库运行时依赖隔离在 core 之外 |
| `durable` / `pi-durable` | Pico 路线；当前公开 API 主要为 record contracts 与 Memory/JSONL/SQLite **存储实现** | 不能当成默认 CLI 已采用的完整新 agent runtime |
| `evals` / `pi-evals` | 仓库私有评测工作区 | 上游工程设施，不是学习者运行 agent 的必需模块 |

证据：[根 README 包表][root-readme]、[packages 固定目录][packages]、[protocol README][protocol]、[client README][client]、[server README][server]、[durable README][durable]、[agent 包导出][agent-package]。

旧介绍中出现的 **`mom`、`web-ui`、`pods` 不在本次 SHA 的 packages 目录中**。根 README 把 Slack/chat 自动化指向单独的 `earendil-works/pi-chat`。因此不能沿用旧版七包图、把 web-ui 当当前内置产品，或把 mom/pods 的旧职责列作此次实现事实；本文也没有调查这些历史版本和外部项目的运行机制。[固定目录][packages]、[根 README][root-readme]

## 4. 当前 npm 依赖与运行关系不是同一张图

固定 SHA 中的内部直接依赖如下；每行可以由对应 `package.json` 的 `dependencies` 复核。

| 包 | 内部直接依赖 |
| --- | --- |
| `pi-ai` | `pi-telemetry` |
| `pi-agent-core` | `chord`、`pi-ai`、`pi-telemetry` |
| `pi-coding-agent` | `chord`、`pi-agent-core`、`pi-ai`、`pi-tui` |
| `pi-protocol` | `chord` |
| `pi-client` | `chord`、`pi-protocol` |
| `pi-server` | `chord`、`pi-agent-core`、`pi-protocol` |
| `pi-session-backend-sqlite-node` | `pi-ai`、`pi-agent-core` |
| `pi-durable` | `chord`、`pi-ai` |

`pi-durable` **不是** `pi-agent-core` 的声明依赖，也不是 `pi-coding-agent` 的声明依赖；新 `AgentHarness` 的 Session 来自 **agent 包内部 `harness/session`**。`pi-durable` 与新 Harness 都使用“durable”概念，不代表两者已合并。[agent package][agent-package]、[coding-agent package][coding-package]、[durable package][durable-package]、[Harness 类型][harness]

## 5. 三条实现路线应分开阅读

| 路线 | 入口与状态模型 | 当前使用证据 |
| --- | --- | --- |
| 经典运行链 | `Agent` / `agent-loop`，内存消息、工具、steering/follow-up；上层 AgentSession 管理经典会话 | 默认 CLI 经 SDK 创建 `Agent` 和 `AgentSession` |
| 新 Session/Harness | `AgentHarness.create`；Session、Lane、Operation、持久化 inbox、accept/drive、恢复状态机 | 根 API 导出；在 `experimental/session-worker` 与 `experimental/mini` 创建；默认 CLI 不走这条创建链 |
| Pico 实验演进 | `pi-agent-core/experimental/pico3` 与单独 `pi-durable` 包 | Pico3 显式 experimental 子路径；`pi-durable` 当前公开存储；更详细演进另见本目录相应章节 |

新 Harness 的实现不是 `new Agent()` 加一个持久化壳：`runtime/harness.ts` 创建 Lane，`runtime/drive.ts` 按 `starting`、`checkpoint`、`assistant.ready`、`assistant.effect_pending`、`tools`、`deferred.*`、`summary.*` 等持久状态推进。经典 loop 的默认值或事件表不能未经核实直接套给它。[Harness runtime][harness-runtime]、[drive 状态机][drive]、[experimental worker][worker]、[mini worker][mini]、[Pico3 导出][pico3]

## 6. 对本项目的直接意义

下面是调研推论，不是上游要求：

1. 前几关继续教授模型请求、工具协议、消息回传和 agent loop，仍是正确地基。先掌握经典运行链，再学习 session/context/extension 等 harness 能力，教学依赖清楚。
2. “向 Pi 看齐”适合定义成：亲手实现能够完成编程任务的精简 harness，并能解释、检查、恢复其行为。不要用包数、UI 相似度或照搬 main 中每个实验模块作为验收标准。
3. 现有课程平台架构不必跟随上游包名拆分。应在学习者作品里逐步暴露 model adapter、loop、tool executor、session/context、事件观察、应用装配这些职责边界。
4. 新 Session/Harness、Lane、多呈现服务与 Pico5 可作为毕业后的研究方向。它们适合用于说明“为什么持久副作用和多客户端会迫使设计升级”，不宜同时成为基础编程 agent 毕业验收前置。
5. Pi 根 README 明确没有内置的文件/进程/网络/凭据限制权限系统，默认继承宿主进程权限。参考 Pi 的结构不能自动继承安全沙箱；本项目已有执行边界应由自己的需求决定。[上游权限说明][root-readme]

## 来源索引

[commit]: https://github.com/earendil-works/pi/commit/7c696c00f34cf773c86d33093de8d5711994c5e4
[root-readme]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/README.md#L19-L61
[packages]: https://github.com/earendil-works/pi/tree/7c696c00f34cf773c86d33093de8d5711994c5e4/packages
[agent-package]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/package.json#L1-L87
[coding-package]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/package.json
[durable-package]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/durable/package.json
[loop]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/agent-loop.ts#L170-L315
[main]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/main.ts#L825-L854
[services]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/agent-session-services.ts#L202-L221
[sdk]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/sdk.ts#L380-L445
[runtime-wrapper]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/core/agent-session-runtime.ts#L416-L439
[protocol]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/protocol/README.md
[client]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/client/README.md
[server]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/server/README.md
[durable]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/durable/README.md#L1-L30
[harness]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/harness/agent-harness.ts#L518-L622
[harness-runtime]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/harness/runtime/harness.ts#L28-L81
[drive]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/harness/runtime/drive.ts#L28-L106
[worker]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/experimental/session-worker.ts#L827-L851
[mini]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/coding-agent/src/experimental/mini/worker/run.ts#L66-L91
[pico3]: https://github.com/earendil-works/pi/blob/7c696c00f34cf773c86d33093de8d5711994c5e4/packages/agent/src/harness/pico3/index.ts#L1-L8
