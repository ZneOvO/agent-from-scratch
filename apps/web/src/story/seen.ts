import { useState } from 'react';
import { employeeFor } from './employees';
import { seenName } from './lines';
import type { SceneKey } from './lines';

/** 哪些剧情看过了。只是方便：存不下时这次打开期间仍然记得，下次会再放一遍。 */
export interface StorySeen { has(name: string): boolean; mark(name: string): void }

/** 演示要和学习者的记录分开，传它自己的存储名字。 */
export function createStorySeen(storageKey = 'agent-learning-story-seen'): StorySeen {
  const thisVisit = new Set<string>();
  const stored = (): string[] => {
    try { const value: unknown = JSON.parse(globalThis.localStorage.getItem(storageKey) ?? '[]'); return Array.isArray(value) ? value.filter(item => typeof item === 'string') : []; } catch { return []; }
  };
  return {
    has: name => thisVisit.has(name) || stored().includes(name),
    mark(name) {
      thisVisit.add(name);
      try { globalThis.localStorage.setItem(storageKey, JSON.stringify([...new Set([...stored(), name])])); } catch { /* 存不下也能接着用。 */ }
    },
  };
}

/** 一段剧情该不该开着：`ready` 以后没看过就自动打开；关掉（看完或跳过）就记成看过；`replay` 随时重看。 */
export function useScene(scene: SceneKey, { model, seen, ready = true }: { model: string | null; seen: StorySeen; ready?: boolean }) {
  const name = seenName(scene, employeeFor(model));
  const [chosen, setChosen] = useState<{ name: string; open: boolean } | null>(null);
  return {
    open: chosen?.name === name ? chosen.open : ready && !seen.has(name),
    replay: () => setChosen({ name, open: true }),
    close: () => { seen.mark(name); setChosen({ name, open: false }); },
  };
}
