const { chromium } = require('C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/node_modules/@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
(async()=>{
 const browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1060,height:1250}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('file:///'+path.join(__dirname,'workshop-runtime-polish-check.html').replaceAll('\\','/'));
 const frame=page.frames().find(f=>f!==page.mainFrame());
 const root=frame.locator('#workshop-runtime-polish');await root.waitFor();
 await page.waitForTimeout(250);
 await root.screenshot({path:path.join(__dirname,'workshop-polish-workbench.png')});
 const nodes=await frame.evaluate(()=>{const r=document.querySelector('.wp-stage').getBoundingClientRect();return [...document.querySelectorAll('[data-live-node]')].map(n=>{const b=n.getBoundingClientRect();return{id:n.dataset.liveNode,x:b.x-r.x,y:b.y-r.y,width:b.width,height:b.height,inside:b.right<=r.right&&b.bottom<=r.bottom&&b.x>=r.x&&b.y>=r.y}})});
 await frame.locator('[data-action="run"]').click();await page.waitForTimeout(1800);
 const animated=await frame.locator('.wp-node.running').count();
 await root.screenshot({path:path.join(__dirname,'workshop-polish-running.png')});
 await page.waitForTimeout(3400);
 const finished=await frame.locator('[data-run-status]').innerText();
 await root.screenshot({path:path.join(__dirname,'workshop-polish-completed.png')});
 await frame.locator('[data-action="evaluate"]').click();
 const evaluated=await frame.locator('.wp-evaluation').innerText();
 await frame.locator('[data-action="run"]').click();await page.waitForTimeout(1250);await frame.locator('[data-action="stop"]').click();
 const stopped=await frame.locator('[data-run-status]').innerText();
 await frame.locator('[data-view="gallery"]').click();
 await root.screenshot({path:path.join(__dirname,'workshop-polish-components.png')});
 const galleryCount=await frame.locator('.wp-gallery .wp-node').count();
 await frame.locator('[data-action="more"]').click();await frame.locator('[data-topic="1"]').click();
 await root.screenshot({path:path.join(__dirname,'workshop-polish-tutorial.png')});
 await frame.locator('[data-action="next"]').click();await frame.locator('[data-action="close-tutorial"]').click();await frame.locator('[data-action="more"]').click();
 const reopen={topic:await frame.locator('[data-topic].active').getAttribute('data-topic'),page:await frame.locator('[data-tutorial-step]').innerText()};
 await frame.locator('[data-action="close-tutorial"]').click();await frame.locator('[data-action="intro"]').click();await frame.locator('[data-action="next"]').click();await frame.locator('[data-action="close-tutorial"]').click();await frame.locator('[data-action="intro"]').click();
 const introReopen=await frame.locator('[data-tutorial-step]').innerText();
 const widths=[];
 for(const width of [1024,736,390,320]){
  await page.setViewportSize({width,height:1300});
  for(const view of ['workbench','gallery','tutorial']){
   if(view==='tutorial')await frame.locator('[data-action="more"]').click();else await frame.locator(`[data-view="${view}"]`).click();
   await page.waitForTimeout(100);
   widths.push(await frame.evaluate(view=>{const stage=document.querySelector('.wp-stage').getBoundingClientRect();const nodes=[...document.querySelectorAll('[data-live-node]')].map(n=>n.getBoundingClientRect());return {view,width:innerWidth,scroll:document.documentElement.scrollWidth,overflow:document.documentElement.scrollWidth>innerWidth+1,...(view==='workbench'?{nodesInside:nodes.every(n=>n.x>=stage.x&&n.y>=stage.y&&n.right<=stage.right&&n.bottom<=stage.bottom),nodesOverlap:nodes.some((a,i)=>nodes.some((b,j)=>i!==j&&a.x<b.right&&a.right>b.x&&a.y<b.bottom&&a.bottom>b.y))}:{})}},view));
  }
 }
 await browser.close();
 const result={errors,nodes,animated,finished,evaluated,stopped,galleryCount,reopen,introReopen,widths};
 fs.writeFileSync(path.join(__dirname,'workshop-polish-preview-check.json'),JSON.stringify(result,null,2));
 process.stdout.write(JSON.stringify(result,null,2));
})().catch(e=>{process.stderr.write(String(e));process.exitCode=1});
