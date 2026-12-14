/* global indexedDB, localStorage, structuredClone, document, innerWidth, innerHeight, devicePixelRatio */
// Built WorkspaceApp, isolated fixture data and a fresh returning-learner profile.
// Completed reading records are INITIAL FIXTURES, not evidence of reading 83 pages.
import { chromium, expect } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const root = process.env.N02_OUTPUT, baseline = process.env.N02_BASELINE;
if (!root || !baseline) throw Error('Explicit isolated evidence paths required');
await mkdir(root, { recursive: true });
const vectors = JSON.parse(await readFile(join(baseline, 'canvas-vectors.json'), 'utf8'));
const tutorials = JSON.parse(await readFile('apps/web/src/tutorials/catalog/tutorials.json', 'utf8'));
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage(), origin = 'http://127.0.0.1:5291';
const workspace = '53a1f0b4-bc9f-4392-b24f-b79d01ca1461';
const evidence = { startedAt: new Date().toISOString(), fixture: { baseline, headless: true, tutorialProgress: 'initial returning-learner fixture; not reading proof' }, actions: [], errors: [], externalRequests: [] };
await page.route('**/*', route => { const url = new URL(route.request().url()); if (url.hostname === '127.0.0.1') return route.continue(); evidence.externalRequests.push(url.href); return route.abort(); });
page.on('pageerror', error => evidence.errors.push(error.message));
const button = name => page.getByRole('button', { name, exact: true });
const capture = name => page.screenshot({ path: join(root, `${name}.png`) });
async function readDraft(level) {
  return page.evaluate(async ({ workspace, level }) => {
    const db = await new Promise((resolve, reject) => { const r = indexedDB.open('agent-learning-workbench-v2', 1); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    try { return await new Promise((resolve, reject) => { const r = db.transaction('drafts').objectStore('drafts').get(`${workspace}/${level}`); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); } finally { db.close(); }
  }, { workspace, level });
}
async function record(label, level) { const d = await readDraft(level); evidence.actions.push({ label, level, draft: d }); return d; }
async function reload(level) {
  if (level) await page.evaluate(level => localStorage.setItem('agent-learning-selected-level', level), level);
  await page.waitForTimeout(5000); // Preserve the production API rate limit.
  await page.reload();
  await expect(page.locator(level === 'session-control' ? '.session-workspace' : '.canvas-workbench')).toBeVisible();
}
async function fit() { await button('适配画布').click(); await page.waitForTimeout(350); }
async function zoom(value) {
  const control = page.locator(value === .8 ? '.react-flow__controls-zoomout' : '.react-flow__controls-zoomin');
  for (let n = 0; n < 9; n++) { const r = await control.boundingBox(); assert(r); await page.mouse.click(r.x+r.width/2,r.y+r.height/2); await page.waitForTimeout(200); }
  await expect(page.locator('.canvas-zoom')).toHaveText(`${value*100}%`);
}
async function geometry(label) {
  const m = await page.evaluate(() => {
    const rect = s => { const el=document.querySelector(s), r=el?.getBoundingClientRect(); return el && r ? { x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom,scrollHeight:el.scrollHeight,clientHeight:el.clientHeight } : null; };
    return { viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio}, card:rect('.current-task-card'), canvas:rect('.canvas-surface'), kernel:rect('.session-tab-content'), scroll:rect('.current-task-scroll'), body:rect('body') };
  });
  assert(m.card && m.card.width > 200 && m.card.height > 100);
  assert(m.card.x>=0 && m.card.right<=m.viewport.width+.5 && m.card.y>=0 && m.card.bottom<=m.viewport.height+.5, JSON.stringify(m));
  if(m.canvas) assert(m.canvas.width>=260 && m.canvas.height>=180,JSON.stringify(m));
  const scroll=page.locator('.current-task-scroll'); await scroll.focus(); await page.keyboard.press('End');
  evidence.actions.push({label,geometry:m}); return m;
}
async function openModel() {
  await page.locator('[data-node-id="call"] .canvas-node-inspect').focus(); await page.keyboard.press('Enter');
  await expect(page.locator('.component-details')).toBeVisible();
  const options = page.locator('.detail-instance-options');
  if (await options.getAttribute('open') === null) await options.locator('summary').click();
  await expect(page.getByLabel('显示名称',{exact:true})).toBeVisible();
}
async function panTo(locator) {
  for(let attempt=0;attempt<24;attempt++){
    const s=await page.locator('.canvas-surface').boundingBox(),r=await locator.boundingBox();assert(s&&r);
    const p={x:r.x+r.width/2,y:r.y+r.height/2};
    if(p.x>s.x+25&&p.x<s.x+s.width-25&&p.y>s.y+25&&p.y<s.y+s.height-25)return p;
    const blank=await page.locator('.canvas-surface').evaluate(el=>{
      const s=el.getBoundingClientRect();
      for(const y of [.05,.95,.2,.8,.5])for(const x of [.05,.95,.2,.8,.5]){const p={x:s.x+s.width*x,y:s.y+s.height*y};if(document.elementFromPoint(p.x,p.y)?.classList.contains('react-flow__pane'))return p;}
      return null;
    });assert(blank,'visible blank canvas for real panning');
    const dx=s.x+s.width/2-p.x,dy=s.y+s.height/2-p.y,factor=Math.min(1,140/Math.max(Math.abs(dx),Math.abs(dy)));
    await page.mouse.move(blank.x,blank.y);await page.mouse.down();await page.mouse.move(blank.x+dx*factor,blank.y+dy*factor,{steps:8});await page.mouse.up();await page.waitForTimeout(70);
  }
  throw Error('Port not reachable after bounded real panning');
}
async function minimumEditing() {
  await page.setViewportSize({width:1008,height:661});
  for(const scale of [.8,1.5]){
    await fit();await zoom(scale);
    const before=await readDraft('connect-model'),edge=before.graph.edges[0];assert(edge);
    const tail=page.getByLabel('紧凑端口',{exact:true});await tail.focus();await page.keyboard.press('Space');
    await expect(tail).toBeFocused();
    const tailRect=await tail.boundingBox(),toolRect=await page.locator('.canvas-toolbar').boundingBox();assert(tailRect.x>=toolRect.x&&tailRect.x+tailRect.width<=toolRect.x+toolRect.width);
    await capture(`minimum-${scale}-toolbar-tail-keyboard`);
    const element=page.locator(`.react-flow__edge[data-id="${edge.id}"]`);await element.focus();await page.keyboard.press('Enter');
    await expect(page.locator('.canvas-edge-actions')).toBeVisible();
    await geometry(`minimum-${scale}-selected-edge`);await capture(`minimum-${scale}-selected-edge`);
    await button('重接终点').focus();await page.keyboard.press('Enter');await page.keyboard.press('Escape');
    await button('删除所选').focus();await page.keyboard.press('Enter');
    await expect.poll(async()=>(await readDraft('connect-model')).graph.edges.length).toBe(before.graph.edges.length-1);
    const source=page.getByRole('button',{name:`${edge.from.nodeId} 输出 ${edge.from.port}`,exact:true});
    const target=page.getByRole('button',{name:`${edge.to.nodeId} 输入 ${edge.to.port}`,exact:true});
    const start=await panTo(source);await page.mouse.click(start.x,start.y);
    const end=await panTo(target);await page.mouse.click(end.x,end.y);
    await expect.poll(async()=>(await readDraft('connect-model')).graph.edges.length).toBe(before.graph.edges.length);
    const connected=await readDraft('connect-model');assert(connected.graph.edges.some(e=>JSON.stringify(e.from)===JSON.stringify(edge.from)&&JSON.stringify(e.to)===JSON.stringify(edge.to)));
    await capture(`minimum-${scale}-pointer-connected`);
    await button('撤销').click();await button('撤销').click();
    await expect.poll(async()=>(await readDraft('connect-model')).graph).toEqual(before.graph);
    await openModel();await capture(`minimum-${scale}-keyboard-configuration`);await button('关闭组件详情').click();
    evidence.actions.push({label:`minimum-${scale}-actual-delete-pointer-connect-undo-and-configuration`,start,end});
  }
}
try {
  await page.goto(origin);
  await expect.poll(async()=>!!(await readDraft('connect-model'))).toBe(true);
  const empty=await readDraft('connect-model');
  await page.evaluate(async ({workspace,empty,vectors,tutorials})=>{
    const progressDb=await new Promise((resolve,reject)=>{const r=indexedDB.open('agent-learning-tutorial-progress-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('progress');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    const pt=progressDb.transaction('progress','readwrite');
    for(const t of tutorials)pt.objectStore('progress').put({visitedPageIds:t.intro.map(p=>p.id),currentPageId:t.intro.at(-1).id,completedAt:'2026-11-03T10:00:00.000Z',topicPageIds:{}},JSON.stringify([workspace,'test',t.levelId,t.introRevision]));
    await new Promise((resolve,reject)=>{pt.oncomplete=resolve;pt.onerror=()=>reject(pt.error);});progressDb.close();
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('agent-learning-workbench-v2',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    const tx=db.transaction('drafts','readwrite');
    for(const [index,v]of vectors.entries()){
      const d={...structuredClone(empty),graph:v.request.graph,editorState:{...v.request.editorState,viewport:{x:0,y:0,zoom:[.2,.5,2,8][index]}},maxModelCalls:v.request.maxModelCalls,currentInput:v.request.target.currentInput??'fixture teaching',round:1};
      d.editorState.positions=Object.fromEntries(d.graph.nodes.map((n,i)=>[n.id,{x:40+(i%4)*280,y:40+Math.floor(i/4)*280}]));
      if(d.graph.edges.length)d.editorState.edgeCurves={[d.graph.edges[0].id]:[{x:322,y:430}]};
      delete d.budgetPolicy;delete d.outputBudgetMigration;tx.objectStore('drafts').put(d,`${workspace}/${v.levelId}`);
    }
    await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});db.close();
  },{workspace,empty,vectors,tutorials});
  if(process.env.N02_SESSION_ONLY!=='1'){
  for(const v of vectors){
    await reload(v.levelId);
    await expect(button('撤销本次预算升级')).toBeEnabled();
    await expect.poll(async()=>{const d=await readDraft(v.levelId);return d.editorState.viewport.zoom;}).toBe(v.levelId==='call-tools'||v.levelId==='build-loop'?1.5:.8);
    const original=await record('legacy-normalized-and-budget-marker',v.levelId);
    assert.equal(original.budgetPolicy,'canvas-output-8192-v1');
    await expect(page.locator('.canvas-route-warning')).toBeVisible();
    await fit();
    for(const [width,height]of [[1440,900],[1366,768],[1008,661]]){
      await page.setViewportSize({width,height}); await fit();
      for(const scale of [.8,1.5]){
        await zoom(scale); await geometry(`${v.levelId}-${width}-${scale}`);
        await capture(`${v.levelId}-${width}-${scale}`);
        if(width===1008&&v.levelId==='connect-model'){
          await page.locator(`.react-flow__edge[data-id="${original.graph.edges[0].id}"]`).focus();await page.keyboard.press('Enter');
          await geometry(`minimum-${scale}-upgraded-budget-selected-edge`);await capture(`minimum-${scale}-upgraded-budget-selected-edge`);
        }
      }
      // Actual keyboard-accessible configuration, at each viewport.
      await openModel(); await expect(page.getByLabel('单次输出 token 上限',{exact:true})).toHaveValue('8192');
      await capture(`${v.levelId}-${width}-configuration`);await button('关闭组件详情').click();
    }
    await button('整理布局').click(); await expect(button('撤销')).toBeEnabled();await button('撤销').click();
    await expect.poll(async()=>{const d=await readDraft(v.levelId);return {positions:d.editorState.positions,curves:d.editorState.edgeCurves};}).toEqual({positions:original.editorState.positions,curves:original.editorState.edgeCurves});
    const before=await record('layout-undo-retains-budget-marker',v.levelId);assert.deepEqual(before.outputBudgetMigration,original.outputBudgetMigration);
  }
  await reload('connect-model');await page.setViewportSize({width:1008,height:661});await fit();
  await openModel();
  const longName='我的自定义模型：完整长名称在键盘配置入口中可以读取，并且保留当前实例独立的设置';
  await page.getByLabel('显示名称',{exact:true}).fill(longName);await button('应用配置').click();await button('关闭组件详情').click();
  await openModel();await expect(page.getByLabel('显示名称',{exact:true})).toHaveValue(longName);await capture('long-name-keyboard-configuration');await button('关闭组件详情').click();
  const beforeUndo=await record('nonsemantic-name-and-view-before-budget-undo','connect-model');
  await button('撤销本次预算升级').click();
  await expect.poll(async()=>{const d=await readDraft('connect-model');return d.graph.nodes.find(n=>n.id==='call').config.maxOutputTokens;}).toBe(512);
  const undone=await record('budget-undo-retains-current-layout-and-name','connect-model');
  assert.deepEqual(undone.editorState,beforeUndo.editorState);assert.equal(undone.currentInput,beforeUndo.currentInput);
  await reload('connect-model');const reopened=await record('reopen-no-repeat-migration','connect-model');assert.equal(reopened.graph.nodes.find(n=>n.id==='call').config.maxOutputTokens,512);
  await minimumEditing();
  await button('恢复最后通过版').click();
  await expect.poll(async()=>{const d=await readDraft('connect-model');return d.graph.nodes.find(n=>n.id==='call').config.maxOutputTokens;}).toBe(512);
  const restored=await record('explicit-restore-preserves-original-policy','connect-model');assert(restored.editorState.viewport.zoom>=.8&&restored.editorState.viewport.zoom<=1.5);assert.equal(restored.budgetPolicy,'canvas-legacy-v1');assert(restored.outputBudgetMigration);
  }
  await reload('session-control');
  await page.getByRole('tab',{name:'内核编辑',exact:true}).click();
  for(const [width,height]of [[1440,900],[1366,768],[1008,661]]){await page.setViewportSize({width,height});await geometry(`session-${width}`);await expect(page.locator('.react-flow')).toHaveCount(0);await capture(`session-${width}`);}
  await page.locator('.loop-node').first().locator('h3').scrollIntoViewIfNeeded();await geometry('session-minimum-actual-node-scroll');await capture('session-1008-actual-node');
  await expect(button('配置模型 call')).toBeEnabled();await button('配置模型 call').click();await capture('session-minimum-configuration');await button('返回内核').click();
  assert.deepEqual(evidence.externalRequests,[]);assert.deepEqual(evidence.errors,[]);
  evidence.fixtureCounts=await(await page.request.get(origin+'/fixture-counts')).json();assert.deepEqual(evidence.fixtureCounts.external,{model:0,webpage:0,dns:0});assert.equal(evidence.fixtureCounts.model,0);
  evidence.status='passed';console.log(JSON.stringify({status:'passed',actions:evidence.actions.length,fixtureCounts:evidence.fixtureCounts}));
}catch(error){evidence.status='failed';evidence.failure=String(error);evidence.visibleText=await page.locator('body').innerText();await capture('failure');console.error(error);process.exitCode=1;}
finally{evidence.finishedAt=new Date().toISOString();await writeFile(join(root,'evidence.json'),JSON.stringify(evidence,null,2));await context.close();await browser.close();}
