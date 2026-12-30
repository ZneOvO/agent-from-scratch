// 第七关：看现在做到哪了，给出下一步，和员工该说哪句话。只读状态，不改任何东西。
import { ModelResponseSchema, READ_SKILL_TOOL, SKILL_READ_ERROR, ToolResultSchema } from '@agent-learning/contracts';
import type { SessionArchive } from '@agent-learning/contracts';
import { parseParcelsFaq, PARCELS_FAQ_PROMPT } from '../../../../../../packages/levels/src/parcels-faq';
import { modelRequests, onlyRun, readSkillReady, runCalls, skillListSize, skillsInContext } from '../../../../../../packages/levels/src/skills-level';
import { systemSteps } from '../../../../../../packages/levels/src/system-chain';
import type { ReactionKey } from '../../../story';
import type { SessionProgress } from '../page';

/** 一次运行里 read_skill 的每一次结果，按先后排。 */
export function skillReads(archive: SessionArchive, runId: string): { name: string; ok: boolean; code: string | null }[] {
  return runCalls(archive, runId, 'tool').flatMap(call => {
    const request: unknown = call.request && typeof call.request === 'object' ? Reflect.get(call.request, 'request') : undefined, fn = request && typeof request === 'object' ? (Reflect.get(request, 'request') as { function?: { name?: unknown; arguments?: unknown } } | undefined)?.function : undefined;
    if (fn?.name !== READ_SKILL_TOOL || typeof fn.arguments !== 'string') return [];
    let name: string; try { const value: unknown = JSON.parse(fn.arguments); name = typeof (value as { name?: unknown }).name === 'string' ? (value as { name: string }).name : ''; } catch { name = ''; }
    const result = ToolResultSchema.safeParse(call.response);
    return result.success ? [{ name, ok: result.data.status === 'success', code: result.data.status === 'error' ? result.data.error.code : null }] : [];
  });
}
/** 最近一次调用模型，模型是不是在要 read_skill。 */
function askingForSkill(archive: SessionArchive, runId: string): boolean {
  const last = runCalls(archive, runId, 'model').at(-1)?.response;
  const response = ModelResponseSchema.safeParse(last);
  return response.success && !!response.data.message.tool_calls?.some(call => call.function.name === READ_SKILL_TOOL);
}
const completed = (archive: SessionArchive) => archive.reports.filter(report => report.status === 'completed');
const listed = (archive: SessionArchive) => completed(archive).some(report => modelRequests(archive, report.runId).some(messages => skillListSize(messages) >= 2));

export function nextStep(progress: SessionProgress): string | null {
  const { round, archive, solution } = progress; if (!archive) return null;
  if (round === 1) {
    if (solution && !systemSteps(solution.agents[0]!.flow).list) return '到“Skill”加两份示例，再到“接线”，进到“上下文组装”里，把目录递给她，和系统提示放在一起。';
    return listed(archive) ? '看“上下文”里的清单，找找有没有正文。' : '到“会话”，用示例文字运行一次。';
  }
  if (round === 2) {
    if (solution && !readSkillReady(solution)) return '到“接线”，双击“工具定义”，写出 read_skill 的名称和用途。';
    return completed(archive).some(report => skillsInContext(archive, report.runId).length) ? '在“上下文”里翻到头一次，再一次一次往后看，找到正文从哪一次进来。' : '到“会话”，用示例文字运行一次。';
  }
  if (archive.reports.length && !archive.reports.some(report => onlyRun(archive, report.runId))) return '这个会话里已经有过运行。新建一个会话再做任务 3。';
  return '到“会话”点“示例文字”，一个字都不改，点“开始运行”。';
}

/** 员工的反应：看最近发生的一件事。没有值得说的就不说。 */
export function reaction(progress: SessionProgress): ReactionKey | null {
  const { round, archive, state, report, solution } = progress, { run } = state;
  if (report) return report.status === 'passed' ? 'level-07/passed' : 'level-07/rejected';
  if (!run || !archive || run.connection.agentSessionId !== archive.session.agentSessionId) return null;
  const runId = run.connection.runId, reads = skillReads(archive, runId), last = reads.at(-1);
  if (['starting', 'running', 'stopping'].includes(run.status)) {
    if (last && !last.ok && last.code === SKILL_READ_ERROR.notFound) return 'level-07/not-found';
    if (last?.ok && reads.filter(item => item.ok && item.name === last.name).length > 1) return 'level-07/read-again';
    if (askingForSkill(archive, runId)) return 'level-07/asking';
    if (last?.ok) return 'level-07/body-read';
    const fresh = archive.inputs.some(input => input.consumedByRunId === runId && input.text.trim() === PARCELS_FAQ_PROMPT) && onlyRun(archive, runId);
    // 目录还没递给她（导入、任务 1 接好以前），就不说“看看目录”。
    return round === 3 && fresh ? 'level-07/new-task' : solution && !systemSteps(solution.agents[0]!.flow).list ? 'level-07/no-list' : 'level-07/start';
  }
  if (run.status !== 'completed') return reads.some(item => !item.ok && item.code === SKILL_READ_ERROR.notFound) ? 'level-07/not-found' : null;
  if (skillsInContext(archive, runId).length) return 'level-07/finished';
  return round === 1 && modelRequests(archive, runId).some(messages => skillListSize(messages) >= 2) ? 'level-07/list-only' : null;
}

/** 写成问答格式的回答，给作品列表用。 */
export const isFaq = (raw: string) => parseParcelsFaq(raw).ok;
