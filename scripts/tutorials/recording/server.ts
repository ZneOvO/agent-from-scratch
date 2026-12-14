// The product, isolated, for recording tutorial clips: the real application core, registry and desktop
// backend, with model and web traffic answered by a local stub and the host's connection store kept in
// memory instead of DPAPI. Nothing leaves the machine. The front end is served from source by Vite.
import { resolve, join } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { createServer } from 'vite';
import { createApplicationCore } from '../../../apps/server/src/application';
import { createCredentialVault } from '../../../apps/server/credentials';
import { createTestIntegrations } from '../../../packages/integrations/testing';
import { createTestEvaluationService } from '../../../packages/evaluation/testing';
import { createCourseRegistration, createConnectModelPackage, createComposeMessagesPackage, createCallToolsPackage, createBuildLoopPackage, createSessionControlPackage } from '../../../packages/levels/server';
import { fixtureCanvasService, fixtureCanvas, canvasNode, canvasEdge, teachFixtureCanvas, fixtureDispatcher, FIXTURE_RECEIPT_KEY, FIXTURE_WORKSPACE } from '../../../tests/fixtures/canvas';
import { CANVAS_LEVEL_IDS, getCanvasTaskSet } from '../../../packages/levels/src/canvas-tasks';
import { COMPOSE_INPUTS } from '../../../packages/levels/src/compose-messages';
import { arrangeCanvas } from '../../../apps/web/src/editor/sharedcanvas/layout';
import { officialConnection } from '../../../apps/web/src/credentials/connection-controller';
import type { CanvasLearningDraft } from '../../../apps/web/src/workspace/canvas-store';
import type { ConnectionTarget } from '@agent-learning/contracts';
import type { DesktopConnection } from '../../../apps/web/src/desktop/bridge';
// @ts-expect-error Plain module shared with the generator scripts.
import { uiSourceCommit } from '../content-data.mjs';

const frontendPort = Number(process.env.TUTORIAL_RECORD_PORT ?? 5295), backendPort = frontendPort + 11;
const origin = `http://127.0.0.1:${frontendPort}`;
if (!process.env.TUTORIAL_RECORD_DATA) throw Error('Set TUTORIAL_RECORD_DATA to a new, empty directory for this recording session.');
const directory = resolve(process.env.TUTORIAL_RECORD_DATA);
await mkdir(directory, { recursive: true });

// Course progress and drafts are prepared by really running and evaluating each level with the executor;
// the old passing records a clip may show are genuine preparation, not a learner's journey from zero.
const seed = await fixtureCanvasService({ directory: join(directory, 'course') }), drafts: Record<string, CanvasLearningDraft> = {};
for (const level of CANVAS_LEVEL_IDS) {
  await teachFixtureCanvas(seed, level);
  for (const task of getCanvasTaskSet(level)!.cases) {
    const request = seed.request(level, { kind: 'case', taskSetVersion: '2.0.0', caseId: task.caseId });
    request.budgetPolicy = 'canvas-output-8192-v1'; for (const node of request.graph.nodes) if (node.kind === 'llm.call') node.config.maxOutputTokens = 8192; request.editorState.positions = arrangeCanvas(request.graph, {});
    const run = await seed.run(request), result = await seed.evaluate(run.runId, request.editorState);
    if (result.judgment.outcome !== 'success') throw Error('Initial course fixture failed ' + level);
    drafts[level] = { budgetPolicy: 'canvas-output-8192-v1', graph: request.graph, editorState: request.editorState, currentInput: String(task.input.task.currentInput), history: [], round: level === 'build-loop' ? 3 : 1, caseId: task.caseId, maxModelCalls: 4, connection: officialConnection(), connectionHistory: [officialConnection()], addedRunIds: [], seenCompletion: true, teachingState: {}, tool: { description: '读取用户指定网页并返回正文与来源', parameterType: 'string', required: true, parameterDescription: '完整 HTTPS 网页地址', confirmed: true } };
  }
}
drafts['compose-messages']!.caseId = null; drafts['compose-messages']!.currentInput = COMPOSE_INPUTS[0]!;
// A two-model level 4 completion, so the level 5 kernel shows two model entries.
const dual = fixtureCanvas('build-loop');
dual.nodes.push(canvasNode('review', 'llm.call', { bindingId: 'review-model', maxOutputTokens: 2048, tools: [], requiredCapabilities: ['streaming'] }));
dual.bindings.push({ bindingId: 'review-model', kind: 'model', endpoint: 'https://fixture-second.example/v1', model: 'fixture-second', options: { temperature: .2 } });
dual.edges = dual.edges.filter(e => !(e.kind === 'control' && e.from.nodeId === 'compose' && e.to.nodeId === 'definitions'));
dual.edges.push(canvasEdge('review-input', 'compose', 'messages', 'review', 'messages'), canvasEdge('review-enter', 'compose', 'next', 'review', 'enter', 'control'), canvasEdge('review-exit', 'review', 'next', 'definitions', 'enter', 'control'));
const second = seed.vault.service.bind({ sessionId: seed.sessionId, bindingId: 'review-model', endpoint: 'https://fixture-second.example/v1', secret: 'dummy-seed-never-real', expiresAt: new Date(Date.now() + 3600000).toISOString() }); if (!second.ok) throw Error('Seed binding');
for (const task of getCanvasTaskSet('build-loop')!.cases) {
  const request = seed.request('build-loop', { kind: 'case', taskSetVersion: '2.0.0', caseId: task.caseId }, dual); request.budgetPolicy = 'canvas-output-8192-v1'; for (const node of request.graph.nodes) if (node.kind === 'llm.call') node.config.maxOutputTokens = 8192; request.editorState.positions = arrangeCanvas(dual, {});
  request.bindingRefs = request.bindingRefs.map(ref => ref.bindingId === 'review-model' ? { ...ref, generation: second.value.generation } : ref);
  const run = await seed.run(request), result = await seed.evaluate(run.runId, request.editorState); if (result.judgment.outcome !== 'success') throw Error('Dual completion seed');
}
const seedCounts = seed.counts(); await seed.close();

const vault = createCredentialVault(), wire = fixtureDispatcher({ answer: body => !body.tools?.length && body.messages.some(message => message.role === 'user' && message.content === COMPOSE_INPUTS[0]) ? '先从变量和基本运算开始，再练习条件与循环。每次学习后写一个小程序，记录遇到的问题。' : null }), requests: object[] = [], bridgeCalls: object[] = [];
const host = createTestIntegrations(vault.transport, { dns: async () => [{ address: '93.184.216.34', family: 4 }], dispatch: async request => {
  if (request.method === 'POST') { const body = JSON.parse(request.body!), header = request.headers.authorization ?? request.headers.Authorization; requests.push({ endpoint: request.url.origin, model: body.model, account: header === 'Bearer dummy-fixture-alpha' ? 'alpha' : header === 'Bearer dummy-fixture-beta' ? 'beta' : 'typed-example', messages: body.messages }); }
  return wire.dispatch(request);
} });
const registration = createCourseRegistration({ packages: [createConnectModelPackage(), createComposeMessagesPackage(), createCallToolsPackage(), createBuildLoopPackage(), createSessionControlPackage()].map(entry => ({ ...entry, profile: { ...entry.profile, origin: 'test', requiredEvidenceOrigin: 'test' } })) });
const { app, desktopBackend } = await createApplicationCore({ origins: [origin], registration, vault, host, mode: 'test', evaluationFactory: createTestEvaluationService, canvasStorage: { directory: join(directory, 'course'), workspaceId: FIXTURE_WORKSPACE, receiptKey: FIXTURE_RECEIPT_KEY }, agentSessionUserDataDirectory: join(directory, 'level05') });
// The host's saved connections: two examples with invalid keys. Binding still goes through the production backend.
const saved = new Map<string, { connection: DesktopConnection; secret: string }>([
  ['alpha', { connection: officialConnection('alpha'), secret: 'dummy-fixture-alpha' }],
  ['beta', { connection: { id: 'beta', provider: 'fixture', endpoint: 'https://fixture-second.example/v1', model: 'fixture-second', options: { temperature: .2 } }, secret: 'dummy-fixture-beta' }],
]);
let failSave = false, failRestore = false;
app.get('/fixture-baseline', () => ({ sourceCommit: uiSourceCommit, workspaceId: FIXTURE_WORKSPACE, origin: 'test', drafts, seedCounts }));
app.get('/fixture-state', () => ({ sourceCommit: uiSourceCommit, requests, bridgeCalls, counts: wire.counts(), saved: [...saved.values()].map(v => v.connection), real: { model: 0, webpage: 0 } }));
app.post('/fixture-fail', async request => { const value = request.body as { save?: boolean; restore?: boolean }; failSave = !!value.save; failRestore = !!value.restore; return { ok: true }; });
app.post('/fixture-bridge', async (request, reply) => {
  const { method, payload: p } = request.body as { method: string; payload: { target: ConnectionTarget; connection: DesktopConnection; secret: string; id: string } };
  bridgeCalls.push({ method, target: p?.target, connectionId: p?.connection?.id });
  try {
    if (method === 'hello') return { version: 1, workspaceId: FIXTURE_WORKSPACE, dataRoot: 'fixture-only', profileRoot: 'fixture-only', origin, test: true };
    if (method === 'tutorial.visibility') return { visible: true };
    if (method === 'connections.list') return [...saved.values()].map(v => v.connection);
    if (method === 'connections.save') { if (failSave) throw Error('PERSISTENCE_FAILED'); saved.set(p.connection.id, { connection: p.connection, secret: p.secret }); return {}; }
    if (method === 'connections.restore') { if (failRestore) throw Error('restore'); const item = saved.get(p.connection.id); if (!item || JSON.stringify(item.connection) !== JSON.stringify(p.connection)) throw Error('metadata'); return await desktopBackend.restore({ ...p, secret: item.secret }); }
    if (method === 'connections.remove') { saved.delete(p.id); return {}; }
    if (method === 'flush.ack') return {};
    throw Error('Unsupported fixture method');
  } catch { return reply.code(409).send({ error: 'DESKTOP_OPERATION_FAILED' }); }
});
await app.listen({ host: '127.0.0.1', port: backendPort });
const proxy = { target: `http://127.0.0.1:${backendPort}`, changeOrigin: false, headers: { host: `127.0.0.1:${frontendPort}` } };
const server = await createServer({ server: { host: '127.0.0.1', port: frontendPort, strictPort: true, proxy: { '/api': proxy, '/fixture-baseline': proxy, '/fixture-state': proxy, '/fixture-fail': proxy, '/fixture-bridge': proxy } } });
await server.listen();
console.log(`Recording fixture ready at ${origin} (source ${uiSourceCommit.slice(0, 7)}); no external transports.`);
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => { void server.close().then(() => app.close()).then(() => process.exit(0)); });
