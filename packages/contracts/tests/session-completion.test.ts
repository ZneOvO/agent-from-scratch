import { expect, it } from 'vitest';
import { CompletionSnapshotSchema, EvaluationReportSchema, SessionSubmissionResponseSchema, SubmissionSnapshotSchema, finalRun } from '../src';
import type { SubmissionWork } from '../src';
import { fixtureIncompleteEvaluation, fixtureModelResponse, fixtureRunReport, fixtureTime } from '../fixtures';

function combined() {
  const evaluation = structuredClone(fixtureIncompleteEvaluation);
  const work = (topic: 'arithmetic' | 'conditionals') => {
    const runId = `actual-${topic}`, callId = `call-${topic}`;
    const report = { ...structuredClone(fixtureRunReport), runId, calls: [{ callId, runId, agentId: 'agent', activationId: 'activation', bindingId: 'model', kind: 'model', origin: 'test', requestedAt: fixtureTime, completedAt: fixtureTime, requestRef: { contentId: 'request', digest: 'a'.repeat(64), mediaType: 'application/json', byteLength: 2 }, resultRef: { contentId: 'response', digest: 'b'.repeat(64), mediaType: 'application/json', byteLength: 2 }, status: 'completed', finishReason: 'stop', error: null }] };
    const response = { ...fixtureModelResponse, callId };
    return { topic, agentSessionId: topic, finalRunId: runId, exerciseRunId: runId, finalCallId: callId, exerciseCallId: callId, finalOutput: 'answer', exerciseOutput: 'answer', configurationFingerprint: 'f'.repeat(64), finalReport: report, exerciseReport: report, finalRequest: { bindingId: 'model', messages: [{ role: 'user', content: topic }], maxOutputTokens: 512, tools: [], requiredCapabilities: [] }, finalResponse: response, exerciseResponse: response, history: { workspaceId: 'workspace', agentSessionId: topic, revision: 0, groups: [], messages: [], unverifiableGroupIds: [] }, evidence: [] };
  };
  const snapshot = SubmissionSnapshotSchema.parse({ schemaVersion: '1.0.0', submissionId: evaluation.evaluationId, commandId: 'submit', workspaceId: 'workspace', levelId: evaluation.snapshot.levelId, configurationFingerprint: 'f'.repeat(64), solution: evaluation.snapshot.solution, program: evaluation.snapshot.program, bindings: evaluation.snapshot.bindings, limits: { maxSteps: 256, maxModelCalls: 6, maxToolCalls: 4, maxDurationMs: 600000, maxContextCodePoints: 290816, maxInputCodePoints: 2000, maxSystemCodePoints: 2000, maxUserCodePoints: 2000, maxOutputTokens: 4096, modelTimeoutMs: 120000, toolTimeoutMs: 30000, maxDownloadBytes: 2097152, maxDecodedBytes: 2097152, maxRedirects: 5 }, createdAt: fixtureTime, arithmetic: work('arithmetic'), conditionals: work('conditionals') });
  evaluation.snapshot.sessionSubmission = snapshot;
  const attempt = { attemptId: 'combined-check', runId: finalRun(snapshot.works[0]!).runId, startedAt: fixtureTime, endedAt: fixtureTime, judgement: null, evidence: null, cleanup: null, diagnostics: [] };
  evaluation.slots[0]!.attempts = [attempt];
  evaluation.slots[0]!.acceptedResult = { evaluationId: evaluation.evaluationId, slotId: evaluation.slots[0]!.slotId, attemptId: attempt.attemptId, runId: attempt.runId, outcome: 'success', summary: 'Both actual works passed.', evidenceId: 'combined-evidence', acceptedAt: fixtureTime };
  const formal = EvaluationReportSchema.parse({ ...evaluation, status: 'completed', conclusion: 'passed' });
  const result = (work: SubmissionWork) => ({ topic: work.topic, agentSessionId: work.agentSessionId, runId: finalRun(work).runId, status: 'passed', diagnostics: [], freeTextSemanticsVerified: false });
  const response = SessionSubmissionResponseSchema.parse({ schemaVersion: '1.0.0', snapshot, report: { schemaVersion: '1.0.0', submissionId: snapshot.submissionId, reportId: 'grade', configurationFingerprint: snapshot.configurationFingerprint, status: 'passed', works: snapshot.works.map(result), createdAt: fixtureTime }, evaluationReport: formal });
  return response;
}
it('retains both actual works through the original completion snapshot and strict 1/1', () => {
  const value = combined();
  const completion = CompletionSnapshotSchema.parse({ snapshotId: 'completion', evaluationId: value.evaluationReport!.evaluationId, evaluationSnapshot: value.evaluationReport!.snapshot, levelId: value.snapshot.levelId, levelVersion: value.evaluationReport!.snapshot.levelVersion, passedEvidenceSummary: 'both works', rewards: [], createdAt: fixtureTime });
  expect(finalRun(completion.evaluationSnapshot.sessionSubmission!.works[1]!).runId).toBe('actual-conditionals');
  expect(value.evaluationReport!.slots[0]!.acceptedResult!.runId).toBe('actual-arithmetic');
  expect(EvaluationReportSchema.safeParse({ ...value.evaluationReport, snapshot: { ...value.evaluationReport!.snapshot, rule: { trials: 2, requiredSuccesses: 2 } } }).success).toBe(false);
});
it('rejects a synthetic anchor, incomplete B, changed material and mismatched combination grade', () => {
  const value = combined(), wrong = structuredClone(value);
  wrong.evaluationReport!.slots[0]!.acceptedResult!.runId = 'synthetic-combination';
  expect(SessionSubmissionResponseSchema.safeParse(wrong).success).toBe(false);
  const missingB = structuredClone(value); missingB.snapshot.works[1]!.runs.at(-1)!.report.calls = [];
  missingB.evaluationReport!.snapshot.sessionSubmission = missingB.snapshot;
  expect(SessionSubmissionResponseSchema.safeParse(missingB).success).toBe(false);
  const grade = structuredClone(value); grade.report.works[1]!.status = 'not_passed';
  expect(SessionSubmissionResponseSchema.safeParse(grade).success).toBe(false);
  const changed = structuredClone(value); changed.snapshot.configurationFingerprint = 'e'.repeat(64);
  expect(SessionSubmissionResponseSchema.safeParse(changed).success).toBe(false);
});
