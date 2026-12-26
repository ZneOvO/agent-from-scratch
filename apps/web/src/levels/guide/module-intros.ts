// 模块的介绍页（modules-tasks.md 第四节“随手查、名词、组件介绍”）：收成的时候弹一次，一个模块一页。
// 名字、颜色、有哪几个口在 packages/levels/src/modules.ts。这里只有文字，不引别的模块：端到端测试的准备脚本也读它，把介绍先记成看过。

/** 一个口在介绍页上的一句话。口的编号照 ModulePort.id 写。 */
export interface ModuleIntroPort { readonly port: string; readonly text: string }
export interface ModuleIntro {
  /** 管什么。要分段就换行。 */
  readonly does: string;
  readonly takes: readonly ModuleIntroPort[];
  readonly gives: readonly ModuleIntroPort[];
  /** 没有输入时，说一句为什么。 */
  readonly takesNone?: string;
}
export const MODULE_INTROS: Readonly<Record<'context' | 'tools' | 'answer' | 'compaction', ModuleIntro>> = {
  context: {
    does: '把发给模型的消息备齐。模型能看到什么，由里面这几样决定。\n以后想改这些，进到里面改，外面不用动。',
    takes: [],
    takesNone: '没有输入。要用的几样，里面都有。',
    gives: [{ port: 'messages', text: '备齐的消息，往后交给模型。' }],
  },
  tools: {
    does: '模型说要用工具，就由它执行，再把结果带回来。\n以后要在这条路上多做一件事，进到里面加，外面不用动。',
    takes: [
      { port: 'enter', text: '有工具请求时，从这里进来。' },
      { port: 'toolRequests', text: '模型要用哪个工具、怎么用。' },
      { port: 'response', text: '模型这次说的话，和工具结果一起存下来。' },
    ],
    gives: [{ port: 'again', text: '结果带回来了，回去再叫一次模型。' }],
  },
  answer: {
    does: '模型答完以后要办的几件事：把答复存下来，看客人有没有补一句，看后面有没有排队的。',
    takes: [
      { port: 'enter', text: '没有工具请求时，从这里进来。' },
      { port: 'response', text: '模型的答复，要存下来。' },
    ],
    gives: [
      { port: 'again', text: '客人补了话，加进去，回去再叫一次模型。' },
      { port: 'done', text: '没有补充了，把答复交出去。有排队的，等这次办完，再另外跑一次。' },
    ],
  },
  compaction: {
    does: '对话太长，快放不下时，把旧的写成一份摘要，换掉原来那些。近的几句照旧留着。\n点“压缩”走的就是这一串，外面的口先不接也能用。接进循环以后，每次叫模型之前都先从这里过。',
    takes: [{ port: 'enter', text: '要叫模型了，先从这里进来看用量。' }],
    gives: [
      { port: 'under', text: '还放得下，直接去叫模型。' },
      { port: 'done', text: '旧的换成摘要了，回去接着办。' },
    ],
  },
};
/** 有介绍页的模块，四个都有。 */
export const INTRODUCED_MODULES: readonly string[] = Object.keys(MODULE_INTROS);
/** 哪些模块的介绍看过了。演示和正式模式共用一份，和组件介绍一样。 */
export const MODULES_MET_KEY = 'agent-learning-modules-met';

/** 随手查里“什么是模块”那一条，两套引导用同一条。 */
export const MODULE_LOOKUP = {
  title: '什么是模块', group: '画布和组件',
  text: '做同一件事的几样组件收在一起，只留输入和输出。像写程序时的函数：给它什么、它交回什么，外面只看这两样；里面怎么做，进去改就行，外面不用动。真的 Agent 也是这样分模块写的。',
} as const;
