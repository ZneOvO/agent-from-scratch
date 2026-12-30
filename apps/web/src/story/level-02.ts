// 第二关“组装消息”的台词：她不知道自己是谁，也记不住客人说过的话。开场、收尾和任务里的台词照抄 docs/plans/browser-only/levels-02-04-redesign-spec.md 第三节，
// 其余照抄 levels-01-05-storyline-spec.md 第五节，要改先改那里。打不通电话时说的话和第一关共用。
import type { Reaction, Scene } from './lines';

export const levelTwoReactions = {
  'level-02/start': { text: '我看看这一叠里有什么。', state: 'work' },
  'level-02/done': { text: '回好了。我只用了您递来的这些。', state: 'talk' },
  'level-02/round-passed': { text: '这一轮过了。把这次问答也记进去吧。', state: 'happy' },
  'level-02/rejected': { text: '没通过。看看是不是少递了哪样。', state: 'confused' },
  'level-02/passed': { text: '换了客人也没弄混。工牌写得好。', state: 'happy' },
  // 跟着导入和四个任务走的台词。导入时不预告她会怎么答，模型说什么都对得上。
  'level-02/intro': { text: '我就照平常那样答了，您听听。', state: 'talk' },
  'level-02/intro-done': { text: '这两件，您帮我一件一件补上吧。先给我一张工牌。', state: 'confused' },
  'level-02/badge': { text: '有人问我名字。我该怎么说？', state: 'confused' },
  'level-02/named': { text: '工牌我拿到了。只要您每次都递。', state: 'happy' },
  'level-02/forgot': { text: '“每次 2 封”……寄到哪里来着？导入那次我就卡在这儿。', state: 'confused' },
  'level-02/remembered': { text: '码头镇，每次 2 封。这回没忘。', state: 'happy' },
  'level-02/format': { text: '规定格式？工牌上没写呀。我先照自己的样子写一份。', state: 'confused' },
  'level-02/formatted': { text: '照工牌上的格式写好了。', state: 'talk' },
  'level-02/new-guest': { text: '换了一位客人。聊天记录也换了。', state: 'idle' },
} satisfies Record<string, Reaction>;

export const levelTwoScenes = {
  'level-02/opening': {
    title: '第二关 · 组装消息', done: '听听她怎么答',
    steps: [
      { kind: 'say', text: '站长，昨天有位客人打电话来，问我叫什么、在哪上班。' },
      { kind: 'say', text: '我答不上来，只好说“我是 AI 助手”，还劝她去邮局问问。' },
      { kind: 'say', text: '她又来了一封：“每次寄 2 封。”' },
      { kind: 'say', text: '我问她寄到哪里，她说刚才不是说过了吗。' },
      { kind: 'choose', options: [
        { text: '你怎么连自己是谁都不知道？', reply: '没人告诉过我。我每次只看得到您递来的那封信。' },
        { text: '上一封信，你这次看得见吗？', reply: '看不见。这次没人把上一封信递给我。' },
      ] },
      { kind: 'say', text: '她今天又来信了。您先听听我会怎么答。' },
    ],
  },
  'level-02/closing': {
    title: '阿禾的来信', done: '收工',
    steps: [
      { kind: 'letter', lines: ['站长：', '登记单收到了，五次、每次三封，没错。', '家里人说，以后每周都能盼到信了。'], signature: '山脚村的阿禾' },
      { kind: 'say', text: '她的事我不会忘。只要您递给我。' },
    ],
  },
} satisfies Record<string, Scene>;
