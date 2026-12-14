import 'fake-indexeddb/auto';
import { fixtureEventStream } from '../../fixtures/level05/sse-transport';
import { readFile } from 'node:fs/promises';
import { afterEach, expect, it, vi } from 'vitest';
import type { SessionArchive } from '@agent-learning/contracts';
import { makeSession, makeInput, makeConnection, consumptionFor, bundleFor, submissionFor } from '../../../apps/web/tests/session-protocol-fixture';
import { CompletionSnapshotSchema } from '@agent-learning/contracts';
import { advanceSessionSolution, importBuildLoopToSession, sessionControlLevel, sessionRoundReference } from '../../../packages/levels/src';
import { submissionApplicationFixture } from '../../fixtures/level05/submission-application';
import { artifact } from '../../fixtures/level05/session-artifact';
import { IndexedWorkspace } from '../../../apps/web/src/workspace/store';
import { IndexedSessionStore } from '../../../apps/web/src/workspace/session-store';
import { SessionController } from '../../../apps/web/src/workspace/session-controller';
import { HttpSessionApiClient } from '../../../apps/web/src/api/session-client';
import { workspaceHttpIdentity } from '../../../apps/web/src/api/workspace-identity';
import { actualArtifacts } from '../../../apps/web/src/levels/session/presentation';

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => { for (const close of cleanups.splice(0).reverse()) await close(); });
async function source() { return CompletionSnapshotSchema.parse(JSON.parse(await readFile('docs/work-products/level-04-build-loop/g01/real/completion-proof.json', 'utf8')).completion); }
async function workspace() { const store = new IndexedWorkspace(crypto.randomUUID()); cleanups.push(() => store.close()); return store; }
async function joined(options: Parameters<typeof submissionApplicationFixture>[0] = {}) {
  const f = await submissionApplicationFixture({ steps: [{ text: JSON.stringify(artifact('arithmetic')) }], modelName: 'deepseek-v4-flash', ...options }); cleanups.push(f.cleanup);
  const w = await workspace(); await workspaceHttpIdentity.ready; await (await w.db).put('workspaceIdentity', { key: 'primary', workspaceId: 'workspace' });
  let listening: Promise<string> | undefined;
  const api = new HttpSessionApiClient(w.secrets, async (url, init) => { if (String(url).includes('/events?')) { listening ??= f.app.listen({ host: '127.0.0.1', port: 0 }); return fixtureEventStream((await listening) + String(url), { ...f.headers, ...Object.fromEntries(new Headers(init?.headers).entries()) }, init?.signal); } const res = await f.send(String(url), init?.body ? JSON.parse(String(init.body)) : undefined, Object.fromEntries(new Headers(init?.headers).entries())); return new Response(res.body, { status: res.statusCode, headers: { 'content-type': 'application/json' } }); });
  const controller = await SessionController.open(new IndexedSessionStore(w), api, 'session-control'); cleanups.push(async () => controller.shutdown());
  return { f, w, api, controller };
}
it('imports the actual fourth-level snapshot once, preserves unfinished fifth draft and starts with empty A/B storage', async () => {
  const w = await workspace(), completion = await source(), initial = await w.openDraft(sessionControlLevel, [completion]);
  expect(initial.baseSnapshotId).toBe('completion-a2bba8db-bc25-422c-a5d1-a50abc809135'); expect(initial.solution).toEqual(importBuildLoopToSession(completion));
  expect(initial.solution.bindings).toEqual(completion.evaluationSnapshot.bindings);
  expect(await (await w.db).getAll('agentSessions')).toEqual([]); expect(await (await w.db).getAll('sessionGroups')).toEqual([]);
  initial.solution = advanceSessionSolution(importBuildLoopToSession(completion), 2); await w.saveDraft(initial, initial.revision);
  expect((await w.openDraft(sessionControlLevel, [completion])).solution).toEqual(initial.solution);
  expect(initial.solution.agents[0]!.flow.nodes.find(n => n.id === 'session-save-tool')!.inputs).toEqual({});
});

it('real HTTP: a blocked archive read cannot starve the independent owner heartbeat or pause its queue', async () => {
  let now = Date.now(), releaseModel!: () => void, releaseArchive!: () => void;
  const modelGate = new Promise<void>(resolve => { releaseModel = resolve; }), archiveGate = new Promise<void>(resolve => { releaseArchive = resolve; });
  const { f, controller, api } = await joined({ now: () => now, beforeModel: () => modelGate });
  const a = await controller.create('slow archive', 'arithmetic'), input = (await controller.submit('keep this same Run alive')).input!;
  const body = f.startBody(input.inputId, a.agentSessionId);
  await controller.start({ levelId: body.levelId, levelVersion: body.levelVersion, solution: body.solution, bindingRefs: body.bindingRefs, maxModelCalls: body.maxModelCalls, configurationFingerprint: body.configurationFingerprint }, input.inputId);
  await f.until(() => Promise.resolve(f.requests.length), count => count === 1);
  const connection = controller.getSnapshot().run!.connection, original = api.read.bind(api), heartbeat = vi.spyOn(api, 'heartbeat');
  vi.spyOn(api, 'read').mockImplementation(async (...args) => { await archiveGate; return original(...args); });
  const blocked = controller.synchronize(); now += 6000; controller.observe();
  try {
    await new Promise(resolve => setTimeout(resolve, 5600)); now += 10000;
    await new Promise(resolve => setTimeout(resolve, 1100));
    const state = (await api.workspaceStatus('workspace')).active!;
    expect({ beats: heartbeat.mock.calls.length, generation: state.connection.connectionGeneration, paused: state.queuePaused, calls: f.requests.length }).toEqual({ beats: 1, generation: connection.connectionGeneration, paused: false, calls: 1 });
    expect(controller.getSnapshot().canEdit).toBe(false);
  } finally { releaseArchive(); releaseModel(); await blocked; await controller.stop(); }
}, 15000);
it('real preflight reports incomplete port locations, returns trusted configuration and causes zero dispatch', async () => {
  const { f, w, api } = await joined(), completion = await source(), draft = await w.openDraft(sessionControlLevel, [completion]);
  const request = { schemaVersion: '1.0.0' as const, workspaceId: 'workspace', levelId: sessionControlLevel.id, levelVersion: sessionControlLevel.version, bindingRefs: f.startBody('unused').bindingRefs, maxModelCalls: 6, topic: 'arithmetic' as const, currentInput: '真实配置预检查', solution: advanceSessionSolution(importBuildLoopToSession(completion), 2) };
  const missing = await api.compileSession(request); expect(missing.result.ok).toBe(false); expect(missing.configuration).toBeNull(); expect(missing.result.diagnostics.some(d => d.nodeId === 'session-save-tool')).toBe(true);
  const solved = await api.compileSession({ ...request, solution: sessionRoundReference(importBuildLoopToSession(completion), 5) });
  expect(solved.result.ok).toBe(true); expect(solved.configurationFingerprint).toBeTruthy(); expect(solved.configuration?.solution.bindings).toEqual(draft.solution.bindings);
  expect(f.requests).toHaveLength(0); expect(f.toolRequests).toHaveLength(0);
});
it('real HTTP: explicit input target does not switch viewing session and artifact presentation uses signed call content', async () => {
  const { f, w, api, controller } = await joined();
  const a = await controller.create('A', 'arithmetic'), b = await controller.create('B', 'conditionals');
  await controller.submitFor(a.agentSessionId, 'prepare A while viewing B'); expect(controller.getSnapshot().selectedSession).toBe(b.agentSessionId);
  expect((await controller.store.read('workspace', a.agentSessionId)).inputs).toHaveLength(1); expect(controller.getSnapshot().archive!.inputs).toHaveLength(0);
  const input = (await controller.store.read('workspace',a.agentSessionId)).inputs[0]!;
  const config = await api.compileSession({ schemaVersion: '1.0.0', workspaceId: 'workspace', levelId: sessionControlLevel.id, levelVersion: sessionControlLevel.version, solution: f.solution, bindingRefs: f.startBody('unused').bindingRefs, maxModelCalls: 6, topic: 'arithmetic', currentInput: input.text });
  await controller.start({ levelId: sessionControlLevel.id, levelVersion: sessionControlLevel.version, solution: config.configuration!.solution, configurationFingerprint: config.configurationFingerprint!, bindingRefs: f.startBody('unused').bindingRefs, maxModelCalls: 6 }, input.inputId, a.agentSessionId);
  expect(controller.getSnapshot().selectedSession).toBe(b.agentSessionId);
  await f.until(async () => { await controller.synchronize(); return controller.getSnapshot(); }, state => state.canStart);
  const archive = await controller.store.read('workspace', a.agentSessionId), values = actualArtifacts(archive);
  expect(values).toHaveLength(1); expect(values[0]!.raw).toBe(JSON.stringify(artifact('arithmetic'))); expect(values[0]!.origin).toBe('test'); expect(values[0]!.artifact.ok).toBe(true);
  expect(values[0]!.session?.agentSessionId).toBe(a.agentSessionId); expect(values[0]!.session?.name).toBe('A');
  expect(values[0]!.session?.topic).toBe('arithmetic'); expect(values[0]!.report.createdAt).toBe(archive.reports[0]!.createdAt);
  const reportEvidence = archive.evidence.find(item => item.envelope.payload.kind === 'report')!; expect(reportEvidence.content).toHaveProperty('report');
  await w.clearTrace(values[0]!.runId); expect(actualArtifacts(await controller.store.read('workspace', a.agentSessionId))).toEqual(values);
});

it('real HTTP: a late heartbeat rejection after reconnect and terminal cannot overwrite the settled epoch', async () => {
  let releaseModel!: () => void, releaseBeat!: () => void, beatDone = false;
  const modelGate = new Promise<void>(resolve => { releaseModel = resolve; }), beatGate = new Promise<void>(resolve => { releaseBeat = resolve; });
  const { f, controller, api } = await joined({ beforeModel: () => modelGate });
  const a = await controller.create('heartbeat epoch', 'arithmetic'), input = (await controller.submit('one actual call')).input!;
  const body = f.startBody(input.inputId, a.agentSessionId);
  await controller.start({ levelId: body.levelId, levelVersion: body.levelVersion, solution: body.solution, bindingRefs: body.bindingRefs, maxModelCalls: body.maxModelCalls, configurationFingerprint: body.configurationFingerprint }, input.inputId);
  const original = api.heartbeat.bind(api), heartbeat = vi.spyOn(api, 'heartbeat').mockImplementation(async request => { try { await beatGate; return await original(request); } finally { beatDone = true; } });
  controller.observe();
  try {
    await new Promise(resolve => setTimeout(resolve, 5500)); expect(heartbeat).toHaveBeenCalledTimes(1);
    await controller.recover(); expect(controller.getSnapshot().run!.connection.connectionGeneration).toBe(2); expect(controller.getSnapshot().queuePaused).toBe(true);
    releaseModel(); await f.until(async () => { await controller.synchronize(); return controller.getSnapshot().canStart; }, Boolean);
    releaseBeat(); await f.until(() => Promise.resolve(beatDone), Boolean); await new Promise(resolve => setTimeout(resolve, 10));
    expect(controller.getSnapshot().error).toBeNull(); expect(controller.getSnapshot().canEdit).toBe(true); expect(f.requests).toHaveLength(1);
  } finally { releaseBeat(); releaseModel(); }
}, 15000);

it('immutable delivery cache reloads on explicit recovery and opening another controller', async () => {
  // Storage-only grade fixture: this test does not claim authentication or judge acceptance.
  const {controller,api}=await joined();
  const archive=async(id:string,topic:'arithmetic'|'conditionals'):Promise<SessionArchive>=>{const session={...makeSession(id,'workspace'),topic},connection={...makeConnection(session),runId:'run-'+id},input={...makeInput(session),inputId:'input-'+id};const consumption=await consumptionFor(connection,input),bundle=await bundleFor(connection,consumption);return {schemaVersion:'1.0.0',session:{...session,revision:1},history:{workspaceId:'workspace',agentSessionId:id,revision:1,groups:[bundle.checkpoint.group],messages:bundle.checkpoint.group.messages,unverifiableGroupIds:[]},inputs:consumption.inputs,consumptions:[consumption],evidence:bundle.evidence,reports:[]};};
  const saved=submissionFor(await archive('a','arithmetic'),await archive('b','conditionals'));
  expect(controller.getSnapshot().submissions).toEqual([]);
  await controller.store.saveSubmission(saved); // Another tab's committed immutable record.
  await controller.recover(); expect(controller.getSnapshot().submissions).toEqual([saved]);
  const other=await SessionController.open(controller.store,api,'session-control','grade-reader');cleanups.push(async()=>other.shutdown());expect(other.getSnapshot().submissions).toEqual([saved]);
  const reads=vi.spyOn(controller.store,'submissions');await controller.create('view change','arithmetic');await controller.select(controller.getSnapshot().selectedSession!);expect(reads).not.toHaveBeenCalled();expect(controller.getSnapshot().submissions).toEqual([saved]);
});

it.each([false, true])('real HTTP: late heartbeat error stays visible only for the current owner (other tab=%s)', async otherTab => {
  let releaseModel!: () => void, releaseBeat!: () => void, finished = false;
  const modelGate = new Promise<void>(resolve => { releaseModel = resolve; }), beatGate = new Promise<void>(resolve => { releaseBeat = resolve; });
  const { f, controller, api } = await joined({ beforeModel: () => modelGate });
  const session = await controller.create('heartbeat ownership', 'arithmetic'), input = (await controller.submit('one call')).input!, body = f.startBody(input.inputId, session.agentSessionId);
  await controller.start({ levelId: body.levelId, levelVersion: body.levelVersion, solution: body.solution, bindingRefs: body.bindingRefs, maxModelCalls: body.maxModelCalls, configurationFingerprint: body.configurationFingerprint }, input.inputId);
  const original = api.heartbeat.bind(api);
  const heartbeat = vi.spyOn(api, 'heartbeat').mockImplementation(async request => { try { await beatGate; if (!otherTab) throw new Error('explicit current owner transport fault'); return await original(request); } finally { finished = true; } });
  controller.observe();
  let owner = controller;
  try {
    await new Promise(resolve => setTimeout(resolve, 5500)); expect(heartbeat).toHaveBeenCalledTimes(1);
    if (otherTab) {
      owner = await SessionController.open(controller.store, api, 'session-control', 'second-tab-owner'); cleanups.push(async () => owner.shutdown());
      await owner.recover(); expect(owner.getSnapshot().run!.connection.connectionGeneration).toBe(2);
      expect(controller.getSnapshot().run!.connection.connectionGeneration).toBe(1);
    }
    releaseBeat(); await f.until(() => Promise.resolve(finished), Boolean); await new Promise(resolve => setTimeout(resolve, 50));
    if (otherTab) expect(controller.getSnapshot().error).toBeNull();
    else { expect(controller.getSnapshot().error).toMatch(/[㐀-鿿]/); expect(controller.getSnapshot().errorFeedback?.technical).toBe('explicit current owner transport fault'); }
    expect((await controller.lease.read())?.ownerId).toBe(owner.ownerId); expect(controller.getSnapshot().canEdit).toBe(false); expect(f.requests).toHaveLength(1);
  } finally { releaseBeat(); releaseModel(); await owner.stop(); }
}, 15000);
