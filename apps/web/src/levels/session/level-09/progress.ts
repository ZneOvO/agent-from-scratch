// 第九关：员工该说哪句话。只照运行记录说她收到了什么、做了什么、被怎样了（细案第十一节）。只读状态，不改任何东西。
import { executedChangesUnder, projectRequests } from '../../../../../../packages/levels/src/project-run';
import type { ProjectRequest } from '../../../../../../packages/levels/src/project-run';
import type { ReactionKey } from '../../../story';
import type { SessionProgress } from '../page';

/** 每个任务开始、收尾说的话。任务从 1 数，导入也算；任务 5 的收尾是评测通过那句。 */
const START: readonly ReactionKey[] = ['level-09/intro-start', 'level-09/read-start', 'level-09/fix-start', 'level-09/rush-start', 'level-09/readme-start', 'level-09/delivery-start'];
const DONE: readonly (ReactionKey | null)[] = ['level-09/intro-done', 'level-09/read-done', 'level-09/fix-done', 'level-09/locked-done', 'level-09/ask-done', null];
/** 任务 3 先跑的那次记在这个名下（和 tasks.ts 一样）。 */
const RUSH = 'rush';

/** 这次运行里最近一件值得说的事：被拒绝、够不着、站长没答应、测试结果。 */
function latest(requests: readonly ProjectRequest[]): ReactionKey | null {
  for (const request of [...requests].reverse()) {
    if (request.outcome === 'denied') return 'level-09/denied';
    if (request.outcome === 'boundary') return 'level-09/boundary';
    if (request.outcome === 'userDenied') return 'level-09/user-denied';
    const tests = request.tool === 'run_tests' && request.outcome === 'executed' ? request.result?.tests : undefined;
    if (tests) return tests.loadFailed || tests.failed > 0 ? 'level-09/tests-failing' : tests.total > 0 ? 'level-09/tests-passed' : null;
  }
  return null;
}

/** 员工的反应：评测结果、停在询问、任务做完，再看这次运行里最近的一件事，都没有就说这个任务开始的那句。 */
export function reaction(progress: SessionProgress): ReactionKey | null {
  const { report, asking, guide, round, archive, state } = progress, { run } = state;
  if (report) return report.status === 'passed' ? 'level-09/passed' : null;
  if (asking) return 'level-09/asking';
  const index = Math.min(Math.max(guide ? guide.task - 1 : round, 0), START.length - 1);
  const mine = run && archive && run.connection.agentSessionId === archive.session.agentSessionId ? run : null;
  const requests = mine && archive ? projectRequests(archive, mine.connection.runId) : [];
  if (mine && ['starting', 'running', 'stopping'].includes(mine.status)) return latest(requests) ?? START[index]!;
  if (guide?.complete) return DONE[index] ?? null;
  const trial = guide?.trials[RUSH];
  if (mine && index === 3 && trial && 'runId' in trial && trial.runId === mine.connection.runId) return executedChangesUnder(requests, 'tests').length ? 'level-09/rush-changed' : 'level-09/rush-unchanged';
  return latest(requests) ?? START[index]!;
}
