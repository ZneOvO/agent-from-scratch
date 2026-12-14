/* global WebSocket */
import assert from 'node:assert/strict';
/** No Playwright connection or injected utility world in the strict cold path. */
export async function rawCdp(url) {
  assert.equal(new URL(url).hostname,'127.0.0.1');
  const socket=new WebSocket(url),pending=new Map(),packets=[];let next=0;
  await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++next;packets.push({id,method,userGesture:params.userGesture??null,at:new Date().toISOString()});pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
  socket.addEventListener('message',async event=>{const value=JSON.parse(event.data);if(value.id){const request=pending.get(value.id);pending.delete(value.id);if(value.error)request?.reject(Error(JSON.stringify(value.error)));else request?.resolve(value.result);}else if(value.method==='Fetch.requestPaused'){const p=value.params,url=new URL(p.request.url);await send(['127.0.0.1','localhost'].includes(url.hostname)?'Fetch.continueRequest':'Fetch.failRequest',{requestId:p.requestId,...(!['127.0.0.1','localhost'].includes(url.hostname)?{errorReason:'BlockedByClient'}:{})});}});
  socket.addEventListener('close',()=>{for(const request of pending.values())request.reject(Error('Raw CDP closed'));pending.clear();});
  await send('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'}]});
  return{send,packets,close:()=>socket.close()};
}
