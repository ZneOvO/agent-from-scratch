# N04 定向返修：真实来源对象认证

repair_base：`01d87ca26389333f34368964e36e915c5e55ca50`；原node_base保持`6e017d16e1d1a1d47e99e52b84a7e65d8dab312a`。2026-09-09在原工作树确认干净后执行fast-forward，不改变原N04节点归属。

问题：结构接口和`origin:'real'`字符串允许假ModelAdapter、ToolAdapter或EvidenceSource自称真实。N05不能把这类结构声明当作评测证据来源的认证，也不应耦合具体厂商。

修复：正式入口新增纯函数`verifyRealSessionSources(input:{sessionId:string;model:ModelAdapter;tools:ToolAdapter;evidenceSource:EvidenceSource}):boolean`。只有createRealIntegrations创建的host可在模块私有WeakMap登记其返回model/tools和session EvidenceSource。核验对象身份、同host、同session、角色、原型和全部原始属性描述符（含方法引用），不读取替换getter，不调用任何适配/证据方法。通用内部createHost('real',...)没有登记权限，测试入口不改。

G01用同一正式入口提供factory/verifier，把verifier作为抽象策略注入N05。N05在start/resume/acceptExistingAttempt调用策略；本次没有改N05/contracts或评分，也未改变网络访问、协议和凭据规则。认证证明通道身份；授权有效性和实际调用证据依然独立核验。

新增6项最小回归：原始真实factory对象可认证且不解析key/探测；逐项model/tools/source浅拷贝与proxy拒绝；测试/手造对象/通用工厂自称real拒绝；跨host或session组合拒绝；model/tool/证据方法替换拒绝；origin、getter、原型、附加属性篡改拒绝且不执行替换getter。所有用例只构造对象/核验身份，没有真实网络或付费请求。

验证全部通过：`pnpm exec vitest run packages/integrations apps/server/credentials` 78/78（原72项加6项认证回归，repair-source-auth-tests.log）；`pnpm typecheck`（repair-source-auth-typecheck.log）；`pnpm lint`包括contracts依赖边界（repair-source-auth-lint.log）。本次不重复公开Python读取、不重跑产品浏览器/构建或无关全仓测试；既有传输回归随N04定向套件运行。

全部工作后台命令完成，没有Computer Use、用户桌面键鼠、前台焦点或显示/输入/辅助设置变更。
