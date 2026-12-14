# N04 交接：真实接入、临时凭据与证据

状态：节点范围完成，待 Manager 核验合入。

- 分支：`codex/v0.1-local-first-three-N04`
- node_base_commit：`6e017d16e1d1a1d47e99e52b84a7e65d8dab312a`
- result commit：`278b760cf5ca13651d50da22c79840abbae19dde`
- 工作树：`C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/v0.1-N04`
- 本文件独立提交；result SHA 已包含实现、测试与证据，不包含此交接。

## 交付与接入

`packages/integrations/src/index.ts` 导出 `createRealIntegrations`、DeepSeek样例、纯describe、固定网页声明/版本与安全错误类型。真实factory不接受传输替换或origin覆盖；`packages/integrations/testing/index.ts` 是独立测试入口，注入传输永远标test。

`apps/server/credentials/index.ts` 导出 `createCredentialVault()`，返回公共service与仅供传输构造的transport。service只有bind/describe/authorize/revoke，没有resolve；transport限制session/binding/origin/generation/精确到期值，替换、撤销与到期使旧lease AbortSignal终止。秘密只保留内存，未读取任何环境/个人密钥、未创建凭据文件。

G01创建session时用`protectSessionToken`登记cookie token作事件脱敏；创建host后，启动按提交generation检查service授权，再`host.forRun(sessionId, fixedAuthorizations)`取得model/tools/authorize注入N03。RuntimeDependencies.redact使用该session的redactor闭包。会话结束取消运行，调用vault.disposeSession及host.evidence.disposeSession；不要把transport交给能力或HTTP查询API。

可信仓库：`host.evidence.forSession(sessionId)`提供EvidenceSource；`getContent(sessionId, runId, contentId)`返回`{ref,value}|undefined`且双重核对session/run。G01内容路由仍先核对cookie与运行有效性。requestRef的JSON为`{binding,request}`；resultRef直接ModelResponse/ToolResult，工具success.value为WebpageResult。返回副本并校验完整ContentRef，writer不向应用公开。N03自身大展示内容仍走runtime.getContent。

## 支持和事实边界

Chat Completions一次POST，标准消息/工具关系、SSE文字与工具分片、多调用组装、结束原因、usage缺失null、取消/公开超时/不完整结果。无SDK自动重试、无探测、无模型跳转跟随、无自动工具执行或模型回传。length只记录服务结束事实，通关由N05决定；工具arguments不补全或纠错。

DeepSeek官方当前`https://api.deepseek.com` + `deepseek-v4-flash`已核实，显式`thinking:{type:"disabled"}`；文档说明默认开启思考。stream/stream_options.include_usage/max_tokens、temperature/top_p及显式jsonOutput能力请求对应参数已实现。兼容服务通用文本SSE可用，工具/JSON能力保持unknown；未核实思考参数与enabled模式给诊断。known是官方已知支持清单，不是实际账号调用证明，verifiedAt未伪填。

`read_webpage@1.0.0`固定参数{url:string}，先学习者声明schema、后严格执行器schema。公开HTTP获取后用不执行脚本/不加载资源的JSDOM与Readability提取标题、正文、来源链、时间、digest和安全文字blocks；代码块包括列表嵌套pre的换行/缩进。只交付文字结构，不交付原始HTML。以后MCP可扩展ToolAdapter/工具版本接缝，本次没有实现服务连接或Skill执行。

## 访问及错误策略

公网HTTP80/HTTPS443，禁止userinfo/其它端口/私网/环回/link-local/云metadata/保留/IPv6映射及过渡段。ipaddr验证全部DNS结果，混合解析拒绝；每跳重验；Undici socket lookup固定已验证IP，保留TLS hostname/SNI/证书校验并核对实际peer。关闭额外连接超时与自动HTTP协议协商，由公开call signal控制等待；没有重试Agent或代理环境读取。只有实际onBodySent/onRequestSent才标sent。

模型key仅发到绑定HTTPS来源，POST任何重定向均拒绝。网页最多5跳，网络实体与解压后内容独立2MiB，超限终止而非截断。HTTP错误、非HTML、空正文/标题、JS shell、解析失败均如实反馈。所有回调/错误/证据产生处过滤secret/token及敏感字段，跨文字分片不先输出后抹除，供应商raw错误/响应body不进入上层。

401定位密钥；402或明确余额/额度code定位余额；明确model_not_found/invalid_model定位型号；未知404只说明地址或资源不存在；429和5xx保留HTTP事实。未知错误不推断服务宕机，不估用量或人民币金额。详细映射与装配说明见[模块README](../../../../packages/integrations/README.md)。

## 验证

- N04定向72/72；全仓120/120（含既有48项contracts/runtime）。typecheck/lint/build通过；根依赖、共享契约、应用路由、UI无修改。最后关闭额外连接超时/HTTP2后又做了72项定向复验。
- 正式受控传输实际读取默认Python页，2026-09-09T06:08:41.717Z：标题`3. An Informal Introduction to Python`，16039字符、103blocks、42code blocks。正文覆盖主要小节，末节while/print(end=',')保留换行与缩进，origin=real且只有tool记录。
- Manager指出初版列表内pre被折行；最小回归已修，旧真实结果另存，实际复验的新旧计数/时间差异有证据。没有从旧结构化正文伪造缩进。
- `git diff --cached --check`在result提交前通过；测试/日志/官网摘要/公开页面完整结果见[验证记录](../../../work-products/v0.1-local-first-three/N04/verification.md)。

## 未验项

尚无用户专门提供的真实DeepSeek测试key及费用范围；**没有真实模型请求、没有余额/计费/真实流式工具调用验收**。协议fixtures与公开网页结果足以满足当前N04交付条件；G01/N09/R01仍需真实文本与模型发工具请求联验。G01负责路由/cookie/会话到期/幂等/内容归属，N05负责评分与证据核验，不能将当前结果写为三关产品已通过。

全部工作后台命令与只读公开HTTP完成；没有Computer Use、前台激活、桌面键鼠或显示/输入/辅助设置变更。Owner保留本分支返修上下文，无未解决契约/依赖缺口。

## 2026-09-09 定向返修：真实来源对象认证

- repair_base：`01d87ca26389333f34368964e36e915c5e55ca50`。原工作树检查干净后fast-forward至该候选；node_base不变。
- repair result commit：`6c6bf3bdf14393bff448b4f84836609467d9781f`。本追加交接另行提交。
- N05指出结构接口/字符串origin可被假对象自称真实。正式入口新增`verifyRealSessionSources(input:{sessionId:string;model:ModelAdapter;tools:ToolAdapter;evidenceSource:EvidenceSource}):boolean`，由G01作为抽象认证策略注入N05，供start/resume/acceptExistingAttempt核验；N05不依赖具体厂商模块。
- createRealIntegrations私有WeakMap登记每个host/session返回的model/tools/source身份。核验同host/session、对象角色、原型、完整原属性描述符与方法引用；不读取替换getter、不调用证据/适配方法、不发网络。test factory、普通createHost自称real、浅拷贝/proxy、跨host/session与篡改均拒绝。
- G01必须把host.forRun和host.evidence.forSession返回的原始对象交给N05，不创建spread替身或修改/冻结属性描述符；factory/verifier使用同一模块实例。此认证只证明来源通道身份，不能替代session授权、固定credential generation或实际调用记录。
- 6项新增认证回归及原72项传输/凭据测试全部通过（78/78）；typecheck/lint/提交前diff-check通过。范围仅packages/integrations及N04文档证据，没有修改contracts/N05/评分/协议/网络策略。
- 证据：[来源认证返修验证](../../../work-products/v0.1-local-first-three/N04/repair-source-auth-verification.md)。本次没有公开网页GET、模型请求、环境key读取或前台UI操作。

## 2026-09-09 定向返修：处置后迟到证据重建

- repair_base：`5f4dbd844ea5fc07472f162d73622887af8d650c`。原工作树干净后fast-forward；node_base保持原值，未合入G01未接受实现。
- repair result commit：`2a40e0fc604bf7787387dddc73b3d8a3a3ee84fa`。本交接追加单独提交。
- G01固定失败候选`1abb16b2b808ac55e7389fd7da0109a78b36d15e`通过真实loopback HTTP发现：hold fixture已sent，会话绝对到期后runtime/vault/evidence已处置，忽略abort的传输迟到收尾又向旧session写回1条记录。根因是仓库只删Map、没有关闭后续写入。
- evidence.disposeSession现先登记不可逆关闭标记再删除内容/记录，重复处置幂等。迟到put只返回已脱敏且不入仓的临时ContentRef供adapter正常错误收尾；迟到record丢弃且不触发recordCall。旧reader或同ID的新调用均不能重开写入，其他session保持正常。关闭标记只留非敏感session ID到host生命周期结束，不保留已删除正文、记录或凭据。
- 新增2项最小回归先失败后修复，明确覆盖record/content/回调不复活、重复处置、另一session可用，以及已sent held模型adapter在取消/dispose后迟到完成。修复前2项失败（8个断言），修复后2/2；相关N04+凭据80/80、typecheck/lint/提交前diff-check通过。
- 范围只有packages/integrations仓库及自身回归/说明/证据；未改G01/runtime/vault/contracts/评分/协议/网络规则。G01自己的redact闭包捕获修正保持其范围；实际HTTP反例由G01在Manager合入后复验。
- 证据：[处置返修验证](../../../work-products/v0.1-local-first-three/N04/repair-disposal-verification.md)。本次没有公网GET、收费模型、环境key读取或任何前台桌面操作；规定相关检查完成后交付，未扩大验证矩阵。

## 2026-09-09 定向返修：断流分类、可信超时与发送前迟到记录

- repair_base：`78c225b6318e80d5b4288a37f0265099fd3d3af2`；node_base 保持原值。固定实现结果：`5b7e3940b0fda39b359258a98fe25fb6ede290a7`，本证据/交接另行提交。
- N09 普通网页断流暴露 body 统一 decode 分类缺陷。现在真实迭代器读取中断为 `BODY_INTERRUPTED/network`；gzip/deflate/br 传输正常 EOF 但编码损坏/不完整为 `BODY_DECODE_FAILED/protocol`；大小超限仍是 limit。按读取阶段区分，不依赖外部 Error 自报 code/message。**N09 的明确中断码集合需加入 BODY_INTERRUPTED**，保留 timeout 特判优先级。
- N03 确认 RuntimeFault 的公开 Diagnostic 被 N04 当普通取消。现在仅从可信 AbortSignal.reason 读取共享 Schema 验证过的直接 Diagnostic 或自有 diagnostic 数据属性，不导入 runtime 类。CALL_TIMEOUT/network、DURATION_LIMIT/limit 保留，普通/无效/accessor 原因回退 cancellation；外部错误伪造 diagnostic 不提升信任。返回、抛出与记录均经当前 redactor。
- N05 后续确认 DNS 未完成时 runtime 已超时，report.calls=[]、dispatch=0，但迟到 rejected 进入 source 造成计数不符。仓库仅对 context 已 abort、该 callId 从未入仓且状态 rejected 的迟到记录跳过权威 calls Map；保留既有 recordCall 供旧运行轨迹，未新增协议/接口。未abort rejected、已sent incomplete/late completed 均保留；disposed session 最先阻断写入/回调的防线不变。
- 分类反例 3/3 red→green；pre-send model/tool 2/2 red→green；相关 N04/凭据套件 102/102。首次 lint 只指出三个测试 async generator 无 yield，改成等价显式 iterator 后受影响 17/17、typecheck/lint 复验通过；产品源码及其他测试在 102 项运行后未变。实现提交前 diff-check 通过。
- N05 仍拥有已发送调用的 report cutoff、时间戳/resultRef 演进及采集/核验，N04 未改 runtime/N05/contracts/时间戳语义。Manager 接受后由 N05 刷新依赖验证 before-DNS 计数及跨模块 timeout，由 N09 复验断流矩阵。
- 证据：[本次返修验证](../../../work-products/v0.1-local-first-three/N04/classification-repair/verification.md)。实际模型、公网 GET、外部网络请求及费用均为 0；没有真实密钥读取、浏览器或前台桌面操作。
