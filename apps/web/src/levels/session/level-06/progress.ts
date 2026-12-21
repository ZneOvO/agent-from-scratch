// 第六关：看现在做到哪了，给出下一步，和员工该说哪句话。只读状态，不改任何东西。
import { keptRequirements, materialReads, RAIN_NIGHT_INPUTS } from '../../../../../../packages/levels/src/context-management';
import type { ReactionKey } from '../../../story';
import type { SessionProgress } from '../page';

const trials = ({ status }: SessionProgress) => new Set((status?.trials ?? []).map(record => JSON.stringify([record.settings, record.request.messages.at(-1)?.content]))).size;
const compacted = ({ archive }: SessionProgress, trigger: 'manual' | 'automatic') => archive?.context?.compactions.some(record => record.trigger === trigger) ?? false;
export function nextStep(progress: SessionProgress): string | null {
  const { round, archive, wiringDone, status } = progress; if (!archive) return null;
  const reads = materialReads(archive), restRead = Math.min(reads.letters, reads.lines), applied = status?.compaction;
  if (round === 1) return reads.log ? '到“会话”，用新的示例文字再运行一次，这次不读资料。' : '到“会话”，用示例文字让它读《值班日志》，点“开始运行”。';
  if (round === 2) {
    if (!restRead) return '到“会话”，用示例文字让它再读两份资料，看看会怎样。';
    if (!wiringDone) return '放不下了。到“接线”，把压缩组件群接好。';
    return compacted(progress, 'manual') ? '压缩好了。用新的示例文字接着干，点“开始运行”。' : '接好了。到“会话”，在“上下文”里点“压缩”。';
  }
  if (round === 3) {
    if (trials(progress) >= 2) return '看看两份各丢了什么，挑一份，点“用这份”。';
    return applied && applied.trigger !== 'trial' ? '到“会话”，在“上下文”里点“撤销这次压缩”。' : '在“试两种设置”里，把甲和乙各试一次。';
  }
  if (round === 4) {
    if (!wiringDone) return '到“接线”，把“检查用量”接进主流程。';
    if (restRead < 2) return '到“会话”，用示例文字让它重读两份资料，核对原文。';
    return status?.willCompact ? '快满了，下次运行会先自动压缩。用新的示例文字接着干。' : '还没到阈值。接着干活，或者到“接线”把“自动压缩阈值”调低一些。';
  }
  // 2026-12-21 去掉了每次回复的请求上限，原来看的那条报错没有了。临时照第六关新细案第十四节第 6 件：交付没跑完或没通过时，拿现在的上下文对一遍要求清单，列出不在的。只查字，不看模型怎么反应。
  const { run } = progress.state, stuck = progress.report?.status === 'not_passed' || (run?.status === 'failed' && run.connection.agentSessionId === archive.session.agentSessionId);
  const missing = stuck && status ? keptRequirements(status.messages).filter(item => !item.kept).map(item => item.label) : [];
  if (missing.length) return `现在的桌上没有这几条：${missing.join('、')}。她不知道的，公告里就不会有。在“试两种设置”里换一份留得多的，或者在会话里把这几条再说一遍，然后重新交付。`;
  return '到“会话”点“使用示例文字”，一个字都不改，点“开始运行”。';
}

/** 员工的反应：看最近发生的一件事。没有值得说的就不说。 */
export function reaction(progress: SessionProgress): ReactionKey | null {
  const { round, archive, state, status, report } = progress, { run, compaction } = state;
  if (report) return report.status === 'passed' ? 'level-06/passed' : 'level-06/rejected';
  if (!run || !archive || run.connection.agentSessionId !== archive.session.agentSessionId) return null;
  // 单独的压缩和试压缩。
  if (run.purpose) {
    if (compaction?.status === 'failed') return 'level-06/compact-failed';
    if (compaction?.status !== 'completed') return 'level-06/compacting';
    const record = archive.context?.compactions.find(item => item.compactionId === compaction.compactionId);
    // 没留原话、摘要又很短的那一份，多半漏了要求。
    return run.purpose === 'trial' && record && !record.userMessages.length && [...record.summary].length < 200 ? 'level-06/short-summary' : 'level-06/compacted';
  }
  const input = archive.inputs.find(item => item.consumedByRunId === run.connection.runId), automatic = archive.context?.compactions.some(record => record.trigger === 'automatic' && record.runId === run.connection.runId) ?? false;
  if (['starting', 'running', 'stopping'].includes(run.status)) return automatic || status?.willCompact ? 'level-06/auto-compact' : input?.text === RAIN_NIGHT_INPUTS.reread ? 'level-06/reread' : 'level-06/start';
  const finished = archive.reports.find(item => item.runId === run.connection.runId);
  if (finished?.diagnostics.some(item => item.code === 'CONTEXT_WINDOW_EXCEEDED')) return 'level-06/overflow';
  if (run.status === 'failed' && compaction?.trigger === 'automatic' && compaction.status === 'failed') return 'level-06/compact-failed';
  if (round !== 1 || run.status !== 'completed' || !materialReads(archive).log) return null;
  return archive.reports.filter(item => item.status === 'completed').length >= 2 ? 'level-06/second-run' : 'level-06/log-read';
}
