/* global indexedDB, localStorage */
import { chromium,expect } from '@playwright/test';import {writeFile}from'node:fs/promises';
process.env.TEMP = 'D:/CodexTaskData/canvas-onboarding-refinement/n03/tmp'; process.env.TMP = process.env.TEMP;
const browser=await chromium.launch({headless:true}),context=await browser.newContext({viewport:{width:1440,height:810}}),page=await context.newPage();
page.on('pageerror',e=>console.log('pageerror',String(e)));
await page.goto('http://127.0.0.1:5183/');await expect(page.getByRole('heading',{name:'接通模型',exact:true})).toBeVisible({timeout:60000});
const baseline=await(await page.request.get('http://127.0.0.1:3193/fixture-baseline')).json();
await page.evaluate(b=>new Promise((resolve,reject)=>{const r=indexedDB.open('agent-learning-workbench-v2',1);r.onupgradeneeded=()=>r.result.createObjectStore('drafts');r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,tx=db.transaction('drafts','readwrite');for(const [level,draft]of Object.entries(b.drafts))tx.objectStore('drafts').put(draft,`${b.workspaceId}/${level}`);tx.oncomplete=()=>{db.close();localStorage.setItem('agent-learning-selected-level',b.level);resolve();};};}),{...baseline,level:process.argv[2]??'connect-model'});
await page.reload();await page.waitForTimeout(1500);
await page.screenshot({path:'docs/work-products/canvas-onboarding-refinement/n03/probe-ui.png'});await writeFile('docs/work-products/canvas-onboarding-refinement/n03/probe-ui.txt',await page.locator('body').innerText());
console.log((await page.locator('body').innerText()).slice(-10000));await browser.close();
