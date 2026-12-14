import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {readDesktopBootstrap,createLauncherControl} from '../../../apps/server/src/launcher-control';
import {createApplicationCore} from '../../../apps/server/src/application';
import {createCredentialVault} from '../../../apps/server/credentials';
import {createTestIntegrations} from '../../../packages/integrations/testing';
import {createTestEvaluationService} from '../../../packages/evaluation/testing';
import {createSessionSubmissionService,createCourseRegistration,createConnectModelPackage,createComposeMessagesPackage,createCallToolsPackage,createBuildLoopPackage,createSessionControlPackage} from '../../../packages/levels/server';
import {SessionArchiveSchema} from '@agent-learning/contracts';
import {sessionContentDigest} from '../../../packages/authoring/src';
import {FIXTURE_RECEIPT_KEY,FIXTURE_WORKSPACE} from '../../fixtures/canvas';
const native=await readDesktopBootstrap();if(!native.context.test||native.context.workspaceId!==FIXTURE_WORKSPACE)throw Error('Only isolated native fixture scope');
const directory=join(native.context.dataRoot,'legacy-inputs');
const vector=JSON.parse(await readFile(join(directory,'session-vector.json'),'utf8'));
const archives=await Promise.all(['a','b'].map(async id=>SessionArchiveSchema.parse(JSON.parse(await readFile(join(directory,`session-${id}-archive.json`),'utf8')))));
const workspaceId=archives[0]!.session.workspaceId;if(archives.some(a=>a.session.workspaceId!==workspaceId))throw Error('Original A/B workspace scopes differ');
const rows:Record<string,unknown[]>={agentSessions:[],sessionHeads:[],sessionGroups:[],sessionBlobs:[],sessionEvidence:[],sessionInputs:[],sessionConsumptions:[]};
for(const archive of archives){
 rows.agentSessions!.push(archive.session);rows.sessionHeads!.push({workspaceId:archive.session.workspaceId,agentSessionId:archive.session.agentSessionId,revision:archive.history.revision,groupIds:archive.history.groups.map(g=>g.messageGroupId),unverifiableGroupIds:archive.history.unverifiableGroupIds,reports:archive.reports});
 rows.sessionInputs!.push(...archive.inputs);rows.sessionConsumptions!.push(...archive.consumptions);
 for(const group of archive.history.groups){const digest=await sessionContentDigest(group);rows.sessionGroups!.push({messageGroupId:group.messageGroupId,agentSessionId:group.agentSessionId,digest});rows.sessionBlobs!.push({digest,content:group});}
 for(const item of archive.evidence){rows.sessionEvidence!.push(item.envelope);rows.sessionBlobs!.push({digest:item.envelope.payload.contentDigest,content:item.content});}
}
let model=0,tool=0;const vault=createCredentialVault();
const host=createTestIntegrations(vault.transport,{dns:async()=>{throw Error('Legacy reading must not dispatch DNS');},dispatch:async request=>{if(request.method==='POST')model++;else tool++;throw Error('Legacy reading must not dispatch model/tool');}});
const registration=createCourseRegistration({packages:[createConnectModelPackage(),createComposeMessagesPackage(),createCallToolsPackage(),createBuildLoopPackage(),createSessionControlPackage()].map(p=>({...p,profile:{...p.profile,origin:'test',requiredEvidenceOrigin:'test'}}))});
const {app,serviceInstance}=await createApplicationCore({origins:['http://127.0.0.1:3210'],webRoot:resolve('dist/web'),registration,vault,host,mode:'test',evaluationFactory:createTestEvaluationService,submissionService:createSessionSubmissionService({requiredOrigin:'test'}),canvasStorage:{directory:join(native.context.dataRoot,'legacy-canvas'),workspaceId:FIXTURE_WORKSPACE,receiptKey:FIXTURE_RECEIPT_KEY},agentSessionUserDataDirectory:join(native.context.dataRoot,'legacy-session-profile')});
app.get('/fixture-legacy',()=>({solution:vector.solution,fingerprint:vector.fingerprint,workspaceId,rows,sessions:archives.map(a=>a.session)}));
app.get('/fixture-counts',()=>({model,tool,external:{model:0,webpage:0}}));
const control=createLauncherControl(app,native);await app.listen({host:'127.0.0.1',port:3210});control.ready('http://127.0.0.1:3210',serviceInstance);
