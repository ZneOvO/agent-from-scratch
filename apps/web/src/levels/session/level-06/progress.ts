// 第六关：看现在做到哪了，给出下一步，和员工该说哪句话。只读状态，不改任何东西。
import { nextToReread, overflowedIn, piecesRead, RAIN_NIGHT_INPUTS, unreadPieces } from '../../../../../../packages/levels/src/context-management';
import type { ReactionKey } from '../../../story';
import type { SessionProgress } from '../page';
import { missingNote } from './tasks';

const trials = ({ status }: SessionProgress) => new Set((status?.trials ?? []).map(record => JSON.stringify([record.settings, record.request.messages.at(-1)?.content]))).size;
const compacted = ({ archive }: SessionProgress, trigger: 'manual' | 'automatic') => archive?.context?.compactions.some(record => record.trigger === trigger) ?? false;
const OVERFLOW = 'CONTEXT_WINDOW_EXCEEDED';
export function nextStep(progress: SessionProgress): string | null {
  const { round, archive, wiringDone, status } = progress; if (!archive) return null;
  const applied = status?.compaction, last = archive.reports.at(-1), full = !!last?.diagnostics.some(item => item.code === OVERFLOW);
  if (round === 1) return piecesRead(archive).length ? '到“会话”，用新的示例文字再跑一次，这次不读资料。' : '到“会话”，用示例文字让她读第一份资料，点“开始运行”。';
  if (round === 2) {
    if (!overflowedIn(archive) && !archive.context?.compactions.length) return unreadPieces(archive).length ? '到“会话”，用示例文字让她顺着往下读，看读到第几份放不下。' : '十三份都放下了，还没满。用示例文字让她从头再读一遍，看什么时候满。';
    if (!wiringDone) return '放不下了。到“接线”，把写摘要的那一串接好。';
    return compacted(progress, 'manual') ? '压缩好了。用新的示例文字接着干，点“开始运行”。' : '接好了。到“会话”，在“上下文”里点“压缩”。';
  }
  if (round === 3) {
    if (trials(progress) >= 2) return '看看两份各丢了什么，挑一份，点“用这份”。';
    return applied && applied.trigger !== 'trial' ? '到“会话”，在“上下文”里点“撤销”。' : '在“试两种设置”里，把甲和乙各试一次。';
  }
  if (round === 4) {
    if (!wiringDone) return '到“接线”，把“检查用量”接在每次叫她之前；超过了先压缩，再接着转。';
    // 摘要和留下的内容就占到阈值以上了：再压也压不出地方。
    if (full && status?.threshold && status.usedTokens !== null && status.usedTokens >= status.threshold.tokens && !status.willCompact) return '摘要和留下的内容已经占到阈值以上：双击“划分历史”，把近期内容调小，或者把“检查用量”的阈值调高。';
    if (full) return '看过了还是放不下：这一步读进来的比留的余地还多。到“接线”双击“检查用量”，把阈值调低，再接着读。';
    if (nextToReread(archive)) return compacted(progress, 'automatic') ? '她自己压缩过了，还没读完。用示例文字让她接着读。' : '到“会话”，用示例文字让她把十三份重读一遍。';
    return compacted(progress, 'automatic') ? '十三份都读完了。' : '读完了却没自动压缩：还没到阈值。到“接线”双击“检查用量”，把阈值调低一些，再读一遍。';
  }
  // 交付没通过，多半是要求不在上下文里了：对一遍清单，少了哪条写哪条。
  const { run } = progress.state, delivered = archive.inputs.some(input => input.consumedByRunId !== null && input.text.trim() === RAIN_NIGHT_INPUTS.deliver);
  if (progress.report?.status === 'not_passed' || delivered && run?.status === 'failed') { const note = missingNote(archive); if (note) return note; }
  return '到“会话”点“示例文字”，一个字都不改，点“开始运行”。';
}

/** 员工的反应：看最近发生的一件事。没有值得说的就不说。 */
export function reaction(progress: SessionProgress): ReactionKey | null {
  const { round, archive, state, status, report } = progress, { run, compaction } = state;
  if (report) return report.status === 'passed' ? 'level-06/passed' : 'level-06/rejected';
  // 任务开头的那句：任务 4 还没接好检查用量、也还没重读的时候。
  const waiting = progress.guide?.task === 4 && !progress.guide.complete && !!archive && !archive.inputs.some(item => item.text.startsWith(RAIN_NIGHT_INPUTS.reread));
  if (!run || !archive || run.connection.agentSessionId !== archive.session.agentSessionId) return waiting ? 'level-06/watching' : null;
  // 单独的压缩和试压缩。
  if (run.purpose) {
    if (compaction?.status === 'failed') return 'level-06/compact-failed';
    if (compaction?.status !== 'completed') return 'level-06/compacting';
    const record = archive.context?.compactions.find(item => item.compactionId === compaction.compactionId);
    // 没留原话、摘要又很短的那一份，多半漏了要求。
    return run.purpose === 'trial' && record && !record.userMessages.length && [...record.summary].length < 200 ? 'level-06/short-summary' : 'level-06/compacted';
  }
  const input = archive.inputs.find(item => item.consumedByRunId === run.connection.runId), automatic = archive.context?.compactions.some(record => record.trigger === 'automatic' && record.runId === run.connection.runId) ?? false;
  const began = (text: string) => !!input?.text.startsWith(text);
  // 这一趟半路压缩过了，就说收好了接着读；快满还没压，说先收一下。
  if (['starting', 'running', 'stopping'].includes(run.status)) return automatic ? 'level-06/auto-compacted' : status?.willCompact ? 'level-06/auto-compact' : began(RAIN_NIGHT_INPUTS.reread) ? 'level-06/reread' : began(RAIN_NIGHT_INPUTS.readOn) ? 'level-06/read-on' : 'level-06/start';
  const finished = archive.reports.find(item => item.runId === run.connection.runId);
  if (finished?.diagnostics.some(item => item.code === 'CONTEXT_WINDOW_EXCEEDED')) return 'level-06/overflow';
  if (run.status === 'failed' && compaction?.trigger === 'automatic' && compaction.status === 'failed') return 'level-06/compact-failed';
  if (round !== 1 || run.status !== 'completed' || !piecesRead(archive).length) return null;
  return archive.reports.filter(item => item.status === 'completed').length >= 2 ? 'level-06/second-run' : 'level-06/log-read';
}
