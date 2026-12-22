// 全部公用台词的登记处。组件只认这里的键，不收文字：模型的回复没有办法从组件里说出来。
import type { Employee, EmployeeState } from './employees';
import { commonReactions } from './common';
import { levelOneReactions, levelOneScenes } from './level-01';
import { levelTwoReactions, levelTwoScenes } from './level-02';
import { levelThreeReactions, levelThreeScenes } from './level-03';
import { levelFourReactions, levelFourScenes } from './level-04';
import { levelFiveReactions, levelFiveScenes } from './level-05';
import { levelSixReactions, levelSixScenes } from './level-06';
import { levelSevenReactions, levelSevenScenes } from './level-07';
import { levelEightReactions, levelEightScenes } from './level-08';
import { levelNineReactions, levelNineScenes } from './level-09';
import { levelTenReactions, levelTenScenes } from './level-10';
import { levelElevenReactions, levelElevenScenes } from './level-11';

/** 干活时的反应：一句话，和说这句话时的样子。 */
export interface Reaction { text: string; state: EmployeeState }
interface Option { text: string; reply: string }
export type Step =
  | { kind: 'say'; text: string }
  /** 站长回话。最多两个选项，只影响紧接着的那一句。 */
  | { kind: 'choose'; options: readonly [Option] | readonly [Option, Option] }
  | { kind: 'letter'; lines: readonly string[]; signature: string };
/** 一段剧情。`done` 是最后一页的按钮文字。分页由对话框管（pages.ts）。 */
export interface Scene { title: string; done: string; steps: readonly Step[] }

const REACTIONS = { ...commonReactions, ...levelOneReactions, ...levelTwoReactions, ...levelThreeReactions, ...levelFourReactions, ...levelFiveReactions, ...levelSixReactions, ...levelSevenReactions, ...levelEightReactions, ...levelNineReactions, ...levelTenReactions, ...levelElevenReactions };
const SCENES = { ...levelOneScenes, ...levelTwoScenes, ...levelThreeScenes, ...levelFourScenes, ...levelFiveScenes, ...levelSixScenes, ...levelSevenScenes, ...levelEightScenes, ...levelNineScenes, ...levelTenScenes, ...levelElevenScenes };
/** 自我介绍的内容跟着员工走，所以不在 SCENES 里。 */
const INTRO = 'employee/intro';

export type ReactionKey = keyof typeof REACTIONS;
export type SceneKey = keyof typeof SCENES | typeof INTRO;
export const REACTION_KEYS = Object.keys(REACTIONS) as ReactionKey[];
export const SCENE_KEYS = [...Object.keys(SCENES), INTRO] as SceneKey[];

const han = /\p{Script=Han}/u, latin = /[a-z\d]/i;
/** 台词里的 `{员工}` 换成她的名字。汉字和英文名字挨着时空一格，和界面其他地方一样。 */
const named = (text: string, { name }: Employee) => text.replaceAll('{员工}', (mark, at: number) => {
  const before = han.test(text[at - 1] ?? '') && latin.test(name[0] ?? ''), after = han.test(text[at + mark.length] ?? '') && latin.test(name.at(-1) ?? '');
  return `${before ? ' ' : ''}${name}${after ? ' ' : ''}`;
});

/** 键不在登记处时返回 null，不把传进来的东西当台词念。 */
export function reactionFor(key: ReactionKey, employee: Employee): Reaction | null {
  if (!Object.hasOwn(REACTIONS, key)) return null;
  return { ...REACTIONS[key], text: named(REACTIONS[key].text, employee) };
}

export function sceneFor(key: SceneKey, employee: Employee): Scene {
  const scene: Scene = key === INTRO
    ? { title: '认识一下{员工}', done: '开工', steps: employee.intro.map(text => ({ kind: 'say', text })) }
    : SCENES[key];
  const fill = (text: string) => named(text, employee);
  return {
    title: fill(scene.title), done: scene.done,
    steps: scene.steps.map((step): Step => {
      if (step.kind === 'say') return { ...step, text: fill(step.text) };
      if (step.kind === 'letter') return { ...step, lines: step.lines.map(fill) };
      const [first, second] = step.options, option = (item: Option) => ({ text: fill(item.text), reply: fill(item.reply) });
      return { kind: 'choose', options: second ? [option(first), option(second)] : [option(first)] };
    }),
  };
}

/** 随机挑一句闲聊，不和上一句重样。没有闲聊时返回 null。 */
export function chatFor(employee: Employee, previous: string | null, random: () => number = Math.random): string | null {
  const all = employee.chats.map(text => named(text, employee)), fresh = all.filter(text => text !== previous);
  const pool = fresh.length ? fresh : all;
  return pool[Math.floor(random() * pool.length)] ?? null;
}
