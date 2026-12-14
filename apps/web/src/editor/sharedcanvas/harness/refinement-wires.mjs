/* global window, requestAnimationFrame, performance, PointerEvent */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { chromium } from '@playwright/test';
const out=resolve(process.env.CANVAS_EVIDENCE ?? 'D:/CodexTaskData/canvas-teaching-content-refinement/n01/wires'); await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1});
await context.tracing.start({screenshots:false,snapshots:false});
const page=await context.newPage(),report=[],errors=[];
page.on('pageerror',e=>errors.push(String(e)));
const snapshot=async()=>JSON.parse(await page.getByTestId('snapshot').textContent());
const button=name=>page.getByRole('button',{name,exact:true});
const center=async locator=>{const b=await locator.boundingBox();assert(b);return{x:b.x+b.width/2,y:b.y+b.height/2};};
const port=(id,direction,name)=>page.locator(`[data-port="${id}:${direction}:${name}"]`);
const move=async(a,b)=>{await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:12});};
const frames=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
const edge=id=>page.locator(`.react-flow__edge[data-id="${id}"]`);
const select=async id=>{await edge(id).focus();await page.keyboard.press('Enter');await frames();};
const shot=name=>page.screenshot({path:join(out,`${name}.png`)});
const add=async(kind,x,y)=>{await page.locator(`[data-add="${kind}"]`).dragTo(page.locator('.canvas-surface'),{targetPosition:{x,y}});await frames();return(await snapshot()).graph.nodes.at(-1).id;};
const wire=async(a,b)=>{await move(await center(a),await center(b));await page.mouse.up();await frames();};
const bend=async(id,delta)=>{await select(id);const p=await center(page.locator(`[data-curve="${id}"]`).first());await move(p,{x:p.x,y:p.y+delta});await page.mouse.up();await frames();};
const step=async(name,fn)=>{try{const detail=await fn();report.push({name,status:'pass',detail});console.log('PASS',name);}catch(error){report.push({name,status:'fail',error:String(error),document:await snapshot()});await shot('failure');throw error;}finally{await writeFile(join(out,'results.json'),JSON.stringify(report,null,2));}};
try{
 await page.goto(`${process.env.CANVAS_HARNESS_ORIGIN ?? 'http://127.0.0.1:5186'}/src/editor/sharedcanvas/harness/interaction.html?profile=refinement-wires-${Date.now()}`);
 await page.getByTestId('snapshot').waitFor({state:'attached'});await button('缩放 1').click();
 const a=await add('input.current',160,130),b=await add('input.current',160,440),model=await add('llm.call',560,270),outNode=await add('output',970,270);
 await wire(port(a,'output','text'),port(model,'input','text'));await wire(port(model,'output','text'),port(outNode,'input','text'));
 const initial=await snapshot(),inbound=initial.graph.edges.find(e=>e.to.nodeId===model).id,answer=initial.graph.edges.find(e=>e.to.nodeId===outNode).id;
 await bend(inbound,55);await bend(answer,65);
 for(const moving of ['output','input'])await step(`manual ${moving} reconnect preserves its constraints and exact snapped preview route`,async()=>{
   await select(inbound);const before=await snapshot(),target=port(moving==='output'?b:outNode,moving,'text');
   const logical=await center(page.locator(`[data-reconnect="${inbound}:${moving}"]`)),socket=await center(port(moving==='output'?a:model,moving,'text'));assert(Math.hypot(logical.x-socket.x,logical.y-socket.y)<.1);
   await move(logical,await center(target));await frames();const preview=await page.locator('.canvas-preview-path').getAttribute('d');assert(preview);
   assert.deepEqual((await snapshot()).graph,before.graph);assert.deepEqual((await snapshot()).editorState.edgeCurves,before.editorState.edgeCurves);await shot(`manual-${moving}-snapped`);
   await page.mouse.up();await frames();const after=await snapshot(),committed=await edge(inbound).locator('.react-flow__edge-path').getAttribute('d');assert.equal(committed,preview);assert.deepEqual(after.editorState.edgeCurves[inbound],before.editorState.edgeCurves[inbound]);assert.equal(new Set(after.graph.edges.map(e=>e.id)).size,after.graph.edges.length);
   if(moving==='input'){assert(!after.graph.edges.some(e=>e.id===answer));assert(!Object.hasOwn(after.editorState.edgeCurves,answer));}
   await shot(`manual-${moving}-committed`);await button('撤销').click();await frames();assert.deepEqual((await snapshot()).graph,before.graph);assert.deepEqual((await snapshot()).editorState.edgeCurves,before.editorState.edgeCurves);
   return{before,after,preview,committed,logical,socket};
 });
 for(const moving of ['output','input'])for(const cancel of ['escape','pointercancel','blank'])await step(`${moving} reconnect ${cancel} writes no graph/route transaction`,async()=>{
   await select(inbound);const before=await snapshot(),count=JSON.parse(await page.getByTestId('changes').textContent()).filter(c=>c.reason==='reconnect').length;
   const area=await page.locator('.canvas-surface').boundingBox(),target=cancel==='blank'?{x:area.x+area.width-25,y:area.y+area.height-25}:await center(port(moving==='output'?b:outNode,moving,'text'));
   await move(await center(page.locator(`[data-reconnect="${inbound}:${moving}"]`)),target);
   if(cancel==='escape')await page.keyboard.press('Escape');else if(cancel==='pointercancel')await page.evaluate(()=>window.dispatchEvent(new PointerEvent('pointercancel',{pointerId:1})));
   await page.mouse.up();await frames();const after=await snapshot();assert.deepEqual(after.graph,before.graph);assert.deepEqual(after.editorState.edgeCurves,before.editorState.edgeCurves);assert.equal(JSON.parse(await page.getByTestId('changes').textContent()).filter(c=>c.reason==='reconnect').length,count);
 });
 await step('incompatible direct port shows invalid state; same-type wrong connection remains allowed',async()=>{
   await page.locator('.react-flow__pane').click({position:{x:15,y:15}});const before=await snapshot();
   await move(await center(port(a,'output','text')),await center(port(model,'input','messages')));await frames();assert.equal(await port(model,'input','messages').evaluate(el=>el.parentElement.dataset.invalid),'true');await shot('incompatible-type');await page.mouse.up();await frames();assert.deepEqual((await snapshot()).graph,before.graph);
   await wire(port(a,'output','text'),port(outNode,'input','text'));assert((await snapshot()).graph.edges.some(e=>e.from.nodeId===a&&e.to.nodeId===outNode));await button('撤销').click();await frames();assert.deepEqual((await snapshot()).graph,before.graph);
 });
 await step('cached preview invalidates after real position, manual-point and graph edits',async()=>{
   await select(inbound);const from=await center(page.locator(`[data-reconnect="${inbound}:output"]`));
   await move(from,await center(port(b,'output','text')));await frames();const paths=[await page.locator('.canvas-preview-path').getAttribute('d')];
   // Keyboard edits use production handlers while the pointer gesture remains active.
   await page.locator(`.react-flow__node[data-id="${model}"]`).focus();await page.keyboard.press('ArrowDown');
   const moveToTarget=async()=>{const p=await center(port(b,'output','text'));await page.mouse.move(p.x+1,p.y);await page.mouse.move(p.x,p.y);await frames();paths.push(await page.locator('.canvas-preview-path').getAttribute('d'));};
   await moveToTarget();assert.notEqual(paths.at(-1),paths[0]);
   await page.locator(`[data-curve="${inbound}"]`).first().focus();await page.keyboard.press('ArrowRight');await moveToTarget();assert.notEqual(paths.at(-1),paths.at(-2));
   const beforeGraph=(await snapshot()).graph;
   await page.locator('[data-add="tools.define"]').evaluate(el=>el.click());await moveToTarget();assert.equal((await snapshot()).graph.nodes.length,beforeGraph.nodes.length+1);
   const preview=paths.at(-1);await page.mouse.up();await frames();assert.equal(await edge(inbound).locator('.react-flow__edge-path').getAttribute('d'),preview);
   return{paths,document:await snapshot()};
 });
 for(const [label,count,edges]of [['扩展 30/60',30,60],['上限 128/512',128,512]])await step(`${count}/${edges} snapped pointer jitter stays bounded and cancellation leaves graph unchanged`,async()=>{
   await button(label).click();await button('缩放 1').click();await page.getByLabel('近景组件').selectOption('memory-0');await frames();const before=await snapshot();
   await page.evaluate(()=>{window.__wirePerf={last:performance.now(),gaps:[],active:true};const tick=()=>{const s=window.__wirePerf;if(!s.active)return;const now=performance.now();s.gaps.push(now-s.last);s.last=now;requestAnimationFrame(tick);};requestAnimationFrame(tick);});
   const target=await center(port('memory-0','input','initial'));await move(await center(port('memory-0','output','messages')),target);await frames();
   const snappedIndex=await page.evaluate(()=>window.__wirePerf.gaps.length);
   for(let i=0;i<30;i++){await page.mouse.move(target.x+(i%2?1:-1),target.y);await page.waitForTimeout(17);}
   assert.equal(await port('memory-0','input','initial').evaluate(el=>el.parentElement.dataset.snapped),'true');
   const perf=await page.evaluate(snappedIndex=>{window.__wirePerf.active=false;const gaps=window.__wirePerf.gaps;return{gaps,maxGap:Math.max(...gaps),approachMaxGap:Math.max(...gaps.slice(0,snappedIndex)),sameTargetMaxGap:Math.max(...gaps.slice(snappedIndex)),snappedIndex};},snappedIndex);assert(perf.maxGap<150,JSON.stringify(perf));await shot(`bounded-${count}-${edges}-snapped`);await page.keyboard.press('Escape');await page.mouse.up();await frames();assert.deepEqual((await snapshot()).graph,before.graph);return perf;
 });
 assert.deepEqual(errors,[]);await writeFile(join(out,'summary.json'),JSON.stringify({status:'pass',checks:report.length,errors,browser:browser.version(),surface:'Headless Chromium, isolated fixture/profile, DPR1; no Windows desktop input',realModelRequests:0,realWebRequests:0},null,2));
}finally{await context.tracing.stop({path:join(out,'trace.zip')});await browser.close();}
