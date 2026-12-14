import { readFile, writeFile, access } from 'node:fs/promises';
const path='C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/docs/execution/first-four-canvas-experience/real-call-ledger.jsonl';
const events=(await readFile(path,'utf8')).trim().split('\n').filter(Boolean).map(JSON.parse);
const reservations=events.filter(x=>x.event==='reserve'), results=new Map(events.filter(x=>x.event==='result').map(x=>[x.id,x]));
const categories=Object.fromEntries(['model','webpage','dns'].map(kind=>{const rows=reservations.filter(x=>x.kind===kind);return[kind,{reservations:rows.length,actuallySent:rows.filter(x=>results.get(x.id)?.sent).length,dispatchErrors:rows.filter(x=>results.get(x.id)?.outcome==='dispatch-error').length,httpErrors:rows.filter(x=>(results.get(x.id)?.status??0)>=400).length,unsettled:rows.filter(x=>!results.has(x.id)).length}];}));
const exists=async p=>{try{await access(p);return true;}catch{return false;}};
const report={ledger:path,at:new Date().toISOString(),categories,remaining:{model:48-categories.model.reservations,webpage:24-categories.webpage.reservations},guardPresent:await exists(path+'.guard'),recoveryPresent:await exists(path+'.guard.recovery'),note:'All reservations consume budget, including failures and unresolved reservations. Result response means headers received; later body failures also remain charged.'};
await writeFile('docs/work-products/first-four-canvas-experience/g01/real-call-summary.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
