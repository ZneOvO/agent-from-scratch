import { readFile, writeFile, readdir, access } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const base='docs/work-products/first-four-canvas-experience/g01/real';
const state=JSON.parse(await readFile(join(base,'state.json'),'utf8'));
assert(state.finalMigrationComplete);
const key=(await readFile('C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/api_key_fortest.txt','utf8')).split(/\r?\n/)[0].trim();
const privateRoot=join(process.env.LOCALAPPDATA,'AgentLearningDesktop/tests',state.profile);
const eventsText=await readFile(join(privateRoot,'native-events.jsonl'),'utf8');assert(!eventsText.includes(key));
const events=eventsText.trim().split('\n').map(JSON.parse);assert(events.filter(e=>e.type==='closed').every(e=>e.detail.flushed&&e.detail.drained));
await writeFile(join(base,'native-events.jsonl'),eventsText);
const connections=await readdir(join(privateRoot,'connections'));for(const name of connections)assert(!(await readFile(join(privateRoot,'connections',name))).includes(key));
const ledger='C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/docs/execution/first-four-canvas-experience/real-call-ledger.jsonl';
const exists=async name=>{try{await access(name);return true;}catch{return false;}};
assert(!await exists(ledger+'.guard'));assert(!await exists(ledger+'.guard.recovery'));
const images=[];for(const name of ['real-final-l4-1440x900.png','real-final-l4-1366x768.png','real-final-second-directory.png','real-final-l3-invalid-cap.png']){const bytes=await readFile(join(base,name));images.push({name,width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)});}
const result={profile:state.profile,closedCallbacks:events.filter(e=>e.type==='closed').length,allClosedFlushedDrained:true,otherLifecycleEvents:events.filter(e=>!['ready','closed'].includes(e.type)),connectionFileCount:connections.length,connectionPlaintextCredentialMatches:0,guardPresent:false,recoveryPresent:false,images,finalLaunches:state.launches.filter(x=>x.stage.startsWith('final')),evaluations:Object.keys(state.evaluations).length,cases:Object.keys(state.evaluations).filter(x=>!x.includes('teaching')).length,uiOutputReadForEveryCase:Object.entries(state.runs).filter(([k])=>!k.includes('teaching')).every(([,v])=>v.uiOutputRead),finalMigrationComplete:state.finalMigrationComplete,l3CapChecked:state.l3CapChecked};
assert(result.evaluations===18&&result.cases===9&&result.uiOutputReadForEveryCase);
await writeFile(join(base,'final-native-summary.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({evaluations:result.evaluations,cases:result.cases,closedCallbacks:result.closedCallbacks,guardPresent:false,finalMigrationComplete:true}));
