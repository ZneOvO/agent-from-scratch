// 随手查：要用的时候才翻的几条。一条两三句，说不完的分几段。
import { MODULE_LOOKUP } from '../guide/module-intros';
import type { RealProducts } from '../guide/real-products';

/** 服务的名字夹在汉字中间：英文名字两边空一格，中文名字不空。 */
export const spaced = (name: string): string => `${/^[a-z\d]/i.test(name) ? ' ' : ''}${name}${/[a-z\d]$/i.test(name) ? ' ' : ''}`;
/** 随手查里的一个网址。english 是没有中文页、点开是英文的。 */
export interface LookupLink { readonly name: string; readonly href: string; readonly english?: boolean }
/** 目录里的分组，按这个顺序排。不写就算“这一关”自己的。会话关没有“画布怎么用”，那一组叫“组件”。 */
export const LOOKUP_GROUPS = ['常见的词', '这一关', '接上模型', '花钱和 token', '画布和组件', '组件'] as const;
export type LookupGroup = (typeof LOOKUP_GROUPS)[number];
/** text 是第一段；more 是后面几段；links 排在最后，点了在新标签页打开。有 products 的不翻页，点了直接打开“真实产品怎么看？”那个弹窗。 */
export interface LookupEntry { readonly title: string; readonly text: string; readonly more?: readonly string[]; readonly links?: readonly LookupLink[]; readonly group?: LookupGroup; readonly products?: RealProducts }
/** 和任务上的“真实产品怎么看？”说的是同一件事的一条：打开同一个弹窗，不另写一份。 */
export const productsEntry = (title: string, products: RealProducts): LookupEntry => ({ title, text: products.lead, products });
/** 按 LOOKUP_GROUPS 的顺序分好组，组里照原来的先后；没有条目的组不出现。 */
export const groupLookup = (entries: readonly LookupEntry[]): readonly { readonly name: LookupGroup; readonly entries: readonly LookupEntry[] }[] =>
  LOOKUP_GROUPS.map(name => ({ name, entries: entries.filter(entry => (entry.group ?? '这一关') === name) })).filter(group => group.entries.length > 0);
const KEEP_KEY = '账户里要先有余额。key 像密码，只填在 LLM Call 里，别写进信里、截图里或公开的代码里。';
/** 怎么申请 key。连接面板和随手查都用这一份。还没选服务时 service 是空的。 */
export const keyHelp = (service: string): string => !service ? `先选一家模型服务，再到它的开放平台登录，新建一个 API key，复制下来。${KEEP_KEY}` : service === 'DeepSeek'
  ? `打开 platform.deepseek.com，登录，在 API keys 页面新建一个，复制下来。${KEEP_KEY}`
  : `到${spaced(service)}的开放平台登录，新建一个 API key，复制下来。${KEEP_KEY}`;
/**
 * 各家 API 文档里列着模型名称的那一页，服务名和 packages/integrations/src/model-presets.ts 里的一样，有中文页就用中文页。
 * 2026-12-22 逐个打开看过：是官方域名，页面上写着能填进“模型名称”的写法。加一家、改一家，都要先真的打开看过。
 * 没放的：Google Gemini 和 xAI 的页面没能打开，没查实；硅基流动 国际版、OpenRouter 和 Fireworks AI 的列表只写产品名，照着填会错；魔搭 ModelScope 是几万个模型的搜索页，看不出哪些能用。
 */
export const API_DOCS: readonly LookupLink[] = [
  { name: 'DeepSeek', href: 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing/' },
  { name: 'Command Code', href: 'https://commandcode.ai/docs/reference/cli/models', english: true },
  { name: 'Kimi', href: 'https://platform.kimi.com/docs/models' },
  { name: 'Kimi 国际版', href: 'https://platform.kimi.ai/docs/models', english: true },
  { name: '阿里云百炼', href: 'https://help.aliyun.com/zh/model-studio/models' },
  { name: '阿里云百炼 国际版', href: 'https://www.alibabacloud.com/help/zh/model-studio/models' },
  { name: '硅基流动', href: 'https://www.siliconflow.cn/models' },
  { name: '百度千帆', href: 'https://cloud.baidu.com/doc/qianfan/s/rmh4stp0j' },
  { name: 'MiniMax', href: 'https://platform.minimax.cn/docs/guides/models-intro' },
  { name: 'MiniMax 国际版', href: 'https://platform.minimax.io/docs/guides/models-intro', english: true },
  { name: '阶跃星辰', href: 'https://platform.stepfun.com/docs/zh/guides/models/list' },
  { name: '小米 MiMo', href: 'https://mimo.mi.com/docs/zh-CN/quick-start/summary/model' },
  { name: 'OpenAI', href: 'https://developers.openai.com/zh-Hans/api/docs/models/all' },
  { name: 'Groq', href: 'https://console.groq.com/docs/models', english: true },
  { name: 'Together AI', href: 'https://docs.together.ai/docs/serverless/models', english: true },
];
/** “模型名称”去哪抄。“模型名称”的问号和逐栏介绍的第 2 个气泡底下有链接，点了就看这一条。 */
export const API_DOCS_ENTRY: LookupEntry = {
  title: 'API 文档在哪看', group: '接上模型',
  text: 'API 文档是模型服务写给开发者的说明书，里面有一页列着它的全部模型。“模型名称”就从那一页抄，要一字不差，例如 deepseek-flash。',
  more: ['点一家，会在新标签页打开它的那一页：'], links: API_DOCS,
};
/** 走查记录第 14 条问的：信才三十个字，怎么算 47 个 token。“token 用量”的问号底下有链接，点了就看这一条。数是用 deepseek-flash 量的。 */
export const SHORT_LETTER_TOKENS: LookupEntry = {
  title: '信很短，怎么算几十个 token', group: '花钱和 token',
  text: 'token 是模型计算长度的单位，和字数不一样。',
  more: [
    '每次请求里，除了您的信，还有一份固定的部分。用 deepseek-flash 量过：27 个字的信，输入是 47 个 token；8 个字的信是 37 个。少了 19 个字，只少 10 个 token。算下来，大约有 30 个 token 和信写多长没关系，信越短越显眼。',
    '这一份是什么，服务商没有说明，多半是它加的格式，例如标明这句话是谁说的。',
    'DeepSeek 的文档说，1 个中文字符大约 0.6 个 token，实际多少以返回的用量为准。别家和别的型号，算法不一样。',
    '演示里的数是按字数估的，没有这一份。',
  ],
};
/** 第 1–4 关的随手查最前面那条。说法和第一关开头那张卡片一样（../guide/AgentMap.tsx）。 */
export const AGENT_ENTRY: LookupEntry = { title: 'Agent 是什么', group: '常见的词', text: '聊天 AI 问一句答一句。Agent 是能把一件事办完的 AI：自己去查资料，看完再想下一步，办好了才回您。前四关一关搭一块：接上模型、递对消息、会用工具、自己转圈。' };
/** 第二关起多出来的几条，按关加在最后。 */
const BY_LEVEL: Readonly<Record<string, readonly LookupEntry[]>> = {
  'compose-messages': [
    { title: '消息的角色', group: '常见的词', text: '交给模型的每条消息都标着是谁说的。system 是工牌上的话，user 是客人的信，assistant 是之前的回信。消息组装按工牌、聊天记录、新的信这个顺序叠好。' },
    { title: '上下文是什么', group: '常见的词', text: '模型这一次能看到的全部内容，就是上下文：工牌、聊天记录、新的信。没递进去的，它就不知道。递得越多，花的钱也越多。' },
  ],
  'call-tools': [
    { title: '消息的角色', group: '常见的词', text: '交给模型的每条消息都标着是谁说的。system 是工牌上的话，user 是客人的信，assistant 是之前的回信。消息组装按工牌、聊天记录、新的信这个顺序叠好。' },
    { title: '上下文是什么', group: '常见的词', text: '模型这一次能看到的全部内容，就是上下文：工牌、聊天记录、新的信。工具目录也跟着一起递进去，同样占地方、花钱。没递进去的，它就不知道。' },
    { title: '工具定义怎么写', group: '常见的词', text: '名字说是什么工具，用途说它能做什么、什么时候用，参数说要填什么、从哪里取。模型只看这几句来决定用不用工具、怎么用，写得越清楚，用得越准。' },
  ],
};
export const lookupEntries = (service: string, levelId = 'connect-model'): readonly LookupEntry[] => [
  { title: '申请 API key', group: '接上模型', text: keyHelp(service) },
  API_DOCS_ENTRY,
  { title: '电话打不通怎么办', group: '接上模型', text: `401 是 key 不对，重新粘贴一次。402 是没有余额，去${spaced(service)}平台充值。429 是太频繁，等一会儿。连不上就检查网络。` },
  { title: '花多少钱', group: '花钱和 token', text: '按 token 收费，输入和输出分开算，价格在服务商的网站上查。点“运行”花钱；第一关接电话线时打的那次招呼，也花一点点。改画布和核对都不花。想省一点，就在信里写清要多长。' },
  SHORT_LETTER_TOKENS,
  { title: '换别家模型', group: '接上模型', text: '双击 LLM Call，在“模型服务”里选一家，地址会自动填好。模型名称要照那家的 API 文档填，不是网页上看到的产品名；文档的网址在“API 文档在哪看”里。' },
  { title: '记住连接和凭据文件', group: '接上模型', text: 'key 默认只留在这个页面里，刷新就没了。勾“记住连接”会存在这个浏览器里，没有加密，公用电脑别勾。“导出凭据文件”里的 key 是明文，自己保管好。' },
  { title: '画布怎么用', group: '画布和组件', text: '点一下或拖动组件箱里的组件，就加到画布上。从右边的端口拖到左边的端口，就连上线。选中以后按 Delete 删除，Ctrl+Z 撤销。' },
  { title: '只给数据的组件', group: '画布和组件', text: '平的、浅底的组件只给数据：不打电话、不取资料、不写记录、不选路，比如本轮用户消息、系统提示、消息组装。它们没有执行端口，谁要用，就在谁动手前现做一份。还没接通的显示成灰的，运行时跳过。' },
  { title: '执行线', group: '画布和组件', text: '立起来、左边带一条色带的组件是做事的，比如 LLM Call、Tool Use、实际输出。只用数据线时，系统按数据线自己排先后。有了判断和转圈，先后要您来定：从“继续”接到下一个的“进入”，没人接进来的那个就是起点。' },
  MODULE_LOOKUP,
  ...(BY_LEVEL[levelId] ?? []),
];
