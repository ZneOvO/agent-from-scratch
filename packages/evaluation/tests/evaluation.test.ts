import { afterAll, describe, expect, it, vi } from 'vitest';
import { mkdir, writeFile } from 'node:fs/promises';
import { EvaluationReportSchema, type EvaluationHandle, type EvaluationReport, type Result } from '@agent-learning/contracts';
import { connectModelFixture, fixtureRules } from '../../authoring/fixtures';
import { createFixtureEnvironment } from '../../environments/testing';
import { createRealIntegrations, verifyRealSessionSources } from '../../integrations/src';
import { createCredentialVault } from '../../../apps/web/src/local-backend/credential-vault';
import { createEvaluationService, prepareEvaluation } from '../src';
import { deferred, harness, profile, response, settle } from './fixtures';

function unwrap(result: Result<EvaluationHandle>): EvaluationHandle { if (!result.ok) throw new Error(JSON.stringify(result.diagnostics)); return result.value; }
async function run(h: ReturnType<typeof harness>, trials: 1 | 5 = 1, requestId = 'start') {
  const handle = unwrap(h.service.startEvaluation(h.prepare(requestId, profile(trials))));
  const report = (await h.service.waitEvaluation(handle.evaluationId))!;
  capture('initial-round', report, h); return report;
}
const accepted = (report: EvaluationReport) => report.slots.map(slot => slot.acceptedResult?.outcome ?? null);
const observations: unknown[] = [];
function capture(name: string, report: EvaluationReport, h: ReturnType<typeof harness>) {
  observations.push(structuredClone({ name, origin: 'test', actualAdapterRequests: h.dispatch.mock.calls.map(([request]) => ({ method: request.method, url: request.url.href, body: request.body ? JSON.parse(String(request.body)) as unknown : null })), environments: h.fixture.prepared, released: h.fixture.released, report }));
}
afterAll(async () => {
  if (process.env.N05_CAPTURE_EVIDENCE === '1') {
    const dir = 'docs/work-products/v0.1-local-first-three/N05'; await mkdir(dir, { recursive: true });
    await writeFile(`${dir}/observations.json`, `${JSON.stringify({ capturedAt: new Date().toISOString(), note: 'Actual N02/N03 execution with explicitly test N04 controlled transport. No network or paid model call.', observations }, null, 2)}\n`);
  }
});

describe('actual compiler/runtime/adapters evaluation', () => {
  it.each([['pass', true, 'completed', 'passed'], ['wrong', true, 'completed', 'not_passed'], ['partial', false, 'incomplete', null]] as const)('one slot: %s complete=%s', async (text, complete, status, conclusion) => {
    const h = harness(() => response(text, complete)), report = await run(h);
    expect(report).toMatchObject({ status, conclusion }); expect(EvaluationReportSchema.safeParse(report).success).toBe(true);
    expect(h.dispatch).toHaveBeenCalledTimes(1); expect(h.fixture.released).toHaveLength(1); expect(h.fixture.disposed).toHaveLength(1);
    expect(report.slots[0]!.attempts[0]!.evidence?.calls[0]?.origin).toBe('test');
  });
  it('keeps 4 successes + a disconnected fifth incomplete, then accepts failed retry as 4/5 passed', async () => {
    const h = harness((_request, index) => response(index === 5 ? 'wrong' : 'pass', index !== 4));
    const report = await run(h, 5);
    expect(report).toMatchObject({ status: 'incomplete', conclusion: null }); expect(accepted(report)).toEqual(['success', 'success', 'success', 'success', null]);
    unwrap(h.service.resumeEvaluation(report.evaluationId, 'retry', ['slot-5']));
    const complete = (await h.service.waitEvaluation(report.evaluationId))!;
    capture('four-success-one-inconclusive-then-failed-retry', complete, h);
    expect(complete).toMatchObject({ status: 'completed', conclusion: 'passed' }); expect(accepted(complete)).toEqual(['success', 'success', 'success', 'success', 'failure']);
    expect(h.dispatch).toHaveBeenCalledTimes(6); expect(complete.slots[4]!.attempts).toHaveLength(2);
    expect(new Set(h.fixture.prepared.map(item => item.environment.environmentId)).size).toBe(6);
    expect(h.fixture.prepared[4]!.scenario).toEqual(h.fixture.prepared[5]!.scenario);
  });
  it.each([[['pass', 'wrong', 'pass'], 'passed'], [['wrong', 'pass', 'wrong'], 'not_passed']] as const)('three trials need two successes: %j is %s, and every trial still runs', async (texts, conclusion) => {
    const h = harness((_request, index) => response(texts[index])), started = h.service.startEvaluation(h.prepare('two-of-three', profile(3))); if (!started.ok) throw Error(JSON.stringify(started.diagnostics));
    const report = await h.service.waitEvaluation(started.value.evaluationId); expect(report).toMatchObject({ status: 'completed', conclusion }); expect(report!.slots).toHaveLength(3); expect(h.dispatch).toHaveBeenCalledTimes(3);
  });
  it('does all five cases even after the first two fail; cannot replace accepted failure', async () => {
    const h = harness((_request, index) => response(index < 2 ? 'wrong' : 'pass'));
    const report = await run(h, 5); expect(report).toMatchObject({ status: 'completed', conclusion: 'not_passed' });
    expect(h.dispatch).toHaveBeenCalledTimes(5); expect(accepted(report)).toEqual(['failure', 'failure', 'success', 'success', 'success']);
    expect(h.service.resumeEvaluation(report.evaluationId, 'replace', ['slot-1']).ok).toBe(false); expect(h.dispatch).toHaveBeenCalledTimes(5);
  });
  it('allows exactly two explicit extra attempts, never auto-retries or substitutes accepted slots', async () => {
    const h = harness(() => response('partial', false)); const report = await run(h);
    expect(h.dispatch).toHaveBeenCalledTimes(1);
    for (const requestId of ['retry-1', 'retry-2']) { unwrap(h.service.resumeEvaluation(report.evaluationId, requestId, ['slot-1'])); await h.service.waitEvaluation(report.evaluationId); }
    expect(h.service.resumeEvaluation(report.evaluationId, 'retry-3', ['slot-1']).ok).toBe(false);
    expect(h.service.getEvaluation(report.evaluationId)!.slots[0]!.attempts).toHaveLength(3); expect(h.dispatch).toHaveBeenCalledTimes(3);
  });
  it('rejects replacing a valid failure while another slot remains incomplete', async () => {
    const h = harness((_request, index) => response(index === 0 ? 'wrong' : 'pass', index !== 4));
    const report = await run(h, 5); expect(report.status).toBe('incomplete');
    expect(h.service.resumeEvaluation(report.evaluationId, 'replace-failure', ['slot-1', 'slot-5'])).toMatchObject({ ok: false, diagnostics: [{ code: 'EVALUATION_RETRY_NOT_ALLOWED' }] });
    expect(h.service.getEvaluation(report.evaluationId)!.slots[0]!.acceptedResult?.outcome).toBe('failure'); expect(h.dispatch).toHaveBeenCalledTimes(5);
  });
  it('atomically deduplicates start and resume requests and rejects changed content under the same ID', async () => {
    const h = harness((_request, index) => response('pass', index > 0)), request = h.prepare('same');
    const first = unwrap(h.service.startEvaluation(request)), duplicate = unwrap(h.service.startEvaluation(h.prepare('same')));
    expect(first.evaluationId).toBe(duplicate.evaluationId); await h.service.waitEvaluation(first.evaluationId); expect(h.dispatch).toHaveBeenCalledTimes(1);
    const changed = profile(); changed.cases[0]!.input.task.prompt = 'changed';
    expect(h.service.startEvaluation(h.prepare('same', changed)).ok).toBe(false);
    unwrap(h.service.resumeEvaluation(first.evaluationId, 'same-retry', ['slot-1'])); unwrap(h.service.resumeEvaluation(first.evaluationId, 'same-retry', ['slot-1']));
    const completed = (await h.service.waitEvaluation(first.evaluationId))!;
    expect(completed.slots[0]!.attempts).toHaveLength(2); expect(completed.slots[0]!.acceptedResult!.attemptId).toBe(completed.slots[0]!.attempts[1]!.attemptId);
    expect(h.dispatch).toHaveBeenCalledTimes(2);
    expect(h.service.resumeEvaluation(first.evaluationId, 'same-retry', ['slot-other']).ok).toBe(false);
  });
  it('freezes actual dependencies, model, solution and messages; edits create new rounds without transferring scores', async () => {
    const h = harness(); const firstRequest = h.prepare('original'), original = unwrap(h.service.startEvaluation(firstRequest));
    const spec = connectModelFixture(); spec.bindings[0] = { ...spec.bindings[0]!, kind: 'model', bindingId: 'model', endpoint: 'https://example.com/v1', model: 'changed-test-model', options: {} };
    spec.agents[0]!.flow.nodes[0]!.config.autoHistory = true;
    const changed = profile(); changed.cases[0]!.input.messages.push({ role: 'assistant', content: 'New history' });
    const nextRequest = h.prepare('changed', changed, spec), next = unwrap(h.service.startEvaluation(nextRequest));
    expect(next.evaluationId).not.toBe(original.evaluationId);
    const oldReport = (await h.service.waitEvaluation(original.evaluationId))!, newReport = (await h.service.waitEvaluation(next.evaluationId))!;
    expect(oldReport.snapshot.solution).not.toEqual(newReport.snapshot.solution); expect(oldReport.snapshot.fixedInput).not.toEqual(newReport.snapshot.fixedInput);
    expect(oldReport.snapshot.dependencies.some(item => item.kind === 'capability')).toBe(true);
    expect(oldReport.snapshot.dependencies.find(item => item.id.startsWith('execution-profile/'))?.content).toMatchObject({ cases: profile().cases });
    expect(Object.isFrozen(oldReport.snapshot.solution.agents)).toBe(true); expect(h.dispatch).toHaveBeenCalledTimes(2);
  });
  it('does not expose reference answers to any actual model request and starts independent messages for every case/retry', async () => {
    const h = harness((_request, index) => response('pass', index !== 4)); const report = await run(h, 5);
    unwrap(h.service.resumeEvaluation(report.evaluationId, 'retry', ['slot-5'])); await h.service.waitEvaluation(report.evaluationId);
    const requests = h.dispatch.mock.calls.map(([request]) => JSON.parse(String(request.body)) as { messages: { role: string; content: string }[] });
    expect(requests.map(request => request.messages)).toEqual(['case-1', 'case-2', 'case-3', 'case-4', 'case-5', 'case-5'].map(content => [{ role: 'user', content }]));
    expect(JSON.stringify(requests)).not.toContain('privateReference'); expect(JSON.stringify(requests)).not.toContain('reference-');
    expect(h.fixture.released).toHaveLength(6); expect(new Set(h.fixture.released).size).toBe(6);
  });
  it('cancels an actual queued attempt, publishes its run ID early, and starts no remaining slots', async () => {
    const held = deferred<ReturnType<typeof response>>(), h = harness(() => held.promise);
    const outside = h.prepare('outside');
    const blocked = h.runtime.start(outside.preparedRun, h.dependencies); expect(blocked.ok).toBe(true);
    await settle(() => h.dispatch.mock.calls.length === 1);
    const evaluation = unwrap(h.service.startEvaluation(h.prepare('queued', profile(5))));
    await settle(() => !!h.service.getEvaluation(evaluation.evaluationId)?.slots[0]?.attempts[0]?.runId);
    const queuedRunId = h.service.getEvaluation(evaluation.evaluationId)!.slots[0]!.attempts[0]!.runId!;
    expect(h.runtime.getReport(queuedRunId)?.status).toBe('queued');
    h.service.cancelEvaluation(evaluation.evaluationId); const stopped = (await h.service.waitEvaluation(evaluation.evaluationId))!;
    expect(stopped.status).toBe('incomplete'); expect(h.runtime.getReport(queuedRunId)?.status).toBe('cancelled');
    expect(stopped.slots.slice(1).every(slot => slot.attempts.length === 0)).toBe(true); expect(h.fixture.released).toHaveLength(1);
    expect(h.dispatch).toHaveBeenCalledTimes(1); if (blocked.ok) h.runtime.cancel(blocked.value.runId); held.resolve(response());
  });
  it('keeps accepted results on cancellation during a later run and rejects late success', async () => {
    const held = deferred<ReturnType<typeof response>>(), h = harness((_request, index) => index === 1 ? held.promise : response());
    const evaluation = unwrap(h.service.startEvaluation(h.prepare('active', profile(5)))); await settle(() => h.dispatch.mock.calls.length === 2);
    h.service.cancelEvaluation(evaluation.evaluationId); await h.service.waitEvaluation(evaluation.evaluationId); held.resolve(response());
    await new Promise(resolve => setTimeout(resolve, 5)); const report = h.service.getEvaluation(evaluation.evaluationId)!;
    expect(accepted(report)).toEqual(['success', null, null, null, null]); expect(report.status).toBe('incomplete'); expect(h.dispatch).toHaveBeenCalledTimes(2);
  });
  it('runs finally cleanup after a partly prepared resource fails and after evidence collection fails', async () => {
    let released = 0;
    const preparation = createFixtureEnvironment({ prepare(_scenario, context) { context.registerCleanup(() => { released++; }); throw new Error('secret must not enter diagnostics'); } });
    const h = harness(undefined, { environment: preparation.environment }), report = await run(h);
    expect(report.status).toBe('incomplete'); expect(h.dispatch).not.toHaveBeenCalled(); expect(released).toBe(1); expect(preparation.disposed).toHaveLength(1);
    expect(JSON.stringify(report)).not.toContain('secret must');
    const collection = createFixtureEnvironment({ collect() { throw new Error('raw source secret'); } });
    const second = harness(undefined, { environment: collection.environment }), collected = await run(second);
    expect(collected.status).toBe('incomplete'); expect(second.dispatch).toHaveBeenCalledTimes(1); expect(collection.released).toHaveLength(1); expect(collection.disposed).toHaveLength(1);
    expect(collected.slots[0]!.attempts[0]!.diagnostics[0]!.code).toBe('EVIDENCE_COLLECTION_FAILED');
  });
  it('retains sufficiently proven success when ordinary cleanup fails', async () => {
    const fixture = createFixtureEnvironment({ dispose() { throw new Error('cleanup resource error'); } });
    const h = harness(undefined, { environment: fixture.environment }), report = await run(h);
    expect(report).toMatchObject({ status: 'completed', conclusion: 'passed' });
    expect(report.slots[0]!.attempts[0]!.cleanup).toMatchObject({ disposed: false, diagnostics: [{ code: 'ENVIRONMENT_DISPOSE_FAILED' }] });
    expect(fixture.released).toHaveLength(1);
  });
  it('keeps old rounds incomplete after binding revocation or server restart', async () => {
    const h = harness(() => response('partial', false)), report = await run(h);
    h.vault.disposeSession(h.dependencies.sessionId);
    expect(h.service.resumeEvaluation(report.evaluationId, 'revoked', ['slot-1']).ok).toBe(false); expect(h.service.getEvaluation(report.evaluationId)?.conclusion).toBeNull();
    const restarted = harness(); expect(restarted.service.resumeEvaluation(report.evaluationId, 'restart', ['slot-1']).ok).toBe(false);
  });
  it('forgets expired session handles and still releases its active environment', async () => {
    const held = deferred<ReturnType<typeof response>>(), h = harness(() => held.promise);
    const started = unwrap(h.service.startEvaluation(h.prepare('expire'))); await settle(() => h.dispatch.mock.calls.length === 1);
    const waiting = h.service.waitEvaluation(started.evaluationId); h.service.disposeSession(h.dependencies.sessionId);
    expect(h.service.getEvaluation(started.evaluationId)).toBeUndefined(); await waiting;
    expect(h.fixture.released).toHaveLength(1); expect(h.service.resumeEvaluation(started.evaluationId, 'stale', ['slot-1']).ok).toBe(false); held.resolve(response());
  });
  it('rejects a copied or mismatched snapshot before starting any run', () => {
    const h = harness(), request = h.prepare('bad');
    expect(h.service.startEvaluation({ ...request, snapshot: structuredClone(request.snapshot) }).ok).toBe(false);
    expect(h.service.startEvaluation({ ...request, preparedRun: { ...request.preparedRun, input: { ...request.preparedRun.input, task: { prompt: 'altered' } } } }).ok).toBe(false);
    expect(h.dispatch).not.toHaveBeenCalled();
  });
  it('rejects missing frozen dependency content and invalid per-case input before external calls', () => {
    const h = harness(), fixed = profile(); fixed.dependencies = [];
    expect(() => h.prepare('missing', fixed)).toThrow('EVALUATION_DEPENDENCY_CONTENT');
    const other = profile(5); other.cases[4]!.input.task = { wrongField: true };
    expect(() => h.prepare('case-shape', other)).toThrow('FIXED_INPUT'); expect(h.dispatch).not.toHaveBeenCalled();
  });
  it('production rejects test profiles and fake adapters merely claiming real origin', () => {
    const h = harness(), verify = vi.fn(() => false), production = createEvaluationService({ runner: h.runner, environments: h.environments, judges: h.judges, verifyRealSessionSources: verify });
    expect(production.startEvaluation(h.prepare('test-to-production')).ok).toBe(false);
    const realProfile = profile(1, 'production'), source = h.prepare('fake-real', realProfile), fake = { ...source, dependencies: { ...h.dependencies, model: { ...h.dependencies.model, origin: 'real' as const }, tools: { ...h.dependencies.tools, origin: 'real' as const } } };
    expect(production.startEvaluation(fake)).toMatchObject({ ok: false, diagnostics: [{ code: 'UNTRUSTED_EVIDENCE_SOURCE' }] });
    expect(verify).toHaveBeenCalledTimes(1); expect(h.dispatch).not.toHaveBeenCalled();
  });
  it('authenticates real factory/session objects without a network request; rejects copied and crossed sources', async () => {
    const h = harness(), vault = createCredentialVault(), host = createRealIntegrations(vault.transport), sessionId = 'real-auth-no-network';
    const adapters = host.forRun(sessionId, []), evidenceSource = host.evidence.forSession(sessionId);
    const production = createEvaluationService({ runner: h.runner, environments: h.environments, judges: h.judges, verifyRealSessionSources });
    const original = h.prepare('actual-factory', profile(1, 'production'));
    const request = { ...original, dependencies: { ...h.dependencies, sessionId, ...adapters }, evidenceSource };
    const started = unwrap(production.startEvaluation(request)); production.cancelEvaluation(started.evaluationId);
    const report = await production.waitEvaluation(started.evaluationId);
    expect(report?.status).toBe('incomplete'); expect(report?.slots[0]?.attempts).toHaveLength(0); expect(h.dispatch).not.toHaveBeenCalled();
    expect(production.startEvaluation({ ...request, requestId: 'copy', dependencies: { ...request.dependencies, model: { ...adapters.model } } })).toMatchObject({ ok: false, diagnostics: [{ code: 'UNTRUSTED_EVIDENCE_SOURCE' }] });
    expect(production.startEvaluation({ ...request, requestId: 'cross', evidenceSource: host.evidence.forSession('other-session') })).toMatchObject({ ok: false, diagnostics: [{ code: 'UNTRUSTED_EVIDENCE_SOURCE' }] });
  });
  it('rejects known secrets in snapshots and non-scoring fixed inputs before retaining or sending them', async () => {
    const h = harness(), fixed = profile(); fixed.cases[0]!.input.task.prompt = 'n05-explicit-fixture-secret-123456';
    const request = h.prepare('private-input', fixed);
    expect(h.service.startEvaluation(request)).toMatchObject({ ok: false, diagnostics: [{ code: 'SENSITIVE_EVALUATION_CONTENT' }] });
    const result = await h.runner.executeAttempt({ attemptId: 'private-practice', preparedRun: request.preparedRun, scenario: request.profile.cases[0]!, environment: h.environment, dependencies: h.dependencies, evidenceSource: h.evidenceSource, signal: new AbortController().signal });
    expect(result.diagnostics[0]?.code).toBe('SENSITIVE_ATTEMPT_CONTENT'); expect(result.preparedRun).toBeNull(); expect(JSON.stringify(result)).not.toContain('n05-explicit-fixture-secret-123456'); expect(h.dispatch).not.toHaveBeenCalled();
  });
  it('accepts the same completed fourth teaching attempt without making a second call; rejects copied receipts and repeat grading', async () => {
    const h = harness(), request = h.prepare('fourth'), attemptId = 'teaching-fourth';
    const result = await h.runner.executeAttempt({ attemptId, preparedRun: request.preparedRun, scenario: request.profile.cases[0]!, environment: h.environment, dependencies: h.dependencies, evidenceSource: h.evidenceSource, signal: new AbortController().signal });
    expect(h.service.getEvaluation('not-created')).toBeUndefined(); expect(h.dispatch).toHaveBeenCalledTimes(1);
    expect(h.service.acceptExistingAttempt(request, attemptId, structuredClone(result)).ok).toBe(false);
    const evaluation = unwrap(h.service.acceptExistingAttempt(request, attemptId, result));
    expect(unwrap(h.service.acceptExistingAttempt(request, attemptId, result)).evaluationId).toBe(evaluation.evaluationId);
    const report = (await h.service.waitEvaluation(evaluation.evaluationId))!; expect(report.conclusion).toBe('passed'); expect(report.slots[0]!.acceptedResult?.runId).toBe(result.report?.runId);
    capture('same-fourth-teaching-run-no-new-call', report, h);
    expect(h.service.acceptExistingAttempt({ ...request, requestId: 'duplicate-grade' }, attemptId, result).ok).toBe(false); expect(h.dispatch).toHaveBeenCalledTimes(1);
  });
  it('catches forged environment response content by rereading the authoritative source', async () => {
    const fixture = createFixtureEnvironment();
    const collect = fixture.environment.collectEvidence;
    fixture.environment.collectEvidence = async (...args) => { const evidence = await collect(...args); evidence.modelResponses[0]!.message.content = 'pass'; return evidence; };
    const h = harness(() => response('wrong'), { environment: fixture.environment }), report = await run(h);
    expect(report.status).toBe('incomplete'); expect(report.slots[0]!.acceptedResult).toBeNull(); expect(report.slots[0]!.attempts[0]!.diagnostics).toContainEqual(expect.objectContaining({ code: 'EVALUATION_EVIDENCE_OR_JUDGE' }));
  });
  it('requires identical published compile/run limits', () => {
    const h = harness(), fixed = profile(); fixed.limits.maxOutputTokens = 256;
    const result = prepareEvaluation({ solution: connectModelFixture(), baseline: connectModelFixture(), rules: fixtureRules(), capabilities: h.dependencies.capabilities, bindingDescriptions: [], fixedInput: fixed.cases[0]!.input, profile: fixed });
    expect(result).toMatchObject({ ok: false, diagnostics: [{ code: 'EVALUATION_LIMITS' }] });
  });
});
