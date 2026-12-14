import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TutorialGate, useWorkspaceTutorial } from '../TutorialGate';
import { IndexedDBTutorialBackend, TutorialProgressStore } from '../progress-store';
import { initialTutorialProgress, tutorialScopeKey } from '../progress';
import { productionTutorials } from './index';
import type { DesktopBridge } from '../../desktop/bridge';

const params = new URLSearchParams(location.search);
const tutorial = productionTutorials.find(t=>t.levelId===params.get('level')) ?? productionTutorials[0]!;
const identity={workspaceId:params.get('workspace')??'n04-reading-isolated',origin:'fixture'};
const backend=new IndexedDBTutorialBackend('n04-reading-production-scope');
let failing=params.has('failWrites'),hostVisible=!params.has('hidden');
const subscribers=new Set<()=>void>();
const bridge: Pick<DesktopBridge,'subscribeTutorialVisibility'|'getTutorialVisibility'>={subscribeTutorialVisibility:fn=>{subscribers.add(fn);return()=>subscribers.delete(fn);},getTutorialVisibility:()=>hostVisible};
const store=new TutorialProgressStore({read:key=>backend.read(key),write:(key,value)=>failing?Promise.reject(Error('isolated write failure')):backend.write(key,value)});
const scope={...identity,levelId:tutorial.levelId,introRevision:tutorial.introRevision};
if(params.has('legacy')) {
 // Only old-revision fixture data is seeded. Revision 2 is completed solely through displayed pages.
 const old={...initialTutorialProgress(tutorial),visitedPageIds:tutorial.intro.map(s=>s.id),completedAt:'2026-10-01T00:00:00.000Z',currentPageId:tutorial.intro.at(-1)!.id};
 await backend.write(tutorialScopeKey({...scope,introRevision:1}),old);
 localStorage.setItem('n04-business-fixture',JSON.stringify({draft:'unchanged student draft',score:'existing score',queue:['waiting-task'],runId:'existing-run'}));
}
declare global { interface Window { readingHarness: { visible(value:boolean):void; writesFail(value:boolean):void; defer(value:boolean):void; snapshot():unknown; legacy():Promise<unknown>; businessIdentity():object; help(topicId?:string):void } } }
function Harness(){
 const ref=useRef<HTMLButtonElement>(null),business=useRef({runId:'existing-run',queue:['waiting-task'],mounts:1,stopCalls:0,consumeCalls:0});
 const [deferred,setDeferred]=useState(params.has('defer')),[directory,setDirectory]=useState(false),[entry,setEntry]=useState(0);
 const gate=useWorkspaceTutorial(store,identity,tutorial.levelId,entry,deferred,()=>setDirectory(true),deferred);
 window.readingHarness={visible:value=>{hostVisible=value;subscribers.forEach(fn=>fn());},writesFail:value=>{failing=value;},defer:setDeferred,snapshot:()=>store.getSnapshot(scope),legacy:()=>backend.read(tutorialScopeKey({...scope,introRevision:1})),businessIdentity:()=>business.current,help:topicId=>gate.openMore(topicId)};
 return <main><button ref={ref} onClick={()=>{setDirectory(false);setEntry(n=>n+1);}}>目录进入本关</button><p data-directory={directory}>目录：{String(directory)}</p><p data-business-state>{JSON.stringify(business.current)}</p><button disabled={gate.suspended||deferred}>编辑作品</button><TutorialGate gate={gate} directoryRef={ref} bridge={bridge as DesktopBridge}/></main>;
}
createRoot(document.getElementById('root')!).render(<Harness/>);
