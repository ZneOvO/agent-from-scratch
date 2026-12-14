import { stableJson } from '../../../../packages/capabilities/src';
import type { CanvasCatalog, CanvasEvaluationResponse, CanvasRunView } from './canvas-api';

export function matchesEvaluation(run: CanvasRunView, { judgment, progress }: CanvasEvaluationResponse) {
  if (stableJson(run.evaluation) !== stableJson(judgment) || judgment.runId !== run.runId || progress.workspaceId !== run.workspaceId || progress.levelId !== run.levelId ||
      progress.origin !== run.origin || progress.methodHash !== run.method.methodHash) return false;
  if (judgment.outcome !== 'success') return true;
  if (run.target.kind === 'teaching') return judgment.teachingPassed && !judgment.acceptedCase;
  const accepted = judgment.acceptedCase;
  return !!accepted && run.input.kind === 'case' && accepted.runId === run.runId && accepted.evaluationId === judgment.evaluationId &&
    accepted.workspaceId === run.workspaceId && accepted.levelId === run.levelId && accepted.methodHash === progress.methodHash &&
    accepted.origin === run.origin && stableJson(accepted.case) === stableJson(run.input.case) &&
    progress.taskSetId === accepted.case.taskSetId && progress.taskSetVersion === accepted.case.taskSetVersion &&
    progress.acceptedCases.some(item => stableJson(item.case) === stableJson(accepted.case));
}

export function nextOpenCase(cases: CanvasCatalog['taskSet']['cases'], currentId: string, progress: CanvasEvaluationResponse['progress']) {
  const current = cases.findIndex(task => task.caseId === currentId);
  if (current < 0) return;
  const passed = new Set(progress.acceptedCases.map(item => item.case.caseId));
  return [...cases.slice(current + 1), ...cases.slice(0, current)].find(task => !passed.has(task.caseId));
}

export interface CurrentFeedback {
  scopeKey: string;
  runId: string;
  requestId: string;
  revision: number;
  result: CanvasEvaluationResponse;
}
export function savedJudgmentLabel(outcome: CanvasEvaluationResponse['judgment']['outcome'], current: boolean, publicCase: boolean) {
  if (outcome === 'inconclusive') return current ? '记录不完整，无法评测' : '以前的运行 · 记录不完整';
  if (!current) return outcome === 'success' ? '以前的运行 · 通过' : '以前的运行 · 未通过';
  const task = publicCase ? '本题' : '练习';
  return outcome === 'success' ? `✓ ${task}通过` : `× ${task}未通过`;
}
