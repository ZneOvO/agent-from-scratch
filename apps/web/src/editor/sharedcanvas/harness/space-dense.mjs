/* global document */
import assert from 'node:assert/strict';
import { expect } from '@playwright/test';

/** Real incoming/outgoing pointer traces on the entire saved loop, including a back edge. */
export async function denseActions({ page, fixture, draft, snapshot, frame, shot, save }) {
  const level='build-loop', ids=Object.fromEntries(fixture.nodes.map(n=>[n.kind,n.id])), all=Object.values(ids);
  const button=name=>page.getByRole('button',{name,exact:true});
  const port=(kind,dir,name)=>page.locator('[data-port="'+ids[kind]+':'+dir+':'+name+'"]');
  const center=async locator=>{const r=await locator.boundingBox();assert(r);return{x:r.x+r.width/2,y:r.y+r.height/2};};
  const drag=async (a,b)=>{const from=await center(a),to=typeof b.boundingBox==='function'?await center(b):b;await page.mouse.move(from.x,from.y);await page.mouse.down();await page.mouse.move(to.x,to.y,{steps:14});await page.mouse.up();await frame();};
  const pickLine=async id=>{
    const line=page.locator('.react-flow__edge[data-id="'+id+'"] .react-flow__edge-path');
    const p=await line.evaluate(el=>{
      const len=el.getTotalLength(),mat=el.getScreenCTM();
      for(let i=8;i<len-8;i+=3){
        const p=el.getPointAtLength(i).matrixTransform(mat);
        if(document.elementFromPoint(p.x,p.y)?.closest('.react-flow__edge')===el.closest('.react-flow__edge'))return{x:p.x,y:p.y};
      }
    });
    assert(p,'no pickable wire '+id); await page.mouse.click(p.x,p.y); await frame();
    await expect(page.locator('[data-reconnect="'+id+':input"]')).toBeAttached();
  };
  const hits=[], records=[];
  await page.exposeFunction('captureCanvasHit',hit=>hits.push(hit));
  await page.evaluate(()=>{
    for(const event of ['pointerdown','pointerup'])document.addEventListener(event,e=>{
      const el=document.elementFromPoint(e.clientX,e.clientY);
      globalThis.captureCanvasHit({event,x:e.clientX,y:e.clientY,port:el?.closest('[data-port]')?.dataset.port,grip:el?.closest('[data-reconnect]')?.dataset.reconnect,curve:el?.closest('[data-curve]')?.dataset.curve});
    },true);
  });
  await page.setViewportSize({width:1440,height:900});
  for(const zoom of [.5,.65]){
    await page.getByLabel('调整画布缩放').selectOption(String(zoom));
    await button('整理布局').click();
    await page.getByLabel('定位画布组件').selectOption(ids['messages.appendToolResults']);await frame();
    const centers=await snapshot(all);
    assert.equal(centers.view.zoom,zoom);
    await expect(page.locator('.canvas-route-warning').filter({hasText:'端口可能重叠'})).toHaveCount(0);
    const dense=centers.nodes.filter(n=>n.complete);
    for(const n of dense)for(const p of n.ports)assert(p.hit===p.id&&p.r.width>=23.99&&p.r.height>=23.99,p.id+' '+p.hit);
    const system=ids['system.prompt'];
    await page.getByLabel('定位画布组件').selectOption(system);
    const heading=page.locator('[data-node-id="'+system+'"] .component-heading');
    await heading.dblclick();const prompt=page.getByRole('textbox',{name:'系统提示',exact:true});
    const originalPrompt=await prompt.inputValue();
    await prompt.fill(originalPrompt+' 编辑验证 '+zoom);await button('应用配置').click();await button('关闭组件详情').click();
    await heading.dblclick();await expect(prompt).toHaveValue(originalPrompt+' 编辑验证 '+zoom);
    await button('关闭组件详情').click();await button('撤销').click();
    const positions=(await draft(level)).editorState.positions, p0=await center(heading);
    await drag(heading,{x:p0.x+32,y:p0.y+18});
    assert.notDeepEqual((await draft(level)).editorState.positions[system],positions[system]);await button('撤销').click();
    assert.deepEqual((await draft(level)).editorState.positions,positions);
    await page.getByLabel('定位画布组件').selectOption(ids['messages.appendToolResults']);await frame();
    const original=(await draft(level)).graph.edges, traceStart=hits.length;
    const output=port('tools.execute','output','results'), sink=port('output','input','toolResults');
    await drag(output,sink);
    let current=(await draft(level)).graph.edges, wire=current.find(e=>!original.some(old=>old.id===e.id));
    assert.equal(current.length,25);assert.equal(wire.from.nodeId,ids['tools.execute']);assert.deepEqual(wire.to,{nodeId:ids.output,port:'toolResults'});
    await pickLine(wire.id);
    await drag(page.locator('[data-reconnect="'+wire.id+':input"]'),port('messages.appendToolResults','input','results'));
    current=(await draft(level)).graph.edges;
    const reconnected=current.find(e=>e.id===wire.id);
    assert.equal(current.length,24);assert.deepEqual(reconnected.to,{nodeId:ids['messages.appendToolResults'],port:'results'});
    await button('撤销').click();await button('撤销').click();assert.deepEqual((await draft(level)).graph.edges,original);
    await drag(output,port('llm.call','input','messages'));await expect(page.locator('.canvas-notice.repair')).toContainText('不兼容');
    const keyPort=async (kind,dir,name)=>{await button(ids[kind]+' '+dir+' '+name).focus();await page.keyboard.press('Enter');};
    await keyPort('tools.execute','输出','results');await keyPort('output','输入','toolResults');
    const keyboard=(await draft(level)).graph.edges.find(e=>!original.some(old=>old.id===e.id));
    assert.deepEqual(keyboard.from,wire.from);assert.deepEqual(keyboard.to,wire.to);await button('撤销').click();
    const back=original.find(e=>e.to.nodeId===ids['history.loop']&&e.to.port==='update');
    await pickLine(back.id);
    const grip=page.locator('[data-curve="'+back.id+'"]').first(),p=await center(grip);
    await drag(grip,{x:p.x+8,y:p.y+12});
    const manual=(await draft(level)).editorState.edgeCurves[back.id];assert(manual.length>0);
    await shot('loop-back-edit-'+zoom);
    await button('撤销').click();
    const trace=hits.slice(traceStart);
    assert(trace.some(h=>h.event==='pointerdown'&&h.port===ids['tools.execute']+':output:results'));
    assert(trace.some(h=>h.event==='pointerup'&&h.port===ids.output+':input:toolResults'));
    assert(trace.some(h=>h.event==='pointerdown'&&h.grip===wire.id+':input'));
    assert(trace.some(h=>h.event==='pointerup'&&h.port===ids['messages.appendToolResults']+':input:results'));
    records.push({zoom,centers,configurationReadBack:true,dragUndo:true,wire,reconnected,keyboard,back,manual,trace});await save('dense-actions.json',records);
    // Drop the selection before the next zoom, so its endpoint grips do not intercept sockets.
    await page.getByLabel('定位画布组件').selectOption(ids['messages.appendToolResults']);
  }
  const values=[];
  for(const zoom of [.5,.65,.8,1,1.25,1.5]){
    await page.getByLabel('调整画布缩放').selectOption(String(zoom));
    await expect.poll(async()=>(await snapshot()).view.zoom).toBe(zoom);values.push((await snapshot()).view.zoom);
  }
  assert.deepEqual(values,[.5,.65,.8,1,1.25,1.5]);
  const surface=await page.locator('[data-editable-surface]').boundingBox();await page.mouse.move(surface.x+surface.width/2,surface.y+surface.height/2);
  await page.mouse.wheel(0,37);await page.waitForTimeout(250);const wheel=(await snapshot()).view.zoom;
  assert(wheel>.5&&wheel<1.5&&!values.includes(wheel));await save('continuous-zoom.json',{values,wheel});
}
