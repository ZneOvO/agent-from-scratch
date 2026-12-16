// 第一关“开业第一天”的台词。照抄 docs/plans/browser-only/levels-01-05-storyline-spec.md 第五节，要改先改那里。
import type { Reaction, Scene } from './lines';

export const levelOneReactions = {
  'level-01/arrived': { text: '到岗了！站长，电话线很清楚。', state: 'happy' },
  'level-01/start': { text: '有信来了，我这就回。', state: 'work' },
  'level-01/done': { text: '回好了。您看看写得行不行。', state: 'talk' },
  'level-01/failed': { text: '这封没回成。先看看哪里卡住了。', state: 'confused' },
  'level-01/rejected': { text: '信没到我手上。线是不是没接？', state: 'confused' },
  'level-01/passed': { text: '两封都回了。开业第一天，顺利！', state: 'happy' },
} satisfies Record<string, Reaction>;

export const levelOneScenes = {
  // 这时员工还没到岗，所以开场是老站长留的一封信。
  'level-01/opening': {
    title: '第一关 · 开业第一天', done: '去接线',
    steps: [
      { kind: 'letter', lines: ['站长：', '驿站今天开业，钥匙放在门垫底下。', '员工住得远，要先接通电话线，她才来得了。', '线接好了，就让她回第一封信吧。'], signature: '老站长' },
    ],
  },
  'level-01/closing': {
    title: '第一位客人的回信', done: '收好信',
    steps: [
      { kind: 'letter', lines: ['站长：', '回信收到了，原来寄信这么简单。', '开业大吉，我明天还来。'], signature: '第一位客人' },
      { kind: 'say', text: '有人说明天还来呢。' },
    ],
  },
} satisfies Record<string, Scene>;
