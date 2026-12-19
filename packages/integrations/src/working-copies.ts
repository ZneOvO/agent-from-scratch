// 改程序的帮手的工作副本（第十关，细案第七节）。钥匙里有项目工具的帮手，派活那一刻从她这边的项目拷一份；
// 帮手的读、改、跑测试都在副本里，她这边的项目不动。办完交回时一个文件一个文件三方合并：
// 底是派活那一刻的项目，一边是她这边现在的项目，一边是帮手的副本。一处合不上，这个帮手的改动一处也不合。
// 合并一个接一个做；写进去用 ProjectAccess.merge，读、核对、写在一个事务里，中途她又改了就重算一次。
import { applyProjectChange, PROJECT_ERROR } from '@agent-learning/contracts';
import type { HelperCopyChange, HelperCopyConflict, HelperCopyOutcome, HelperWorkspaces, ProjectAccess, ProjectFiles } from '@agent-learning/contracts';
import { fault } from './errors';
import { lineCount, mergeText, splitLines } from './merge-text';

export interface WorkingCopies extends HelperWorkspaces {
  /** 这个帮手（或她）的项目工具读改哪一份：有副本就是副本，没有就是她这边的项目。 */
  projectFor(agentId: string): ProjectAccess;
}
interface Copy { base: ProjectFiles; files: ProjectFiles }
/** 中途她又改了、重算几次还合不上就不合了。 */
const MERGE_ATTEMPTS = 3;

/** 副本里改了的那几行（副本里的行号）。只删了几行时是删掉的位置那一行。 */
export function changedLines(before: string, after: string): [number, number] {
  const a = splitLines(before), b = splitLines(after);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length, endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
  const first = Math.min(start + 1, Math.max(1, b.length));
  return [first, Math.max(first, endB)];
}
/** 副本和派活那一刻比，改了哪些文件，按路径排好。 */
export function copyChanges(base: ProjectFiles, files: ProjectFiles): HelperCopyChange[] {
  return [...new Set([...Object.keys(base), ...Object.keys(files)])].sort().flatMap(path => {
    const before = base[path] ?? null, after = files[path] ?? null;
    if (before === after) return [];
    return [{ path, before, after, lines: before !== null && after !== null ? changedLines(before, after) : null }];
  });
}
/** 合并的打算：要写进去的文件（每个连同她这边现在的样子，写的时候核对），合不上的地方。 */
export function planMerge(changes: readonly HelperCopyChange[], current: ProjectFiles): { expected: Record<string, string | null>; files: Record<string, string | null>; conflicts: HelperCopyConflict[] } {
  const expected: Record<string, string | null> = {}, files: Record<string, string | null> = {}, conflicts: HelperCopyConflict[] = [];
  for (const { path, before, after } of changes) {
    const ours = current[path] ?? null;
    if (ours === after) continue;
    if (ours === before) { expected[path] = ours; files[path] = after; continue; }
    if (before !== null && ours !== null && after !== null) {
      const merged = mergeText(before, ours, after);
      if (merged.ok) { expected[path] = ours; files[path] = merged.text; } else conflicts.push(...merged.conflicts.map(item => ({ path, ...item })));
      continue;
    }
    // 一边删了文件、另一边改了它：整个文件算一处冲突。
    conflicts.push({ path, lines: ours === null ? null : [1, lineCount(ours)], ours, theirs: after });
  }
  return { expected, files, conflicts };
}

export function createWorkingCopies(project: ProjectAccess): WorkingCopies {
  const copies = new Map<string, Copy>();
  let line: Promise<unknown> = Promise.resolve();
  const oneAtATime = <T>(work: () => Promise<T>): Promise<T> => { const next = line.then(work, work); line = next.catch(() => undefined); return next; };
  return {
    async open(agentId) {
      const files = await project.files();
      copies.set(agentId, { base: { ...files }, files: { ...files } });
    },
    projectFor(agentId) {
      const copy = copies.get(agentId);
      if (!copy) return project;
      return {
        files: async () => ({ ...copy.files }),
        apply: async change => { const next = applyProjectChange(copy.files, change); if (next.outcome.ok) copy.files = next.files; return next.outcome; },
        runTests: files => project.runTests(files),
      };
    },
    merge(agentId) {
      return oneAtATime(async (): Promise<HelperCopyOutcome> => {
        const copy = copies.get(agentId);
        if (!copy) return { merge: 'none', changes: [], conflicts: [] };
        const changes = copyChanges(copy.base, copy.files);
        try {
          if (!changes.length) return { merge: 'none', changes, conflicts: [] };
          if (!project.merge) throw fault(PROJECT_ERROR.unavailable, 'configuration', '这次运行的项目合并不了帮手的改动。', []);
          for (let attempt = 0; attempt < MERGE_ATTEMPTS; attempt++) {
            const plan = planMerge(changes, await project.files());
            if (plan.conflicts.length) return { merge: 'conflict', changes, conflicts: plan.conflicts };
            if (!Object.keys(plan.files).length) return { merge: 'merged', changes, conflicts: [] };
            let outcome;
            try { outcome = await project.merge({ expected: plan.expected, files: plan.files }); } catch { throw fault(PROJECT_ERROR.storage, 'environment', '没存上：浏览器拒绝了写入。', []); }
            if (outcome.ok) return { merge: 'merged', changes, conflicts: [] };
            if (outcome.issue.code !== PROJECT_ERROR.mergeStale) throw fault(outcome.issue.code, 'environment', outcome.issue.message, []);
          }
          throw fault(PROJECT_ERROR.mergeStale, 'environment', '合并时她那边一直在改，没合上。', []);
        } finally { copies.delete(agentId); }
      });
    },
    discard(agentId) {
      const copy = copies.get(agentId);
      if (!copy) return null;
      copies.delete(agentId);
      return { merge: 'discarded', changes: copyChanges(copy.base, copy.files), conflicts: [] };
    },
  };
}
