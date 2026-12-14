# N02 交接：能力、编译与代码投影

状态：节点范围已完成，N01 依赖修复已复验，待 Manager 接受。

- 分支：`codex/v0.1-local-first-three-N02`
- 工作树：`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N02`
- node_base_commit：`d4d669b6ed4eb2753965d92c2ff18bcc3db49d66`
- 首次实现 result：`d1e106ce36e6c9b34f43ec394477b16379f5b6fd`
- 已合入依赖候选：`6e017d16e1d1a1d47e99e52b84a7e65d8dab312a`（N01 JSON 修复与已接受 N03）
- 最终 result：`47e047153b1bee7a0d136cd3e5b9f4d087c6e0aa`
- 本文件独立提交，引用上面已核验结果；不修改产品源码。

## 交付与接法

`packages/capabilities/src/index.ts` 导出 createCapabilityRegistry、StaticCapabilityRegistry、builtinRegistrations 与配置 validators。注册全部固定 `1.0.0`：messages.build、llm.call、tools.requests、tools.execute、messages.appendToolResults、state.write、branch、finish；conversation.call 是具名输入/输出的可展开消息构建加一次模型调用。每项具备实际 validator、公开 config/port schema、呈现字段、投影及 executor/expansion。Skill 与上下文策略只保留 contracts 注册协议，没有空执行注册。精确端口/配置表见 [能力 README](../../../../packages/capabilities/README.md)。

`packages/authoring/src/index.ts` 导出 compile、validate、compileForExecution、renderCode、expandFlow、createProjectionHelpers、messageHistoryPolicies。图编译包括控制出口覆盖、版本/规则/绑定、复合命名空间、支配回边与嵌套自然循环、每条路径 output/state 输入可用性、不可变 Program 与依赖内容。循环输入证明会在回边清除区域输出；跨轮累计只允许显式 state。详细接口见 [方案构建 README](../../../../packages/authoring/README.md)。

**启动边界必须使用完整可信上下文。** 编辑用 compile/validate 可在没有任务输入与 starter 时给纯结构诊断，它的成功不代表正式运行已授权。正式启动用 compileForExecution，类型和运行时都要求后端 baseline、bindingDescriptions 和 fixedInput；缺项拒绝，unknown/unsupported 所需能力拒绝，固定任务路径/类型和不可编辑字段拒绝。G01/N05 使用可信 rules、同一次后端返回的 solution/Program/SourceMap 形成 PreparedRun/EvaluationSnapshot，仍需应用会话授权。不能接受客户端上传 Program 或用纯编辑成功替代启动校验。

messages.build 的 autoHistory 是明确配置的工作区保存策略，可用 messageHistoryPolicies 读取。能力不会自己保存 ConversationRevision、补旧历史、调用下一轮或重试。llm.call 只请求一次，工具结果只有显式 append 才进入新消息；第三关 fixture 在工具结果后 finish。tools.execute 对全批数量/ID/名称/参数预检，任一失败全部不执行，返回关联 ID 的 error results；受控门禁异常传播至 N03。

SourceMap.entries 同时提供 userNodeId、展开 nodeId、componentPath、相对原语配置的 configPath、slotId 与 solution.ts 代码范围。inputAvailability 每项对应 output 端口引用，regionIds 为生产节点所属区域；loopRegions 的回边/父区域由 N03 消费。框架不缓存上次迭代输出作为新迭代默认值。

投影代码用相同 Program 与 projectNode，导出 program、projectedCapabilities(helpers)、start(prepared,runtime,dependencies,helpers)。helpers 由 createProjectionHelpers(registry) 创建；start 仍调用注入的同一 RuntimeService，helper 只替换单步回调。配置相同的不同节点按当前已解析端口输入执行，常量也不从别的节点复用。模型 key 只有会话凭据占位符。没有第二套调度器。

共同 fixture 位于 `packages/authoring/fixtures/index.ts`，不在生产入口导出：connectModelFixture、composeMessagesFixture、callToolsFixture、compositeFixture、toolLoopFixture、nestedLoopFixture；fixtureRules(true) 明确打开内部循环预算。G02 可用 createCapabilityRegistry + 这些 Program + 注入测试 adapter，分别对直接注册与生成投影 helper 在同一 RuntimeService 运行做完整可观察行为对比。

## 证据与命令

- `pnpm install --frozen-lockfile` 成功；未修改根清单、锁、contracts 或 runtime。
- 首次最终源码 `pnpm check` 全通过：lint、typecheck、45/45 tests（N02 32 + 当时 contracts 13）、Vite/esbuild build。
- 合入 N01 修复后定向 `pnpm exec vitest run packages/capabilities packages/authoring` 32/32，typecheck 与 lint 通过；未重复无关 build/start。
- 生成 TypeScript 经真实 Compiler API 语义类型检查，并实际 import/执行 projected callbacks；手工/复合四组实际请求完全相同，模型各 1、工具各 0、显式激活各 3、无状态变化。没有只比字符串。
- capture-evidence 脚本产生四份代码和 observations.json，已按新依赖重生成；`git diff --cached --check` 最终通过（仅规范化了日志末尾空行）。

原始命令输出、实际请求/次数与边界说明在 [验证记录](../../../work-products/v0.1-local-first-three/N02/verification.md)；[observations.json](../../../work-products/v0.1-local-first-three/N02/observations.json) 区分实际激活记录与仅编译的 loop/nested-loop 元数据。

## 依赖缺陷处理与未验项

施工发现 shared Zod JSON 静默丢弃 own `__proto__` 键，先在 N02 加解析前后数据比较/字段级 SCHEMA_DATA_CHANGED，并给 Manager 具体反例。N01 已在转换前统一拒绝 JSON_RESERVED_KEY；刷新后同一用例验证 SOLUTION_SCHEMA 携带该共享信息和完整路径。此共享草稿/存档风险已由 N01 修复，N02 保留防静默变化的第二道防线。

N03 队列/循环激活/预算取消与投影 start 的完整联合运行仍留 G02；本节点只做固定激活和编译元数据验证。没有真实模型凭据/额度，不寻找个人 key、不发付费请求。没有浏览器/原生文件授权 UI 验收，不操作前台、键鼠或桌面设置。所有本节点命令均后台执行。已达到规定节点验证，不追加不相关验证。
