# Command Code V4.1 Flash 定向接入交接

核查日期：2026-10-10。Owner 仅修改 integrations 模型支持、受控验证和接入说明；没有读取认证文件或真实 key，没有发送模型 POST、没有额外付费调用。该交接不是 G01 真实验收结果。

## 实现范围

只给 HTTPS `api.commandcode.ai` 的 `/provider/v1`、`/provider/v1/`、`/provider/v1/chat/completions` 与精确 `deepseek/deepseek-v4.1-flash` 组合声明 toolCalls/jsonOutput known。查询、fragment、其他路径、host、型号或 fast 变体不取得此支持；原有配置校验继续拒绝非法 URL。describeBinding 与 serializeChatRequestBody 共用纯策略，避免能力已知和序列化参数不一致。已支持的官方 DeepSeek Flash/旧名仍发送 thinking.disabled。

Command Code 组合固定发送 `reasoning_effort: "off"`，不因 options.thinking 缺省而依赖服务默认值；enabled 仍拒绝。保留 stream=true、include_usage、json_object、原工具声明和 max_tokens=请求上限，不增加 SDK、重试或思考内容回放。固定凭据 origin/generation、公网 DNS/socket、模型禁止跳转与公开课程限制不变。

## 官方依据与推断限度

- [Command Code Provider API](https://commandcode.ai/docs/provider)：公布精确 Chat Completions URL、采用 OpenAI schema，支持 stream=true 与最终 usage 分片。页面未明确描述 thinking 扩展字段或 reasoning_effort:none 的透传。
- [Command Code 模型目录](https://commandcode.ai/docs/reference/cli/models)与[公开 API 目录](https://api.commandcode.ai/provider/v1/models)：存在精确 `deepseek/deepseek-v4.1-flash`；公开目录声明 `/chat/completions`、`/responses`，context_length=1,000,000。这是官方声明窗口，未验证当前路由的实际输入/输出组合限制，目录没有 max_output 字段。
- 官方发布 [command-code@1.79.2 tarball](https://registry.npmjs.org/command-code/-/command-code-1.79.2.tgz)，只下载并静态读取、没有安装/执行。`dist/cli.mjs` SHA256 为 `d976c2ad89f93a2b81af4d150dca99aeedfd679f15e8b8c032314e61e484da7b`。其精确 V4.1 Flash registry 的 reasoningEfforts 为 off/low/high/max；Command Code 自身 transport 将受 registry 接受的 effort 原样写入 reasoning_effort。该 CLI transport 使用 `/alpha/generate`，所以它本身不能证明 Provider 路由透传。官方 [changelog](https://commandcode.ai/changelog) v1.73.3 与桌面 v0.1.46 发布了 DeepSeek 关闭思考能力。
- [官方仓库 #985](https://github.com/CommandCodeAI/command-code/issues/985)（2026-10-04 用户报告，无维护者确认）：Provider 接受 off 枚举，none 400，旧 V4 Flash + off 200。这是当前兼容风险线索，不能当作我们精确 V4.1 的实测。结合官方精确 registry，使用 off 是定向适配的推断；没有把官方 DeepSeek 的 none 外推到 Command Code。
- [DeepSeek 模型说明](https://api-docs.deepseek.com/quick_start/pricing/)将官方 deepseek-flash 对应 DeepSeek-V4.1-Flash，声明 1M context、最高384K output、工具与 JSON 支持；[Chat Completions](https://api-docs.deepseek.com/api/create-chat-completion/)允许 max_tokens 1..393216、thinking.disabled 和 reasoning_effort:none。这是上游官方 API 的限制和能力，与 Command Code 当前路由实际限制区分。工具/JSON known 的依据是 Command Code 标准 schema 加精确上游功能文档；仍需真实功能验收。
- [DeepSeek 思考模式](https://api-docs.deepseek.com/guides/thinking_mode/)说明默认启用思考和工具循环的 reasoning_content 回传要求。[#697](https://github.com/CommandCodeAI/command-code/issues/697)记录旧 thinking.disabled 在 Provider 的不一致报告。我们没有扩展思考模式的回放架构。

这些来源不会改变第五关公开 context 或输出固定 4096 的要求。容量测量仍使用同一 serializer，不能用目录 1M 或上游384K放宽平台限制。

## 验证

`pnpm exec vitest run packages/integrations/tests/commandcode-model.test.ts packages/integrations/tests/model.test.ts packages/integrations/tests/network.test.ts packages/integrations/tests/tool-loop.test.ts packages/integrations/tests/level05-context-sizing.test.ts`：5 files、89 tests passed。

`pnpm exec tsc --noEmit` 与 `pnpm exec eslint packages/integrations/src/model.ts packages/integrations/tests/fixtures.ts packages/integrations/tests/commandcode-model.test.ts`：通过。`node scripts/check-boundaries.mjs` 与 `git diff --check`：通过。使用 Node24.19.0、Manager 的 pnpm11.19.0，锁未升级。

新增19项通过现有 testing factory 的 credential vault、公网 transport/DNS 与实际 Chat adapter 验证精确匹配、标准 JSON/SSE/usage、工具分片与null assistant工具续调、4096 wire输出限制、enabled和超额拒绝、未知型号/路径不升支持、私网DNS/凭据origin拒绝、HTTP400单次发送。旧官方 provider 与网络边界定向回归同时通过。受控结果全部 origin=test，不能作为真实调用证据。

## 剩余真实验证建议

优先在已批准 R4 A 真课程请求中观测：固定精确绑定与 serializer 的 off/max_tokens=4096；首次模型发工具请求、回传真实工具正文后下一次模型继续；最终 JSON、finish_reason 与标准 input/output/total 用量。真实工具续调和 JSON 成功是功能证据，不表示 off 实际产生零 reasoning token。当前 ModelResponse 不保留原 usage.completion_tokens_details.reasoning_tokens，真实实际思考量记 unknown，不扩公共协议。

不建议独立两次探针：课程原本需要的首次与工具续调请求可覆盖关键风险。若实际请求返回400或工具续调失败，保留已发送证据和预算，不自动重试、不改提示词/题量/judge，交 Manager 决定后续预算门。官方仓库关于工具续轮与精确 V4.1 首包延迟的报告提示剩余不确定性，但不据此延长固定超时。Owner 没有证明服务参数必然生效。
