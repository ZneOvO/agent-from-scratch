// 第八关“她又忘了站长的规矩”的台词。照抄 docs/plans/browser-only/level-08-spec.md 第十一节，要改先改那里。
import type { Reaction, Scene } from './lines';

export const levelEightReactions = {
  'level-08/start': { text: '来了。小本子上记了什么，您先念给我。', state: 'work' },
  'level-08/no-book': { text: '来了，我看看您写了什么。', state: 'work' },
  'level-08/no-notes': { text: '您交代过什么，我这儿一句也没有，只能照我的写法回。', state: 'confused' },
  'level-08/remembered': { text: '记下了，连您的原话一起。', state: 'work' },
  'level-08/not-quoted': { text: '这句您没说过，我不敢记。', state: 'confused' },
  'level-08/credential': { text: '这个不能记，钥匙不进本子。', state: 'confused' },
  'level-08/duplicate': { text: '这条本子上已经有了。', state: 'talk' },
  'level-08/notes-sent': { text: '您的规矩念给我了，我照着来。', state: 'work' },
  'level-08/empty-book': { text: '小本子还是空的。', state: 'confused' },
  'level-08/revised': { text: '改好了，旧的那句划掉留着。', state: 'tidy' },
  'level-08/forgotten': { text: '这条划了，以后不照它做。', state: 'tidy' },
  'level-08/finished': { text: '回好了，照您的规矩写的。', state: 'happy' },
  'level-08/rejected': { text: '退回来了，我对着本子再看看。', state: 'confused' },
  'level-08/passed': { text: '信寄出去了，照您现在的规矩。', state: 'happy' },
} satisfies Record<string, Reaction>;

export const levelEightScenes = {
  'level-08/opening': {
    title: '第八关 · 她又忘了站长的规矩', done: '开始干活',
    steps: [
      { kind: 'say', text: '站长早。昨天您交代的回信规矩……' },
      { kind: 'say', text: '今天换了一本新登记簿，我一条也想不起来。' },
      { kind: 'choose', options: [
        { text: '昨天的登记簿呢？', reply: '那是昨天那本，新对话不带它。' },
        { text: '又忘了？', reply: '不是忘。您每回只念这一本给我。' },
      ] },
      { kind: 'say', text: '您那边能不能放个小本子？' },
      { kind: 'say', text: '只记您亲口交代的，记上哪天哪一句。' },
      { kind: 'say', text: '您改了主意，我就把那一条改过来。' },
    ],
  },
  'level-08/closing': {
    title: '李阿姨的来信', done: '收工',
    steps: [
      { kind: 'letter', lines: ['站长：', '伞领回来了，一分钱没花。', '回信短短几句，我一看就懂。'], signature: '李阿姨' },
      { kind: 'say', text: '您交代的，都记在您那边的小本子上了。' },
    ],
  },
} satisfies Record<string, Scene>;
