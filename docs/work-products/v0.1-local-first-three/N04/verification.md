# N04 验证记录

验证日期：2026-09-09。Owner 工作树 `C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N04`；分支 `codex/v0.1-local-first-three-N04`；node_base_commit `6e017d16e1d1a1d47e99e52b84a7e65d8dab312a`。

## 结果

| 检查 | 结果与边界 |
| --- | --- |
| `pnpm install --frozen-lockfile` | 成功，根清单和锁文件无改动 |
| `pnpm typecheck` | 通过，见 typecheck.log |
| `pnpm lint` | 通过，包括 contracts 依赖边界，见 lint.log |
| `pnpm test` | 120/120（原有 contracts/runtime 48；N04 72），见 test.log |
| 最后网络选项收敛后定向测试 | 72/72，见 targeted-test.log；关闭 Undici 额外连接超时，由公开 call AbortSignal 统一控制，限定 HTTP/1.1 保持请求数可控 |
| `pnpm build` | 通过，见 build.log；这是现有应用壳构建，不声称 G01 路由已装配 |
| 生产传输 + Python 官方网页 | 实际 GET/公网 DNS/固定 socket/TLS/Readability 成功，real 工具证据见 python-public-result.json |
| DeepSeek 模型 | 未实测。没有用户专门提供的 key 或费用范围，没有使用环境/个人 key，也没有发收费请求 |

## 回归覆盖

- Chat Completions：UTF-8 被逐字节拆分、文字增量、标准消息 role/tool_call_id、去除内部 messageId、显式 disabled 思考参数、输出 token 上限、正常/length/空文本、结束原因、缺失全部/单项用量、无结束信号的 EOF/DONE/未闭合 SSE、不合法 JSON、多个交错工具分片、保留无效完整参数供执行层诊断、不执行/修复模型工具请求。
- 一次请求与错误：请求参数/能力不支持时无传输；401 密钥、402 余额、明确 model_not_found、未知404地址/资源、429、500及未知400，保留 providerStatus/来源/字段。每例断言传输次数，无自动重试；不公开供应商 raw message/body/cause。
- 取消与凭据：身份、binding、origin、generation、精确 expiresAt 匹配；替换/撤销/到期终止旧 lease；取消/公开60秒超时可立即结束未完成 DNS；部分已接收文字保留于 incomplete 证据；旧授权不随新 key 升级。session dispose 后迟到 redactor 仍过滤旧 key/token。
- 脱敏：真实秘密值的多个编码形态、跨 text delta 边界、工具标识与结束原因、供应商错误、回调及证据。敏感对象字段从普通 JSON 删除；key仅进入显式凭据 bind/resolve/acquire渠道。
- 网络：IPv4/IPv6/映射与过渡段、环回/私网/link-local/metadata/保留/多播、数字/十六进制 URL 绕法、端口/userinfo/协议、混合 DNS、逐跳 DNS 重绑定、固定地址、模拟实际 socket peer 不一致时销毁连接、保留原 TLS hostname、模型重定向不透传key、五跳边界、网络实体/解压双限额、精确边界不截断、畸形 gzip。
- 网页：实际 Readability 标题/正文/代码块、来源链与时间/摘要、404/非 HTML/空正文/JS shell/下载超限；学习者声明与固定执行器双参数校验、未知工具/不完整JSON/保留键拒绝；列表内嵌代码保持换行/缩进与相邻说明顺序。
- 证据：真实与测试独立构造入口；真实factory不能注入网络或origin；session+run内容归属、完整ref校验、读取副本、清理；requestRef存{binding,request}，resultRef存ModelResponse/ToolResult。

## 官方协议核查

本次只读获取 DeepSeek 官方 quick_start、thinking_mode、create-chat-completion，均 HTTP200。官方网页 SHA-256、来源、检查时间与摘录保存为 official-*.json。

官方现行 base URL 为 `https://api.deepseek.com`，支持 `deepseek-v4-flash`。Chat Completions 参数是 `thinking: {type: "disabled"}`；该文档明确默认思考开启。实现直接构造 HTTP JSON，所以无需 SDK 的 extra_body 包装。标准流参数含 stream、stream_options.include_usage、max_tokens；工具请求和用量按响应分片归一。没有换用 Responses/Anthropic 格式，也没有换型号。

这些证明文档参数与协议实现，不证明用户账号/余额、地域网络、真实模型输出/用量/取消已验收。describeBinding.known仅代表支持清单的已知能力来源，verifiedAt没有伪填为模型实测日期。

## 默认 Python 页质量

固定 URL：`https://docs.python.org/3/tutorial/introduction.html`。通过正式 createRealIntegrations 与同一网页执行器访问，没有测试传输、动态渲染或第三方提取服务。标题为 `3. An Informal Introduction to Python`；正文包括计算器、数字、文本、列表与 Fibonacci 小节；普通代码保留 `>>>` 提示和缩进。

初次真实记录（06:03:16Z）包含16027字符/99块/40代码块。Manager复核指出列表内嵌 `pre` 被 li.textContent 折叠。增加最小嵌套列表反例，修复文字块转换；没有从旧结构化内容反推原始缩进。修改后于06:08:41Z做了一次必要真实GET，得到16039字符/103块/42代码块，`while a < 1000`、`print(a, end=',')` 与迭代赋值现有独立code block及原换行/缩进。

旧结果另存 python-public-before-nested-code-fix.json；新结果 python-public-result.json；计数/时间/定位差异见 python-quality-comparison.json。新内容digest为 `6a3c99c0fbff72a38a103741049fafe2380142a7f854e8c63d30b0ff686d963f`。真实记录只含 tool，无任何 model 记录。

代码分块后列表可能分成多个相邻list块，以保留内嵌代码的相对顺序；这不是浏览器原页面排版复刻。仅向前端交付文本，不返回未经清理HTML。

## 限制与交接

本节点不实现应用路由/会话cookie、评分、自动历史、课程UI或MCP服务。G01要固定generation、检查session/run归属、挂接 EvidenceSource、提供内容API并在会话结束时取消运行/撤销凭据/清理证据。N05按后端记录判定，不能把schema中的origin作为客户端可信声明。

第一关真实模型、第三关模型实际发工具请求及完整产品操作仍由G01/N09/R01联验；当前明确未测。所有命令、网页获取与验证均后台执行，没有Computer Use、前台激活、用户桌面键鼠或显示/输入/辅助设置修改。
