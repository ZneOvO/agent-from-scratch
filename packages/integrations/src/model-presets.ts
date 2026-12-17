/** Credential-free provider defaults, shared by renderer and transport. */
/** 不预设思考模式：不填就按服务商的默认来，DeepSeek 默认开启。 */
export const DEEPSEEK_SAMPLE = Object.freeze({ endpoint: 'https://api.deepseek.com', model: 'deepseek-flash', options: {} });
/** provider 是存进连接里的名字，name 是给人看的名字。note 是这一家特有的、学习者要知道的事。 */
export interface ModelService { readonly provider: string; readonly name: string; readonly endpoint: string; readonly model: string; readonly note?: string }
/** 用真实 key 试过工具调用的服务，试的时候关着思考。别的服务一样能用在每一关，只是没试过。 */
export const VERIFIED_MODEL_SERVICES: readonly ModelService[] = Object.freeze([
  { provider: 'deepseek', name: 'DeepSeek', endpoint: DEEPSEEK_SAMPLE.endpoint, model: DEEPSEEK_SAMPLE.model },
  { provider: 'commandcode', name: 'Command Code', endpoint: 'https://api.commandcode.ai/provider/v1', model: 'deepseek/deepseek-v4.1-flash' },
]);
export const VERIFIED_MODEL_ORIGINS: readonly string[] = Object.freeze(VERIFIED_MODEL_SERVICES.map(service => new URL(service.endpoint).origin));
/**
 * 常用的模型服务。key 会发到这些地址，所以加一家之前要查清三件事：
 * 地址和官方文档一致；真实浏览器里的网页能读到它的回复（CORS）；它收我们固定发送的参数。
 * 下面这些是 2026-12-15 查的，没有用真实 key 跑过。查过但不能用的见 ../README.md。
 * 不预填型号：各家的型号换得快，让学习者照文档填。思考模式的写法在 ./thinking.ts，加一家时一起查。
 */
export const COMMON_MODEL_SERVICES: readonly ModelService[] = Object.freeze(([
  { name: 'Kimi', endpoint: 'https://api.moonshot.cn/v1' },
  { name: 'Kimi 国际版', endpoint: 'https://api.moonshot.ai/v1' },
  { name: '阿里云百炼', endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1' },
  { name: '阿里云百炼 国际版', endpoint: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1' },
  { name: '硅基流动', endpoint: 'https://api.siliconflow.cn/v1' },
  { name: '硅基流动 国际版', endpoint: 'https://api.siliconflow.com/v1' },
  { name: 'MiniMax', endpoint: 'https://api.minimax.cn/v1' },
  { name: 'MiniMax 国际版', endpoint: 'https://api.minimax.io/v1' },
  { name: '百度千帆', endpoint: 'https://qianfan.baidubce.com/v2' },
  { name: '阶跃星辰', endpoint: 'https://api.stepfun.com/v1' },
  { name: '魔搭 ModelScope', endpoint: 'https://api-inference.modelscope.cn/v1' },
  { name: '小米 MiMo', endpoint: 'https://api.xiaomimimo.com/v1' },
  { name: 'OpenAI', endpoint: 'https://api.openai.com/v1', note: 'OpenAI 不给看思考的原文，只给摘要；选了“思考模式”或“思考强度”才有。' },
  { name: 'Google Gemini', endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai' },
  { name: 'OpenRouter', endpoint: 'https://openrouter.ai/api/v1' },
  { name: 'xAI', endpoint: 'https://api.x.ai/v1' },
  { name: 'Groq', endpoint: 'https://api.groq.com/openai/v1' },
  { name: 'Together AI', endpoint: 'https://api.together.ai/v1' },
  { name: 'Fireworks AI', endpoint: 'https://api.fireworks.ai/inference/v1' },
] as { name: string; endpoint: string; note?: string }[]).map(service => ({ ...service, provider: service.name, model: '' })));
/** 页面默认允许连的来源：验证过的和常用的。 */
export const DEFAULT_MODEL_ORIGINS: readonly string[] = Object.freeze([...VERIFIED_MODEL_ORIGINS, ...COMMON_MODEL_SERVICES.map(service => new URL(service.endpoint).origin)]);
