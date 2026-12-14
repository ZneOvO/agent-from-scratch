/* global indexedDB, localStorage, window */
import { chromium, expect } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { readTutorial } from '../tests/integration/canvas-onboarding-gate/read-tutorial.mjs';
import { canvasModelConnection } from '../tests/integration/canvas-workbench/component-connection.mjs';
const root=process.env.SINGLETON_LOCK_OUTPUT, baseline=process.env.SINGLETON_BROWSER_BASELINE;
if(!root || !baseline)throw Error('Isolated paths required');await mkdir(root,{recursive:true});
const v=JSON.parse(await readFile(join(baseline,'canvas-vectors.json'),'utf8'))[0], origin='http://127.0.0.1:5291',workspace=v.request.workspaceId;
const browser=await chromium.launch({headless:true}),context=await browser.newContext({viewport:{width:1008,height:661}}),page=await context.newPage();
const evidence={requests:[],external:[],actions:[],errors:[]};
await context.route('**/*',r=>{if(new URL(r.request().url()).hostname==='127.0.0.1')return r.continue();evidence.external.push(r.request().url());return r.abort();});
page.on('pageerror',e=>evidence.errors.push(e.message));page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/api/v1/'))evidence.requests.push({url:r.url(),body:r.postDataJSON()});});
const button=name=>page.getByRole('button',{name,exact:true}),capture=name=>page.screenshot({path:join(root,name+'.png')});
const draft=()=>page.evaluate(async workspace=>{const db=await new Promise(res=>{const r=indexedDB.open('agent-learning-workbench-v2',1);r.onsuccess=()=>res(r.result);});try{return await new Promise(res=>{const r=db.transaction('drafts').objectStore('drafts').get(`${workspace}/connect-model`);r.onsuccess=()=>res(r.result);});}finally{db.close();}},workspace);
try{
  await page.goto(origin);await readTutorial(page,'connect-model');await expect.poll(async()=>(await draft())?.outputBudgetMigration?.state).toBe('checked');
  const empty=await draft();await page.evaluate(async({empty,v,workspace})=>{const db=await new Promise(res=>{const r=indexedDB.open('agent-learning-workbench-v2',1);r.onsuccess=()=>res(r.result);});const d={...empty,graph:v.request.graph,editorState:v.request.editorState,caseId:v.request.target.caseId};d.graph.nodes=d.graph.nodes.filter(n=>n.id!=='legacy-current');delete d.outputBudgetMigration;delete d.budgetPolicy;delete d.editorState.positions['legacy-current'];const tx=db.transaction('drafts','readwrite');tx.objectStore('drafts').put(d,`${workspace}/connect-model`);await new Promise(res=>tx.oncomplete=res);db.close();localStorage.setItem('agent-learning-selected-level','connect-model');},{empty,v,workspace});
  await page.waitForTimeout(8000);await page.reload();await readTutorial(page,'connect-model');await expect.poll(async()=>(await draft())?.outputBudgetMigration?.state).toBe('upgraded');
  await canvasModelConnection(page,'call');await expect(button('运行')).toBeEnabled();await page.request.post(origin+'/fixture-hold');
  const start=page.waitForResponse(r=>r.url().endsWith('/api/v1/runs')&&r.request().method()==='POST');await button('运行').click();const response=await start;assert.equal(response.status(),200);const id=(await response.json()).handle.runId;
  await page.locator('.workbench-history>summary').click();const historical=page.locator('.workbench-history button');await expect(historical).toBeDisabled();await capture('active-run-blocks-history');evidence.actions.push({label:'actual-held-run-history-disabled',runId:id});
  await page.request.post(origin+'/fixture-release');await expect(page.locator('.workbench-output summary').first()).toContainText('完整证据已保存');await expect(historical).toBeEnabled();
  await button('重看入场教学').click();await expect(page.locator('dialog.tutorial-player')).toBeVisible();await expect(historical).toBeDisabled();await capture('tutorial-blocks-history');evidence.actions.push({label:'actual-tutorial-history-disabled'});await page.getByRole('button',{name:'关闭教学'}).click();await expect(historical).toBeEnabled();
  await page.locator('.workbench-history>summary').click();await page.locator('[data-locate-existing="current"]').click();await expect(page.locator('.workbench-progress small')).toHaveText('已保存');
  // Hold a real IndexedDB write transaction in this isolated profile. Product autosave must wait.
  await page.evaluate(async()=>{const db=await new Promise(res=>{const r=indexedDB.open('agent-learning-workbench-v2',1);r.onsuccess=()=>res(r.result);});window.singletonHold=true;const tx=db.transaction('drafts','readwrite'),store=tx.objectStore('drafts');const spin=()=>{const r=store.get('fixture-hold');r.onsuccess=()=>{if(window.singletonHold)spin();};};spin();tx.oncomplete=()=>db.close();});
  await page.locator('.react-flow__node[data-id="current"]').focus();await page.keyboard.press('ArrowRight');await expect(page.locator('.workbench-progress small')).toHaveText('保存中…');
  await page.locator('.workbench-history>summary').click();const calls=await(await page.request.get(origin+'/fixture-counts')).json(),requests=evidence.requests.length;
  const evaluated=page.waitForResponse(r=>r.url().endsWith(`/runs/${id}/evaluate`)&&r.request().method()==='POST');await historical.click();await page.waitForTimeout(350);assert.equal(evidence.requests.slice(requests).filter(r=>r.url.endsWith('/evaluate')).length,0);await capture('save-barrier-before-evaluation');
  await page.evaluate(()=>{window.singletonHold=false;});assert.equal((await evaluated).status(),200);await expect(page.locator('.workbench-progress small')).toHaveText('已保存');assert.deepEqual(await(await page.request.get(origin+'/fixture-counts')).json(),calls);
  assert.equal(evidence.requests.slice(requests).filter(r=>r.url.includes('/canvas/compile')).length,0);evidence.actions.push({label:'real-IDB-save-barrier',requests:evidence.requests.slice(requests),calls,draft:await draft()});
  await capture('history-after-flush');assert.deepEqual(evidence.external,[]);assert.deepEqual(evidence.errors,[]);evidence.status='passed';console.log(JSON.stringify({status:'passed',actions:evidence.actions.length,calls}));
}catch(error){evidence.status='failed';evidence.failure=String(error);evidence.visibleText=await page.locator('body').innerText();await capture('failure');console.error(error);process.exitCode=1;}
finally{await page.evaluate(()=>{window.singletonHold=false;}).catch(()=>{});await page.request.post(origin+'/fixture-release').catch(()=>{});await writeFile(join(root,'evidence.json'),JSON.stringify(evidence,null,2));await context.close();await browser.close();}
