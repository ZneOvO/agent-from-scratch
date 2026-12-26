// 第三关“调用工具”的台词：她没看过资料就答。开场、收尾和任务里的台词照抄 docs/plans/browser-only/levels-02-04-redesign-spec.md 第四节，
// 其余照抄 levels-01-05-storyline-spec.md 第五节，要改先改那里。打不通电话时说的话和第一关共用。
import type { Reaction, Scene } from './lines';

export const levelThreeReactions = {
  'level-03/start': { text: '我先看看这封信。', state: 'work' },
  'level-03/requested': { text: '我说清楚了：用读网页的工具，网址就在信里。', state: 'talk' },
  'level-03/done': { text: '资料取回来了，原样放在这儿。', state: 'talk' },
  'level-03/failed': { text: '这次没取成。看看我的请求交到工具手里没有。', state: 'confused' },
  'level-03/rejected': { text: '没通过。看看取回来的是不是那一份。', state: 'confused' },
  'level-03/passed': { text: '两份都取对了。查过的才算数。', state: 'happy' },
  // 跟着导入和四个任务走的台词。导入时不预告她会怎么答，模型说什么都对得上。
  'level-03/intro': { text: '我就照平常那样答了，您听听。', state: 'talk' },
  'level-03/intro-done': { text: '网址就在信里，可我打不开。您得先告诉我，有哪些工具能用。', state: 'confused' },
  'level-03/form': { text: '工具目录长什么样？您给我看看。', state: 'confused' },
  'level-03/form-ready': { text: '目录我看懂了。下回再有网址，我就说要用哪个工具。', state: 'happy' },
  'level-03/fill': { text: '有了目录，我先说要用哪个工具。', state: 'work' },
  'level-03/errand': { text: '要用的工具和网址我都说了，让工具去取吧。', state: 'talk' },
  'level-03/returned': { text: '资料取回来了，原样放在这儿。……不过，我自己还没看过。', state: 'talk' },
  'level-03/timetable': { text: '先后您来定，我照着走。这回客人要的是时刻表。', state: 'idle' },
} satisfies Record<string, Reaction>;

export const levelThreeScenes = {
  'level-03/opening': {
    title: '第三关 · 调用工具', done: '听听她怎么答',
    steps: [
      { kind: 'say', text: '站长，上周有位客人问一封信最重能寄多少，我张口就答了。' },
      { kind: 'say', text: '客人追问“这是哪儿写的”，我说不上来。' },
      { kind: 'say', text: '寄信的规矩都在驿站的资料柜里。可我在电话那头，够不着。' },
      { kind: 'choose', options: [
        { text: '那你怎么还答了？', reply: '我只会照着听过的说。说得再像，也没看过原文。' },
        { text: '要我怎么帮？', reply: '您先听听我现在会怎么答，就知道缺什么了。' },
      ] },
      { kind: 'say', text: '今天这位客人连网址都给了。您先听听。' },
    ],
  },
  'level-03/closing': {
    title: '赶船的客人的来信', done: '收工',
    steps: [
      { kind: 'letter', lines: ['站长：', '你们把整张时刻表寄来了。', '码头线一天三班，我自己找着的，赶上了早班。', '照着原文走，我放心。'], signature: '赶船的客人' },
      { kind: 'say', text: '没查过的事，我不乱说。……就是取回来的东西，我还没亲眼看过。' },
    ],
  },
} satisfies Record<string, Scene>;
