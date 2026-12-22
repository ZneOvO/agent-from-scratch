// 随手查：要用的时候才翻的几条。一条两三句。
/** 服务的名字夹在汉字中间：英文名字两边空一格，中文名字不空。 */
export const spaced = (name: string): string => `${/^[a-z\d]/i.test(name) ? ' ' : ''}${name}${/[a-z\d]$/i.test(name) ? ' ' : ''}`;
export interface LookupEntry { readonly title: string; readonly text: string }
const KEEP_KEY = '账户里要先有余额。key 像密码，只填在 LLM Call 里，别写进信里、截图里或公开的代码里。';
/** 怎么申请 key。连接面板和随手查都用这一份。还没选服务时 service 是空的。 */
export const keyHelp = (service: string): string => !service ? `先选一家模型服务，再到它的开放平台登录，新建一个 API key，复制下来。${KEEP_KEY}` : service === 'DeepSeek'
  ? `打开 platform.deepseek.com，登录，在 API keys 页面新建一个，复制下来。${KEEP_KEY}`
  : `到${spaced(service)}的开放平台登录，新建一个 API key，复制下来。${KEEP_KEY}`;
/** 第 1–4 关的随手查最前面那条。说法和第一关开头那张卡片一样（../guide/AgentMap.tsx）。 */
export const AGENT_ENTRY: LookupEntry = { title: 'Agent 是什么', text: '聊天 AI 问一句答一句。Agent 是能把一件事办完的 AI：自己去查资料，看完再想下一步，办好了才回您。前四关一关搭一块：接上模型、递对消息、会用工具、自己转圈。' };
/** 第二关起多出来的几条，按关加在最后。 */
const BY_LEVEL: Readonly<Record<string, readonly LookupEntry[]>> = {
  'compose-messages': [
    { title: '消息的角色', text: '交给模型的每条消息都标着是谁说的。system 是工牌上的话，user 是客人的信，assistant 是之前的回信。消息组装按工牌、聊天记录、新的信这个顺序叠好。' },
    { title: '上下文是什么', text: '模型这一次能看到的全部内容，就是上下文：工牌、聊天记录、新的信。没递进去的，它就不知道。递得越多，花的钱也越多。' },
  ],
  'call-tools': [
    { title: '消息的角色', text: '交给模型的每条消息都标着是谁说的。system 是工牌上的话，user 是客人的信，assistant 是之前的回信。消息组装按工牌、聊天记录、新的信这个顺序叠好。' },
    { title: '上下文是什么', text: '模型这一次能看到的全部内容，就是上下文：工牌、聊天记录、新的信。借阅单也跟着一起递进去，同样占地方、花钱。没递进去的，它就不知道。' },
    { title: '工具定义怎么写', text: '名字说是什么工具，用途说它能做什么、什么时候用，参数说要填什么、从哪里取。模型只看这几句来决定填不填单子、怎么填，写得越清楚，填得越准。' },
  ],
};
export const lookupEntries = (service: string, levelId = 'connect-model'): readonly LookupEntry[] => [
  { title: '申请 API key', text: keyHelp(service) },
  { title: '电话打不通怎么办', text: `401 是 key 不对，重新粘贴一次。402 是没有余额，去${spaced(service)}平台充值。429 是太频繁，等一会儿。连不上就检查网络。` },
  { title: '花多少钱', text: '按 token 收费，输入和输出分开算，价格在服务商的网站上查。只有点“运行”才花钱；连接、改画布和核对都不花。想省一点，就在信里写清要多长。' },
  { title: '换别家模型', text: '双击 LLM Call，在“模型服务”里选一家，地址会自动填好。模型名称要照那家的 API 文档填，不是网页上看到的产品名。' },
  { title: '记住连接和凭据文件', text: 'key 默认只留在这个页面里，刷新就没了。勾“记住连接”会存在这个浏览器里，没有加密，公用电脑别勾。“导出凭据文件”里的 key 是明文，自己保管好。' },
  { title: '画布怎么用', text: '点一下或拖动组件箱里的组件，就加到画布上。从右边的端口拖到左边的端口，就连上线。选中以后按 Delete 删除，Ctrl+Z 撤销。' },
  { title: '只给数据的组件', text: '平的、浅底的组件只给数据：不打电话、不跑腿、不写记录、不选路，比如本轮用户消息、系统提示、消息组装。它们没有执行端口，谁要用，就在谁动手前现做一份；没人用的不跑，显示成灰的。' },
  { title: '执行线', text: '立起来、左边带一条色带的组件是做事的，比如 LLM Call、Tool Use、实际输出。只用数据线时，系统按数据线自己排先后。有了判断和转圈，先后要您来定：从“继续”接到下一个的“进入”，没人接进来的那个就是起点。' },
  ...(BY_LEVEL[levelId] ?? []),
];
