// 第三关“她够不着资料柜”的台词。照抄 docs/plans/browser-only/levels-01-05-storyline-spec.md 第五节，要改先改那里。
import type { Reaction, Scene } from './lines';

export const levelThreeReactions = {
  'level-03/start': { text: '我看看要不要填借阅单。', state: 'work' },
  'level-03/requested': { text: '借阅单填好了，麻烦您跑一趟。', state: 'talk' },
  'level-03/done': { text: '资料取回来了，原样放在这儿。', state: 'talk' },
  'level-03/failed': { text: '这次没取成。看看单子送到柜子没有。', state: 'confused' },
  'level-03/rejected': { text: '没通过。看看取回来的是不是那一份。', state: 'confused' },
  'level-03/passed': { text: '两份都取对了。以后查资料不用猜。', state: 'happy' },
} satisfies Record<string, Reaction>;

export const levelThreeScenes = {
  'level-03/opening': {
    title: '第三关 · 够不着资料柜', done: '开始干活',
    steps: [
      { kind: 'say', text: '站长，客人问一封信最重能寄多少。' },
      { kind: 'say', text: '答案在资料柜里。可我够不着。' },
      { kind: 'choose', options: [
        { text: '你不能自己去拿吗？', reply: '不能。我只会说话，手伸不出这张桌子。' },
        { text: '要我怎么帮？', reply: '我填借阅单，您替我去取。' },
      ] },
      { kind: 'say', text: '先告诉我柜子里有什么、单子怎么填。' },
      { kind: 'say', text: '我在单子上写清要哪一份。' },
      { kind: 'say', text: '您取回来，我才算真的读过。' },
    ],
  },
  'level-03/closing': {
    title: '客人的来信', done: '收好信',
    steps: [
      { kind: 'letter', lines: ['站长：', '原来超过二十克要加钱，幸好先问了。', '你们查过再答，我信得过。'], signature: '一位寄厚信的客人' },
      { kind: 'say', text: '没查过的事，我不乱说。' },
    ],
  },
} satisfies Record<string, Scene>;
