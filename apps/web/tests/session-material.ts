/** 会话存储测试用的材料：一段对话、它的记录，和一份成绩。信封照 0.5.0 的写法带着签名字段，顺便守住旧存档读得出来。 */
import * as C from '@agent-learning/contracts';
import { sessionContentDigest } from "../../../packages/authoring/src";
import { fixtureIncompleteEvaluation, fixtureModelResponse, fixtureProgram, fixtureRunReport, fixtureSolution, fixtureTime } from '../../../packages/contracts/fixtures';
export const version = C.SESSION_CONTROL_VERSION;
export const fingerprint = 'a'.repeat(64);
export const makeSession = (agentSessionId = 'session-a', workspaceId = 'workspace-a'): C.AgentSession => ({ schemaVersion: version, workspaceId, agentSessionId, levelId: 'session-control', name: agentSessionId, topic: 'arithmetic', revision: 0, createdAt: fixtureTime, updatedAt: fixtureTime });
export const makeInput = (session: C.AgentSession): C.SessionInput => ({ workspaceId: session.workspaceId, agentSessionId: session.agentSessionId, inputId: 'input-a', commandId: 'command-a', kind: 'initial', source: 'manual', text: 'learn', state: 'pending', revision: 0, sequence: 1, acceptedAt: fixtureTime, runId: null, consumedByRunId: null, effectiveCallId: null });
export const makeIdentity = (session: C.AgentSession): C.SessionExecutionIdentity => ({ workspaceId: session.workspaceId, agentSessionId: session.agentSessionId, runId: 'run-a', runChainId: 'chain-a', runLeaseFence: 1, configurationFingerprint: fingerprint });
export async function consumptionFor(identity: C.SessionExecutionIdentity, input: C.SessionInput): Promise<C.InputConsumption> {
  const material = { ...identity, consumptionId: 'consume-' + identity.runId, boundaryId: 'initial', inputs: [{ ...input, state: 'consumed' as const, consumedByRunId: identity.runId }], savedRevision: 0, persisted: true as const };
  return { ...material, digest: await sessionContentDigest(material) };
}
export async function bundleFor(identity: C.SessionExecutionIdentity, consumption: C.InputConsumption): Promise<C.SessionCheckpointBundle> {
  const messages: C.Message[] = [{ messageId: 'user-a', role: 'user', content: consumption.inputs[0]!.text }, { messageId: 'answer-a', role: 'assistant', content: 'complete answer' }];
  const group: C.SessionMessageGroup = { ...identity, messageGroupId: 'group-' + identity.runId, callId: 'call-a', kind: 'answer', messages, inputIds: consumption.inputs.map(i => i.inputId), sourceCallIds: ['call-a'], parentGroupIds: [], contentDigest: await sessionContentDigest(messages) };
  const material = { ...identity, checkpointId: 'checkpoint-' + identity.runId, expectedRevision: 0, nextRevision: 1, group, consumptions: [consumption] };
  const checkpoint = { ...material, digest: await sessionContentDigest(material) };
  const content = C.NonSensitiveObjectSchema.parse({ request: { messages }, fullText: 'complete source text' });
  const evidence: C.SessionCheckpointBundle['evidence'] = [{ content, envelope: { algorithm: 'HMAC-SHA256', keyId: 'fixture-key', authenticationTag: 'b'.repeat(64), payload: { ...identity, schemaVersion: version, envelopeId: 'envelope-' + identity.runId, kind: 'request', origin: 'test', messageGroupId: group.messageGroupId, callId: 'call-a', contentDigest: await sessionContentDigest(content), requestGroupIds: [], parentEnvelopeIds: [], program: fixtureProgram, bindings: fixtureSolution.bindings, limits: C.sessionControlLimits(), issuedAt: fixtureTime } } }];
  return { checkpoint, evidence, archiveDigest: await sessionContentDigest({ checkpoint, evidence }) };
}
export function submissionFor(arithmetic: C.SessionArchive, conditionals: C.SessionArchive): C.SessionSubmissionResponse {
  const work = (archive: C.SessionArchive) => {
    const runId = archive.history.groups[0]!.runId, callId = archive.history.groups[0]!.callId;
    const report = C.RunReportSchema.parse({ ...fixtureRunReport, runId, calls: [{ callId, runId, agentId: 'agent', activationId: 'activation', bindingId: 'model-main', kind: 'model', origin: 'test', requestedAt: fixtureTime, completedAt: fixtureTime, requestRef: { contentId: 'request-' + runId, digest: 'a'.repeat(64), mediaType: 'application/json', byteLength: 2 }, resultRef: { contentId: 'response-' + runId, digest: 'b'.repeat(64), mediaType: 'application/json', byteLength: 2 }, status: 'completed', finishReason: 'stop', error: null }] });
    const response = { ...fixtureModelResponse, callId };
    return { topic: archive.session.topic, agentSessionId: archive.session.agentSessionId, finalRunId: runId, exerciseRunId: runId, finalCallId: callId, exerciseCallId: callId, finalOutput: 'answer', exerciseOutput: 'practice', configurationFingerprint: fingerprint, finalReport: report, exerciseReport: report, finalRequest: { bindingId: 'model-main', messages: archive.history.messages, maxOutputTokens: 4096, tools: [], requiredCapabilities: [] }, finalResponse: response, exerciseResponse: response, history: archive.history, evidence: archive.evidence };
  };
  const snapshot = C.SubmissionSnapshotSchema.parse({ schemaVersion: version, submissionId: 'grade-a', commandId: 'deliver-a', workspaceId: arithmetic.session.workspaceId, levelId: 'session-control', configurationFingerprint: fingerprint, solution: fixtureSolution, program: fixtureProgram, bindings: fixtureSolution.bindings, limits: C.sessionControlLimits(), createdAt: fixtureTime, arithmetic: work(arithmetic), conditionals: work(conditionals) });
  const evaluation = structuredClone(fixtureIncompleteEvaluation);
  evaluation.evaluationId = snapshot.submissionId; evaluation.snapshot.levelId = snapshot.levelId; evaluation.snapshot.sessionSubmission = snapshot;
  const attempt = { attemptId: 'combined-check', runId: snapshot.arithmetic.finalRunId, startedAt: fixtureTime, endedAt: fixtureTime, judgement: null, evidence: null, cleanup: null, diagnostics: [] };
  evaluation.slots[0]!.attempts = [attempt]; evaluation.slots[0]!.acceptedResult = { evaluationId: snapshot.submissionId, slotId: evaluation.slots[0]!.slotId, attemptId: attempt.attemptId, runId: attempt.runId, outcome: 'success', summary: 'Both fixed works passed.', evidenceId: 'combined-evidence', acceptedAt: fixtureTime };
  const evaluationReport = C.EvaluationReportSchema.parse({ ...evaluation, status: 'completed', conclusion: 'passed' });
  const result = (topic: 'arithmetic' | 'conditionals') => ({ topic, agentSessionId: snapshot[topic].agentSessionId, runId: snapshot[topic].finalRunId, status: 'passed', diagnostics: [], freeTextSemanticsVerified: false });
  return C.SessionSubmissionResponseSchema.parse({ schemaVersion: version, snapshot, report: { schemaVersion: version, submissionId: snapshot.submissionId, reportId: 'grade-report', configurationFingerprint: fingerprint, status: 'passed', arithmetic: result('arithmetic'), conditionals: result('conditionals'), createdAt: fixtureTime }, evaluationReport });
}
