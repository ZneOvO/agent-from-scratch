// Planning-only visual inspection. Does not connect to the learning application.
const { chromium } = require('C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/first-four-canvas-g01/node_modules/@playwright/test');
const fs = require('node:fs');
const vm = require('node:vm');
const base='C:/Users/23985/.codex/visualizations/2026/11/01/01a19570-11f6-75b0-a93a-d3e4cf93a110/';
const fragment=fs.readFileSync(base+'agent-workshop-directions.html','utf8');
for(const script of fragment.matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(script[1]);
(async()=>{
  const browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:1060,height:1200},deviceScaleFactor:1});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto('file:///'+base+'agent-workshop-preview.html');
  await page.waitForTimeout(1500);
  const frame=page.frames().find(f=>f!==page.mainFrame());
  if(!frame)throw Error('Preview iframe missing');
  await frame.locator('.al-workshop .al-module').first().waitFor();
  await page.screenshot({path:base+'workshop-preview.png',fullPage:true});
  const report={errors,variants:{}};
  for(const design of ['workshop','circuit','mission']){
    await frame.evaluate(design=>{document.querySelectorAll('.al-design').forEach(x=>x.hidden=x.dataset.design!==design);},design);
    await page.waitForTimeout(400);
    const root=frame.locator('.al-'+design);
    report.variants[design]={nodes:await root.locator('.al-module').count(),edges:await root.locator('.al-wire-hit').count(),ports:await root.locator('.al-port').count()};
    await root.locator('[data-layer="control"]').first().click();
    report.variants[design].controlSelected=await root.locator('[data-layer="control"]').first().getAttribute('aria-pressed');
    await root.locator('[data-layer="data"]').first().click();
    await page.screenshot({path:base+design+'-preview.png',fullPage:true});
  }
  if(process.argv.includes('--visual-only')){console.log(JSON.stringify(report,null,2));await browser.close();return;}
  await frame.evaluate(()=>document.querySelectorAll('.al-design').forEach(x=>x.hidden=x.dataset.design!=='workshop'));
  await page.waitForTimeout(200);
  const root=frame.locator('.al-workshop');
  await root.locator('.al-module[data-node="llm"] .al-module-face').click();
  report.selection=await root.locator('.al-result-copy strong').textContent();
  await root.locator('.al-focus-reset').click();
  const movable=root.locator('.al-module[data-node="compose"]');
  const before=await movable.getAttribute('style');
  const box=await movable.locator('.al-module-face').boundingBox();
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width/2+25,box.y+box.height/2+20,{steps:4});await page.mouse.up();
  report.dragMoved=before!==await movable.getAttribute('style');
  await root.locator('.al-undo').click();
  report.undoAvailable=await root.locator('.al-undo').isDisabled();
  await root.locator('.al-port[data-node="llm"][data-port="text"]').click();
  await root.locator('.al-port[data-node="tool"][data-port="request"]').click();
  report.typeRejection=await root.locator('.al-notice').textContent();
  await root.locator('.al-port[data-node="user"][data-port="text"]').click();
  await root.locator('.al-port[data-node="output"][data-port="text"]').click();
  report.validConnection=await root.locator('.al-notice').textContent();
  await root.locator('.al-undo').click();
  await root.locator('.al-run').first().click();
  await page.waitForTimeout(7000);
  await root.locator('.al-evaluate').first().click();
  report.assessment=await root.locator('.al-result-copy strong').textContent();
  await page.setViewportSize({width:390,height:1100});await page.waitForTimeout(500);
  report.narrowOverflow=await frame.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth);
  await page.screenshot({path:base+'workshop-narrow-preview.png',fullPage:true});
  fs.writeFileSync(base+'preview-check.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
  await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
