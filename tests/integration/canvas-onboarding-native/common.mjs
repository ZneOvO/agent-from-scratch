/* global window, document, crypto, indexedDB, localStorage, getComputedStyle, fetch, innerWidth, innerHeight, devicePixelRatio */
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {openSync,closeSync} from 'node:fs';
import {mkdir,readFile,writeFile,cp,symlink} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {createServer} from 'node:net';
import {randomUUID,createHash} from 'node:crypto';
import {chromium,expect} from '@playwright/test';
import {rawCdp} from './raw-cdp.mjs';
export {expect,assert};
export const root=process.cwd(),taskRoot=(process.env.WORKSHOP_G01_ROOT??'D:/CodexTaskData/workshop-runtime-guidance-polish/g01').replaceAll('\\','/');
export const evidenceRoot=join(taskRoot,'native');
export const workspaceId='53a1f0b4-bc9f-4392-b24f-b79d01ca1461';
export const pause=ms=>new Promise(r=>setTimeout(r,ms));
export const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
export async function until(check,timeout=90000){const start=Date.now();while(Date.now()-start<timeout){const value=await check();if(value)return value;await pause(120);}throw Error('native condition timeout');}
export async function createNative(bundle,label){
 const out=join(evidenceRoot,label,`attempt-${Date.now()}`);await mkdir(out,{recursive:true});
 const profile=`teaching-${label}-${randomUUID()}`,mapped=join(taskRoot,'profiles',profile),data=join(process.env.LOCALAPPDATA,'AgentLearningDesktop/tests',profile);
 assert(/^[a-z0-9][a-z0-9-]{0,63}$/.test(profile),'native isolated profile must fit the host 64-character allowlist');
 const harnessSources=[];for(const path of [process.argv[1],join(root,'tests/integration/canvas-onboarding-native/common.mjs')])harnessSources.push({path:resolve(path),sha256:hash(await readFile(path))});await writeFile(join(out,'harness-source.json'),JSON.stringify({node:process.versions.node,python:process.env.CANVAS_PYTHON,sources:harnessSources},null,2));
 await mkdir(join(mapped,'data-v2'),{recursive:true});await mkdir(dirname(data),{recursive:true});await symlink(mapped,data,'junction');
 await writeFile(join(mapped,'data-v2/workspace-id.txt'),workspaceId,{flag:'wx'});
 const s={bundle:resolve(bundle),out,profile,data,mapped,errors:[],external:[],dimensions:[],actions:[],browser:null,page:null,child:null};
 // Playwright evaluate grants userGesture. Raw CDP reads/bridge traffic must not
 // make a cold renderer appear activated before the autoplay check.
 s.rawCalls=[];s.evaluate=async(fn,arg)=>{s.rawCalls.push({at:new Date().toISOString(),method:'Runtime.evaluate',userGesture:false,functionSha256:hash(fn.toString())});const result=await s.cdp.send('Runtime.evaluate',{expression:`(${fn.toString()})(${arg===undefined?'':JSON.stringify(arg)})`,awaitPromise:true,returnByValue:true,userGesture:false});if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);return result.result.value;};
 s.json=(file,value)=>writeFile(join(out,file),JSON.stringify(value,null,2));
 s.fixtureGenerations=[];s.trackFixtureCounts=async()=>{s.fixtureCountTracking=true;const baseline=await s.get('/fixture-counts');s.fixtureGeneration={index:s.fixtureGenerations.length+1,pid:s.child.pid,baseline,checks:[]};s.fixtureGenerations.push(s.fixtureGeneration);await s.json('fixture-count-generations.json',s.fixtureGenerations);};
 s.assertFixtureCounts=async phase=>{const current=await s.get('/fixture-counts'),g=s.fixtureGeneration;g.checks.push({phase,at:new Date().toISOString(),current});await s.json('fixture-count-generations.json',s.fixtureGenerations);assert.deepEqual(current,g.baseline,`reading must not dispatch in fixture generation ${g.index}`);};
 s.bridge=(method,payload={})=>s.evaluate(({method,payload})=>new Promise((resolve,reject)=>{const id=crypto.randomUUID().replaceAll('-','');const on=e=>{if(e.data.id!==id)return;window.chrome.webview.removeEventListener('message',on);if(e.data.ok)resolve(e.data.value);else reject(Error(JSON.stringify(e.data)));};window.chrome.webview.addEventListener('message',on);window.chrome.webview.postMessage({v:1,id,method,payload});}),{method,payload});
 let launchIndex=0;
 s.launch=async(rawOnly=false)=>{
  const launch=++launchIndex,started=Date.now(),timeline=[];
  const socket=createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
  // These are the native host's inherited stdout/stderr, never its private Node pipe.
  const stdout=openSync(join(out,`host-${launch}-stdout.log`),'wx'),stderr=openSync(join(out,`host-${launch}-stderr.log`),'wx');
  try{s.child=spawn(join(s.bundle,'Agent学习.exe'),[`--desktop-test=${profile}`,`--test-cdp=${port}`],{cwd:s.bundle,windowsHide:false,stdio:['ignore',stdout,stderr]});}finally{closeSync(stdout);closeSync(stderr);}
  const observe=async phase=>{let health=null;try{health=(await fetch('http://127.0.0.1:3210/api/v1/health',{signal:globalThis.AbortSignal.timeout(700)})).status;}catch{ /* listener absent is a phase fact */ }let children=[];try{const text=execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',`Get-CimInstance Win32_Process | Where-Object { $_.ParentProcessId -eq ${s.child.pid} } | Select-Object ProcessId,ParentProcessId,Name,ExecutablePath | ConvertTo-Json`],{windowsHide:true,encoding:'utf8'}).trim();children=text?JSON.parse(text):[];}catch{ /* retain the independently observable host state */ }timeline.push({phase,at:new Date().toISOString(),elapsedMs:Date.now()-started,hostPid:s.child.pid,hostExit:s.child.exitCode,health,children});await s.json(`startup-${launch}.json`,timeline);};
  const slow=setTimeout(()=>{void observe('still-awaiting-CDP-at-45s');},45000);slow.unref();
  try{await until(async()=>{if(s.child.exitCode!==null)throw Error(`native exit ${s.child.exitCode}`);let startupEvents=[];try{startupEvents=(await readFile(join(data,'native-events.jsonl'),'utf8')).split('\n').filter(Boolean).flatMap(line=>{try{return[JSON.parse(line)];}catch{return[];}});}catch(error){if(error.code!=='ENOENT')throw error;}const failure=startupEvents.find(row=>Date.parse(row.at)>=started&&['error','fatal'].includes(row.type));if(failure)throw Error('Native startup error: '+(failure.detail.message==='Runtime 目录不得包含链接或 junction。'?'runtime-reparse-point-rejected':'host-error-before-CDP; see isolated native-events'));try{return(await fetch(`http://127.0.0.1:${port}/json/version`)).ok;}catch{return false;}});}catch(error){await observe('CDP-startup-failed');throw error;}finally{clearTimeout(slow);}
  timeline.push({phase:'CDP-available',at:new Date().toISOString(),elapsedMs:Date.now()-started,hostPid:s.child.pid});await s.json(`startup-${launch}.json`,timeline);
  if(rawOnly){const targets=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();const target=targets.find(t=>t.type==='page');assert(target);s.raw=await rawCdp(target.webSocketDebuggerUrl);s.cdp=s.raw;}
  else{
  s.browser=await chromium.connectOverCDP(`http://127.0.0.1:${port}`);s.page=s.browser.contexts()[0].pages()[0];s.page.setDefaultTimeout(20000);s.page.on('pageerror',e=>s.errors.push(String(e)));s.httpFailures??=[];s.page.on('response',r=>{if(r.status()>=400){s.httpFailures.push({at:new Date().toISOString(),status:r.status(),method:r.request().method(),path:new URL(r.url()).pathname});void s.json('http-failures.json',s.httpFailures);}});
  await s.browser.contexts()[0].route('**/*',route=>{const url=new URL(route.request().url());if(!['127.0.0.1','localhost'].includes(url.hostname)){s.external.push({url:url.href,blocked:true});return route.abort();}return route.continue();});
  s.cdp=await s.browser.contexts()[0].newCDPSession(s.page);
  }
  await until(()=>s.evaluate(()=>Boolean(document.querySelector('.tutorial-entry[data-ready="true"]'))));
  const hello=await s.bridge('hello');assert.equal(hello.test,true);assert.equal(hello.workspaceId,workspaceId);assert.equal(resolve(hello.profileRoot),resolve(data,'profile-v2'));s.identity=hello;
  timeline.push({phase:'actual-renderer-and-native-hello-ready',at:new Date().toISOString(),elapsedMs:Date.now()-started,hostPid:s.child.pid});await s.json(`startup-${launch}.json`,timeline);
  await s.json('identity.json',{hello,mapped,pid:s.child.pid,cdpPort:port,isolatedDesktopRequired:true});
  if(s.fixtureCountTracking)await s.trackFixtureCounts();
 };
 s.close=async()=>{if(s.fixtureCountTracking)await s.assertFixtureCounts('before-close');await s.bridge('test.close');await until(()=>s.child.exitCode!==null);assert.equal(s.child.exitCode,0);await cp(join(data,'native-events.jsonl'),join(out,'native-events.jsonl'));if(s.browser)await s.browser.close();s.browser=null;s.raw?.close();s.raw=null;await pause(400);};
 s.cleanup=async()=>{if(s.browser)await s.browser.close();s.raw?.close();if(s.child?.exitCode===null)s.child.kill();};
 s.button=name=>s.page.getByRole('button',{name,exact:true});
 s.get=path=>s.page.evaluate(async path=>{const r=await fetch(path);if(!r.ok)throw Error(`${path}:${r.status}`);return r.json();},path);
 s.post=(path,body={})=>s.page.evaluate(async({path,body})=>{const r=await fetch(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});if(!r.ok)throw Error(`${path}:${r.status}`);return r.json();},{path,body});
 s.capture=async name=>{const start=new Date().toISOString();const file=await s.bridge('test.capture');await cp(file.path,join(out,`${name}.png`));s.captureTimes??=[];s.captureTimes.push({name,start,end:new Date().toISOString()});await s.json('capture-times.json',s.captureTimes);return join(out,`${name}.png`);};
 s.resize=async(width,height,minimum=false)=>{const startedAt=new Date().toISOString();const value=JSON.parse(execFileSync(process.env.CANVAS_PYTHON,['-X','utf8',join(root,'tests/integration/canvas-g01/dpi.py'),String(s.child.pid),String(width),String(height)],{windowsHide:true,encoding:'utf8'}));await pause(300);value.browser=await s.page.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio}));if(!minimum)assert.deepEqual({width:value.browser.width,height:value.browser.height},{width,height});value.startedAt=startedAt;value.completedAt=new Date().toISOString();s.dimensions.push(value);await s.json('dpi.json',s.dimensions);return value;};
 s.physical=async name=>{const v=JSON.parse(execFileSync(process.env.CANVAS_PYTHON,['-X','utf8',join(root,'tests/integration/canvas-g01/dpi.py'),String(s.child.pid),'--capture',join(out,`${name}-printwindow-diagnostic.png`)],{windowsHide:true,encoding:'utf8'}));await s.json(`${name}-physical.json`,v);};
 const windowStates=[];s.windowState=async action=>{const raw=execFileSync(process.env.CANVAS_PYTHON,['-X','utf8',join(root,'tests/integration/canvas-onboarding-native/window-state.py'),String(s.child.pid),action],{windowsHide:true,encoding:'utf8'});const rows=raw.trim().split(/\r?\n/).map(line=>JSON.parse(line)),state=rows.at(-1);assert.equal(state.isIconic,action==='minimize');assert(state.desktop.startsWith('codex-real-player-'));windowStates.push({at:new Date().toISOString(),...state,before:rows[0]});await s.json('host-window-states.json',windowStates);return state;};
 s.readStore=(name,store)=>s.page.evaluate(({name,store})=>new Promise((resolve,reject)=>{const r=indexedDB.open(name);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,q=db.transaction(store).objectStore(store).getAll();q.onsuccess=()=>{db.close();resolve(q.result);};};}),{name,store});
 s.draft=async(level)=>{const all=await s.page.evaluate(({workspaceId,level})=>new Promise((resolve,reject)=>{const r=indexedDB.open('agent-learning-workbench-v2');r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,q=db.transaction('drafts').objectStore('drafts').get(`${workspaceId}/${level}`);q.onsuccess=()=>{db.close();resolve(q.result);};};}),{workspaceId,level});return all;};
 const reloadTimes=[];s.selectLevel=async level=>{const now=Date.now();while(reloadTimes.length&&reloadTimes[0]<now-61000)reloadTimes.shift();if(reloadTimes.length>=3){console.log('WAIT actual rate window before tutorial scope reload');await pause(Math.max(0,61000-(now-reloadTimes[0])));reloadTimes.length=0;}reloadTimes.push(Date.now());await s.page.evaluate(level=>localStorage.setItem('agent-learning-selected-level',level),level);await s.page.reload();await s.page.locator('.tutorial-entry[data-ready="true"]').waitFor();};
 s.step=async(name,fn)=>{try{const detail=await fn();s.actions.push({name,status:'pass',detail});console.log('PASS',name);}catch(error){s.actions.push({name,status:'fail',error:String(error)});await s.capture('failure').catch(()=>{});await s.json('failure.json',{error:String(error),stack:error.stack,body:await s.evaluate(()=>document.body?.innerText).catch(()=>null),errors:s.errors,rawCalls:s.rawCalls,rawPackets:s.raw?.packets});throw error;}finally{await s.json('steps.json',s.actions);}};
 s.footer=async name=>{const v=await s.page.evaluate(()=>{const d=document.querySelector('.tutorial-player'),f=d.querySelector('.tutorial-footer'),r=f.getBoundingClientRect();return{width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,footer:{top:r.top,bottom:r.bottom,left:r.left,right:r.right},bodyFont:getComputedStyle(d).fontSize};});assert(v.footer.top>=0&&v.footer.bottom<=v.height&&v.footer.left>=0&&v.footer.right<=v.width);assert(v.scrollWidth<=v.width);await s.json(`${name}-layout.json`,v);await s.capture(name);return v;};
 return s;
}
