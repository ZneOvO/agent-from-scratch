import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { VERSIONS } from '@agent-learning/contracts';
import { createApplicationCore } from '../src/application';
import { createCredentialVault } from '../credentials';
import { createTestIntegrations } from '../../../packages/integrations/testing';
import { createTestEvaluationService } from '../../../packages/evaluation/testing';
import { createCourseRegistration } from '../../../packages/levels/server';
import { fixtureCanvas, fixtureEditor, canvasNode, canvasEdge, fixtureDispatcher, FIXTURE_RECEIPT_KEY, FIXTURE_WORKSPACE, fixtureModel } from '../../../tests/fixtures/canvas';

const closers: (() => Promise<void>)[] = [], roots: string[] = [];
afterEach(async () => { for (const close of closers.splice(0)) await close(); for (const root of roots.splice(0)) { if (!resolve(root).startsWith(resolve(tmpdir()) + sep) || !root.split(sep).at(-1)?.startsWith('canvas-n03-')) throw Error('Unsafe fixture cleanup'); await rm(root, { recursive: true, force: true }); } });
async function setup(directory?: string, hold?: Promise<void>) {
  const root = directory ?? await mkdtemp(join(tmpdir(), 'canvas-n03-')); if (!directory) roots.push(root);
  const wireAccounts: string[] = [];
  const vault = createCredentialVault(), wire = fixtureDispatcher(hold ? { hold } : {}), host = createTestIntegrations(vault.transport, { dns: async () => [{ address: '93.184.216.34', family: 4 }], dispatch: async request => { const authorization = request.headers.authorization ?? request.headers.Authorization; wireAccounts.push(authorization === 'Bearer dummy-account-A' ? 'A' : authorization === 'Bearer dummy-account-B' ? 'B' : 'other'); return wire.dispatch(request); } });
  const origin = 'http://127.0.0.1:3219';
  const h = await createApplicationCore({ origins: [origin], registration: createCourseRegistration(), vault, host, mode: 'test', evaluationFactory: createTestEvaluationService, canvasStorage: { directory: root, workspaceId: FIXTURE_WORKSPACE, receiptKey: FIXTURE_RECEIPT_KEY } });
  closers.push(() => h.app.close());
  function client() {
    let cookie = '';
    const send = async (url: string, body?: unknown) => { const response = await h.app.inject({ method: body === undefined ? 'GET' : 'POST', url: `/api/v1${url}`, headers: { host: '127.0.0.1:3219', origin, cookie, ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, ...(body === undefined ? {} : { payload: JSON.stringify(body) }) }); const value = response.headers['set-cookie']; if (typeof value === 'string') cookie = value.split(';')[0]!; return response; };
    return { send };
  }
  const c = client(), session = (await c.send('/sessions', { protocolVersion: VERSIONS.api })).json();
  const binding = (await c.send('/credentials', { protocolVersion: VERSIONS.api, requestId: randomUUID(), bindingId: 'model', endpoint: fixtureModel.endpoint, secret: 'fixture-only-secret' })).json().binding;
  const body = () => ({ canvasVersion: '2.0.0', workspaceId: FIXTURE_WORKSPACE, levelId: 'connect-model', graph: fixtureCanvas('connect-model'), target: { kind: 'teaching', round: 1, currentInput: 'fixture question', history: [] }, maxModelCalls: 4, requestId: randomUUID(), editorState: fixtureEditor, bindingRefs: [{ bindingId: 'model', generation: binding.generation }] });
  async function wait(runId: string) { for (let i = 0; i < 100; i++) { const response = await c.send(`/runs/${runId}`); const view = response.json(); if (response.statusCode !== 200) throw Error(JSON.stringify(view)); if (!['queued', 'running'].includes(view.status)) return view; await new Promise(resolve => setTimeout(resolve, 10)); } throw Error('Run did not finish'); }
  return { ...h, ...wire, vault, wireAccounts, root, client, c, session, body, wait };
}
describe('canvas HTTP and production desktop callback assembly', () => {
  it('public authoring routes reject all four singleton kinds and untrusted history switches before adapter dispatch', async () => {
    const h = await setup();
    for (const kind of ['input.current', 'input.history', 'tools.define', 'output']) {
      const request = h.body();
      request.graph.nodes = [canvasNode('first', kind), canvasNode('second', kind)]; request.graph.edges = [];
      const { requestId: _id, editorState: _editor, bindingRefs: _refs, ...preflight } = request;
      for (const budgetPolicy of ['canvas-legacy-v1', 'canvas-output-8192-v1']) {
        const checked = await h.c.send('/canvas/compile', { ...preflight, budgetPolicy });
        expect(checked.statusCode).toBe(200); expect(checked.json().ok).toBe(false);
        expect(checked.json().diagnostics.map((d: { nodeId: string }) => d.nodeId)).toEqual(['first', 'second']);
        const started = await h.c.send('/runs', { ...request, requestId: randomUUID(), budgetPolicy });
        expect(started.statusCode).toBe(400); expect(started.json().error.code).toBe('VALIDATION_FAILED'); expect(started.json().error.diagnostics.every((d: { code: string }) => d.code === 'TEACHING_SINGLETON')).toBe(true);
      }
      for (const patch of [{ skipSingletonValidation: true }, { history: true }, { canvasVersion: '1.0.0' }]) {
        expect((await h.c.send('/canvas/compile', { ...preflight, ...patch })).statusCode).toBe(400);
        expect((await h.c.send('/runs', { ...request, ...patch })).statusCode).toBe(400);
      }
    }
    expect(h.counts()).toEqual({ model: 0, tool: 0 });
  });
  it('reads latest-attempt without graph/compile, validates scope and preserves strict latest-run and evaluation identity', async () => {
    const h = await setup(), request = h.body();
    const scope = { canvasVersion: '2.0.0', workspaceId: FIXTURE_WORKSPACE, levelId: 'connect-model', scope: { kind: 'teaching', round: 1 } };
    expect((await h.c.send('/canvas/latest-attempt', scope)).json()).toEqual({ run: null });
    const started = await h.c.send('/runs', request), run = await h.wait(started.json().handle.runId);
    const counts = h.counts();
    const before = (await h.c.send(`/canvas/levels/connect-model/progress?workspaceId=${FIXTURE_WORKSPACE}&methodHash=${run.method.methodHash}`)).json();
    const result = await h.c.send('/canvas/latest-attempt', scope);
    expect(result.statusCode, result.body).toBe(200); expect(result.json().run.runId).toBe(run.runId);
    const invalid = { canvasVersion: '2.0.0', workspaceId: FIXTURE_WORKSPACE, levelId: 'connect-model', graph: { ...request.graph, edges: [] }, target: { ...request.target, currentInput: 'new input' }, maxModelCalls: 4 };
    expect((await h.c.send('/canvas/latest-run', invalid)).json().run).toBeNull();
    expect((await h.c.send('/canvas/latest-attempt', scope)).json().run.method).toEqual(run.method);
    expect((await h.c.send('/canvas/latest-attempt', { ...scope, graph: invalid.graph })).statusCode).toBe(400);
    expect((await h.c.send('/canvas/latest-attempt', { ...scope, workspaceId: randomUUID() })).statusCode).toBe(403);
    expect((await h.c.send('/canvas/latest-attempt', { ...scope, levelId: 'session-control' })).statusCode).toBe(404);
    expect((await h.c.send('/canvas/latest-attempt', { ...scope, scope: { kind: 'teaching', round: 4 } })).statusCode).toBe(400);
    expect((await h.c.send('/canvas/latest-attempt', { ...scope, scope: { kind: 'case', taskSetVersion: 'old', caseId: 'connect-explain' } })).statusCode).toBe(409);
    expect((await h.c.send('/canvas/latest-attempt', { ...scope, scope: { kind: 'case', taskSetVersion: '2.0.0', caseId: 'compose-carry' } })).statusCode).toBe(409);
    expect((await h.client().send('/canvas/latest-attempt', scope)).statusCode).toBe(401);
    expect((await h.app.inject({ method: 'POST', url: '/api/v1/canvas/latest-attempt', headers: { host: '127.0.0.1:3219', origin: 'https://foreign.invalid' }, payload: scope })).statusCode).toBe(403);
    const mismatch = await h.c.send(`/runs/${run.runId}/evaluate`, { canvasVersion: '2.0.0', workspaceId: FIXTURE_WORKSPACE, methodHash: `sha256:${'0'.repeat(64)}`, input: run.input, requestId: randomUUID(), editorState: fixtureEditor });
    expect(mismatch.statusCode).toBe(409);
    const after = (await h.c.send(`/canvas/levels/connect-model/progress?workspaceId=${FIXTURE_WORKSPACE}&methodHash=${run.method.methodHash}`)).json();
    expect(after).toEqual(before); expect(h.counts()).toEqual(counts);
    await h.app.close(); const reopened = await setup(h.root);
    expect((await reopened.c.send('/canvas/latest-attempt', scope)).json().run).toEqual(result.json().run);
    expect(reopened.counts()).toEqual({ model: 0, tool: 0 });
  });
  it('freezes a Run, exposes I/O, evaluates existing evidence, and restores under a fresh same-workspace cookie', async () => {
    const h = await setup(), request = h.body();
    expect((await h.c.send('/canvas/workspace')).json()).toEqual({ canvasVersion: '2.0.0', workspaceId: FIXTURE_WORKSPACE, origin: 'test' });
    const compile = await h.c.send('/canvas/compile', (({ editorState: _e, bindingRefs: _b, requestId: _id, ...rest }) => rest)(request)); expect(compile.json().ok).toBe(true); expect(h.counts()).toEqual({ model: 0, tool: 0 });
    const started = await h.c.send('/runs', request); expect(started.statusCode, started.body).toBe(200); const runId = started.json().handle.runId;
    const view = await h.wait(runId); expect(view.report.status).toBe('completed'); expect(view.canvas.persistence).toBe('durable');
    expect((await h.c.send(`/runs/${runId}/evidence`)).json().evidence.activations.length).toBeGreaterThan(0);
    const sse = await h.c.send(`/runs/${runId}/events?afterSeq=0`); expect(sse.body).toContain('completed');
    const before = h.counts(); const evaluate = { canvasVersion: '2.0.0', workspaceId: FIXTURE_WORKSPACE, methodHash: view.method.methodHash, input: view.input, requestId: randomUUID(), editorState: fixtureEditor };
    const result = await h.c.send(`/runs/${runId}/evaluate`, evaluate); expect(result.statusCode, result.body).toBe(200); expect(result.json().judgment.teachingPassed).toBe(true); expect(h.counts()).toEqual(before);
    expect((await h.c.send(`/runs/${runId}?workspaceId=${randomUUID()}`)).statusCode).toBe(403);
    const wrong = await h.c.send('/runs', { ...h.body(), workspaceId: randomUUID() }); expect(wrong.statusCode).toBe(403);
    await h.app.close(); const reopened = await setup(h.root); expect(reopened.session.sessionId).not.toBe(h.session.sessionId);
    expect((await reopened.c.send(`/runs/${runId}`)).json().canvas.eligibility.eligible).toBe(true);
    const repeated = await reopened.c.send(`/runs/${runId}/evaluate`, evaluate); expect(repeated.json().judgment).toEqual(result.json().judgment); expect(reopened.counts()).toEqual({ model: 0, tool: 0 });
  });
  it('validates exact selected connection and binds only in the private callback without a probe', async () => {
    const h = await setup(), connection = { id: 'saved', provider: 'deepseek', endpoint: fixtureModel.endpoint, model: fixtureModel.model, options: fixtureModel.options };
    const scope = (await h.c.send('/canvas/connection-scope', { workspaceId: FIXTURE_WORKSPACE, sessionId: h.session.sessionId, documentKey: 'test' })).json();
    const target = { ...scope, bindingId: 'model', selectionVersion: 1 };
    const selected = await h.c.send('/canvas/connection', { target, connection }); expect(selected.statusCode, selected.body).toBe(200);
    const input = { target, connection, secret: 'dummy-private-remembered-secret' };
    await expect(h.desktopBackend.restore({ ...input, connection: { ...connection, endpoint: 'https://other.example' } })).rejects.toMatchObject({ code: 'CONNECTION_SCOPE' });
    await expect(h.desktopBackend.restore({ ...input, target: { ...target, sessionId: randomUUID() } })).rejects.toMatchObject({ code: 'CONNECTION_SCOPE' });
    await expect(h.desktopBackend.restore(input)).resolves.toMatchObject({ restored: true }); expect(h.counts()).toEqual({ model: 0, tool: 0 });
    expect(JSON.stringify((await h.c.send('/session')).json())).not.toContain(input.secret);
    expect(await h.desktopBackend.active()).toEqual({ active: false }); await h.desktopBackend.drain();
  });

  it.each(['same', 'different'] as const)('keeps exact account ids and generations through two compiled LLMs with %s metadata', async metadata => {
    const h = await setup(), a = { id: 'account-a', provider: 'deepseek', endpoint: fixtureModel.endpoint, model: fixtureModel.model, options: fixtureModel.options }, b = metadata === 'same' ? { ...a, id: 'account-b' } : { ...a, id: 'account-b', endpoint: 'https://second.invalid/v1', model: 'second-fixture', options: { temperature: 0.2 } };
    const scope = (await h.c.send('/canvas/connection-scope', { workspaceId: FIXTURE_WORKSPACE, sessionId: h.session.sessionId, documentKey: 'L1' })).json();
    const at = { ...scope, bindingId: 'model', selectionVersion: 1 }, bt = { ...scope, bindingId: 'second', selectionVersion: 1 };
    for (const [target, connection] of [[at, a], [bt, b]] as const) expect((await h.c.send('/canvas/connection', { target, connection })).statusCode).toBe(200);
    await expect(h.desktopBackend.restore({ target: at, connection: b, secret: 'dummy-account-B' })).rejects.toMatchObject({ code: 'CONNECTION_SCOPE' });
    // Restore B before A; every result belongs to its exact target, independent of metadata equality.
    const br = await h.desktopBackend.restore({ target: bt, connection: b, secret: 'dummy-account-B' });
    const ar = await h.desktopBackend.restore({ target: at, connection: a, secret: 'dummy-account-A' });
    expect(ar.binding.generation).not.toBe(br.binding.generation);
    expect(h.counts()).toEqual({ model: 0, tool: 0 });
    const graph = fixtureCanvas('connect-model'); graph.bindings.push({ ...fixtureModel, bindingId: 'second', endpoint: b.endpoint, model: b.model, options: b.options });
    graph.nodes.push(canvasNode('second', 'llm.call', { ...graph.nodes.find(node => node.id === 'call')!.config, bindingId: 'second' }));
    graph.edges = graph.edges.filter(edge => edge.id !== 'answer'); graph.edges.push(canvasEdge('serial', 'call', 'text', 'second', 'text'), canvasEdge('last', 'second', 'text', 'output', 'text'));
    const request = { ...h.body(), graph, bindingRefs: [ar.binding, br.binding].map(binding => ({ bindingId: binding.bindingId, generation: binding.generation })) };
    const started = await h.c.send('/runs', request); expect(started.statusCode, started.body).toBe(200);
    const run = await h.wait(started.json().handle.runId); expect(run.report.status, JSON.stringify(run.report.diagnostics)).toBe('completed');
    expect(h.requests[0]?.body).toMatchObject({ model: a.model }); expect(h.requests[1]?.body).toMatchObject({ model: b.model });
    if (metadata === 'different') expect(h.requests[1]?.body).toMatchObject({ temperature: 0.2 });
    expect(h.wireAccounts).toEqual(['A', 'B']); expect(h.requests.map(item => item.url)).toEqual([`${a.endpoint}/chat/completions`, `${b.endpoint}/chat/completions`]);
    const grade = await h.c.send(`/runs/${run.runId}/evaluate`, { canvasVersion: '2.0.0', workspaceId: FIXTURE_WORKSPACE, methodHash: run.method.methodHash, input: run.input, requestId: randomUUID(), editorState: fixtureEditor });
    expect(grade.json().judgment.diagnostics.map((item: { code: string }) => item.code)).toContain('SINGLE_MODEL_REQUIRED');
    // Same saved account may independently authorize B; A is unaffected.
    const bt2 = { ...bt, selectionVersion: 2 }; await h.c.send('/canvas/connection', { target: bt2, connection: a });
    const shared = await h.desktopBackend.restore({ target: bt2, connection: a, secret: 'dummy-account-A' });
    expect(shared.binding.bindingId).toBe('second'); expect((await h.c.send('/canvas/connection-status', at)).json().binding).toEqual(ar.binding);
    const stale = await h.c.send('/runs', { ...request, requestId: randomUUID() }); expect(stale.statusCode).not.toBe(200); expect(h.counts().model).toBe(2);
  });
  it('rejects missing target, old versions, changed-back metadata and cross-scope restores without touching another target', async () => {
    const h = await setup(), connection = { id: 'one', provider: 'deepseek', endpoint: fixtureModel.endpoint, model: fixtureModel.model, options: fixtureModel.options };
    const activate = async (documentKey: string) => (await h.c.send('/canvas/connection-scope', { workspaceId: FIXTURE_WORKSPACE, sessionId: h.session.sessionId, documentKey })).json();
    const scope = await activate('L1'), target = { ...scope, bindingId: 'model', selectionVersion: 1 };
    expect((await h.c.send('/canvas/connection', { connection })).statusCode).toBe(400);
    await h.c.send('/canvas/connection', { target, connection });
    const input = { target, connection, secret: 'dummy-account-A' };
    for (const patch of [{ workspaceId: randomUUID() }, { sessionId: randomUUID() }, { documentKey: 'L2' }, { scopeId: randomUUID() }, { bindingId: 'other' }]) await expect(h.desktopBackend.restore({ ...input, target: { ...target, ...patch } })).rejects.toMatchObject({ code: 'CONNECTION_SCOPE' });
    await h.c.send('/canvas/connection', { target: { ...target, selectionVersion: 2 }, connection: { ...connection, model: 'changed' } });
    await h.c.send('/canvas/connection', { target: { ...target, selectionVersion: 3 }, connection });
    await expect(h.desktopBackend.restore(input)).rejects.toMatchObject({ code: 'CONNECTION_SCOPE' });
    expect((await h.c.send('/canvas/connection', { target, connection })).statusCode).toBe(403);
    const current = { ...target, selectionVersion: 3 }; await h.desktopBackend.restore({ ...input, target: current });
    const nextScope = await activate('L2'); const next = { ...nextScope, bindingId: 'model', selectionVersion: 1 };
    await h.c.send('/canvas/connection', { target: next, connection: { ...connection, id: 'other-account' } });
    expect((await h.c.send('/canvas/connection-status', next)).json().binding).toBeNull();
    await expect(h.desktopBackend.restore({ ...input, target: current })).rejects.toMatchObject({ code: 'CONNECTION_SCOPE' });
    expect(h.counts()).toEqual({ model: 0, tool: 0 });
  });
  it('carries an identical bound connection into the next level once, and revokes what the next level does not take', async () => {
    const h = await setup(), connection = { id: 'model', provider: 'deepseek', endpoint: fixtureModel.endpoint, model: fixtureModel.model, options: fixtureModel.options }, spare = { ...connection, id: 'account-spare' };
    const activate = async (documentKey: string) => (await h.c.send('/canvas/connection-scope', { workspaceId: FIXTURE_WORKSPACE, sessionId: h.session.sessionId, documentKey })).json();
    const first = await activate('L1'), model = { ...first, bindingId: 'model', selectionVersion: 1 }, other = { ...first, bindingId: 'spare', selectionVersion: 1 };
    expect((await h.c.send('/canvas/connection', { target: model, connection })).json().binding).toBeNull();
    await h.c.send('/canvas/connection', { target: other, connection: spare });
    const { binding } = await h.desktopBackend.restore({ target: model, connection, secret: 'dummy-carry-A' });
    await h.desktopBackend.restore({ target: other, connection: spare, secret: 'dummy-carry-B' });
    // Level two takes over the same binding with the identical connection; no secret travels and a run may use it.
    const second = await activate('L2'), next = { ...second, bindingId: 'model', selectionVersion: 1 };
    const taken = await h.c.send('/canvas/connection', { target: next, connection });
    expect(taken.json().binding).toEqual(binding); expect(taken.body).not.toContain('dummy-carry');
    expect((await h.c.send('/canvas/connection-status', next)).json().binding).toEqual(binding);
    const started = await h.c.send('/runs', { ...h.body(), bindingRefs: [{ bindingId: 'model', generation: binding.generation }] }); expect(started.statusCode, started.body).toBe(200);
    expect((await h.wait(started.json().handle.runId)).report.status).toBe('completed');
    // Level two never used 'spare', so the next change revokes it; an identical selection then starts unbound.
    const third = await activate('L3');
    expect((await h.c.send('/canvas/connection', { target: { ...third, bindingId: 'spare', selectionVersion: 1 }, connection: spare })).json().binding).toBeNull();
    // Changed settings never take one over, and the carried key is revoked.
    expect((await h.c.send('/canvas/connection', { target: { ...third, bindingId: 'model', selectionVersion: 1 }, connection: { ...connection, model: 'changed-model' } })).json().binding).toBeNull();
    const stale = await h.c.send('/runs', { ...h.body(), requestId: randomUUID(), bindingRefs: [{ bindingId: 'model', generation: binding.generation }] }); expect(stale.statusCode).not.toBe(200);
  });
  it('copies a carried fresh connection to a rebuilt component, but never across accounts or when it is ambiguous', async () => {
    const h = await setup(), fresh = (id: string) => ({ id, provider: 'deepseek', endpoint: fixtureModel.endpoint, model: fixtureModel.model, options: fixtureModel.options });
    const activate = async (documentKey: string) => (await h.c.send('/canvas/connection-scope', { workspaceId: FIXTURE_WORKSPACE, sessionId: h.session.sessionId, documentKey })).json();
    const select = async (scope: object, bindingId: string, connection: object) => (await h.c.send('/canvas/connection', { target: { ...scope, bindingId, selectionVersion: 1 }, connection })).json().binding;
    const first = await activate('L1'); await select(first, 'model', fresh('model'));
    await h.desktopBackend.restore({ target: { ...first, bindingId: 'model', selectionVersion: 1 }, connection: fresh('model'), secret: 'dummy-copy-A' });
    // Level two rebuilt its LLM Call: a new binding with the same fresh settings is authorized by a copy.
    const second = await activate('L2'), copied = await select(second, 'rebuilt', fresh('rebuilt'));
    expect(copied).toMatchObject({ bindingId: 'rebuilt', state: 'bound' });
    const graph = fixtureCanvas('connect-model'); graph.bindings = graph.bindings.map(binding => binding.kind === 'model' ? { ...binding, bindingId: 'rebuilt' } : binding);
    graph.nodes = graph.nodes.map(node => node.kind === 'llm.call' ? { ...node, config: { ...node.config, bindingId: 'rebuilt' } } : node);
    const started = await h.c.send('/runs', { ...h.body(), graph, bindingRefs: [{ bindingId: 'rebuilt', generation: copied.generation }] }); expect(started.statusCode, started.body).toBe(200);
    expect((await h.wait(started.json().handle.runId)).report.status).toBe('completed');
    // A saved account is a different account even with the same settings.
    expect(await select(second, 'saved', { ...fresh('saved'), id: 'account-b' })).toBeNull();
    // Level three carries 'rebuilt' and the untouched 'model' was revoked; a second fresh binding copies from 'rebuilt' alone.
    const third = await activate('L3');
    expect(await select(third, 'another', fresh('another'))).toMatchObject({ bindingId: 'another', state: 'bound' });
    // Two carried fresh authorizations make a copy ambiguous, so nothing is copied.
    await select(third, 'rebuilt', fresh('rebuilt'));
    const fourth = await activate('L4');
    expect(await select(fourth, 'brand-new', fresh('brand-new'))).toBeNull();
    expect(await select(fourth, 'another', fresh('another'))).toMatchObject({ bindingId: 'another', state: 'bound' });
  });
  it('refuses activation and selection changes during a frozen Run without invalidating its authorization', async () => {
    let release!: () => void; const hold = new Promise<void>(done => { release = done; });
    const h = await setup(undefined, hold), connection = { id: 'one', provider: 'deepseek', endpoint: fixtureModel.endpoint, model: fixtureModel.model, options: fixtureModel.options };
    const scope = (await h.c.send('/canvas/connection-scope', { workspaceId: FIXTURE_WORKSPACE, sessionId: h.session.sessionId, documentKey: 'L1' })).json();
    const target = { ...scope, bindingId: 'model', selectionVersion: 1 }; await h.c.send('/canvas/connection', { target, connection });
    const { binding } = await h.desktopBackend.restore({ target, connection, secret: 'dummy-account-A' });
    const started = await h.c.send('/runs', { ...h.body(), bindingRefs: [{ bindingId: 'model', generation: binding.generation }] });
    try {
      expect(started.statusCode).toBe(200);
      expect((await h.c.send('/canvas/connection-scope', { workspaceId: FIXTURE_WORKSPACE, sessionId: h.session.sessionId, documentKey: 'L2' })).statusCode).toBe(409);
      expect((await h.c.send('/canvas/connection', { target: { ...target, selectionVersion: 2 }, connection })).statusCode).toBe(409);
      expect((await h.c.send('/canvas/connection-status', target)).json().binding).toEqual(binding);
    } finally { release(); }
    expect((await h.wait(started.json().handle.runId)).report.status).toBe('completed');
  });
  it('keeps cancel/drain active until the owned transport actually stops and persists its terminal state', async () => {
    let release!: () => void; const hold = new Promise<void>(resolve => { release = resolve; });
    const h = await setup(undefined, hold), started = await h.c.send('/runs', h.body()), runId = started.json().handle.runId;
    for (let i = 0; i < 50 && h.counts().model === 0; i++) await new Promise(resolve => setTimeout(resolve, 5));
    expect(await h.desktopBackend.active()).toEqual({ active: true }); let drained = false;
    const cancelled = h.desktopBackend.cancel(), draining = h.desktopBackend.drain().then(() => { drained = true; });
    await new Promise(resolve => setTimeout(resolve, 30)); expect(drained).toBe(false); expect(await h.desktopBackend.active()).toEqual({ active: true });
    release(); await cancelled; await draining;
    const view = (await h.c.send(`/runs/${runId}`)).json(); expect(view.status).toBe('cancelled'); expect(view.persistence).toBe('durable'); expect(view.eligibility.eligible).toBe(false); expect(await h.desktopBackend.active()).toEqual({ active: false });
  });
});
