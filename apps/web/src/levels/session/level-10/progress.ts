// 第十关：员工该说哪句话。只照运行记录说她收到了什么、帮手交回了什么、合并怎样了（细案第十一节）。只读状态，不改任何东西。
import type { RunReport } from '@agent-learning/contracts';
import type { ReactionKey } from '../../../story';
import type { SessionProgress } from '../page';
import { overflowed } from './records';

/** 每个任务开始、收尾说的话。任务从 1 数，导入也算；任务 5 的收尾是评测通过那句。 */
const START: readonly ReactionKey[] = ['level-10/intro-start', 'level-10/hire-start', 'level-10/together-start', 'level-10/failed-start', 'level-10/split-start', 'level-10/delivery-start'];
const DONE: readonly (ReactionKey | null)[] = ['level-10/intro-done', 'level-10/hire-done', 'level-10/together-done', 'level-10/failed-done', 'level-10/split-done', null];

/** 这次运行里值得说的事：上下文放不下停下、两个帮手的改动合不上、有帮手没办成。 */
function noted(report: RunReport | null): ReactionKey | null {
  if (!report) return null;
  if (overflowed(report)) return 'level-10/overflow';
  const helpers = report.helpers ?? [];
  if (helpers.some(run => run.copy?.merge === 'conflict')) return 'level-10/conflict';
  if (helpers.some(run => run.status === 'failed')) return 'level-10/helper-failed';
  return null;
}

/** 员工的反应：评测结果、帮手停在询问、任务做完，再看这次运行里值得说的事，都没有就说这个任务开始的那句。 */
export function reaction(progress: SessionProgress): ReactionKey | null {
  const { report, asking, guide, round, archive, state } = progress, { run } = state;
  if (report) return report.status === 'passed' ? 'level-10/passed' : null;
  if (asking) return 'level-10/helper-asking';
  const index = Math.min(Math.max(guide ? guide.task - 1 : round, 0), START.length - 1);
  const mine = run && archive && run.connection.agentSessionId === archive.session.agentSessionId ? run : null;
  // 跑完、存好以后才有这次运行的报告；正在跑的时候还没有。
  const said = mine && archive ? noted(archive.reports.find(item => item.runId === mine.connection.runId) ?? null) : null;
  if (mine && ['starting', 'running', 'stopping'].includes(mine.status)) return said ?? START[index]!;
  if (guide?.complete) return DONE[index] ?? null;
  return said ?? START[index]!;
}
