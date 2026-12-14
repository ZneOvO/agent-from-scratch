/* global document */
import { createNative, assert } from './common.mjs';
import { journey } from '../canvas-workbench/journey.mjs';
import { loopJourney } from '../canvas-loop/journey.mjs';
process.env.CANVAS_UI_NATIVE='1';
const s=await createNative(process.argv[2],'course');
const checkpoints=[];
async function checkpoint(name){
 for(const[w,h]of name.includes('complete')||name.includes('session-import')?[[1440,900],[1366,768],[1008,661]]:[[1440,900]]){
  await s.resize(w,h);await s.capture(`${name}-${w}`);
  const value=await s.page.evaluate(()=>{const task=document.querySelector('.current-task-card');return{task:task.innerText,geometry:task.getBoundingClientRect().toJSON(),nodes:[...document.querySelectorAll('.canvas-node')].map(n=>({id:n.dataset.nodeId,state:n.dataset.state,box:n.getBoundingClientRect().toJSON()})),edges:[...document.querySelectorAll('.react-flow__edge')].map(e=>({id:e.dataset.id,passed:!!e.querySelector('.canvas-wire-passed'),path:e.querySelector('.react-flow__edge-path')?.getAttribute('d')})),phase:document.querySelector('.workbench-status')?.textContent};});assert(value.geometry.right<=w&&value.geometry.bottom<=h);checkpoints.push({name,width:w,height:h,...value});
 }
 await s.json('checkpoints.json',checkpoints);await s.resize(1440,900);
}
try{
 await s.launch();await s.resize(1440,900);
 const first=await journey(s.page,checkpoint,async()=>{await s.close();await s.launch();return s.page;});await s.json('canvas-result.json',first);
 const loop=await loopJourney(s.page,checkpoint);await s.json('loop-result.json',loop);
 assert.deepEqual(s.errors,[]);assert.deepEqual((await s.get('/fixture-counts')).external,{model:0,webpage:0,dns:0});
 await s.json('result.json',{status:'pass',surface:'unchanged packaged renderer/native host; dedicated deterministic Canvas service copy',steps:checkpoints.map(c=>c.name),dimensions:s.dimensions,errors:s.errors,counts:await s.get('/fixture-counts')});await s.close();
}catch(error){await s.capture('failure').catch(()=>{});await s.json('fatal.json',{error:String(error),stack:error.stack,body:await s.evaluate(()=>document.body.innerText).catch(()=>null)});throw error;}finally{await s.cleanup();}
