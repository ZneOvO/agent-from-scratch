// 问题清单：员工出了什么事，用她的口气写在引导顶上。哪个任务解决了哪条，做完就划掉；只补了一半的不划，下面注一句还差什么。
// 画布关和会话关都用。这里只有规则，不画界面。怎么带的见 docs/plans/browser-only/levels-02-04-redesign-spec.md 第二节。

export interface GuideProblem {
  readonly id: string;
  /** 用员工的口气写症状，不写组件名。例如“她不知道自己是谁、在哪上班”。 */
  readonly text: string;
  /**
   * 什么时候出现。`after: n`：第 n 个任务做完或者跳过以后，0 是一开始就在。
   * `task` 加 `step`：第几个任务里这一步做到以后，做中途冒出来的问题用它。
   * 任务从 1 数，导入也算一个任务。
   */
  readonly appears: { readonly after: number } | { readonly task: number; readonly step: string };
  /** 做完第几个任务就划掉。不写就是这一关划不掉。 */
  readonly solvedBy?: number;
  /** 还没划掉时，做完第几个任务以后下面注一句还差什么。有几句就看最后一句做到的。 */
  readonly notes?: readonly { readonly after: number; readonly text: string }[];
  /** 留给下一关的：灰着显示，下面注这句，例如“第四关再说”。 */
  readonly later?: string;
}

export interface ProblemState {
  readonly problem: GuideProblem;
  /** 第几条，从 1 数。按清单里的顺序，出不出现都不变。 */
  readonly number: number;
  readonly state: 'open' | 'solved' | 'later';
  readonly note: string | null;
}

/** 学习者走到哪了：第几个任务、这个任务的步骤都做到了没有、做到了哪几步。 */
export interface ProblemProgress { readonly task: number; readonly done: boolean; readonly ticked: ReadonlySet<string> }

/** 现在清单上该有哪几条、各是什么样子。还没出现的不在里面。 */
export function problemStates(problems: readonly GuideProblem[], at: ProblemProgress): ProblemState[] {
  const finished = (task: number) => at.task > task || at.task === task && at.done;
  const shown = ({ appears }: GuideProblem) => 'after' in appears ? appears.after === 0 || finished(appears.after) : at.task > appears.task || at.task === appears.task && at.ticked.has(appears.step);
  return problems.flatMap((problem, index) => {
    if (!shown(problem)) return [];
    const solved = problem.solvedBy !== undefined && finished(problem.solvedBy);
    const note = solved ? null : problem.notes?.filter(item => finished(item.after)).at(-1)?.text ?? problem.later ?? null;
    return [{ problem, number: index + 1, state: solved ? 'solved' : problem.later ? 'later' : 'open', note }];
  });
}

/** ①②③…，清单上的编号。 */
export const circled = (number: number): string => number >= 1 && number <= 20 ? String.fromCodePoint(0x245f + number) : `(${number})`;
