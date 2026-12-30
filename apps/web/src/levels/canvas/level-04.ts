// 第四关“搭建循环”：先听听她怎么答（导入），看完再回、查完再查、顺着查到底。
// 文字照抄 docs/plans/browser-only/level-04-redesign-spec.md 第六节。要改先改那里。
// 这里是引导，不是台词：说到机制一律写“模型”；“她”指电话那头的员工。
// 执行线照 docs/plans/learner-experience/wiring-and-groups-spec.md 第七节：第三关结尾已经讲过，导入的画布上带着两根；任务 1 先接数据线，再给做事的组件接执行线。
// 任务 3 收成“工具执行”那一步照 docs/plans/learner-experience/modules-tasks.md 第五节。进来时“上下文组装”已经收着。
import { LOOP_LETTERS } from '../../../../../packages/levels/src/canvas-tasks';
import { RENEWAL_LETTER } from '../../../../../packages/levels/src/forwarding-chain';
import { ASKED, LATEST, SENT, fed, flows, has, moduleStep, saw, tried, wired } from './guide';
import type { GuidePort, GuideWire, GuidedLevel } from './guide';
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
/** 任务 1 的执行线：只接做事的组件。循环历史没人接进来，它就是起点。 */
const execution: readonly { wire: GuideWire; purpose: string }[] = [
  { wire: next(LOOP, MODEL), purpose: '叫模型读消息。' },
  { wire: { from: port(MODEL, 'next'), to: said('enter') }, purpose: '记下模型的回复和请求。' },
  { wire: { from: said('next'), to: port(BRANCH, 'enter') }, purpose: '判断有没有工具请求。' },
  { wire: line(BRANCH, 'true', USE, 'enter'), purpose: '有请求，轮到 Tool Use。' },
  { wire: { from: port(USE, 'next'), to: got('enter') }, purpose: '记下工具取回的资料。' },
  { wire: line(BRANCH, 'false', OUTPUT, 'enter'), purpose: '没请求，回信送到出口。' },
];
export const LOOP_CHAIN: readonly GuideWire[] = execution.map(item => item.wire);
const repeat: GuideWire = { from: got('next'), to: port(LOOP, 'repeat') };
/** 搭好以后整条执行线：六根加转回去的那根。 */
const FULL_CHAIN: readonly GuideWire[] = [...LOOP_CHAIN, repeat];
/** 任务 1 要放上的五张：四样新组件，“更新本轮上下文”两张。先放循环历史，后面的照着它摆。 */
const LOOP_PARTS = [LOOP, BRANCH, ROUND, APPEND, APPEND], NEW_KINDS = [...new Set(LOOP_PARTS)];
/** 五张都在画布上：同一种要两张的，数到两张。 */
const placed = (graph: Parameters<typeof wired>[0]) => LOOP_PARTS.every(kind => graph.nodes.filter(node => node.kind === kind).length >= LOOP_PARTS.filter(item => item === kind).length);
const BEFORE = [INPUT, SYSTEM, HISTORY, COMPOSE, MODEL, OUTPUT, TOOLS, USE], ALL = [...BEFORE, ...NEW_KINDS];
/** 取回的资料里那段标亮的字，和“看全文”按钮。运行结果、“放大看”、“本轮详情”里都是同一个样子；“放大看”开着时先在它里面找。 */
const FOUND = '.fetched-page mark', FULL = '.fetched-page-more';
/** 任务的编号，导入算第 1 个。问题清单和插步都按它数。 */
const INTRO = 1, REPLY = 2, AGAIN = 3, CHAIN = 4;
const wire = (id: string, text: string, hint: string, value: GuideWire) => ({ id, text, hint, wire: value, help: { does: 'wire' as const, wire: value }, done: ({ graph }: { graph: Parameters<typeof wired>[0] }) => wired(graph, value) });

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
  shelfNote: task => task === INTRO ? '听完她怎么答，组件箱会多出新东西。' : task === REPLY ? '下一个任务不加新组件。' : task === AGAIN ? '这个任务不加新组件。' : '这一关就这十二样。',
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
      teach: '导入那次，资料取回来她没看过，也没人再叫她。\n这个任务让她看到取回的资料，再自己决定：还要查就再去取，不用查就回信。\n换一封短的信，读一份就够答，先把一圈接通。',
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
        { id: 'add-parts', section: '放上组件', text: '放上四样新组件', hint: '“更新本轮上下文”放两张，别的各一张。先都放上，接到哪样再说它是做什么的。', help: { does: 'add', kinds: LOOP_PARTS }, done: ({ graph }) => placed(graph) },
        { section: '让资料回到她手上', meet: [LOOP], ...wire('wire-initial', '把原来的消息交给循环历史', '这是第一圈要给她的。“上下文组装”的“消息列表”→ 循环历史的“历史上下文”。', stackToLoop) },
        wire('wire-loop-model', '让循环历史把消息递给她', '循环历史的“消息列表”→ LLM Call 的“消息列表”。原来那根会被换掉。', loopToModel),
        { meet: [APPEND], ...wire('wire-update', '把新添的几条接到后面', '新添的都放在本轮新增上下文里，现在是空的。它的“新增上下文”→ 循环历史的“新增上下文”。', appendBack), brief: '本轮新增上下文的“新增上下文”→ 循环历史的“新增上下文”。' },
        {
          id: 'wire-added', text: '把新添的两样加进去', hint: '接到“更新本轮上下文”的“新增内容”。两张各收一样，都放进“本轮新增上下文”。', brief: '接到“更新”的“新增内容”。',
          tally: ({ graph }) => wired(graph, responseIn) ? '工具结果，比如取回的《寄信须知》原文。' : '原始响应，比如她说“请读《寄信须知》”。',
          help: { does: 'chain', wires: [responseIn, resultsIn] }, done: ({ graph }) => wired(graph, responseIn) && wired(graph, resultsIn),
        },
        { id: 'unwire-results', section: '出口换成回信', text: '删掉资料直通出口的线', hint: '出口这回要放她的回信。点一下 Tool Use 连到实际输出的线，按 Delete。', help: { does: 'unwire', port: port(OUTPUT, 'toolResults') }, done: ({ graph }) => !fed(graph, port(OUTPUT, 'toolResults')) },
        wire('wire-answer', '把她的回信放到出口', 'LLM Call 的“文本”→ 实际输出的“文本”。', answerOut),
        { section: '排先后', meet: [BRANCH], ...wire('wire-requests', '让判断看她有没有工具请求', 'LLM Call 的“工具请求”→ 是否有工具请求的“工具请求”。', requestsToBranch) },
        {
          id: 'chain-loop', text: `接执行线，一共 ${LOOP_CHAIN.length} 根`, hint: '从亮起的方口拖到另一个方口。', brief: '接亮起的两个方口。',
          lead: '有了岔路和转圈，先后得您来定。第三关接的那两根会自动换掉，不用您删。',
          // 第三关已经弹过这张卡，这里不会再弹；没看过的人（换了浏览器、从演示直接进来）补弹一次。
          card: 'wires',
          tally: ({ graph }) => {
            const missing = execution.filter(item => !wired(graph, item.wire));
            return `接了 ${execution.length - missing.length} 根，还差 ${missing.length} 根。${missing[0]?.purpose ?? ''}`;
          },
          help: { does: 'chain', wires: LOOP_CHAIN }, done: ({ graph }) => LOOP_CHAIN.every(item => wired(graph, item)),
        },
        { ...wire('chain-repeat', '转回循环历史', '资料加进去了，再叫她一次。收工具结果的那张“更新本轮上下文”的“继续”→ 循环历史的“再次执行”。', repeat), brief: '收工具结果的那张“更新”的“继续”→ 循环历史的“再次执行”。' },
        { id: 'run', section: '跑一次', text: '点“运行”，看她的回信', hint: '先取资料，再叫她一次。这回出口里是她写的回信。', help: { does: 'run' }, done: ({ passed }) => passed },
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
    // 任务 1 起消息改由循环历史递过去，这根只在导入里管；带着搭好的圈进来的，不用它。
    { from: INTRO, until: INTRO, ...wire('repair-stack', '把备好的消息接回电话线', '消息组装的“消息列表”→ LLM Call 的“消息列表”。', stackIn), said: seamHint(stackIn), needed: ({ graph }) => !wired(graph, stackIn) && !wired(graph, loopToModel), done: () => false },
    // 任务 1 起出口换成她的回信，这根也只在导入里管。
    { from: INTRO, until: INTRO, ...wire('repair-result', '把取回的资料接回出口', 'Tool Use 的“工具结果”→ 实际输出的“工具结果”。', resultOut), said: seamHint(resultOut), needed: ({ graph }) => !wired(graph, resultOut) && !wired(graph, loopToModel), done: () => false },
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
