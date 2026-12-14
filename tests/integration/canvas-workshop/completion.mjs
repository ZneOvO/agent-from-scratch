/* global fetch, indexedDB, localStorage, document, innerWidth */
import { chromium,expect } from '@playwright/test';
import { mkdir,writeFile } from 'node:fs/promises';
import { resolve,join } from 'node:path';
const out=resolve('docs/work-products/canvas-visual-interaction-overhaul/n04/workshop');await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:1440,height:900}});
const get=path=>page.evaluate(async path=>{const r=await fetch(path);if(!r.ok)throw Error(`HTTP ${r.status}`);return r.json();},path);
const button=name=>page.getByRole('button',{name,exact:true});
try {
  await page.goto('http://127.0.0.1:3199/');await expect(page.getByRole('heading',{name:'接通模型',exact:true})).toBeVisible();const baseline=await get('/fixture-baseline');expect(baseline.snapshots).toHaveLength(8);
  await page.evaluate(b=>new Promise((resolve,reject)=>{const r=indexedDB.open('agent-learning-workbench-v2',1);r.onupgradeneeded=()=>r.result.createObjectStore('drafts');r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,tx=db.transaction('drafts','readwrite');for(const [level,draft] of Object.entries(b.drafts))tx.objectStore('drafts').put(draft,`${b.workspaceId}/${level}`);tx.oncomplete=()=>{db.close();localStorage.setItem('agent-learning-selected-level','build-loop');resolve();};};}),baseline);
  await page.reload();await expect(page.getByRole('heading',{name:'搭出循环',exact:true})).toBeVisible();await expect(page.locator('.workbench-progress strong')).toHaveText('此方法 1/2');
  await page.locator('[data-settings=connection]>summary').click();await page.getByLabel('API key',{exact:true}).fill('dummy-n04-completion-only');await button('绑定当前会话').click();await page.locator('[data-settings=connection]>summary').click();
  const started=page.waitForResponse(r=>r.url().endsWith('/api/v1/runs')&&r.request().method()==='POST');await button('运行').click();const id=(await (await started).json()).handle.runId;await expect(button('评测本次结果')).toBeEnabled();const before=await get('/fixture-counts');
  const evaluated=page.waitForResponse(r=>r.url().endsWith(`/runs/${id}/evaluate`));await button('评测本次结果').click();const result=await (await evaluated).json();expect(result.judgment.firstCompletion).toBe(true);expect(result.progress.passed).toBe(2);expect(await get('/fixture-counts')).toEqual(before);
  const dialog=page.locator('.workbench-result');await expect(dialog).toBeVisible();const geometry=[];
  for(const size of [{width:1440,height:900},{width:1366,height:768}]){await page.setViewportSize(size);await expect(dialog).toBeVisible();await expect(dialog.getByRole('button',{name:'进入下一关'})).toBeVisible();const box=await dialog.boundingBox();expect(box.y).toBeGreaterThanOrEqual(0);expect(box.y+box.height).toBeLessThanOrEqual(size.height);await page.screenshot({path:join(out,`completed-feedback-${size.width}x${size.height}.png`)});geometry.push({size,dialog:box,overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)});}
  await button('留在画布').click();await expect(page.locator('.workbench-progress')).toContainText('本关完成');const again=page.waitForResponse(r=>r.url().endsWith(`/runs/${id}/evaluate`));await button('评测本次结果').click();expect(await (await again).json()).toEqual(result);await expect(button('评测本次结果')).toBeEnabled();await expect(dialog).not.toBeVisible();expect(await get('/fixture-counts')).toEqual(before);
  await writeFile(join(out,'completion-verification.json'),JSON.stringify({geometry,runId:id,result,seedCounts:baseline.seedCounts,countsBeforeEvaluation:before,countsAfterReevaluation:await get('/fixture-counts'),idempotentNoSecondModal:true},null,2));
}finally{await browser.close();}
