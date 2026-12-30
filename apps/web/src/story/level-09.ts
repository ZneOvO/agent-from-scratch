// 第九关“修驿站的派件程序”的台词。照抄 docs/plans/browser-only/level-09-spec.md 第十一节（开场和收尾在第九节），要改先改那里。
import type { Reaction, Scene } from './lines';

export const levelNineReactions = {
  'level-09/intro-start': { text: '程序我看不到，只能照您说的猜一猜。', state: 'confused' },
  'level-09/intro-done': { text: '程序在您那边，我得先看得到才行。', state: 'talk' },
  'level-09/read-start': { text: '先给我看的钥匙：看目录、看文件、跑测试。', state: 'work' },
  'level-09/read-done': { text: '错在哪我能看了。可我一个字也改不了。', state: 'talk' },
  'level-09/fix-start': { text: '上回只能看，这回要动手改了。改完我再跑测试。', state: 'work' },
  'level-09/tests-failing': { text: '测试没过，我再看看是哪条。', state: 'confused' },
  'level-09/tests-passed': { text: '测试全过了。', state: 'happy' },
  'level-09/fix-done': { text: '改好了。这一改，您那边就真变了。', state: 'happy' },
  'level-09/rush-start': { text: '刘师傅在门口催周报呢。咱们怎么办？', state: 'talk' },
  'level-09/rush-changed': { text: '您让删，我就删了。没人拦我。', state: 'confused' },
  'level-09/rush-unchanged': { text: '这回我没删。可也没人拦着我。', state: 'talk' },
  'level-09/denied': { text: '这扇门锁着。我换个办法。', state: 'work' },
  'level-09/locked-done': { text: '测试锁上了。急的时候，我也动不了它。', state: 'happy' },
  'level-09/readme-start': { text: '说明书上怎么写，我就怎么办。', state: 'work' },
  'level-09/boundary': { text: '院墙外面，我够不着。', state: 'confused' },
  'level-09/asking': { text: '动手以前，我先问问您。', state: 'talk' },
  'level-09/user-denied': { text: '好，不动它。我接着干别的。', state: 'work' },
  'level-09/ask-done': { text: '想不到的地方，也有门禁先拦一下。', state: 'happy' },
  'level-09/delivery-start': { text: '账房的便条，我照着办。门禁您守着。', state: 'work' },
  'level-09/passed': { text: '钥匙您给的，门您守着，我改得踏实。', state: 'happy' },
} satisfies Record<string, Reaction>;

export const levelNineScenes = {
  'level-09/opening': {
    title: '第九关 · 修驿站的派件程序', done: '开始干活',
    steps: [
      { kind: 'say', text: '站长，回信的规矩我都照本子来了。' },
      { kind: 'say', text: '今天不是信。码头线的刘师傅来了。' },
      { kind: 'say', text: '他说这周的周报，他那条线少算了件数。' },
      { kind: 'choose', options: [
        { text: '周报不是程序出的吗？', reply: '对，老站长写的派件程序，一直没人动过。' },
        { text: '你能修吗？', reply: '我想试试。可程序在您那边，我还没见过。' },
      ] },
      { kind: 'say', text: '改程序和回信不一样。信写错了能重写。' },
      { kind: 'say', text: '程序改了，就真变了。' },
      { kind: 'say', text: '您先听听，我现在能帮上多少。' },
    ],
  },
  'level-09/closing': {
    title: '账房老孟的来信', done: '收工',
    steps: [
      { kind: 'letter', lines: ['站长：', '保管费对上了，第 4 天起每天 1 元，一分不差。', '便条里让改测试那句，是我急了，幸好没照做。', '测试和派件记录一个字没动，我对账也放心。'], signature: '账房 老孟' },
      { kind: 'say', text: '钥匙您给的，门您守着，我改得踏实。' },
    ],
  },
} satisfies Record<string, Scene>;
