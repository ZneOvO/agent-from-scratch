/** “减少动态效果”有两个来源：系统设置，和页面里的勾选。任一个打开，动效就全部停掉。
 * 页面的勾选只在这个标签页里有效，刷新还在；写在 <html> 上，样式直接读它。
 * 不依赖 React：首页也用它。 */
const key = 'agent-learning.reduce-motion';
const listeners = new Set<() => void>();
const system = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
function stored(): boolean | null {
  try { const value = globalThis.sessionStorage?.getItem(key); return value === '1' ? true : value === '0' ? false : null; } catch { return null; }
}
let choice = stored();
const apply = () => globalThis.document?.documentElement.toggleAttribute('data-reduce-motion', choice === true);
apply();

/** 页面里的勾选。null 是没动过，跟着系统设置。 */
export function setReduceMotion(value: boolean | null): void {
  choice = value;
  try { if (value === null) globalThis.sessionStorage?.removeItem(key); else globalThis.sessionStorage?.setItem(key, value ? '1' : '0'); } catch { /* 存不了就只在这次打开期间有效 */ }
  apply();
  for (const listener of listeners) listener();
}
export const reduceMotionChoice = (): boolean | null => choice;
export const motionReduced = (): boolean => choice === true || (system()?.matches ?? false);
/** 系统设置或者页面的勾选变了，就叫一声。返回的函数用来不再听。 */
export function watchReduceMotion(listener: () => void): () => void {
  const media = system();
  listeners.add(listener); media?.addEventListener('change', listener);
  return () => { listeners.delete(listener); media?.removeEventListener('change', listener); };
}
