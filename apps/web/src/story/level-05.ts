// 第五关“两位客人同时来”的台词。照抄 docs/plans/browser-only/levels-01-05-storyline-spec.md 第五节，要改先改那里。
import type { Reaction, Scene } from './lines';

export const levelFiveReactions = {
  'level-05/start': { text: '翻开登记簿了。我看看上次记到哪。', state: 'work' },
  'level-05/saved': { text: '这次办的事，记进本子了。', state: 'happy' },
  'level-05/loaded': { text: '上次的记录我看到了，接着办。', state: 'work' },
  'level-05/supplement': { text: '客人补了一句，我下一步就带上。', state: 'work' },
  'level-05/next-task': { text: '这件办完了，本子里还排着一件。', state: 'work' },
  'level-05/stopped': { text: '停下了。没办完的先放着，等您发话。', state: 'idle' },
  'level-05/rejected': { text: '卷子退回来了，我看看是哪条。', state: 'confused' },
  'level-05/passed': { text: '两本登记簿，各办各的，没串。', state: 'happy' },
} satisfies Record<string, Reaction>;

export const levelFiveScenes = {
  'level-05/opening': {
    title: '第五关 · 两位客人同时来', done: '开始干活',
    steps: [
      { kind: 'say', text: '站长，今天来了两位客人，都在等。' },
      { kind: 'say', text: '周老师要寄信小测，糖糖要线路小测。' },
      { kind: 'say', text: '要是记在一张纸上，我准会串台。' },
      { kind: 'choose', options: [
        { text: '一人一本登记簿？', reply: '对。翻开谁的本子，就只办谁的事。' },
        { text: '你能同时办两位吗？', reply: '不能。我一次只办一位，另一位先等着。' },
      ] },
      { kind: 'say', text: '办完要记进本子，下次翻开才接得上。' },
      { kind: 'say', text: '客人中途补一句、再加一件，也得有地方放。' },
    ],
  },
  'level-05/closing': {
    title: '糖糖的来信', done: '收好信',
    steps: [
      { kind: 'letter', lines: ['站长：', '小测收到了，新来的店员都做对了三道。', '错的那道，我自己也记混过。'], signature: '糖糖' },
      { kind: 'say', text: '周老师那份也送到了。两本我都合上了。' },
    ],
  },
} satisfies Record<string, Scene>;
