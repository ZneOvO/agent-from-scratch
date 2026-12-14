/* global window */
import { Buffer } from 'node:buffer';
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
const base = process.env.TUTORIAL_BASE_URL ?? 'http://127.0.0.1:5192';
const output = process.argv[2]; assert(output, 'An isolated evidence directory is required');
await mkdir(output, { recursive: true });
const profile = `${output}/profile-${randomUUID()}`;
const catalog = JSON.parse(await readFile('apps/web/src/tutorials/catalog/tutorials.json', 'utf8'));
const result = { surface: 'Headless Chromium production TutorialGate and catalog; not native WebView2', profile, pagesRead: [], levels: [], external: [], api: [], errors: [] };
let context, page;
async function launch() {
 context = await chromium.launchPersistentContext(profile, { headless: true, viewport: { width: 1366, height: 768 }, reducedMotion: 'no-preference' });
 await context.route('**/*', route => { const url = new URL(route.request().url()); if (!['localhost','127.0.0.1'].includes(url.hostname)) { result.external.push(url.href); return route.abort(); } if (url.pathname.startsWith('/api/')) result.api.push(url.href); return route.continue(); });
 page = context.pages()[0] ?? await context.newPage(); page.on('pageerror', error => result.errors.push(error.stack));
}
const url = level => `${base}/src/tutorials/catalog/reading.html?level=${level}&workspace=workshop-polish-reading`;
const snapshot = () => page.evaluate(() => window.readingHarness.snapshot());
const displayed = id => expect(page.locator('.tutorial-page')).toHaveAttribute('data-page-id', id);
const openMore = () => page.getByRole('button', { name: '更多教学', exact: true }).click();
const close = () => page.getByRole('button', { name: /关闭教学/ }).click();
try {
 await launch();
 for (const tutorial of catalog) {
  await page.goto(`${url(tutorial.levelId)}&legacy&hidden${tutorial.levelId === 'session-control' ? '&defer' : ''}`);
  await expect(page.locator('.tutorial-entry')).toHaveAttribute('data-ready','true');
  const business = await page.evaluate(() => window.readingHarness.businessIdentity());
  if (tutorial.levelId === 'session-control') {
   await expect(page.locator('.tutorial-entry')).toHaveAttribute('data-ready','true');
   await expect(page.getByRole('dialog')).toHaveCount(0);
   await page.evaluate(() => window.readingHarness.defer(false));
  }
  await displayed(tutorial.intro[0].id); await page.waitForTimeout(120);
  assert.deepEqual((await snapshot()).progress.visitedPageIds, []);
  const legacy = await page.evaluate(() => window.readingHarness.legacy());
  await page.evaluate(() => window.readingHarness.visible(true));
  for (const [index, slide] of tutorial.intro.entries()) {
   await displayed(slide.id);
   await expect.poll(async () => (await snapshot()).progress.visitedPageIds).toContain(slide.id);
   result.pagesRead.push({ levelId: tutorial.levelId, pageId: slide.id });
   assert.equal((await snapshot()).progress.completedAt, null);
   if (index === 1) {
    await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('button', { name: '目录进入本关' }).click(); await displayed(slide.id);
    await expect(page.locator('.tutorial-entry')).toHaveAttribute('data-persistence','saved');
    await page.goto(url(tutorial.levelId)); await displayed(slide.id);
   }
   if (index === tutorial.intro.length - 1) {
    await page.keyboard.press('Escape'); await page.getByRole('button', { name: '目录进入本关' }).click(); await displayed(slide.id);
    assert.equal((await snapshot()).progress.completedAt, null);
   }
   await page.locator('.tutorial-forward button').click();
  }
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.tutorial-entry')).toHaveAttribute('data-persistence','saved');
  const completed = (await snapshot()).progress;
  assert.deepEqual(completed.visitedPageIds,tutorial.intro.map(slide=>slide.id)); assert(completed.completedAt);
  for (const topic of tutorial.topics) {
   await page.evaluate(id => window.readingHarness.help(id), topic.id); await displayed(topic.slides[0].id);
   if (topic.slides.length > 1) { await page.locator('.tutorial-forward button').click(); await displayed(topic.slides[1].id); }
   await close();
  }
  await openMore(); await displayed(tutorial.topics[0].slides[0].id);
  await page.locator('.tutorial-dots button').last().click();
  await page.getByRole('button', { name: '完成阅读' }).click();
  await openMore(); await displayed(tutorial.topics[0].slides[0].id); await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '重看入场教学' }).click(); await displayed(tutorial.intro[0].id);
  await page.locator('.tutorial-dots button').last().click(); await page.getByRole('button', { name: '返回工作台' }).click();
  await page.getByRole('button', { name: '重看入场教学' }).click(); await displayed(tutorial.intro[0].id); await close();
  const after=(await snapshot()).progress;
  assert.deepEqual(after.visitedPageIds,completed.visitedPageIds); assert.equal(after.completedAt,completed.completedAt);
  assert.deepEqual(await page.evaluate(()=>window.readingHarness.legacy()),legacy);
  assert.deepEqual(await page.evaluate(()=>window.readingHarness.businessIdentity()),business);
  result.levels.push({ levelId:tutorial.levelId,introRevision:tutorial.introRevision,completedAt:after.completedAt,visitedPageIds:after.visitedPageIds,topics:tutorial.topics.length,businessIdentity:business,legacyUnchanged:true });
  console.log(`Read ${tutorial.intro.length} real pages and checked all ${tutorial.topics.length} topic entry points: ${tutorial.levelId}`);
 }
 // Real non-first recording via More -> topic homepage -> Next, after an actual browser-process restart.
 await context.close(); await launch(); await page.goto(url('connect-model'));
 const cdp=await context.newCDPSession(page);
 async function raw(expression) { const response=await cdp.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:false}); assert(!response.exceptionDetails,JSON.stringify(response.exceptionDetails)); return response.result.value; }
 async function until(expression,predicate) { const deadline=Date.now()+8000; do { const value=await raw(expression); if(predicate(value))return value; await new Promise(resolve=>setTimeout(resolve,70)); } while(Date.now()<deadline); throw Error(`Timed out: ${expression}`); }
 await until('!!window.readingHarness?.snapshot()',Boolean);
 const activation='({hasBeenActive:navigator.userActivation.hasBeenActive,isActive:navigator.userActivation.isActive})';
 const before=await raw(activation); assert.deepEqual(before,{hasBeenActive:false,isActive:false});
 await raw("[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='更多教学').click()");
 await until("document.querySelector('.tutorial-page')?.dataset.pageId",v=>v===catalog[0].topics[0].slides[0].id);
 const topic=catalog[0].topics.find(topic=>topic.slides.some(slide=>slide.id==='l1-connection-reuse'));
 await raw(`document.querySelectorAll('.tutorial-topics button')[${catalog[0].topics.indexOf(topic)}].click()`);
 await until("document.querySelector('.tutorial-page')?.dataset.pageId",v=>v===topic.slides[0].id);
 for(let i=0;i<topic.slides.findIndex(slide=>slide.id==='l1-connection-reuse');i++) {
  await raw("document.querySelector('.tutorial-forward button').click()");
  await until("document.querySelector('.tutorial-page')?.dataset.pageId",v=>v===topic.slides[i+1].id);
 }
 const sample="(()=>{const v=document.querySelector('video');return v?{time:v.currentTime,paused:v.paused,muted:v.muted,volume:v.volume,width:v.videoWidth,height:v.videoHeight}:null})()";
 const first=await until(sample,v=>v&&!v.paused&&v.time>.1); await new Promise(resolve=>setTimeout(resolve,650)); const second=await raw(sample);
 assert(second.time>first.time+.3 && second.muted && second.volume===0);
 const after=await raw(activation); assert.deepEqual(after,before);
 const image=await cdp.send('Page.captureScreenshot',{format:'png'}); await writeFile(`${output}/cold-nonfirst-natural.png`,Buffer.from(image.data,'base64'));
 result.nonFirstCold={pageId:'l1-connection-reuse',first,second,before,after,forcedPlayOrSeek:false,entry:'actual More/topic/Next DOM controls, Runtime.evaluate userGesture:false; fresh browser process and persisted completed progress'};
 assert.equal(result.pagesRead.length,26); assert.equal(result.levels.reduce((n,level)=>n+level.topics,0),22);
 assert.deepEqual(result.external,[]);assert.deepEqual(result.api,[]);assert.deepEqual(result.errors,[]);
 result.status='pass';
} catch(error) {result.status='fail';result.failure=error.stack;process.exitCode=1;await page?.screenshot({path:`${output}/failure.png`}).catch(()=>{});}
finally {await context?.close();await writeFile(`${output}/reading-results.json`,JSON.stringify(result,null,2));console.log(JSON.stringify({status:result.status,pagesRead:result.pagesRead.length,levels:result.levels.length,nonFirstCold:result.nonFirstCold,failure:result.failure},null,2));}
