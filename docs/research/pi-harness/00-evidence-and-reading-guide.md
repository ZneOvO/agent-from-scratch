# 00．调研方法、证据与源码阅读顺序

调研日期：2026-09-24。研究问题是：pi 的 harness 怎么分层、一次任务怎样执行、它如何处理会话/上下文/工具/扩展，以及本项目后续学习路线应如何对齐。

## 1．固定版本

| 项目 | 本次基线 |
| --- | --- |
| 官方仓库现地址 | [earendil-works/pi](https://github.com/earendil-works/pi) |
| 旧入口 | `badlogic/pi-mono`，当前重定向到上面的仓库 |
| 阅读提交 | [`7c696c00f34cf773c86d33093de8d5711994c5e4`](https://github.com/earendil-works/pi/commit/7c696c00f34cf773c86d33093de8d5711994c5e4) |
| 提交时间 | 2026-09-24T11:33:45+02:00 |
| 提交标题 | `docs: revise Pico5 immutable revision design` |
| coding-agent/agent-core 包版本字段 | `0.87.1`；这不是 main 与 release 相同的证明 |
| 本项目基础提交 | `2ba9215409583a71cb51c1b9a1ef6c2e7947649e`，**叠加调研时现有未提交内容** |

上游 latest release 与 main 的区分见[架构基线](01-upstream-architecture.md)。关键阅读文件的 SHA-256 记录在 [source-lock.json](source-lock.json)，用于复核内容，不是构建锁文件，也不是运行验证报告。

## 2．采用的证据规则

1. 优先官方源码、随源码提交的文档和官方发布页。搜索只用于找到来源，不把第三方架构解读当作实现证据。
2. 重要行为追到调用入口和实现；README 与源码不同，以固定版本源码说明实际行为，并保留差异说明。
3. 分清默认 CLI、独立可用 API、实验入口、示例扩展和第三方生态。包存在或导出某个类，不等于默认 CLI 已采用它。
4. 分清本项目已发布关卡、已有通用内核能力、未交付的教学界面和未批准的设计建议。
5. 源码推导的行为明确限定到本次版本；教学取舍明确标成建议；用户的决定只来自本轮明确回答和既有设计记录。

本次没有安装 pi 或上游依赖，没有执行其构建、测试、模型请求或有副作用工具。报告覆盖源码机制与设计推论，不宣称实测性能、模型成功率、成本或兼容性。对本项目也未重新执行真实模型验收。

## 3．核心问题的证据地图

| 问题 | 主要一手文件 | 调研章节 |
| --- | --- | --- |
| 默认 CLI 真正装配哪套运行时 | `coding-agent/src/main.ts`、`core/sdk.ts`、`core/agent-session-runtime.ts` | [01](01-upstream-architecture.md) |
| 每轮如何进入模型、执行工具、继续或停止 | `agent/src/agent-loop.ts`、`agent.ts`、`types.ts` | [02](02-agent-core-and-model-api.md) |
| 模型与供应商适配如何分层 | `ai/src/types.ts`、`models.ts`、provider/API 实现 | [02](02-agent-core-and-model-api.md) |
| 新 AgentHarness 与经典 Agent 有何关系 | `agent/src/harness/agent-harness.ts`、`runtime/harness.ts`、`runtime/drive.ts` | [01](01-upstream-architecture.md)、[02](02-agent-core-and-model-api.md) |
| session 文件保存什么，如何形成当前上下文 | `coding-agent/src/core/session-manager.ts`、`agent-session.ts`、`messages.ts` | [03](03-sessions-context-and-recovery.md) |
| 压缩、重试、终态与恢复有什么边界 | `core/compaction/*`、`agent-session.ts` | [03](03-sessions-context-and-recovery.md) |
| Skill/extension/template/package 是否相同 | `resource-loader.ts`、`skills.ts`、`extensions/*` 及官方 docs | [04](04-extensions-and-hosting.md) |
| 工具在哪里执行、权限从何而来 | coding-agent 工具装配、根 README 权限说明、containerization docs | [04](04-extensions-and-hosting.md) |
| 普通 RPC 与新实验协议是否相同 | `modes/rpc/*`、protocol/client/server README | [04](04-extensions-and-hosting.md)、[09](09-upstream-evolution.md) |
| 当前项目真正具备什么 | 正式关卡注册、能力原语、编译器、runtime、浏览器工作区 | [05](05-current-project-and-curriculum.md) |
| 后关和运行架构如何调整 | 上述事实与已确认用户目标的综合推论 | [06](06-curriculum-alignment.md)、[07](07-target-runtime-architecture.md) |

各章节保留具体的固定 SHA 链接和行号。上表中的相对源码路径位于上游仓库，不表示本项目内有这些文件。

## 4．建议的源码阅读路径

### 第一遍：理解一次正常任务

先读 `pi-ai` 的消息与流式类型，再读 `Agent` 对状态、队列和取消的封装，接着读 `agent-loop` 的请求和工具批次，最后沿 SDK 进入 `AgentSession`。用一个“读文件后回答”的任务对照消息和事件顺序。[02 的运行时序](02-agent-core-and-model-api.md)。

### 第二遍：理解多次运行为什么能接续

阅读 `SessionManager` 的记录结构与当前分支构造，再读 `AgentSession` 的持久化、压缩、重试和事件生命周期。关注“哪些记录是完整消息”“什么时候写盘”“模型实际看到的上下文怎样生成”，不要把 UI 时间线当作恢复机制。[03](03-sessions-context-and-recovery.md)。

### 第三遍：理解如何改变 harness

从资源加载到 Skill 清单，再到工具注册与生命周期 hook，分别观察纯文本指导、运行中可执行代码与外部协议适配。最后看 SDK 和 RPC 如何让不同界面共享能力。[04](04-extensions-and-hosting.md)。

### 第四遍：理解上游未来为何需要新设施

再读新 `AgentHarness` 的持久推进状态机、Session/Lane、存储后端和实验服务协议。这一遍是架构拓展阅读，不应倒过来成为第一关的前置要求。[01](01-upstream-architecture.md)、[09](09-upstream-evolution.md)。

## 5．仍然存在的研究边界

- 未做多供应商实际调用兼容性矩阵，不能将类型统一等同于功能完全一致。
- 未验证所有 example 扩展的安装与运行，也未审计第三方 packages。
- 新 experimental 代码变化较快，后续采纳具体 API 时必须重新固定版本并核对。
- 未给出模型费用或运行时性能基准，不能用本次源码阅读推算生产成本。
- 编码环境、独立导出与新课程任务还需要用户取舍和后续设计验证，本次提供机制与边界建议。

这些边界不会妨碍判断课程的能力缺口，也不应被省略成“已完整实测 pi”。
