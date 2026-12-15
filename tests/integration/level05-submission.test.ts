import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { CompletionSnapshotSchema, EvaluationReportSchema, SessionSubmissionResponseSchema, SubmissionSnapshotSchema } from '@agent-learning/contracts';
import type { SessionSubmissionResponse } from '@agent-learning/contracts';
import { createSessionSubmissionService } from '../../packages/evaluation/src/session-submission';
import { artifact } from '../fixtures/level05/session-artifact';
import { sessionApplicationFixture as sessionApplicationFixture } from '../fixtures/level05/application';
import { BUILD_LOOP_URLS } from '../../packages/levels/src/build-loop';
import { importSessionToContext } from '../../packages/levels/src/session-control';
const fixtures: Awaited<ReturnType<typeof sessionApplicationFixture>>[] = [];
afterEach(async () => { for (const fixture of fixtures.reverse().splice(0)) await fixture.cleanup(); });
async function fixture(options: Parameters<typeof sessionApplicationFixture>[0] = {}) { const f = await sessionApplicationFixture({ ...options, submissionService: createSessionSubmissionService({ requiredOrigin: 'test' }) }); fixtures.push(f); return f; }
async function actualRun(f: Awaited<ReturnType<typeof fixture>>, id: string, fence: number) {
  const input = await f.add('initial', '实际资料/练习任务', null, id), archive = (await f.send(`/api/v1/agent-sessions/${id}?workspaceId=00000000-0000-4000-8000-000000000001`)).json().archive;
  const started = await f.start(input.inputId, id, fence, archive.session.revision); await f.finish(started.state.connection); await f.until(() => f.send('/api/v1/workspaces/00000000-0000-4000-8000-000000000001/session-run'), response => response.json().active === null); return started.state.connection.runId;
}
const steps = (badB = false, readB = true) => {
  const b = artifact('conditionals'); if (badB) b.answers[0]!.optionKey = 'A';
  return [{ urls: [BUILD_LOOP_URLS.arithmetic] }, { text: '真实算术笔记' }, { text: JSON.stringify(artifact('arithmetic')) }, { text: JSON.stringify(artifact('arithmetic', 'self-test')) }, ...(readB ? [{ urls: [BUILD_LOOP_URLS.conditionals] }] : []), { text: '真实条件分支笔记' }, { text: JSON.stringify(b) }, { text: JSON.stringify({ ...b, kind: 'self-test' }) }];
};
async function prepare(f: Awaited<ReturnType<typeof fixture>>) {
  await f.create(); await f.create('b', 'conditionals'); await actualRun(f, 'a', 1); const ae = await actualRun(f, 'a', 2), af = await actualRun(f, 'a', 3); await actualRun(f, 'b', 4); const be = await actualRun(f, 'b', 5), bf = await actualRun(f, 'b', 6);
  return { schemaVersion: '1.0.0' as const, workspaceId: '00000000-0000-4000-8000-000000000001', commandId: randomUUID(), configurationFingerprint: f.fingerprint, arithmetic: { agentSessionId: 'a', exerciseRunId: ae, finalRunId: af }, conditionals: { agentSessionId: 'b', exerciseRunId: be, finalRunId: bf } };
}
describe('fixed dual submission over actual HTTP', () => {
  it('uses the production package/profile and distinguishes full-stop format failure from length cutoff', async () => {
    const f = await fixture({ steps: [...steps(), { text: '```json\nnot JSON\n```' }, { text: '{"formatVersion":', finishReason: 'length' }] }), body = await prepare(f);
    const bad = await actualRun(f, 'b', 7), count = f.requests.length;
    const rejected = await f.send('/api/v1/submissions', { ...body, commandId: randomUUID(), conditionals: { ...body.conditionals, finalRunId: bad } }); expect(rejected.statusCode, rejected.body).toBe(200); expect(rejected.json().report.conditionals.status).toBe('not_passed'); expect(rejected.json().report.conditionals.diagnostics.some((item: { code: string }) => item.code === 'SESSION_ARTIFACT_JSON')).toBe(true); expect(f.requests).toHaveLength(count);
    const cutoff = await actualRun(f, 'b', 8);
    const incomplete = await f.send('/api/v1/submissions', { ...body, commandId: randomUUID(), conditionals: { ...body.conditionals, finalRunId: cutoff } }); expect(incomplete.json().error.code).toBe('SESSION_NOT_SAVED');
    // Unit guard for the public snapshot shape: a cutoff can never acquire a completed grade.
    const shape = structuredClone(rejected.json().snapshot); shape.conditionals.finalResponse.finishReason = 'length';
    const guard = await createSessionSubmissionService({ requiredOrigin: 'test' }).check(shape); expect(guard.report.conditionals.status).toBe('incomplete'); expect(guard.report.conditionals.diagnostics.some(item => item.message.includes('没写完'))).toBe(true);
  }, 60_000);
  it('requires new fifth-round works on both sides after a real model change while reusing old authenticated page groups', async () => {
    const old = await fixture({ steps: steps() }), original = await prepare(old);
    const accepted = await old.send('/api/v1/submissions', original); expect(accepted.statusCode, accepted.body).toBe(200); expect(accepted.json().report.status).toBe('passed');
    const archives = await Promise.all(['a', 'b'].map(async id => (await old.send(`/api/v1/agent-sessions/${id}?workspaceId=00000000-0000-4000-8000-000000000001`)).json().archive));
    const changed = await fixture({ solution: structuredClone(old.solution), modelName: 'deepseek-v4-flash', steps: [JSON.stringify(artifact('conditionals')), JSON.stringify(artifact('conditionals', 'self-test')), JSON.stringify(artifact('arithmetic')), JSON.stringify(artifact('arithmetic', 'self-test'))].map(text => ({ text })) });
    expect(changed.fingerprint).not.toBe(old.fingerprint);
    for (const archive of archives) { const restored = await changed.send(`/api/v1/agent-sessions/${archive.session.agentSessionId}/restore`, { ...changed.base(archive.session.agentSessionId), archive }); expect(restored.statusCode, restored.body).toBe(200); expect(restored.json().unverifiableEnvelopeIds).toEqual([]); }
    const be = await actualRun(changed, 'b', 7), bf = await actualRun(changed, 'b', 8);
    const body = { ...original, commandId: randomUUID(), configurationFingerprint: changed.fingerprint, conditionals: { agentSessionId: 'b', exerciseRunId: be, finalRunId: bf } };
    const mixed = await changed.send('/api/v1/submissions', body); expect(mixed.json().error.code).toBe('SESSION_EVIDENCE_INVALID');
    const ae = await actualRun(changed, 'a', 9), af = await actualRun(changed, 'a', 10), count = changed.requests.length;
    const response = await changed.send('/api/v1/submissions', { ...body, commandId: randomUUID(), arithmetic: { agentSessionId: 'a', exerciseRunId: ae, finalRunId: af } }); expect(response.statusCode, response.body).toBe(200); expect(response.json().report.status, JSON.stringify(response.json().report)).toBe('passed'); expect(changed.toolRequests).toHaveLength(0); expect(changed.requests).toHaveLength(count);
    expect(response.json().snapshot.arithmetic.evidence.some((item: { envelope: { payload: { configurationFingerprint: string } } }) => item.envelope.payload.configurationFingerprint === old.fingerprint)).toBe(true);
    expect((await old.send(`/api/v1/submissions/${accepted.json().snapshot.submissionId}?workspaceId=00000000-0000-4000-8000-000000000001`)).json()).toEqual(accepted.json());
  }, 60_000);
  it('checks both existing works once, retains actual 1/1 completion materials, and rejects synthetic/failure mutation', async () => {
    const f = await fixture({ steps: steps() }), body = await prepare(f); const modelCalls = f.requests.length, toolCalls = f.toolRequests.length;
    const response = await f.send('/api/v1/submissions', body); expect(response.statusCode, response.body).toBe(200); const value = SessionSubmissionResponseSchema.parse(response.json());
    expect(value.report.status, JSON.stringify(value.report)).toBe('passed'); expect(value.evaluationReport?.conclusion).toBe('passed'); expect(value.evaluationReport?.snapshot.rule).toEqual({ trials: 1, requiredSuccesses: 1 }); expect(value.evaluationReport?.slots[0]?.acceptedResult?.runId).toBe(body.arithmetic.finalRunId);
    expect(value.report.arithmetic.freeTextSemanticsVerified).toBe(false); expect((await f.send('/api/v1/submissions', body)).json()).toEqual(value); expect(f.requests).toHaveLength(modelCalls); expect(f.toolRequests).toHaveLength(toolCalls);
    const completion = CompletionSnapshotSchema.parse({ snapshotId: 'completion-session', evaluationId: value.evaluationReport!.evaluationId, evaluationSnapshot: value.evaluationReport!.snapshot, levelId: 'session-control', levelVersion: '1.0.0', passedEvidenceSummary: 'both actual works', rewards: [{ id: 'session.control', version: '1.0.0' }], createdAt: new Date().toISOString() });
    expect(completion.evaluationSnapshot.sessionSubmission?.conditionals.exerciseRunId).toBe(body.conditionals.exerciseRunId); expect(importSessionToContext(completion)).toEqual({ solution: value.snapshot.solution, createEmptySessions: true });
    const wrong = structuredClone(value.evaluationReport!); wrong.slots[0]!.acceptedResult!.runId = 'synthetic'; expect(EvaluationReportSchema.safeParse(wrong).success).toBe(false);
    const same = { ...body, commandId: randomUUID(), conditionals: { ...body.arithmetic } }; expect((await f.send('/api/v1/submissions', same)).json().error.code).toBe('SESSION_SCOPE');
  }, 60_000);
  it('returns not_passed for complete wrong public answers; same configuration can reuse A and repair only B without rewriting the old report', async () => {
    const fixedB = [JSON.stringify(artifact('conditionals')), JSON.stringify(artifact('conditionals', 'self-test'))];
    const f = await fixture({ steps: [...steps(true), ...fixedB.map(text => ({ text }))] }), body = await prepare(f);
    const response = await f.send('/api/v1/submissions', body); expect(response.statusCode, response.body).toBe(200); const original: SessionSubmissionResponse = response.json(); expect(original.report.status).toBe('not_passed'); expect(original.report.arithmetic.status).toBe('passed'); expect(original.report.conditionals.status).toBe('not_passed');
    const exerciseRunId = await actualRun(f, 'b', 7), finalRunId = await actualRun(f, 'b', 8), count = f.requests.length;
    const repaired = await f.send('/api/v1/submissions', { ...body, commandId: randomUUID(), conditionals: { agentSessionId: 'b', exerciseRunId, finalRunId } }); expect(repaired.statusCode, repaired.body).toBe(200); expect(repaired.json().report.status, JSON.stringify(repaired.json().report)).toBe('passed'); expect(f.requests).toHaveLength(count);
    expect((await f.send(`/api/v1/submissions/${original.snapshot.submissionId}?workspaceId=00000000-0000-4000-8000-000000000001`)).json()).toEqual(original);
    const corrupt = structuredClone(original); corrupt.evaluationReport!.slots[0]!.acceptedResult!.outcome = 'success'; expect(SessionSubmissionResponseSchema.safeParse(corrupt).success).toBe(false);
    await f.send('/api/v1/agent-sessions/a/rename', { ...f.base(), name: '新显示名称', expectedRevision: (await f.send('/api/v1/agent-sessions/a?workspaceId=00000000-0000-4000-8000-000000000001')).json().archive.session.revision });
    expect((await f.send('/api/v1/submissions', { ...body, commandId: randomUUID(), conditionals: { agentSessionId: 'b', exerciseRunId, finalRunId } })).json().report.status).toBe('passed');
  }, 60_000);
  it('classifies absent actual source as incomplete and rejects missing/not-ready works before check without new dispatch', async () => {
    const f = await fixture({ steps: steps(false, false) }), body = await prepare(f), count = f.requests.length;
    const response = await f.send('/api/v1/submissions', body); expect(response.statusCode, response.body).toBe(200); expect(response.json().report.status).toBe('incomplete'); expect(response.json().report.conditionals.diagnostics.some((item: { code: string }) => item.code === 'SESSION_MATERIAL_INCOMPLETE')).toBe(true);
    const missing = await f.send('/api/v1/submissions', { ...body, commandId: randomUUID(), arithmetic: { ...body.arithmetic, finalRunId: 'not-saved' } }); expect(missing.json().error.code).toBe('SESSION_NOT_SAVED'); expect(f.requests).toHaveLength(count);
    const snapshot = SubmissionSnapshotSchema.parse(response.json().snapshot); const result = await createSessionSubmissionService().check(snapshot); expect(result.report.status).toBe('incomplete'); expect(result.report.arithmetic.diagnostics.some(item => item.message.includes('来源'))).toBe(true); // test cannot masquerade as production real
  });
});
