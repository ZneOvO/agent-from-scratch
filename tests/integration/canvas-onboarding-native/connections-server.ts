// Final native integration fixture. Renderer and Windows DPAPI host are unchanged; external dispatch alone is deterministic.
import { resolve, join } from 'node:path';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { createApplicationCore } from '../../../apps/server/src/application';
import { createCredentialVault } from '../../../apps/server/credentials';
import { createTestIntegrations } from '../../../packages/integrations/testing';
import { createTestEvaluationService } from '../../../packages/evaluation/testing';
import { createCourseRegistration, createConnectModelPackage, createComposeMessagesPackage, createCallToolsPackage, createBuildLoopPackage, createSessionControlPackage } from '../../../packages/levels/server';
import { fixtureCanvasService, fixtureCanvas, canvasNode, canvasEdge, teachFixtureCanvas, fixtureDispatcher, FIXTURE_RECEIPT_KEY, FIXTURE_WORKSPACE } from '../../fixtures/canvas';
import { getCanvasTaskSet } from '../../../packages/levels/src/canvas-tasks';
import {readDesktopBootstrap, createLauncherControl} from '../../../apps/server/src/launcher-control';
const native=await readDesktopBootstrap();if(!native.context.test||native.context.workspaceId!==FIXTURE_WORKSPACE)throw Error('Isolated test workspace required');
const directory=join(native.context.dataRoot,'connections-g01-service');await mkdir(directory,{recursive:true});
let seeded=false;try{await readFile(join(directory,'seed-counts.json'));seeded=true;}catch(error){if(!(error&&typeof error==='object'&&'code' in error&&error.code==='ENOENT'))throw error;}
if(!seeded){
// Verified old L4 completion is an initial-state fixture. UI starts with an entirely new vault.
const seed = await fixtureCanvasService({ directory: join(directory, 'course') });
await teachFixtureCanvas(seed, 'build-loop');
const dual = fixtureCanvas('build-loop');
dual.nodes.push(canvasNode('review', 'llm.call', { bindingId: 'review-model', maxOutputTokens: 2048, tools: [], requiredCapabilities: ['streaming'] }));
dual.bindings.push({ bindingId: 'review-model', kind: 'model', endpoint: 'https://fixture-second.example/v1', model: 'fixture-second', options: { temperature: .2 } });
dual.edges = dual.edges.filter(edge => !(edge.kind === 'control' && edge.from.nodeId === 'compose' && edge.to.nodeId === 'definitions'));
dual.edges.push(canvasEdge('review-input', 'compose', 'messages', 'review', 'messages'), canvasEdge('review-enter', 'compose', 'next', 'review', 'enter', 'control'), canvasEdge('review-exit', 'review', 'next', 'definitions', 'enter', 'control'));
const second = seed.vault.service.bind({ sessionId: seed.sessionId, bindingId: 'review-model', endpoint: 'https://fixture-second.example/v1', secret: 'dummy-seed-never-real', expiresAt: new Date(Date.now()+3600000).toISOString() });
if (!second.ok) throw Error('seed binding');
for (const task of getCanvasTaskSet('build-loop')!.cases) {
  const request = seed.request('build-loop', { kind: 'case', taskSetVersion: '2.0.0', caseId: task.caseId }, dual);
  request.bindingRefs = request.bindingRefs.map(ref => ref.bindingId === 'review-model' ? { ...ref, generation: second.value.generation } : ref);
  const run = await seed.run(request), result = await seed.evaluate(run.runId); if (result.judgment.outcome !== 'success') throw Error(JSON.stringify(result.judgment));
}
await writeFile(join(directory, 'seed-counts.json'), JSON.stringify({ source: 'trusted initial course fixture only', counts: seed.counts(), realModelCalls: 0, realWebpageCalls: 0 }));
await seed.close();
}
const vault = createCredentialVault(), wire = fixtureDispatcher(), requests: object[] = [];
const host = createTestIntegrations(vault.transport, { dns: async () => [{ address: '93.184.216.34', family: 4 }], dispatch: async request => {
  if (request.method === 'POST') {
    const body = JSON.parse(request.body!), header = request.headers.authorization ?? request.headers.Authorization;
    requests.push({ endpoint: request.url.origin, path: request.url.pathname, model: body.model, temperature: body.temperature ?? null, topP: body.top_p ?? null, thinking: body.thinking ?? null, account: header === 'Bearer dummy-fixture-account-a' ? 'A' : header === 'Bearer dummy-fixture-account-b' ? 'B' : header === 'Bearer dummy-fixture-account-c' ? 'C' : 'typed-example', messages: body.messages, maxTokens: body.max_tokens });
  }
  return wire.dispatch(request);
} });
const registration = createCourseRegistration({ packages: [createConnectModelPackage(), createComposeMessagesPackage(), createCallToolsPackage(), createBuildLoopPackage(), createSessionControlPackage()].map(entry => ({ ...entry, profile: { ...entry.profile, origin: 'test', requiredEvidenceOrigin: 'test' } })) });
const { app, serviceInstance } = await createApplicationCore({ origins: ['http://127.0.0.1:3210'], webRoot: resolve('dist/web'), registration, vault, host, mode: 'test', evaluationFactory: createTestEvaluationService, canvasStorage: { directory: join(directory, 'course'), workspaceId: FIXTURE_WORKSPACE, receiptKey: FIXTURE_RECEIPT_KEY }, agentSessionUserDataDirectory: join(directory, 'level05') });

const events:object[]=[];
// Whitelist non-secret fields. Never retain bind secrets, headers or import tokens.
app.addHook('preHandler',async request=>{const body=request.body as {target?:unknown;connection?:unknown;bindingRefs?:unknown}|undefined;if(request.method==='POST'&&request.url.startsWith('/api/v1/'))events.push({path:request.url,target:body?.target,connection:body?.connection,bindingRefs:body?.bindingRefs});});
app.get('/fixture-state',()=>({requests,events,counts:wire.counts(),real:{model:0,webpage:0},workspaceId:FIXTURE_WORKSPACE}));
const control=createLauncherControl(app,native);await app.listen({host:'127.0.0.1',port:3210});control.ready('http://127.0.0.1:3210',serviceInstance);
