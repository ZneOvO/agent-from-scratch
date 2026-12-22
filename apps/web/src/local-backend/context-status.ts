// 给页面看的上下文状态：上一次的用量、教学窗口、阈值、下一次叫模型之前会不会先自动压缩、现在用的是哪份摘要。
// “会不会自动压缩”和运行时“检查用量”用的是同一组函数，所以页面提前写出来的和实际发生的一致。
import { estimateMessageTokens, overThreshold, recentStart, sessionContextView, thresholdTokens, usageEstimated, usedTokens } from '@agent-learning/contracts';
import type { CompactionRecord, CompactionTrigger, ContextUsage, Diagnostic, DraftSolution, Message, SessionArchive, SolutionSpec } from '@agent-learning/contracts';
import { automaticThreshold, compactionOptions } from '../../../../packages/authoring/src';

export interface SessionContextStatus {
  windowTokens: number;
  /** 上一次普通调用（写摘要的不算）的用量。服务商没返回时 inputTokens 是 null，这时窗口和阈值按 estimatedInputTokens 判。 */
  lastUsage: ContextUsage | null;
  /** 上一次的“输入 + 输出”。只有它量的就是现在这份上下文时才有数；刚压缩完、刚换一份时是 null，这时不会自动压缩。 */
  usedTokens: number | null;
  /** usedTokens 是不是按字数估的：服务商不报用量。界面上要标“约”。 */
  estimated: boolean;
  /** 自动压缩的阈值。主流程里没接“检查用量”就是 null。 */
  threshold: { percent: number; tokens: number } | null;
  /** 下一次叫模型之前会不会先压缩：超过了阈值，而且有旧内容可以整理。 */
  willCompact: boolean;
  /** 离阈值还差多少 token。已经超过、或者不知道时是 null。 */
  remainingTokens: number | null;
  /** 现在用的是哪份压缩。没压缩过、都撤销了就是 null。 */
  compaction: CompactionRecord | null;
  canUndo: boolean;
  /** 试压缩的结果，按时间先后。选定用 chooseCompaction(compactionId)。 */
  trials: CompactionRecord[];
  /** 现在的上下文，和它约多少 token。不含系统提示、工具定义和下一个任务。 */
  messages: Message[]; estimatedTokens: number;
}
export function contextStatus(archive: SessionArchive, windowTokens: number, solution: SolutionSpec | DraftSolution): SessionContextStatus {
  const view = sessionContextView(archive), percent = automaticThreshold(solution), tokens = percent === null ? null : thresholdTokens(windowTokens, percent), used = usedTokens(view.usage);
  const over = tokens !== null && overThreshold({ usedTokens: used, thresholdTokens: tokens, windowTokens }), keep = compactionOptions(solution)?.keepRecentTokens;
  return {
    windowTokens, lastUsage: archive.context?.usage ?? null, usedTokens: used, estimated: usageEstimated(view.usage), threshold: percent === null ? null : { percent, tokens: tokens! }, willCompact: over && (keep === undefined || recentStart(view.groups, keep) > 0), remainingTokens: tokens === null || used === null || over ? null : tokens - used,
    compaction: view.compaction, canUndo: view.compaction !== null, trials: (archive.context?.compactions ?? []).filter(record => record.trigger === 'trial').sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    messages: view.messages, estimatedTokens: estimateMessageTokens(view.messages),
  };
}

/** 最近一次压缩怎么样了。失败时 reason.message 是写给学习者看的一句话；失败什么都不改，也不自动重试。 */
export interface CompactionAttempt { sessionId: string; runId: string; trigger: CompactionTrigger; status: 'running' | 'completed' | 'failed'; compactionId: string | null; reason: { code: string; message: string } | null }
const reasons: Record<string, string> = {
  MODEL_OUTPUT_LENGTH: '摘要写到一半就到了单次回复上限，没写完。思考也算在里面，可以把思考强度调低。',
  MODEL_RESPONSE_INCOMPLETE: '模型没有把摘要写完整。',
  MODEL_CALL_LIMIT: '模型调用次数用完了，没能写摘要。',
  CALL_TIMEOUT: '写摘要等得太久，超时了。',
  DURATION_LIMIT: '写摘要等得太久，超时了。',
  RUN_CANCELLED: '已经停止，摘要没写完。',
  RUN_INTERRUPTED: '页面关掉或刷新了，摘要没写完。',
};
export function compactionReason(diagnostic: Diagnostic | undefined): { code: string; message: string } {
  const code = diagnostic?.code ?? 'EXECUTION_ERROR', message = reasons[code] ?? (diagnostic && /[一-鿿]/.test(diagnostic.message) ? diagnostic.message : '写摘要时出错了。');
  return { code, message };
}
