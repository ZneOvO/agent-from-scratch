# 第四关工具消息回传核查

核查日期：2026-09-24。仅检查本地代码、架构与 DeepSeek 官方文档；未调用模型或付费服务，未运行应用测试。本记录支持设计讨论，不代表第四关已实现。

设计状态更新（2026-09-30）：用户已确认第四关 Q3–Q6，包括显式成组回传及同次多请求顺序执行。以下核查日期和验证范围不变。

## 消息与执行顺序

[DeepSeek Tool Calls](https://api-docs.deepseek.com/guides/tool_calls/) 示例保留完整的助手工具请求消息，并将工具结果以 `tool` 消息追加，通过 `tool_call_id` 关联原请求。不能只把网页正文回传而丢失原始工具调用关系。

[官方循环样例](https://api-docs.deepseek.com/api_samples/thinking_mode_api_example_tool_call/) 遍历一次响应的全部工具请求，逐项执行、追加对应结果，再发起下一次模型请求。因此，同次多请求可以按顺序执行、收齐结果后继续模型调用；模型一次提出多个请求不代表平台必须并发执行。

该官方循环样例启用思考模式，另有保留 `reasoning_content` 的要求；当前项目沿用关闭思考的教学配置，本次不能据此宣称项目已支持思考模式工具循环。

[Chat Completions API](https://api-docs.deepseek.com/api/create-chat-completion/) 的 `tool_choice: auto` 和 `required` 允许一个或多个调用；本次查阅未见 `parallel_tool_calls` 参数，不能把 `parallel_tool_calls: false` 当作已经验证的单调用保证。

## 本地能力与产品边界

- [能力原语](../../packages/capabilities/src/primitives.ts)：`executeTools` 先检查整批请求，再按数组顺序逐个执行；`appendToolResults` 检查各工具调用 ID 恰好对应一个结果，追加原助手消息和对应工具消息。参数预检失败及运行错误的课程处理仍需按关卡决定。
- [内部循环样例](../../packages/authoring/fixtures/index.ts)：已有工具请求判断、执行、追加消息、写回历史与返回模型调用的流程；内部样例的工具请求上限仍须与后续关卡设计分别看待。
- [方案构建约定](../architecture-modules/03-authoring.md)：控制连接和数据连接分别表达，跨轮历史显式保存，缺失回传或循环时不由内核补齐。
- [当前编辑器](../../apps/web/src/components/SolutionEditor.tsx)：目前以步骤列表和结构化字段编辑连接。第四关确认的可视接线属于后续产品工作，不能把内部可执行流程样例当作第四关 UI 已交付。

## 对设计讨论的影响

第四关 Q6 已确认逐个执行同次响应中的工具请求、收齐后回传，具有协议与基础能力依据。后续 Q9–Q10 已确认每次响应最多两个请求、整次最多四个；可关联的工具错误作为结果回传，同批有效请求继续处理。这里是设计状态更新，不是对现有代码行为的重新验证；消息关联和循环最终兼容性仍需真实模型验收。
