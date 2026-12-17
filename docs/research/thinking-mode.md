# 各家模型服务的思考模式

核查日期：2026-12-16。只读了各家的官方文档，**没有用真实 key 调用过**。代码在 `packages/integrations/src/thinking.ts`，服务商改了接口就一起改。

## 没有统一的写法

四件事各家都不一样：怎么开关、有哪些强度、思考放在哪个字段、要不要传回去。所以做法是：

- 学习者没选，就什么参数都不发，按服务商的默认来。
- 选了强度，发顶层的 `reasoning_effort`。开关按服务分开写。
- 收到的思考按原来的字段名存下来，以后每条模型消息都原样带回去。

## 开关、强度和字段

| 服务 | 开关 | 默认 | 强度 | 思考的字段 |
| --- | --- | --- | --- | --- |
| [DeepSeek](https://api-docs.deepseek.com/guides/thinking_mode) | `thinking.type` | 开，强度 high | `none`、`low`、`high`、`max`；`medium`、`xhigh` 当作 high | `reasoning_content` |
| [Command Code](https://commandcode.ai/docs/provider) | 文档没写。我们发 `reasoning_effort: "off"` 关闭，来自它的型号登记 | 没写 | 没写 | 没写 |
| [Kimi](https://platform.kimi.ai/docs/guide/use-thinking-models) | K2.6 用 `thinking.type`；K3 一直开着，不收这个参数 | 开 | 只有 K3：`low`、`high`、`max` | `reasoning_content` |
| [阿里云百炼](https://help.aliyun.com/zh/model-studio/deep-thinking) | `enable_thinking` | 看型号 | 看型号 | `reasoning_content` |
| [硅基流动](https://docs.siliconflow.cn/docs/api/chat-completions-post) | `enable_thinking`，只有列出的型号 | 看型号 | 国内版有 `high`、`max` | `reasoning_content` |
| [OpenAI](https://developers.openai.com/api/docs/guides/reasoning)（走 Responses 接口） | 只有强度，`reasoning.effort` 填 `none` 是关；GPT-6 Astra 等关不掉，填了报 400 | 看型号，多为 medium | `none` 到 `max`，看型号 | 原文不给，只给摘要和加密的内容 |
| [OpenRouter](https://openrouter.ai/docs/guides/best-practices/reasoning-tokens) | `reasoning.enabled` | 看型号 | `none` 到 `max` | `reasoning` 和 `reasoning_details` |
| [Gemini 兼容接口](https://ai.google.dev/gemini-api/docs/openai) | 只有强度；3 和 4 关不掉 | 开 | `minimal` 到 `high` | 默认不返回 |
| [MiniMax](https://platform.minimax.io/docs/api-reference/text-openai-api) | `thinking.type`；M4 关不掉 | 看型号 | `low` 到 `max` | `reasoning_content` |
| [百度千帆](https://cloud.baidu.com/doc/qianfan-docs/s/Wm95lyynv) | `thinking.type` 或 `enable_thinking`，看型号。我们发前一种 | 看型号 | 多为 `high`、`max` | `reasoning_content` |
| [阶跃星辰](https://platform.stepfun.com/docs/zh/api-reference/chat/chat-completion-create) | 只有强度 | 没写 | `low`、`medium`、`high`，Step 5 多两档 | 两个字段都给，内容一样 |
| [小米 MiMo](https://mimo.mi.com/docs/zh-CN/quick-start/usage-guide/text-generation/deep-thinking) | `thinking.type` | 开 | 没有 | `reasoning_content` |
| [xAI](https://docs.x.ai/developers/model-capabilities/text/reasoning) | 只有强度，`none` 只有 grok-4.3 收 | 看型号 | `low` 到 `high`，4.6 起有 `xhigh` | `reasoning_content` |
| [Groq](https://console.groq.com/docs/reasoning) | 只有强度 | 看型号 | 看型号，不认识的报 400 | `reasoning`，或者写在正文开头的 `<think>` 里 |
| [Together AI](https://docs.together.ai/docs/inference/chat/reasoning) | `reasoning.enabled` | 看型号 | `low`、`medium`、`high` | 看型号 |
| [Fireworks AI](https://docs.fireworks.ai/guides/reasoning) | 强度或 `thinking`，一起发会报错 | 没写 | `none` 到 `max` | `reasoning_content` |
| [魔搭](https://www.modelscope.cn/docs/model-service/API-Inference/intro) | 文档没写，我们按 `enable_thinking` 发 | 没写 | 没写 | 没写 |

## 传回去的要求

- **DeepSeek**：请求里带工具时，之前每一条模型消息都要有 `reasoning_content`，没用工具的那几条也要，少了报 400。不带工具时会忽略它。中途才打开思考时，以前的消息没有这个字段，我们补成空字符串。文档没写这种情况，**要用真实 key 试**。
- **小米 MiMo**：带工具请求的消息要传回思考，少了报 400。
- **Gemini**：工具请求上的 `extra_content.google.thought_signature` 要原样传回，少了报 400。字段的位置是在 Google Cloud 的文档里确认的，Gemini API 自己的文档没写清。
- **Kimi、MiniMax、Fireworks、OpenRouter、Together**：都要求或建议把整条消息原样传回。
- **OpenAI**（Responses 接口）：带着工具请求的思考要和工具结果一起传回。我们不让它存对话，所以把加密的思考原样带上，顺序不能变。

## 一次要留多少 token

2026-12-17 查的。思考用多少由型号和强度决定，差得很多，所以上限不能按某一个型号量。

- Artificial Analysis 测 GPT-5 的四档强度，最低和最高的 token 用量[差 23 倍](https://artificialanalysis.ai/articles/gpt-5-benchmarks-and-analysis)。
- OpenAI 说一次思考从几百到几万 token 不等，[建议至少给思考和回答留 25,000](https://developers.openai.com/api/docs/guides/reasoning)。
- Kimi [建议 `max_tokens` 至少 16,000](https://platform.kimi.ai/docs/guide/use-thinking-models)。
- OpenRouter 按 `max_tokens` 的比例[分给思考](https://openrouter.ai/docs/guides/best-practices/reasoning-tokens)：max 和 xhigh 约 95%，high 约 80%，medium 约 50%。所以上限调大，思考也会跟着变长。
- DeepSeek 一次最多能写 [384K](https://api-docs.deepseek.com/quick_start/pricing)。别家有的型号小得多，`max_tokens` 超过型号的上限时，阿里云百炼会[直接报错](https://www.alibabacloud.com/help/en/model-studio/error-code)。

我们的默认值是 32768，最多能调到 131072。课程里的各项上限怎么定的，见[实施计划 9.18](../plans/browser-only/implementation-plan.md)。

## 另外要知道的

- **OpenAI 为什么单独走 Responses 接口**（2026-12-17 加上）：
  - GPT-5.4 起，Chat Completions 上只有 `reasoning_effort: "none"` 才能用工具（[迁移说明](https://developers.openai.com/api/docs/guides/migrate-to-responses)）。GPT-6 Astra 和 GPT-6.1 Sol 在那里完全不能用工具（[思考说明](https://developers.openai.com/api/docs/guides/reasoning)）。Responses 接口没有这个限制，Codex 走的也是它。
  - 在 Edge 里用无效的 key 调用过：网页能读到它的回复，跨域预检也放行。**没有用真实 key 跑过。**
  - 请求和事件的字段照[官方 SDK 的类型定义](https://github.com/openai/openai-node/blob/master/src/resources/responses/responses.ts)写。
  - 思考摘要要账号先验证过组织才给，没验证过会报 400，`param` 是 `reasoning.summary`。这一条来自[别的项目的报错记录](https://github.com/BerriAI/litellm/issues/16032)，官方文档只说“可能需要验证”。
- **“开着思考就不能用工具”，别家没有查到同样的限制。**
- **xAI 的 Chat Completions 没有地方放加密的思考**，所以每一步都看不到上一步的思考，它的 Responses 接口才有。文档没说思考和工具不能一起用。
- **思考算不算进单次回复上限**：多数服务算。硅基流动国内版和 xAI 不算。
- **`temperature`、`topP`**：开着思考时，DeepSeek 忽略它们，Kimi 和 OpenAI 会报错。学习者不填就不发。
- **思考用了多少 token**：多数服务写在 `usage.completion_tokens_details.reasoning_tokens` 里。
