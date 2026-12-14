# 外部接入与可信证据

正式入口是 `packages/integrations/src/index.ts`。`createRealIntegrations(vault.transport)` 创建进程内 host；它没有网络替换参数、`origin` 参数、模型列表探测或环境变量读取。测试必须显式导入 `packages/integrations/testing/index.ts`，注入的请求始终记为 `test`。正式应用只使用 real factory，不能把 testing 入口注册进生产课程。

## G01 装配

1. 从 `apps/server/credentials/index.ts` 创建一次 `createCredentialVault()`。API 路由只取得 `vault.service.bind/describe/authorize/revoke`，绝不返回 `vault.transport`；创建 session cookie 时调用 `protectSessionToken(sessionId, cookieToken)`。
2. 启动时通过 service.authorize 取得后端 `CredentialAuthorization`，并将它的 generation 与浏览器提交的固定 generation 比较。检查通过后调用 `host.forRun(sessionId, authorizations)`；返回 `{model, tools, authorize}` 注入 N03。forRun 复制授权，不随凭据替换自动升级。
3. RuntimeDependencies.redact 使用 `vault.transport.redactor(sessionId).redact` 的闭包；业务节点只获得 N03 受控调用句柄。transport 的 `resolve/acquire` 只给真实传输构造，`authorize` 路径只 validate，不取得 key。
4. 会话结束先取消活动运行、撤销凭据；`vault.disposeSession(sessionId)` 会撤销所有活动 credential lease。随后 `host.evidence.disposeSession(sessionId)` 清理证据。旧调用的 redactor 保持旧代秘密过滤直到请求释放。
5. EvidenceSource 使用 `host.evidence.forSession(sessionId)`。内容 API 使用 `host.evidence.getContent(sessionId, runId, contentId)` → `{ref,value}|undefined`；仓库同时检查 session/run，G01 仍必须先检查 cookie、运行归属与有效期。N03 展示大内容是另一个仓库，可按该方法未命中后查询 runtime.getContent。

仓库的写入口藏在 host 内部，没有客户端导入/上传方法。记录带 run/agent/activation/binding/call 身份与请求/结束时间，origin 来自构造器。`requestRef` 内容为 `{binding,request}`；`resultRef` 内容直接是 ModelResponse 或 ToolResult，工具成功时 `value` 是 WebpageResult。结果、事件、错误与引用内容均在进入仓库/回调前脱敏；返回 ContentRef 的摘要对应保存的脱敏 JSON。读取返回副本并校验完整 ContentRef，不给读者可变证据对象。

如果调用上下文已经 abort、仓库此前没有该 callId 的 sent 记录，且迟到收尾状态为 rejected，这条记录只经既有 `recordCall` 回调进入旧运行的诊断/轨迹，不加入 `EvidenceSource.getCallRecords` 的权威调用集合。DNS 等待期间结束运行不会凭空增加实际调用；未取消的 rejected、已 sent 后的 incomplete/completed 均照常保存。请求与迟到结果的脱敏引用仍可用于旧运行轨迹，处置会话时一并清理。

`evidence.disposeSession(sessionId)` 是幂等且不可逆的关闭：先登记该ID已处置，再删除记录与内容。迟到adapter的put仍可得到经过原redactor处理的临时ContentRef供正常错误收尾，但不保存内容；迟到record直接丢弃且不调用recordCall回调，因此旧会话证据不能复活。旧reader或同sessionId的新reader也不能重新打开写入，G01始终使用新的不可猜测session ID。仓库只保留已处置ID的非敏感关闭标记至host生命周期结束，不保留已删除的正文、记录或凭据；其他session不受影响。

生产评测构造时，G01 必须把正式入口的 `verifyRealSessionSources` 函数注入 N05 的来源认证策略。签名为 `verifyRealSessionSources({sessionId, model, tools, evidenceSource}): boolean`，其中 model/tools 来自 `host.forRun(sessionId, fixedAuthorizations)`，evidenceSource 来自同一 host 的 `evidence.forSession(sessionId)`；传递原始对象，不用 spread 或自建包装替代。该函数通过模块私有 WeakMap 核对工厂身份、host/session、对象角色及原属性/方法/原型，不依据字符串 origin，也不执行适配方法或发探测请求。测试factory、内部通用createHost自称real、浅拷贝、代理、跨host/session及被改写的对象均拒绝。

这证明本进程中的来源通道身份，不代表已经调用外部模型、凭据仍有效或会话授权成立。实际调用仍要通过固定generation和真实后端调用记录；G01保留会话/授权边界，N05在start/resume/acceptExistingAttempt各入口调用注入策略。源码模块重复加载后的对象不会跨另一份私有登记表认证，因此G01从同一正式入口取得factory和verifier。

## 支持格式

采用 Chat Completions POST。服务地址作为 base URL，追加 `/chat/completions`；若已经以该路径结尾则直接使用。保留用户指定的 host/base path/model，不替换协议或模型。消息支持 system/user/assistant/tool、字符串或 assistant null content、tool_calls/tool_call_id；内部 messageId 不发给服务。

请求固定 stream=true、stream_options.include_usage=true、max_tokens。支持 temperature/topP 的标准字段；requiredCapabilities 包含 jsonOutput 时发送 response_format.json_object。一次调用仅一条 HTTP POST，无 SDK、无自动重试、不跟随模型跳转。describeBinding 是纯检查，永不付费探测。

DeepSeek 样例固定 `https://api.deepseek.com` + `deepseek-flash`，显式发送 `thinking: {type: "disabled"}`。官方当前默认开启思考，故不省略此参数。样例的 streaming/toolCalls/jsonOutput 为官方文档已知能力；**known 不是本项目已完成真实模型调用的证明**，不填写 verifiedAt。未列入定向支持的兼容服务只声明通用 SSE 文本协议支持，toolCalls/jsonOutput 保持 unknown；未核实服务的思考参数和 enabled 思考模式给定位诊断。真实模型验证另见对应课程的调用证据，不由支持清单推断。

2026-10-10 定向补充：支持 `https://api.commandcode.ai/provider/v1`（可带尾斜线或完整 `/chat/completions` 路径）+ 精确 `deepseek/deepseek-v4.1-flash`。其公开目录声明 Chat Completions 路由，Provider 文档采用 OpenAI 请求格式，官方发布 CLI 的精确型号能力表包含 `off`；该组合每次发送 `reasoning_effort: "off"`，包括工具结果续调，省略 options.thinking 也不会使用供应商默认思考。该支持策略不覆盖别的 host/path/model，也不接受 enabled。其他未核实兼容组合仍保持 unknown。请求已发送 off 不证明服务实际产生零思考 token；ModelResponse 仍只保留标准三项 token 用量，不扩展思考回放。来源、受控验证和真实验证限制见 [接入交接](../../docs/work-products/level-05-session-control/n02/commandcode/handoff.md)。

SSE 支持 UTF-8 跨网络帧、CR/LF/CRLF、多 data 行、注释/保活、工具 index 分片与多个工具请求。完整返回后才组装工具请求；参数字符串原样保留，解析及执行由能力/工具层负责。无 finish_reason 的 EOF 或 DONE 只能 incomplete；length 保留服务结束事实，不负责评分。用量未提供整体为 null，单项缺失也为 null。取消、超时、断流保留已接收的脱敏部分与 incomplete 调用证据；不回退预算或重发。

## 网页与出站策略

固定工具 `read_webpage@1.0.0`，真实 schema 只接受 `{url:string}`。先校验学习者固定的声明 schema（contracts 有限 JSON Schema 子集），再校验执行器严格参数。工具命名/版本和独立 ToolAdapter 构造是以后接 MCP 的接口边界，本次没有 MCP 客户端、服务安装、OAuth 或脚本执行。

仅公网 HTTP:80 / HTTPS:443，拒绝 userinfo、其它端口、私网/环回/link-local/多播/保留/映射及过渡 IPv6 范围。使用 ipaddr.js 分类所有 DNS 地址，混合公网/私网解析全部拒绝；每跳重新检查。Undici 的实际 socket lookup 固定为选中的已验证地址，TLS 保持原 host/SNI/证书校验，并再次验证 socket.remoteAddress；不读取代理配置，不另外做未受控 DNS 查询。只有目标请求的 onBodySent/onRequestSent 标记 sent，DNS/连接拒绝不伪造已发送事实。HTTPS key 只发到绑定 origin，模型跳转直接拒绝。

2026-10-25 增加默认 Fake-IP 兼容：系统 DNS 返回 `198.18.0.0/15` 时，仅将它作为重新解析的信号，不向该地址建立目标连接。若同批结果还有真正的私网/环回等受限地址，仍立即拒绝。服务通过固定公网 IP 连接 Cloudflare HTTPS DNS（`cloudflare-dns.com` / `1.1.1.1`），不可用时尝试 Google（`dns.google` / `8.8.8.8`）；查询 A 和 AAAA，检查问题名、记录类型、CNAME 归属、所有返回地址，再进入原有连接校验。普通公网解析不增加查询，字面量受限 IP 也不会走此兼容路径。测试注入的 DNS 不会隐式触发真实外网，须显式注入 publicDns 才测试回退。

公共 DNS 仅收到域名和记录类型，不收到目标路径、API key、模型正文或网页查询参数；EDNS Client Subnet 设为 `0.0.0.0/0`。解析请求不计为模型/工具请求已发送，不带应用的 sent 回调；每家解析服务最多等待 4 秒、响应最多 64 KiB，继承原调用的取消/总超时，拒绝重定向。公共解析返回受限地址时不尝试另一家绕过；解析失败明确显示 `DNS_PUBLIC_LOOKUP_FAILED`。此功能不修改电脑的 DNS/代理设置，不保证在公共 DNS 被网络阻断时可用，也不提供内网网页读取能力。

协议依据：[Cloudflare JSON API](https://developers.cloudflare.com/1.1.1.1/encryption/dns-over-https/make-api-requests/dns-json/)、[Cloudflare 固定地址](https://developers.cloudflare.com/1.1.1.1/ip-addresses/)、[Google JSON API](https://developers.google.com/speed/public-dns/docs/doh/json)。

网页最多 5 次跳转，网络实体与解压后内容各 2 MiB，支持 identity/gzip/deflate/br，超限终止而不返回截断正文。遵循上下文公开超时，取消也能中止 DNS 等待。HTTP 错误、非 HTML、静态正文为空、JS shell、无标题和解析错误均明确返回错误；不渲染 JavaScript、不安装浏览器、不生成替代正文。

JSDOM 不启用 runScripts 或资源加载，Readability 只选择文章，输出仅文字块：heading/paragraph/code/list。保留代码换行及缩进，包括列表内嵌 pre；不向 UI 交付未经清理的 HTML。结果含规范化 requestedUrl、finalUrl、每跳目标、标题、正文、blocks、时间、内容摘要与 callId。URL 只规范化 scheme/host/default port/fragment，保留 path/query 任务含义。

## 错误与验证

401 定位密钥；402/明确 insufficient_balance 或 insufficient_quota 指向余额/额度；明确 model_not_found/invalid_model 定位型号；未知 404 同时提示核对 endpoint/model，不凭猜测断言型号；429 与 >=500 保留 providerStatus。不会公开供应商原始 message、请求头、异常 cause 或响应 body。未认识的状态/协议/网络失败只报告已知事实，不推断供应商宕机。

响应体迭代器读取失败为 `BODY_INTERRUPTED/network`，包括 identity 与 gzip/deflate/br 传输途中断开；HTTP 正常结束但压缩字节损坏或不完整为 `BODY_DECODE_FAILED/protocol`。下载/解压大小超限保留 limit，已有受控 IntegrationFault 不改写。分类依据失败发生的阶段，不依据外部异常自带的 message/code/diagnostic。

应用拥有的 AbortSignal 是结构化取消原因的可信通道：其 reason 可直接携带通过共享 `DiagnosticSchema` 的 Diagnostic，或以自有数据属性 `diagnostic` 包装，N04 不导入 RuntimeFault 类。运行时的 `CALL_TIMEOUT/network`、`DURATION_LIMIT/limit` 因此保持原分类；普通、无效或含 accessor 的原因退回 `CANCELLED/cancellation`。返回值、抛出错误及调用记录均使用当前凭据 redactor。来自网络的任意 diagnostic-bearing 异常不取得此信任。

定向回归：`pnpm exec vitest run packages/integrations apps/server/credentials`。公开页检查：`pnpm exec tsx packages/integrations/scripts/check-public-webpage.ts`，只有一个免费 Python 网页工具调用，不发现或读取密钥。真实模型验证由用户明确提供测试 key/费用范围后在 G01/N09/R01 进行。
