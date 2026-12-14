/* global document, window, performance, requestAnimationFrame, PointerEvent, getComputedStyle */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { chromium } from '@playwright/test';
const output=resolve(process.env.CANVAS_EVIDENCE ?? 'docs/work-products/canvas-onboarding-refinement/n01/regression');await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1});
// Actions are kept in the trace; screenshots and before/after documents are separate,
// avoiding thousands of duplicate serialized fixture documents in DOM snapshots.
await context.tracing.start({screenshots:false,snapshots:false,sources:false});
const page=await context.newPage(),trace=[],errors=[];
page.on('pageerror',e=>errors.push(String(e)));
const snapshot=async()=>JSON.parse(await page.getByTestId('snapshot').textContent());
const json=async(name,data)=>writeFile(join(output,name),JSON.stringify(data,null,2));
const capture=async name=>page.screenshot({path:join(output,`${name}.png`)});
const step=async(name,action)=>{const before=await snapshot();try{await action();trace.push({name,status:'pass',at:new Date().toISOString(),before,after:await snapshot()});await json('pointer-trajectory.json',trace);console.log('PASS',name);}catch(error){trace.push({name,status:'fail',error:String(error),before,after:await snapshot()});await json('pointer-trajectory.json',trace);await capture('pointer-failure');throw error;}};
const button=name=>page.getByRole('button',{name,exact:true});
const center=async locator=>{const box=await locator.boundingBox();assert(box);return{x:box.x+box.width/2,y:box.y+box.height/2};};
const port=(id,direction,name)=>page.locator(`[data-port="${id}:${direction}:${name}"]`);
const header=id=>page.locator(`[data-node-id="${id}"] header.canvas-drag`);
const edge=id=>page.locator(`.react-flow__edge[data-id="${id}"]`);
const move=async(a,b,release=true)=>{trace.push({pointer:{from:a,to:b,steps:18,release}});await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:18});if(release){await page.mouse.up();await page.waitForTimeout(60);}};
const drag=async(a,b)=>move(await center(a),typeof b.boundingBox==='function'?await center(b):b);
const selectEdge=async id=>{await edge(id).focus();await page.keyboard.press('Enter');await page.waitForTimeout(80);assert((await snapshot()).editorState.selectedEdgeIds.includes(id));};
const addAt=async(kind,x,y)=>{await page.locator(`[data-add="${kind}"]`).dragTo(page.locator('.canvas-surface'),{targetPosition:{x,y}});await page.waitForTimeout(80);return(await snapshot()).graph.nodes.at(-1).id;};
const cancelPointer=async()=>{await page.evaluate(()=>window.dispatchEvent(new PointerEvent('pointercancel',{pointerId:1,bubbles:true})));await page.mouse.up();};
try{
  await page.goto(`${process.env.CANVAS_HARNESS_ORIGIN ?? 'http://127.0.0.1:5181'}/src/editor/sharedcanvas/harness/interaction.html?profile=onboarding-n01-${Date.now()}&service=${process.env.CANVAS_SERVICE_ORIGIN ?? 'http://127.0.0.1:3191'}`);await page.getByTestId('snapshot').waitFor({state:'attached'});
  await step('repeated click additions avoid existing complete node bounds',async()=>{
    await page.locator('[data-add="llm.call"]').click();await page.locator('[data-add="llm.call"]').click();
    const d=await snapshot();assert.equal(d.graph.nodes.length,2);assert.notEqual(d.graph.nodes[0].id,d.graph.nodes[1].id);
    const bounds=JSON.parse(await page.getByTestId('routes').textContent()).bounds;assert(bounds[1].x>=bounds[0].x+bounds[0].width||bounds[1].y>=bounds[0].y+bounds[0].height);
  });
  await step('repeated controlled pointer drags create independent IDs without moving old instances',async()=>{
    const before=await snapshot();await addAt('input.current',850,180);await addAt('input.current',850,430);
    const d=await snapshot();assert.equal(d.graph.nodes.filter(n=>n.kind==='input.current').length,2);assert.equal(new Set(d.graph.nodes.map(n=>n.id)).size,4);for(const id of Object.keys(before.editorState.positions))assert.deepEqual(d.editorState.positions[id],before.editorState.positions[id]);
  });
  await step('drop center follows pan and zoom .8 without changing old positions',async()=>{
    await button('缩放 .8').click();const before=await snapshot();const id=await addAt('output',650,500);
    const p=await center(header(id)),surface=await page.locator('.canvas-surface').boundingBox();assert(Math.abs(p.x-(surface.x+650))<2);assert(Math.abs(p.y-(surface.y+500))<2);
    const after=await snapshot();for(const key of Object.keys(before.editorState.positions))assert.deepEqual(after.editorState.positions[key],before.editorState.positions[key]);
    const titlePx=await page.locator(`[data-node-id="${id}"] strong`).evaluate(el=>parseFloat(getComputedStyle(el).fontSize)*.8);assert(titlePx>=12);await capture('zoom-drop-1440x900');
  });
  const outsideNode=(await snapshot()).graph.nodes[0].id;
  await step('drag toward shelf preserves the instance and cancels its movement',async()=>{
    const before=await snapshot(),target=await center(page.locator('.canvas-shelf'));
    await move(await center(header(outsideNode)),target,false);assert.equal(await page.locator('.canvas-recycle').count(),0);await capture('outside-no-deletion');await page.mouse.up();await page.waitForTimeout(80);
    const restored=await snapshot();assert.deepEqual(restored.graph,before.graph);assert.deepEqual(restored.editorState.positions,before.editorState.positions);
  });
  await step('Escape and pointercancel restore a dragged component without deleting',async()=>{
    for(const mode of ['escape','cancel']){const before=await snapshot();await move(await center(header(outsideNode)),await center(page.locator('.canvas-shelf')),false);if(mode==='escape'){await page.keyboard.press('Escape');await page.mouse.up();}else await cancelPointer();await page.waitForTimeout(80);const after=await snapshot();assert.deepEqual(after.graph,before.graph);assert.deepEqual(after.editorState.positions,before.editorState.positions);}
  });
  await button('空图').click();await button('缩放 1').click();
  const a=await addAt('input.current',160,130),b=await addAt('input.current',160,440),model=await addAt('llm.call',560,270),out=await addAt('output',970,270);
  await step('typed screen-space snap previews and commits the identical target',async()=>{
    const target=await center(port(model,'input','text'));await move(await center(port(a,'output','text')),{x:target.x-21,y:target.y},false);
    assert.equal(await port(model,'input','text').evaluate(el=>el.parentElement.dataset.snapped),'true');await capture('compatible-snap');await page.mouse.up();await page.waitForTimeout(80);assert((await snapshot()).graph.edges.some(e=>e.from.nodeId===a&&e.to.nodeId===model&&e.to.port==='text'));
    await drag(port(model,'output','text'),port(out,'input','text'));assert.equal((await snapshot()).graph.edges.length,2);
  });
  await step('explicit incompatible socket and wrong direction reject without snapping elsewhere',async()=>{
    const before=(await snapshot()).graph;await drag(port(a,'output','text'),port(model,'input','messages'));assert.deepEqual((await snapshot()).graph,before);
    await drag(port(a,'output','text'),port(model,'output','text'));assert.deepEqual((await snapshot()).graph,before);
  });
  let inbound=(await snapshot()).graph.edges.find(e=>e.to.nodeId===model).id;
  const answer=(await snapshot()).graph.edges.find(e=>e.to.nodeId===out).id;
  await step('manual route drag persists a constraint and only marks layout changes',async()=>{
    await selectEdge(inbound);const before=(await snapshot()).graph,handle=page.locator(`[data-curve="${inbound}"]`),p=await center(handle);
    await drag(handle,{x:p.x+25,y:p.y+65});const d=await snapshot();assert.equal(d.editorState.edgeCurves[inbound].length,1);assert.deepEqual(d.graph,before);const end=await center(page.locator(`[data-curve="${inbound}"]`));assert(Math.abs(end.x-p.x-25)<3&&Math.abs(end.y-p.y-65)<3);
    const changes=JSON.parse(await page.getByTestId('changes').textContent());assert(changes.filter(c=>c.reason==='curve').every(c=>c.semantic===false));
  });
  await step('selected old edge with manual curve is replaced and metadata is cleaned atomically',async()=>{
    const before=await snapshot();assert(before.editorState.selectedEdgeIds.includes(inbound));await drag(port(b,'output','text'),port(model,'input','text'));const d=await snapshot();assert(!d.graph.edges.some(e=>e.id===inbound));assert(!Object.hasOwn(d.editorState.edgeCurves,inbound));assert(!d.editorState.selectedEdgeIds.includes(inbound));
    await button('等待保存').click();await page.getByTestId('save-status').filter({hasText:'保存完成'}).waitFor();await json('replacement-document.json',d);await page.reload();await page.getByTestId('snapshot').waitFor({state:'attached'});assert.deepEqual(await snapshot(),d);
    inbound=(await snapshot()).graph.edges.find(e=>e.to.nodeId===model).id;
    await button('服务保存并运行').click();await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="service-result"]').textContent)?.run?.report?.status==='completed',{},{timeout:20000});
    const result=JSON.parse(await page.getByTestId('service-result').textContent());assert.equal(result.evaluation.judgment.outcome,'success');assert.deepEqual(result.realRequests,{model:0,web:0});await json('replacement-service-result.json',result);
  });
  await step('source reconnect changes source atomically and undo restores it',async()=>{
    await selectEdge(inbound);const before=(await snapshot()).graph;await drag(page.locator(`[data-reconnect="${inbound}:output"]`),port(a,'output','text'));assert.equal((await snapshot()).graph.edges.find(e=>e.id===inbound).from.nodeId,a);await button('撤销').click();assert.deepEqual((await snapshot()).graph,before);
  });
  await step('same-type method mistake saves and really runs, then receives evaluator feedback',async()=>{
    const before=(await snapshot()).graph,previous=JSON.parse(await page.getByTestId('service-result').textContent()).run.runId;
    await page.locator('.react-flow__pane').click({position:{x:30,y:30}});
    await drag(port(b,'output','text'),port(out,'input','text'));assert((await snapshot()).graph.edges.some(e=>e.from.nodeId===b&&e.to.nodeId===out));await button('服务保存并运行').click();
    await page.waitForFunction(previous=>{const r=JSON.parse(document.querySelector('[data-testid="service-result"]').textContent);return r?.run?.runId&&r.run.runId!==previous;},previous,{timeout:20000});
    const result=JSON.parse(await page.getByTestId('service-result').textContent());assert.equal(result.run.report.status,'completed');assert.notEqual(result.evaluation.judgment.outcome,'success');await json('same-type-mistake-service-result.json',result);await button('撤销').click();assert.deepEqual((await snapshot()).graph,before);
  });
  await step('target reconnect replaces an occupied input and undo restores both edges',async()=>{
    await selectEdge(inbound);const before=(await snapshot()).graph;await drag(page.locator(`[data-reconnect="${inbound}:input"]`),port(out,'input','text'));const d=await snapshot();assert.equal(d.graph.edges.find(e=>e.id===inbound).to.nodeId,out);assert(!d.graph.edges.some(e=>e.id===answer));await button('撤销').click();assert.deepEqual((await snapshot()).graph,before);
  });
  await step('both reconnect ends preserve original edges on Escape, blank release and pointercancel',async()=>{
    for(const moving of ['input','output'])for(const mode of ['escape','blank','cancel']){
      await selectEdge(inbound);const before=(await snapshot()).graph,from=await center(page.locator(`[data-reconnect="${inbound}:${moving}"]`));
      const area=await page.locator('.canvas-surface').boundingBox(),target=mode==='blank'?{x:area.x+area.width-35,y:area.y+area.height-40}:await center(port(moving==='input'?out:a,moving,moving==='input'?'text':'text'));
      await move(from,target,false);if(mode==='escape'){await page.keyboard.press('Escape');await page.mouse.up();}else if(mode==='cancel')await cancelPointer();else await page.mouse.up();await page.waitForTimeout(50);assert.deepEqual((await snapshot()).graph,before);
    }
  });
  await step('zoom .8 snapping follows preview after pan and retains 24px target',async()=>{
    await button('缩放 .8').click();const target=await center(port(model,'input','text'));await move(await center(port(a,'output','text')),{x:target.x-24,y:target.y},false);assert.equal(await port(model,'input','text').evaluate(el=>el.parentElement.dataset.snapped),'true');await page.mouse.up();await page.waitForTimeout(60);assert((await snapshot()).graph.edges.some(e=>e.from.nodeId===a&&e.to.nodeId===model));const box=await port(model,'input','text').boundingBox();assert(box.width>=23.99&&box.height>=23.99);
    inbound=(await snapshot()).graph.edges.find(e=>e.to.nodeId===model).id;await button('缩放 1').click();
  });
  await step('direct delete removes only one instance and undo restores all its wiring',async()=>{
    const before=await snapshot();await header(model).hover();await page.locator(`[data-node-id="${model}"] .canvas-node-delete`).click();const d=await snapshot();assert(!d.graph.nodes.some(n=>n.id===model));assert(d.graph.nodes.some(n=>n.id===out));assert(!d.graph.edges.some(e=>e.from.nodeId===model||e.to.nodeId===model));await button('撤销').click();assert.deepEqual((await snapshot()).graph,before.graph);assert.deepEqual((await snapshot()).editorState.edgeCurves,before.editorState.edgeCurves);
    const connected=await snapshot();await drag(header(model),await center(page.locator('.canvas-shelf')));assert((await snapshot()).graph.nodes.some(n=>n.id===model));assert((await snapshot()).graph.nodes.some(n=>n.id===out));assert.deepEqual((await snapshot()).graph,connected.graph);assert.deepEqual((await snapshot()).editorState.positions,connected.editorState.positions);
  });
  await step('eight manual control points round-trip; ninth is rejected; keyboard and pointer cancellation preserve route',async()=>{
    await selectEdge(inbound);
    for(let i=0;i<9;i++){
      const point=await edge(inbound).locator('.react-flow__edge-path').evaluate(el=>{const m=el.getScreenCTM(),length=el.getTotalLength();for(let j=1;j<40;j++){const p=el.getPointAtLength(length*j/40),x=p.x*m.a+p.y*m.c+m.e,y=p.x*m.b+p.y*m.d+m.f;const hit=document.elementFromPoint(x,y);if(hit?.closest('.react-flow__edge')===el.closest('.react-flow__edge'))return{x,y};}return null;});
      assert(point,'a visible selectable route segment is available');await page.mouse.dblclick(point.x,point.y);await page.waitForTimeout(80);assert.equal((await snapshot()).editorState.edgeCurves[inbound].length,Math.min(i+1,8));
    }
    assert.match(await page.locator('.canvas-notice').innerText(),/最多 8/);
    const saved=await snapshot();await button('等待保存').click();await page.getByTestId('save-status').filter({hasText:'保存完成'}).waitFor();await page.reload();await page.getByTestId('snapshot').waitFor({state:'attached'});assert.deepEqual(await snapshot(),saved);
    await selectEdge(inbound);const handle=page.locator(`[data-curve="${inbound}"][data-point-index="3"]`);await handle.focus();const beforeKey=(await snapshot()).editorState.edgeCurves[inbound][3];await page.keyboard.press('ArrowRight');assert.equal((await snapshot()).editorState.edgeCurves[inbound][3].x,beforeKey.x+10);await page.keyboard.press('Delete');assert.equal((await snapshot()).editorState.edgeCurves[inbound].length,7);await button('撤销').click();assert.equal((await snapshot()).editorState.edgeCurves[inbound].length,8);
    const beforeCancel=await snapshot(),p=await center(handle);await move(p,{x:p.x+45,y:p.y+30},false);await cancelPointer();await page.waitForTimeout(80);assert.deepEqual((await snapshot()).editorState.edgeCurves,beforeCancel.editorState.edgeCurves);
    await json('eight-points-document.json',await snapshot());await button('重置所选路线').click();assert.equal((await snapshot()).editorState.edgeCurves[inbound].length,0);
  });
  await step('manual constraints, explicit arrange and layer switches never alter graph semantics',async()=>{
    await selectEdge(inbound);const before=(await snapshot()).graph;const handle=page.locator(`[data-curve="${inbound}"]`),p=await center(handle);await drag(handle,{x:p.x+25,y:p.y+45});
    await button('数据').click();await button('执行').click();await button('全部').click();assert.deepEqual((await snapshot()).graph,before);const layoutBefore=await snapshot();await button('整理布局').click();assert.deepEqual((await snapshot()).graph,before);await button('撤销').click();assert.deepEqual((await snapshot()).editorState.positions,layoutBefore.editorState.positions);
    await button('等待保存').click();await page.getByTestId('save-status').filter({hasText:'保存完成'}).waitFor();const saved=await snapshot();await page.reload();await page.getByTestId('snapshot').waitFor({state:'attached'});assert.deepEqual(await snapshot(),saved);await json('manual-reopened-document.json',saved);
  });
  await step('running lock blocks semantic edits but permits movement and routes',async()=>{
    await page.getByLabel('运行锁',{exact:true}).check();assert(await page.locator('[data-add="llm.call"]').isDisabled());const before=await snapshot(),p=await center(header(model));await drag(header(model),{x:p.x+30,y:p.y+25});const d=await snapshot();assert.deepEqual(d.graph,before.graph);assert.notDeepEqual(d.editorState.positions[model],before.editorState.positions[model]);await drag(port(b,'output','text'),port(model,'input','text'));assert.deepEqual((await snapshot()).graph,before.graph);await page.getByLabel('运行锁',{exact:true}).uncheck();
  });
  await step('10 seconds continuous pointer movement and wiring retain measured nodes, focus and bounded frames',async()=>{
    await page.evaluate(()=>{window.__n02Nodes=[...document.querySelectorAll('.react-flow__node')];window.__n02Perf={start:performance.now(),last:performance.now(),gaps:[],hidden:0};const tick=()=>{const s=window.__n02Perf,now=performance.now();s.gaps.push(now-s.last);s.last=now;for(const n of window.__n02Nodes){if(!n.isConnected||getComputedStyle(n).visibility==='hidden'||getComputedStyle(n).display==='none')s.hidden++;}if(now-s.start<12000)requestAnimationFrame(tick);};requestAnimationFrame(tick);});
    const started=Date.now(),anchor=await center(header(model));let turns=0;
    while(Date.now()-started<10500){await drag(header(model),{x:anchor.x+(turns%2?0:30),y:anchor.y+(turns%2?0:20)});await drag(port(a,'output','text'),port(model,'input','text'));turns++;}
    const focus=page.getByRole('button',{name:`${model} 输入 text`,exact:true});await focus.focus();await page.waitForTimeout(180);
    const report=await page.evaluate(()=>({duration:performance.now()-window.__n02Perf.start,hidden:window.__n02Perf.hidden,maxGap:Math.max(...window.__n02Perf.gaps.slice(1)),over150:window.__n02Perf.gaps.filter(g=>g>150),sameNodes:window.__n02Nodes.every(n=>document.querySelector(`.react-flow__node[data-id="${n.dataset.id}"]`)===n),focused:document.activeElement?.getAttribute('aria-label')}));report.turns=turns;await json('pointer-performance.json',report);assert.equal(report.hidden,0);assert(report.sameNodes);assert.equal(report.focused,`${model} 输入 text`);assert.equal(report.over150.length,0);
  });
  await step('reference 11/20 and extended 30/60 display every routed edge in both view sizes',async()=>{
    await button('参考 11/20').click();await button('适配画布').click();await page.waitForTimeout(250);let d=await snapshot();assert.equal(d.graph.nodes.length,11);assert.equal(d.graph.edges.length,20);
    for(const size of [{width:1440,height:900},{width:1366,height:768}]){await page.setViewportSize(size);await button('适配画布').click();await page.waitForTimeout(250);for(const layer of ['数据','执行']){await button(layer).click();assert.equal(await page.locator('.react-flow__edge').count(),20);await capture(`reference-${layer==='数据'?'data':'control'}-${size.width}x${size.height}`);}await button('全部').click();await button('适配画布').click();await page.waitForTimeout(200);assert((await snapshot()).editorState.viewport.zoom>=.8);await header('llm').click();assert((await snapshot()).editorState.selectedNodeIds.includes('llm'));await capture(`reference-llm-edit-${size.width}x${size.height}`);await page.locator('.react-flow__pane').click({position:{x:30,y:30}});}
    await json('reference-document.json',await snapshot());await json('reference-routes.json',JSON.parse(await page.getByTestId('routes').textContent()));
    await button('全部').click();await button('扩展 30/60').click();await button('适配画布').click();await page.waitForTimeout(250);d=await snapshot();assert.equal(d.graph.nodes.length,30);assert.equal(d.graph.edges.length,60);assert.equal(await page.locator('.react-flow__edge').count(),60);await capture('extended-30-60-1366x768');await json('extended-document.json',d);await json('extended-routes.json',JSON.parse(await page.getByTestId('routes').textContent()));
  });
  await step('30/60 continuous drag keeps other nodes fixed and does not hide or remount rendered nodes',async()=>{
    await button('缩放 .8').click();const before=await snapshot();
    await page.evaluate(()=>{window.__n02Nodes=[...document.querySelectorAll('.react-flow__node')];window.__n02Perf={start:performance.now(),last:performance.now(),gaps:[],hidden:0};const tick=()=>{const s=window.__n02Perf,now=performance.now();s.gaps.push(now-s.last);s.last=now;for(const n of window.__n02Nodes){if(!n.isConnected||getComputedStyle(n).visibility==='hidden')s.hidden++;}if(now-s.start<12000)requestAnimationFrame(tick);};requestAnimationFrame(tick);});
    const p=await center(header('memory-0')),started=Date.now();let turns=0;while(Date.now()-started<10500){await drag(header('memory-0'),{x:p.x+(turns%2?0:25),y:p.y+(turns%2?0:18)});turns++;}
    const after=await snapshot();assert.deepEqual(after.graph,before.graph);for(const[id,pos]of Object.entries(before.editorState.positions))if(id!=='memory-0')assert.deepEqual(after.editorState.positions[id],pos);
    const report=await page.evaluate(()=>({duration:performance.now()-window.__n02Perf.start,hidden:window.__n02Perf.hidden,maxGap:Math.max(...window.__n02Perf.gaps.slice(1)),over150:window.__n02Perf.gaps.filter(g=>g>150),sameNodes:window.__n02Nodes.every(n=>document.querySelector(`.react-flow__node[data-id="${n.dataset.id}"]`)===n)}));report.turns=turns;await json('extended-pointer-performance.json',report);assert.equal(report.hidden,0);assert(report.sameNodes);assert.equal(report.over150.length,0);await capture('extended-edit-drag-1366x768');
  });
  assert.deepEqual(errors,[]);await json('pointer-result.json',{status:'pass',steps:trace.filter(s=>s.status).length,pageErrors:errors,browser:browser.version(),viewport:page.viewportSize(),deviceScaleFactor:1,mode:'headless isolated browser context; no Windows foreground input',realModelRequests:0,realWebRequests:0});
}finally{await context.tracing.stop({path:join(output,'pointer-trace.zip')});await browser.close();}
