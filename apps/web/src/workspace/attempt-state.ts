import { stableJson } from '../../../../packages/capabilities/src';
import type { CanvasCompilation, CanvasRunView } from './canvas-api';
import type { DetailReadState, DetailScope } from './component-details';
import { runMatchesScope, scopeKey } from './component-details/run-detail-model';

export type AttemptSelection = { scope: string; phase: 'current' | 'checking' | 'not-started' | 'unknown'; expectedRunId?: string };
export function scopedRecord(scope: DetailScope | null, read: DetailReadState) {
  if (!scope || !read.scope || scopeKey(scope) !== scopeKey(read.scope) || !read.run) return null;
  return runMatchesScope(read.run, scope) ? read.run : null;
}
export function currentAttempt(scope: DetailScope | null, read: DetailReadState, selection: AttemptSelection | null) {
  if (!scope || selection?.scope !== scopeKey(scope) || selection.phase !== 'current') return null;
  const run = scopedRecord(scope, read);
  return run && (!selection.expectedRunId || selection.expectedRunId === run.runId) ? run : null;
}
export function evaluationBarrier(run: CanvasRunView | null, compilation: CanvasCompilation | undefined, locked: boolean, read: DetailReadState): string {
  if (!run) return '先点“运行”。';
  if (locked) return '等运行和保存结束。';
  if (run.status !== 'completed') return '这次运行没有正常结束，请重新运行。';
  if (run.persistence !== 'durable') return '结果还在保存，请稍等。';
  if (read.evidenceState !== 'available' || read.evidence?.runId !== run.runId) return '读不到这次运行的记录，请重新运行。';
  if (!run.eligibility.eligible) return run.eligibility.message;
  if (!compilation?.ok || compilation.method?.methodHash !== run.method.methodHash || stableJson(compilation.inputIdentity) !== stableJson(run.input)) return '方案或问题改过了，请重新运行再评测。';
  return '';
}
/** Explicit historical action: same durable selected evidence, independent of current authorship. */
export function historicalEvaluationBarrier(run: CanvasRunView | null, locked: boolean, read: DetailReadState): string {
  if (locked) return '等运行和保存结束。';
  if (!run || read.phase !== 'ready' || !read.scope || read.run?.runId !== run.runId || !runMatchesScope(run, read.scope)) return '还没读到以前那次运行。';
  if (run.status !== 'completed' || run.persistence !== 'durable') return '以前那次运行没有完整结束，不能评测。';
  if (read.evidenceState !== 'available' || read.evidence?.runId !== run.runId) return '读不到以前那次运行的记录。';
  if (!run.eligibility.eligible) return run.eligibility.message;
  if (!run.editorState) return '以前那次运行的画布读不到，请重试。';
  return '';
}
export const attemptStatus = (run: CanvasRunView | null) => run ? ({ queued: '等待执行', running: '运行中', completed: '运行完成', failed: '运行失败', cancelled: '已停止', interrupted: '运行被中断' })[run.status] : '还没运行';
