// Isolated local fixture; never uses real credentials or external transports.
import Fastify from 'fastify';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fixtureCanvasService, teachFixtureCanvas } from '../../../../../../tests/fixtures/canvas';
import type { FixtureBehavior } from '../../../../../../tests/fixtures/canvas';
import { sessionApplicationFixture } from '../../../../../../tests/fixtures/level05/application';
import type { SessionConnection } from '@agent-learning/contracts';
import { importBuildLoopExecution, sessionRoundReference } from '../../../../../../packages/levels/src';
import { parseCanvasDocument } from '../state';
import { validateEditor } from '../../../../../server/src/canvas/service';
const directory = resolve(process.env['CANVAS_EVIDENCE_RUNTIME'] ?? 'docs/work-products/canvas-visual-interaction-overhaul/n02/runtime', `service-${Date.now()}`);
await mkdir(directory,{recursive:true});
const fixture = await fixtureCanvasService({directory});
const app = Fastify();
app.addHook('onRequest',async(request,reply)=>{
  if(request.headers.origin === (process.env['CANVAS_HARNESS_ORIGIN'] ?? 'http://127.0.0.1:5173')) reply.header('Access-Control-Allow-Origin',request.headers.origin).header('Access-Control-Allow-Headers','Content-Type');
});
app.options('/n02/run',async()=>({ok:true}));
app.post('/n02/run',async(request,reply)=>{
  try {
    const document = parseCanvasDocument(request.body); validateEditor(document.editorState,document.graph);
    // Production additions now own independent bindings. Bind each isolated fixture
    // instance explicitly; never rewrite its graph or borrow a personal profile.
    const generations = new Map<string, number>();
    for (const binding of document.graph.bindings) if (binding.kind === 'model') {
      const bound = fixture.vault.service.bind({ sessionId: fixture.sessionId, bindingId: binding.bindingId, endpoint: binding.endpoint, secret: 'dummy-fixture-model-secret', expiresAt: new Date(Date.now() + 3600000).toISOString() });
      if (!bound.ok) throw new Error('fixture independent binding');
      generations.set(binding.bindingId, bound.value.generation);
    }
    const body = fixture.request('connect-model',{kind:'teaching',round:1,currentInput:'n02 pointer fixture question',history:[]},document.graph);
    body.editorState=document.editorState;
    body.budgetPolicy=document.budgetPolicy;
    body.bindingRefs=body.bindingRefs.map(ref=>({ ...ref, generation:generations.get(ref.bindingId) ?? ref.generation }));
    const compiled=await fixture.service.compile(fixture.sessionId,body);
    if(!compiled.ok)return {compiled};
    const run=await fixture.run(body), evaluation=await fixture.service.evaluate(fixture.sessionId,run.runId,{canvasVersion:'2.0.0',workspaceId:body.workspaceId,methodHash:run.method.methodHash,input:run.input,requestId:crypto.randomUUID(),editorState:document.editorState});
    const result={compiled,run,evaluation,fixtureCounts:fixture.counts(),realRequests:{model:0,web:0}};
    await writeFile(resolve(directory,`${run.runId}.json`),JSON.stringify({document,...result},null,2));
    return result;
  } catch(error) { return reply.code(400).send({error:error instanceof Error?error.message:String(error)}); }
});
app.get('/n02/health',async()=>({ok:true,directory,counts:fixture.counts()}));
// Actual orchestrator observations, deliberately held at the fixture transport boundary.
// The browser never creates timed node states and this service has no external transport.
const runtimeBehavior: FixtureBehavior = {};
const runtimeFixture = await fixtureCanvasService({ directory: resolve(directory, 'observed-runtime'), behavior: runtimeBehavior });
let prepared: Promise<unknown> | undefined, release: (() => void) | undefined;
app.options('/n03/*', async () => ({ ok: true }));
app.post('/n03/start', async () => {
  prepared ??= teachFixtureCanvas(runtimeFixture, 'build-loop'); await prepared;
  runtimeBehavior.hold = new Promise<void>(resolve => { release = resolve; });
  const request = runtimeFixture.request('build-loop', { kind: 'teaching', round: 3, currentInput: '读取 https://docs.python.org/3/tutorial/introduction.html 并回答。', history: [] });
  const started = await runtimeFixture.service.start(runtimeFixture.sessionId, request);
  return runtimeFixture.service.evidence(runtimeFixture.sessionId, request.workspaceId, started.handle.runId);
});
app.post('/n03/release', async () => { release?.(); return { ok: true }; });
app.get<{ Params: { runId: string }; Querystring: { after?: string } }>('/n03/observe/:runId', request => runtimeFixture.service.observe(runtimeFixture.sessionId, runtimeFixture.storeOptions.workspaceId, request.params.runId, Number(request.query.after ?? 0)));
app.get<{ Params: { runId: string } }>('/n03/evidence/:runId', request => runtimeFixture.service.evidence(runtimeFixture.sessionId, runtimeFixture.storeOptions.workspaceId, request.params.runId));
let sessionFixture: Awaited<ReturnType<typeof sessionApplicationFixture>> | undefined;
let sessionRelease: (() => void) | undefined, sessionConnection: SessionConnection | undefined;
app.post('/n03/session/setup', async () => {
  if (!sessionFixture) {
    let first = true;
    sessionFixture = await sessionApplicationFixture({ directory: resolve(directory, 'session-observation'), origin: 'http://127.0.0.1:5293', beforeModel: async () => { if (first) { first = false; await new Promise<void>(resolve => { sessionRelease = resolve; }); } }, steps: [{ urls: ['https://docs.python.org/3/tutorial/introduction.html'] }, { text: 'Fixture final answer' }] });
    await sessionFixture.app.listen({ host: '127.0.0.1', port: 5304 });
    await sessionFixture.create(); await sessionFixture.create('b', 'conditionals');
  }
  return { cookie: sessionFixture.headers.cookie, configuration: sessionFixture.configuration, fingerprint: sessionFixture.fingerprint, pid: process.pid, directory: sessionFixture.directory };
});
app.post('/n03/session/start', async () => {
  if (!sessionFixture) throw Error('setup first');
  const input = await sessionFixture.add(); const started = await sessionFixture.start(input.inputId); sessionConnection = started.state.connection;
  const consumed = await sessionFixture.until(() => sessionFixture!.status(sessionConnection!), value => value.state.consumption !== null);
  await sessionFixture.acknowledge(consumed); return sessionFixture.status(sessionConnection);
});
app.post('/n03/session/release', async () => {
  sessionRelease?.();
  if (sessionFixture && sessionConnection) { const completed = await sessionFixture.finish(sessionConnection); await writeFile(resolve(directory, 'session-completed.json'), JSON.stringify({ completed, model: sessionFixture.requests, tool: sessionFixture.toolRequests, realRequests: { model: 0, web: 0 } }, null, 2)); return completed; }
  throw Error('start first');
});
app.get('/n03/session/state', async () => sessionFixture && sessionConnection ? sessionFixture.status(sessionConnection) : null);
app.get('/n03/session/imported', async () => {
  const compiled = await runtimeFixture.service.compile(runtimeFixture.sessionId, runtimeFixture.request('build-loop', { kind: 'case', taskSetVersion: '2.0.0', caseId: 'loop-three-pages' }));
  if (!compiled.ok) throw Error(JSON.stringify(compiled.diagnostics));
  return sessionRoundReference(importBuildLoopExecution(compiled.solution), 5);
});
await app.listen({host:'127.0.0.1',port:Number(process.env['CANVAS_FIXTURE_PORT'] ?? 3197)});
process.on('SIGINT',()=>{release?.(); sessionRelease?.(); void app.close().then(()=>fixture.close()).then(()=>runtimeFixture.close()).then(()=>sessionFixture?.cleanup()).then(()=>process.exit(0));});
