// 第四关“客人一次问了好几件事”的台词。照抄 docs/plans/browser-only/levels-01-05-storyline-spec.md 第五节；开场和跟着任务走的那几句照 levels-02-04-redesign-spec.md 第五节。要改先改那里。
import type { Reaction, Scene } from './lines';

export const levelFourReactions = {
  'level-04/start': { text: '我先看看要查哪几份。', state: 'work' },
  'level-04/second-call': { text: '这份看完了，我看看还差不差。', state: 'work' },
  'level-04/done': { text: '都查清了，这是回信。', state: 'talk' },
  'level-04/limit': { text: '圈数用完了，信还没回完。', state: 'confused' },
  'level-04/rejected': { text: '没通过。看看哪张卡片对不上资料。', state: 'confused' },
  'level-04/passed': { text: '问几件，查几件。一件没落。', state: 'happy' },
  // 跟着导入和四个任务走的台词。导入时不预告她会怎么答，模型说什么都对得上。
  'level-04/intro': { text: '三件事。我先照上一关那样办，您听听。', state: 'talk' },
  'level-04/intro-done': { text: '三件事，我得能一直干下去。先帮我把取回的资料递回我手上。', state: 'confused' },
  'level-04/return': { text: '资料取回来了，可我还没看到。', state: 'confused' },
  'level-04/returned': { text: '资料递回来了，这回我看得到。', state: 'happy' },
  'level-04/judge': { text: '还要不要再借，让我自己看着办。', state: 'work' },
  'level-04/replied': { text: '看完了，我来回信。', state: 'talk' },
  'level-04/again': { text: '一趟不够，得让我再转一圈。', state: 'work' },
  'level-04/cards': { text: '还是那封三件事的信。这回我查完再回。', state: 'idle' },
} satisfies Record<string, Reaction>;

export const levelFourScenes = {
  'level-04/opening': {
    title: '第四关 · 一次问了好几件事', done: '听听她怎么答',
    steps: [
      { kind: 'say', text: '站长，上一关的资料都是您替我取回来，原样交给客人的。' },
      { kind: 'say', text: '其实我一眼都没看过。' },
      { kind: 'say', text: '今天这封信一口气问了三件事。' },
      { kind: 'choose', options: [
        { text: '那你查三趟不就行了？', reply: '我也想。可每回资料一取回来，这通电话就挂了。' },
        { text: '会出什么事？', reply: '您先听听，我查一趟就停了。' },
      ] },
      { kind: 'say', text: '您先听听我会怎么答。' },
    ],
  },
  'level-04/closing': {
    title: '客人的来信', done: '收好信',
    steps: [
      { kind: 'letter', lines: ['站长：', '三件事都答了，还写了是哪份资料说的。', '我照着办，一趟就寄成了。'], signature: '爱问问题的客人' },
      { kind: 'say', text: '查清才回信。这是规矩。' },
    ],
  },
} satisfies Record<string, Scene>;
