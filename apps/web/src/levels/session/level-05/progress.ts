// 第五关：员工该说哪句话。只读状态，不改任何东西。
import type { ReactionKey } from '../../../story';
import type { SessionProgress } from '../page';

/** 员工的反应：看最近发生的一件事。没有值得说的就不说。 */
export function reaction(progress: SessionProgress): ReactionKey | null {
  const { round, archive, wiringDone, state, report } = progress, { run } = state;
  if (report) return report.status === 'passed' ? 'level-05/passed' : 'level-05/rejected';
  if (!run || run.purpose || !archive || run.connection.agentSessionId !== archive.session.agentSessionId) return null;
  const runId = run.connection.runId, taken = archive.inputs.filter(input => input.consumedByRunId === runId);
  const groups = archive.history.groups, saved = groups.some(group => group.runId === runId), earlier = groups.some(group => group.runId !== runId);
  if (['starting', 'running', 'stopping'].includes(run.status)) {
    // 补充要等到真的带进某一次调用，才算生效。
    if (taken.some(input => input.kind === 'supplement' && input.effectiveCallId !== null)) return 'level-05/supplement';
    if (taken.some(input => input.kind === 'followUp')) return 'level-05/next-task';
    // “载入历史”第三轮才开放，接好线以后，之前存下的对话才会带进来。
    return earlier && (round > 3 || round === 3 && wiringDone) ? 'level-05/loaded' : 'level-05/start';
  }
  if (run.status === 'cancelled') return 'level-05/stopped';
  return run.status === 'completed' && saved ? 'level-05/saved' : null;
}
