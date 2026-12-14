/* global document, innerWidth, innerHeight, devicePixelRatio */
/* All screenshots below come from the single production TutorialPlayer and shipped catalog. */
import { chromium,expect } from '@playwright/test';
import { readFile,writeFile,mkdir } from 'node:fs/promises';
import { resolve,join } from 'node:path';
process.env.TEMP = 'D:/CodexTaskData/canvas-onboarding-refinement/n03/tmp'; process.env.TMP = process.env.TEMP;
const root=resolve('docs/work-products/canvas-onboarding-refinement/n03'),out=join(root,'rendered-pages');await mkdir(out,{recursive:true});
const catalog=JSON.parse(await readFile('apps/web/src/tutorials/catalog/tutorials.json','utf8'));
const browser=await chromium.launch({headless:true}),context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'}),page=await context.newPage(),errors=[],external=[],failed=[],pages=[];
await context.route('**/*',route=>{const url=new URL(route.request().url());if(!['127.0.0.1','localhost'].includes(url.hostname)){external.push(url.href);return route.abort();}return route.continue();});
page.on('pageerror',e=>errors.push(String(e)));page.on('response',r=>{if(r.status()>=400)failed.push({url:r.url(),status:r.status()});});
for(const level of catalog)for(const slide of [...level.intro,...level.topics.flatMap(t=>t.slides)]){
 await page.goto(`http://127.0.0.1:5183/tutorial-content.html?level=${level.levelId}&page=${slide.id}`);await expect(page.locator(`[data-page-id="${slide.id}"]`)).toBeVisible();await expect.poll(()=>page.locator('.tutorial-media-stage').evaluate(stage=>{const img=stage.querySelector('img'),v=stage.querySelector('video');return img?img.complete&&img.naturalWidth>0:!!v&&v.readyState>=2;})).toBe(true);
 if(slide.media.kind==='video')expect(await page.locator('video').evaluate(v=>v.paused&&v.currentTime===0)).toBe(true);
 await page.screenshot({path:join(out,`${slide.id}-1440.png`)});
 const metrics=await page.evaluate(()=>{const box=s=>{const b=document.querySelector(s).getBoundingClientRect();return{x:b.x,y:b.y,width:b.width,height:b.height,bottom:b.bottom,right:b.right};};return{viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},overflow:document.documentElement.scrollWidth>innerWidth,media:box('.tutorial-media-stage'),footer:box('.tutorial-footer'),body:box('.tutorial-explanation'),bodyText:document.querySelector('.tutorial-explanation').textContent};});
 expect(metrics.overflow).toBe(false);expect(metrics.footer.bottom).toBeLessThanOrEqual(900);expect(metrics.media.height).toBeGreaterThan(250);expect(metrics.bodyText).toBe(slide.body.join(''));
 pages.push({id:slide.id,levelId:level.levelId,kind:slide.media.kind,body:slide.body,...metrics});
}
const challenging=['l1-intro-components','l2-roles-wires','l4-round-three','l4-append-inputs','l5-deliver'];const sizes=[];
for(const size of[{width:1366,height:768},{width:900,height:650}]){await page.setViewportSize(size);for(const id of challenging){const level=catalog.find(l=>[...l.intro,...l.topics.flatMap(t=>t.slides)].some(s=>s.id===id));await page.goto(`http://127.0.0.1:5183/tutorial-content.html?level=${level.levelId}&page=${id}`);await expect(page.locator(`[data-page-id="${id}"]`)).toBeVisible();await page.locator('.tutorial-media-stage').evaluate(async stage=>{const img=stage.querySelector('img');if(img)await img.decode();});await page.screenshot({path:join(out,`${id}-${size.width}.png`)});const metric=await page.evaluate(()=>{const b=document.querySelector('.tutorial-footer').getBoundingClientRect(),buttons=[...document.querySelectorAll('.tutorial-footer button')].filter(b=>!b.disabled);return{footer:b.toJSON(),overflow:document.documentElement.scrollWidth>innerWidth,buttons:buttons.map(b=>b.getBoundingClientRect().toJSON())};});expect(metric.overflow).toBe(false);expect(metric.footer.bottom).toBeLessThanOrEqual(size.height);expect(metric.buttons.every(b=>b.y>=0&&b.bottom<=size.height)).toBe(true);sizes.push({id,size,...metric});}}
expect(errors).toEqual([]);expect(external).toEqual([]);expect(failed).toEqual([]);await writeFile(join(root,'page-render-verification.json'),JSON.stringify({pages,sizes,errors,external,failed,renderer:'Production TutorialPlayer, reduced-motion posters for reproducible contact sheets'},null,2));console.log(JSON.stringify({rendered:pages.length,sizeCases:sizes.length,errors,external,failed}));await browser.close();
