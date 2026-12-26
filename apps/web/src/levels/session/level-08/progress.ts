// 第八关：看现在做到哪了，给出下一步，和员工该说哪句话。只读状态，不改任何东西。
import { MEMORY_ERROR } from '@agent-learning/contracts';
import type { MemoryTool, SessionArchive } from '@agent-learning/contracts';
import { completedRuns } from '../../../../../../packages/levels/src/session-level';
import { MEMORY_INPUTS, MEMORY_PROMPT, memoryCalls, memoryToolReady, memoryToolsOfRound, notesOfRun } from '../../../../../../packages/levels/src/memory-level';
import { modelRequests, onlyRun } from '../../../../../../packages/levels/src/skills-level';
import { systemSteps } from '../../../../../../packages/levels/src/system-chain';
import type { ReactionKey } from '../../../story';
import type { SessionProgress } from '../page';

const usedInput = (archive: SessionArchive, runId: string, text: string) => archive.inputs.some(input => input.consumedByRunId === runId && input.text.trim() === text);
const completed = (archive: SessionArchive) => archive.reports.filter(report => report.status === 'completed');
/** 这个任务还没加进来的工具。 */
function missingTool(progress: SessionProgress): string | null {
  const { solution, round } = progress; if (!solution) return null;
  const missing = memoryToolsOfRound(round).filter((item: MemoryTool) => (round !== 4 || item !== 'remember') && !memoryToolReady(solution, item));
  return missing.length ? `到“接线”，双击“工具定义”，把 ${missing.join(' 和 ')} 加进来。` : null;
}

export function nextStep(progress: SessionProgress): string | null {
  const { round, archive, solution, archives = [] } = progress; if (!archive) return null;
  if (round === 1) {
    const told = archives.some(item => completedRuns(item).some(({ report }) => usedInput(item, report.runId, MEMORY_INPUTS.habits)));
    if (!told) return '到“会话”，用示例文字运行一次：把回信的习惯告诉员工。';
    const others = archives.filter(item => item.session.agentSessionId !== archive.session.agentSessionId && completed(item).length);
    if (completed(archive).length && !others.length) return '新建一个会话，用新的示例文字让员工回信。';
    return '看下面的表：第二个对话的请求里，有没有站长的习惯。';
  }
  const tool = missingTool(progress); if (tool) return tool;
  if (round === 2) return completed(archive).some(report => memoryCalls(archive, report.runId).some(call => call.tool === 'remember' && call.outcome === 'added')) ? '到“记忆”页，看每条的来源是不是站长的原话。' : archive.reports.length ? '新建一个会话，用示例文字再运行一次。' : '到“会话”，用示例文字运行一次。';
  if (round === 3) {
    if (solution && !systemSteps(solution.agents[0]!.flow).notes) return '到“接线”，进到“上下文组装”里，把记下的也递给她，和系统提示、目录放在一起。';
    return completed(archive).some(report => notesOfRun(archive, report.runId).length) ? '看“上下文”里的“站长的习惯”：第一次叫她就带着。' : archive.reports.length ? '新建一个会话，用示例文字再运行一次。' : '到“会话”，用示例文字运行一次。';
  }
  const changed = archives.some(item => completedRuns(item).some(({ report }) => usedInput(item, report.runId, MEMORY_INPUTS.change)));
  if (!changed && !archive.reports.length) return '用示例文字运行一次，把站长改的两条改好。也可以到“记忆”页自己改。';
  if (archive.reports.length && !archive.reports.some(report => onlyRun(archive, report.runId) && usedInput(archive, report.runId, MEMORY_PROMPT))) return '新建一个会话，用给定的原文给李阿姨回信。';
  return '到“会话”点“示例文字”，一个字都不改，点“开始运行”。';
}

/** 员工的反应：看最近发生的一件事。没有值得说的就不说。 */
export function reaction(progress: SessionProgress): ReactionKey | null {
  const { round, archive, state, report, solution } = progress, { run } = state;
  if (report) return report.status === 'passed' ? 'level-08/passed' : 'level-08/rejected';
  if (!run || !archive || run.connection.agentSessionId !== archive.session.agentSessionId) return null;
  const runId = run.connection.runId, calls = memoryCalls(archive, runId), last = calls.at(-1);
  if (['starting', 'running', 'stopping'].includes(run.status)) {
    if (last && !last.ok) return last.code === MEMORY_ERROR.credential ? 'level-08/credential' : last.code === MEMORY_ERROR.notQuoted ? 'level-08/not-quoted' : null;
    if (last?.outcome === 'duplicate') return 'level-08/duplicate';
    if (last?.outcome === 'added') return 'level-08/remembered';
    if (last?.outcome === 'revised') return 'level-08/revised';
    if (last?.outcome === 'forgotten') return 'level-08/forgotten';
    // 任务 3 接上“长期记忆”以前，没有小本子可念。
    const book = !solution || systemSteps(solution.agents[0]!.flow).notes;
    if (modelRequests(archive, runId).length) {
      if (notesOfRun(archive, runId).length) return 'level-08/notes-sent';
      if (solution && book) return 'level-08/empty-book';
    }
    return book ? 'level-08/start' : 'level-08/no-book';
  }
  if (run.status !== 'completed') return null;
  if (round === 1 && usedInput(archive, runId, MEMORY_INPUTS.glove) && !notesOfRun(archive, runId).length) return 'level-08/no-notes';
  if (last?.outcome === 'revised') return 'level-08/revised';
  if (last?.outcome === 'forgotten') return 'level-08/forgotten';
  if (last?.outcome === 'added') return 'level-08/remembered';
  return notesOfRun(archive, runId).length ? 'level-08/finished' : null;
}
