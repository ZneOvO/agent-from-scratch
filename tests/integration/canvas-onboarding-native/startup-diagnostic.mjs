/* global fetch, AbortSignal */
// Diagnostic extraction only: never a release/package acceptance result.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createNative, taskRoot, assert, hash } from './common.mjs';
const exec = promisify(execFile);
const preparation=JSON.parse(await readFile(join(taskRoot,'startup-diagnostic-fixture-latest.json'),'utf8'));
const bundle=preparation.bundle,server=join(bundle,'app/dist/server/index.js'),stages=join(bundle,'startup-stages.jsonl');
let source=await readFile(server,'utf8');
assert.equal(hash(source),preparation.fixtureServerSha256,'instrument only a newly prepared fixture copy');
const markers=[
 ['async function readDesktopBootstrap() {','async function readDesktopBootstrap() {\nglobalThis.__startupMark("bootstrap-reader-enter");'],
 ['input4.once("line", (line) => {','input4.once("line", (line) => {\nglobalThis.__startupMark("bootstrap-line-arrived");'],
 ['desktopContext = Object.freeze({ workspaceId:','globalThis.__startupMark("bootstrap-validated");\n  desktopContext = Object.freeze({ workspaceId:'],
 ['var native = process.env.CANVAS_UI_NATIVE','globalThis.__startupMark("module-body-before-bootstrap", { nativeMode: process.env.CANVAS_UI_NATIVE === "1" });\nvar native = process.env.CANVAS_UI_NATIVE'],
 ['var port = native ?','globalThis.__startupMark("bootstrap-returned");\nvar port = native ?'],
 ['var { app, serviceInstance } = await createApplicationCore','globalThis.__startupMark("application-create-begin");\nvar { app, serviceInstance } = await createApplicationCore'],
 ['app.get("/fixture-counts",','globalThis.__startupMark("application-create-end");\napp.get("/fixture-counts",'],
 ['await app.listen({ host: "127.0.0.1", port });','globalThis.__startupMark("listen-begin", { port });\nawait app.listen({ host: "127.0.0.1", port });\nglobalThis.__startupMark("listen-end", { port });'],
 ['control2?.ready(`http://127.0.0.1:${port}`, serviceInstance);','control2?.ready(`http://127.0.0.1:${port}`, serviceInstance);\nglobalThis.__startupMark("ready-sent");'],
];
for(const [before,after]of markers){assert(source.includes(before),before);source=source.replace(before,after);}
await writeFile(join(bundle,'app/dist/server/index.instrumented.js'),source);
await writeFile(server,`import {appendFileSync} from 'node:fs';\nglobalThis.__startupMark=(phase,detail={})=>appendFileSync(${JSON.stringify(stages)},JSON.stringify({at:new Date().toISOString(),pid:process.pid,phase,...detail})+'\\n');\nglobalThis.__startupMark('wrapper-before-dynamic-import');\nawait import('./index.instrumented.js');\nglobalThis.__startupMark('dynamic-import-resolved');\n`);
process.env.CANVAS_UI_NATIVE='1';
const s=await createNative(bundle,'startup-diag');
await s.json('instrumentation.json',{diagnosticOnly:true,preparation,stages,instrumentedSha256:hash(source),wrapperSha256:hash(await readFile(server)),markerNames:markers.map(([,value])=>value.match(/__startupMark\("([^"]+)"/)?.[1]),privateBootstrapContentRecorded:false});
let active=true;
const samples=[];
const sampling=(async()=>{while(active){await new Promise(r=>setTimeout(r,5000));if(!active)break;let processes=[];if(s.child){const script=`$ids=@(${s.child.pid}); $children=@(Get-CimInstance Win32_Process | Where-Object { $_.ParentProcessId -eq ${s.child.pid} }); $ids+=$children.ProcessId; Get-CimInstance Win32_Process | Where-Object { $ids -contains $_.ProcessId } | Select-Object ProcessId,ParentProcessId,Name,ExecutablePath,CreationDate,KernelModeTime,UserModeTime,ReadTransferCount,WriteTransferCount,ReadOperationCount,WriteOperationCount,WorkingSetSize | ConvertTo-Json`;try{const {stdout}=await exec('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true});processes=stdout.trim()?JSON.parse(stdout):[];}catch(error){processes={error:String(error)};}}
const ports={};for(const port of [3196,3210]){try{ports[port]=(await fetch(`http://127.0.0.1:${port}/api/v1/health`,{signal:AbortSignal.timeout(500)})).status;}catch{ports[port]=null;}}
samples.push({at:new Date().toISOString(),hostPid:s.child?.pid,hostExit:s.child?.exitCode,processes,ports});await s.json('process-samples.json',samples);}})();
try{await s.launch();await s.json('result.json',{diagnosticOnly:true,ready:true});await s.close();}catch(error){await s.json('result.json',{diagnosticOnly:true,ready:false,error:String(error)});throw error;}finally{active=false;await sampling;await s.cleanup();try{await s.json('stages.json',(await readFile(stages,'utf8')).trim().split('\n').map(line=>JSON.parse(line)));}catch(error){await s.json('stage-read-error.json',{error:String(error)});}}
