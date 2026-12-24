// 新组件的介绍页（访谈记录意见 5）：进入有新组件的任务时，一个新组件一页。
// 比喻照抄各关任务里 teach、after 的说法，要改先改那里，再改这里。
// 这里只有文字，不引别的模块：端到端测试的准备脚本也读它，把介绍先记成看过。

/** 一个端口在介绍页上的一句话。端口名照组件定义写；这一关还没教的端口不显示，它的话也不显示。 */
export interface IntroPort { readonly port: string; readonly text: string; readonly label?: string }

export interface ComponentIntro {
  readonly title: string;
  /** 这一页还讲另一种组件：示意图里先画它。两种是一对，分两页讲不清。 */
  readonly pair?: string;
  /** 在驿站里比作什么。要分段就换行。 */
  readonly like: string;
  /** 做事的组件：执行线什么时候轮到它，做完往哪走。 */
  readonly when?: string;
  readonly takes: readonly IntroPort[];
  readonly gives: readonly IntroPort[];
  /** 没有要接的输入时，说一句为什么。 */
  readonly takesNone?: string;
  /** 不往下交东西时，说一句结果去了哪。 */
  readonly givesNone?: string;
}

export const COMPONENT_INTROS: Readonly<Record<string, ComponentIntro>> = {
  // 第一关
  'llm.call': {
    title: 'LLM Call',
    like: '电话线。电话那头是大语言模型（LLM），会读会写的程序。您的话从左边进去，回答从右边出来。每打一次电话，都花一点话费。',
    takes: [
      { port: 'text', text: '要交给模型的一句话，比如客人的信。' },
      { port: 'messages', text: '叠好、标好谁说的一叠消息：工牌、聊天记录、新来的信。' },
      { port: 'tools', text: '工具目录：有哪些工具、每个怎么用。' },
    ],
    gives: [
      { port: 'text', text: '模型的回答。' },
      { port: 'toolRequests', text: '模型说要用哪个工具、网址是什么，也叫工具请求。' },
      { port: 'response', text: '模型这次回话的原样，要加进本轮新增上下文。' },
    ],
  },
  'input.current': {
    title: '本轮用户消息',
    like: '客人的这封信。信已经装在里面，消息从这里出发。',
    takes: [],
    takesNone: '不用接。信的内容跟着任务换，在它的设置里能看到。',
    gives: [{ port: 'text', text: '这封信的文字。' }],
  },
  output: {
    title: '实际输出',
    like: '回信的出口。接到这里的东西，就是最后交到客人手上的。',
    takes: [
      { port: 'text', text: '要寄出去的回信。' },
      { port: 'toolResults', text: '取回来的资料，原样给客人看。' },
    ],
    gives: [],
    givesNone: '不往下交。结果显示在右边。',
  },
  // 第二关
  'system.prompt': {
    title: '系统提示',
    like: '工牌。写着她是谁、在哪上班、守什么规矩。每通电话都先递给她，再递客人的信。',
    takes: [],
    takesNone: '不用接。工牌上的字在它的设置里写。',
    gives: [{ port: 'text', text: '工牌上写的话。交给组装时标作“系统提示”。' }],
  },
  'messages.build': {
    title: '消息组装',
    like: '把要递给她的东西叠成一叠：工牌在最上面，聊天记录在中间，新来的信在最后，每样前面标上是谁的。',
    takes: [
      { port: 'system', text: '工牌，也就是系统提示。可以不接。' },
      { port: 'history', text: '聊天记录，也就是历史消息。可以不接。' },
      { port: 'currentInput', text: '客人的这封信。一定要接。' },
    ],
    gives: [{ port: 'messages', text: '叠好、标好的一叠消息，交给 LLM Call。' }],
  },
  'input.history': {
    title: '历史消息',
    like: '聊天记录本。之前客人说过什么、她怎么答的，都记在里面。模型不记得上一通电话，要把记录一起递过去它才知道。',
    takes: [],
    takesNone: '不用接。跑完一次，可以把那封信和回信放进来。',
    gives: [{ port: 'messages', text: '之前的对话：客人说的标“用户”，她答的标“模型”。' }],
  },
  // 第三关
  'tools.define': {
    title: '工具定义',
    like: '工具目录。写着有哪些工具、每个怎么用。是写给模型看的，模型靠它决定什么时候用、怎么用。',
    takes: [],
    takesNone: '不用接。目录的内容在它的设置里写。',
    gives: [{ port: 'tools', text: '工具目录，接到 LLM Call 的“工具定义”。' }],
  },
  'tools.execute': {
    title: 'Tool Use',
    like: '工具。模型自己上不了网，真去取网页的是它：照她说的网址去资料柜，把资料原样取回来。',
    takes: [{ port: 'toolRequests', text: '她说要用哪个工具、网址是什么，也就是工具请求，从 LLM Call 来。' }],
    gives: [{ port: 'results', text: '工具拿回来的资料，也叫工具结果。' }],
  },
  // 第四关
  'round.append': {
    title: '本轮新增上下文，和更新它的组件',
    pair: 'round.context',
    like: '本轮新增上下文是个收件夹：每一圈开始时是空的，自己不会往里收东西。\n往里放的是“更新本轮上下文”：走到它，就把收到的那一样放进收件夹的最后。要放几样，就摆几张。\n转回循环历史时，夹子里的都接到那叠消息后面，夹子又空了。',
    takes: [{ port: 'content', text: '一次收一样：她这次的回话，或者工具结果。' }],
    gives: [],
    givesNone: '“更新”不往下交东西，它只改本轮新增上下文。本轮新增上下文交出这一圈新添的几条，给循环历史。',
  },
  'branch.tools': {
    title: '是否有工具请求',
    like: '岔路口。看她这次有没有工具请求：有就去取资料，没有就是可以回信了。',
    takes: [{ port: 'toolRequests', text: '她这次的回话。' }],
    gives: [
      { port: 'true', text: '有请求：执行线往取资料那边走。' },
      { port: 'false', text: '无请求：执行线往回信那边走。' },
    ],
  },
  'history.loop': {
    title: '循环历史',
    like: '一叠越放越厚的消息，每次打电话都整叠递给她。她只看得到这一叠，这一叠就叫上下文。',
    takes: [
      { port: 'initial', text: '第一圈要给她的消息。' },
      { port: 'update', text: '这一圈新添的几条，接在后面，前面的不动。' },
      { port: 'repeat', text: '执行线回到这里，就再转一圈。' },
    ],
    gives: [{ port: 'messages', text: '接好的一整叠，交给 LLM Call。' }],
  },
  // 第五关
  'session.save': {
    title: '保存会话',
    like: '记登记簿。把这次的问答记进这个会话，运行结束了也还在。',
    when: '她说完一段以后。要是去取了资料，就等资料取回来。记好了，执行线接着往下走。',
    takes: [
      { port: 'response', text: '她这次回话的原样，和加进本轮新增上下文的是同一份。' },
      { port: 'results', text: '这一圈取回来的资料。没去取资料的那条路上没有，空着就行。' },
    ],
    gives: [],
    givesNone: '不往下交东西。',
  },
  'session.load': {
    title: '载入会话',
    like: '翻开登记簿。运行一开始，把这个会话记过的对话取出来递给她。页面上看得到，不等于她收到了。',
    takes: [],
    takesNone: '不用接。它自己翻这个会话的登记簿。',
    gives: [{ port: 'history', text: '这个会话记过的对话，接到消息组装的“历史消息”。' }],
  },
  'session.readSupplements': {
    title: '读取补充',
    like: '看一眼客人有没有补一句。她说完一段才看，不会打断说到一半的话。',
    when: '这一段记好以后。',
    takes: [],
    takesNone: '不用接。它自己看客人刚补了什么。',
    gives: [
      { port: 'supplements', text: '客人刚补的话。加进本轮新增上下文，她下一圈才看得到。' },
      { port: 'take', text: '先更新进去，再转一圈。' },
      { port: 'empty', text: '照常往下走。' },
    ],
  },
  'session.nextTask': {
    title: '检查下一任务',
    like: '看看还有没有排着的事。有，就等这封寄出去以后，自动开始下一件。',
    when: '回信记好了、也没有补充了，寄出去之前。',
    takes: [{ port: 'response', text: '她最后的回答。' }],
    gives: [
      { port: 'task', text: '这封照样寄出去，寄完自动开始下一件。' },
      { port: 'empty', text: '寄出去，就结束了。' },
    ],
  },
  // 第六关
  'context.split': {
    title: '划分历史',
    like: '把她现在的上下文分成两堆：旧内容要写成摘要，近期内容原样留下。旧内容后面已经带着一句“请写成摘要”，交给一张 LLM Call 就行。摘要要写哪几项、近期留多少，双击它能改。',
    when: '要压缩的时候，第一个轮到它。',
    takes: [],
    takesNone: '不用接。它自己看现在的上下文。',
    gives: [
      { port: 'old', text: '要写成摘要的那些，一叠消息。' },
      { port: 'recent', text: '原样留下的那几条。等摘要写好，一起换上去。' },
    ],
  },
  'context.update': {
    title: '换上摘要',
    like: '把循环历史里的旧内容拿掉，换成摘要和近期内容。只换她要看的，会话里存的原文不动。',
    when: '摘要写好以后。换好了，再转一圈，循环历史才会把换好的递给她。',
    takes: [
      { port: 'summary', text: '写好的摘要，是一段文字。' },
      { port: 'recent', text: '划分历史留下的近期内容。' },
    ],
    gives: [],
    givesNone: '不往下交东西，它改的是循环历史。执行线照样往下走。',
  },
  'context.check': {
    title: '检查用量',
    like: '看看快满了没有。看的是上一次叫她，一共用了多少。用到多少算快满，双击它能改。',
    when: '每次叫她之前。写摘要那一次不用看。',
    takes: [],
    takesNone: '不用接。它自己看上一次的用量。刚压缩完还没叫过她，算没超过。',
    gives: [
      { port: 'over', text: '先压缩，再接着转。' },
      { port: 'under', text: '照常叫她。' },
    ],
  },
  // 第七关
  'skills.list': {
    title: 'Skill 清单',
    like: '把可用的 Skill 列成一份目录，接在系统提示后面：每份叫什么，什么时候用。正文不在里面，她要用哪份，再用 read_skill 读。',
    takes: [{ port: 'system', text: '前面那张交来的系统提示。' }],
    gives: [{ port: 'system', text: '接上目录的系统提示，交给消息组装。' }],
  },
  // 第八关
  'memory.notes': {
    title: '记忆',
    like: '把记下的习惯接在系统提示后面，只带还有效的，每条带着编号。每次运行开始时读一次；运行中刚记、刚改的，下一次运行才带上。',
    takes: [{ port: 'system', text: '前面那张交来的系统提示。' }],
    gives: [{ port: 'system', text: '接上这些习惯的系统提示，交给消息组装。' }],
  },
  // 第九关
  'tools.permissions': {
    title: '权限设置',
    like: '门禁。她的每个请求先过这道门，再让工具动手。先看驿站的院墙，再看您挂的规则，最后看档位。',
    takes: [],
    takesNone: '不用接。规则和档位在“权限”页里设。',
    gives: [{ port: 'permissions', text: '门上的规则和档位，接到 Tool Use 的“权限”。' }],
  },
  // 第十关
  'agents.roster': {
    title: '帮手名册',
    like: '帮手名册。帮手是另一个员工，有自己的一张工作台。名册接在系统提示后面，像 Skill 清单那样，她看了才知道能把活派给谁。',
    takes: [{ port: 'system', text: '原来的系统提示。' }],
    gives: [
      { port: 'system', text: '接上帮手名册的系统提示。' },
      { port: 'helpers', label: '帮手', text: '帮手名单，交给 Tool Use 去派活。' },
    ],
  },
};

/** 这种组件在哪一页讲。成对讲的两种在同一页，页面按做事的那种记。 */
export const introPage = (kind: string): string => Object.entries(COMPONENT_INTROS).find(([, intro]) => intro.pair === kind)?.[0] ?? kind;
/** 有介绍页的组件。 */
export const INTRODUCED_KINDS: readonly string[] = Object.keys(COMPONENT_INTROS);

export const COMPONENTS_MET_KEY = 'agent-learning-components-met';

/** 哪些组件的介绍看过了。和剧情一样只是方便：存不下时这次打开期间仍然记得。演示和正式模式共用一份。 */
export interface ComponentsMet { has(kind: string): boolean; mark(kinds: readonly string[]): void }
export function createComponentsMet(storageKey = COMPONENTS_MET_KEY): ComponentsMet {
  const thisVisit = new Set<string>();
  const stored = (): string[] => {
    try { const value: unknown = JSON.parse(globalThis.localStorage.getItem(storageKey) ?? '[]'); return Array.isArray(value) ? value.filter(item => typeof item === 'string') : []; } catch { return []; }
  };
  return {
    has: kind => thisVisit.has(kind) || stored().includes(kind),
    mark(kinds) {
      for (const kind of kinds) thisVisit.add(kind);
      try { globalThis.localStorage.setItem(storageKey, JSON.stringify([...new Set([...stored(), ...kinds])])); } catch { /* 存不下也能接着用。 */ }
    },
  };
}
