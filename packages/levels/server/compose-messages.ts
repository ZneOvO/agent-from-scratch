import type { CasePlan, ExecutionProfile, FixedInput, Judge } from '@agent-learning/contracts';
import { createModelInputEnvironment } from '../../environments/src';
import { composeInputProblem, composeMessagesInput, parseLearningPlan, publishedPackages } from '../src';
import { dependency } from './index';
import type { BackendLevelPackage } from './index';

export function createComposeMessagesPackage(): BackendLevelPackage {
  const content = structuredClone(publishedPackages.find(entry => entry.level.id === 'compose-messages')!); const level = content.level;
  const judge: Judge = { ...level.evaluator, judge(report, evidence) {
    const call = evidence.calls[0]; const response = evidence.modelResponses.find(item => item.callId === call?.callId);
    const intact = report.status === 'completed' && evidence.calls.length === 1 && evidence.runId === report.runId && call?.kind === 'model' && call.runId === report.runId && call.status === 'completed' && report.calls.some(item => item.callId === call.callId && item.status === 'completed') && response?.completion === 'complete' && Boolean(response.finishReason);
    if (!intact || !response) return { outcome: 'inconclusive', summary: '回复未完整结束；停止、超时或断连的部分 JSON 不通关。已有成绩保留。', diagnostics: [], evidenceRefs: evidence.artifacts };
    const parsed = parseLearningPlan(response.message.content ?? '');
    return { outcome: parsed.ok ? 'success' : 'failure', summary: parsed.ok ? '最新计划保留了 Python、每次 30 分钟、每周 3 次与三项活动。第四轮同一次真实回复通过。' : parsed.problems.map(problem => `${problem.field}：${problem.message}`).join('；'), diagnostics: parsed.ok ? [] : parsed.problems.map(problem => ({ code: 'PLAN_RESULT', message: problem.message, path: ['response', ...problem.field.split('.')], source: 'solution' as const, severity: 'error' as const, retryable: false })), evidenceRefs: evidence.artifacts };
  } };
  const cases = (input: FixedInput): CasePlan[] => [{ caseId: 'latest-learning-plan', slotId: 'plan', seed: 'learner-messages', input: structuredClone(input), scenarioConfig: {} }];
  const sample = composeMessagesInput({ revisionId: 'sample', draftId: 'sample', generation: 0, teachingRound: 4, system: '', history: [], currentInput: '', sourceRunIds: [], createdAt: '2026-09-09T00:00:00Z' });
  const profile: ExecutionProfile = { level: { id: level.id, version: level.version }, origin: 'production', scenario: level.scenario, evaluator: level.evaluator, scenarioConfig: {}, evaluatorConfig: {}, cases: cases(sample), evaluation: level.evaluation, limits: level.challenge.limits, allowedPurposes: level.allowedPurposes, requiredEvidenceOrigin: 'real', dependencies: [dependency('level', level, level), dependency('scenario', level.scenario, { kind: 'fixed-model-input', version: '1.0.0' }), dependency('evaluator', level.evaluator, { rule: level.challenge.goal, restrictions: level.challenge.restrictions }), dependency('view', { id: level.authoring.view.kind, version: level.authoring.view.version }, { kind: level.authoring.view.kind, version: level.authoring.view.version, slots: level.authoring.rules.editableSlots }), ...[...content.teaching, ...content.hints].map(item => dependency('resource', item, item))] };
  return { public: content, environment: createModelInputEnvironment(), judge, profile, resolveCases(input, purpose) {
    const problem = composeInputProblem(input);
    const purposeProblem = purpose === 'evaluation' ? input.task.round !== 4 : purpose !== 'teaching' || input.task.round === 4;
    if (problem || purposeProblem) return { ok: false, diagnostics: [{ code: problem ? 'COMPOSE_INPUT' : 'TEACHING_PURPOSE', message: problem?.message ?? '前三轮只进行非评分教学，第 4 轮同次请求用于正式评测。', path: ['input', problem?.field ?? 'task.round'], source: 'configuration', severity: 'error', retryable: false }] };
    return { ok: true, value: cases(input) };
  } };
}
