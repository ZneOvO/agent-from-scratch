# 能力库 v1.0.0

`src/index.ts` 导出 `createCapabilityRegistry()`、`StaticCapabilityRegistry`、`builtinRegistrations()` 与配置 validators。生产注册只有下表九项；测试模型/工具、fixture、未实施的 Skill 和上下文策略均不注册。浏览器读取序列化的 `listDefinitions()`；后端持有执行 registry，不把执行注册入口打进 UI。

| 能力 | 配置 | 输入 → 输出 | 出口 |
| --- | --- | --- | --- |
| messages.build | mode: provided / compose；autoHistory: boolean | provided 使用 messages；compose 使用可选 system/history 与必需 currentInput → messages | next |
| llm.call | bindingId、maxOutputTokens、tools、requiredCapabilities | messages → response、message、text | next |
| tools.requests | 空对象 | response → requests；不完整响应不产生可执行请求 | next |
| tools.execute | bindings: `{name,bindingId,parameters}[]`；maxRequests | requests → results | next |
| messages.appendToolResults | 空对象 | messages、assistant、results → messages | next |
| state.write | key、operation: set / delete | set 需要 value；delete 无需 value → value | next |
| branch | predicate，且 predicate.input 固定为 value | value → value | true / false |
| finish | 空对象 | 可选 value → result | done |
| conversation.call | messages: messages.build 配置；model: llm.call 配置 | 消息组件具名输入 → response、message、text；展开为 messages → call | next |

配置不应用默认值、不进行强转。公开 `configSchema` / 端口 schema 从真实 Zod validator 投影到 contracts 支持的 JSON Schema 子集；正则约束在说明中保留，递归 JSON/schema 结构标明仍由版本化 validator 完整校验。`presentation.fields` 提供真实配置字段、中文标签、说明和控件类型，不包含 React。

消息组件只操作本次输入，保留 role、messageId、顺序和工具关联。autoHistory 是明确的会话保存策略；`authoring.messageHistoryPolicies(solution)` 将其交给工作区。工作区按当前 generation、完整响应与 runId 去重保存历史，原语本身不写会话，不自动补历史或发起下一轮。provided 的消息列表原样复制；compose 依次放入显式 system（包括空字符串）、history 和新的 user。

llm.call 恰好调用一次受控模型句柄，不捕获/重试句柄异常，不追加历史，不执行工具，不重新调用模型。response 保留 complete/incomplete、finishReason、usage 及 callId；text 在 content 为 null 时是空串，不制造答案。

tools.execute 先对整批检查数量、唯一请求 ID、名称、完整 JSON 参数与本层 schema。任一不合法时，全批返回关联请求 ID 的 error results，零工具调用；有效请求才逐个调用受控工具句柄。固定工具 adapter 仍独立检查执行器 schema。异常、预算与取消继续向内核传播；能力不会吞掉错误继续执行。结果展示不等于回传，只有显式 append 节点才追加原 assistant 工具请求与按请求顺序排列的 tool 结果。

state.write 只返回 `stateChanges`，实际提交属于内核。branch 只解释 contracts 的有限谓词。工具次数、模型次数、步骤、取消和总预算由同一内核控制；这里没有调度器或关卡 ID 分支。

所有实现和投影使用同一版本注册。`StaticCapabilityRegistry` 在构造时检查每个注册的 schema、端口 validators、投影和 primitive executor / composite expansion，并拒绝重复 ID+version。扩展包通过 contracts 的注册协议增加真实实现；不注册空执行器占位。
