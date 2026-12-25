import { useEffect, useRef } from 'react';
import type { ModuleKind } from '@agent-learning/contracts';
import { newMarks } from './module-steps';
import type { ModuleHelp, ModuleMark, ModuleSight } from './module-steps';

export interface ModuleMarksInput {
  /** 哪一关哪个任务。换了就从头记。 */
  readonly task: string;
  /** 这个任务每一步的模块动作，不是模块步骤的是 undefined。 */
  readonly steps: readonly (ModuleHelp | undefined)[];
  readonly sight: ModuleSight;
  /** 现在在哪个模块里，在外面是 null。 */
  readonly inside: ModuleKind | null;
  /** 画布第几次打开。画布关存不进去时，整份换回原来的，画布也重新打开一次；会话关不会，不用给。 */
  readonly opened?: number;
  /** 把这几样加进这个任务的进度里。 */
  save(marks: readonly ModuleMark[]): void;
}
type Marks = ReadonlySet<ModuleMark>;
interface Last { readonly task: string; readonly opened: number; readonly inside: ModuleKind | null; /** 还没看见存进去的。 */ readonly waiting: Marks; /** 这次打开以后交去存过的。 */ readonly given: Marks; /** 存不进去的。 */ readonly refused: Marks }
const fresh = (task: string, opened: number): Last => ({ task, opened, inside: null, waiting: new Set(), given: new Set(), refused: new Set() });
/** 收成过、进去过、出来过：发生的时候记进进度，拆开了、出来了以后引导还认。
 * 同一时刻别处也在存进度，这一次可能被盖掉，所以没看见存进去就接着存。
 * 画布重新打开了，交去存的又没了，是浏览器存不进去：再存还是一样，画布会一遍遍重开。这几样先不存，等他再做一遍。 */
export function useModuleMarks({ task, steps, sight, inside: heard, opened = 0, save }: ModuleMarksInput): void {
  const last = useRef<Last>(fresh('', 0));
  useEffect(() => {
    const before = last.current.task === task ? last.current : fresh(task, opened), again = before.opened !== opened;
    // 画布刚重新打开，人在外面。它来说这一声要晚一步，这时听到的还是上一张画布的。
    const inside = again ? null : heard, { waiting, given } = again ? fresh(task, opened) : before;
    const due = newMarks(steps, sight, inside, again ? null : before.inside);
    const refused = new Set([...before.refused, ...(again ? before.given : [])].filter(mark => due.includes(mark)));
    const marks = [...new Set([...waiting, ...due])].filter(mark => !sight.marks.includes(mark) && !refused.has(mark));
    last.current = { task, opened, inside, waiting: new Set(marks), given: new Set([...given, ...marks]), refused };
    if (marks.length) save(marks);
  });
}
