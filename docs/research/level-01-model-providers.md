# 第一关模型服务候选核查

查询日期：2026-09-07。本文保留当时的官方资料快照与候选比较，不代表真实服务验收结果。

后续更新（2026-09-24）：DeepSeek 已发布 V4.1 Flash，官方 API 名称改为 `deepseek-flash`；旧名 `deepseek-v4-flash` 仅作临时兼容路由。当前项目教学样例已使用新名称。下文模型名和价格仍是 2026-09-07 的历史快照；实时配置及价格请以[首次调用 API](https://api-docs.deepseek.com/zh-cn/)和[模型与价格](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/)为准。

设计更新（2026-09-09）：已确认 DeepSeek 官方 `deepseek-v4-flash` 为教学样例，首版采用 OpenAI 兼容 Chat Completions 格式，样例关闭思考模式。具体决定见 [第一关设计](../levels/01-connect-model.md)；下文“初步建议”记录调研时的推荐依据，其他候选未被确认为额外教学样例。

范围限于 DeepSeek 官方服务与硅基流动中国站。证据来自公开官方文档和网站；本次仅验证文档及公开页面能否读取，没有注册、登录、充值、创建密钥或调用模型 API，也没有做中国大陆网络连通性测试。页面可读取不等于大陆实际使用已经验证。

## 初步建议，待用户决定

建议优先将 **DeepSeek 官方服务 + `deepseek-v4-flash`** 作为第一关完整教学样例的候选：官方集中提供服务地址、模型名称、价格表与工具调用文档，信息路径较短；目前文档所列 Flash 单价低于 Pro。硅基流动作为另一候选，提供多厂商模型选择和相同形态的对话接口，但其公开模型卡片与价格中心存在价格不一致，教学中的具体费用应优先核对价格中心和实际控制台。[D1][D2][D4][S4][S5][S6]

两家官方均说明支持 OpenAI 兼容的 Chat Completions 形态，因此可以把这一接口形态列为首版单协议的候选。这里依据两家服务商自己的兼容声明，不判断 OpenAI 原生 API 的产品选择。兼容不能理解为所有模型、参数完全相同；例如思考开关和思考 token 限制需要按服务商核对。[D1][D5][S1][S7]

## 按筛选条件比较

| 项目 | DeepSeek 官方服务 | 硅基流动中国站 |
| --- | --- | --- |
| 大陆新手使用条件 | 官方中文文档及 API 控制台；官方 FAQ 说明支付宝、微信充值。大陆网络实际可用性未测。[D1][D3] | 中国站登录页显示 +86 手机号、微信及邮箱登录；官方明确支付宝、微信支付。大陆网络实际可用性未测。[S1][S2][S8] |
| 注册与登录入口 | `https://platform.deepseek.com/`。该入口本次返回客户端页面，未操作注册流程；具体账号注册步骤待控制台验证。[D1] | `https://cloud.siliconflow.cn/`；快速上手写明短信、邮箱登录。实际未登录页面还展示微信入口。[S1][S8] |
| API key 入口 | `https://platform.deepseek.com/api_keys`，由首次调用文档直接链接。[D1] | `https://cloud.siliconflow.cn/account/ak`，文档要求点击“新建 API 密钥”。[S1] |
| 充值入口与前置步骤 | FAQ 给出 `https://platform.deepseek.com/top_up`，在线充值前需完成实名认证。[D3] | 控制台左侧“实名认证”→“余额充值”→“在线充值”。未实名不能充值；个人认证包含手机支付宝人脸识别，官方不对未成年人提供在线实名认证。[S2][S3] |
| 常用国内支付方式 | 官方 FAQ 明确“支付宝/微信”在线充值。[D3] | 在线充值支持支付宝，以及“其他支付方式”中的微信支付。[S2] |
| 最低充值额 | **未知**：已核查公开资料未找到明确下限，未进入登录后的充值表单。不能宣传“1 元即可”等具体金额。 | **未知**：文档允许自定义金额，并称在线充值适用于小额或中额充值，但未给出单次最低充值额。自动充值的余额阈值不等于手动充值最低金额。[S2] |
| base URL | `https://api.deepseek.com`；对话请求地址为 `https://api.deepseek.com/chat/completions`。[D1] | `https://api.siliconflow.cn/v1`；对话请求地址为 `https://api.siliconflow.cn/v1/chat/completions`。[S1][S7] |
| 文本与未来工具调用候选 | `deepseek-v4-flash`，官方表列版本为 DeepSeek-V4-Flash-0731；另有 `deepseek-v4-pro`。两者均支持 Tool Calls。[D1][D2] | `deepseek-ai/DeepSeek-V4-Flash`：API 文档文本请求与工具调用例子均使用此名称，公开模型中心也标注工具调用。另一个有明确官方工具调用样例的候选是 `Pro/zai-org/GLM-5.1`。[S4][S6][S7] |
| 兼容范围证据 | 首次调用页声明 OpenAI/Anthropic 格式兼容，并给出 `chat.completions.create` 与 HTTP 示例。[D1] | 快速上手页说明支持 OpenAI 库及大多数相关参数；API 文档提供 Chat Completions、流式响应、`tools`。[S1][S7] |
| 查看用量 | FAQ 链接 `https://platform.deepseek.com/usage`；充值结果入口为 `https://platform.deepseek.com/transactions`。未登录验证页面布局。[D3] | 财务文档说明从控制台左侧“费用账单”查看使用账单。未登录验证页面布局。[S2] |

## 公开价格快照

以下均为人民币／百万 tokens，仅记录查询时的公开数值，不能作为固定价格承诺；不含最低充值金额判断。

### DeepSeek

来源：[官方模型与价格页][D2]。

| 模型 | 时段 | 输入，缓存命中 | 输入，缓存未命中 | 输出 |
| --- | --- | ---: | ---: | ---: |
| `deepseek-v4-flash` | 空闲 | ¥0.05 | ¥1.50 | ¥4.50 |
| `deepseek-v4-flash` | 高峰 | ¥0.10 | ¥3.00 | ¥9.00 |
| `deepseek-v4-pro` | 空闲 | ¥0.15 | ¥4.50 | ¥13.50 |
| `deepseek-v4-pro` | 高峰 | ¥0.30 | ¥9.00 | ¥27.00 |

官方将高峰定义为北京时间周一至周五 9:00–12:00、14:00–18:00，其余为空闲。按输入与输出 token 消耗量及对应单价扣减余额；充值余额和赠送余额并存时优先扣赠送余额。该扣费规则不代表所有新账号都能获得赠送余额。[D2]

### 硅基流动

来源：[官方价格中心][S5]。其中 DeepSeek-V4-Flash 的时段按页面原文记录，本次读取内容未明确时区，不能套用 DeepSeek 官方的高峰定义。

| 模型 | 条件 | 输入 | 输出 | 缓存价格 |
| --- | --- | ---: | ---: | ---: |
| `deepseek-ai/DeepSeek-V4-Flash` | 费用发生时段 2 点～8 点 | ¥1.50 | ¥4.50 | ¥0.15 |
| `deepseek-ai/DeepSeek-V4-Flash` | 费用发生时段 0 点～2 点／8 点～24 点 | ¥3.00 | ¥9.00 | ¥0.30 |
| `Pro/zai-org/GLM-5.1` | 输入长度 `[0, 32k)` | ¥6.00 | ¥24.00 | ¥1.30 |
| `Pro/zai-org/GLM-5.1` | 输入长度 `[32k, +∞)` | ¥8.00 | ¥28.00 | ¥2.00 |

公开价格中心对对话模型分别列输入、输出和缓存价格，因此教学费用说明需要分别考虑输入与输出消耗，不能只展示一个笼统的“每百万 token 价格”。[S5]

**官方页面存在差异：**同次查询中，模型中心的 DeepSeek-V4-Flash 卡片显示输入 ¥1、输出 ¥2；GLM-5.1 卡片显示输入 ¥6、输出 ¥28，均不能完整对应上表。不能把模型卡价格与价格中心表格混用，也不能以卡片数字保证实际扣费；若选硅基流动，应在编写正式充值教程时复核当前控制台的模型详情与账单。[S5][S6]

## 对第一关设计的影响

- “如何获取 API key？”教学页应覆盖控制台登录、可能需要的实名认证、充值、创建 key、查看用量，最后返回配置表单。两家文档都把实名认证列在在线充值前；具体页面流程尚未实操。[D3][S2][S3]
- base URL 与完整请求 URL 应分别解释。按上表手填 base URL，不应让新手把 `/chat/completions` 填入同一个字段；两家 base URL 是否带 `/v1` 也不同。[D1][S1][S7]
- 若选 DeepSeek，当前模型名应从实时官方文档取值。当前公开表格为 `deepseek-v4-flash` / `deepseek-v4-pro`，不应凭旧教程假定其他别名仍可用。[D1][D2]
- DeepSeek 思考模式默认开启；官方允许 `thinking: {type: "disabled"}`。建议第一关考虑明确关闭思考以简化首次调用，但这属于待确认的实现建议。后续若开启思考且请求携带 `tools`，官方要求后续请求完整回传 `reasoning_content`，否则可能报 400。[D5]
- 硅基流动采用 `enable_thinking`、`thinking_budget` 等字段，且 API 文档说明 `max_tokens` 不包含思维链部分。因此“首版支持一种协议”仍需要界定支持哪些参数，不能自动承诺统一的思考开关或统一的总输出预算。[S7]
- 本次没有真实请求、延迟、失败率、支付到账或 tool call 行为的实测证据。教程发布前的真实接入验收仍待完成；这不影响先讨论入口、任务和通关反馈设计。

## 来源与读取说明

所有来源查询于 2026-09-07。DeepSeek FAQ 首页只返回客户端页面，本次读取其首页直接引用的公开静态 JS 中内嵌的中文 FAQ 文本，没有执行该脚本或调用账户接口。硅基流动旧 `/cn/` 文档地址会转至 `/docs/`，下列采用实际返回的规范地址。硅基流动登录后的模型广场跳转到登录页，但官网的公开模型中心与价格中心可直接读取。

- [D1：DeepSeek 首次调用 API][D1]。包括平台入口、key 链接、base URL、模型名与对话示例。
- [D2：DeepSeek 模型与价格][D2]。包括模型能力、价格、时段和扣费规则。
- [D3：DeepSeek 官方 FAQ，API 相关][D3]。充值与用量事实来自首页引用的[公开 FAQ 静态资源](https://static.deepseek.com/faq/static/main.d7e066fb1b.js)，其中“如何充值”明确写有实名认证及支付宝／微信。
- [D4：DeepSeek Tool Calls][D4]。
- [D5：DeepSeek 思考模式][D5]。
- [S1：硅基流动快速上手][S1]。
- [S2：硅基流动财务相关][S2]。
- [S3：硅基流动实名认证][S3]。
- [S4：硅基流动 Function Calling][S4]。
- [S5：硅基流动公开价格中心][S5]。
- [S6：硅基流动公开模型中心][S6]。
- [S7：硅基流动创建对话请求 API][S7]。
- [S8：硅基流动模型广场入口][S8]。未登录访问会跳转至官方统一登录页；仅用于核对登录入口，未验证账号权限。

[D1]: https://api-docs.deepseek.com/zh-cn/
[D2]: https://api-docs.deepseek.com/zh-cn/quick_start/pricing
[D3]: https://static.deepseek.com/faq/index.html?lang=zh#/category/4
[D4]: https://api-docs.deepseek.com/zh-cn/guides/tool_calls/
[D5]: https://api-docs.deepseek.com/zh-cn/guides/thinking_mode
[S1]: https://docs.siliconflow.cn/docs/userguide/quickstart
[S2]: https://docs.siliconflow.cn/docs/userguide/faqs/misc_finance
[S3]: https://docs.siliconflow.cn/docs/userguide/faqs/authentication
[S4]: https://docs.siliconflow.cn/docs/userguide/guides/function-calling
[S5]: https://www.siliconflow.cn/pricing
[S6]: https://www.siliconflow.cn/models
[S7]: https://docs.siliconflow.cn/docs/api/chat-completions-post
[S8]: https://cloud.siliconflow.cn/models
