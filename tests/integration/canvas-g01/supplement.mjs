/* global window, crypto, document, fetch, getComputedStyle */
import assert from 'node:assert/strict';
import { spawn,execFileSync } from 'node:child_process';
import { readFile,writeFile,mkdir,cp } from 'node:fs/promises';
import { resolve,join } from 'node:path';
import { createServer } from 'node:net';
import { chromium,expect } from '@playwright/test';
const root=process.cwd(),base=resolve('docs/work-products/canvas-visual-interaction-overhaul/g01'),prior=JSON.parse(await readFile(join(base,'native-latest.json'),'utf8')),out=join(base,'supplement');await mkdir(out,{recursive:true});
const socket=createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
// Visible GUI belongs solely to the already verified non-input desktop. Helpers stay hidden.
const child=spawn(join(prior.bundle,'Agent学习.exe'),[`--desktop-test=${prior.profile}`,`--test-cdp=${port}`],{cwd:prior.bundle,windowsHide:false,stdio:'ignore'});
const pause=ms=>new Promise(r=>setTimeout(r,ms));let browser,page;const results=[];
async function until(fn){for(let i=0;i<300;i++){const v=await fn();if(v)return v;await pause(200);}throw Error('supplement timeout');}
async function bridge(method){return page.evaluate(method=>new Promise((resolve,reject)=>{const id=crypto.randomUUID().replaceAll('-','');const on=e=>{if(e.data.id!==id)return;window.chrome.webview.removeEventListener('message',on);if(e.data.ok)resolve(e.data.value);else reject(Error('bridge'));};window.chrome.webview.addEventListener('message',on);window.chrome.webview.postMessage({v:1,id,method,payload:{}});}),method);}
const dpi=args=>JSON.parse(execFileSync(process.env.CANVAS_PYTHON,[join(root,'tests/integration/canvas-g01/dpi.py'),String(child.pid),...args],{windowsHide:true,encoding:'utf8'}));
async function capture(name){const image=await bridge('test.capture');await cp(image.path,join(out,`${name}.png`));return dpi(['--capture',join(out,`${name}-physical.png`)]);}
async function metrics(){return page.evaluate(()=>{const b=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom,right:r.right};};return {width:window.innerWidth,height:window.innerHeight,dpr:window.devicePixelRatio,overflow:document.documentElement.scrollWidth>window.innerWidth,heading:b('.workbench-heading'),surface:b('.canvas-surface'),dialog:b('.component-details'),footer:b('.detail-footer'),bodyFont:getComputedStyle(document.body).fontFamily};});}
try{
  await until(async()=>{try{return(await fetch(`http://127.0.0.1:${port}/json/version`)).ok;}catch{return false;}});browser=await chromium.connectOverCDP(`http://127.0.0.1:${port}`);page=browser.contexts()[0].pages()[0];page.setDefaultTimeout(15000);await page.locator('.canvas-workbench').waitFor();
  for(const size of [[1440,900],[1366,768]]){
    const requested=dpi([String(size[0]),String(size[1]),'--physical']);await pause(500);await page.getByRole('button',{name:'全图概览',exact:true}).click();await pause(350);const actual=await capture(`requested-physical-${size[0]}x${size[1]}`);const layout=await metrics();
    await page.locator('.react-flow__node[data-id="call"]').press('Enter');await page.getByRole('tab',{name:'本轮详情',exact:true}).click();const details=await metrics();await capture(`requested-physical-${size[0]}x${size[1]}-details`);await page.getByRole('button',{name:'关闭组件详情',exact:true}).click();results.push({requested,actual,layout,details});
  }
  dpi(['1440','900']);await pause(500);await page.getByRole('button',{name:'打开目录',exact:true}).click();await page.locator('#course-navigation button').filter({hasText:'05'}).click();await expect(page.locator('.session-workspace')).toBeVisible();await capture('l5-shared-native');
  const calls=await page.evaluate(async()=>(await fetch('/fixture-counts')).json());assert.deepEqual(calls,{model:0,tool:0,external:{model:0,webpage:0}});
  await bridge('test.close');await until(()=>child.exitCode!==null);assert.equal(child.exitCode,0);
  await writeFile(join(out,'report.json'),JSON.stringify({results,calls,profile:prior.profile,physicalTargetsAreDiagnostic:true,osScaleChanged:false,defaultDesktopUsed:false},null,2));console.log('PASS physical size diagnostics, native fifth-level shared appearance, zero-call reread');
}finally{if(browser)await browser.close();if(child.exitCode===null)child.kill();}
