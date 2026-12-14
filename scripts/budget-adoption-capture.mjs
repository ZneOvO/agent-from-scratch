// Small visual follow-up after the accepted 22-action browser matrix.
/* global indexedDB */
import { chromium, expect } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { readTutorial } from '../tests/integration/canvas-onboarding-gate/read-tutorial.mjs';
const output=process.env.BUDGET_BROWSER_OUTPUT, baseline=process.env.BUDGET_BASELINE_FIXTURE;
if(!output||!baseline) throw Error('Explicit isolated fixture/output paths required');
await mkdir(output,{recursive:true});
const vector=JSON.parse(await readFile(join(baseline,'canvas-vectors.json'),'utf8'))[0];
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1440,height:900}}),page=await context.newPage();
await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
try{
  await page.goto('http://127.0.0.1:5291');await readTutorial(page,'connect-model');
  await page.evaluate(async vector=>{const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('agent-learning-workbench-v2',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});const key=`${vector.request.workspaceId}/connect-model`;const d=await new Promise((resolve,reject)=>{const r=db.transaction('drafts').objectStore('drafts').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});d.graph=vector.request.graph;d.editorState=vector.request.editorState;delete d.budgetPolicy;const tx=db.transaction('drafts','readwrite');tx.objectStore('drafts').put(d,key);await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});db.close();},vector);
  await page.reload();await expect(page.locator('.canvas-workbench')).toBeVisible();
  await page.locator('[data-node-id="call"] .canvas-node-inspect').focus();await page.keyboard.press('Enter');await page.locator('.detail-instance-options>summary').click();
  await page.getByRole('button',{name:'采用新默认值（8192）',exact:true}).click();await page.getByRole('button',{name:'应用配置',exact:true}).click();await expect(page.locator('.detail-footer')).toContainText('已应用当前配置');
  const adopt=await page.getByRole('button',{name:'采用新默认值（8192）',exact:true}).boundingBox(),capability=await page.locator('p').filter({hasText:/^请求能力/}).boundingBox();
  if(!adopt||!capability||capability.y<adopt.y+adopt.height)throw Error('Capability heading is not on a separate row');
  await page.screenshot({path:join(output,'adopted-8192-separated.png')});
  const result={status:'passed',headless:true,at:new Date().toISOString(),adopt,capability,fixtureCounts:await(await page.request.get('http://127.0.0.1:5291/fixture-counts')).json()};
  await writeFile(join(output,'capture.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{await context.close();await browser.close();}
