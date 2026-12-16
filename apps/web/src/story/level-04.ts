// 第四关“客人一次问了好几件事”的台词。照抄 docs/plans/browser-only/levels-01-05-storyline-spec.md 第五节，要改先改那里。
import type { Reaction, Scene } from './lines';

export const levelFourReactions = {
  'level-04/start': { text: '我先看看要查哪几份。', state: 'work' },
  'level-04/second-call': { text: '这份看完了，我看看还差不差。', state: 'work' },
  'level-04/done': { text: '都查清了，这是回信。', state: 'talk' },
  'level-04/limit': { text: '圈数用完了，信还没回完。', state: 'confused' },
  'level-04/rejected': { text: '没通过。看看哪张卡片对不上资料。', state: 'confused' },
  'level-04/passed': { text: '问几件，查几件。一件没落。', state: 'happy' },
} satisfies Record<string, Reaction>;

export const levelFourScenes = {
  'level-04/opening': {
    title: '第四关 · 一次问了好几件事', done: '开始干活',
    steps: [
      { kind: 'say', text: '站长，这封信一口气问了三件事。' },
      { kind: 'say', text: '规矩、班次、价钱，在三份资料里。' },
      { kind: 'say', text: '上一关我取回资料就停了，没来得及看。' },
      { kind: 'choose', options: [
        { text: '那就取回来再看。', reply: '对。看完还缺，我再填一张单子。' },
        { text: '要查到什么时候？', reply: '查到不用再借为止，然后回信。' },
      ] },
      { kind: 'say', text: '您帮我把取回的资料递回到我手上。' },
      { kind: 'say', text: '再定个圈数，免得我转个不停。' },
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
