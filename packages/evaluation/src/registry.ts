import type { Judge, JudgeRegistry } from '@agent-learning/contracts';

/** Rules belong to their versioned level packages, never to a levelId switch here. */
export function createJudgeRegistry(judges: Judge[]): JudgeRegistry {
  const entries = new Map<string, Judge>();
  for (const judge of judges) {
    const key = `${judge.id}@${judge.version}`;
    if (entries.has(key)) throw new Error(`Duplicate judge registration: ${key}`);
    entries.set(key, judge);
  }
  return { get: (id, version) => entries.get(`${id}@${version}`) };
}
