// Actual built WorkspaceApp, fresh headless context, local fixture only.
/* global indexedDB, localStorage */
import { chromium, expect } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { openResults } from '../tests/integration/canvas-workbench/workbench-pages.mjs';
import { readTutorial } from '../tests/integration/canvas-onboarding-gate/read-tutorial.mjs';
import { canvasModelConnection } from '../tests/integration/canvas-workbench/component-connection.mjs';
const root = process.env.SINGLETON_BROWSER_OUTPUT, baseline = process.env.SINGLETON_BROWSER_BASELINE;
if (!root || !baseline) throw Error('Explicit isolated paths required');
await mkdir(root, { recursive: true });
const vectors = JSON.parse(await readFile(join(baseline, 'canvas-vectors.json'), 'utf8'));
const workspace = '53a1f0b4-bc9f-4392-b24f-b79d01ca1461', origin = 'http://127.0.0.1:5291';
const browser = await chromium.launch({ headless: true }), context = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await context.newPage();
const evidence = { startedAt: new Date().toISOString(), requests: [], actions: [], errors: [], external: [], failedResponses: [] };
await context.route('**/*', route => { const url = new URL(route.request().url()); if (url.hostname === '127.0.0.1') return route.continue(); evidence.external.push(url.href); return route.abort(); });
page.on('pageerror', e => evidence.errors.push(e.message));
page.on('request', r => { if (r.method() === 'POST' && r.url().includes('/api/v1/')) evidence.requests.push({ url: r.url(), body: r.postDataJSON() }); });
page.on('response', async r => { if (r.status() >= 400) evidence.failedResponses.push({ url: r.url(), status: r.status(), body: await r.text().catch(() => '') }); });
const button = name => page.getByRole('button', { name, exact: true });
const capture = name => page.screenshot({ path: join(root, name + '.png') });
async function draft(level) { return page.evaluate(async ({workspace,level}) => { const db = await new Promise((res,rej) => { const r = indexedDB.open('agent-learning-workbench-v2',1); r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error); });try{return await new Promise((res,rej)=>{const r=db.transaction('drafts').objectStore('drafts').get(`${workspace}/${level}`);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});}finally{db.close();} },{workspace,level}); }
async function reload(level) { await page.evaluate(level => localStorage.setItem('agent-learning-selected-level',level),level); await page.waitForTimeout(8000); await page.reload();await readTutorial(page,level);await expect(page.locator('.canvas-workbench')).toBeVisible(); }
async function saved() { await expect(page.locator('.workbench-progress small')).toHaveText('已保存'); }
async function historyEvaluate(level,label) {
  await openResults(page);
  await saved(); await page.waitForTimeout(600); const before=await draft(level), progress=await page.locator('.workbench-progress strong').innerText(), calls=await (await page.request.get(origin+'/fixture-counts')).json(), requests=evidence.requests.length;
  await page.locator('.workbench-history>summary').click(); await expect(button('评测此历史运行')).toBeEnabled();
  await capture(label+'-before'); const response=page.waitForResponse(r=>r.request().method()==='POST' && /\/runs\/[^/]+\/evaluate$/.test(r.url()));
  await button('评测此历史运行').click();assert.equal((await response).status(),200);
  await expect(page.locator('.workbench-history')).toContainText('原方法评测'); await saved();
  assert.deepEqual(await draft(level),before);assert.equal(await page.locator('.workbench-progress strong').innerText(),progress);assert.deepEqual(await(await page.request.get(origin+'/fixture-counts')).json(),calls);
  const sent=evidence.requests.slice(requests);assert.equal(sent.filter(r=>r.url.includes('/canvas/compile')).length,0);assert.equal(sent.filter(r=>r.url.endsWith('/runs')).length,0);
  const evaluation=sent.find(r=>r.url.endsWith('/evaluate')),v=vectors.find(v=>v.levelId===level);assert.equal(evaluation.body.methodHash,v.run.method.methodHash);assert.deepEqual(evaluation.body.editorState,v.request.editorState);assert.deepEqual(evaluation.body.input,v.run.input);
  evidence.actions.push({label,level,progress,before,after:await draft(level),calls,sent});await capture(label+'-after');await page.locator('.workbench-history>summary').click();
}
async function selectNode(id) { await page.locator(`[data-locate-existing="${id}"]`).click();await expect(page.locator(`[data-node-id="${id}"]`)).toBeVisible(); }
try {
  await page.goto(origin);await readTutorial(page,'connect-model');await expect.poll(async()=>(await draft('connect-model'))?.outputBudgetMigration?.state).toBe('checked');
  const empty=await draft('connect-model');
  await page.evaluate(async({workspace,empty,vectors})=>{const db=await new Promise((res,rej)=>{const r=indexedDB.open('agent-learning-workbench-v2',1);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});const tx=db.transaction('drafts','readwrite');for(const v of vectors){const d={...empty,graph:v.request.graph,editorState:v.request.editorState,maxModelCalls:v.request.maxModelCalls,caseId:v.request.target.caseId,round:3,tool:{...empty.tool,confirmed:true}};delete d.budgetPolicy;delete d.outputBudgetMigration;tx.objectStore('drafts').put(d,`${workspace}/${v.levelId}`);}await new Promise((res,rej)=>{tx.oncomplete=res;tx.onerror=()=>rej(tx.error);});db.close();},{workspace,empty,vectors});
  for(const v of process.env.SINGLETON_BROWSER_MODE === 'commands' ? [] : vectors){
    await reload(v.levelId);await expect.poll(async()=>(await draft(v.levelId))?.outputBudgetMigration?.state).toBe('upgraded');await saved();
    const current=await draft(v.levelId);assert.deepEqual(current.graph.edges,v.request.graph.edges);assert.deepEqual(current.graph.nodes.map(n=>n.id),v.request.graph.nodes.map(n=>n.id));assert(current.graph.nodes.filter(n=>n.kind==='llm.call').every(n=>n.config.maxOutputTokens===8192));
    await expect(button('运行')).toBeDisabled();await expect(button('评测本次结果')).toBeDisabled();await expect(page.locator('.workbench-diagnostics')).toHaveAttribute('open','');
    const kind=v.levelId==='connect-model'?'input.current':v.levelId==='compose-messages'?'input.history':v.levelId==='call-tools'?'tools.define':'output';
    await expect(page.locator(`[data-add="${kind}"]`)).toBeDisabled();
    if(v.levelId==='connect-model'){await page.setViewportSize({width:1008,height:661});await capture('minimum-budget-duplicate-history');}
    await historyEvaluate(v.levelId,v.levelId+'-duplicate-original-evaluation');
    for(const node of current.graph.nodes.filter(n=>n.kind===kind)){await selectNode(node.id);await expect(button('复制所选组件')).toBeDisabled();}
    if(v.levelId==='connect-model'){
      const bounds=await page.locator('.current-task-card').boundingBox();evidence.actions.push({label:'minimum-reachability',viewport:page.viewportSize(),taskBounds:bounds,canvasBounds:await page.locator('.canvas-surface').boundingBox()});await capture('minimum-locate-editable');
    }
    const duplicate=current.graph.nodes.find(n=>n.kind===kind && n.id.startsWith('legacy-'));await selectNode(duplicate.id);await button('删除所选').click();await saved();
    await expect.poll(async()=>(await draft(v.levelId)).graph.nodes.filter(n=>n.kind===kind).length).toBe(1);await button('撤销').click();await expect.poll(async()=>(await draft(v.levelId)).graph.nodes.filter(n=>n.kind===kind).length).toBe(2);await expect(button('运行')).toBeDisabled();await page.locator('.workbench-diagnostics>summary').click();await button('重做').click();await saved();
    evidence.actions.push({label:'delete-undo-redo',level:v.levelId,draft:await draft(v.levelId)});
    if(v.levelId==='connect-model'){
      await page.setViewportSize({width:1440,height:900});await historyEvaluate(v.levelId,'repaired-8192-method-mismatch');
      await canvasModelConnection(page,'call');await expect(button('运行')).toBeEnabled();const start=page.waitForResponse(r=>r.url().endsWith('/api/v1/runs')&&r.request().method()==='POST');await button('运行').click();assert.equal((await start).status(),200);await openResults(page);await expect(page.locator('.workbench-output summary').first()).toContainText('完整证据已保存');await expect(button('评测本次结果')).toBeEnabled();
      const wire=await(await page.request.get(origin+'/fixture-requests')).json();assert(wire.some(r=>r.body?.max_tokens===8192));evidence.actions.push({label:'repaired-new-run-8192',wire});
    }
    await openResults(page);await button('恢复最后通过版').click();await button('确认恢复通过版').click();await saved();await expect.poll(async()=>(await draft(v.levelId)).graph.nodes.filter(n=>n.kind===kind).length).toBe(2);await expect(button('运行')).toBeDisabled();
    assert.deepEqual((await draft(v.levelId)).graph,v.completion.completion.method.canonicalSolution);evidence.actions.push({label:'explicit-restore-retains-duplicates',level:v.levelId,draft:await draft(v.levelId)});
  }
  // Final-drop race in the real renderer: keyboard insertion wins while a pointer preview is active.
  if(process.env.SINGLETON_BROWSER_MODE === 'commands') await reload('build-loop');
  await openResults(page);await button('重新搭建 · 清空图').click();await button('确认清空图').click();await saved();const originalBindings=(await draft('build-loop')).graph.bindings;
  for(const kind of ['input.current','input.history','tools.define','output']){
    const add=page.locator(`[data-add="${kind}"]`);await expect(add).toBeEnabled();await add.scrollIntoViewIfNeeded();const a=await add.boundingBox(),s=await page.locator('.canvas-surface').boundingBox();
    await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();await page.mouse.move(s.x+s.width/2,s.y+s.height/2,{steps:8});await expect(page.locator('[data-preview-kind]')).toBeVisible();await add.focus();await page.keyboard.press('Enter');await page.mouse.up();await expect(page.locator('[data-preview-kind]')).toHaveCount(0);await saved();
    let d=await draft('build-loop');assert.equal(d.graph.nodes.filter(n=>n.kind===kind).length,1);assert.equal(Object.keys(d.editorState.positions).length,d.graph.nodes.length);assert.deepEqual(d.graph.bindings,originalBindings);await expect(add).toBeDisabled();await selectNode(d.graph.nodes.find(n=>n.kind===kind).id);await expect(button('复制所选组件')).toBeDisabled();
    evidence.actions.push({label:'pointer-drop-keyboard-race',kind,draft:d});await button('删除所选').click();await expect(add).toBeEnabled();await add.click();await saved();d=await draft('build-loop');assert.equal(d.graph.nodes.filter(n=>n.kind===kind).length,1);
  }
  for(const kind of ['system.prompt','messages.build','llm.call','tools.execute','history.loop','branch.tools','messages.appendToolResults']){const add=page.locator(`[data-add="${kind}"]`);await add.click();await expect(button('复制所选组件')).toBeEnabled();await button('复制所选组件').click();await saved();const d=await draft('build-loop');assert.equal(d.graph.nodes.filter(n=>n.kind===kind).length,2);if(kind==='llm.call')assert.equal(new Set(d.graph.nodes.filter(n=>n.kind===kind).map(n=>n.config.bindingId)).size,2);}
  evidence.actions.push({label:'seven-repeatable-kinds',draft:await draft('build-loop')});await capture('all-four-singleton-seven-repeatable');
  assert.deepEqual(evidence.external,[]);assert.deepEqual(evidence.errors,[]);evidence.counts=await(await page.request.get(origin+'/fixture-counts')).json();evidence.status='passed';console.log(JSON.stringify({status:'passed',actions:evidence.actions.length,counts:evidence.counts}));
}catch(error){evidence.status='failed';evidence.failure=String(error);evidence.visibleText=await page.locator('body').innerText();await capture('failure');console.error(error);process.exitCode=1;}
finally{evidence.finishedAt=new Date().toISOString();await writeFile(join(root,'browser-evidence.json'),JSON.stringify(evidence,null,2));await context.close();await browser.close();}
