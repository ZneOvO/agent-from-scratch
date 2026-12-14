import { resolve,join } from 'node:path';
import { mkdtemp,writeFile,mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createApplicationCore } from '../../../apps/server/src/application';
import { createCredentialVault } from '../../../apps/server/credentials';
import { createTestIntegrations } from '../../../packages/integrations/testing';
import { createTestEvaluationService } from '../../../packages/evaluation/testing';
import { createCourseRegistration,createConnectModelPackage,createComposeMessagesPackage,createCallToolsPackage,createBuildLoopPackage,createSessionControlPackage } from '../../../packages/levels/server';
import { CANVAS_LEVEL_IDS,getCanvasTaskSet } from '../../../packages/levels/src/canvas-tasks';
import { fixtureDispatcher,FIXTURE_RECEIPT_KEY,FIXTURE_WORKSPACE,fixtureCanvasService,teachFixtureCanvas } from '../../fixtures/canvas';
import type { FixtureBehavior } from '../../fixtures/canvas';
import { arrangeCanvas } from '../../../apps/web/src/editor/sharedcanvas/layout';
import type { CanvasDocument } from '../../../apps/web/src/editor/sharedcanvas/state';
import { legacyDraftFixture } from './legacy-fixture';

const completionMode=process.env.N04_WORKSHOP_MODE==='completion';
const port=3199,directory=await mkdtemp(join(tmpdir(),'canvas-workshop-n04-'));
const seed=await fixtureCanvasService({directory}),documents:Record<string,CanvasDocument>={},snapshots=[];
for(const level of CANVAS_LEVEL_IDS) {
  await teachFixtureCanvas(seed,level);
  for(const task of getCanvasTaskSet(level)!.cases) {
    if(completionMode && level==='build-loop' && task.caseId==='loop-three-pages') continue;
    const request=seed.request(level,{kind:'case',taskSetVersion:'2.0.0',caseId:task.caseId});
    request.editorState.positions=arrangeCanvas(request.graph,{});
    const run=await seed.run(request), before=seed.counts(), result=await seed.evaluate(run.runId,{...request.editorState,selectedNodeIds:[],selectedEdgeIds:[]});
    if(result.judgment.outcome!=='success'||JSON.stringify(before)!==JSON.stringify(seed.counts())) throw Error('Seed must pass genuine service evaluation without new calls');
    snapshots.push({run:await seed.service.evidence(seed.sessionId,FIXTURE_WORKSPACE,run.runId),result});
    documents[level]={graph:request.graph,editorState:request.editorState};
  }
}
const legacy=await legacyDraftFixture(FIXTURE_WORKSPACE,documents),seedCounts=seed.counts(); await seed.close();
const baseline={...legacy,snapshots,seedCounts}; await writeFile(join(directory,'legacy-v2-baseline.json'),JSON.stringify(baseline));
const out=resolve(process.env.CANVAS_WORKSHOP_EVIDENCE ?? 'docs/work-products/canvas-onboarding-refinement/n04/workshop');await mkdir(out,{recursive:true});
await writeFile(join(out,completionMode?'completion-baseline-generation.json':'baseline-generation.json'),JSON.stringify({directory,completionMode,storeBlob:legacy.storeBlob,schemaBlob:legacy.schemaBlob,seedCounts,caseCount:snapshots.length,runIds:snapshots.map(s=>s.run.run.runId),external:{model:0,webpage:0}},null,2));
const behavior:FixtureBehavior={},vault=createCredentialVault(),wire=fixtureDispatcher(behavior); let release:(()=>void)|undefined;
const host=createTestIntegrations(vault.transport,{dns:async()=>[{address:'93.184.216.34',family:4}],dispatch:async request=>{const abort=()=>release?.();request.signal.addEventListener('abort',abort,{once:true});try{return await wire.dispatch(request);}finally{request.signal.removeEventListener('abort',abort);}}});
const registration=createCourseRegistration({packages:[createConnectModelPackage(),createComposeMessagesPackage(),createCallToolsPackage(),createBuildLoopPackage(),createSessionControlPackage()].map(entry=>({...entry,profile:{...entry.profile,origin:'test',requiredEvidenceOrigin:'test'}}))});
// Reopen the same new profile after the real seed process has closed its store.
const {app}=await createApplicationCore({origins:[`http://127.0.0.1:${port}`],webRoot:resolve('dist/web'),registration,vault,host,mode:'test',evaluationFactory:createTestEvaluationService,canvasStorage:{directory,workspaceId:FIXTURE_WORKSPACE,receiptKey:FIXTURE_RECEIPT_KEY},agentSessionUserDataDirectory:join(directory,'level05')});
app.get('/fixture-baseline',()=>baseline);
app.get('/fixture-counts',()=>({...wire.counts(),external:{model:0,webpage:0}}));
app.post('/fixture-hold',()=>{behavior.hold=new Promise<void>(resolve=>{release=resolve;});return {held:true};});
app.post('/fixture-release',()=>{release?.();delete behavior.hold;return {released:true};});
await app.listen({host:'127.0.0.1',port});
