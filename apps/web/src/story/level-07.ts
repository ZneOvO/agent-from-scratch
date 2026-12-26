// 第七关“客人的要求五花八门”的台词。照抄 docs/plans/browser-only/level-07-spec.md 第十一节，要改先改那里。
import type { Reaction, Scene } from './lines';

export const levelSevenReactions = {
  'level-07/start': { text: '来了，我先看看目录上有哪几本。', state: 'work' },
  'level-07/no-list': { text: '来了。手边没有手册，我照自己的写法来。', state: 'work' },
  'level-07/list-only': { text: '目录上有两本。里面写了什么，我还没翻。', state: 'talk' },
  'level-07/asking': { text: '这件事得照手册办。麻烦您把那本念给我。', state: 'work' },
  'level-07/body-read': { text: '听到了，我照着手册上的步骤来。', state: 'work' },
  'level-07/not-found': { text: '您那边没有这一本？我再看看目录。', state: 'confused' },
  'level-07/read-again': { text: '这本您刚念过，还在我桌上呢。', state: 'confused' },
  'level-07/new-task': { text: '新客人，新桌子。上一本手册不在桌上了。', state: 'tidy' },
  'level-07/finished': { text: '写好了，是照手册的格式写的。', state: 'happy' },
  'level-07/rejected': { text: '退回来了，我对着手册再看一遍。', state: 'confused' },
  'level-07/passed': { text: '问答送到了。两本手册，各用各的。', state: 'happy' },
} satisfies Record<string, Reaction>;

export const levelSevenScenes = {
  'level-07/opening': {
    title: '第七关 · 客人的要求五花八门', done: '开始干活',
    steps: [
      { kind: 'say', text: '站长，今天两位熟客又来了。' },
      { kind: 'say', text: '糖糖要一张告示，周老师要几道问答。' },
      { kind: 'choose', options: [
        { text: '你都会写吗？', reply: '会一点。可每种的规矩，我记不全。' },
        { text: '写法不一样吧？', reply: '是啊，每种都有自己的规矩。' },
      ] },
      { kind: 'say', text: '老站长在您那边留了一柜子岗位手册。' },
      { kind: 'say', text: '全念给我，我桌上放不下，暴雨夜您见过的。' },
      { kind: 'say', text: '您先听听，我照自己的写法会写成什么样。' },
    ],
  },
  'level-07/closing': {
    title: '周老师的来信', done: '收工',
    steps: [
      { kind: 'letter', lines: ['站长：', '问答收到了，三道都答得明白，还写了出处。', '孩子们抢着答，连取件条长什么样都问了。'], signature: '周老师' },
      { kind: 'say', text: '下次再有新花样，我先听目录。' },
    ],
  },
} satisfies Record<string, Scene>;
