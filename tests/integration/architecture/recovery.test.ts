import 'fake-indexeddb/auto';
import { afterAll, expect, it } from 'vitest';
import { mkdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { DisplayEventSchema, EvaluationResponseSchema, ObservationResponseSchema, RunResponseSchema, StartEvaluationResponseSchema } from '@agent-learning/contracts';
import { IndexedWorkspace } from '../../../apps/web/src/workspace/store';
import { HttpApiClient } from '../../../apps/web/src/api/client';
import { RunObserver, describeEvent } from '../../../apps/web/src/workspace/observer';
import { SecretGuard } from '../../../apps/web/src/workspace/privacy';
import { courseTestApplication, N07_KEY } from '../../fixtures/n07/application';
import { connectModelInput, connectModelLevel } from '../../../packages/levels/src';

const evidence: Record<string, unknown> = {};
afterAll(async () => {
  if (process.env.G02_CAPTURE_EVIDENCE === '1') {
    const dir = 'docs/work-products/v0.1-local-first-three/G02'; await mkdir(dir, { recursive: true });
    await writeFile(`${dir}/recovery.json`, `${JSON.stringify({ candidate: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim(), evidence }, null, 2)}\n`);
  }
});

it('bridges a formal registered HTTP report to immutable local history and shows restart recovery without replaying execution', async () => {
  const origin = 'http://127.0.0.1:3198', app = await courseTestApplication(origin), store = new IndexedWorkspace(`g02-${randomUUID()}`);
  let restarted: Awaited<ReturnType<typeof courseTestApplication>> | undefined;
  try {
    const base = { origin, host: new URL(origin).host };
    const session = await app.app.inject({ method: 'POST', url: '/api/v1/sessions', headers: base, payload: { protocolVersion: '1.0.0' } });
    const headers = { ...base, cookie: session.cookies.map(item => `${item.name}=${item.value}`).join('; ') };
    const bind = await app.app.inject({ method: 'POST', url: '/api/v1/credentials', headers, payload: { protocolVersion: '1.0.0', requestId: randomUUID(), bindingId: 'model', endpoint: 'https://api.deepseek.com', secret: N07_KEY } }); expect(bind.statusCode).toBe(200);
    const solution = structuredClone(connectModelLevel.starter.template); Object.assign(solution.bindings[0]!, { endpoint: 'https://api.deepseek.com', model: 'deepseek-flash' });
    const started = await app.app.inject({ method: 'POST', url: '/api/v1/evaluations', headers, payload: { protocolVersion: '1.0.0', requestId: randomUUID(), levelId: 'connect-model', levelVersion: '1.0.0', solution, bindingRefs: [{ bindingId: 'model', generation: bind.json().binding.generation }], input: connectModelInput('G02 local restoration'), purpose: 'evaluation' } });
    expect(started.statusCode).toBe(200); const id = StartEvaluationResponseSchema.parse(started.json()).handle.evaluationId;
    let report = EvaluationResponseSchema.parse((await app.app.inject({ method: 'GET', url: `/api/v1/evaluations/${id}`, headers })).json()).report;
    for (let retry = 0; retry < 200 && report.status !== 'completed'; retry++) { await new Promise(resolve => setTimeout(resolve, 5)); report = EvaluationResponseSchema.parse((await app.app.inject({ method: 'GET', url: `/api/v1/evaluations/${id}`, headers })).json()).report; }
    expect(report.conclusion).toBe('passed');
    const runId = report.slots[0]!.acceptedResult!.runId;
    const otherSession = await app.app.inject({ method: 'POST', url: '/api/v1/sessions', headers: base, payload: { protocolVersion: '1.0.0' } });
    const otherHeaders = { ...base, cookie: otherSession.cookies.map(item => `${item.name}=${item.value}`).join('; ') };
    const foreign = await app.app.inject({ method: 'GET', url: `/api/v1/runs/${runId}`, headers: otherHeaders }); expect(foreign.statusCode).toBe(404);
    const run = RunResponseSchema.parse((await app.app.inject({ method: 'GET', url: `/api/v1/runs/${runId}`, headers })).json()).report;
    const sse = await app.app.inject({ method: 'GET', url: `/api/v1/runs/${runId}/events?afterSeq=0`, headers });
    const events = sse.body.split('\n').filter(line => line.startsWith('data: ')).flatMap(line => ObservationResponseSchema.parse(JSON.parse(line.slice(6))).observation.events.map(item => DisplayEventSchema.parse(item)));
    const draft = await store.openDraft(connectModelLevel, []); draft.editorState.fieldValues.notes = 'later draft remains independent'; expect((await store.saveDraft(draft, 0)).status).toBe('saved');
    expect((await store.applyCompletion(report, connectModelLevel.rewards)).ok).toBe(true); const frozen = JSON.stringify(await store.snapshots());
    const missing = events[1]!; await store.appendEvents(runId, [events[0]!, ...events.slice(2), events[0]!]); expect((await store.trace(runId)).cursor).toBe(1);
    await store.appendEvents(runId, [], { fromSeq: missing.seq, toSeq: missing.seq, reason: 'retention', summary: 'Explicit server window gap for architecture recovery' });
    const future = DisplayEventSchema.parse({ ...events.at(-1)!, eventId: randomUUID(), seq: events.at(-1)!.seq + 1, schemaVersion: '99.0.0', type: 'future.g02', payload: { preserved: 'unknown event retained verbatim' } });
    await store.appendEvents(runId, [future]); expect(describeEvent(future).text).toContain('unknown event retained verbatim'); await store.saveRun(run, 'connect-model');
    const trace = await store.trace(runId); expect(trace.events.filter(item => item.eventId === events[0]!.eventId)).toHaveLength(1); expect(trace.gaps).toHaveLength(1);
    await app.app.close(); restarted = await courseTestApplication(origin); const restart = restarted;
    let apiReads = 0; const updates: { message?: string }[] = [];
    const api = new HttpApiClient(new SecretGuard(), async input => { apiReads++; const result = await restart.app.inject({ method: 'GET', url: String(input), headers }); return new Response(result.body, { status: result.statusCode, headers: { 'content-type': 'application/json' } }); });
    const observer = new RunObserver(api, store, update => updates.push(update));
    await observer.replay(runId); expect(apiReads).toBe(0); await observer.watch(runId, 'connect-model'); observer.detach();
    expect(apiReads).toBe(1); expect(updates.at(-1)?.message).toContain('未完成'); expect(restart.requests).toHaveLength(0); expect(app.requests).toHaveLength(1);
    expect(JSON.stringify(await store.snapshots())).toBe(frozen); expect((await store.openDraft(connectModelLevel, [])).editorState.fieldValues.notes).toBe('later draft remains independent'); expect((await store.progress())[0]!.acceptedEvaluationIds).toEqual([id]);
    expect(JSON.stringify([await store.snapshots(), trace, await store.progress()])).not.toContain(N07_KEY);
    evidence.result = { completedEvaluation: id, originalModelRequests: app.requests.length, restartModelRequests: restart.requests.length, localReplayApiRequests: 0, recoveryApiReads: apiReads, restartMessage: updates.at(-1)?.message, foreignRunHttpStatus: foreign.statusCode, retainedSnapshotCount: (await store.snapshots()).length, snapshotUnchanged: true, savedDraftUnchanged: true, unknownEvent: future, eventCountAfterDuplicate: trace.events.length, gap: trace.gaps, rawPseudoKeyPresent: false, storage: 'IndexedWorkspace with fake-indexeddb; real-browser implementation evidence reused from N06' };
  } finally { await store.close(); await app.app.close(); await restarted?.app.close(); }
});
