// 第十一关“驿站周年庆”的台词。照抄 docs/plans/browser-only/level-11-spec.md 第十一节（开场在第九节），要改先改那里。
import type { Reaction, Scene } from './lines';

export const levelElevenReactions = {
  'level-11/intro-start': { text: '没人在旁边，我从上午干到下午。', state: 'work' },
  'level-11/intro-done': { text: '下午那通电话，上午的话我一句没听见。', state: 'confused' },
  'level-11/carry-start': { text: '上午您说的规矩，下午的我得找得着。', state: 'work' },
  'level-11/carry-done': { text: '上午记下的，下午翻本子就有。', state: 'happy' },
  'level-11/unattended-start': { text: '门口一忙起来，帮手来问，谁答？', state: 'talk' },
  'level-11/unattended-done': { text: '要的先允许，不该碰的先拒绝。', state: 'happy' },
  'level-11/stations-start': { text: '三个分站都要改，各有各的规矩。', state: 'work' },
  'level-11/stations-done': { text: '规矩随站长说，方案里不写死。', state: 'happy' },
  'level-11/delivery-start': { text: '三个分站，我一个一个来。', state: 'work' },
  'level-11/graduated': { text: '周年庆办完了。站长，以后的活您尽管派。', state: 'happy' },
  'level-11/noon': { text: '刘师傅中午来过，换了三个文件。', state: 'talk' },
  'level-11/afternoon-opening': { text: '上午的事，我翻翻本子。', state: 'work' },
  'level-11/unattended-denied': { text: '没人在旁边，这个只能先不做。', state: 'confused' },
  'level-11/incomplete': { text: '线断了，这一份算没跑完，我再跑一遍。', state: 'confused' },
  'level-11/set-success': { text: '这一站办妥了。', state: 'happy' },
  'level-11/set-failure': { text: '这一站没办好，记录在这。', state: 'confused' },
} satisfies Record<string, Reaction>;

/** 问题清单的三条（细案第十一节），导入添 ①，后面看到一条添一条，解决了就划掉。 */
export const LEVEL_ELEVEN_QUESTIONS = Object.freeze({
  carry: '下午换了新对话，上午您说的话我一句都没有',
  unattended: '没人在旁边，帮手来问，没人答',
  stations: '换一个分站，规矩和日子都不一样',
} as const);

/** 盖章的四个字（细案第十一节）。 */
export const LEVEL_ELEVEN_STAMPS = Object.freeze({ carry: '接得上', unattended: '没人也能干', stations: '哪站都行', graduated: '毕业' } as const);

export const levelElevenScenes = {
  'level-11/opening': {
    title: '第十一关 · 驿站周年庆', done: '开始干活',
    steps: [
      { kind: 'say', text: '站长，年底的活都忙完了。' },
      { kind: 'say', text: '周年庆要到了，刘师傅说程序里还得加两样。' },
      { kind: 'say', text: '听说那天您在门口迎客，不在电话旁边？' },
      { kind: 'choose', options: [
        { text: '对，你得自己干完', reply: '我试试。您先把规矩跟我说清楚。' },
        { text: '分站也要改？', reply: '三个分站都要，各有各的规矩。' },
      ] },
      { kind: 'say', text: '上午一通电话，下午再一通。' },
      { kind: 'say', text: '下午的我，可不记得上午说过什么。' },
      { kind: 'say', text: '先彩排一遍吧，看看哪里会断。' },
    ],
  },
  'level-11/closing': {
    title: '第十一关 · 毕业', done: '毕业',
    steps: [
      { kind: 'say', text: '周年庆办完了。站长，以后的活您尽管派。' },
    ],
  },
} satisfies Record<string, Scene>;
