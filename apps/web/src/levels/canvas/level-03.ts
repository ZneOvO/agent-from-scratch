// 第三关“调用工具”：先听听她怎么答（导入），再给她工具目录、她说要用工具、让工具去取、先后由您定。文字照抄 docs/plans/browser-only/levels-02-04-redesign-spec.md 第四节，要改先改那里。
// 这里是引导，不是台词：说到机制一律写“模型”；“她”指电话那头的员工。
import { TOOL_LETTERS } from '../../../../../packages/levels/src/canvas-tasks';
import { COMPOSE_FORMAT } from '../../../../../packages/levels/src/compose-messages';
import { ASKED, LATEST, SENT, capable, fed, groupWith, has, peeked, saw, tried, wired } from './guide';
import { PLAIN_BADGE, STACK, STACK_NAME, withoutBadgeLine } from './handover';
import type { GuidePort, GuideSituation, GuideTip, GuideWire, GuidedLevel } from './guide';
import { BADGE_FIELD, FIELDS } from './level-02';
import { levelThreeReaction } from './level-03-story';

const INPUT = 'input.current', SYSTEM = 'system.prompt', HISTORY = 'input.history', COMPOSE = 'messages.build', MODEL = 'llm.call', OUTPUT = 'output';
const TOOLS = 'tools.define', USE = 'tools.execute';
const port = (kind: string, name: string): GuidePort => ({ kind, port: name });
const badgeIn: GuideWire = { from: port(SYSTEM, 'text'), to: port(COMPOSE, 'system') };
const letterIn: GuideWire = { from: port(INPUT, 'text'), to: port(COMPOSE, 'currentInput') };
const stackIn: GuideWire = { from: port(COMPOSE, 'messages'), to: port(MODEL, 'messages') };
const answerOut: GuideWire = { from: port(MODEL, 'text'), to: port(OUTPUT, 'text') };
const formIn: GuideWire = { from: port(TOOLS, 'tools'), to: port(MODEL, 'tools') };
const requestOut: GuideWire = { from: port(MODEL, 'toolRequests'), to: port(USE, 'toolRequests') };
const resultOut: GuideWire = { from: port(USE, 'results'), to: port(OUTPUT, 'toolResults') };
/** 最后一个任务的两根执行线。导入第四关时画布上带着它们。 */
export const TOOL_CHAIN: readonly [GuideWire, GuideWire] = [{ from: port(MODEL, 'next'), to: port(USE, 'enter') }, { from: port(USE, 'next'), to: port(OUTPUT, 'enter') }];
const answerPort = port(OUTPUT, 'text');
/** 导入时换掉登记单格式的那一句。演示里“帮我做这一步”填的就是它。 */
export { PLAIN_BADGE };
const plain = (system: string): boolean => !system.includes('JSON');
/** 工牌上没有上一关的登记单格式了。粗略看有没有“JSON”：上一关只有那段格式要求里有这个词。 */
export const formatCleared = ({ system }: GuideSituation): boolean => plain(system);
/** 从工牌上去掉登记单的格式：上一关给的那一段，和提到 JSON、字段名、代码块的句子。学习者写的别的话一个字不动。 */
export function withoutFormat(old: string): string {
  const about = ['JSON', '代码块', '代码围栏', ...FIELDS];
  return old.replaceAll(COMPOSE_FORMAT, '').split(/(?<=[。！？!?\n])/).filter(sentence => !about.some(word => sentence.includes(word))).join('');
}
/** 演示里替他换：上一关给的那一段格式和那句“你叫……”都换掉，他自己加的话留着。 */
const cleared = (old: string): string => withoutBadgeLine(withoutFormat(old));
/** 打开“系统提示”，贴着那一栏说怎么换。学习者自己换：说清换掉哪些，他自己写的留着。 */
const PLAIN_TIP: GuideTip = {
  at: BADGE_FIELD, title: '换掉登记单的格式',
  lines: [`用这句换掉原来的话：${PLAIN_BADGE}`, '您自己加过别的规矩，就留着，只删说 JSON 的那一段。'],
  copy: PLAIN_BADGE, filled: element => element instanceof HTMLTextAreaElement && element.value.trim() !== '' && plain(element.value),
};
const canRequest = ({ graph }: GuideSituation): boolean => capable(graph, 'toolCalls');
const BEFORE = [INPUT, SYSTEM, HISTORY, COMPOSE, MODEL, OUTPUT], FORM_KINDS = [...BEFORE, TOOLS], ALL = [...FORM_KINDS, USE];
// 带着合的第一组是“叠好的消息”（接线和合组细案第六节），在 handover.ts。
const stacked = (now: GuideSituation): boolean => now.grouped || Boolean(groupWith(now.graph, now.groups, STACK));
const stackPeeked = (now: GuideSituation): boolean => now.grouped || peeked(now.graph, now.groups, STACK);
const GROUP_STEP = { id: 'group', text: '把消息那一段合成一组', hint: '这一关还要放两样新组件。本轮用户消息、历史消息、系统提示、消息组装只管把消息叠好，以后不常动。按住 Shift 点这四样，点“合成一组”，名字用“叠好的消息”。', brief: '按住 Shift 点：本轮用户消息、历史消息、系统提示、消息组装，再点“合成一组”。', help: { does: 'group', kinds: STACK, name: STACK_NAME } } as const;
const PEEK_STEP = { id: 'peek', text: '双击这一组，看看里面，再收起来', hint: '里面原样都在。合不合，她收到的消息一个字都不差。', help: { does: 'peek', kinds: STACK } } as const;
/** 任务的编号，导入算第 1 个。问题清单和插步都按它数。 */
const INTRO = 1, FORM = 2, FILL = 3, FETCH = 4, FINAL = 5;

export const levelThree: GuidedLevel = {
  levelId: 'call-tools',
  reaction: levelThreeReaction,
  // 画布上已经有第二关的六样。工具定义放在 LLM Call 上面或者下面，Tool Use 挨着出口。
  placements: {
    [MODEL]: 'center', [OUTPUT]: { beside: MODEL, side: 'right' }, [INPUT]: { beside: MODEL, side: 'left' },
    [COMPOSE]: { beside: MODEL, side: 'left', makeRoom: true },
    [SYSTEM]: [{ beside: COMPOSE, side: 'left' }, { beside: INPUT, side: 'above' }, { beside: COMPOSE, side: 'above' }],
    [HISTORY]: [{ beside: COMPOSE, side: 'left' }, { beside: INPUT, side: 'below' }, { beside: COMPOSE, side: 'below' }],
    [TOOLS]: [{ beside: MODEL, side: 'above' }, { beside: MODEL, side: 'below' }, { beside: COMPOSE, side: 'above' }],
    [USE]: [{ beside: MODEL, side: 'below' }, { beside: OUTPUT, side: 'below' }, { beside: OUTPUT, side: 'above' }],
  },
  shelfNote: task => task === INTRO ? '听完她怎么答，组件箱会多出新东西。' : task === FORM ? '下一个任务不加新组件。' : task === FILL ? '下一个任务会多出“Tool Use”。' : '这一关就这八样。',
  grouping: STACK,
  // LLM Call 上的两个新接口，讲到了才露出来：看完“工具定义”的介绍露出“工具定义”，看完 Tool Use 的介绍、或者到“她说要用工具”，再露出“工具请求”。
  newPorts: [{ from: FORM, after: TOOLS }, { from: FORM, after: USE }],
  // 执行端口到最后一个任务，看过“数据线和执行线”那张卡才露出来（experience-interview.md 第十一节第 7 条）。
  controlsFrom: FINAL,
  problems: [
    { id: 'unread', text: '她没看过资料就答', appears: { after: INTRO }, solvedBy: FILL, notes: [{ after: FORM, text: '目录给她了，还得她会用。' }] },
    { id: 'fetch', text: '说了要用工具，没有工具去取', appears: { task: FILL, step: 'run' }, solvedBy: FETCH },
    { id: 'unseen', text: '取回的资料她自己没看过', appears: { task: FETCH, step: 'run' }, later: '第四关再说' },
  ],
  tasks: [
    {
      title: '先听听她怎么答', stamp: [], intro: { skip: '跳过导入' }, letter: TOOL_LETTERS.mailing,
      teach: '画布是上一关的方案。\n工牌上还留着登记单的格式，这一关不写登记单，先删掉，再跑一次。',
      learned: '',
      opens: BEFORE, fresh: [],
      figure: () => [],
      steps: [
        { id: 'clear-format', text: '把工牌上登记单的格式要求删掉', hint: '上一关的 JSON 要求还在，留着她会照格式乱写。双击“系统提示”，换成旁边给的那一句。', brief: '双击“系统提示”，换成旁边给的那一句。', tip: PLAIN_TIP, help: { does: 'write', kind: SYSTEM, text: PLAIN_BADGE, strip: cleared }, done: formatCleared },
        { id: 'try-mailing', text: '点“运行”，听听她怎么答', hint: '客人把《寄信须知》的网址写在信里了。这一次不核对，跑完就算。', trial: { key: 'mailing' }, help: { does: 'run' }, done: tried('mailing') },
        {
          id: 'look', text: '看看她这次收到了什么', hint: '不管她答了什么，她都没打开过这个网址。双击 LLM Call，点“本轮详情”：里面只有工牌和客人的信，没有《寄信须知》的原文。她的话有没有依据，您没法知道。', brief: '双击 LLM Call，点“本轮详情”。里面没有《寄信须知》的原文。',
          look: { id: 'look', at: SENT, title: '没有《寄信须知》的原文', lines: ['里面只有工牌和客人的信。她没打开过那个网址，说什么都没有依据。'] },
          help: { does: 'open', kind: MODEL, tab: 'latest' }, done: saw('look'),
        },
        // 跑完、看过以后先收拾画布：这一关还要再放两样（细案第六节）。合组不进问题清单，收尾不加章。
        { ...GROUP_STEP, done: stacked },
        { ...PEEK_STEP, done: stackPeeked },
      ],
    },
    {
      title: '给她工具目录', stamp: ['目录给她了'], letter: TOOL_LETTERS.mailing,
      teach: '她没看过资料，是因为她自己上不了网，也不知道有工具可以用。\n先给她一份工具目录：有哪些工具、每个怎么用。\n工具目录的正式名字叫工具定义，是写给模型看的，模型靠它决定什么时候用、怎么用。\n这一关的目录里只有一个工具：读网页，用的时候要说清网址。',
      learned: '工具定义告诉模型能用什么工具、参数怎么填。没有它，模型根本不知道有工具可以用。',
      opens: FORM_KINDS, fresh: [TOOLS],
      figure: ({ graph }) => [{ box: '工具目录', on: has(graph, TOOLS) }, { arrow: '→', on: wired(graph, formIn) }, { box: 'LLM Call', on: has(graph, MODEL) }],
      steps: [
        { id: 'add-form', text: '放上“工具定义”', hint: '它就是工具目录，放在 LLM Call 旁边。', help: { does: 'add', kinds: [TOOLS] }, done: ({ graph }) => has(graph, TOOLS) },
        {
          id: 'confirm-form', text: '填好工具目录，点“确认工具定义”', hint: '双击它，点“编辑工具定义”。用途、网址的类型、必填、网址的说明，四项都要填。',
          more: ['工具定义怎么写', '用途写这个工具能做什么，模型靠它决定要不要用。网址的说明写网址从哪来，比如“从客人的信里取完整的网址”。具体是哪个网址不要写死，由模型从信里取。'],
          help: { does: 'tool' }, done: ({ tool }) => tool,
        },
        { id: 'wire-form', text: '把工具目录交给电话线', hint: '工具定义的“工具定义”→ LLM Call 的“工具定义”。', wire: formIn, help: { does: 'wire', wire: formIn }, done: ({ graph }) => wired(graph, formIn) },
        {
          id: 'capability', text: '让她能说要用工具', hint: '双击 LLM Call，在“需要模型支持”里勾上“能提出工具请求”。',
          tip: { at: '[data-coach="toolCalls"]', title: '勾上这一项', lines: ['不勾，模型不会说要用工具。'], filled: element => element.querySelector('input')?.checked === true },
          help: { does: 'capability', capability: 'toolCalls' }, done: canRequest,
        },
      ],
    },
    {
      title: '她说要用工具', stamp: ['说清了'], run: 1, letter: TOOL_LETTERS.mailing,
      compare: { letter: 'mailing', before: '给目录之前', after: '给目录之后', empty: '她说要用工具，见本轮详情' },
      teach: '模型自己上不了网。它能做的，是在回答里说：要用哪个工具、网址是什么。这样的回答，正式名字叫工具请求。\n同一封信再跑一次，看看和导入那次有什么不一样。',
      learned: '模型只会提出工具请求，真去执行的是程序。',
      opens: FORM_KINDS, fresh: [],
      figure: () => [],
      steps: [
        { id: 'run', text: '再点“运行”，和导入那次比一比', hint: '运行结果旁边有“给目录之前”“给目录之后”两栏。这回她没有直接回答，实际输出是空的：她说了要用工具，还没有工具去取。', brief: '跑完看“给目录之前”“给目录之后”两栏。', help: { does: 'run' }, done: ({ passed }) => passed },
        {
          id: 'look', text: '看看她要用哪个工具', hint: '双击 LLM Call，点“本轮详情”。“模型的回复”里有一行“请求工具 read_webpage”，网址就是信里那个。', brief: '双击 LLM Call，点“本轮详情”，找“请求工具 read_webpage”。',
          look: { id: 'look', at: ASKED, title: '她提出的工具请求', lines: ['read_webpage 就是读网页的那个工具，网址是她从信里取的。话说了，还没有工具去取。'] },
          help: { does: 'open', kind: MODEL, tab: 'latest' }, done: saw('look'),
        },
      ],
    },
    {
      title: '让工具去取', stamp: ['取回来了'], run: 2, letter: TOOL_LETTERS.mailing,
      compare: { letter: 'mailing', before: '没查资料时', after: '查到的原文' },
      teach: '她说了要用工具，没有工具去取，资料就到不了。\n真去取网页的是工具，组件叫 Tool Use：照她说的网址去资料柜，把资料原样取回来。工具拿回来的资料，正式名字叫工具结果。\n这一关取回来就直接放到实际输出，先不交回给她。',
      learned: '工具请求交给程序执行，执行的结果叫工具结果。没有人执行，请求只是一句话。',
      opens: ALL, fresh: [USE],
      figure: ({ graph }) => [{ box: 'LLM Call', on: has(graph, MODEL) }, { arrow: '→', on: wired(graph, requestOut) }, { box: '工具请求', on: wired(graph, requestOut) }, { arrow: '→', on: wired(graph, requestOut) }, { box: 'Tool Use', on: has(graph, USE) }, { arrow: '→', on: wired(graph, resultOut) }, { box: '取回的资料', on: wired(graph, resultOut) }],
      steps: [
        { id: 'add-use', text: '放上“Tool Use”', hint: '真去取网页的就是它，放在 LLM Call 旁边。', help: { does: 'add', kinds: [USE] }, done: ({ graph }) => has(graph, USE) },
        { id: 'wire-request', text: '把工具请求交给 Tool Use', hint: 'LLM Call 的“工具请求”→ Tool Use 的“工具请求”。', wire: requestOut, help: { does: 'wire', wire: requestOut }, done: ({ graph }) => wired(graph, requestOut) },
        { id: 'unwire-answer', text: '删掉回答连到出口的线', hint: '点一下 LLM Call 连到实际输出“文本”的线，按 Delete。实际输出只接一根线。', brief: '点一下 LLM Call 连到实际输出的线，按 Delete。', help: { does: 'unwire', port: answerPort }, done: ({ graph }) => !fed(graph, answerPort) },
        { id: 'wire-result', text: '把取回的资料放到出口', hint: 'Tool Use 的“工具结果”→ 实际输出的“工具结果”。', wire: resultOut, help: { does: 'wire', wire: resultOut }, done: ({ graph }) => wired(graph, resultOut) },
        { id: 'run', text: '点“运行”，和导入那次比一比', hint: '对照栏里一边是她导入时说的，一边是取回的《寄信须知》原文。现在说得出是哪儿写的了。', help: { does: 'run' }, done: ({ passed }) => passed },
        {
          id: 'look', text: '看看取回了什么', hint: '双击 Tool Use，点“本轮详情”。',
          look: { id: 'look', at: `${LATEST}.detail-conversation`, title: '取回来的原文', lines: ['上面是她的工具请求，下面是取回的《寄信须知》。是工具去取的，她还没看过。', '这里先放了开头几段，想看全文就点“看全文”。'] },
          help: { does: 'open', kind: USE, tab: 'latest' }, done: saw('look'),
        },
      ],
    },
    {
      title: '先后由您定', stamp: ['查过再答'], run: 'final', letter: TOOL_LETTERS.timetable,
      teach: '以前先后是系统看着数据线替您排的。下一关有岔路，系统排不了，得您来定。\n先拿两根执行线练手。这一关只有一条路，接不接，跑出来都一样。\n接好以后换一封信：客人要的是另一份资料，工具目录不用改，她会自己换网址。',
      learned: '数据线管把什么交给谁，执行线管接下来轮到谁。工具目录写对了，换一个网址也能取对。',
      stuck: '网址的说明里，是不是写死了《寄信须知》的网址？',
      opens: ALL, fresh: [],
      figure: ({ graph }) => [{ box: 'LLM Call', on: has(graph, MODEL) }, { arrow: '→', on: wired(graph, TOOL_CHAIN[0]) }, { box: 'Tool Use', on: has(graph, USE) }, { arrow: '→', on: wired(graph, TOOL_CHAIN[1]) }, { box: '实际输出', on: has(graph, OUTPUT) }],
      steps: [
        // 走到这一步先弹卡片，关掉以后执行端口才露出来。线后来断了，这两步自己变回没做到，引导也回到这里。
        { id: 'chain-tool', text: '接执行线：LLM Call 做完，轮到 Tool Use', hint: 'LLM Call 的“继续”→ Tool Use 的“进入”。', card: 'wires', wire: TOOL_CHAIN[0], help: { does: 'wire', wire: TOOL_CHAIN[0] }, done: ({ graph }) => wired(graph, TOOL_CHAIN[0]) },
        { id: 'chain-output', text: '再接一根：Tool Use 做完，轮到实际输出', hint: 'Tool Use 的“继续”→ 实际输出的“进入”。', wire: TOOL_CHAIN[1], help: { does: 'wire', wire: TOOL_CHAIN[1] }, done: ({ graph }) => wired(graph, TOOL_CHAIN[1]) },
        { id: 'run', text: '点“运行”', hint: '这回要的是《线路时刻表》。', help: { does: 'run' }, done: ({ passed }) => passed },
        { id: 'finish', text: '收好信，结束这一关', hint: '这一关在运行成功时就已经通过了。看够了再收。', action: { label: '收好信', does: 'finish' }, help: { does: 'finish' }, done: ({ finished }) => finished },
      ],
    },
  ],
  repairs: [
    { id: 'repair-model', from: 1, text: '把 LLM Call 放回画布', hint: '它不在画布上了，电话线断了。', help: { does: 'add', kinds: [MODEL] }, needed: ({ graph }) => !has(graph, MODEL), done: () => false },
    { id: 'repair-connection', from: 1, text: '重新接上电话线', hint: '双击 LLM Call，核对模型服务，填上您的 API key，点“保存并连接”。画布上的线都还在。', brief: '核对模型服务，填上您的 API key，点“保存并连接”。', help: { does: 'connect' }, needed: ({ connected }) => !connected, done: () => false },
    { id: 'repair-ends', from: 1, text: '把“本轮用户消息”和“实际输出”放回画布', hint: '少一个，信就没有来处，或者没有去处。', help: { does: 'add', kinds: [INPUT, OUTPUT] }, needed: ({ graph }) => !has(graph, INPUT) || !has(graph, OUTPUT), done: () => false },
    // 上一关搭好的工牌、组装。
    { id: 'repair-parts', from: 1, text: '把“系统提示”和“消息组装”放回画布', hint: '工牌和组装都要在。', help: { does: 'add', kinds: [SYSTEM, COMPOSE] }, needed: ({ graph }) => !has(graph, SYSTEM) || !has(graph, COMPOSE), done: () => false },
    { id: 'repair-badge', from: 1, text: '把工牌接回组装上', hint: '系统提示的“文本”→ 消息组装的“系统提示”。', wire: badgeIn, help: { does: 'wire', wire: badgeIn }, needed: ({ graph }) => !wired(graph, badgeIn), done: () => false },
    { id: 'repair-letter', from: 1, text: '把信接回组装上', hint: '本轮用户消息的“文本”→ 消息组装的“本轮输入”。', wire: letterIn, help: { does: 'wire', wire: letterIn }, needed: ({ graph }) => !wired(graph, letterIn), done: () => false },
    { id: 'repair-stack', from: 1, text: '把叠好的消息接回电话线', hint: '消息组装的“消息列表”→ LLM Call 的“消息列表”。', wire: stackIn, help: { does: 'wire', wire: stackIn }, needed: ({ graph }) => !wired(graph, stackIn), done: () => false },
    // 任务 3 起回答不再接到出口，换成取回的资料。
    { id: 'repair-answer', from: 1, until: FILL, text: '把回答接回出口', hint: '从 LLM Call 右边的“文本”，拖到“实际输出”左边的“文本”。', wire: answerOut, help: { does: 'wire', wire: answerOut }, needed: ({ graph }) => !wired(graph, answerOut), done: () => false },
    { id: 'repair-format', from: FORM, text: '把登记单的格式从工牌上删掉', hint: '工牌上又有了 JSON 要求。双击“系统提示”，换成旁边给的那一句。', tip: PLAIN_TIP, help: { does: 'write', kind: SYSTEM, text: PLAIN_BADGE, strip: cleared }, needed: now => !formatCleared(now), done: () => false },
    // 任务 1 给的工具目录。
    { id: 'repair-form', from: FILL, text: '把“工具定义”放回画布', hint: '工具目录不在了，她不知道有工具可以用。', help: { does: 'add', kinds: [TOOLS] }, needed: ({ graph }) => !has(graph, TOOLS), done: () => false },
    { id: 'repair-confirm', from: FILL, text: '重新确认工具定义', hint: '工具定义改过，还没确认。双击它，点“编辑工具定义”，四项填好再点“确认工具定义”。', help: { does: 'tool' }, needed: ({ tool }) => !tool, done: () => false },
    { id: 'repair-wire-form', from: FILL, text: '把工具目录接回电话线', hint: '工具定义的“工具定义”→ LLM Call 的“工具定义”。', wire: formIn, help: { does: 'wire', wire: formIn }, needed: ({ graph }) => !wired(graph, formIn), done: () => false },
    { id: 'repair-capability', from: FILL, text: '重新勾上“能提出工具请求”', hint: '双击 LLM Call，在“需要模型支持”里勾上。', help: { does: 'capability', capability: 'toolCalls' }, needed: now => !canRequest(now), done: () => false },
    // 任务 3 放的 Tool Use。
    { id: 'repair-use', from: FINAL, text: '把“Tool Use”放回画布', hint: '少了它，就没有工具去取资料。', help: { does: 'add', kinds: [USE] }, needed: ({ graph }) => !has(graph, USE), done: () => false },
    { id: 'repair-request', from: FINAL, text: '把工具请求接回 Tool Use', hint: 'LLM Call 的“工具请求”→ Tool Use 的“工具请求”。', wire: requestOut, help: { does: 'wire', wire: requestOut }, needed: ({ graph }) => !wired(graph, requestOut), done: () => false },
    { id: 'repair-unwire-answer', from: FINAL, text: '删掉回答连到出口的线', hint: '点一下连到实际输出“文本”的线，按 Delete。实际输出只接取回的资料。', help: { does: 'unwire', port: answerPort }, needed: ({ graph }) => fed(graph, answerPort), done: () => false },
    { id: 'repair-result', from: FINAL, text: '把取回的资料接回出口', hint: 'Tool Use 的“工具结果”→ 实际输出的“工具结果”。', wire: resultOut, help: { does: 'wire', wire: resultOut }, needed: ({ graph }) => !wired(graph, resultOut), done: () => false },
    // 跳过了导入：任务 1 开头插上合组那两步。合过一次以后不再插，拆了也不插。
    { ...GROUP_STEP, id: 'repair-group', from: FORM, until: FORM, needed: now => !stacked(now), done: () => false },
    { ...PEEK_STEP, id: 'repair-peek', from: FORM, until: FORM, needed: now => !stackPeeked(now), done: () => false },
  ],
};
