// 第六关“暴雨夜”的台词。照抄 docs/plans/browser-only/level-06-spec.md 第九节和 level-06-redesign-spec.md 第十一节，要改先改那里。
import type { Reaction, Scene } from './lines';

export const levelSixReactions = {
  'level-06/start': { text: '来了，我先看看桌上有什么。', state: 'work' },
  'level-06/log-read': { text: '第一份摆上桌了。后面还有十二份。', state: 'work' },
  'level-06/second-run': { text: '那一份没再翻，可它还摆在桌上呢。', state: 'work' },
  'level-06/read-on': { text: '还有十二份……我一份一份读，您看着桌子。', state: 'work' },
  'level-06/overflow': { text: '站长，放不下了！这趟我先停下。', state: 'full' },
  'level-06/compacting': { text: '我把这些写成一页便签。原信您那边都还留着。', state: 'tidy' },
  'level-06/compacted': { text: '桌子空了。细节得再借一遍资料。', state: 'happy' },
  'level-06/short-summary': { text: '好短！……我是不是忘了谁的嘱咐？……我读到哪儿了？', state: 'confused' },
  'level-06/reread': { text: '又借了一遍。上次要是多记一句就好了。', state: 'work' },
  'level-06/watching': { text: '每回都等您喊我收桌子，太慢了。读到一半没人喊，我又得停。', state: 'confused' },
  'level-06/auto-compact': { text: '快满了，我先收一下桌子，马上接着读。', state: 'tidy' },
  'level-06/auto-compacted': { text: '收好了。便签上写着读到第几份，我接着来。', state: 'work' },
  'level-06/compact-failed': { text: '便签没写成。桌上的东西我没动。', state: 'confused' },
  'level-06/rejected': { text: '公告退回来了，我看看是哪条。', state: 'confused' },
  'level-06/passed': { text: '贴出去了。都记着呢，一条没落。', state: 'happy' },
} satisfies Record<string, Reaction>;

export const levelSixScenes = {
  'level-06/opening': {
    title: '第六关 · 暴雨夜', done: '开始干活',
    steps: [
      { kind: 'say', text: '站长，早……不对，我一夜没睡。' },
      { kind: 'say', text: '昨晚暴雨，线路断了。客人的信堆了一大摞，都在您那边。' },
      { kind: 'choose', options: [
        { text: '先别急，有多少？', reply: '日志、来信、线路记录，拆开了一共十三份，一份接着一份。' },
        { text: '你还好吗？', reply: '还行，就是桌子不太行。' },
      ] },
      { kind: 'say', text: '您念给我的，都摆在我这边的桌上。' },
      { kind: 'say', text: '桌子就这么大，读一份摆一份，摆满了就放不下新的。' },
      { kind: 'say', text: '今天得写一份公告，跟大家说清楚。' },
      { kind: 'say', text: '您提的要求我都记着。……只要还在桌上。' },
    ],
  },
  'level-06/closing': {
    title: '客人的感谢信', done: '收好信',
    steps: [
      { kind: 'letter', lines: ['站长：', '公告看到了，写得明白。谢谢没写我的名字。', '那晚我就是睡不着，多看了一眼窗外。'], signature: '一位客人' },
      { kind: 'say', text: '下次下雨，我先把桌子收好。' },
    ],
  },
} satisfies Record<string, Scene>;
