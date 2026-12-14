import { useSyncExternalStore } from 'react';

/** Ids, raw JSON and run plumbing are kept for testing and fault finding; learners do not see them by default.
 * The choice is a per-viewer convenience, so it lives in this browser's storage and falls back to off. */
const key = 'agent-learning.show-dev-info';
const listeners = new Set<() => void>();
function stored(): boolean {
  try { return globalThis.localStorage?.getItem(key) === '1'; } catch { return false; }
}
let current = stored();

export function showDevInfo(): boolean { return current; }
export function setShowDevInfo(value: boolean): void {
  current = value;
  try { if (value) globalThis.localStorage?.setItem(key, '1'); else globalThis.localStorage?.removeItem(key); } catch { /* storage may be blocked; the choice still holds for this page */ }
  for (const listener of listeners) listener();
}
function subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function useShowDevInfo(): boolean { return useSyncExternalStore(subscribe, showDevInfo, () => false); }
