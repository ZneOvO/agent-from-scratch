// 第二关“像第一天上班”：工牌、递聊天记录、按格式写登记单、换一位客人。文字照抄 docs/plans/browser-only/levels-02-04-redesign-spec.md 第三节，要改先改那里。
// 这里是引导，不是台词：说到机制一律写“模型”；“她”指电话那头的员工。
import { COMPOSE_LETTERS } from '../../../../../packages/levels/src/canvas-tasks';
import { COMPOSE_FORMAT } from '../../../../../packages/levels/src/compose-messages';
import { fed, has, wired } from './guide';
import type { GuidePort, GuideSituation, GuideWire, GuidedLevel } from './guide';
import { levelTwoReaction } from './level-02-story';

const INPUT = 'input.current', SYSTEM = 'system.prompt', HISTORY = 'input.history', COMPOSE = 'messages.build', MODEL = 'llm.call', OUTPUT = 'output';
const port = (kind: string, name: string): GuidePort => ({ kind, port: name });
const badgeIn: GuideWire = { from: port(SYSTEM, 'text'), to: port(COMPOSE, 'system') };
const letterIn: GuideWire = { from: port(INPUT, 'text'), to: port(COMPOSE, 'currentInput') };
const pastIn: GuideWire = { from: port(HISTORY, 'messages'), to: port(COMPOSE, 'history') };
const stackIn: GuideWire = { from: port(COMPOSE, 'messages'), to: port(MODEL, 'messages') };
const answerOut: GuideWire = { from: port(MODEL, 'text'), to: port(OUTPUT, 'text') };
const oldLine = port(MODEL, 'text');
/** 写好名字那一句。演示里“帮我做这一步”填的就是它。 */
export const BADGE_LINE = '你叫{员工}，在 AI 驿站接待客人。';
const FIELDS = ['destination', 'timesPerWeek', 'lettersPerTime', 'reminders'];
/** 工牌上有登记单的格式：四个字段都写到了。 */
export const hasFormat = ({ system }: GuideSituation): boolean => FIELDS.every(field => system.includes(field));
const named = ({ system, staff }: GuideSituation) => staff !== '' && system.includes(staff);
const ALL = [INPUT, SYSTEM, HISTORY, COMPOSE, MODEL, OUTPUT];

export const levelTwo: GuidedLevel = {
  levelId: 'compose-messages',
  reaction: levelTwoReaction,
  // 画布上已经有第一关的三样。组装挤不进 LLM Call 左边，就放它下面；工牌和聊天记录挨着组装或者信。
  placements: {
    [MODEL]: 'center', [OUTPUT]: { beside: MODEL, side: 'right' }, [INPUT]: { beside: MODEL, side: 'left' },
    [COMPOSE]: [{ beside: MODEL, side: 'left' }, { beside: MODEL, side: 'below' }],
    [SYSTEM]: [{ beside: COMPOSE, side: 'left' }, { beside: INPUT, side: 'above' }, { beside: COMPOSE, side: 'above' }],
    [HISTORY]: [{ beside: COMPOSE, side: 'left' }, { beside: INPUT, side: 'below' }, { beside: COMPOSE, side: 'below' }],
  },
  shelfNote: task => task === 1 ? '下一个任务会多出“历史消息”。' : '这一关就这六样。',
  tasks: [
    {
      title: '工牌', stamp: ['有工牌了'], run: 1, letter: COMPOSE_LETTERS.badge, keep: '把这封信和回信放进聊天记录',
      teach: '系统提示就是工牌：写着她是谁、在哪上班、守什么规矩。每通电话都会先递上工牌，再递客人的信。消息组装把这几样按顺序叠好，交给 LLM Call。',
      learned: '系统提示是每次都先交给模型的话，写着它是谁、守什么规矩。',
      opens: [INPUT, SYSTEM, COMPOSE, MODEL, OUTPUT], fresh: [SYSTEM, COMPOSE],
      figure: ({ graph }) => [{ box: '工牌', on: wired(graph, badgeIn) }, { box: '客人的信', on: wired(graph, letterIn) }, { arrow: '→', on: wired(graph, badgeIn) && wired(graph, letterIn) }, { box: '消息组装', on: has(graph, COMPOSE) }, { arrow: '→', on: wired(graph, stackIn) }, { box: 'LLM Call', on: has(graph, MODEL) }, { arrow: '→', on: wired(graph, answerOut) }, { box: '回信', on: has(graph, OUTPUT) }],
      steps: [
        { id: 'add-parts', text: '放上“系统提示”和“消息组装”', hint: '组装放在 LLM Call 左边，信和工牌都先交给它。', help: { does: 'add', kinds: [SYSTEM, COMPOSE] }, done: ({ graph }) => has(graph, SYSTEM) && has(graph, COMPOSE) },
        { id: 'name', text: '在工牌上写她的名字', hint: `双击“系统提示”，写一句：${BADGE_LINE}`, help: { does: 'write', kind: SYSTEM, text: BADGE_LINE }, done: named },
        { id: 'wire-badge', text: '把工牌接到组装上', hint: '系统提示的“文本”→ 消息组装的“系统提示”。', wire: badgeIn, help: { does: 'wire', wire: badgeIn }, done: ({ graph }) => wired(graph, badgeIn) },
        { id: 'wire-letter', text: '把信接到组装上', hint: '本轮用户消息的“文本”→ 消息组装的“本轮输入”。', wire: letterIn, help: { does: 'wire', wire: letterIn }, done: ({ graph }) => wired(graph, letterIn) },
        { id: 'unwire-old', text: '删掉上一关那根直通的线', hint: '点一下本轮用户消息连到 LLM Call“文本”的线，按 Delete。LLM Call 左边的“文本”和“消息列表”只能接一个。', help: { does: 'unwire', port: oldLine }, done: ({ graph }) => !fed(graph, oldLine) },
        { id: 'wire-stack', text: '把叠好的消息交给电话线', hint: '消息组装的“消息列表”→ LLM Call 的“消息列表”。', wire: stackIn, help: { does: 'wire', wire: stackIn }, done: ({ graph }) => wired(graph, stackIn) },
        { id: 'run', text: '点“运行”，读回信', hint: '看看她怎么介绍自己。', help: { does: 'run' }, done: ({ passed }) => passed },
      ],
    },
    {
      title: '递聊天记录', stamp: ['记得了'], run: 2, letter: COMPOSE_LETTERS.count, keep: '把这封信和回信放进聊天记录',
      teach: '模型不记得上一通电话。想让它知道之前聊过什么，就把聊天记录一起递过去。历史消息装着之前的信和回信，接到组装上，排在工牌后面、新信前面。',
      learned: '模型自己不记事。之前聊过什么，要你每次一起递过去。',
      opens: ALL, fresh: [HISTORY],
      figure: ({ graph }) => [{ box: '工牌', on: wired(graph, badgeIn) }, { box: '聊天记录', on: wired(graph, pastIn) }, { box: '新的信', on: wired(graph, letterIn) }, { arrow: '→', on: wired(graph, pastIn) }, { box: '消息组装', on: has(graph, COMPOSE) }, { arrow: '→', on: wired(graph, stackIn) }, { box: 'LLM Call', on: has(graph, MODEL) }],
      steps: [
        { id: 'add-history', text: '放上“历史消息”', hint: '上一封信和回信已经在里面。双击能看。', help: { does: 'add', kinds: [HISTORY] }, done: ({ graph }) => has(graph, HISTORY) },
        { id: 'wire-history', text: '把聊天记录接到组装上', hint: '历史消息的“消息列表”→ 消息组装的“历史消息”。', wire: pastIn, help: { does: 'wire', wire: pastIn }, done: ({ graph }) => wired(graph, pastIn) },
        { id: 'run', text: '点“运行”', hint: '这次带着聊天记录打过去。', help: { does: 'run' }, done: ({ passed }) => passed },
        {
          id: 'look', text: '看看她这次收到了什么', hint: '双击 LLM Call，点“本轮详情”。上一封信在里面了。',
          more: ['上下文是什么', '模型这一次能看到的全部内容，就叫上下文：工牌、聊天记录、新的信。没递进去的，它就不知道。'],
          help: { does: 'open', kind: MODEL, tab: 'latest' }, done: ({ looked }) => looked,
        },
      ],
    },
    {
      title: '按格式写登记单', stamp: ['格式对了'], run: 3, letter: COMPOSE_LETTERS.form,
      teach: '想让回答长成固定的样子，就把格式写进工牌。程序要直接读这份登记单，所以整段只能是 JSON，前后不能有别的字。规矩要写成通用的：换一位客人，同一张工牌还能用。',
      learned: '系统提示能规定回答的样子。规矩写通用的，不写某一位客人的事。',
      opens: ALL, fresh: [],
      figure: () => [],
      steps: [
        { id: 'format', text: '把登记单的格式写进工牌', hint: '下面这段可以复制，也可以点“填进工牌”。', sample: COMPOSE_FORMAT, action: { label: '填进工牌', does: 'fill' }, help: { does: 'write', kind: SYSTEM, text: COMPOSE_FORMAT }, done: hasFormat },
        { id: 'run', text: '点“运行”', hint: '回答整段是 JSON 才算对。', help: { does: 'run' }, done: ({ passed }) => passed },
      ],
    },
    {
      title: '换一位客人', stamp: ['记住了'], run: 'final', letter: COMPOSE_LETTERS.transfer,
      teach: '方案不用动。聊天记录换成了这位客人的，工牌还是那一张。',
      learned: '同一张工牌、同一个方案，换了客人和聊天记录也能用。',
      stuck: '工牌上是不是写了上一位客人的事？',
      opens: ALL, fresh: [],
      figure: () => [],
      steps: [
        { id: 'run', text: '点“运行”，回这封信', hint: '聊天记录已经换成阿禾的。', help: { does: 'run' }, done: ({ passed }) => passed },
        { id: 'finish', text: '收好信，结束这一关', hint: '这一关在运行成功时就已经通过了。看够了再收。', action: { label: '收好信', does: 'finish' }, help: { does: 'finish' }, done: ({ finished }) => finished },
      ],
    },
  ],
  repairs: [
    { id: 'repair-model', from: 1, text: '把 LLM Call 放回画布', hint: '它不在画布上了，电话线断了。', help: { does: 'add', kinds: [MODEL] }, needed: ({ graph }) => !has(graph, MODEL), done: () => false },
    { id: 'repair-connection', from: 1, text: '重新接上电话线', hint: '双击 LLM Call，填上你的 API key，点“保存并连接”。画布上的线都还在。', help: { does: 'connect' }, needed: ({ connected }) => !connected, done: () => false },
    { id: 'repair-ends', from: 1, text: '把“本轮用户消息”和“实际输出”放回画布', hint: '少一个，信就没有来处，或者没有去处。', help: { does: 'add', kinds: [INPUT, OUTPUT] }, needed: ({ graph }) => !has(graph, INPUT) || !has(graph, OUTPUT), done: () => false },
    { id: 'repair-answer', from: 1, text: '把回答接回出口', hint: '从 LLM Call 右边的“文本”，拖到“实际输出”左边的“文本”。', wire: answerOut, help: { does: 'wire', wire: answerOut }, needed: ({ graph }) => !wired(graph, answerOut), done: () => false },
    // 下面这些是任务 1、2 搭的，从下一个任务起才会“缺”。
    { id: 'repair-parts', from: 2, text: '把“系统提示”和“消息组装”放回画布', hint: '工牌和组装都要在。', help: { does: 'add', kinds: [SYSTEM, COMPOSE] }, needed: ({ graph }) => !has(graph, SYSTEM) || !has(graph, COMPOSE), done: () => false },
    { id: 'repair-badge', from: 2, text: '把工牌接回组装上', hint: '系统提示的“文本”→ 消息组装的“系统提示”。', wire: badgeIn, help: { does: 'wire', wire: badgeIn }, needed: ({ graph }) => !wired(graph, badgeIn), done: () => false },
    { id: 'repair-letter', from: 2, text: '把信接回组装上', hint: '本轮用户消息的“文本”→ 消息组装的“本轮输入”。', wire: letterIn, help: { does: 'wire', wire: letterIn }, needed: ({ graph }) => !wired(graph, letterIn), done: () => false },
    { id: 'repair-old', from: 2, text: '删掉直通 LLM Call“文本”的线', hint: '点一下连到 LLM Call 左边“文本”的线，按 Delete。消息已经由组装递过去了。', help: { does: 'unwire', port: oldLine }, needed: ({ graph }) => fed(graph, oldLine), done: () => false },
    { id: 'repair-stack', from: 2, text: '把叠好的消息接回电话线', hint: '消息组装的“消息列表”→ LLM Call 的“消息列表”。', wire: stackIn, help: { does: 'wire', wire: stackIn }, needed: ({ graph }) => !wired(graph, stackIn), done: () => false },
    { id: 'repair-remember-1', from: 2, until: 2, text: '把任务 1 的问答放进聊天记录', hint: '任务 1 的问答还没放进来。点下面的按钮补上。', action: { label: '放进聊天记录', does: 'remember' }, help: { does: 'remember' }, needed: ({ history }) => history < 2, done: () => false },
    { id: 'repair-history', from: 3, text: '把“历史消息”放回画布', hint: '聊天记录在它里面。', help: { does: 'add', kinds: [HISTORY] }, needed: ({ graph }) => !has(graph, HISTORY), done: () => false },
    { id: 'repair-past', from: 3, text: '把聊天记录接回组装上', hint: '历史消息的“消息列表”→ 消息组装的“历史消息”。', wire: pastIn, help: { does: 'wire', wire: pastIn }, needed: ({ graph }) => !wired(graph, pastIn), done: () => false },
    { id: 'repair-remember-2', from: 3, until: 3, text: '把前面的问答放进聊天记录', hint: '前面任务的问答还没放全。点下面的按钮补上。', action: { label: '放进聊天记录', does: 'remember' }, help: { does: 'remember' }, needed: ({ history }) => history < 4, done: () => false },
    { id: 'repair-format', from: 4, text: '把登记单的格式写回工牌', hint: '工牌上的格式要求不见了。点下面的按钮填回去。', sample: COMPOSE_FORMAT, action: { label: '填进工牌', does: 'fill' }, help: { does: 'write', kind: SYSTEM, text: COMPOSE_FORMAT }, needed: now => !hasFormat(now), done: () => false },
  ],
};
