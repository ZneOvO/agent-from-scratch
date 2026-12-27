import { useState } from 'react';

/** 哪些逐栏介绍看过了，记在这个浏览器里。存不下时这次打开期间仍然记得，下次会再出一遍。 */
export const COACH_SEEN_KEY = 'agent-learning-coach-seen', DEMO_COACH_SEEN_KEY = 'agent-learning-demo-coach-seen';
/** 浏览器不让存的时候，只在这次打开期间记得。 */
const unsaved = new Set<string>();
const stored = (key: string): string[] => {
  try { const value: unknown = JSON.parse(globalThis.localStorage.getItem(key) ?? '[]'); return Array.isArray(value) ? value.filter(item => typeof item === 'string') : []; } catch { return []; }
};
const has = (key: string, name: string) => unsaved.has(`${key}/${name}`) || stored(key).includes(name);
/** 正式模式里看过，演示不再出。反过来不算：演示里那几栏是填好、锁着的，回来真要填时还得讲一次。 */
export const coachSeen = (name: string, demo: boolean): boolean => has(COACH_SEEN_KEY, name) || demo && has(DEMO_COACH_SEEN_KEY, name);
export function markCoachSeen(name: string, demo: boolean): void {
  const key = demo ? DEMO_COACH_SEEN_KEY : COACH_SEEN_KEY;
  try { globalThis.localStorage.setItem(key, JSON.stringify([...new Set([...stored(key), name])])); } catch { unsaved.add(`${key}/${name}`); }
}

/** 点过画布工具条上的“整理”。演示和正式模式记在同一份里；第三关提它的那一回看这个（level-03.ts）。 */
export const ARRANGE_USED = 'arrange';

/** 一段逐栏介绍开没开、讲到第几栏。`offer` 是该自动出的时候叫它，看过就不出；`replay` 是学习者点了“逐栏介绍”。 */
export function useCoachTour(name: string, demo: boolean) {
  const [state, setState] = useState<{ at: number; asked: boolean } | null>(null);
  return {
    at: state?.at ?? null,
    /** 学习者自己点开的。 */
    asked: state?.asked ?? false,
    offer: () => { if (!coachSeen(name, demo)) setState(old => old ?? { at: 0, asked: false }); },
    replay: () => setState({ at: 0, asked: true }),
    go: (at: number) => setState(old => old && { ...old, at }),
    /** 看完、不看了，或者事情已经做成，都算看过。没开着就什么也不做。 */
    finish: () => { if (state) { markCoachSeen(name, demo); setState(null); } },
  };
}
