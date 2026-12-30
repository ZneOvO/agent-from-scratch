// 第一关“开业第一天”：接通电话线、回第一封信、再来一封。文字照抄 docs/plans/browser-only/level-01-redesign-spec.md 第四节，要改先改那里。
// 这里是引导，不是台词：说到机制一律写“模型”，不用员工的名字。
import { CONNECT_LETTERS } from '../../../../../packages/levels/src/canvas-tasks';
import { GREETING, greetedBy } from '../../credentials/greeting';
import { SENT, has, saw, wired } from './guide';
import type { GuideWire, GuidedLevel } from './guide';
import { levelOneReaction } from './level-01-story';

const INPUT = 'input.current', MODEL = 'llm.call', OUTPUT = 'output';
const letterIn: GuideWire = { from: { kind: INPUT, port: 'text' }, to: { kind: MODEL, port: 'text' } };
const answerOut: GuideWire = { from: { kind: MODEL, port: 'text' }, to: { kind: OUTPUT, port: 'text' } };

export const levelOne: GuidedLevel = {
  levelId: 'connect-model',
  reaction: levelOneReaction,
  placements: { [MODEL]: 'center', [INPUT]: { beside: MODEL, side: 'left' }, [OUTPUT]: { beside: MODEL, side: 'right' } },
  shelfNote: task => task === 1 ? '后面的任务会多出别的组件。' : '这一关就这三样。',
  // 只有任务 1 真的打招呼，后面重新连接只保存。
  greet: 1,
  tasks: [
    {
      title: '接通电话线', stamp: ['线通了'],
      teach: 'LLM Call 就是这根电话线：您的话从左边进去，回答从右边出来。\n电话那头是大语言模型（LLM），会读会写的程序，DeepSeek、GPT 都是。',
      learned: 'LLM Call 把您的话交给模型，再把回答拿回来。用自己的 key 时，服务商按用量收费。',
      opens: [MODEL], fresh: [], meet: [MODEL],
      figure: ({ graph, connected }) => [{ box: '您的话', on: false }, { arrow: '→', on: connected }, { box: 'LLM Call', on: has(graph, MODEL) }, { arrow: '→', on: connected }, { box: '回答', on: false }],
      steps: [
        { id: 'add-model', text: '把 LLM Call 放到画布上', hint: '在左边的组件箱里点一下它，或者拖到画布上。', help: { does: 'add', kinds: [MODEL] }, done: ({ graph }) => has(graph, MODEL) },
        { id: 'open-model', text: '双击 LLM Call，打开设置', hint: '选哪家的模型、用哪个 key，都在这里填。打开以后会一栏一栏地介绍。', demoHint: '演示不用自己的 key。打开设置，看看模型连接里有哪几项。', help: { does: 'open', kind: MODEL, tab: 'configuration' }, done: ({ inspected, connected }) => inspected === MODEL || connected },
        {
          id: 'connect', text: '填好模型连接，点“保存并连接”', hint: `点下去会真的打一次招呼：“${GREETING}”，花一点点话费。收到回复才算接通。`, demoText: '点“保存并连接”', demoHint: '演示里已填好。打招呼的回复是预设的，不花钱。',
          brief: '选服务、核对型号、贴 key。点下去会打一次招呼，花一点点话费。',
          parts: [
            '模型服务：选您有账号的那家。',
            '模型名称：DeepSeek 和 Command Code 会自动填好。别家照它的 API 文档填。',
            '服务地址：选完服务自动填好，不用改。',
            'API key：在那家的网站上新建一个，复制过来。它是您的电话卡，话费记在您账上，别给别人看。',
          ],
          more: ['还没有 key？', '先选一家模型服务，再到它的开放平台登录，新建一个 API key，复制下来。账户里要先有余额。不想现在办，就先去演示里走一遍，搭好的能带回来。'],
          help: { does: 'connect' }, done: ({ connected }) => connected,
          note: ({ greeting }) => greeting ? { quote: greeting.reply, lines: [greetedBy(greeting)] } : null,
        },
        { id: 'hire', text: '接电话，选一位员工', hint: '线一通，就有人打来应聘。挑一位，名字也能改。', action: { label: '接电话', does: 'ring' }, help: { does: 'hire' }, done: ({ hired }) => hired },
      ],
    },
    {
      title: '回第一封信', stamp: ['回信', '寄出'], run: 1, letter: CONNECT_LETTERS.first,
      teach: '连线就是消息走的路。信从“本轮用户消息”出发，经过 LLM Call，回答落到“实际输出”。\n哪一段没接，消息就停在哪里。',
      learned: '连线就是消息走的路。一段不缺，回答才到得了您手上。',
      opens: [INPUT, MODEL, OUTPUT], fresh: [INPUT, OUTPUT],
      figure: ({ graph }) => [{ box: '客人的信', on: has(graph, INPUT) }, { arrow: '→', on: wired(graph, letterIn) }, { box: 'LLM Call', on: has(graph, MODEL) }, { arrow: '→', on: wired(graph, answerOut) }, { box: '回信', on: has(graph, OUTPUT) }],
      steps: [
        { id: 'add-ends', text: '放上“本轮用户消息”和“实际输出”', hint: '客人的信已经装在“本轮用户消息”里。“实际输出”是回信的出口。', help: { does: 'add', kinds: [INPUT, OUTPUT] }, done: ({ graph }) => has(graph, INPUT) && has(graph, OUTPUT) },
        { id: 'wire-in', text: '把信接到电话线上', hint: '按住“本轮用户消息”右边的“文本”，拖到 LLM Call 左边的“文本”上松手。接错了按 Ctrl+Z。', brief: '从右边的“文本”，拖到 LLM Call 左边的“文本”上松手。', wire: letterIn, help: { does: 'wire', wire: letterIn }, done: ({ graph }) => wired(graph, letterIn) },
        { id: 'wire-out', text: '把回答接到出口', hint: '再从 LLM Call 右边的“文本”，拖到“实际输出”左边的“文本”。', wire: answerOut, help: { does: 'wire', wire: answerOut }, done: ({ graph }) => wired(graph, answerOut) },
        { id: 'run', text: '点右上角的“运行”，读回信', hint: '运行就是打一次电话，花一次话费。', demoHint: '演示不花钱。正式模式里，点一次“运行”就是打一次电话，花一次话费。', help: { does: 'run' }, done: ({ passed }) => passed },
      ],
    },
    {
      title: '再来一封', stamp: ['开业', '大吉'], run: 'final', letter: CONNECT_LETTERS.second,
      teach: '线不用动。您猜，这次模型还能看到第一封信吗？',
      learned: '模型只看得到这一次递过去的话。上一通说过什么，这次没带，它就不知道。',
      opens: [INPUT, MODEL, OUTPUT], fresh: [],
      // 运行以后才出现：上一封信不在这一通电话里。
      figure: ({ passed }) => passed ? [{ box: '第一封信', on: false }, { arrow: '✕', on: false }, { box: '这一通电话', on: true }, { arrow: '←', on: true }, { box: '第二封信', on: true }] : [],
      steps: [
        { id: 'run', text: '点“运行”，回这封信', hint: '新来的信已经放进“本轮用户消息”。', help: { does: 'run' }, done: ({ passed }) => passed },
        {
          id: 'look', text: '看看模型这次收到了什么', hint: '双击 LLM Call，看“本轮详情”。找一找，第一封信还在吗？', skip: { label: '不看了，收好信', does: 'finish' },
          look: { id: 'look', at: SENT, title: '只有一条消息', lines: ['这次只发了第二封信。模型并不知道“还是我”指的是谁。', '“到了驿站怎么寄”就在这封信里。只读这一封，也能答出寄信步骤。'] },
          help: { does: 'open', kind: MODEL, tab: 'latest' }, done: now => saw('look')(now) || now.finished,
        },
        { id: 'finish', text: '收好信，结束这一关', hint: '这一关在运行成功时就已经通过了。看够了再收。', action: { label: '收好信', does: 'finish' }, help: { does: 'finish' }, done: ({ finished }) => finished },
      ],
    },
  ],
  repairs: [
    { id: 'repair-model', from: 2, text: '把 LLM Call 放回画布', hint: '它不在画布上了，电话线断了。', help: { does: 'add', kinds: [MODEL] }, needed: ({ graph }) => !has(graph, MODEL), done: () => false },
    { id: 'repair-connection', from: 2, text: '重新接上电话线', hint: '双击 LLM Call，核对模型服务，填上您的 API key，点“保存并连接”。画布上的线都还在。', brief: '核对模型服务，填上您的 API key，点“保存并连接”。', help: { does: 'connect' }, needed: ({ connected }) => !connected, done: () => false },
    // 组件和线是任务 2 搭的，到任务 3 才会“缺”。
    { id: 'repair-ends', from: 3, text: '把“本轮用户消息”和“实际输出”放回画布', hint: '少一个，信就没有来处，或者没有去处。', help: { does: 'add', kinds: [INPUT, OUTPUT] }, needed: ({ graph }) => !has(graph, INPUT) || !has(graph, OUTPUT), done: () => false },
    { id: 'repair-wire-in', from: 3, text: '把信接回电话线上', hint: '按住“本轮用户消息”右边的“文本”，拖到 LLM Call 左边的“文本”上松手。', wire: letterIn, help: { does: 'wire', wire: letterIn }, needed: ({ graph }) => !wired(graph, letterIn), done: () => false },
    { id: 'repair-wire-out', from: 3, text: '把回答接回出口', hint: '从 LLM Call 右边的“文本”，拖到“实际输出”左边的“文本”。', wire: answerOut, help: { does: 'wire', wire: answerOut }, needed: ({ graph }) => !wired(graph, answerOut), done: () => false },
  ],
};
