import { NEW_MODEL_OUTPUT_TOKENS } from '@agent-learning/contracts';
import { INITIAL_LEVEL_LIMITS, LevelManifestSchema } from '@agent-learning/contracts';
import type { FixedInput, LevelManifest, TeachingContent } from '@agent-learning/contracts';

export const DEFAULT_QUESTION = '今天驿站开业。请用两句话跟第一位客人打个招呼。';
/** Validation only: the original prompt is always retained and sent unchanged. */
export function connectModelInputProblem(prompt: string): { code: string; message: string; field: string } | undefined {
  if (!prompt.trim()) return { code: 'FIRST_INPUT_EMPTY', field: '当前输入', message: '请填写当前输入，不能只包含空格或换行；本次未发送模型请求。' };
  if ([...prompt].length > 2000) return { code: 'INPUT_TOO_LONG', field: '当前输入', message: '当前输入超过 2,000 个 Unicode 字符。请缩短后再运行；没有截断，也没有发送模型请求。' };
  return undefined;
}
// A valid structural template is needed by the shared manifest schema. The browser
// replaces these non-executable teaching markers with genuinely empty draft fields.
export const EMPTY_ENDPOINT = 'https://configure.invalid';
export const EMPTY_MODEL = 'PLEASE_CONFIGURE_MODEL';
export const ref = (id: string) => ({ id, version: '1.0.0' });
export const connectModelLevel: LevelManifest = LevelManifestSchema.parse({
  id: 'connect-model', version: '1.0.0', contractVersion: '1.0.0', title: '连接模型', prerequisites: [],
  teaching: { objective: '把第一次真实调用变成看得见的过程', instructions: ref('connect-model-guide'), hints: [ref('connect-model-hint-1'), ref('connect-model-hint-2'), ref('connect-model-hint-3')], firstVisitPrompt: '是否已有 API key？' },
  starter: { imports: [], template: { schemaVersion: '1.0.0', entryAgentId: 'main', bindings: [{ bindingId: 'model', kind: 'model', endpoint: EMPTY_ENDPOINT, model: EMPTY_MODEL, options: {} }], agents: [{ id: 'main', role: 'main', flow: {
    entryNodeId: 'messages', nodes: [
      { id: 'messages', kind: 'messages.build', version: '1.0.0', config: { mode: 'compose', autoHistory: false }, inputs: { currentInput: { kind: 'input', path: ['task', 'prompt'] } } },
      { id: 'call', kind: 'llm.call', version: '1.0.0', config: { bindingId: 'model', maxOutputTokens: NEW_MODEL_OUTPUT_TOKENS, tools: [], requiredCapabilities: ['streaming'] }, inputs: { messages: { kind: 'output', nodeId: 'messages', port: 'messages' } } },
      { id: 'finish', kind: 'finish', version: '1.0.0', config: {}, inputs: { value: { kind: 'output', nodeId: 'call', port: 'text' } } }
    ], edges: [{ from: 'messages', exit: 'next', to: 'call' }, { from: 'call', exit: 'next', to: 'finish' }]
  } }] } },
  authoring: { view: { kind: 'connect-model', version: '1.0.0' }, rules: {
    availableCapabilities: ['messages.build', 'llm.call', 'finish'].map(ref),
    editableSlots: [{ slotId: 'endpoint', path: ['bindings', '0', 'endpoint'], label: '服务地址', control: 'text' }, { slotId: 'model-name', path: ['bindings', '0', 'model'], label: '模型名称', control: 'text' }],
    limits: { ...INITIAL_LEVEL_LIMITS['connect-model'] }, allowedBindingKinds: ['model'], allowedTools: [], maxAgents: 1
  } },
  challenge: { goal: '完成一次真实请求并收到非空文本回复', restrictions: ['每次点击只调用一次，不探测、不自动重试', '只发送当前输入；历史回复不自动加入下一次请求', '最多 2,000 个 Unicode 字符；输出 32768 tokens；5 分钟没有新内容算超时', '正常结束且非空文本通过；length 结束有效，停止或部分回复不通过'], limits: { ...INITIAL_LEVEL_LIMITS['connect-model'] } },
  scenario: ref('model-input'), evaluator: ref('connect-model-complete-text'), evaluation: { trials: 1, requiredSuccesses: 1 }, rewards: [ref('llm.call')], allowedPurposes: ['evaluation']
});
export function connectModelInput(prompt = DEFAULT_QUESTION): FixedInput {
  return { inputVersion: '1.0.0', task: { prompt }, messages: [{ role: 'user', content: prompt }], conversationRevisionId: null, conversationGeneration: null };
}
export const connectModelTeaching: TeachingContent = {
  ...ref('connect-model-guide'), title: '从 API key 到第一次回复', images: [
    { src: '/teaching/connect-model/request-flow.svg', alt: '输入经过模型服务得到回复，密钥只用于后端请求的示意图' },
    { src: '/teaching/connect-model/account-route.svg', alt: '官方控制台准备步骤示意：注册登录、查看费用、实名认证与充值、创建 key、返回配置；不是控制台截图' },
    { src: '/teaching/connect-model/official-sign-in.png', alt: '2026-09-09 官方未登录页面截图局部：手机号、验证码、登录与密码登录入口；未实际登录，二维码已排除' }
  ], markdown: `# 1 · 理解一次 API 调用
API 是程序向模型提问的入口。服务地址决定请求发到哪里；API key 证明你有权使用账户额度；模型名称决定使用哪个模型。聊天网站会员与 API 账户余额不能想当然地视为同一项。
组件图只显示一个 LLM Call。点击它打开“配置”Tab，亲手填写服务地址、模型名称与 API key；内部输入与结束节点已经连接。后端代为调用；浏览器只展示回复与轨迹。
## 2 · 注册并登录官方控制台
打开 [DeepSeek 开放平台](https://platform.deepseek.com/)，按照当前页面的注册或登录方式完成账户准备。2026-09-09 的未登录页面可见手机号验证码、密码登录与微信扫码入口；页面说明未注册的手机号将自动注册。阅读官方协议后自行选择，截图见本文末尾。链接在新标签页打开，这里的已填内容会保留。
官方控制台会更新；本教程的流程图是步骤示意，附图仅核实未登录页面，尚未实际操作注册或登录。账号前置要求及登录后操作以当前官方页面为准。
## 3 · 查看计费、余额和充值
**肯为模型付费，是学习 Agent 的第一步。** 先理解价格，再决定自己的学习预算。本平台不会替你充值，也不要求上传充值证明。
输入 tokens 是发给模型的内容，输出 tokens 是模型生成的内容，两者分别计费。缓存与高峰时段可能影响单价。请查看 [官方模型与价格](https://api-docs.deepseek.com/zh-cn/quick_start/pricing)、[用量与账单](https://platform.deepseek.com/usage) 和 [充值记录](https://platform.deepseek.com/transactions)。界面只显示服务返回的用量，不估算人民币金额；没有返回用量时写“服务未提供”。
官方 FAQ 说明在线充值需先完成实名认证，可用支付宝或微信。打开 [充值页面](https://platform.deepseek.com/top_up) 核对当前要求与可选金额。**最低充值金额尚未核实，以当前官方表单为准。** 不把历史赠送额度视为当前承诺。
## 4 · 创建并保护 API key
打开 [API keys](https://platform.deepseek.com/api_keys)，按当前控制台操作创建 key，并将它填入本关 API key 字段。不要把 key 放进提问、截图、代码、学习笔记或普通作品中。
填写后点击“绑定当前会话”。这只登记凭据，不发送模型探测请求。默认只在当前会话使用；需要保留时主动点击保存配置文件。作品自动保存与凭据文件是两条独立路径；页面刷新后需要读取文件或重新填写并绑定。
## 5 · 找到服务地址和模型名称
在 [首次调用 API 文档](https://api-docs.deepseek.com/zh-cn/) 查找 base URL 与当前模型名称，手动填写到配置中。服务地址是 base URL，不要另加 /chat/completions；平台负责拼接该路径。
教学样例使用 DeepSeek 官方 V4.1 Flash（API 名称 deepseek-flash），思考模式按服务商的默认来。其他兼容服务可以自行填写 HTTPS 地址和模型名，型号要支持流式回复，不会自动切换到其他服务。
需要明确填写示例时，主动展开“提示 2”；“提示 3”提供完整参考配置。
## 6 · 返回关卡并运行
关闭底部教学后回到原来的模块与 Tab。配置合法并绑定当前会话后自动出现并选中“输入消息”Tab；配置可随时返回。编辑当前输入或使用示例问题。点击运行只发出一次请求：输入最多 2,000 个 Unicode 字符，输出最多 32768 tokens，模型 5 分钟没有新内容就算超时。不会自动截断输入或失败重试。
观察流式回复、实际请求的模型、耗时和输入/输出 tokens。展开轨迹与只读 TypeScript，分别找到配置、发送和读取回复。每次只发送当前输入，不会自动发送旧回复。
服务正常结束并收到非空文本即可通过，问题主题、100 字示例要求、阅读或充值记录都不影响评分。达到输出上限且有有效文本也通过，并提示“回复达到长度上限”。停止、超时或中断只有部分回复时，本次未完成；原有成绩保持。
通过后保存的是本次实际被测方案，解锁“单次模型调用”。继续尝试保留当前回复；点击“进入下一关：组织消息”继续，继承通关配置而不复制密钥。
## 遇到问题
API key 无效：检查 API key 字段并回到获取指引；余额不足：查看充值与余额；地址或模型错误：核对对应字段和官方文档；网络或超时：回复未完成，可自行决定再次点击运行。停止后已发生的用量仍可能计费。
公开资料核查：账户流程 2026-09-09，模型名称与价格 2026-09-24。官方入口和公开文档与实际登录、实名认证、充值和创建 key 是不同事实层级；登录后截图及最低充值额待发布验收核实。`
};
export const connectModelHints: TeachingContent[] = [
  { ...ref('connect-model-hint-1'), title: '提示 1 · 三个字段分别是什么', images: [], markdown: '# 定位问题\n服务地址是 API 的 base URL；API key 是你的账户凭据；模型名称是要调用的模型 ID。先核对错误指向的字段，填写格式不需要发模型请求来探测。\nAPI key 只填在密码字段，不放入当前输入。绑定完成后，一次点击只发送当前输入。' },
  { ...ref('connect-model-hint-2'), title: '提示 2 · 从官方文档找到两个公开值', images: [], markdown: '# 填写示例\n[DeepSeek 首次调用文档](https://api-docs.deepseek.com/zh-cn/) 给出的服务地址是 `https://api.deepseek.com`，教学模型名称是 `deepseek-flash`。请手动填入这两个字段。\n不要把完整 `/chat/completions` 请求路径填成 base URL。你的 API key 需要在自己的账户创建，示例不会替你填写。' },
  { ...ref('connect-model-hint-3'), title: '提示 3 · 完整参考配置', images: [], markdown: '# 参考配置\n服务地址：`https://api.deepseek.com`\n模型名称：`deepseek-flash`\nAPI key：你在 [官方 API keys](https://platform.deepseek.com/api_keys) 创建的自己的 key（此处不提供共享 key）。\n思考模式选“服务默认”，输出上限 32768 tokens、5 分钟没有新内容算超时、一次请求。填写后先绑定当前会话，再点击运行。\n参考问题：请用不超过 100 字解释什么是 Agent，并举一个实际用途的例子。\n可以换成自己的问题；只有真实完整非空回复是本关通关条件。' }
];
