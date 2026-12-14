import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createPersistentRealCallBudget } from '../apps/server/src/real-call-budget';
import { createCredentialVault } from '../apps/server/credentials';
import { READ_WEBPAGE_DECLARATION, serializeChatRequestBody, DEEPSEEK_SAMPLE } from '../packages/integrations/src';
import { createNodeRealIntegrations } from '../packages/integrations/node';
import { INITIAL_LEVEL_LIMITS, measureContextCodePoints, type Message } from '../packages/contracts/src';
const ledger = 'C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/docs/execution/first-four-canvas-experience/real-call-ledger.jsonl';
const output = 'docs/work-products/first-four-canvas-experience/g01/capacity';
await mkdir(output,{recursive:true});
const budget = await createPersistentRealCallBudget(ledger);
const vault=createCredentialVault(), host=createNodeRealIntegrations(vault.transport,{beforeDispatch:budget.beforeDispatch});
const sessionId='g01-real-capacity', runId='g01-five-official-pages';
const tools=host.forRun(sessionId,[]).tools, evidence=host.evidence.forSession(sessionId);
const urls=['tutorial/introduction.html','tutorial/controlflow.html','tutorial/floatingpoint.html','library/json.html','library/venv.html'].map(p=>'https://docs.python.org/3/'+p);
const pages=[];
try {
 for(const [i,url] of urls.entries()) {
  const path=`${output}/${i+1}.json`;
  let saved; try{saved=JSON.parse(await readFile(path,'utf8'));}catch(error){if(!error||typeof error!=='object'||Reflect.get(error,'code')!=='ENOENT')throw error;}
  if(saved){if(saved.result.status!=='success')throw Error('Saved failed extraction requires explicit repair decision, not automatic retry.');pages.push(saved);continue;}
  const request={id:`preflight-${i}`,type:'function' as const,function:{name:'read_webpage',arguments:JSON.stringify({url})}};
  const result=await tools.invokeTool({bindingId:'webpage',kind:'tool',tool:'read_webpage',version:'1.0.0',schema:READ_WEBPAGE_DECLARATION.function.parameters},{bindingId:'webpage',request},{sessionId,runId,agentId:'capacity',activationId:`page-${i}`,signal:new AbortController().signal,limits:{...INITIAL_LEVEL_LIMITS['call-tools']},emitDelta(){},recordCall(){}});
  const item={url,request,result}; await writeFile(path,JSON.stringify(item,null,2)); pages.push(item);
  console.log(JSON.stringify({url,status:result.status,usage:budget.usage(),...(result.status==='error'?{error:result.error}:{})}));
  if(result.status!=='success') throw Error('Actual page extraction failed; no automatic retry.');
 }
 const groups=[pages.slice(0,2),pages.slice(2)], measurements=[];
 for(const group of groups) {
  const messages:Message[]=[{messageId:'system',role:'system',content:'Read all requested sources and return the requested JSON cards; at most two tool requests per response.'},{messageId:'user',role:'user',content:group.map(x=>x.url).join('\n')}];
  for(let i=0;i<group.length;i+=2){const batch=group.slice(i,i+2); messages.push({messageId:`assistant-${i}`,role:'assistant',content:null,tool_calls:batch.map(x=>x.request)}); for(const item of batch) messages.push({messageId:item.request.id,role:'tool',tool_call_id:item.request.id,content:JSON.stringify(item.result.value)});}
  const body=serializeChatRequestBody({bindingId:'model',kind:'model',...DEEPSEEK_SAMPLE},{bindingId:'model',messages,maxOutputTokens:2048,tools:[READ_WEBPAGE_DECLARATION],requiredCapabilities:['streaming','toolCalls']});
  measurements.push({pages:group.map(x=>x.url),wireCodePoints:measureContextCodePoints(messages,'wireMessages'),bodyBytes:Buffer.byteLength(body),bodySha256:createHash('sha256').update(body).digest('hex')});
  await writeFile(`${output}/${group.length}-page-wire.json`,JSON.stringify({messages,body:JSON.parse(body)},null,2));
 }
 const records=evidence.getCallRecords(runId); const contents=records.flatMap(record=>[record.requestRef,record.resultRef].flatMap(ref=>ref?[{ref,value:evidence.readContent(ref)}]:[]));
 const report={origin:host.origin,pages:pages.map(x=>({url:x.url,textCodePoints:[...x.result.value.textContent].length,textUtf8Bytes:Buffer.byteLength(x.result.value.textContent),completeToolResultBytes:Buffer.byteLength(JSON.stringify(x.result)),redirectChain:x.result.value.redirectChain})),measurements,transportEvidenceBytes:Buffer.byteLength(JSON.stringify({records,contents})),usage:budget.usage(),limits:{wireCodePoints:197632,bodyBytes:524288,downloadBytes:2097152,runtimeEvidenceBytes:33554432,storeBytes:67108864},note:'Actual untruncated tool results. Static cumulative wire sizing; final runtime/store evidence sizes must also be measured on actual course Runs.'};
 await writeFile(`${output}/transport-evidence.json`,JSON.stringify({records,contents})); await writeFile(`${output}/summary.json`,JSON.stringify(report,null,2)); console.log(JSON.stringify(report));
 if(measurements.some(x=>x.wireCodePoints>197632||x.bodyBytes>524288)) throw Error('Real complete-page capacity gate failed.');
}finally{await budget.close();}
