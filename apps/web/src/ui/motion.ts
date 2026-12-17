import { useCallback, useSyncExternalStore } from 'react';
import type { RefObject } from 'react';

/** “减少动态效果”有两个来源：系统设置，和页面里的勾选。任一个打开，动效就全部停掉。
 * 页面的勾选只在这个标签页里有效，刷新还在；写在 <html> 上，样式直接读它。 */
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
export const motionReduced = (): boolean => choice === true || (system()?.matches ?? false);

/** 脚本里的动画也用令牌的时长。减少动态效果时令牌是 0，自然就不动了。读不到（测试里没有样式）也当 0。 */
export function tokenMs(name: '--dur-fast' | '--dur' | '--dur-confirm'): number {
  const value = globalThis.document ? getComputedStyle(document.documentElement).getPropertyValue(name).trim() : '', amount = Number.parseFloat(value);
  return Number.isFinite(amount) ? value.endsWith('ms') ? amount : amount * 1000 : 0;
}

function subscribe(listener: () => void) {
  const media = system();
  listeners.add(listener); media?.addEventListener('change', listener);
  return () => { listeners.delete(listener); media?.removeEventListener('change', listener); };
}
export const useReduceMotionChoice = (): boolean | null => useSyncExternalStore(subscribe, () => choice, () => null);
export const useMotionReduced = (): boolean => useSyncExternalStore(subscribe, motionReduced, () => false);

/**
 * 退场动画。React 一卸下弹窗或面板，它就没了，来不及淡出。所以在它离开的那一刻留一个副本，
 * 放完动画就删。状态、焦点和点击都不等它：副本点不到，也不出现在读屏软件里。
 * 动画写在 ui.css 的 [data-leaving]。
 */
export function playExit(element: HTMLElement): void {
  if (motionReduced() || typeof element.getAnimations !== 'function' || !element.isConnected) return;
  const box = element.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const modal = element.matches('dialog');
  const copy = element.cloneNode(true) as HTMLElement;
  // 副本不能再是 <dialog open>：快捷键靠它判断有没有弹窗开着。
  const ghost = modal ? document.createElement('div') : copy;
  if (modal) { ghost.className = copy.className; ghost.setAttribute('open', ''); ghost.append(...copy.childNodes); }
  for (const item of [ghost, ...ghost.querySelectorAll<HTMLElement>('[id],[name]')]) { item.removeAttribute('id'); item.removeAttribute('name'); }
  for (const secret of ghost.querySelectorAll<HTMLInputElement>('input[type=password]')) secret.value = '';
  ghost.inert = true; ghost.setAttribute('aria-hidden', 'true');
  ghost.dataset.leaving = modal ? 'dialog' : 'panel';
  Object.assign(ghost.style, { position: 'fixed', inset: 'auto', left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`, margin: '0' });
  element.after(ghost);
  // 弹窗在最上层，副本也放到最上层，遮罩才能一起淡出。
  if (modal) { ghost.setAttribute('popover', 'manual'); ghost.showPopover?.(); }
  matchLook(element, ghost);
  void Promise.allSettled(ghost.getAnimations({ subtree: false }).map(animation => animation.finished)).then(() => ghost.remove());
}
/** 滚到哪、下拉框选了什么，cloneNode 都不带。补上，不然关掉时会跳一下。 */
function matchLook(from: HTMLElement, to: HTMLElement) {
  const copies = to.querySelectorAll('*');
  from.querySelectorAll('*').forEach((item, index) => {
    const twin = copies[index]!;
    if (item.scrollTop) twin.scrollTop = item.scrollTop;
    if (item instanceof HTMLSelectElement) (twin as HTMLSelectElement).selectedIndex = item.selectedIndex;
  });
}

/** 当 ref 用：元素被卸下时放退场动画。已经有 ref 的，传进来一起接上。 */
export function useExit<T extends HTMLElement>(ref?: RefObject<T | null>) {
  return useCallback((element: T | null) => {
    if (!element) return;
    if (ref) ref.current = element;
    return () => { playExit(element); if (ref) ref.current = null; };
  }, [ref]);
}
