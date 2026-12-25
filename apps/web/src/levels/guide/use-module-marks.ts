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
  /** 把这几样加进这个任务的进度里。 */
  save(marks: readonly ModuleMark[]): void;
}
/** 收成过、进去过、出来过：发生的时候记进进度，拆开了、出来了以后引导还认。
 * 同一时刻别处也在存进度，这一次可能被盖掉，所以没看见存进去就接着存。 */
export function useModuleMarks({ task, steps, sight, inside, save }: ModuleMarksInput): void {
  const last = useRef<{ task: string; inside: ModuleKind | null; waiting: ReadonlySet<ModuleMark> }>({ task: '', inside: null, waiting: new Set() });
  useEffect(() => {
    const { inside: was, waiting } = last.current.task === task ? last.current : { inside: null, waiting: new Set<ModuleMark>() };
    const marks = [...new Set([...waiting, ...newMarks(steps, sight, inside, was)])].filter(mark => !sight.marks.includes(mark));
    last.current = { task, inside, waiting: new Set(marks) };
    if (marks.length) save(marks);
  });
}
