import { z } from 'zod';
import { SolutionSpecSchema, BindingSpecSchema, ModelRequestSchema, ToolInvocationSchema, WebpageResultSchema, TOOL_LOOP_ADJUSTABLE_MODEL_CALLS, toolLoopLimits, sha256Hex } from '@agent-learning/contracts';
import type { ApplicationRegistration, CasePlan, EvidenceBundle, RetainedAttempt, ExecutionProfile, FixedInput, Judge, Judgement, Result, RunReport, WebpageResult } from '@agent-learning/contracts';
import { createBuildLoopEnvironment, verifyEvidence } from '../../environments/src';
import { BUILD_LOOP_URLS, buildLoopInput, buildLoopInputProblem, buildLoopLevel, buildLoopProjectedGroup, buildLoopResultText, buildLoopRules, buildLoopSavedMessages, buildLoopSkeleton, parseKnowledgeCards, publishedPackages, normalizeTaskUrl } from '../src';
import type { BuildLoopRound } from '../src';
import { FORWARDING_CHAIN, RENEWAL_LETTER } from '../src/forwarding-chain';
import { dependency } from './index';
import type { BackendLevelPackage } from './index';
import { canonical } from '../../environments/src/support';

const fail = (code: string, message: string): Result<never> => ({ ok: false, diagnostics: [{ code, message, path: ['input'], source: 'configuration', severity: 'error', retryable: false }] });
const RequestObservationSchema = z.array(z.strictObject({ callId: z.string(), binding: BindingSpecSchema, request: z.union([ModelRequestSchema, ToolInvocationSchema]) }));
/** Consumes only request observations authenticated by verifyEvidence before judge invocation. */
export function buildLoopTrustedPages(report: RunReport, evidence: EvidenceBundle): WebpageResult[] {
  const parsed = RequestObservationSchema.safeParse(evidence.observations.callRequests);
  if (!parsed.success || evidence.runId !== report.runId || canonical(evidence.calls) !== canonical(report.calls) || evidence.calls.some(call => call.runId !== report.runId || call.origin !== evidence.origin)) return [];
  const pages: WebpageResult[] = [];
  for (const [index, call] of evidence.calls.entries()) {
    if (call.kind !== 'tool' || call.status !== 'completed') continue;
    const observation = parsed.data.find(item => item.callId === call.callId);
    if (!observation || observation.binding.kind !== 'tool' || observation.binding.bindingId !== call.bindingId || observation.binding.tool !== 'read_webpage' || observation.binding.version !== '1.0.0' || !('request' in observation.request) || observation.request.bindingId !== call.bindingId) continue;
    const request = observation.request.request;
    if (request.function.name !== 'read_webpage') continue;
    const previousModel = evidence.calls.slice(0, index).findLast(candidate => candidate.kind === 'model');
    const response = evidence.modelResponses.find(candidate => candidate.callId === previousModel?.callId);
    if (previousModel?.status !== 'completed' || response?.completion !== 'complete' || response.finishReason !== 'tool_calls' || !response.message.tool_calls?.some(candidate => canonical(candidate) === canonical(request))) continue;
    let args: unknown;
    try { args = JSON.parse(request.function.arguments); } catch { continue; }
    const argumentsParse = z.strictObject({ url: z.string() }).safeParse(args);
    if (!argumentsParse.success) continue;
    const result = evidence.toolResults.find(candidate => candidate.callId === call.callId && candidate.tool_call_id === request.id);
    if (result?.status !== 'success') continue;
    const page = WebpageResultSchema.safeParse(result.value);
    if (!page.success || page.data.callId !== call.callId || normalizeTaskUrl(page.data.requestedUrl) !== normalizeTaskUrl(argumentsParse.data.url) || !page.data.title.trim() || !page.data.textContent.trim()) continue;
    const digest = sha256Hex(JSON.stringify({ title: page.data.title, textContent: page.data.textContent, blocks: page.data.blocks }));
    if (digest !== page.data.contentDigest || !call.resultRef || !evidence.artifacts.some(artifact => canonical(artifact) === canonical(call.resultRef))) continue;
    // Source URL is allowed to be the controlled redirect destination, but the requested task must be exact.
    // 前两轮读《寄信须知》，第 3 轮顺着读转寄的资料。别的网址不算课程资料。
    if (![...Object.values(BUILD_LOOP_URLS), ...FORWARDING_CHAIN.map(material => material.url)].some(target => normalizeTaskUrl(target) === normalizeTaskUrl(page.data.requestedUrl))) continue;
    pages.push(page.data);
  }
  return pages;
}
export const buildLoopJudge: Judge = { id: 'build-loop-cards', version: '1.0.0', judge(report, evidence, scenario) {
  const verdict = (outcome: Judgement['outcome'], code: string, summary: string): Judgement => ({ outcome, summary, diagnostics: outcome === 'success' ? [] : [{ code, message: summary, path: ['cards'], severity: 'error', source: code === 'LOOP_LIMIT' ? 'limit' : 'solution', retryable: false }], evidenceRefs: evidence.artifacts });
  if (scenario.input.task.round !== 3) return verdict('failure', 'LOOP_EVALUATION_ROUND', '只有第三轮正式两页任务能够通关。');
  if (report.diagnostics.some(item => item.source === 'limit') || evidence.modelResponses.some(response => response.finishReason === 'length')) return verdict('failure', 'LOOP_LIMIT', '达到公开时间、调用、上下文或输出上限，本次不能用截断结果通过。');
  if (['cancelled', 'interrupted', 'queued', 'running'].includes(report.status)) return verdict('inconclusive', 'LOOP_INCOMPLETE', '本次停止或外部响应未完整结束；保留真实诊断，手动重试。');
  if (report.status !== 'completed') return verdict('failure', 'LOOP_FAILED', report.diagnostics.map(item => item.message).join('；') || '运行没有正常完成。');
  const lastModel = evidence.calls.findLast(call => call.kind === 'model');
  const response = evidence.modelResponses.find(candidate => candidate.callId === lastModel?.callId);
  if (lastModel?.status !== 'completed' || response?.completion !== 'complete' || response.finishReason !== 'stop' || response.message.tool_calls?.length || canonical(report.outputs.result) !== canonical(response)) return verdict('failure', 'LOOP_FINAL_RESPONSE', '结束出口必须输出同次最后完整的无工具模型响应，普通自述不会自动通过。');
  const parsed = parseKnowledgeCards(buildLoopResultText(report.outputs.result) ?? '');
  if (!parsed.ok) return verdict('failure', 'LOOP_CARDS', parsed.problems.map(problem => `${problem.field}：${problem.message}`).join('；'));
  const pages = buildLoopTrustedPages(report, evidence);
  for (const card of parsed.cards) {
    if (!pages.some(page => RENEWAL_LETTER.chain.some(material => normalizeTaskUrl(material.url) === normalizeTaskUrl(page.requestedUrl)) && [normalizeTaskUrl(page.requestedUrl), normalizeTaskUrl(page.finalUrl)].includes(normalizeTaskUrl(card.sourceUrl)))) return verdict('failure', 'LOOP_SOURCE', '每张知识卡都需要本运行对应目标页的可信成功调用、标题、完整正文及来源。');
  }
  return verdict('success', 'LOOP_PASSED', '本次循环顺着资料里的网址真实读取了两份资料，完整输出两张资料卡、非空笔记和四个准确答案；判定没有新增模型调用。');
} };
/** Same-session retention is owned by Application. This helper re-authenticates its immutable attempt. */
export function verifyBuildLoopHistory(input: FixedInput, retained: RetainedAttempt | undefined): Result<null> {
  if (input.task.round !== 2) return { ok: true, value: null };
  if (!retained?.result.report || !retained.result.evidence || !retained.result.preparedRun || retained.result.diagnostics.length) return fail('LOOP_HISTORY_EXPIRED', '无法重新证明第一轮来源；同会话证据已失效或尚未完整保存。请重新运行第一轮，不补造历史。');
  const { report, evidence, preparedRun } = retained.result;
  if (retained.preparedRun.input.task.round !== 1 || preparedRun.program.dependencies.find(item => item.kind === 'level')?.id !== buildLoopLevel.id || preparedRun.contextMeasurement !== 'wireMessages' || canonical(retained.preparedRun.input) !== canonical(preparedRun.input) || report.runId !== input.task.sourceRunId || report.status !== 'completed') return fail('LOOP_HISTORY_SOURCE', '续问必须来自本会话同关卡完整第一轮，不接受旧评测或其他运行。');
  try { verifyEvidence(evidence, report, preparedRun, retained.evidenceSource); } catch { return fail('LOOP_HISTORY_EVIDENCE', '无法认证保留消息的调用与内容引用。'); }
  const responses = evidence.modelResponses;
  const response = responses[0];
  if (responses.length !== 1 || response?.message.tool_calls?.length !== 1 || evidence.toolResults.length !== 1 || buildLoopTrustedPages(report, evidence).filter(page => normalizeTaskUrl(page.requestedUrl) === normalizeTaskUrl(BUILD_LOOP_URLS.mailing)).length !== 1) return fail('LOOP_HISTORY_GROUP', '第一轮需要实际单页读取及一组完整助手/工具结果消息。');
  const projected = buildLoopProjectedGroup(preparedRun.input.messages, response, evidence.toolResults);
  const saved = buildLoopSavedMessages(report.outputs.result);
  if (!saved || canonical(saved) !== canonical(projected) || canonical(input.messages.slice(0, -1)) !== canonical(saved)) return fail('LOOP_HISTORY_MODIFIED', '第二轮必须原样复用第一轮已保存的真实助手与工具消息组。');
  return { ok: true, value: null };
}
export function createBuildLoopPackage(): BackendLevelPackage {
  const content = structuredClone(publishedPackages.find(entry => entry.level.id === 'build-loop')!); const level = content.level;
  const cases = (input: FixedInput): CasePlan[] => [{ caseId: 'python-two-page-cards', slotId: 'loop', seed: 'fixed-current-task', input: structuredClone(input), scenarioConfig: {} }];
  const profile: ExecutionProfile = { level: { id: level.id, version: level.version }, origin: 'production', scenario: level.scenario, evaluator: level.evaluator, scenarioConfig: {}, evaluatorConfig: {}, cases: cases(buildLoopInput(3)), evaluation: level.evaluation, limits: toolLoopLimits(), contextMeasurement: 'wireMessages', adjustableModelCalls: TOOL_LOOP_ADJUSTABLE_MODEL_CALLS, allowedPurposes: level.allowedPurposes, requiredEvidenceOrigin: 'real', dependencies: [dependency('level', level, level), dependency('scenario', level.scenario, { kind: 'authenticated-current-model-and-webpage-input', roundBoundaries: [1, 2, 3] }), dependency('evaluator', level.evaluator, { targetUrls: BUILD_LOOP_URLS, rule: level.challenge.goal, restrictions: level.challenge.restrictions }), dependency('view', { id: level.authoring.view.kind, version: level.authoring.view.version }, { roundSkeletons: [1, 2, 3].map(round => buildLoopSkeleton(round as BuildLoopRound)), slots: [1, 2, 3].map(round => buildLoopRules(round as BuildLoopRound).editableSlots) }), ...[...content.teaching, ...content.hints].map(item => dependency('resource', item, item))] };
  const resolveAuthoring: NonNullable<ApplicationRegistration['resolveAuthoring']> = (_level, raw, input) => {
    const parsed = SolutionSpecSchema.safeParse(raw);
    if (!parsed.success) return fail('LOOP_SOLUTION', '方案结构或版本无效。');
    const solution = parsed.data;
    const round = input?.task.round ?? (solution.agents[0]!.flow.nodes.some(node => node.id === 'initialize') ? 3 : solution.agents[0]!.flow.nodes.some(node => node.id === 'round-entry') ? 2 : 1);
    if (![1, 2, 3].includes(Number(round))) return fail('LOOP_ROUND', '没有这个教学骨架。');
    const maxModelCalls = input ? Number(input.task.maxModelCalls) : 4;
    try { return { ok: true, value: { baseline: buildLoopSkeleton(round as BuildLoopRound), rules: buildLoopRules(round as BuildLoopRound, maxModelCalls) } }; } catch { return fail('LOOP_MODEL_LIMIT', '模型调用上限只能为2–6整数。'); }
  };
  return { public: content, environment: createBuildLoopEnvironment(), judge: buildLoopJudge, profile, resolveAuthoring,
    validateRetainedInput(_level, input, find) { return verifyBuildLoopHistory(input, typeof input.task.sourceRunId === 'string' ? find(input.task.sourceRunId) : undefined); },
    resolveCases(input, purpose) { const problem = buildLoopInputProblem(input, purpose); return problem ? fail('LOOP_INPUT', `${problem.field}：${problem.message}`) : { ok: true, value: cases(input) }; }
  };
}
