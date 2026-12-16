// 第二关“她每次来都像第一天上班”的台词。照抄 docs/plans/browser-only/levels-01-05-storyline-spec.md 第五节，要改先改那里。
import type { Reaction, Scene } from './lines';

export const levelTwoReactions = {
  'level-02/start': { text: '我看看这一叠里有什么。', state: 'work' },
  'level-02/done': { text: '回好了。我只用了您递来的这些。', state: 'talk' },
  'level-02/round-passed': { text: '这一轮过了。把这次问答也记进去吧。', state: 'happy' },
  'level-02/rejected': { text: '没通过。看看是不是少递了哪样。', state: 'confused' },
  'level-02/passed': { text: '换了客人也没弄混。工牌写得好。', state: 'happy' },
} satisfies Record<string, Reaction>;

export const levelTwoScenes = {
  'level-02/opening': {
    title: '第二关 · 像第一天上班', done: '开始干活',
    steps: [
      { kind: 'say', text: '站长，早。……这位客人我见过吗？' },
      { kind: 'say', text: '昨天聊过的事，我一觉醒来全忘了。' },
      { kind: 'choose', options: [
        { text: '一点都不记得？', reply: '不记得。我每次只看得到手上这一叠。' },
        { text: '那我提醒你。', reply: '好。您递给我什么，我就看什么。' },
      ] },
      { kind: 'say', text: '工牌上写着规矩，聊天记录是之前的话。' },
      { kind: 'say', text: '再加上新来的信，三样叠好再给我。' },
      { kind: 'say', text: '叠漏了哪样，我就真的不知道。' },
    ],
  },
  'level-02/closing': {
    title: '小满的来信', done: '收好信',
    steps: [
      { kind: 'letter', lines: ['站长：', '登记单收到了，三次、每次两封，没错。', '奶奶说，以后每周都能盼到信了。'], signature: '码头镇的小满' },
      { kind: 'say', text: '她奶奶的信我不会忘。只要您递给我。' },
    ],
  },
} satisfies Record<string, Scene>;
