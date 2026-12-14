/* global window, document, innerWidth, innerHeight, devicePixelRatio, performance, requestAnimationFrame */
import { createHash } from 'node:crypto';
import { chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolve, extname } from 'node:path';
const [label, sample, mode = 'minimal'] = process.argv.slice(2);
const root=resolve(process.env.N06_PERF_ROOT ?? 'docs/work-products/real-player-remediation-2026-10-11/n06/perf'), out=resolve(root,label);mkdirSync(out,{recursive:true});
const result={ label,sample,mode,startedAt:new Date().toISOString(),steps:[],errors:[],network:[],preparation:'sample decompression, fetch and JSON.parse before interaction; timings start from user action on saved delivery tab',sourceComponent:'apps/web/src/levels/session/SessionWorkspace.tsx summary=不可变交付快照与来源',shellDifference:'actual SessionWorkspace in production profiling build; no outer WorkspaceApp; read-only controller supplies exact saved SessionSubmissionResponse; all mutation/network methods throw' };
const output=resolve(out,`${sample}-${mode}.json`), save=()=>writeFileSync(output,JSON.stringify(result,null,2)); save();
const json=gunzipSync(readFileSync(resolve(root,`${sample}.json.gz`)));
const server=createServer((req,res)=>{const path=req.url.split('?')[0]; if(path==='/sample.json'){res.setHeader('content-type','application/json');res.end(json);return;} const file=resolve('test-results/n06-perf',label,'bundle',path==='/'?'index.html':path.slice(1));try{res.setHeader('content-type',({'.js':'text/javascript','.css':'text/css','.html':'text/html'})[extname(file)]??'application/octet-stream');res.end(readFileSync(file));}catch{res.statusCode=404;res.end();}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({channel:'msedge',headless:false});result.browser=browser.version();result.headed=true;
 const context=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1});const page=await context.newPage();
 page.on('pageerror',error=>{result.errors.push(error.message);save();}); page.on('request',request=>{if(!request.url().startsWith('http://127.0.0.1:'))result.network.push(request.url());});
 const cdp=await context.newCDPSession(page);await cdp.send('Performance.enable');
 await page.goto(`http://127.0.0.1:${server.address().port}`,{waitUntil:'load'});await page.waitForFunction(()=>window.__ready);await page.getByRole('tab',{name:'作品与交付',exact:true}).waitFor();
 result.environment=await page.evaluate(()=>({visibility:document.visibilityState,width:innerWidth,height:innerHeight,dpr:devicePixelRatio}));save();
 const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
 const action=async(name,selector)=>{const before=await metrics();const at=Date.now();result.steps.push({name,startedAt:new Date().toISOString()});save();const timing=await page.evaluate(async({selector,name})=>{const target=[...document.querySelectorAll(selector.tag)].find(el=>el.textContent===selector.text);if(!target)throw Error('Missing '+name);const start=performance.now();target.click();await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));return {duration:performance.now()-start,detailsOpen:document.querySelectorAll('details[open]').length,domElements:document.getElementsByTagName('*').length};},{selector,name}); const after=await metrics();Object.assign(result.steps.at(-1),timing,{wallMs:Date.now()-at,metricsBefore:before,metricsAfter:after});result.measurement=await page.evaluate(()=>window.__measurement);save();};
 await action('delivery-summary',{tag:'button',text:'作品与交付'});
 await action('cold-open',{tag:'summary',text:'不可变交付快照与来源'});
 if(mode==='capture-control'){const at=Date.now();result.capture={startedAt:new Date().toISOString()};save();await page.screenshot({path:resolve(out,`${sample}-control.png`),fullPage:false,timeout:8000});result.capture.screenshotMs=Date.now()-at;const domAt=Date.now();result.capture.domCharacters=await page.locator('body').evaluate(el=>el.outerHTML.length);result.capture.domReadMs=Date.now()-domAt;save();}
 await action('close',{tag:'summary',text:'不可变交付快照与来源'});
 await action('reopen',{tag:'summary',text:'不可变交付快照与来源'});
 await action('return-control',{tag:'button',text:'五轮教学'});
 if(mode==='integrity'){
  await action('inspect-again',{tag:'button',text:'作品与交付'});await action('inspect-open',{tag:'summary',text:'不可变交付快照与来源'});
  const inspector=page.getByRole('region',{name:'不可变交付快照原始 JSON',exact:true});
  await inspector.getByRole('button',{name:/^snapshot /}).click(); await inspector.getByRole('button',{name:'返回上一级',exact:true}).click();
  await page.evaluate(()=>{window.__measurement.eventLoopDelays=[];window.__measurement.longTasks=[];});
  await inspector.getByRole('button',{name:'下载完整 JSON',exact:true}).click();await inspector.getByRole('button',{name:'取消导出',exact:true}).click();await inspector.getByRole('status').filter({hasText:'已取消本地导出'}).waitFor();
  result.cancelConfirmed=true;const downloadPromise=page.waitForEvent('download');const exportAt=Date.now();await inspector.getByRole('button',{name:'下载完整 JSON',exact:true}).click();const download=await downloadPromise;const downloadPath=resolve(out,sample+'-download.json');await download.saveAs(downloadPath);const bytes=readFileSync(downloadPath);result.integrity={bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),expectedBytes:json.length,expectedSha256:createHash('sha256').update(json).digest('hex'),exact:bytes.equals(json),exportMs:Date.now()-exportAt};
  result.exportResponsiveness=await page.evaluate(()=>({longTasks:window.__measurement.longTasks,eventLoopDelays:window.__measurement.eventLoopDelays}));
  await page.screenshot({path:resolve(out,sample+'-inspector-1080p.png'),fullPage:false,timeout:8000});if(!result.integrity.exact)throw Error('Download source mismatch');
 }
 result.measurement=await page.evaluate(()=>window.__measurement);result.finishedAt=new Date().toISOString();result.measurementComplete=true;save();
}catch(error){result.errors.push(String(error));result.exit_code=1;save();throw error;}
finally{await browser?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));if(result.measurementComplete){result.exit_code=0;result.processFinishedAt=new Date().toISOString();save();}}
