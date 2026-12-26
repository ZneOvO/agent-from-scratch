// 第二关“组装消息”：先听听她怎么答（导入），再工牌、递聊天记录、按格式写登记单、换一位客人。文字照抄 docs/plans/browser-only/levels-02-04-redesign-spec.md 第三节，要改先改那里；任务 4 收成模块那几句照 docs/plans/learner-experience/modules-tasks.md 第五节。
// 这里是引导，不是台词：说到机制一律写“模型”；“她”指电话那头的员工。
import { COMPOSE_LETTERS } from '../../../../../packages/levels/src/canvas-tasks';
import { COMPOSE_FORMAT } from '../../../../../packages/levels/src/compose-messages';
import { SENT, fed, has, moduleStep, saw, tried, wired } from './guide';
import { BADGE_LINE } from './handover';
import type { GuidePort, GuideSituation, GuideTip, GuideWire, GuidedLevel } from './guide';
import { levelTwoReaction } from './level-02-story';
import { seamHint } from './seam-hint';

const INPUT = 'input.current', SYSTEM = 'system.prompt', HISTORY = 'input.history', COMPOSE = 'messages.build', MODEL = 'llm.call', OUTPUT = 'output';
const port = (kind: string, name: string): GuidePort => ({ kind, port: name });
const badgeIn: GuideWire = { from: port(SYSTEM, 'text'), to: port(COMPOSE, 'system') };
const letterIn: GuideWire = { from: port(INPUT, 'text'), to: port(COMPOSE, 'currentInput') };
const pastIn: GuideWire = { from: port(HISTORY, 'messages'), to: port(COMPOSE, 'history') };
const stackIn: GuideWire = { from: port(COMPOSE, 'messages'), to: port(MODEL, 'messages') };
const answerOut: GuideWire = { from: port(MODEL, 'text'), to: port(OUTPUT, 'text') };
const oldLine = port(MODEL, 'text');
/** 写好名字那一句。演示里“帮我做这一步”填的就是它。 */
export { BADGE_LINE };
/** 登记单的四个字段，写在格式要求里。第三关去掉这段格式时也认它们。 */
export const FIELDS: readonly string[] = ['destination', 'timesPerWeek', 'lettersPerTime', 'reminders'];
const formatted = (system: string): boolean => FIELDS.every(field => system.includes(field));
/** 工牌上有登记单的格式：四个字段都写到了。 */
export const hasFormat = ({ system }: GuideSituation): boolean => formatted(system);
/** 设置里填工牌的那一栏。 */
export const BADGE_FIELD = 'textarea[aria-label="系统提示"]';
/** 打开“系统提示”，贴着那一栏说怎么写格式。学习者自己写：接在后面，原来的话一句不动。 */
const FORMAT_TIP: GuideTip = {
  at: BADGE_FIELD, title: '把格式接在后面',
  lines: ['接在原来的话后面，另起一行。原来写的都留着。', `照抄这段就行：${COMPOSE_FORMAT}`],
  copy: COMPOSE_FORMAT, filled: element => element instanceof HTMLTextAreaElement && formatted(element.value),
};
const named = ({ system, staff }: GuideSituation) => staff !== '' && system.includes(staff);
const ALL = [INPUT, SYSTEM, HISTORY, COMPOSE, MODEL, OUTPUT];
/** 任务的编号，导入算第 1 个。问题清单和插步都按它数。 */
const INTRO = 1, BADGE = 2, PAST = 3, FORM = 4, FINAL = 5;

export const levelTwo: GuidedLevel = {
  levelId: 'compose-messages',
  reaction: levelTwoReaction,
  // 画布上已经有第一关的三样。组装放在 LLM Call 左边，挤不下就让 LLM Call 和右边的往右挪；工牌和聊天记录挨着组装或者信。
  placements: {
    [MODEL]: 'center', [OUTPUT]: { beside: MODEL, side: 'right' }, [INPUT]: { beside: MODEL, side: 'left' },
    [COMPOSE]: { beside: MODEL, side: 'left', makeRoom: true },
    [SYSTEM]: [{ beside: COMPOSE, side: 'left' }, { beside: INPUT, side: 'above' }, { beside: COMPOSE, side: 'above' }],
    [HISTORY]: [{ beside: COMPOSE, side: 'left' }, { beside: INPUT, side: 'below' }, { beside: COMPOSE, side: 'below' }],
  },
  // LLM Call 的“消息列表”接的是消息组装：没介绍过组装，先不露出来。
  newPorts: [{ from: BADGE, after: COMPOSE }],
  shelfNote: task => task === INTRO ? '听完她怎么答，组件箱会多出新东西。' : task === BADGE ? '下一个任务会多出“历史消息”。' : '这一关就这六样。',
  problems: [
    { id: 'who', text: '她不知道自己是谁、在哪上班', appears: { after: INTRO }, solvedBy: BADGE },
    { id: 'forgets', text: '她记不住客人说过的话', appears: { after: INTRO }, solvedBy: PAST },
    { id: 'form', text: '她不知道登记单该写成什么样', appears: { task: FORM, step: 'try-form' }, solvedBy: FORM },
  ],
  tasks: [
    {
      title: '先听听她怎么答', stamp: [], intro: { skip: '跳过导入' }, letter: COMPOSE_LETTERS.badge,
      teach: '画布还是上一关的样子：客人的信直接交给 LLM Call，别的什么都没有。\n先跑一次，听听她怎么答。',
      learned: '',
      opens: [INPUT, MODEL, OUTPUT], fresh: [],
      figure: () => [],
      steps: [
        { id: 'try-badge', text: '点“运行”，听听她怎么介绍自己', hint: '这是小满的第一封信。这一次不核对，跑完就算。', trial: { key: 'badge' }, help: { does: 'run' }, done: tried('badge') },
        { id: 'try-count', text: '换下一封，再点“运行”', hint: '您给她起的名字，这通电话里没人告诉过她。她在哪上班、该做什么，也没人说过。小满接着来了第二封信，先换上。', brief: '小满接着来了第二封信，先换上。', action: { label: '换下一封', does: 'letter' }, trial: { key: 'count', letter: COMPOSE_LETTERS.count }, help: { does: 'run' }, done: tried('count') },
        {
          id: 'look', text: '看看她这次收到了什么', hint: '上一封信这次没递给她。“每次 2 封”是寄去哪里，她只能猜。双击 LLM Call，点“本轮详情”：只有这一封信，没有工牌，也没有上一封信。', brief: '双击 LLM Call，点“本轮详情”，看看有没有上一封信。',
          look: { id: 'look', at: SENT, title: '只有这一封信', lines: ['没有工牌，也没有上一封信。模型这一次能看到的全部内容，叫上下文。没递进去的，它就不知道。'] },
          help: { does: 'open', kind: MODEL, tab: 'latest' }, done: saw('look'),
        },
      ],
    },
    {
      title: '工牌', stamp: ['有工牌了'], run: 1, letter: COMPOSE_LETTERS.badge, keep: '放进聊天记录，去下一个任务',
      compare: { letter: 'badge', before: '加工牌之前', after: '加工牌之后' },
      teach: '她不知道自己是谁，是因为没人告诉过她。\n给她一张工牌：写着她是谁、在哪上班、守什么规矩。这张工牌叫系统提示，每通电话都先递给她，再递客人的信。\n递的时候，每样东西前面都标着是谁的：工牌标“系统提示”，客人的信标“用户”。\n把这几样标好、按顺序叠起来交给 LLM Call 的组件叫消息组装。',
      learned: '没有系统提示，模型不知道自己是谁；有了，它每次先读到这几句，再读客人的信。',
      opens: [INPUT, SYSTEM, COMPOSE, MODEL, OUTPUT], fresh: [SYSTEM, COMPOSE],
      figure: ({ graph }) => [{ box: '工牌', on: wired(graph, badgeIn) }, { box: '客人的信', on: wired(graph, letterIn) }, { arrow: '→', on: wired(graph, badgeIn) && wired(graph, letterIn) }, { box: '消息组装', on: has(graph, COMPOSE) }, { arrow: '→', on: wired(graph, stackIn) }, { box: 'LLM Call', on: has(graph, MODEL) }, { arrow: '→', on: wired(graph, answerOut) }, { box: '回信', on: has(graph, OUTPUT) }],
      steps: [
        { id: 'add-parts', text: '放上“系统提示”和“消息组装”', hint: '组装放在 LLM Call 左边，信和工牌都先交给它。', help: { does: 'add', kinds: [SYSTEM, COMPOSE] }, done: ({ graph }) => has(graph, SYSTEM) && has(graph, COMPOSE) },
        {
          id: 'name', text: '在工牌上写她的名字', hint: `双击“系统提示”，写一句：${BADGE_LINE}`,
          tip: { at: BADGE_FIELD, title: '写一句她是谁', lines: [`照抄这句就行：${BADGE_LINE}`], copy: BADGE_LINE, filled: (element, staff) => element instanceof HTMLTextAreaElement && element.value.includes(staff) },
          help: { does: 'write', kind: SYSTEM, text: BADGE_LINE }, done: named,
        },
        { id: 'wire-badge', text: '把工牌接到组装上', hint: '系统提示的“文本”→ 消息组装的“系统提示”。', wire: badgeIn, help: { does: 'wire', wire: badgeIn }, done: ({ graph }) => wired(graph, badgeIn) },
        { id: 'wire-letter', text: '把信接到组装上', hint: '本轮用户消息的“文本”→ 消息组装的“本轮输入”。', wire: letterIn, help: { does: 'wire', wire: letterIn }, done: ({ graph }) => wired(graph, letterIn) },
        { id: 'unwire-old', text: '删掉上一关那根直通的线', hint: '点一下本轮用户消息连到 LLM Call“文本”的线，按 Delete。LLM Call 左边的“文本”和“消息列表”只能接一个。', brief: '点一下亮着的那根线，按 Delete。', help: { does: 'unwire', port: oldLine }, done: ({ graph }) => !fed(graph, oldLine) },
        { id: 'wire-stack', text: '把叠好的消息交给电话线', hint: '消息组装的“消息列表”→ LLM Call 的“消息列表”。', wire: stackIn, help: { does: 'wire', wire: stackIn }, done: ({ graph }) => wired(graph, stackIn) },
        { id: 'run', text: '再点“运行”，和导入那次比一比', hint: '回信旁边有“加工牌之前”“加工牌之后”两栏。', help: { does: 'run' }, done: ({ passed }) => passed },
        {
          id: 'look', text: '看看她这次收到了什么', hint: '双击 LLM Call，点“本轮详情”。这回是两条消息，前面写着“系统提示”和“用户”。导入那次只有客人的信。', brief: '双击 LLM Call，点“本轮详情”，数一数有几条消息。',
          more: ['消息的角色', '模型靠前面标的角色分清哪句是规矩、哪句是客人说的。系统提示是工牌上的话，用户是客人的信。'],
          look: { id: 'look', at: SENT, title: '这回是两条消息', lines: ['“系统提示”是工牌，“用户”是客人的信。导入那次只有客人的信，没有工牌。'] },
          help: { does: 'open', kind: MODEL, tab: 'latest' }, done: saw('look'),
        },
      ],
    },
    {
      title: '递聊天记录', stamp: ['记得了'], run: 2, letter: COMPOSE_LETTERS.count, keep: '放进聊天记录，去下一个任务',
      compare: { letter: 'count', before: '递记录之前', after: '递记录之后' },
      teach: '她记不住，是因为上一封信这次没递给她。\n模型不记得上一通电话，想让它知道之前聊过什么，就把聊天记录一起递过去。\n装聊天记录的组件叫历史消息，接到组装上，排在工牌后面、新信前面。\n客人说过的标“用户”，她自己答过的标“模型”，正式的名字叫助手。',
      learned: '模型自己不记事；把聊天记录每次一起递过去，它才接得上。',
      opens: ALL, fresh: [HISTORY],
      figure: ({ graph }) => [{ box: '工牌', on: wired(graph, badgeIn) }, { box: '聊天记录', on: wired(graph, pastIn) }, { box: '新的信', on: wired(graph, letterIn) }, { arrow: '→', on: wired(graph, pastIn) }, { box: '消息组装', on: has(graph, COMPOSE) }, { arrow: '→', on: wired(graph, stackIn) }, { box: 'LLM Call', on: has(graph, MODEL) }],
      steps: [
        { id: 'add-history', text: '放上“历史消息”', hint: '上一封信和回信已经在里面。双击能看。', help: { does: 'add', kinds: [HISTORY] }, done: ({ graph }) => has(graph, HISTORY) },
        { id: 'wire-history', text: '把聊天记录接到组装上', hint: '历史消息的“消息列表”→ 消息组装的“历史消息”。', wire: pastIn, help: { does: 'wire', wire: pastIn }, done: ({ graph }) => wired(graph, pastIn) },
        { id: 'run', text: '再点“运行”，和导入那次比一比', hint: '回信旁边有“递记录之前”“递记录之后”两栏。', help: { does: 'run' }, done: ({ passed }) => passed },
        {
          id: 'look', text: '看看她这次收到了什么', hint: '双击 LLM Call，点“本轮详情”。这回有四条：系统提示、用户、模型、用户。“模型”那条是她自己上次说的。', brief: '双击 LLM Call，点“本轮详情”。这回有四条。',
          more: ['为什么要标是谁说的', '要是不标，“已记下：寄往码头镇”这句，她分不清是客人说的还是自己说的。模型这一次能看到的全部内容，就叫上下文：工牌、聊天记录、新的信。'],
          look: { id: 'look', at: SENT, title: '这回有四条', lines: ['“模型”那条是她自己上次说的，正式的名字叫助手。标清楚了，她才分得出哪句是谁说的。'] },
          help: { does: 'open', kind: MODEL, tab: 'latest' }, done: saw('look'),
        },
      ],
    },
    {
      title: '按格式写登记单', stamp: ['格式对了'], run: 3, letter: COMPOSE_LETTERS.form,
      compare: { letter: 'form', before: '写格式之前', after: '写格式之后', missing: '第一次没试' },
      teach: '先照现在的样子跑一次，看她写出来的登记单长什么样。',
      learned: '不写格式，她只能自己编；系统提示能规定回答的样子。规矩写通用的，不写某一位客人的事。',
      opens: ALL, fresh: [],
      figure: () => [],
      steps: [
        { id: 'try-form', text: '先点“运行”，看她自己写的登记单', hint: '工牌上还没写格式。这一次不核对，跑完就算。', trial: { key: 'form' }, skip: { label: '跳过这一步', does: 'skip-trial' }, help: { does: 'run' }, done: tried('form') },
        {
          id: 'read-form', text: '看看她自己写的登记单', hint: '看看她写成了什么样。结果关掉了，就点画布底下的“结果”。',
          look: { id: 'form', at: '.letter-results .letter-answer', title: '她自己编的格式', lines: ['没人告诉过她登记单长什么样，她只能自己编。'] },
          help: { does: 'results' }, done: saw('form'),
        },
        {
          id: 'format', text: '把登记单的格式写进工牌',
          lead: '她不知道规定格式是什么样，只能自己编。程序要直接读这份登记单，所以整段只能是 JSON，前后不能有别的字。规矩写成通用的，换一位客人还能用。',
          hint: '双击“系统提示”，把格式接在原来的话后面。要写的那段在旁边，可以复制。',
          card: 'json', tip: FORMAT_TIP, help: { does: 'write', kind: SYSTEM, text: COMPOSE_FORMAT }, done: hasFormat,
        },
        { id: 'run', text: '再点“运行”，和第一次比一比', hint: '回答整段是 JSON 才算对。', help: { does: 'run' }, done: ({ passed }) => passed },
      ],
    },
    {
      title: '换一位客人', stamp: ['记住了'], run: 'final', letter: COMPOSE_LETTERS.transfer,
      // 整门课第一次讲模块：换一位客人，正好是整个拿来再用一次。
      teach: '系统提示、历史消息、本轮用户消息、消息组装，这四样只管一件事：把发给模型的消息备齐。做同一件事的几样，收成一个模块。以后整个拿来用；要改，就进到里面改。\n方案不用动。聊天记录换成了这位客人的，工牌还是那一张。\n这封信您没见过，方案还对，才说明前面三样都做对了。',
      learned: '做同一件事的几样收成一个模块。换了客人，整个拿来就能用。',
      stuck: '工牌上是不是写了上一位客人的事？',
      opens: ALL, fresh: [],
      figure: () => [],
      steps: [
        // 必须收，不给跳过：没做完这两步，“运行”是灰的，鼠标停上去写着先做哪一步。
        { id: 'collect', text: '把备消息的四样收成一个模块', hint: '按住 Shift 点：系统提示、历史消息、本轮用户消息、消息组装，再点“收成模块”。它叫“上下文组装”。', brief: '按住 Shift 点亮着的四样，再点“收成模块”。', ...moduleStep({ does: 'collect', module: 'context' }) },
        { id: 'visit', text: '双击“上下文组装”，进去看看，再回来', hint: '四样原样都在。外面只剩一个口：消息列表。收不收，她收到的消息一个字都不差。', ...moduleStep({ does: 'enter', module: 'context', back: true }) },
        { id: 'run', text: '点“运行”，回这封信', hint: '聊天记录已经换成阿禾的。', help: { does: 'run' }, done: ({ passed }) => passed },
        { id: 'finish', text: '收好信，结束这一关', hint: '这一关在运行成功时就已经通过了。看够了再收。', action: { label: '收好信', does: 'finish' }, help: { does: 'finish' }, done: ({ finished }) => finished },
      ],
    },
  ],
  repairs: [
    { id: 'repair-model', from: 1, text: '把 LLM Call 放回画布', hint: '它不在画布上了，电话线断了。', help: { does: 'add', kinds: [MODEL] }, needed: ({ graph }) => !has(graph, MODEL), done: () => false },
    { id: 'repair-connection', from: 1, text: '重新接上电话线', hint: '双击 LLM Call，核对模型服务，填上您的 API key，点“保存并连接”。画布上的线都还在。', brief: '核对模型服务，填上您的 API key，点“保存并连接”。', help: { does: 'connect' }, needed: ({ connected }) => !connected, done: () => false },
    { id: 'repair-ends', from: 1, text: '把“本轮用户消息”和“实际输出”放回画布', hint: '少一个，信就没有来处，或者没有去处。', help: { does: 'add', kinds: [INPUT, OUTPUT] }, needed: ({ graph }) => !has(graph, INPUT) || !has(graph, OUTPUT), done: () => false },
    { id: 'repair-answer', from: 1, text: '把回答接回出口', hint: '从 LLM Call 右边的“文本”，拖到“实际输出”左边的“文本”。', wire: answerOut, help: { does: 'wire', wire: answerOut }, needed: ({ graph }) => !wired(graph, answerOut), done: () => false },
    // 下面这些是任务 1、2 搭的，从下一个任务起才会“缺”。导入不插这些步。
    { id: 'repair-parts', from: PAST, text: '把“系统提示”和“消息组装”放回画布', hint: '工牌和组装都要在。', help: { does: 'add', kinds: [SYSTEM, COMPOSE] }, needed: ({ graph }) => !has(graph, SYSTEM) || !has(graph, COMPOSE), done: () => false },
    { id: 'repair-badge', from: PAST, text: '把工牌接回组装上', hint: '系统提示的“文本”→ 消息组装的“系统提示”。', wire: badgeIn, help: { does: 'wire', wire: badgeIn }, needed: ({ graph }) => !wired(graph, badgeIn), done: () => false },
    { id: 'repair-letter', from: PAST, text: '把信接回组装上', hint: '本轮用户消息的“文本”→ 消息组装的“本轮输入”。', wire: letterIn, help: { does: 'wire', wire: letterIn }, needed: ({ graph }) => !wired(graph, letterIn), done: () => false },
    { id: 'repair-old', from: PAST, text: '删掉直通 LLM Call“文本”的线', hint: '点一下连到 LLM Call 左边“文本”的线，按 Delete。消息已经由组装递过去了。', brief: '点一下连到 LLM Call 左边“文本”的线，按 Delete。', help: { does: 'unwire', port: oldLine }, needed: ({ graph }) => fed(graph, oldLine), done: () => false },
    { id: 'repair-stack', from: PAST, text: '把叠好的消息接回电话线', hint: '消息组装的“消息列表”→ LLM Call 的“消息列表”。', said: seamHint(stackIn), wire: stackIn, help: { does: 'wire', wire: stackIn }, needed: ({ graph }) => !wired(graph, stackIn), done: () => false },
    { id: 'repair-remember-1', from: PAST, until: PAST, text: '把任务 1 的问答放进聊天记录', hint: '任务 1 的问答还没放进来。点下面的按钮补上。', action: { label: '放进聊天记录', does: 'remember' }, help: { does: 'remember' }, needed: ({ history }) => history < 2, done: () => false },
    { id: 'repair-history', from: FORM, text: '把“历史消息”放回画布', hint: '聊天记录在它里面。', help: { does: 'add', kinds: [HISTORY] }, needed: ({ graph }) => !has(graph, HISTORY), done: () => false },
    { id: 'repair-past', from: FORM, text: '把聊天记录接回组装上', hint: '历史消息的“消息列表”→ 消息组装的“历史消息”。', wire: pastIn, help: { does: 'wire', wire: pastIn }, needed: ({ graph }) => !wired(graph, pastIn), done: () => false },
    { id: 'repair-remember-2', from: FORM, until: FORM, text: '把前面的问答放进聊天记录', hint: '前面任务的问答还没放全。点下面的按钮补上。', action: { label: '放进聊天记录', does: 'remember' }, help: { does: 'remember' }, needed: ({ history }) => history < 4, done: () => false },
    { id: 'repair-format', from: FINAL, text: '把登记单的格式写回工牌', hint: '工牌上的格式要求不见了。双击“系统提示”，接在原来的话后面。', tip: FORMAT_TIP, help: { does: 'write', kind: SYSTEM, text: COMPOSE_FORMAT }, needed: now => !hasFormat(now), done: () => false },
  ],
};
