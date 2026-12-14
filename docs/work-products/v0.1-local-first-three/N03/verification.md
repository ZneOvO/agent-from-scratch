# N03 验证记录

验证日期：2026-09-09。工作树：`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N03`；分支：`codex/v0.1-local-first-three-N03`；节点基线：`d4d669b6ed4eb2753965d92c2ff18bcc3db49d66`。

## 已执行检查

| 检查 | 结果与证据 |
| --- | --- |
| Node / pnpm | `24.19.0` / `11.19.0`，沿用 N01 固定运行时 |
| `pnpm install --frozen-lockfile` | 成功，从已锁本地存储复用 266 包；根清单/锁文件未改 |
| `pnpm typecheck` | 通过；[日志](./typecheck.log) |
| `pnpm lint` | 通过；包括 N01 contracts 静态依赖边界；[日志](./lint.log) |
| `pnpm test` | 3 文件、40/40 通过；N03 27 项与已有 contracts 13 项；[日志](./tests.log) |
| `pnpm build` | Vite 浏览器壳与 esbuild 后端壳通过；完整运行路由装配仍属 G01；[日志](./build.log) |
| runtime 源码静态导入审阅 | 仅 `@agent-learning/contracts`、`node:crypto`、本模块相对导入，无课程/关卡、供应商或 N02 实现；[导入清单](./imports.log) |
| `git diff --check` / staged check | 通过；只提交 packages/runtime 与 N03 work-products/handoff |

## 行为事实

- start 返回前没有执行能力；固定输入后续被调用方修改不影响执行。分支只执行所选出口，input/state/output 解析与报告 schema 有断言。
- 每运行 Agent ID 独立；节点激活 ID 唯一。并行运行读取自己提交的 messages state，readState 返回副本，外部修改 report 不能污染仓库。
- 两轮循环 body 输出确实分别为 1、2；区域外支配输出保持可读。第二轮跳过 producer 时，即便测试故意给伪造可用性证明，也因旧输出失效报 INPUT_UNAVAILABLE，不取第一轮默认值。嵌套循环验证外循环重启时内循环迭代从 0 重建。
- 每会话 1 活动+2 排队、进程 2 活动，有容量诊断且 retryable。排队取消零步骤，取消活动立即释放名额，即便旧能力 Promise 仍未结束，排队运行可完成。
- 外部等待取消立即触发外部 AbortSignal，wait 给 cancelled 定稿；sent 调用转 incomplete、不退次数。迟到 completed 记录仅成为旧激活事件和 LATE_CALL_RESULT，报告全等、state 不写、后继节点不启动、run.completed 只有一个。
- wait 的独立 signal 只停止观察，能力保留的过期激活句柄不能在后继期间再发调用。重复 stop 保持终态；会话批量取消与主机 interrupted 有验证。
- 模型/工具在同一能力中共享运行预算；第二个超额模型调用零发送，即使能力吞掉限额异常也不能提交 state。授权在每次调用前检查，generation 撤销在第二次调用前拒绝且不增预算。
- 无限循环在第 3 个激活后达到配置上限。上下文按 Unicode code points（Hello 加空格及地球字符共 7）校验，输出 token 超限零适配调用。未知 toolCalls 能力在纯 describeBinding 后拒绝，没有探测调用。
- 虚拟时间验证整次时长终止 failed 与外部调用超时 interrupted，忽略 signal 的假适配器均不会阻塞 wait。结构化供应商 429 保留 providerStatus 与 retryable，不猜宕机。
- 外部可信记录的 run/Agent/activation/binding/kind/origin 由后端运行上下文覆盖，测试适配伪称 real 仍记录 test。单次用量缺失或后续调用中断使总 usage 保持 null。
- 事件单调 seq、唯一 eventId、准确 retention gap、afterSeq=nextSeq 无新事件语义有断言。未知展示类型/版本可保留，未知执行版本不能 start。大内容在脱敏后另存引用；redactor 异常或残留敏感字段关闭该内容。终态保留到期后报告、事件与查询同时失效，不重发执行。

## 修复过程与边界

第一轮 23 项针对性行为全部通过；随后修复两个测试 Mock 泛型推断问题，并增加取消释放名额、来源覆盖、部分用量与中断用量的实质性断言。用量修复避免把仅已返回调用的 token 数展示成整次总量。最终类型、lint 和 40 项全仓测试通过。

本节点只用显式 test capability / test adapter、可控 Promise 与虚拟时间，没有读取个人/环境 key、没有外网或付费模型请求。未做 N02 实际能力、N04 真实传输、N05 环境/判定或浏览器联验；完整组装由 G01/G02 负责。RuntimeService 不提供会话/HTTP 鉴权路由，调用方须固定 credential generation 并检查报告、事件及内容引用归属。

所有验证为后台命令，未使用 Computer Use、前台窗口、键鼠、显示/输入/辅助功能设置。用户桌面未被操作。
