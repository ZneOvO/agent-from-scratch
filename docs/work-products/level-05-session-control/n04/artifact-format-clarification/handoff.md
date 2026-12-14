# n04 教材 JSON 格式定向澄清交接

基线：`f925f5a1e977291f6fc3b9516e9f4bc3a90c9075`。这是已批准 v1.1.0 原 n04 的公开教材返修，不改变架构、范围或判定标准，不消费升档。

## 交付

`packages/levels/src/session-control.ts` 仅改三处公开文案：

- `sessionRoundInput().format` 列出顶层唯一允许的六个字段；明确 exercise/self-test 是 kind 的取值，questions/answers 为顶层数组，每个答案有自己的 sourceUrls，exercise 的 knowledgePoints 必须恰6项非空字符串，self-test 可省略但提供时仍须同样结构。
- `followUp` 将“另列”具体化为两个顶层数组。
- `formatGuide` 使用同样表述，消除同类歧义；所有既有题量、公开题、长度、来源和纯 JSON 严格要求保持。

未改 parser、judge、schema、模型配置、预算、版本、前端或 g01 实物。没有新增镜像文案测试，没有真实模型/工具请求、凭据访问或账本写入。

`public-input-guidance.md` 给 g01 两 Run 的公开输入用法和可附加的语法解释；不提供题目、选项、答案或手工改好的模型输出。

## 配置指纹实算

`verify-fingerprint.ts` 只读解包 g01 `interrupted-evidence.json.gz`，按明确 Run id 匹配四份第五轮 A/B 前序/最终 `content.configuration`，按现有共享算法验证其指纹均为：

`d07f2c67f8fece7ffc0558fd8d26ee7969541a62793984dafca50da4beeae215`

克隆第一份实际配置，仅将三个已变化的注册教学 resource 的 digest/content 换成当前生产教材，得到候选修后指纹：

`403a780ea4a8e5acf5f572635fedede20589e94ec808ee0375e84dbdaa4a18ac`

参与变化的资源恰为 `session-control-guide`、`session-control-round-4`、`session-control-round-5`。方案、可执行图、bindings、limits、依赖 ID/版本与非 resource 内容未改。详情见 `fingerprint-comparison.json`。

首次收到的 Run id 实属第四轮，实算为 `2ea9f71c6152adcdd5d183f0df0b3f8e675e38107293da67e7d21bd32cbf101e`；脚本严格拒绝与给定第五轮指纹不符的快照。经 g01/Manager 确认后改为按四个明确第五轮 Run id 取配置并通过匹配，没有改任何历史证据。

生产教学资源内容参与共享配置指纹，不能为保持旧指纹绕过 resource 依赖，也不能重新标记旧产物。Manager 已确认旧 A/B 正式结果均为 not_passed；g01 必须在修后同配置下重新获得 A/B 第五轮前序与最终真实版本。计算出的候选新值仍须以修后生产服务的实际预编译确认；不得以这个离线计算替代真实配置或来源证据。

## 验证与真实验收限制

既有 levels 全部测试及相关 submission/compilation 测试共8文件120项通过；lint（含共享边界）与 typecheck 通过。R4/R5 两主题 initial/followUp 长度逐项核对，最大1249个 Unicode code points，小于2000输入上限。具体记录见 `verification.json`。

此交接只证明文案和既有程序检查通过，不能证明 CommandCode deepseek-v4.1-flash 修后输出或正式交付通过。真实验收由 g01 捕获原始输出、来源与请求证据后经原 parser/judge 继续；累计72及任何额外修复例外均由 Manager 的授权和账本约束，本 Owner 不做 dispatch。
