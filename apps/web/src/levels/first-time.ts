// 第一次进一关时自己放出来的几样：剧情的开场和收尾、新组件和新模块的介绍、讲概念的卡片。看过没有都记在浏览器里。
// 重走一关，把这一关头一回讲的那几样记成没看过；前面的关讲过的不动，不会又弹一遍。
import { CANVAS_LEVEL_IDS } from '../../../../packages/levels/src/canvas-tasks';
import { DEMO_STORY_SEEN_KEY, STORY_SEEN_KEY } from '../story/seen';
import { COACH_SEEN_KEY } from '../ui/coach-tour';
import { CANVAS_SCENES } from '../workspace/canvas-story';
import type { CanvasStoryLevel } from '../workspace/canvas-story';
import { guidedLevel } from './canvas';
import { COMPONENTS_MET_KEY, introPage } from './guide/component-intros';
import { MODULES_MET_KEY } from './guide/module-intros';
import { moduleHelp } from './guide/module-steps';
import { sessionGuidedLevel } from './session/levels';
import { SESSION_PAGES, getSessionPage } from './session/pages';

interface Taught { readonly components: readonly string[]; readonly modules: readonly string[]; readonly cards: readonly string[] }
const LEVEL_IDS: readonly string[] = [...CANVAS_LEVEL_IDS, ...SESSION_PAGES.map(page => page.definition.level.id)];
/** 这一关的任务里讲到的，前面的关讲过的也在。 */
function mentioned(levelId: string): Taught {
  const canvas = guidedLevel(levelId), session = sessionGuidedLevel(levelId);
  const components = canvas ? canvas.tasks.flatMap(task => [...task.meet ?? task.fresh, ...task.steps.flatMap(step => step.meet ?? [])]) : session?.tasks.flatMap(task => task.opens) ?? [];
  const modules = [...canvas?.tasks ?? [], ...session?.tasks ?? []].flatMap(task => task.steps.flatMap(step => moduleHelp(step.help)?.module ?? []));
  const cards = canvas?.tasks.flatMap(task => task.steps.flatMap(step => step.card ? [`card-${step.card}`] : [])) ?? [];
  return { components: components.map(introPage), modules, cards: levelId === CANVAS_LEVEL_IDS[0] ? ['card-agent', ...cards] : cards };
}
/** 这一关头一回讲的。 */
export function taughtFirst(levelId: string): Taught {
  const earlier = LEVEL_IDS.slice(0, Math.max(0, LEVEL_IDS.indexOf(levelId))).map(mentioned), now = mentioned(levelId);
  const first = (part: keyof Taught) => [...new Set(now[part])].filter(name => !earlier.some(level => level[part].includes(name)));
  return { components: first('components'), modules: first('modules'), cards: first('cards') };
}
function forget(storageKey: string, names: readonly string[]): void {
  if (!names.length) return;
  try {
    const seen: unknown = JSON.parse(globalThis.localStorage.getItem(storageKey) ?? '[]');
    if (Array.isArray(seen)) globalThis.localStorage.setItem(storageKey, JSON.stringify(seen.filter(name => !names.includes(name as string))));
  } catch { /* 改不了就当看过，不耽误重走。 */ }
}
/** 重走这一关：该放的剧情和介绍，走到那里再放一遍。开场演示和正式模式记在一起，收尾各记各的（story/LevelScenes.tsx）：在演示里重走，不能让正式那边又放一遍感谢信。 */
export function forgetFirstTime(levelId: string, demo: boolean): void {
  const index = CANVAS_LEVEL_IDS.findIndex(id => id === levelId), scenes = index < 0 ? getSessionPage(levelId)?.story : CANVAS_SCENES[index + 1 as CanvasStoryLevel], { components, modules, cards } = taughtFirst(levelId);
  if (scenes) { forget(STORY_SEEN_KEY, [scenes.opening]); forget(demo ? DEMO_STORY_SEEN_KEY : STORY_SEEN_KEY, [scenes.closing]); }
  forget(COMPONENTS_MET_KEY, components); forget(MODULES_MET_KEY, modules); forget(COACH_SEEN_KEY, cards);
}
