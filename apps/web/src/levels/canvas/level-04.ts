// 第四关“搭建循环”：先听听她怎么答（导入），再递回她手上、看完再回、查完再查、顺着查到底。
// 导入、任务 3、任务 4 的文字照抄 docs/plans/browser-only/level-04-redesign-spec.md 第六节；任务 1、2 照 levels-02-04-redesign-spec.md 第五节。要改先改那里。
// 这里是引导，不是台词：说到机制一律写“模型”；“她”指电话那头的员工。
// 和细案不一样的一处：“是否有工具请求”和“循环历史”都在任务 2 里放。只有判断、没有循环，“有请求”那条路走不到头，画布编不过，所以两样一起上；任务 3 不加新组件，只看她转了几圈。
// 执行线照 docs/plans/learner-experience/wiring-and-groups-spec.md 第七节：任务 1 只接数据线，系统自己排先后；任务 2 先运行一次看到“先后得您来定”，再给做事的组件接执行线。
import { LOOP_LETTERS } from '../../../../../packages/levels/src/canvas-tasks';
import { RENEWAL_LETTER } from '../../../../../packages/levels/src/forwarding-chain';
import { ASKED, LATEST, fed, flows, has, saw, tried, wired } from './guide';
import type { GuidePort, GuideWire, GuidedLevel } from './guide';
import type { FailureCard } from './trouble';
import { followNote, referenceNote } from './level-04-notes';
import { levelFourReaction } from './level-04-story';

const INPUT = 'input.current', SYSTEM = 'system.prompt', HISTORY = 'input.history', COMPOSE = 'messages.build', MODEL = 'llm.call', OUTPUT = 'output';
const TOOLS = 'tools.define', USE = 'tools.execute', APPEND = 'messages.appendToolResults', BRANCH = 'branch.tools', LOOP = 'history.loop';
const port = (kind: string, name: string): GuidePort => ({ kind, port: name });
const line = (from: string, out: string, to: string, into: string): GuideWire => ({ from: port(from, out), to: port(to, into) });
// 前三关搭好的数据线。
const badgeIn = line(SYSTEM, 'text', COMPOSE, 'system'), letterIn = line(INPUT, 'text', COMPOSE, 'currentInput'), pastIn = line(HISTORY, 'messages', COMPOSE, 'history');
const formIn = line(TOOLS, 'tools', MODEL, 'tools'), requestOut = line(MODEL, 'toolRequests', USE, 'toolRequests');
// 任务 1：把取回的资料递回她手上。
const stackToAppend = line(COMPOSE, 'messages', APPEND, 'messages'), responseIn = line(MODEL, 'response', APPEND, 'response'), resultsIn = line(USE, 'results', APPEND, 'results');
const appendOut = line(APPEND, 'messages', OUTPUT, 'messages');
const next = (from: string, to: string): GuideWire => line(from, 'next', to, 'enter');
// 任务 2：判断要不要再借，借了就转回去。
const stackToLoop = line(COMPOSE, 'messages', LOOP, 'initial'), loopToModel = line(LOOP, 'messages', MODEL, 'messages'), loopToAppend = line(LOOP, 'messages', APPEND, 'messages');
const appendBack = line(APPEND, 'messages', LOOP, 'update'), requestsToBranch = line(MODEL, 'toolRequests', BRANCH, 'toolRequests'), answerOut = line(MODEL, 'text', OUTPUT, 'text');
/** 任务 2 的执行线：只接做事的组件。循环历史没人接进来，它就是起点。 */
export const LOOP_CHAIN: readonly GuideWire[] = [next(LOOP, MODEL), next(MODEL, BRANCH), line(BRANCH, 'true', USE, 'enter'), line(BRANCH, 'false', OUTPUT, 'enter')];
const repeat = line(USE, 'next', LOOP, 'repeat');
/** 搭好以后整条执行线：四根加转回去的那根。 */
const FULL_CHAIN: readonly GuideWire[] = [...LOOP_CHAIN, repeat];
const BEFORE = [INPUT, SYSTEM, HISTORY, COMPOSE, MODEL, OUTPUT, TOOLS, USE], RETURN_KINDS = [...BEFORE, APPEND], ALL = [...RETURN_KINDS, BRANCH, LOOP];
/** 任务的编号，导入算第 1 个。问题清单和插步都按它数。 */
const INTRO = 1, RETURN = 2, REPLY = 3, AGAIN = 4, CHAIN = 5;
const wire = (id: string, text: string, hint: string, value: GuideWire) => ({ id, text, hint, wire: value, help: { does: 'wire' as const, wire: value }, done: ({ graph }: { graph: Parameters<typeof wired>[0] }) => wired(graph, value) });

export const levelFour: GuidedLevel = {
  levelId: 'build-loop',
  reaction: levelFourReaction,
  // 画布上已经有第三关的八样。历史回传挨着出口，判断挨着 LLM Call，循环历史在组装和 LLM Call 之间。
  placements: {
    [MODEL]: 'center', [OUTPUT]: { beside: MODEL, side: 'right' }, [INPUT]: { beside: MODEL, side: 'left' },
    [COMPOSE]: { beside: MODEL, side: 'left', makeRoom: true },
    [SYSTEM]: [{ beside: COMPOSE, side: 'left' }, { beside: INPUT, side: 'above' }],
    [HISTORY]: [{ beside: COMPOSE, side: 'left' }, { beside: INPUT, side: 'below' }],
    [TOOLS]: [{ beside: MODEL, side: 'above' }, { beside: MODEL, side: 'below' }],
    [USE]: [{ beside: MODEL, side: 'below' }, { beside: OUTPUT, side: 'below' }],
    [APPEND]: [{ beside: OUTPUT, side: 'below' }, { beside: USE, side: 'right' }, { beside: OUTPUT, side: 'above' }],
    [BRANCH]: [{ beside: MODEL, side: 'right' }, { beside: OUTPUT, side: 'above' }, { beside: MODEL, side: 'above' }],
    [LOOP]: [{ beside: COMPOSE, side: 'below' }, { beside: MODEL, side: 'below' }, { beside: COMPOSE, side: 'above' }],
  },
  shelfNote: task => task === INTRO ? '听完她怎么答，组件箱会多出新东西。' : task === RETURN ? '下一个任务会多出“是否有工具请求”和“循环历史”。' : task === REPLY ? '下一个任务不加新组件。' : task === AGAIN ? '这个任务不加新组件。' : '这一关就这十一样。',
  // 次数用完了：说清是哪条上限、去哪改。任务 3、4 才会转圈，前面的任务用不上。
  failures: (task, maxModelCalls) => task === AGAIN || task === CHAIN ? limitCards(task === CHAIN ? 3 : 2, maxModelCalls) : {},
  problems: [
    { id: 'unseen', text: '取回的资料她没看过', appears: { after: INTRO }, solvedBy: RETURN },
    { id: 'silent', text: '看完了也不回信', appears: { after: INTRO }, solvedBy: REPLY },
    { id: 'once', text: '一趟不够，也不再去查', appears: { after: INTRO }, solvedBy: AGAIN, notes: [{ after: REPLY, text: '圈能转了，再给她一封读了才知道下一份的信。' }] },
  ],
  tasks: [
    {
      title: '先听听她怎么答', stamp: [], intro: { skip: '跳过导入' }, letter: LOOP_LETTERS.moving,
      teach: '画布是上一关的方案：她填单子，跑腿的取回来，原样放到出口。\n用这封搬家的信跑一次。',
      learned: '',
      opens: BEFORE, fresh: [],
      figure: () => [],
      steps: [
        { id: 'try-moving', text: '点“运行”，听听她怎么答', hint: '这封信问了六件事，只给了一份资料的网址。这一次不核对，跑完就算。', trial: { key: 'moving' }, help: { does: 'run' }, done: tried('moving') },
        {
          id: 'find-reference', text: '在取回的资料里找“见另一份”那句', hint: '双击实际输出。六个问题，这一份只答了两个。',
          lead: '客人问了六件事，她取回一份就停了。实际输出里只有取回的原文，没有她的回信。',
          look: { id: 'output', at: `${LATEST}.detail-io-grid`, title: '找“见另一份”那句', lines: ['原文收在“送出”里：依次点开 result、0、value，再点“展开全文”。', '找写着下一份资料的名字和网址的那句。六个问题，这一份只答了两个，剩下的写在别的资料里。'] },
          note: ({ record }) => referenceNote(record),
          help: { does: 'open', kind: OUTPUT, tab: 'latest' }, done: saw('output'),
        },
        {
          id: 'look', text: '看看她被叫了几次', hint: '双击 LLM Call，点“本轮详情”。只有“第 1 次”，取回的资料没递回给她。',
          look: { id: 'look', at: `${LATEST}.detail-conversation`, title: '她只被叫了一次', lines: ['资料取回来了，没有递回给她，所以她没机会接着查。'] },
          help: { does: 'open', kind: MODEL, tab: 'latest' }, done: saw('look'),
        },
      ],
    },
    {
      title: '递回她手上', stamp: ['递回去了'], run: 1, letter: LOOP_LETTERS.return,
      teach: '她没看过资料，是因为资料取回来就直接给了客人，没交回她手上。\n取回的资料要交回模型，它才看得到。\n把她填的单子和取回的资料接在原来的消息后面，这个组件叫历史回传。',
      learned: '工具结果不接回消息里，模型就看不到；接回去，它下一次就能读。',
      opens: RETURN_KINDS, fresh: [APPEND],
      // 原来的消息、她填的单子和取回的资料，都交给历史回传，接成一串放到出口。只有数据线，先后系统自己排。
      figure: ({ graph }) => [{ box: '原来的消息', on: wired(graph, stackToAppend) }, { arrow: '→', on: wired(graph, stackToAppend) }, { box: '历史回传', on: has(graph, APPEND) }, { arrow: '←', on: wired(graph, responseIn) && wired(graph, resultsIn) }, { box: '单子和资料', on: wired(graph, responseIn) && wired(graph, resultsIn) }],
      steps: [
        { id: 'add-append', text: '放上“历史回传”', hint: '放在实际输出旁边。', help: { does: 'add', kinds: [APPEND] }, done: ({ graph }) => has(graph, APPEND) },
        wire('wire-stack', '接上原来的消息', '消息组装的“消息列表”→ 历史回传的“消息列表”。', stackToAppend),
        wire('wire-response', '接上她的回复', 'LLM Call 的“原始响应”→ 历史回传的“原始响应”。', responseIn),
        wire('wire-results', '接上取回的资料', 'Tool Use 的“工具结果”→ 历史回传的“工具结果”。', resultsIn),
        { id: 'unwire-results', text: '删掉取回的资料直通出口的线', hint: '点一下 Tool Use 连到实际输出的线，按 Delete。实际输出只接一根线。', help: { does: 'unwire', port: port(OUTPUT, 'toolResults') }, done: ({ graph }) => !fed(graph, port(OUTPUT, 'toolResults')) },
        wire('wire-out', '把新的消息放到出口', '历史回传的“消息列表”→ 实际输出的“消息列表”。', appendOut),
        { id: 'run', text: '点“运行”，看看出口这回放了什么', hint: '实际输出里是一串消息：原来的信、她填的单子、取回的资料，一条接一条。', help: { does: 'run' }, done: ({ passed }) => passed },
      ],
    },
    {
      title: '看完再回', stamp: ['回信了'], run: 2, letter: LOOP_LETTERS.reply,
      teach: '这一关开始有两种线：数据线管“把什么交给谁”，执行线管“接下来轮到谁”。\n她看完了也不回信，是因为每次都只做“填单子、去取”这一件事。\n要让她自己判断：这次还要不要借？要借就去取，不用借就回信。做这个判断的组件叫是否有工具请求。\n去取的那条路走完，资料要回到她手上，她再判断一次。管这件事的组件叫循环历史：头一回给她原来的消息，以后给她接上资料的消息。\n这一封信接着上一个任务那次往下问，历史消息会自动读入那次的完整对话。',
      learned: '有没有工具请求，决定接下来是去取资料还是回信。没有这个判断，她只会一直填单子，或者一直不开口。',
      stuck: '历史消息读入的是上一个任务跑通的那次。上一个任务没跑通，这一封就接不上。',
      opens: ALL, fresh: [BRANCH, LOOP],
      figure: ({ graph }) => [{ box: '循环历史', on: has(graph, LOOP) }, { arrow: '→', on: wired(graph, LOOP_CHAIN[0]!) }, { box: 'LLM Call', on: has(graph, MODEL) }, { arrow: '→', on: wired(graph, LOOP_CHAIN[1]!) }, { box: '有请求？', on: has(graph, BRANCH) }, { arrow: '→', on: wired(graph, LOOP_CHAIN[2]!) }, { box: 'Tool Use', on: has(graph, USE) }, { arrow: '↩', on: wired(graph, repeat) }, { box: '循环历史', on: wired(graph, repeat) }],
      steps: [
        { id: 'add-branch', text: '放上“是否有工具请求”', hint: '它看她这次填没填单子。放在 LLM Call 旁边。', help: { does: 'add', kinds: [BRANCH] }, done: ({ graph }) => has(graph, BRANCH) },
        { id: 'add-loop', text: '放上“循环历史”', hint: '它管每次交给她哪些消息。放在消息组装旁边。', help: { does: 'add', kinds: [LOOP] }, done: ({ graph }) => has(graph, LOOP) },
        wire('wire-initial', '把原来的消息交给循环历史', '消息组装的“消息列表”→ 循环历史的“初始历史”。', stackToLoop),
        wire('wire-loop-model', '从循环历史交给电话线', '循环历史的“消息列表”→ LLM Call 的“消息列表”。原来那根会被换掉。', loopToModel),
        wire('wire-loop-append', '从循环历史交给历史回传', '循环历史的“消息列表”→ 历史回传的“消息列表”。原来那根会被换掉。', loopToAppend),
        wire('wire-update', '把接好资料的消息交回循环历史', '历史回传的“消息列表”→ 循环历史的“更新历史”。', appendBack),
        wire('wire-requests', '让判断看她填没填单子', 'LLM Call 的“工具请求”→ 是否有工具请求的“工具请求”。', requestsToBranch),
        { id: 'unwire-messages', text: '删掉历史回传连到出口的线', hint: '点一下历史回传连到实际输出的线，按 Delete。出口这回要放她的回信。', help: { does: 'unwire', port: port(OUTPUT, 'messages') }, done: ({ graph }) => !fed(graph, port(OUTPUT, 'messages')) },
        wire('wire-answer', '把她的回信放到出口', 'LLM Call 的“文本”→ 实际输出的“文本”。', answerOut),
        // 这一关的“先出事”：只编译，不调用模型。接过执行线的老画布也算做到。
        { id: 'refuse', text: '先点“运行”试试', hint: '不打电话，不花钱。', help: { does: 'run' }, done: ({ refused, graph }) => refused || graph.edges.some(edge => edge.kind === 'control') },
        {
          id: 'chain-loop', text: '接执行线', hint: '循环历史 → LLM Call → 是否有工具请求；“有请求”接 Tool Use，“无请求”接实际输出。循环历史没人接进来，它就是起点。要接的那一根会发亮。', brief: '照着发亮的那一根接，一次接一根。',
          card: 'wires',
          help: { does: 'chain', wires: LOOP_CHAIN }, done: ({ graph }) => LOOP_CHAIN.every(item => wired(graph, item)),
        },
        { id: 'chain-repeat', text: '让 Tool Use 转回循环历史', hint: 'Tool Use 的“继续”→ 循环历史的“再次执行”。取回的资料递回去，她再看一次。', brief: 'Tool Use 的“继续”→ 循环历史的“再次执行”。', wire: repeat, help: { does: 'wire', wire: repeat }, done: ({ graph }) => wired(graph, repeat) },
        { id: 'run', text: '点“运行”，看看出口这回放了什么', hint: '这回出口里是她写的回信了。她看着上次取回的资料写，没有再借。', help: { does: 'run' }, done: ({ passed }) => passed },
      ],
    },
    {
      title: '查完再查', stamp: ['转了两圈'], run: 3, letter: LOOP_LETTERS.renewal,
      teach: '一趟不够，她就停了，是因为取回来的资料递回去以后，没有人再叫她一次。\n现在 Tool Use 转回了循环历史：她看完一份，发现还要查另一份，就再填一张单子，再转一圈。\n这封信只给了一份资料的网址，方案不用动。',
      learned: '这就是 Agent 的循环。下一步查什么，要看了上一步的结果才知道；所以要一圈一圈转，转到不用再查了才回信。',
      opens: ALL, fresh: [],
      figure: () => [],
      steps: [
        { id: 'run', text: '点“运行”，这回信里只有一个网址', hint: '跑完以后，出口里是两张资料卡。第二份是她自己顺着查到的。', help: { does: 'run' }, done: ({ passed }) => passed },
        {
          // 这一关最要紧的一步：第二张单子上的网址，信里没有，是她读了第一份才知道的。
          id: 'see-second', text: '看看第二张单子上的网址是哪来的', hint: '双击 LLM Call，点“本轮详情”，切到“第 2 次”。这一次有“第 1 次”“第 2 次”“第 3 次”；导入那次只有“第 1 次”。', brief: '双击 LLM Call，点“本轮详情”，切到“第 2 次”。',
          look: { id: 'second-call', at: ASKED, turn: 2, title: '第二张单子上的网址', lines: ['信里没有这个网址。是她读了第一份才知道的。'] },
          note: ({ record }) => followNote(record, RENEWAL_LETTER.first),
          help: { does: 'open', kind: MODEL, tab: 'latest', turn: 2 }, done: saw('second-call'),
        },
      ],
    },
    {
      title: '顺着查到底', stamp: ['一件没落'], run: 'final', letter: LOOP_LETTERS.moving,
      compare: { letter: 'moving', before: '导入那次', after: '这一次' },
      teach: '方案不用动。还是导入那封搬家的信。\n这回要顺着查三份：第一份提到第二份，第二份又提到第三份。三次取资料，一次回信，她要被叫 4 次。\n圈数不够会停，在“运行设置”里能加。',
      learned: '同一封信，从取回一份就停，到顺着查到底再回。',
      stuck: '是不是圈数用完了？这封信要叫她 4 次：三次取资料，一次回信。她多取了一趟就不够，在“运行设置”里把模型调用次数加到 5 或 6。',
      opens: ALL, fresh: [],
      figure: () => [],
      steps: [
        { id: 'run', text: '点“运行”，和导入那次比一比', hint: '对照栏里一边是导入时取回的那一份原文，一边是三张资料卡。', help: { does: 'run' }, done: ({ passed }) => passed },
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
    { from: 1, ...wire('repair-form', '把借阅单接回电话线', '工具定义的“工具定义”→ LLM Call 的“工具定义”。', formIn), needed: ({ graph }) => !wired(graph, formIn), done: () => false },
    { from: 1, ...wire('repair-request', '把借阅单接回跑腿的', 'LLM Call 的“工具请求”→ Tool Use 的“工具请求”。', requestOut), needed: ({ graph }) => !wired(graph, requestOut), done: () => false },
    { id: 'repair-confirm', from: 1, text: '重新确认工具定义', hint: '工具定义改过，还没确认。双击它，点“编辑工具定义”，四项填好再点“确认工具定义”。', help: { does: 'tool' }, needed: ({ tool }) => !tool, done: () => false },
    // 任务 1 搭的历史回传。任务 2 起它的“消息列表”改接循环历史，出口改放回信。
    { id: 'repair-append', from: REPLY, text: '把“历史回传”放回画布', hint: '没有它，取回的资料到不了她手上。', help: { does: 'add', kinds: [APPEND] }, needed: ({ graph }) => !has(graph, APPEND), done: () => false },
    { from: REPLY, ...wire('repair-response', '把她的回复接回历史回传', 'LLM Call 的“原始响应”→ 历史回传的“原始响应”。', responseIn), needed: ({ graph }) => !wired(graph, responseIn), done: () => false },
    { from: REPLY, ...wire('repair-results', '把取回的资料接回历史回传', 'Tool Use 的“工具结果”→ 历史回传的“工具结果”。', resultsIn), needed: ({ graph }) => !wired(graph, resultsIn), done: () => false },
    { id: 'repair-unwire-results', from: REPLY, text: '删掉取回的资料直通出口的线', hint: '点一下连到实际输出“工具结果”的线，按 Delete。', help: { does: 'unwire', port: port(OUTPUT, 'toolResults') }, needed: ({ graph }) => fed(graph, port(OUTPUT, 'toolResults')), done: () => false },
    // 任务 2 搭的判断和循环。
    { id: 'repair-branch', from: AGAIN, text: '把“是否有工具请求”和“循环历史”放回画布', hint: '少了它们，她转不了圈。', help: { does: 'add', kinds: [BRANCH, LOOP] }, needed: ({ graph }) => !has(graph, BRANCH) || !has(graph, LOOP), done: () => false },
    ...[stackToLoop, loopToModel, loopToAppend, appendBack, requestsToBranch, answerOut].map((item, index) => ({ from: AGAIN, ...wire(`repair-loop-${index}`, '把这根线接回去', '它是上一个任务接的。接哪两个端口，画布上会发亮。', item), needed: ({ graph }: { graph: Parameters<typeof wired>[0] }) => !wired(graph, item), done: () => false })),
    { id: 'repair-unwire-messages', from: AGAIN, text: '删掉历史回传连到出口的线', hint: '出口要放她的回信，只接 LLM Call 的“文本”。', help: { does: 'unwire', port: port(OUTPUT, 'messages') }, needed: ({ graph }) => fed(graph, port(OUTPUT, 'messages')), done: () => false },
    { id: 'repair-chain', from: AGAIN, text: '把执行线接回去', hint: '执行线断了，有的组件轮不到。要接的那一根会发亮。', help: { does: 'chain', wires: FULL_CHAIN }, needed: ({ graph }) => !flows(graph) || !wired(graph, repeat), done: () => false },
  ],
};

/**
 * 次数用完时的两张卡片。reads 是这封信要取几份资料：要叫她 reads + 1 次（每份一次，回信一次）。
 * 文字照细案第六节“任务 4”；运行设置里的次数不是 4 的时候，数字跟着换。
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
