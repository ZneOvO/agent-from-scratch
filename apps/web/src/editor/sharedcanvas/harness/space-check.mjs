/* global document, indexedDB, fetch, getComputedStyle, DOMMatrix, requestAnimationFrame */
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readTutorial } from '../../../../../../tests/integration/canvas-onboarding-gate/read-tutorial.mjs';
import { defaultConfig } from '../state.ts';
import { denseActions } from './space-dense.mjs';

const { CANVAS_UI_ORIGIN: origin, CANVAS_SPACE_EVIDENCE: out, CANVAS_PLAYER_GEOMETRY: source } = process.env;
assert(origin && out && source);
const { levels } = JSON.parse(await readFile(source, 'utf8'));
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
page.setDefaultTimeout(9000);
const external = [], errors = [], observations = [], restores = [];
page.on('pageerror', e => errors.push(String(e)));
await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : (external.push(route.request().url()), route.abort()));
await mkdir(out, { recursive: true });
const button = name => page.getByRole('button', { name, exact: true });
const frame = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const save = (name, data) => writeFile(join(out, name), JSON.stringify(data, null, 2));
const shot = name => page.screenshot({ path: join(out, name + '.png') });
const go = async (id, label) => {
  if ((await page.locator('#course-navigation').getAttribute('aria-hidden')) === 'true') await button('打开目录').click();
  await page.locator('#course-navigation button').filter({ hasText: label }).click(); await readTutorial(page, id);
};
const draft = (level, seed) => page.evaluate(async ({level, seed}) => {
  const db = await new Promise((resolve,reject) => { const r = indexedDB.open('agent-learning-workbench-v2', 1); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
  const tx = db.transaction('drafts', seed ? 'readwrite' : 'readonly'), store = tx.objectStore('drafts');
  const request = store.getAllKeys();
  let result;
  request.onsuccess = () => {
    const key = request.result.find(k => k.endsWith('/' + level)); if (!key) return;
    const r = store.get(key);
    r.onsuccess = () => {
      const v = r.result;
      if (seed) {
        const nodes = seed.nodes.map(n=>({...n,config:v.graph.nodes.find(old=>old.kind===n.kind)?.config ?? n.config}));
        v.graph = {...v.graph, nodes, edges:seed.edges, entryNodeId:seed.entryNodeId};
        v.editorState = seed.editorState; store.put(v,key);
      }
      result = {graph:{nodes:v.graph.nodes.map(({id,kind})=>({id,kind})),edges:v.graph.edges}, editorState:v.editorState};
    };
  };
  await new Promise((resolve,reject) => { tx.oncomplete=resolve; tx.onerror=()=>reject(tx.error); }); db.close(); return result;
}, {level, seed});
const snapshot = (ids=[], wires=[]) => page.evaluate(({ids,wires}) => {
  const rect = el => { const r = el.getBoundingClientRect(); return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}; };
  const surface = rect(document.querySelector('[data-editable-surface]')), controls = rect(document.querySelector('.react-flow__controls'));
  const free = {...surface,x:controls.right,width:surface.right-controls.right};
  const m = new DOMMatrix(getComputedStyle(document.querySelector('.react-flow__viewport')).transform);
  const within = (x,y) => x >= free.x-.05 && y >= free.y-.05 && x <= free.right+.05 && y <= free.bottom+.05;
  const boxes = [...document.querySelectorAll('[data-node-id]')].map(el => {
    const r = rect(el), id = el.dataset.nodeId, complete = within(r.x,r.y) && within(r.right,r.bottom);
    const partial = r.right>free.x && r.x<free.right && r.bottom>free.y && r.y<free.bottom;
    const ports = [...el.querySelectorAll('[data-port]')].map(h => {
      const r=rect(h), x=r.x+r.width/2,y=r.y+r.height/2;
      const label=h.parentElement.querySelector('button');
      return {id:h.dataset.port,r, x,y,hit:document.elementFromPoint(x,y)?.closest('[data-port]')?.dataset.port ?? null, label:label.textContent, labelBounds:rect(label), font:parseFloat(getComputedStyle(label).fontSize)*m.a};
    });
    return {id,r,complete,partial:partial&&!complete,ports,titleFont:parseFloat(getComputedStyle(el.querySelector('strong')).fontSize)*m.a,statusFont:parseFloat(getComputedStyle(el.querySelector('.component-status')).fontSize)*m.a};
  });
  const routes = wires.map(id => {
    const el = document.querySelector('.react-flow__edge[data-id="'+id+'"] .react-flow__edge-path');
    const matrix=el.getScreenCTM(), points=[], length=el.getTotalLength();
    for(let n=0;n<=100;n++) { const p=el.getPointAtLength(length*n/100).matrixTransform(matrix); points.push([p.x,p.y]); }
    return {id,path:el.getAttribute('d'),points,inside:points.every(([x,y])=>within(x,y)),clear:points.every(([x,y])=>!boxes.some(({r})=>x>r.x+1&&x<r.right-1&&y>r.y+1&&y<r.bottom-1))};
  });
  return {free,view:{x:m.e,y:m.f,zoom:m.a},complete:boxes.filter(b=>b.complete).length,partial:boxes.filter(b=>b.partial).length,outside:boxes.filter(b=>!b.complete&&!b.partial).length,nodes:boxes.filter(b=>ids.includes(b.id)), routes};
},{ids,wires});

try {
  await page.goto(origin); await readTutorial(page,'connect-model');
  for (const [level,label] of [['connect-model','接通模型'],['compose-messages','组织消息'],['call-tools','调用工具'],['build-loop','构建循环']]) {
    if (level !== 'connect-model') await go(level,label);
    const completion=()=>page.evaluate(async level=>(await (await fetch('/api/v1/canvas/levels/'+level+'/last-passed')).json()).completion,level);
    const before=await completion(); assert(before?.method);
    const rail=page.locator('[data-action=toggle-results]'); await rail.click(); await button('恢复最后通过版').click(); await button('确认恢复通过版').click();
    await expect(page.locator('[data-node-id]')).toHaveCount(before.method.canonicalSolution.nodes.length);
    await rail.click(); await frame();
    const restored=await draft(level);
    assert.deepEqual(restored.editorState.positions,before.editorState.positions); assert.deepEqual(restored.editorState.edgeCurves,before.editorState.edgeCurves);
    await new Promise(resolve => setTimeout(resolve, 8500)); await page.reload(); await readTutorial(page,level); await expect(page.locator('[data-node-id]')).toHaveCount(restored.graph.nodes.length);
    assert.deepEqual((await draft(level)).editorState.positions,restored.editorState.positions);
    restores.push({level,methodHash:before.method.methodHash,nodes:restored.graph.nodes.length,positions:restored.editorState.positions,curves:restored.editorState.edgeCurves});
    await save('restored.json',restores);
    const fixture=levels[level]; if(!fixture) continue;
    await draft(level,{...fixture,nodes:fixture.nodes.map(n=>({...n,config:defaultConfig(n.kind)}))});
    await new Promise(resolve => setTimeout(resolve, 8500)); await page.reload(); await expect(page.locator('[data-node-id]')).toHaveCount(fixture.nodes.length);
    await expect(page.locator('.react-flow__edge')).toHaveCount(fixture.edges.length);
    const id=kind=>fixture.nodes.find(n=>n.kind===kind).id;
    const ids=(level==='call-tools'?['messages.build','llm.call','tools.execute']:['tools.execute','messages.appendToolResults','history.loop']).map(id);
    const wires=ids.slice(1).map((next,i)=>fixture.edges.find(e=>e.kind==='data'&&e.from.nodeId===ids[i]&&e.to.nodeId===next).id);
    const locate=()=>page.getByLabel('定位画布组件').selectOption(ids[1]);
    for(const size of [{width:1440,height:900},{width:1366,height:768},{width:1008,height:661}]) {
      await page.setViewportSize(size); await frame();
      const initial=await snapshot(ids,wires);
      await button('整理布局').click(); await locate(); await frame();
      await expect(page.locator('.canvas-route-warning').filter({hasText:'端口可能重叠'})).toHaveCount(0);
      // XYFlow paints its controlled viewport on a later animation frame.
      // Wait for that transform and for the real node borders, without a second action.
      await expect.poll(async()=>{
        const v=await snapshot(ids,wires);
        return size.width>1100 ? v.nodes.every(n=>n.complete) : v.nodes.find(n=>n.id===ids[1]).complete;
      }).toBe(true);
      const neighborhood=await snapshot(ids,wires);
      const arranged=await draft(level);
      assert.deepEqual(arranged.editorState.edgeCurves,fixture.editorState.edgeCurves);
      assert.notDeepEqual(arranged.editorState.positions,fixture.editorState.positions);
      await shot(level+'-'+size.width+'-80');
      observations.push({level,size,methodHash:fixture.methodHash,originalPositions:fixture.editorState.positions,arrangedPositions:arranged.editorState.positions,manualCurves:arranged.editorState.edgeCurves,initial,neighborhood});
      await save('space-geometry.json',observations);
      assert.equal(neighborhood.view.zoom,.8);
      assert(neighborhood.free.width/size.width >= (size.width>1100?.78:.72));
      assert(neighborhood.free.height/size.height >= (size.width>1100?.68:.58));
      if(size.width>1100) {
        assert(neighborhood.nodes.every(n=>n.complete),'clipped node '+level+'/'+size.width);
        assert(neighborhood.routes.every(r=>r.inside&&r.clear),'clipped or occluded wire '+level+'/'+size.width);
        for(const route of neighborhood.routes) {
          const edge=fixture.edges.find(e=>e.id===route.id), ports=neighborhood.nodes.flatMap(n=>n.ports);
          const out=ports.find(p=>p.id===edge.from.nodeId+':output:'+edge.from.port), into=ports.find(p=>p.id===edge.to.nodeId+':input:'+edge.to.port);
          const [x1,y1]=route.points[0], [x2,y2]=route.points.at(-1), z=neighborhood.view.zoom;
          assert(Math.abs(x1-out.x-5*z)<.2 && Math.abs(y1-out.y)<.2);
          assert(Math.abs(into.x-x2-5.8*z-2)<.2 && Math.abs(y2-into.y)<.2);
        }
        for(const n of neighborhood.nodes) {
          assert(n.titleFont>=16&&n.statusFont>=12);
          for(const p of n.ports) assert(p.font>=14&&p.r.width>=23.99&&p.r.height>=23.99&&p.id===p.hit, p.id+' actual hit '+p.hit);
        }
        if(level==='call-tools'){
          const median=values=>values.sort((a,b)=>a-b)[1];
          const width = median(neighborhood.nodes.map(n=>n.r.width));
          const height = median(neighborhood.nodes.map(n=>n.r.height));
          assert(width >= 205 && width <= 230, 'three-node median width at 80%: '+width);
          assert(height >= 180 && height <= 200, 'three-node median height at 80%: '+height);
        }
      }
      await page.locator('.react-flow__edge[data-id="'+wires[1]+'"]').focus();await page.keyboard.press('Enter');await frame();
      const selected=await snapshot(ids,wires); observations.at(-1).selected=selected;
      assert(selected.free.width/size.width >= (size.width>1100?.78:.72));
      assert(selected.free.height/size.height >= (size.width>1100?.68:.58));
      await shot(level+'-'+size.width+'-edge');
      await save('space-geometry.json',observations);
      await button('撤销').click(); await frame();
      assert.deepEqual((await draft(level)).editorState.positions,fixture.editorState.positions);
      // Reopen the genuine saved view before measuring the next customer size.
      await draft(level,{...fixture,nodes:fixture.nodes.map(n=>({...n,config:defaultConfig(n.kind)}))});
      await new Promise(resolve => setTimeout(resolve, 8500)); await page.reload(); await expect(page.locator('[data-node-id]')).toHaveCount(fixture.nodes.length);
    }
    if(level==='build-loop')await denseActions({page,fixture,draft,snapshot,frame,shot,save});
    assert.deepEqual(await completion(),before);
  }
  await save('restored.json',restores);
  assert.deepEqual(errors,[]); assert.deepEqual(external,[]);
  await save('counts.json',await(await page.request.get(origin+'/fixture-counts')).json());
} catch(e){await shot('failure'); await save('failure.json',{error:String(e),stack:e.stack,errors,external,restores});throw e;}
finally{await browser.close();}
