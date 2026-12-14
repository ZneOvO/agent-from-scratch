/* global fetch, document, navigator, AbortSignal */
import {createNative,pause} from './common.mjs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const s=await createNative(process.argv[2],'startup-watch'),timeline=[];let watching=true;
process.env.G01_STARTUP_LOG=join(s.mapped,'startup-phases.jsonl');
const start=Date.now();
const watcher=(async()=>{while(watching){let health;try{const r=await fetch('http://127.0.0.1:3210/api/v1/health',{signal:AbortSignal.timeout(500)});health=r.status;}catch{health=null;}timeline.push({elapsedMs:Date.now()-start,hostPid:s.child?.pid,hostExit:s.child?.exitCode,health});await s.json('startup-timeline.json',timeline);await pause(1000);}})();
try{
 const launch=s.launch(true);await pause(20000);
 if(s.child?.exitCode===null){const command=`Get-CimInstance Win32_Process | Where-Object { $_.ParentProcessId -eq ${s.child.pid} } | Select-Object ProcessId,ParentProcessId,Name,ExecutablePath | ConvertTo-Json`;const rows=execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',command],{windowsHide:true,encoding:'utf8'});await s.json('owned-processes-at-20s.json',{hostPid:s.child.pid,children:rows.trim()?JSON.parse(rows):[]});}
 await launch;await s.json('ready-probe.json',await s.evaluate(()=>({url:document.URL,ready:document.readyState,activation:{hasBeenActive:navigator.userActivation.hasBeenActive,isActive:navigator.userActivation.isActive}})));await s.close();
}catch(error){await s.json('startup-error.json',{error:String(error),stack:error.stack});throw error;}finally{watching=false;await watcher;await s.cleanup();}
