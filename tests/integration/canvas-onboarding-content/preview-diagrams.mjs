/* global document */
import { chromium } from '@playwright/test';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
process.env.TEMP = 'D:/CodexTaskData/canvas-onboarding-refinement/n03/tmp'; process.env.TMP = process.env.TEMP;
const out=resolve('docs/work-products/canvas-onboarding-refinement/n03/diagrams');await mkdir(out,{recursive:true});
const map=JSON.parse(await readFile('docs/work-products/canvas-onboarding-refinement/n03/page-media-map.json','utf8'));
const browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:960,height:540}}),metrics=[];
for(const item of map.pages.filter(p=>p.kind!=='video')){
 const src=await readFile(`apps/web/public/tutorials/diagrams/${item.pageId}-poster.svg`,'utf8');
 await page.setContent(`<style>html,body{margin:0}</style>${src}`);await page.evaluate(()=>document.fonts.ready);
 metrics.push({id:item.pageId,texts:await page.locator('text').evaluateAll(els=>els.map(e=>{const b=e.getBBox();return{text:e.textContent,x:b.x,y:b.y,width:b.width,height:b.height,out:b.x<0||b.x+b.width>960||b.y<0||b.y+b.height>540};}))});
 await page.screenshot({path:`${out}/${item.pageId}.png`});
}
await writeFile(`${out}/bounds.json`,JSON.stringify(metrics,null,2));console.log({pages:metrics.length,outside:metrics.flatMap(m=>m.texts.filter(t=>t.out).map(t=>({id:m.id,...t})))});await browser.close();
