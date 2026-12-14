import { readDesktopBootstrap, createLauncherControl } from '../../../apps/server/src/launcher-control';
import { sessionRoundReference } from '../../../packages/levels/src/session-control';
import { SolutionSpecSchema } from '@agent-learning/contracts';
import { resolve, join } from 'node:path';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createApplicationCore } from '../../../apps/server/src/application';
import { createCredentialVault } from '../../../apps/server/credentials';
import { createTestIntegrations } from '../../../packages/integrations/testing';
import { createTestEvaluationService } from '../../../packages/evaluation/testing';
import { createCourseRegistration, createConnectModelPackage, createComposeMessagesPackage, createCallToolsPackage, createBuildLoopPackage, createSessionControlPackage } from '../../../packages/levels/server';
import { CANVAS_LEVEL_IDS, getCanvasTaskSet } from '../../../packages/levels/src/canvas-tasks';
import { COMPOSE_INPUTS } from '../../../packages/levels/src/compose-messages';
import { fixtureDispatcher, FIXTURE_RECEIPT_KEY, FIXTURE_WORKSPACE, fixtureCanvasService, teachFixtureCanvas } from '../../fixtures/canvas';
import { arrangeCanvas } from '../../../apps/web/src/editor/sharedcanvas/layout';
import { officialConnection } from '../../../apps/web/src/credentials/connection-controller';
import type { CanvasLearningDraft } from '../../../apps/web/src/workspace/canvas-store';

const native = await readDesktopBootstrap();
if (!native.context.test || native.context.workspaceId !== FIXTURE_WORKSPACE) throw Error('Dedicated native fixture required');
const directory = join(native.context.dataRoot, 'onboarding-g01-service');
await mkdir(directory, { recursive: true });
const baselinePath=join(directory,'baseline.json');
let baseline;
try { baseline=JSON.parse(await readFile(baselinePath,'utf8')); } catch(error) {
if (!(error && typeof error==='object' && 'code' in error && error.code==='ENOENT')) throw error;
const seed = await fixtureCanvasService({ directory }), drafts: Record<string, CanvasLearningDraft> = {}, snapshots = [];
for (const level of CANVAS_LEVEL_IDS) {
  await teachFixtureCanvas(seed, level);
  for (const task of getCanvasTaskSet(level)!.cases) {
    const request = seed.request(level, { kind: 'case', taskSetVersion: '2.0.0', caseId: task.caseId });
    request.editorState.positions = arrangeCanvas(request.graph, {});
    const run = await seed.run(request), before = seed.counts(), result = await seed.evaluate(run.runId, { ...request.editorState, selectedNodeIds: [], selectedEdgeIds: [] });
    if (result.judgment.outcome !== 'success' || JSON.stringify(before) !== JSON.stringify(seed.counts())) throw Error('Genuine fixture evaluation must pass without additional calls', {cause:error});
    snapshots.push({ run: await seed.service.evidence(seed.sessionId, FIXTURE_WORKSPACE, run.runId), result });
    drafts[level] = { graph: request.graph, editorState: request.editorState, currentInput: String(task.input.task.currentInput), history: [], round: level === 'build-loop' ? 3 : 1, caseId: task.caseId, maxModelCalls: 4, connection: officialConnection(), connectionHistory: [officialConnection()], addedRunIds: [], seenCompletion: true, teachingState: {}, tool: { description: '读取用户指定网页并返回正文与来源', parameterType: 'string', required: true, parameterDescription: '完整 HTTPS 网页地址', confirmed: true } };
  }
}
// The L2 clip performs a genuine new first teaching Run and appends its real answer.
drafts['compose-messages']!.caseId = null;
drafts['compose-messages']!.currentInput = COMPOSE_INPUTS[0]!;
const seedCounts = seed.counts(); await seed.close();
baseline = { workspaceId: FIXTURE_WORKSPACE, origin: 'test', drafts, snapshots, seedCounts };
await writeFile(baselinePath,JSON.stringify(baseline));
}
const behavior: import('../../fixtures/canvas').FixtureBehavior = {};
let release: (() => void) | undefined;
const vault = createCredentialVault(), wire = fixtureDispatcher(behavior);
const host = createTestIntegrations(vault.transport, { dns: async () => [{ address: '93.184.216.34', family: 4 }], dispatch: async request => { const abort = () => release?.(); request.signal.addEventListener('abort', abort, { once: true }); try { return await wire.dispatch(request); } finally { request.signal.removeEventListener('abort', abort); } } });
const registration = createCourseRegistration({ packages: [createConnectModelPackage(), createComposeMessagesPackage(), createCallToolsPackage(), createBuildLoopPackage(), createSessionControlPackage()].map(entry => ({ ...entry, profile: { ...entry.profile, origin: 'test', requiredEvidenceOrigin: 'test' } })) });
const { app, serviceInstance } = await createApplicationCore({ origins: ['http://127.0.0.1:3210'], webRoot: resolve('dist/web'), registration, vault, host, mode: 'test', evaluationFactory: createTestEvaluationService, canvasStorage: { directory, workspaceId: FIXTURE_WORKSPACE, receiptKey: FIXTURE_RECEIPT_KEY }, agentSessionUserDataDirectory: join(directory, 'level05') });
const faultPath=join(directory,'recovery-fault.json');
let recoveryFault=false;const failedRecoveryReads:string[]=[];
try { recoveryFault=JSON.parse(await readFile(faultPath,'utf8')); } catch(error) { if(!(error&&typeof error==='object'&&'code' in error&&error.code==='ENOENT'))throw error; }
// Deliberate test transport outage, including after a real host/service restart.
// Commands and the coordinator are unchanged; clearing it exposes real archives.
app.addHook('onRequest',async(request,reply)=>{
 if(recoveryFault&&request.method==='GET'&&(/\/api\/v1\/agent-sessions\/[^/]+\/runs\/[^/?]+(?:\?|$)/.test(request.url)||request.url.includes('/session-run'))){failedRecoveryReads.push(request.url);return reply.code(503).send({code:'G01_RECOVERY_TRANSPORT_OUTAGE'});}
});
app.post('/fixture-recovery-fault',async request=>{recoveryFault=Boolean((request.body as {enabled:boolean}).enabled);await writeFile(faultPath,JSON.stringify(recoveryFault));return{enabled:recoveryFault,failedRecoveryReads};});
app.post('/fixture-hold', () => { behavior.hold = new Promise<void>(resolve => { release = resolve; }); return {}; });
app.post('/fixture-release', () => { release?.(); delete behavior.hold; return {}; });
app.get('/fixture-baseline', () => baseline);
app.get('/fixture-counts', () => ({ fixture: wire.counts(), external: { model: 0, webpage: 0 } }));
app.post('/fixture-session-round-five', request => sessionRoundReference(SolutionSpecSchema.parse(request.body),5));
const control=createLauncherControl(app,native);
await app.listen({ host: '127.0.0.1', port:3210 });
control.ready('http://127.0.0.1:3210',serviceInstance);
