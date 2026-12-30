// 第四关“搭建循环”：先听听她怎么答（导入），看完再回、查完再查、顺着查到底。
// 引导见 docs/plans/browser-only/level-04-redesign-spec.md 第六节。“她”指电话那头的员工。
// 任务 1 从第三关的两根执行线开始，先搭一条能跑的直线，看到限制后再引入判断和循环。
// 任务 3 收成“工具执行”那一步照 docs/plans/learner-experience/modules-tasks.md 第五节。进来时“上下文组装”已经收着。
import { LOOP_LETTERS } from '../../../../../packages/levels/src/canvas-tasks';
import { RENEWAL_LETTER } from '../../../../../packages/levels/src/forwarding-chain';
import { ASKED, LATEST, SENT, fed, flows, has, moduleStep, saw, tried, wired } from './guide';
import type { GuidePort, GuideSituation, GuideStep, GuideWire, GuidedLevel } from './guide';
import { TOOL_CHAIN } from './level-03';
import type { FailureCard } from './trouble';
import { followNote, noReference, referenceNote } from './level-04-notes';
import { levelFourReaction } from './level-04-story';
import { seamHint } from './seam-hint';

const INPUT = 'input.current', SYSTEM = 'system.prompt', HISTORY = 'input.history', COMPOSE = 'messages.build', MODEL = 'llm.call', OUTPUT = 'output';
const TOOLS = 'tools.define', USE = 'tools.execute', APPEND = 'round.append', ROUND = 'round.context', BRANCH = 'branch.tools', LOOP = 'history.loop';
const port = (kind: string, name: string): GuidePort => ({ kind, port: name });
const line = (from: string, out: string, to: string, into: string): GuideWire => ({ from: port(from, out), to: port(to, into) });
/** 两张“更新本轮上下文”：一张收她这次的话，一张收工具结果。 */
const said = (name: string): GuidePort => ({ ...port(APPEND, name), takes: port(MODEL, 'response') }), got = (name: string): GuidePort => ({ ...port(APPEND, name), takes: port(USE, 'results') });
// 前三关搭好的数据线。
const badgeIn = line(SYSTEM, 'text', COMPOSE, 'system'), letterIn = line(INPUT, 'text', COMPOSE, 'currentInput'), pastIn = line(HISTORY, 'messages', COMPOSE, 'history');
const stackIn = line(COMPOSE, 'messages', MODEL, 'messages'), formIn = line(TOOLS, 'tools', MODEL, 'tools'), requestOut = line(MODEL, 'toolRequests', USE, 'toolRequests'), resultOut = line(USE, 'results', OUTPUT, 'toolResults');
// 任务 1 的数据线：原来的消息放进循环历史；她的工具请求和工具结果各加进本轮新增上下文，由循环历史接在后面；出口改放她的回信。
const stackToLoop = line(COMPOSE, 'messages', LOOP, 'initial'), loopToModel = line(LOOP, 'messages', MODEL, 'messages');
const responseIn: GuideWire = { from: port(MODEL, 'response'), to: said('content') }, resultsIn: GuideWire = { from: port(USE, 'results'), to: got('content') }, appendBack = line(ROUND, 'messages', LOOP, 'update');
const answerOut = line(MODEL, 'text', OUTPUT, 'text'), requestsToBranch = line(MODEL, 'toolRequests', BRANCH, 'toolRequests');
const LOOP_DATA: readonly GuideWire[] = [stackToLoop, loopToModel, appendBack, responseIn, resultsIn, answerOut, requestsToBranch];
const next = (from: string, to: string): GuideWire => line(from, 'next', to, 'enter');
/** 最终留下的六根执行线，另有一根回到循环历史。 */
const call = next(LOOP, MODEL), keepSaid: GuideWire = { from: port(MODEL, 'next'), to: said('enter') };
const decide: GuideWire = { from: said('next'), to: port(BRANCH, 'enter') }, yes = line(BRANCH, 'true', USE, 'enter');
const keepGot: GuideWire = { from: port(USE, 'next'), to: got('enter') }, no = line(BRANCH, 'false', OUTPUT, 'enter');
export const LOOP_CHAIN: readonly GuideWire[] = [call, keepSaid, decide, yes, keepGot, no];
const repeat: GuideWire = { from: got('next'), to: port(LOOP, 'repeat') };
const FULL_CHAIN: readonly GuideWire[] = [...LOOP_CHAIN, repeat];
/** 先跑一次直线。加上判断后，这两根临时的执行线分别被岔路的入口和回信的出口换掉。 */
const viaUse: GuideWire = { from: said('next'), to: port(USE, 'enter') }, viaOut: GuideWire = { from: got('next'), to: port(OUTPUT, 'enter') };
const LOOP_PARTS = [ROUND, APPEND, APPEND, BRANCH, LOOP], NEW_KINDS = [...new Set(LOOP_PARTS)];
/** 五张都在画布上：同一种要两张的，数到两张。 */
const placed = (graph: Parameters<typeof wired>[0]) => LOOP_PARTS.every(kind => graph.nodes.filter(node => node.kind === kind).length >= LOOP_PARTS.filter(item => item === kind).length);
const BEFORE = [INPUT, SYSTEM, HISTORY, COMPOSE, MODEL, OUTPUT, TOOLS, USE], ALL = [...BEFORE, ...NEW_KINDS];
/** 取回的资料里那段标亮的字，和“看全文”按钮。运行结果、“放大看”、“本轮详情”里都是同一个样子；“放大看”开着时先在它里面找。 */
const FOUND = '.fetched-page mark', FULL = '.fetched-page-more';
/** 任务的编号，导入算第 1 个。问题清单和插步都按它数。 */
const INTRO = 1, REPLY = 2, AGAIN = 3, CHAIN = 4;
const wire = (id: string, text: string, hint: string, value: GuideWire) => ({ id, text, hint, wire: value, help: { does: 'wire' as const, wire: value }, done: ({ graph }: { graph: Parameters<typeof wired>[0] }) => wired(graph, value) });

// 旧草稿可能已经搭到判断或循环。保留这些接线，不为补一次试跑要求学习者拆掉它们。
const pastLog = ({ graph }: GuideSituation) => has(graph, BRANCH) || has(graph, LOOP);
const recorded = (now: GuideSituation) => tried('round-log')(now) || pastLog(now);
const temporary = (id: string, text: string, hint: string, value: GuideWire): GuideStep => ({
  ...wire(id, text, hint, value), done: now => recorded(now) || wired(now.graph, value),
});
const WRITING = [...BEFORE, ROUND, APPEND];
const first: NonNullable<GuideStep['section']> = {
  title: '先记下她要查什么', opens: WRITING, fresh: [ROUND, APPEND],
  teach: '这封信只要查一份资料。上次查完就停了，这次先把她的请求留下来。\n圆口接要记的内容，方口决定什么时候记。',
  figure: ({ graph }) => [
    { box: 'LLM Call', on: has(graph, MODEL) }, { arrow: '→', on: wired(graph, keepSaid) },
    { box: '记请求', on: wired(graph, responseIn) }, { arrow: '→', on: wired(graph, viaUse) }, { box: 'Tool Use', on: has(graph, USE) },
  ],
};
const second: NonNullable<GuideStep['section']> = {
  title: '再记下取回的资料', opens: WRITING, fresh: [APPEND],
  teach: '第一张“更新”记了请求。再放一张，把工具结果接在请求后面。\n先沿用原来的出口。记下了，模型就读过了吗？',
  figure: ({ graph }) => [
    { box: 'Tool Use', on: has(graph, USE) }, { arrow: '→', on: wired(graph, keepGot) },
    { box: '记结果', on: wired(graph, resultsIn) }, { arrow: '→', on: wired(graph, viaOut) }, { box: '实际输出', on: has(graph, OUTPUT) },
  ],
};
const third: NonNullable<GuideStep['section']> = {
  title: '什么时候还要去查？', opens: [...WRITING, BRANCH], fresh: [BRANCH],
  teach: '要让她读到资料，得再叫她一次。可她第二次要是已经写好回信了，还要去查吗？\n把“记完就查”改成先看她有没有提出请求。',
  figure: ({ graph }) => [
    { box: '取资料', on: wired(graph, yes) }, { arrow: '←', on: wired(graph, yes) },
    { box: '有请求？', on: wired(graph, requestsToBranch) && wired(graph, decide) }, { arrow: '→', on: wired(graph, no) }, { box: '寄回信', on: wired(graph, answerOut) && wired(graph, no) },
  ],
};
const fourth: NonNullable<GuideStep['section']> = {
  title: '带着资料再叫她一次', opens: ALL, fresh: [LOOP],
  teach: '没请求就能回信了。有请求的那条路，记完工具结果还停在半路。\n把刚记下的内容接到原来的消息后面，再让模型读一遍。',
  figure: ({ graph }) => [
    { box: '记结果', on: wired(graph, keepGot) }, { arrow: '↩', on: wired(graph, repeat) },
    { box: '循环历史', on: wired(graph, stackToLoop) && wired(graph, appendBack) }, { arrow: '→', on: wired(graph, call) }, { box: 'LLM Call', on: wired(graph, loopToModel) },
  ],
};

export const levelFour: GuidedLevel = {
  levelId: 'build-loop',
  reaction: levelFourReaction,
  // 画布上已经有第三关的八样。判断挨着 LLM Call，循环历史在组装和 LLM Call 之间，本轮新增上下文在它下面，两张“更新”挨着给它们东西的。
  placements: {
    [MODEL]: 'center', [OUTPUT]: { beside: MODEL, side: 'right' }, [INPUT]: { beside: MODEL, side: 'left' },
    [COMPOSE]: { beside: MODEL, side: 'left', makeRoom: true },
    [SYSTEM]: [{ beside: COMPOSE, side: 'left' }, { beside: INPUT, side: 'above' }],
    [HISTORY]: [{ beside: COMPOSE, side: 'left' }, { beside: INPUT, side: 'below' }],
    [TOOLS]: [{ beside: MODEL, side: 'above' }, { beside: MODEL, side: 'below' }],
    [USE]: [{ beside: MODEL, side: 'below' }, { beside: OUTPUT, side: 'below' }],
    [ROUND]: [{ beside: LOOP, side: 'below' }, { beside: USE, side: 'left' }, { beside: OUTPUT, side: 'below' }],
    [APPEND]: [{ beside: MODEL, side: 'right' }, { beside: USE, side: 'right' }, { beside: USE, side: 'below' }, { beside: OUTPUT, side: 'below' }, { beside: OUTPUT, side: 'above' }],
    [BRANCH]: [{ beside: MODEL, side: 'right' }, { beside: OUTPUT, side: 'above' }, { beside: MODEL, side: 'above' }],
    [LOOP]: [{ beside: COMPOSE, side: 'below' }, { beside: MODEL, side: 'below' }, { beside: COMPOSE, side: 'above' }],
  },
  // 导入和第三关结束时一模一样，执行端口也在；看完“本轮新增上下文，和更新它的组件”那页，LLM Call 露出“原始响应”。
  newPorts: [{ from: REPLY, after: APPEND }],
  shelfNote: task => task === INTRO ? '听完她怎么答，组件箱会多出新东西。' : task === REPLY ? '每一段只添这次要用的组件。' : task === AGAIN ? '这个任务不加新组件。' : '这一关就这十二样。',
  // 次数用完了：说清是哪条上限、去哪改。导入那次不转圈，用不上。
  failures: (task, maxModelCalls) => task === INTRO ? {} : limitCards(task === CHAIN ? 3 : task === AGAIN ? 2 : 1, maxModelCalls),
  problems: [
    { id: 'unseen', text: '取回的资料她没看过', appears: { after: INTRO }, solvedBy: REPLY },
    { id: 'silent', text: '看完了也不回信', appears: { after: INTRO }, solvedBy: REPLY },
    { id: 'once', text: '一趟不够，也不再去查', appears: { after: INTRO }, solvedBy: AGAIN, notes: [{ after: REPLY, text: '圈能转了，再给她一封读了才知道下一份的信。' }] },
  ],
  tasks: [
    {
      title: '先听听她怎么答', stamp: [], intro: true, letter: LOOP_LETTERS.moving,
      teach: '信里请她沿新网址一直查。工具目录告诉她能怎么读网页。\n沿用上一关的方案，资料直通出口。猜猜她能读到第二份吗？',
      learned: '',
      opens: BEFORE, fresh: [],
      figure: () => [],
      steps: [
        { id: 'try-moving', text: '点“运行”，听听她怎么答', hint: '这封信问了六件事，只给了一份资料的网址。这一次不核对，跑完就算。', trial: { key: 'moving' }, help: { does: 'run' }, done: tried('moving') },
        {
          id: 'find-reference', text: '找另一份资料写在哪', hint: '在“运行结果”里点“看全文”，找写着另一份资料名字和网址的那句。结果关掉了，就点画布底下的“结果”。', brief: '在“运行结果”里点“看全文”，找写着另一份资料名字和网址的那句。',
          lead: '客人问了六件事，她取回一份就停了。实际输出里只有取回的原文，没有她的回信。',
          look: {
            id: 'output', at: [`.letter-big ${FOUND}`, `.letter-big ${FULL}`, FOUND, FULL], also: OUTPUT, unfold: FULL, title: '找另一份资料写在哪',
            lines: ['点“看全文”，找写着另一份资料名字和网址的那句。', '六个问题，这一份只答了两个，剩下的写在别的资料里。'], nothing: noReference,
          },
          note: ({ record }) => referenceNote(record),
          help: { does: 'results' }, done: saw('output'),
        },
        {
          id: 'look', text: '看看她被叫了几次', hint: '双击 LLM Call，点“本轮详情”。里面只有一问一答，取回的资料没递回给她。',
          look: { id: 'look', at: `${LATEST}.detail-conversation`, title: '她只被叫了一次', lines: ['资料取回来了，没有递回给她，所以她没机会接着查。'] },
          help: { does: 'open', kind: MODEL, tab: 'latest' }, done: saw('look'),
        },
      ],
    },
    {
      title: '看完再回', stamp: ['回信了'], run: 1, letter: LOOP_LETTERS.mailing,
      compare: {
        letter: 'mailing', from: 'call-tools', before: '第三关没查那次', after: '这一次', missing: '第三关那次没有留下记录',
        source: { title: '寄信须知', quote: '一封平信最重 20 克。……超过 20 克的信照样能寄，只是要多付钱。……超过 60 克的，请按包裹寄，见《代收包裹须知》。' },
      },
      teach: '先把请求和结果记下来，再判断要不要查资料。把新消息交给下一次调用，模型才能读完再回信。',
      learned: '取回的资料要接在消息后面，她下一次才看得到。有没有工具请求，决定接下来是去取资料还是回信。',
      opens: ALL, fresh: NEW_KINDS,
      // 三页介绍不放在一开头：接到谁，先介绍谁（下面几步的 meet）。
      meet: [],
      // 数据线和执行线合起来的一圈，接好一段亮一段。
      figure: ({ graph }) => [
        { box: '循环历史', on: has(graph, LOOP) }, { arrow: '→', on: wired(graph, loopToModel) && wired(graph, LOOP_CHAIN[0]!) }, { box: 'LLM Call', on: has(graph, MODEL) },
        { arrow: '→', on: wired(graph, requestsToBranch) && wired(graph, LOOP_CHAIN[1]!) && wired(graph, LOOP_CHAIN[2]!) }, { box: '有请求？', on: has(graph, BRANCH) }, { arrow: '→', on: wired(graph, LOOP_CHAIN[3]!) }, { box: 'Tool Use', on: has(graph, USE) },
        { arrow: '→', on: wired(graph, resultsIn) && wired(graph, responseIn) && wired(graph, LOOP_CHAIN[4]!) }, { box: '本轮新增上下文', on: has(graph, ROUND) }, { arrow: '↩', on: wired(graph, appendBack) && wired(graph, repeat) }, { box: '循环历史', on: wired(graph, appendBack) && wired(graph, repeat) },
      ],
      steps: [
        {
          id: 'add-first', section: first, meet: [APPEND], text: '放上收件夹和第一张“更新”',
          hint: '放一张“本轮新增上下文”和一张“更新本轮上下文”。更新放在 LLM Call 旁。', brief: '“本轮新增上下文”和“更新本轮上下文”各放一张。',
          help: { does: 'add', kinds: [ROUND, APPEND] }, done: ({ graph }) => has(graph, ROUND) && has(graph, APPEND),
        },
        wire('wire-response', '让第一张“更新”收到她的原话', '从 LLM Call 的“原始响应”接到“新增内容”。里面带着她的工具请求。', responseIn),
        {
          ...wire('chain-said', '让她说完就记', '方口从 LLM Call 的“继续”接到这张“更新”的“进入”。', keepSaid),
          lead: '圆口接好了。要让“更新”真的动手，得把它插到去取资料的路上。原来直达 Tool Use 的执行线会自动换掉。', card: 'wires',
        },
        temporary('chain-use', '记完请求，再去取资料', '从这张“更新”的“继续”接到 Tool Use 的“进入”。', viaUse),
        {
          id: 'add-result', section: second, text: '在 Tool Use 旁再放一张“更新”', hint: '再放一张“更新本轮上下文”。两张都往同一个收件夹里写，不用从“更新”拉线到收件夹。',
          help: { does: 'add', kinds: [APPEND, APPEND] }, done: ({ graph }) => graph.nodes.filter(node => node.kind === APPEND).length >= 2,
        },
        wire('wire-result', '让第二张“更新”收到资料', '从 Tool Use 的“工具结果”接到第二张“更新”的“新增内容”。', resultsIn),
        { ...wire('chain-got', '取到资料就记下来', '方口从 Tool Use 的“继续”接到第二张“更新”的“进入”。', keepGot), lead: '跟刚才一样，这次把“更新”插在取资料和出结果之间。' },
        temporary('chain-out', '记完资料，先照旧送到出口', '第二张“更新”的“继续”接到实际输出的“进入”。原文还是从原来的圆口送过去。', viaOut),
        {
          id: 'try-log', text: '点“运行”，试试这条直线', hint: '这次只叫模型一次，不核对回信。看看两张“更新”各记了什么。',
          trial: { key: 'round-log' }, help: { does: 'run' }, done: recorded,
        },
        {
          id: 'see-log', text: '看看记下了什么，模型读过几次', hint: '在“运行结果”里看“本轮新增上下文”。关掉了就点画布底下的“结果”。',
          look: { id: 'notebook', at: ['.letter-big .round-log', '.round-log', '.letter-results .letter-answer'], title: '记下了，她读过了吗？',
            lines: ['对照记录的顺序和调用次数。模型先开口，工具才去取资料。', '资料取回来以后，得再叫一次模型，它才有机会读到。'] },
          help: { does: 'results' }, done: now => saw('notebook')(now) || pastLog(now),
        },
        {
          id: 'add-branch', section: third, meet: [BRANCH], text: '放上“是否有工具请求”', hint: '把它放在第一张“更新”和 Tool Use 之间，准备在这里分两条路。',
          help: { does: 'add', kinds: [BRANCH] }, done: ({ graph }) => has(graph, BRANCH),
        },
        wire('wire-requests', '让判断看她有没有工具请求', 'LLM Call 的“工具请求”也接到“是否有工具请求”的“工具请求”。', requestsToBranch),
        { ...wire('chain-decide', '记完她的话，先判断', '第一张“更新”的“继续”改接到“是否有工具请求”的“进入”。', decide), lead: '刚才一记完就去取资料。把这根执行线改个方向。' },
        wire('chain-yes', '有请求才去取资料', '“是否有工具请求”的“有请求”接到 Tool Use 的“进入”。', yes),
        { id: 'unwire-results', text: '删掉资料直通出口的线', hint: '出口要留给回信。点 Tool Use 到实际输出的“工具结果”线，按 Delete。', brief: '删掉 Tool Use 到实际输出的“工具结果”线。', help: { does: 'unwire', port: port(OUTPUT, 'toolResults') }, done: ({ graph }) => !fed(graph, port(OUTPUT, 'toolResults')) },
        wire('wire-answer', '把她的回信放到出口', 'LLM Call 的“文本”→ 实际输出的“文本”。', answerOut),
        { ...wire('chain-no', '无请求才送出回信', '“是否有工具请求”的“无请求”接到实际输出的“进入”。', no), lead: '这会换掉第二张“更新”通往出口的执行线。取完资料，接下来该往哪走？' },
        {
          id: 'add-history', section: fourth, meet: [LOOP], text: '放上“循环历史”', hint: '放在“上下文组装”和 LLM Call 之间。第一遍送原信，下一遍带上新资料。',
          help: { does: 'add', kinds: [LOOP] }, done: ({ graph }) => has(graph, LOOP),
        },
        wire('wire-initial', '先放进原来的消息', '“上下文组装”的“消息列表”→ 循环历史的“历史上下文”。', stackToLoop),
        wire('wire-loop-model', '让循环历史把消息递给她', '循环历史的“消息列表”→ LLM Call 的“消息列表”。会换掉原来的线。', loopToModel),
        wire('chain-loop', '每次备好消息就叫她', '循环历史的“继续”接到 LLM Call 的“进入”。从这里开始走。', call),
        wire('wire-update', '把刚才记下的内容接在后面', '本轮新增上下文的“新增上下文”→ 循环历史的“新增上下文”。', appendBack),
        { ...wire('chain-repeat', '记完资料，转回去再读', '第二张“更新”的“继续”→ 循环历史的“再次执行”。', repeat), lead: '刚才还空着的方口就接在这里。现在她能带着工具结果再读一次了。' },
        { id: 'run', text: '点“运行”，看她的回信', hint: '还是刚才那封信。猜猜这一次模型会被叫几次？', help: { does: 'run' }, done: ({ passed }) => passed },
        {
          // 资料有没有回到她手上，只有这一步看得见。
          id: 'see-seen', text: '看看她第二次看到了什么', hint: '双击 LLM Call，点“本轮详情”，切到“第 2 次”。',
          lead: '对照原文看看，两次回信里哪些话有依据？超重怎么办，说全了吗？',
          look: { id: 'second-seen', at: SENT, turn: 2, title: '后面多了两条', lines: ['第 1 次她看到的，是原来的信。第 2 次，后面多了两条：她的工具请求，和工具结果，也就是取回的《寄信须知》。', '前面的一条没动，新的接在后面。'] },
          help: { does: 'open', kind: MODEL, tab: 'latest', turn: 2 }, done: saw('second-seen'),
        },
      ],
    },
    {
      title: '查完再查', stamp: ['转了两圈'], run: 2, letter: LOOP_LETTERS.renewal,
      teach: '信里只给了一个网址，也写了遇到新网址要接着读。\n现在能把原文送回去了。猜猜第二个网址会先出现在哪儿？',
      learned: '人写了查阅要求，模型读到新网址才知道下一步查哪儿。没有新请求就回信，不必用满次数。',
      opens: ALL, fresh: [],
      figure: () => [],
      steps: [
        { id: 'run', text: '点“运行”，这回信里只有一个网址', hint: '跑完以后，出口里是两张资料卡。第二份是她自己顺着查到的。', help: { does: 'run' }, done: ({ passed }) => passed },
        {
          // 这一关最要紧的一步：第二次请求的网址，信里没有，是她读了第一份才知道的。
          id: 'see-second', text: '看看第二次请求的网址是哪来的', hint: '双击 LLM Call，点“本轮详情”，切到“第 2 次”。',
          look: { id: 'second-call', at: ASKED, turn: 2, title: '第二次请求的网址', lines: ['信里没有这个网址。是她读了第一份才知道的。'] },
          note: ({ record }) => followNote(record, RENEWAL_LETTER.first),
          help: { does: 'open', kind: MODEL, tab: 'latest', turn: 2 }, done: saw('second-call'),
        },
      ],
    },
    {
      title: '顺着查到底', stamp: ['一件没落'], run: 'final', letter: LOOP_LETTERS.moving,
      compare: { letter: 'moving', before: '导入那次', after: '这一次' },
      teach: '方案不用动。还是导入那封搬家的信。\n查三份资料，叫她 3 次够吗？第 3 次她才提出最后一个请求。还得第 4 次读完原文、写回信。',
      callsNote: finalCalls,
      learned: '同一封信，从取回一份就停，到顺着查到底再回。',
      stuck: '是不是圈数用完了？这封信要叫她 4 次：三次取资料，一次回信。她多取了一趟就不够，在“运行设置”里把模型调用次数加到 5 或 6。',
      opens: ALL, fresh: [],
      figure: () => [],
      steps: [
        { id: 'collect', text: '把 Tool Use 和它后面那张收成一个模块', hint: '用工具、把结果带回来，是同一件事。它叫“工具执行”。', ...moduleStep({ does: 'collect', module: 'tools' }) },
        { id: 'run', text: '点“运行”，和导入那次比一比', hint: '对照栏里先是这一次的三张资料卡。导入那次收成下面一行，点一下展开。', help: { does: 'run' }, done: ({ passed }) => passed },
        { id: 'finish', text: '收好信，结束这一关', hint: '这一关在运行成功时就已经通过了。看够了再收。', action: { label: '收好信', does: 'finish' }, help: { does: 'finish' }, done: ({ finished }) => finished },
      ],
    },
  ],
  repairs: [
    { id: 'repair-model', from: 1, text: '把 LLM Call 放回画布', hint: '它不在画布上了，电话线断了。', help: { does: 'add', kinds: [MODEL] }, needed: ({ graph }) => !has(graph, MODEL), done: () => false },
    { id: 'repair-connection', from: 1, text: '重新接上电话线', hint: '双击 LLM Call，核对模型服务，填上您的 API key，点“保存并连接”。画布上的线都还在。', brief: '核对模型服务，填上您的 API key，点“保存并连接”。', help: { does: 'connect' }, needed: ({ connected }) => !connected, done: () => false },
    { id: 'repair-ends', from: 1, text: '把“本轮用户消息”和“实际输出”放回画布', hint: '少一个，信就没有来处，或者没有去处。', help: { does: 'add', kinds: [INPUT, OUTPUT] }, needed: ({ graph }) => !has(graph, INPUT) || !has(graph, OUTPUT), done: () => false },
    // 前三关搭好的那几样。
    { id: 'repair-parts', from: 1, text: '把前几关的组件放回画布', hint: '系统提示、历史消息、消息组装、工具定义、Tool Use 都要在。', help: { does: 'add', kinds: [SYSTEM, HISTORY, COMPOSE, TOOLS, USE] }, needed: ({ graph }) => [SYSTEM, HISTORY, COMPOSE, TOOLS, USE].some(kind => !has(graph, kind)), done: () => false },
    { from: 1, ...wire('repair-badge', '把工牌接回组装上', '系统提示的“文本”→ 消息组装的“系统提示”。', badgeIn), needed: ({ graph }) => !wired(graph, badgeIn), done: () => false },
    { from: 1, ...wire('repair-letter', '把信接回组装上', '本轮用户消息的“文本”→ 消息组装的“本轮输入”。', letterIn), needed: ({ graph }) => !wired(graph, letterIn), done: () => false },
    { from: 1, ...wire('repair-past', '把聊天记录接回组装上', '历史消息的“消息列表”→ 消息组装的“历史消息”。', pastIn), needed: ({ graph }) => !wired(graph, pastIn), done: () => false },
    { from: 1, ...wire('repair-form', '把工具定义接回电话线', '工具定义的“工具定义”→ LLM Call 的“工具定义”。', formIn), needed: ({ graph }) => !wired(graph, formIn), done: () => false },
    { from: 1, ...wire('repair-request', '把工具请求那根线接回去', 'LLM Call 的“工具请求”→ Tool Use 的“工具请求”。', requestOut), said: seamHint(requestOut), needed: ({ graph }) => !wired(graph, requestOut), done: () => false },
    // 只剩收工具结果的那张时，先给模型的原话补一张，别让它们抢同一个输入口。
    { id: 'repair-first', from: REPLY, until: REPLY, text: '补一张“更新”来记她的话', hint: '剩下的那张已经在记工具结果了。', help: { does: 'add', kinds: [APPEND, APPEND] }, needed: ({ graph }) => wired(graph, resultsIn) && graph.nodes.filter(node => node.kind === APPEND).length === 1, done: () => false },
    // 直线试跑仍然沿用第三关的两根数据线。已经接上判断或循环的旧草稿不用拆。
    { from: INTRO, until: REPLY, ...wire('repair-stack', '把备好的消息接回电话线', '消息组装的“消息列表”→ LLM Call 的“消息列表”。', stackIn), said: seamHint(stackIn), needed: now => !recorded(now) && !wired(now.graph, stackIn) && !wired(now.graph, loopToModel), done: () => false },
    { from: INTRO, until: REPLY, ...wire('repair-result', '把取回的资料接回出口', 'Tool Use 的“工具结果”→ 实际输出的“工具结果”。', resultOut), said: seamHint(resultOut), needed: now => !recorded(now) && !wired(now.graph, resultOut) && !wired(now.graph, loopToModel), done: () => false },
    { id: 'repair-confirm', from: 1, text: '重新确认工具定义', hint: '工具定义改过，还没确认。双击它，点“编辑工具定义”，四项填好再点“确认工具定义”。', help: { does: 'tool' }, needed: ({ tool }) => !tool, done: () => false },
    // 第三关带来的两根执行线，导入时断了一根就跑不起来。一根都没有的，系统照旧看着数据线排，不用管。
    { id: 'repair-carried-chain', from: INTRO, until: INTRO, text: '把执行线接回去', hint: '执行线断了，有的组件轮不到。要接的那一根会发亮。', help: { does: 'chain', wires: TOOL_CHAIN }, needed: ({ graph }) => graph.edges.some(edge => edge.kind === 'control') && !flows(graph), done: () => false },
    // 任务 1 搭的那一圈，任务 2 起管。
    { id: 'repair-loop-parts', from: AGAIN, text: '把少的组件放回画布', hint: '循环历史、是否有工具请求、本轮新增上下文，和两张“更新本轮上下文”，都要在。', help: { does: 'add', kinds: LOOP_PARTS }, needed: ({ graph }) => !placed(graph), done: () => false },
    ...LOOP_DATA.map((item, index) => ({ from: AGAIN, ...wire(`repair-loop-${index}`, '把这根线接回去', '它是任务 1 接的。接哪两个端口，画布上会发亮。', item), needed: ({ graph }: { graph: Parameters<typeof wired>[0] }) => !wired(graph, item), done: () => false })),
    { id: 'repair-unwire-results', from: AGAIN, text: '删掉取回的资料直通出口的线', hint: '点一下连到实际输出“工具结果”的线，按 Delete。', help: { does: 'unwire', port: port(OUTPUT, 'toolResults') }, needed: ({ graph }) => fed(graph, port(OUTPUT, 'toolResults')), done: () => false },
    { id: 'repair-chain', from: AGAIN, text: '把执行线接回去', hint: '执行线断了，有的组件轮不到。要接的那一根会发亮。', help: { does: 'chain', wires: FULL_CHAIN }, needed: ({ graph }) => !flows(graph) || !wired(graph, repeat), done: () => false },
  ],
};

/** 最后一封信要叫她 4 次。运行设置里现在是几次，够不够，照着说。 */
function finalCalls(maxModelCalls: number): string {
  const now = `圈数不够会停。现在最多叫她 ${maxModelCalls} 次，`;
  return maxModelCalls < 4 ? `${now}不够，先在“运行设置”里加到 4 次。` : maxModelCalls === 4 ? `${now}正好够。想多留一圈，在“运行设置”里能加。` : `${now}够了。`;
}

/**
 * 次数用完时的两张卡片。reads 是这封信要取几份资料：要叫她 reads + 1 次（每份一次，回信一次）。
 * 文字照细案第六节“任务 3”；运行设置里的次数不是 4 的时候，数字跟着换。
 */
function limitCards(reads: number, maxModelCalls: number): Readonly<Record<string, FailureCard>> {
  const needed = reads + 1, count = '零一两三四'[reads]!, raise = maxModelCalls < needed ? `加到 ${needed}` : maxModelCalls >= 6 ? '' : maxModelCalls === 5 ? '加到 6' : `加到 ${maxModelCalls + 1} 或 ${Math.min(maxModelCalls + 2, 6)}`;
  const why = maxModelCalls < needed ? `现在最多只叫她 ${maxModelCalls} 次，不够，信还没回。` : `这一次她多取了一趟，${maxModelCalls} 次用完了，信还没回。`;
  const tools = { title: '取资料的次数用完了', short: '取资料的次数用完了，再点“运行”试一次', text: '这一趟一共只能取 4 次资料，读失败的也算。这一次她要的超过了剩下的次数，这一批都没去取。再点“运行”试一次。' };
  return {
    MODEL_CALL_LIMIT: {
      title: '圈数用完了，信还没回', short: raise ? `在“运行设置”里把模型调用次数${raise}` : '圈数用完了，再点“运行”试一次', fix: 'limits',
      text: `这封信要叫她 ${needed} 次：${count}次取资料，一次回信。${why}${raise ? `在“运行设置”里把模型调用次数${raise}，再点“运行”。` : '模型调用次数已经是最多的 6 次了，再点“运行”试一次。'}`,
    },
    TOOL_REQUEST_LIMIT: tools, TOOL_CALL_LIMIT: tools,
  };
}
