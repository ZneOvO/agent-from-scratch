import { WebpageResultSchema } from '@agent-learning/contracts';
import type { CasePlan, ExecutionProfile, FixedInput, Judge, Judgement } from '@agent-learning/contracts';
import { createModelInputEnvironment } from '../../environments/src';
import { callToolsInput, callToolsInputProblem, normalizeTaskUrl, publishedPackages, TOOL_TASK_URL } from '../src';
import { dependency } from './index';
import type { BackendLevelPackage } from './index';

export function createCallToolsPackage(): BackendLevelPackage {
  const content = structuredClone(publishedPackages.find(entry => entry.level.id === 'call-tools')!); const level = content.level;
  const judge: Judge = { ...level.evaluator, judge(report, evidence) {
    const verdict = (outcome: Judgement['outcome'], code: string, summary: string): Judgement => ({ outcome, summary, diagnostics: outcome === 'success' ? [] : [{ code, message: summary, source: 'solution', severity: 'error', path: ['tool'], retryable: false }], evidenceRefs: evidence.artifacts });
    const calls = evidence.calls;
    const problems = [...report.diagnostics, ...calls.flatMap(call => call.error ? [call.error] : []), ...evidence.toolResults.flatMap(result => result.status === 'error' ? [result.error] : [])];
    if (['cancelled', 'queued', 'running'].includes(report.status)) return verdict('inconclusive', 'TOOL_STOPPED', '本次停止或中断，读取未完成；迟到结果不改变本次终态。');
    if (problems.some(item => item.source === 'limit' || ['CALL_TIMEOUT', 'EXTERNAL_TIMEOUT', 'DURATION_LIMIT'].includes(item.code))) return verdict('failure', 'TOOL_LIMIT', '本次超过已展示的时间或容量上限，不能用截断内容通过。');
    if (report.status === 'interrupted' || problems.some(item => item.source === 'cancellation')) return verdict('inconclusive', 'TOOL_STOPPED', '本次停止或中断，读取未完成；迟到结果不改变本次终态。');
    if (problems.some(item => ['NETWORK_INTERRUPTED', 'BODY_INTERRUPTED', 'MODEL_STREAM_INCOMPLETE', 'PROVIDER_HTTP_ERROR'].includes(item.code))) return verdict('inconclusive', 'TOOL_EXTERNAL_INTERRUPTION', '外部请求没有完整结束；保留本次证据，可手动重新尝试。');
    const modelCalls = calls.filter(call => call.kind === 'model'); const model = modelCalls[0];
    const response = evidence.modelResponses.find(item => item.callId === model?.callId);
    if (response?.finishReason === 'length') return verdict('failure', 'TOOL_MODEL_LENGTH', '模型达到 512 tokens 输出上限；本次工具响应不作为完整可通过的请求。');
    if (problems.length) return verdict('failure', problems[0]!.code, problems.map(item => item.message).join('；'));
    if (report.status !== 'completed' || modelCalls.length !== 1 || model?.status !== 'completed' || response?.completion !== 'complete') return verdict('failure', 'TOOL_MODEL_RESPONSE', '没有得到同次唯一、完整的模型工具响应。');
    const requests = response.message.tool_calls ?? [];
    if (requests.length !== 1) return verdict('failure', requests.length ? 'TOO_MANY_TOOL_REQUESTS' : 'TOOL_REQUEST_MISSING', requests.length ? '模型提出多个工具调用，本批次全部不执行。修改说明后可独立重试。' : '模型没有提出工具调用。普通文字不表示已经读取网页；请检查工具用途和当前任务。');
    const request = requests[0]!;
    if (request.function.name !== 'read_webpage') return verdict('failure', 'UNKNOWN_TOOL', '工具名称不是 read_webpage，本次未执行网页读取。');
    let args: unknown;
    try { args = JSON.parse(request.function.arguments); } catch { return verdict('failure', 'TOOL_ARGUMENTS_JSON', 'arguments 不是完整 JSON，不修补、不执行。'); }
    if (!args || typeof args !== 'object' || Array.isArray(args) || Object.keys(args).length !== 1 || !('url' in args) || typeof args.url !== 'string' || !normalizeTaskUrl(args.url)) return verdict('failure', 'TOOL_ARGUMENTS_INVALID', 'read_webpage 需要且只接受一个完整 url 字符串；本次参数不合法。');
    if (normalizeTaskUrl(args.url) !== normalizeTaskUrl(TOOL_TASK_URL)) return verdict('failure', 'TOOL_WRONG_TARGET', '模型提出的 URL 不是任务指定页。path 和 query 的含义必须保留，另一个页面不能通过。');
    const toolCalls = calls.filter(call => call.kind === 'tool'); const tool = toolCalls[0];
    const result = evidence.toolResults.find(item => item.callId === tool?.callId && item.tool_call_id === request.id);
    const parsed = result?.status === 'success' ? WebpageResultSchema.safeParse(result.value) : undefined;
    const sameRun = evidence.runId === report.runId && calls.every(call => call.runId === report.runId && call.origin === evidence.origin && report.calls.some(item => item.callId === call.callId && item.status === call.status));
    if (!sameRun || calls.length !== 2 || toolCalls.length !== 1 || tool?.status !== 'completed' || !parsed?.success || parsed.data.callId !== tool.callId) return verdict('failure', 'TOOL_EVIDENCE_MISSING', '缺少关联本次模型请求的可信网页读取记录，模型自述不能通过。');
    const page = parsed.data;
    if (normalizeTaskUrl(page.requestedUrl) !== normalizeTaskUrl(args.url) || !page.title.trim() || !page.textContent.trim()) return verdict('failure', 'TOOL_SOURCE_CONTENT', '实际来源必须匹配模型提出的目标 URL，并且标题与正文均非空。');
    return verdict('success', 'TOOL_SOURCE_PASSED', '本次模型提出了一条有效工具请求，程序真实读取了指定页并取得标题和正文。结果仅显示，没有第二次模型调用。');
  } };
  const cases = (input: FixedInput): CasePlan[] => [{ caseId: 'python-tutorial-source', slotId: 'webpage', seed: 'independent-tool-attempt', input: structuredClone(input), scenarioConfig: {} }];
  const profile: ExecutionProfile = { level: { id: level.id, version: level.version }, origin: 'production', scenario: level.scenario, evaluator: level.evaluator, scenarioConfig: {}, evaluatorConfig: {}, cases: cases(callToolsInput()), evaluation: level.evaluation, limits: level.challenge.limits, allowedPurposes: level.allowedPurposes, requiredEvidenceOrigin: 'real', dependencies: [dependency('level', level, level), dependency('scenario', level.scenario, { kind: 'fixed-model-input', version: '1.0.0' }), dependency('evaluator', level.evaluator, { rule: level.challenge.goal, restrictions: level.challenge.restrictions, targetUrl: TOOL_TASK_URL }), dependency('view', { id: level.authoring.view.kind, version: level.authoring.view.version }, { kind: level.authoring.view.kind, version: level.authoring.view.version, slots: level.authoring.rules.editableSlots }), ...[...content.teaching, ...content.hints].map(item => dependency('resource', item, item))] };
  return { public: content, environment: createModelInputEnvironment(), judge, profile, resolveCases(input, purpose) {
    const problem = callToolsInputProblem(input);
    if (problem || purpose !== 'evaluation') return { ok: false, diagnostics: [{ code: 'CALL_TOOLS_INPUT', message: problem?.message ?? '本关每次独立运行并判定，不增加自由试运行入口。', path: ['input', problem?.field ?? 'purpose'], source: 'configuration', severity: 'error', retryable: false }] };
    return { ok: true, value: cases(input) };
  } };
}
