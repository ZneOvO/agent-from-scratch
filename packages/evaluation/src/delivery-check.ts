// 会话关卡交付检查的公共部分：记录对不对得上、每次运行是不是真的跑完、成绩怎么汇总。
// 一关自己的规则（作品该是什么样）写成 DeliveryRule，登记在 session-delivery.ts。
// 只读本地后端核对过的固定快照，不调用模型和工具。
import { EvaluationReportSchema, ModelRequestSchema, SubmissionSnapshotSchema, sha256Hex, ArchivedCallSchema, ArchivedGroupSchema, ArchivedReportSchema } from '@agent-learning/contracts';
import type { Diagnostic, EvaluationReport, ModelRequest, SessionMessageGroup, SessionSubmissionService, SubmissionReport, SubmissionRun, SubmissionSnapshot, SubmissionWork, SubmissionWorkResult } from '@agent-learning/contracts';
import { configurationFingerprint, sessionContentDigest } from '../../authoring/src';
import { stableJson } from '../../capabilities/src/schema';
import type { SessionLevelDefinition } from '../../levels/src/session-level';

export interface DeliveryCheckOptions { requiredOrigin?: 'real' | 'test'; now?: () => Date }
export const contentBytesDigest = (value: unknown): string => sha256Hex(JSON.stringify(value));
/** 检查一份作品时能用到的东西。 */
export interface WorkInspection {
  readonly snapshot: SubmissionSnapshot; readonly work: SubmissionWork; readonly topic: string; readonly origin: 'real' | 'test';
  /** 关卡定义里声明的每种运行，按 role 取。 */
  run(role: string): SubmissionRun;
  /** 成品是哪次运行，和做它时发给模型的消息。 */
  readonly final: SubmissionRun; readonly finalRequest: ModelRequest | undefined;
  find(kind: string, runId: string, callId?: string): SubmissionWork['evidence'][number] | undefined;
  /** 这组对话有核对过的记录。 */
  verifiedGroup(group: SessionMessageGroup): boolean;
  /** 这组对话原样出现在做成品时的请求里。 */
  inFinalRequest(group: SessionMessageGroup): boolean;
  /** 材料不全：不给成绩。 */
  incomplete(message: string, path?: string[]): void;
  /** 材料齐了，但不符合要求：没通过。 */
  reject(code: string, message: string, path?: string[]): void;
  add(diagnostics: readonly Diagnostic[]): void;
}
export interface DeliveryRule {
  readonly definition: SessionLevelDefinition;
  readonly texts: {
    /** 没有选齐要交的运行。 */ missingRuns: string;
    /** 找不到做成品时发给模型的消息。 */ missingRequest: string;
    /** 几次运行用的方案不一样。 */ mixedConfiguration: string;
    passed: string; notPassed: string;
  };
  /** 这一关自己的规则。公共检查做完以后才调用。 */
  check(inspection: WorkInspection): void | Promise<void>;
}
const diagnostic = (code: string, message: string, path: string[]): Diagnostic => ({ code, message, path, source: 'solution', severity: 'error', retryable: false });

export function createDeliveryCheck(rule: DeliveryRule, options: DeliveryCheckOptions = {}): SessionSubmissionService {
  const { definition, texts } = rule, { level } = definition, origin = options.requiredOrigin ?? 'real', roles = definition.delivery.runs.map(item => item.role);
  async function checkWork(snapshot: SubmissionSnapshot, work: SubmissionWork): Promise<SubmissionWorkResult> {
    const { topic } = work, final = work.runs.at(-1)!, failures: Diagnostic[] = [], missing: Diagnostic[] = [];
    const incomplete = (message: string, path: string[] = []) => { missing.push(diagnostic('SESSION_MATERIAL_INCOMPLETE', message, [topic, ...path])); };
    const reject = (code: string, message: string, path: string[] = []) => { failures.push(diagnostic(code, message, [topic, ...path])); };
    const result = (): SubmissionWorkResult => ({ topic, agentSessionId: work.agentSessionId, runId: final.runId, status: missing.length ? 'incomplete' : failures.length ? 'not_passed' : 'passed', diagnostics: [...missing, ...failures], freeTextSemanticsVerified: false });
    if (stableJson(work.runs.map(run => run.role)) !== stableJson(roles)) { incomplete(texts.missingRuns); return result(); }
    const finalRequest = final.request, evidence = new Map(work.evidence.map(item => [item.envelope.payload.envelopeId, item]));
    for (const item of work.evidence) {
      const payload = item.envelope.payload;
      if (payload.origin !== origin || payload.workspaceId !== snapshot.workspaceId || payload.agentSessionId !== work.agentSessionId || payload.contentDigest !== await sessionContentDigest(item.content) || payload.parentEnvelopeIds.some(id => !evidence.has(id))) incomplete('这份作品的运行记录对不上：来源、所属会话或内容不完整。', ['evidence', payload.envelopeId]);
    }
    const find: WorkInspection['find'] = (kind, runId, callId) => work.evidence.find(item => item.envelope.payload.kind === kind && item.envelope.payload.runId === runId && (!callId || item.envelope.payload.callId === callId));
    // 成品最要紧，先查它。
    for (const run of [...work.runs].reverse()) {
      if (run.response.completion !== 'complete' || run.response.finishReason !== 'stop' || run.response.message.tool_calls?.length) incomplete('这次的回答没写完（被截断或还在请求工具），不能当作品。');
      const proof = find('call', run.runId, run.callId), call = ArchivedCallSchema.safeParse(proof?.content), report = ArchivedReportSchema.safeParse(find('report', run.runId)?.content);
      if (!call.success || !report.success || run.report.status !== 'completed' || run.report.runId !== run.runId || stableJson(report.data.report) !== stableJson(run.report) || call.data.record.kind !== 'model' || call.data.record.origin !== origin || call.data.record.status !== 'completed' || call.data.record.callId !== run.callId || call.data.record.runId !== run.runId || !run.report.calls.some(record => stableJson(record) === stableJson(call.data.record)) || stableJson(call.data.response) !== stableJson(run.response)) { incomplete('找不到这次运行的回答，或者这次运行没有正常结束。'); continue; }
      if (run.response.message.content !== run.output) incomplete('作品要用模型原本的回答，不能换成别的文字。');
      const actualRequest = ModelRequestSchema.safeParse(call.data.request && typeof call.data.request === 'object' ? Reflect.get(call.data.request, 'request') : undefined);
      // 0.5.0 的快照只带成品那次的请求。
      if (!actualRequest.success || (run === final || run.request) && stableJson(actualRequest.data) !== stableJson(run.request)) incomplete(texts.missingRequest);
      if (call.data.configuration.levelId !== snapshot.levelId || call.data.configuration.levelVersion !== level.version || proof!.envelope.payload.configurationFingerprint !== snapshot.configurationFingerprint || await configurationFingerprint(call.data.configuration) !== snapshot.configurationFingerprint || await configurationFingerprint(report.data.configuration) !== snapshot.configurationFingerprint) reject('SESSION_WORK_CONFIGURATION', texts.mixedConfiguration);
      if (!call.data.record.requestRef || !call.data.record.resultRef || contentBytesDigest(call.data.request) !== call.data.record.requestRef.digest || contentBytesDigest(call.data.response) !== call.data.record.resultRef.digest) incomplete('运行记录和作品对不上。');
    }
    await rule.check({
      snapshot, work, topic, origin, final, finalRequest, find, incomplete, reject,
      run: role => { const run = work.runs.find(item => item.role === role); if (!run) throw new Error(`SESSION_SCOPE: ${role}`); return run; },
      // 先认编号，再校验内容。每段对话都把所有记录校验一遍，读过十几份资料的会话要卡好几秒。
      verifiedGroup: group => !work.history.unverifiableGroupIds.includes(group.messageGroupId) && work.evidence.some(item => { if (item.envelope.payload.kind !== 'group' || item.envelope.payload.messageGroupId !== group.messageGroupId) return false; const data = ArchivedGroupSchema.safeParse(item.content); return data.success && stableJson(data.data.group) === stableJson(group); }),
      inFinalRequest: group => !!finalRequest && finalRequest.messages.some((_message, index) => stableJson(finalRequest.messages.slice(index, index + group.messages.length)) === stableJson(group.messages)),
      add: items => { failures.push(...items.map(item => ({ ...item, path: [topic, ...item.path] }))); },
    });
    return result();
  }
  return { async check(raw) {
    const snapshot = SubmissionSnapshotSchema.parse(raw), now = (options.now?.() ?? new Date()).toISOString();
    if (snapshot.levelId !== level.id || stableJson(snapshot.works.map(work => work.topic)) !== stableJson(definition.topics.map(topic => topic.id))) throw new Error('SESSION_SCOPE');
    const works = await Promise.all(snapshot.works.map(work => checkWork(snapshot, work)));
    const status = works.some(work => work.status === 'incomplete') ? 'incomplete' : works.every(work => work.status === 'passed') ? 'passed' : 'not_passed';
    const report: SubmissionReport = { schemaVersion: '1.0.0', submissionId: snapshot.submissionId, reportId: crypto.randomUUID(), configurationFingerprint: snapshot.configurationFingerprint, status, works, createdAt: now };
    const diagnostics = works.flatMap(work => work.diagnostics), anchor = works[0]!.runId;
    const input = { inputVersion: '1.0.0' as const, task: { submissionId: snapshot.submissionId }, messages: [], conversationRevisionId: null, conversationGeneration: null };
    const casePlan = { caseId: level.evaluator.id, slotId: 'combined', seed: 'fixed-actual-works', input, scenarioConfig: {} };
    const attemptId = crypto.randomUUID(), outcome = status === 'passed' ? 'success' as const : 'failure' as const;
    const formal = { evaluationId: snapshot.submissionId, snapshot: { snapshotId: snapshot.submissionId, createdAt: snapshot.createdAt, levelId: snapshot.levelId, levelVersion: level.version, solution: snapshot.solution, program: snapshot.program, sourceMap: snapshot.program.sourceMap, bindings: snapshot.bindings, dependencies: snapshot.program.dependencies, fixedInput: input, cases: [casePlan], scenario: level.scenario, evaluator: level.evaluator, rule: level.evaluation, sessionSubmission: snapshot }, slots: [{ caseId: casePlan.caseId, slotId: casePlan.slotId, seed: casePlan.seed, input, attempts: [{ attemptId, runId: anchor, startedAt: now, endedAt: now, judgement: null, evidence: null, cleanup: null, diagnostics }], acceptedResult: status === 'incomplete' ? null : { evaluationId: snapshot.submissionId, slotId: 'combined', attemptId, runId: anchor, outcome, summary: status === 'passed' ? texts.passed : texts.notPassed, evidenceId: snapshot.submissionId, acceptedAt: now } }], diagnostics, createdAt: now, updatedAt: now };
    const evaluationReport: EvaluationReport = EvaluationReportSchema.parse(status === 'incomplete' ? { ...formal, status: 'incomplete', conclusion: null } : { ...formal, status: 'completed', conclusion: status === 'passed' ? 'passed' : 'not_passed' });
    return { report, evaluationReport };
  } };
}
