import { createHash, randomUUID } from 'node:crypto';
import { BindingSpecSchema, EvaluationReportSchema, ModelRequestSchema, SubmissionSnapshotSchema, ToolInvocationSchema, ToolResultSchema, WebpageResultSchema } from '@agent-learning/contracts';
import type { Diagnostic, EvaluationReport, SessionMessageGroup, SubmissionReport, SubmissionSnapshot } from '@agent-learning/contracts';
import { configurationFingerprint, sessionContentDigest } from '../../authoring/src';
import { stableJson } from '../../capabilities/src/schema';
import { parseSessionArtifact, compareSessionArtifacts } from '../../levels/src/session-artifact';
import { BUILD_LOOP_URLS } from '../../levels/src/build-loop';
import { normalizeTaskUrl } from '../../levels/src/call-tools';
import { ArchivedCallSchema, ArchivedGroupSchema, ArchivedReportSchema, ArchivedRequestSchema } from '../../../apps/server/src/agent-sessions/authentication';
import type { SessionSubmissionService } from '../../../apps/server/src/agent-sessions/submission';

const diagnostic = (code: string, message: string, path: string[]): Diagnostic => ({ code, message, path, source: 'solution', severity: 'error', retryable: false });
const bytesDigest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
/** The only ingress is n02's fixed snapshot assembled from authenticator.verify's trusted items.
 * This pure service has no key, signing endpoint, model/tool adapter or runtime handle. */
export function createSessionSubmissionService(options: { requiredOrigin?: 'real' | 'test'; now?: () => Date } = {}): SessionSubmissionService {
  const origin = options.requiredOrigin ?? 'real';
  async function checkWork(snapshot: SubmissionSnapshot, topic: 'arithmetic' | 'conditionals'): Promise<SubmissionReport['arithmetic']> {
    const work = snapshot[topic], failures: Diagnostic[] = [], missing: Diagnostic[] = [];
    const incomplete = (message: string, path: string[] = []) => missing.push(diagnostic('SESSION_MATERIAL_INCOMPLETE', message, [topic, ...path]));
    const reject = (code: string, message: string, path: string[] = []) => failures.push(diagnostic(code, message, [topic, ...path]));
    if (snapshot.levelId !== 'session-control') reject('SESSION_WORK_CONFIGURATION', '这份作品不属于第五关。');
    const evidence = new Map(work.evidence.map(item => [item.envelope.payload.envelopeId, item]));
    for (const item of work.evidence) {
      const payload = item.envelope.payload;
      if (payload.origin !== origin || payload.workspaceId !== snapshot.workspaceId || payload.agentSessionId !== work.agentSessionId || payload.contentDigest !== await sessionContentDigest(item.content) || payload.parentEnvelopeIds.some(id => !evidence.has(id))) incomplete('这份作品的运行记录对不上：来源、所属会话或内容不完整。', ['evidence', payload.envelopeId]);
    }
    const find = (kind: string, runId: string, callId?: string) => work.evidence.find(item => item.envelope.payload.kind === kind && item.envelope.payload.runId === runId && (!callId || item.envelope.payload.callId === callId));
    const verifiedGroup = (group: SessionMessageGroup) => !work.history.unverifiableGroupIds.includes(group.messageGroupId) && work.evidence.some(item => { const data = ArchivedGroupSchema.safeParse(item.content); return item.envelope.payload.kind === 'group' && item.envelope.payload.messageGroupId === group.messageGroupId && data.success && stableJson(data.data.group) === stableJson(group); });
    const inRequest = (group: SessionMessageGroup) => work.finalRequest.messages.some((_message, index) => stableJson(work.finalRequest.messages.slice(index, index + group.messages.length)) === stableJson(group.messages));
    for (const selected of [{ runId: work.finalRunId, callId: work.finalCallId, report: work.finalReport, response: work.finalResponse, output: work.finalOutput }, { runId: work.exerciseRunId, callId: work.exerciseCallId, report: work.exerciseReport, response: work.exerciseResponse, output: work.exerciseOutput }]) {
      if (selected.response.completion !== 'complete' || selected.response.finishReason !== 'stop' || selected.response.message.tool_calls?.length) incomplete('这次的回答没写完（被截断或还在请求工具），不能当作品。');
      const proof = find('call', selected.runId, selected.callId), signedReport = find('report', selected.runId);
      const call = ArchivedCallSchema.safeParse(proof?.content), report = ArchivedReportSchema.safeParse(signedReport?.content);
      if (!call.success || !report.success || selected.report.status !== 'completed' || selected.report.runId !== selected.runId || stableJson(report.data.report) !== stableJson(selected.report) || call.data.record.kind !== 'model' || call.data.record.origin !== origin || call.data.record.status !== 'completed' || call.data.record.callId !== selected.callId || call.data.record.runId !== selected.runId || !selected.report.calls.some(record => stableJson(record) === stableJson(call.data.record)) || stableJson(call.data.response) !== stableJson(selected.response)) { incomplete('找不到这次运行的回答，或者这次运行没有正常结束。'); continue; }
      if (selected.response.message.content !== selected.output) incomplete('作品要用模型原本的回答，不能换成别的文字。');
      const actualRequest = ModelRequestSchema.safeParse(call.data.request && typeof call.data.request === 'object' ? Reflect.get(call.data.request, 'request') : undefined);
      if (!actualRequest.success || selected.runId === work.finalRunId && stableJson(actualRequest.data) !== stableJson(work.finalRequest)) incomplete('找不到做自测卷时发给模型的消息记录。');
      if (call.data.configuration.levelId !== snapshot.levelId || call.data.configuration.levelVersion !== '1.0.0' || proof!.envelope.payload.configurationFingerprint !== snapshot.configurationFingerprint || await configurationFingerprint(call.data.configuration) !== snapshot.configurationFingerprint || await configurationFingerprint(report.data.configuration) !== snapshot.configurationFingerprint) reject('SESSION_WORK_CONFIGURATION', '练习卷和自测卷要用同一个方案、都在第 5 轮做。');
      if (!call.data.record.requestRef || !call.data.record.resultRef || bytesDigest(call.data.request) !== call.data.record.requestRef.digest || bytesDigest(call.data.response) !== call.data.record.resultRef.digest) incomplete('运行记录和作品对不上。');
    }
    if (work.finalRunId === work.exerciseRunId) reject('SESSION_EXERCISE_RUN', '练习卷和自测卷要来自两次不同的运行。');
    const exerciseGroup = work.history.groups.find(group => group.runId === work.exerciseRunId && group.callId === work.exerciseCallId && group.kind === 'answer');
    const finalGroup = work.history.groups.find(group => group.runId === work.finalRunId && group.callId === work.finalCallId && group.kind === 'answer');
    const request = ArchivedRequestSchema.safeParse(find('request', work.finalRunId, work.finalCallId)?.content);
    if (!exerciseGroup || !finalGroup || !verifiedGroup(exerciseGroup) || !verifiedGroup(finalGroup) || !request.success || stableJson(request.data.request) !== stableJson(work.finalRequest) || !request.data.groupIds.includes(exerciseGroup.messageGroupId) || !inRequest(exerciseGroup) || !exerciseGroup.messages.some(message => message.role === 'assistant' && message.content === work.exerciseOutput)) incomplete('练习卷要先存进会话，做自测卷时再载入给模型。检查“保存会话”和“载入会话”的接线。', ['exerciseRunId']);
    let pageFound = false, wrongPageProven = false;
    for (const group of work.history.groups) {
      if (group.kind !== 'toolBatch' || !verifiedGroup(group) || !inRequest(group) || !request.success || !request.data.groupIds.includes(group.messageGroupId)) continue;
      for (const callId of group.sourceCallIds) {
        const data = ArchivedCallSchema.safeParse(work.evidence.find(item => item.envelope.payload.kind === 'call' && item.envelope.payload.callId === callId)?.content);
        if (!data.success) continue;
        const tool = ToolResultSchema.safeParse(data.data.response), raw = data.data.request;
        const binding = BindingSpecSchema.safeParse(raw && typeof raw === 'object' ? Reflect.get(raw, 'binding') : undefined), invocation = ToolInvocationSchema.safeParse(raw && typeof raw === 'object' ? Reflect.get(raw, 'request') : undefined);
        if (!binding.success || binding.data.kind !== 'tool' || binding.data.tool !== 'read_webpage' || binding.data.version !== '1.0.0' || !invocation.success || invocation.data.bindingId !== binding.data.bindingId || !tool.success || tool.data.status !== 'success' || data.data.record.status !== 'completed' || data.data.record.origin !== origin || tool.data.callId !== callId) continue;
        const page = WebpageResultSchema.safeParse(tool.data.value);
        let argumentsValue: unknown; try { argumentsValue = JSON.parse(invocation.data.request.function.arguments); } catch { continue; }
        const requestedUrl = argumentsValue && typeof argumentsValue === 'object' ? Reflect.get(argumentsValue, 'url') : undefined;
        if (!page.success || typeof requestedUrl !== 'string' || normalizeTaskUrl(page.data.requestedUrl) !== normalizeTaskUrl(requestedUrl) || !page.data.title.trim() || !page.data.textContent.trim() || page.data.callId !== callId || bytesDigest({ title: page.data.title, textContent: page.data.textContent, blocks: page.data.blocks }) !== page.data.contentDigest || !group.messages.some(message => message.role === 'tool' && message.tool_call_id === tool.data.tool_call_id)) continue;
        if (normalizeTaskUrl(requestedUrl) !== normalizeTaskUrl(BUILD_LOOP_URLS[topic])) { wrongPageProven = true; continue; }
        // n02 verified exact ToolResult projection and controlled redirects before this fixed ingress.
        pageFound = true;
      }
    }
    if (!pageFound) {
      if (wrongPageProven) reject('SESSION_SOURCE_RULE', '模型读的是别的网页，要读这个主题指定的教程。', ['sourceUrls']);
      else incomplete('没找到读取指定教程的记录。练习卷那次运行要让模型读教程，并把读到的内容存进会话。', ['sourceUrls']);
    }
    const final = parseSessionArtifact(work.finalOutput, { kind: 'self-test', topic }), exercise = parseSessionArtifact(work.exerciseOutput, { kind: 'exercise', topic });
    for (const [kind, parsed] of [['final', final], ['exercise', exercise]] as const) if (!parsed.ok) for (const item of parsed.diagnostics) failures.push({ ...item, path: [topic, kind, ...item.path] });
    if (final.ok && exercise.ok) failures.push(...compareSessionArtifacts(exercise.value, final.value).map(item => ({ ...item, path: [topic, ...item.path] })));
    return { topic, agentSessionId: work.agentSessionId, runId: work.finalRunId, status: missing.length ? 'incomplete' : failures.length ? 'not_passed' : 'passed', diagnostics: [...missing, ...failures], freeTextSemanticsVerified: false };
  }
  return { async check(raw) {
    const snapshot = SubmissionSnapshotSchema.parse(raw), now = (options.now?.() ?? new Date()).toISOString();
    const arithmetic = await checkWork(snapshot, 'arithmetic'), conditionals = await checkWork(snapshot, 'conditionals');
    const status = [arithmetic, conditionals].some(work => work.status === 'incomplete') ? 'incomplete' : [arithmetic, conditionals].every(work => work.status === 'passed') ? 'passed' : 'not_passed';
    const report: SubmissionReport = { schemaVersion: '1.0.0', submissionId: snapshot.submissionId, reportId: randomUUID(), configurationFingerprint: snapshot.configurationFingerprint, status, arithmetic, conditionals, createdAt: now };
    const diagnostics = [...arithmetic.diagnostics, ...conditionals.diagnostics];
    const input = { inputVersion: '1.0.0' as const, task: { submissionId: snapshot.submissionId }, messages: [], conversationRevisionId: null, conversationGeneration: null };
    const casePlan = { caseId: 'session-two-works', slotId: 'combined', seed: 'fixed-actual-works', input, scenarioConfig: {} };
    const attemptId = randomUUID(), outcome = status === 'passed' ? 'success' as const : 'failure' as const;
    const formal = { evaluationId: snapshot.submissionId, snapshot: { snapshotId: snapshot.submissionId, createdAt: snapshot.createdAt, levelId: snapshot.levelId, levelVersion: '1.0.0', solution: snapshot.solution, program: snapshot.program, sourceMap: snapshot.program.sourceMap, bindings: snapshot.bindings, dependencies: snapshot.program.dependencies, fixedInput: input, cases: [casePlan], scenario: { id: 'session-controlled-input', version: '1.0.0' }, evaluator: { id: 'session-two-works', version: '1.0.0' }, rule: { trials: 1, requiredSuccesses: 1 }, sessionSubmission: snapshot }, slots: [{ caseId: casePlan.caseId, slotId: casePlan.slotId, seed: casePlan.seed, input, attempts: [{ attemptId, runId: snapshot.arithmetic.finalRunId, startedAt: now, endedAt: now, judgement: null, evidence: null, cleanup: null, diagnostics }], acceptedResult: status === 'incomplete' ? null : { evaluationId: snapshot.submissionId, slotId: 'combined', attemptId, runId: snapshot.arithmetic.finalRunId, outcome, summary: status === 'passed' ? 'A 和 B 的作品都通过了：固定题答对了，自测卷沿用了练习卷，资料也来自指定教程。' : '作品还有地方不符合要求，看下面每个会话的说明。', evidenceId: snapshot.submissionId, acceptedAt: now } }], diagnostics, createdAt: now, updatedAt: now };
    const evaluationReport: EvaluationReport = EvaluationReportSchema.parse(status === 'incomplete' ? { ...formal, status: 'incomplete', conclusion: null } : { ...formal, status: 'completed', conclusion: status === 'passed' ? 'passed' : 'not_passed' });
    return { report, evaluationReport };
  } };
}
