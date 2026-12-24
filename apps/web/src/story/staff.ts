import { createContext, createElement, useContext, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { DEFAULT_STAFF, employeeFor, isStaffId } from './employees';
import type { Employee, StaffChoice } from './employees';

/** 名字最多几个字符。 */
export const NAME_LIMIT = 12;
/** 去掉首尾空格和换行，超出的截掉。全是空格就等于没填。 */
export const cleanName = (text: string): string => [...text.replace(/\s+/g, ' ').trim()].slice(0, NAME_LIMIT).join('').trim();

/** 选了哪位员工、叫什么。各关共用，存在这个浏览器里；存不了就只在这次打开期间记得。 */
export interface StaffStore { get(): StaffChoice | null; set(choice: StaffChoice): void; subscribe(listener: () => void): () => void }

function parse(raw: string | null): StaffChoice | null {
  try {
    const value: unknown = JSON.parse(raw ?? 'null');
    if (!value || typeof value !== 'object') return null;
    const { id, name } = value as { id?: unknown; name?: unknown };
    return isStaffId(id) ? { id, name: typeof name === 'string' ? cleanName(name) : '' } : null;
  } catch { return null; }
}

/** 演示要和学习者的选择分开，传它自己的存储名字。 */
export function createStaffStore(storageKey = 'agent-learning-staff'): StaffStore {
  const listeners = new Set<() => void>();
  let raw: string | null = null, value: StaffChoice | null = null, unsaved = false;
  return {
    get() {
      if (unsaved) return value;
      let stored: string | null = null;
      try { stored = globalThis.localStorage.getItem(storageKey); } catch { /* 读不到就当没选过。 */ }
      // 内容没变就还是同一个对象，React 靠这个判断要不要重画。
      if (stored !== raw) { raw = stored; value = parse(stored); }
      return value;
    },
    set(choice) {
      value = { id: choice.id, name: cleanName(choice.name) }; raw = JSON.stringify(value);
      try { globalThis.localStorage.setItem(storageKey, raw); unsaved = false; } catch { unsaved = true; }
      for (const listener of listeners) listener();
    },
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}

const StaffContext = createContext<StaffStore>(createStaffStore());
export function StaffProvider({ store, children }: { store: StaffStore; children: ReactNode }) { return createElement(StaffContext.Provider, { value: store }, children); }
export const useStaffStore = (): StaffStore => useContext(StaffContext);
/** 学习者选的那位。还没选过是 null。 */
export function useStaff(): StaffChoice | null { const store = useStaffStore(); return useSyncExternalStore(store.subscribe, store.get); }
/** 现在在岗的是谁。`vacant` 给第一关用：还没选过就是没有人；别的关先由第一位顶上。 */
export function useEmployee(vacant: boolean): Employee { const choice = useStaff(); return employeeFor(choice ?? (vacant ? null : DEFAULT_STAFF)); }
/** 现在在岗的叫什么。还没选过就是第一位的名字。演示写工牌时用。 */
export const staffName = (store: StaffStore): string => employeeFor(store.get() ?? DEFAULT_STAFF).name;
