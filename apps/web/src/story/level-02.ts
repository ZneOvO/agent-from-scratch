// 第二关“她每次来都像第一天上班”的台词。开场、收尾和任务里的台词照抄 docs/plans/browser-only/levels-02-04-redesign-spec.md 第三节，
// 其余照抄 levels-01-05-storyline-spec.md 第五节，要改先改那里。打不通电话时说的话和第一关共用。
import type { Reaction, Scene } from './lines';

export const levelTwoReactions = {
  'level-02/start': { text: '我看看这一叠里有什么。', state: 'work' },
  'level-02/done': { text: '回好了。我只用了您递来的这些。', state: 'talk' },
  'level-02/round-passed': { text: '这一轮过了。把这次问答也记进去吧。', state: 'happy' },
  'level-02/rejected': { text: '没通过。看看是不是少递了哪样。', state: 'confused' },
  'level-02/passed': { text: '换了客人也没弄混。工牌写得好。', state: 'happy' },
  // 跟着四个任务走的台词。
  'level-02/badge': { text: '有人问我名字。我该怎么说？', state: 'confused' },
  'level-02/named': { text: '我叫{员工}，这回我记住了。只要您每次都递工牌。', state: 'happy' },
  'level-02/forgot': { text: '“每次 2 封”……寄到哪里来着？', state: 'confused' },
  'level-02/remembered': { text: '码头镇，每次 2 封。这回没忘。', state: 'happy' },
  'level-02/format': { text: '规定格式？工牌上没写呀。', state: 'confused' },
  'level-02/formatted': { text: '照工牌上的格式写好了。', state: 'talk' },
  'level-02/new-guest': { text: '换了一位客人。聊天记录也换了。', state: 'idle' },
} satisfies Record<string, Reaction>;

export const levelTwoScenes = {
  'level-02/opening': {
    title: '第二关 · 像第一天上班', done: '开始干活',
    steps: [
      { kind: 'say', text: '站长，早。……这位客人我见过吗？' },
      { kind: 'say', text: '昨天聊过的事，我一觉醒来全忘了。' },
      { kind: 'choose', options: [
        { text: '一点都不记得？', reply: '不记得。我每次只看得到您递来的。' },
        { text: '那我提醒你。', reply: '好。您递给我什么，我就看什么。' },
      ] },
      { kind: 'say', text: '先给我一张工牌吧。我连自己叫什么都没底。' },
    ],
  },
  'level-02/closing': {
    title: '阿禾的来信', done: '收好信',
    steps: [
      { kind: 'letter', lines: ['站长：', '登记单收到了，五次、每次三封，没错。', '家里人说，以后每周都能盼到信了。'], signature: '山脚村的阿禾' },
      { kind: 'say', text: '她的事我不会忘。只要您递给我。' },
    ],
  },
} satisfies Record<string, Scene>;
