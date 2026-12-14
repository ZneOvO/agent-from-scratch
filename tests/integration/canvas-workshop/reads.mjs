import { readTutorial } from '../canvas-onboarding-gate/read-tutorial.mjs';
/* global fetch, indexedDB, localStorage */
import { chromium,expect } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { resolve,join } from 'node:path';
const out=resolve(process.env.CANVAS_WORKSHOP_EVIDENCE ?? 'docs/work-products/canvas-onboarding-refinement/n04/workshop');
const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:1440,height:900}});
const button=name=>page.getByRole('button',{name,exact:true});
const get=path=>page.evaluate(async path=>(await fetch(path)).json(),path);
try {
  await page.goto('http://127.0.0.1:3199/');await readTutorial(page,'connect-model');await expect(page.getByRole('heading',{name:'接通模型',exact:true})).toBeVisible();const baseline=await get('/fixture-baseline'),before=await get('/fixture-counts');
  await page.evaluate(b=>new Promise((resolve,reject)=>{const r=indexedDB.open('agent-learning-workbench-v2',1);r.onupgradeneeded=()=>r.result.createObjectStore('drafts');r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,tx=db.transaction('drafts','readwrite');for(const [level,draft] of Object.entries(b.drafts))tx.objectStore('drafts').put(draft,`${b.workspaceId}/${level}`);tx.oncomplete=()=>{db.close();localStorage.setItem('agent-learning-selected-level','connect-model');resolve();};};}),baseline);
  await page.reload();await expect(button('评测本次结果')).toBeEnabled();await button('全图概览').click();await page.locator('.workbench-output>details>summary').click();await expect(page.locator('.workbench-output')).toContainText('Fixture complete answer.');await page.screenshot({path:join(out,'l1-actual-output-1440x900.png')});
  await page.locator('.workbench-output>details>summary').click();await button('打开目录').click();await page.locator('nav').getByRole('button').filter({hasText:'调用工具'}).click();await readTutorial(page,'call-tools');await expect(page.getByRole('heading',{name:'调用工具',exact:true})).toBeVisible();await expect(button('评测本次结果')).toBeEnabled();await page.locator('[data-settings=tools]>summary').click();await page.screenshot({path:join(out,'l3-tool-declaration-1440x900.png')});await page.locator('[data-settings=tools]>summary').click();
  await page.locator('.react-flow__node[data-id="tool"]').press('Enter');await page.getByRole('tab',{name:'本轮详情',exact:true}).click();await expect(page.locator('.detail-io-grid')).toHaveCount(1);await page.screenshot({path:join(out,'l3-tool-result-1440x900.png')});await button('关闭组件详情').click();
  await button('打开目录').click();await page.locator('nav').getByRole('button').filter({hasText:'构建循环'}).click();await readTutorial(page,'build-loop');await expect(page.getByRole('heading',{name:'搭出循环',exact:true})).toBeVisible();await button('全图概览').click();await page.locator('[data-node-id="call"] header').click();await expect(page.locator('.react-flow__node[data-id="call"]')).toHaveClass(/selected/);await page.screenshot({path:join(out,'l4-selected-model-1440x900.png')});expect(await get('/fixture-counts')).toEqual(before);
  await writeFile(join(out,'reads-verification.json'),JSON.stringify({countsBefore:before,countsAfter:await get('/fixture-counts'),checks:['L1 complete actual output','L3 current shared declaration and genuine tool I/O','L4 selected-model related lines','reading does not call model or tools']},null,2));
}finally{await browser.close();}
