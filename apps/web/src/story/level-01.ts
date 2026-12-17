// 第一关“开业第一天”的台词。照抄 docs/plans/browser-only/level-01-redesign-spec.md 第四、八节，要改先改那里。
// 员工在电话那头上班：应聘是她打进来的，第一次运行才是站长往外拨，所以 key 填错要到那时才知道。
import type { Reaction, Scene } from './lines';

export const levelOneReactions = {
  'level-01/arrived': { text: '到岗了！第一通电话得您打过来。', state: 'happy' },
  'level-01/letter': { text: '有信来了？线接好，我就听得见。', state: 'idle' },
  'level-01/start': { text: '电话响了，我来接。', state: 'work' },
  'level-01/done': { text: '回好了。您看看写得行不行。', state: 'talk' },
  'level-01/second-letter': { text: '又有信？线不用动，打过来就行。', state: 'idle' },
  'level-01/who': { text: '回好了。不过，“还是我”是哪位？', state: 'confused' },
  'level-01/passed': { text: '两封都回了。开业第一天，顺利！', state: 'happy' },
  // 打不通的时候。她没接到电话，不是她的错，也不是站长的错。
  'level-01/card': { text: '站长？我这边没响。是不是电话卡不对？', state: 'confused' },
  'level-01/card-again': { text: '还是没响。要不换一张新卡？', state: 'confused' },
  'level-01/fixed': { text: '换好卡了？再打一次试试。', state: 'talk' },
  'level-01/balance': { text: '卡是对的，就是没话费了。', state: 'confused' },
  'level-01/busy': { text: '占线呢。等一会儿再打。', state: 'confused' },
  'level-01/address': { text: '这个号码是空号。核对一下？', state: 'confused' },
  'level-01/network': { text: '线路断了，我什么都没听见。', state: 'confused' },
  'level-01/failed': { text: '这封没回成。先看看哪里卡住了。', state: 'confused' },
  'level-01/rejected': { text: '信没到我手上。线是不是没接？', state: 'confused' },
} satisfies Record<string, Reaction>;

export const levelOneScenes = {
  // 这时还没有人来应聘，所以开场是老站长留的一封信。
  'level-01/opening': {
    title: '第一关 · 开业第一天', done: '去接线',
    steps: [
      { kind: 'letter', lines: ['站长：', '驿站今天开业，钥匙放在门垫底下。', '员工都住得远，靠一根电话线上班。', '线还没接。接通了，就会有人打来应聘。'], signature: '老站长' },
    ],
  },
  'level-01/closing': {
    title: '第一位客人的回信', done: '收工',
    steps: [
      { kind: 'letter', lines: ['站长：', '三步都照做了，信已经寄出去。', '开业大吉，我明天还来。'], signature: '第一位客人' },
      { kind: 'say', text: '有人说明天还来呢。' },
      // 接第二关的开场“……这位客人我见过吗？”。
      { kind: 'say', text: '可是站长，明天我还认得出来吗？' },
    ],
  },
} satisfies Record<string, Scene>;
