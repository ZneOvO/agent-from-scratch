import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { serializeChatRequestBody } from '../packages/integrations/src';
import { measureContextCodePoints } from '../packages/contracts/src';

const base='docs/work-products/first-four-canvas-experience/g01/real';
const state=JSON.parse(await readFile(join(base,'state.json'),'utf8'));
const db=new DatabaseSync(join(state.launches[0].identity.dataRoot,'canvas-v2/real.sqlite'),{readOnly:true});
const rows=[];
const ledger=(await readFile('C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/docs/execution/first-four-canvas-experience/real-call-ledger.jsonl','utf8')).trim().split('\n').map(line=>JSON.parse(line));
const dispatched=ledger.filter(row=>row.event==='reserve'&&row.kind==='model');
for(const label of Object.keys(state.runs)){
 const v=JSON.parse(await readFile(join(base,`${label}-run.json`),'utf8'));
 const requests=v.evidence.modelCalls.map((call:typeof v.evidence.modelCalls[number])=>({wireCodePoints:measureContextCodePoints(call.request.messages,'wireMessages'),bodyBytes:Buffer.byteLength(serializeChatRequestBody(v.run.method.modelBindingConfig.find((b: {kind:string})=>b.kind==='model'),call.request)),messageCount:call.request.messages.length}));
 const row=db.prepare('SELECT length(CAST(payload AS BLOB)) AS bytes FROM runs WHERE run_id=?').get(v.run.runId??state.runs[label].id);
 assert(row&&typeof row.bytes==='number');
 assert(row.bytes<=67108864);
 assert(state.runs[label].evidenceBytes<=33554432);
 assert(requests.every((r:{wireCodePoints:number;bodyBytes:number})=>r.wireCodePoints<=197632&&r.bodyBytes<=524288));
 rows.push({label,runId:state.runs[label].id,levelId:v.run.levelId,taskSetVersion:v.run.target.taskSetVersion??v.run.target.case?.taskSetVersion??null,methodHash:v.run.method.methodHash,modelCalls:v.evidence.modelCalls.length,toolCalls:v.evidence.toolCalls.length,requests,evidenceBytes:state.runs[label].evidenceBytes,publicViewBytes:state.runs[label].viewBytes,storedPayloadBytes:row.bytes,outcome:state.evaluations[label]?.result.judgment.outcome??'completed-ungraded',uiOutputRead:!!state.runs[label].uiOutputRead});
}
db.close();
assert.deepEqual(rows.flatMap(x=>x.requests.map((r:{bodyBytes:number})=>r.bodyBytes)),dispatched.map(x=>x.requestBytes));
const three=JSON.parse(await readFile(join(base,'loop-three-pages-run.json'),'utf8'));
const fullText=[];
for(let i=0;i<3;i++){
 const actual=three.evidence.toolCalls[i].result.value;
 const preflight=JSON.parse(await readFile(join(base,`../capacity/${i+3}.json`),'utf8')).result.value;
 const wire=JSON.parse(three.evidence.modelCalls.at(-1).request.messages.find((m:{role:string;tool_call_id?:string})=>m.role==='tool'&&m.tool_call_id===three.evidence.toolCalls[i].result.tool_call_id).content);
 assert.equal(actual.textContent,preflight.textContent);assert.equal(wire.textContent,actual.textContent);
 fullText.push({url:actual.finalUrl,preflightUtf8Bytes:Buffer.byteLength(preflight.textContent),actualToolUtf8Bytes:Buffer.byteLength(actual.textContent),modelWireUtf8Bytes:Buffer.byteLength(wire.textContent),exactTextMatch:true,fullToolResultKeys:Object.keys(actual),wireProjectionKeys:Object.keys(wire)});
}
await writeFile(join(base,'measurements.json'),JSON.stringify({rows,fullText,allSerializedBodySizesMatchPersistentDispatchLedger:true,capacityExplanation:'Conservative preflight serializes the entire tool result value, including blocks repeating extracted text. Production messages.appendToolResults uses its existing source/title/text projection without duplicate block metadata. All three actual tool textContent values exactly equal the prior complete official-page extraction, and the final model request contains those same full strings. No truncation or new fetch.',maxEvidenceBytes:Math.max(...rows.map(x=>x.evidenceBytes)),maxStoredBytes:Math.max(...rows.map(x=>x.storedPayloadBytes)),maxWireCodePoints:Math.max(...rows.flatMap(x=>x.requests.map((r:{wireCodePoints:number})=>r.wireCodePoints))),maxBodyBytes:Math.max(...rows.flatMap(x=>x.requests.map((r:{bodyBytes:number})=>r.bodyBytes)))},null,2));
console.log(JSON.stringify({runs:rows.length,modelCalls:rows.reduce((n,x)=>n+x.modelCalls,0),toolCalls:rows.reduce((n,x)=>n+x.toolCalls,0),limits:'all measured complete payloads within unchanged bounds'}));
