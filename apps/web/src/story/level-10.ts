// 第十关“子 Agent：委托与并行”的台词。照抄 docs/plans/browser-only/level-10-spec.md 第十一节（开场在第九节），要改先改那里。
// 细案的收尾只有一句台词，没有来信：收尾那段就是这一句。
import type { Reaction, Scene } from './lines';

export const levelTenReactions = {
  'level-10/intro-start': { text: '三本都要我自己读，工作台怕是摆不下。', state: 'confused' },
  'level-10/overflow': { text: '站长，放不下了！这趟我先停下。', state: 'full' },
  'level-10/intro-done': { text: '我就一张工作台，三本书摊不开。', state: 'talk' },
  'level-10/hire-start': { text: '给我招个帮手吧。它去读，我听结果。', state: 'work' },
  'level-10/hire-done': { text: '工作台空出来了。可帮手一个一个去，我干等着。', state: 'talk' },
  'level-10/together-start': { text: '三本书三个帮手，一起去，回来我汇总。', state: 'work' },
  'level-10/together-done': { text: '三本一起读完，我只等了最慢那本。', state: 'happy' },
  'level-10/failed-start': { text: '帮手要是没办成，我拿什么交差？', state: 'confused' },
  'level-10/failed-done': { text: '没办成就说没办成。停下我，帮手也停。', state: 'happy' },
  'level-10/split-start': { text: '一人一个文件，各改各的，最后我来合。', state: 'work' },
  'level-10/split-done': { text: '钥匙给得少，帮手就撞不了车。', state: 'happy' },
  'level-10/delivery-start': { text: '刘师傅的便条，我派两个帮手去。', state: 'work' },
  'level-10/passed': { text: '年底的活忙完了。周年庆那天，大家一起上。', state: 'happy' },
  'level-10/helper-asking': { text: '帮手想改文件，您来定。', state: 'talk' },
  'level-10/helper-failed': { text: '有个帮手没办成，我照实说。', state: 'confused' },
  'level-10/conflict': { text: '两个帮手改到一块去了，我没敢合。', state: 'confused' },
} satisfies Record<string, Reaction>;

export const levelTenScenes = {
  'level-10/opening': {
    title: '第十关 · 子 Agent：委托与并行', done: '开始干活',
    steps: [
      { kind: 'say', text: '站长，派件程序好好的，门禁也守着。' },
      { kind: 'say', text: '可年底了，活一下子全来了。' },
      { kind: 'say', text: '总站要年终复盘，三条线的意见簿都得读。' },
      { kind: 'choose', options: [
        { text: '三本很多吗？', reply: '一本就有九千多字。' },
        { text: '你一个人行吗？', reply: '我想试试。可我就一张工作台。' },
      ] },
      { kind: 'say', text: '刘师傅那边，程序又有两处要改。' },
      { kind: 'say', text: '我一个人，只能一件一件来。' },
      { kind: 'say', text: '您先看看，我一个人能读到哪。' },
    ],
  },
  'level-10/closing': {
    title: '第十关 · 通关', done: '收工',
    steps: [
      { kind: 'say', text: '年底的活忙完了。周年庆那天，大家一起上。' },
    ],
  },
} satisfies Record<string, Scene>;
