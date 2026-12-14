/* global window, crypto, indexedDB, fetch */
import { spawn, execFileSync } from 'node:child_process';
import { Buffer } from 'node:buffer';
import { readFile, writeFile, cp, readdir, realpath } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
const root=process.cwd(), output=join(root,'docs/work-products/first-four-canvas-experience/g01');
const bundles=process.argv.slice(2,4).map(p=>resolve(p));
const ledger='C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/docs/execution/first-four-canvas-experience/real-call-ledger.jsonl';
const python='C:/Users/23985/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe';
const profile='g01-'+randomUUID().slice(0,8), data=join(process.env.LOCALAPPDATA,'AgentLearningDesktop/tests',profile);
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const report={profile,bundles,checks:[],identities:[],dimensions:[],processes:[],realCourse:'blocked: no uniquely identified official DeepSeek credential',runs:0};
let child,browser,page;
async function until(check){for(let i=0;i<240;i++){const value=await check();if(value)return value;await pause(250);}throw Error('Native condition timeout');}
const count=async()=>{const lines=(await readFile(ledger,'utf8')).trim().split('\n').filter(Boolean).map(JSON.parse);return lines.filter(x=>x.event==='reserve').at(-1)?.usage??{model:0,webpage:0,dns:0};};
const bridge=(method,payload={})=>page.evaluate(({method,payload})=>new Promise((resolve,reject)=>{const id=crypto.randomUUID().replaceAll('-','');const listener=e=>{if(e.data.id!==id)return;window.chrome.webview.removeEventListener('message',listener);if(e.data.ok)resolve(e.data.value);else reject(Error('Native bridge failed'));};window.chrome.webview.addEventListener('message',listener);window.chrome.webview.postMessage({v:1,id,method,payload});}),{method,payload});
const button=name=>page.getByRole('button',{name,exact:true});
async function capture(name){assert.equal(await page.getByLabel('API key',{exact:true}).inputValue(),'');const value=await bridge('test.capture');await cp(value.path,join(output,name+'.png'));}
async function launch(bundle){
 const portServer=createServer();await new Promise(r=>portServer.listen(0,'127.0.0.1',r));const port=portServer.address().port;await new Promise(r=>portServer.close(r));
 // The target GUI is visible only on the already-isolated non-input desktop.
 // Helper processes remain hidden; no global desktop/focus/input API is used.
 child=spawn(join(bundle,'Agent学习.exe'),[`--desktop-test=${profile}`,`--test-cdp=${port}`],{cwd:bundle,windowsHide:false,stdio:'ignore',env:{...process.env,PATH:join(process.env.SystemRoot,'System32'),AGENT_LEARNING_REAL_CALL_LEDGER:ledger}});
 await until(async()=>{try{return(await fetch(`http://127.0.0.1:${port}/json/version`)).ok;}catch{return false;}});
 browser=await chromium.connectOverCDP(`http://127.0.0.1:${port}`);page=browser.contexts()[0].pages()[0];page.setDefaultTimeout(20000);
 await page.getByRole('heading',{name:'接通模型',exact:true}).waitFor();report.identities.push(await bridge('hello'));
 const workspace=await page.evaluate(()=>fetch('/api/v1/canvas/workspace').then(r=>r.json()));assert.equal(workspace.origin,'real');report.workspace=workspace;
 report.dpi=JSON.parse(execFileSync(python,[join(root,'scripts/g01-dpi.py'),String(child.pid)],{windowsHide:true,encoding:'utf8'}));assert(report.dpi.windows.some(w=>w.visible));
 const events=(await readFile(join(data,'native-events.jsonl'),'utf8')).trim().split('\n').map(JSON.parse);const ready=events.filter(x=>x.type==='ready').at(-1);report.processes.push({bundle,pid:child.pid,ready});
 const powershell=join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe');
 const inventory=JSON.parse(execFileSync(powershell,['-NoProfile','-NonInteractive','-Command',`[Console]::OutputEncoding=New-Object System.Text.UTF8Encoding; $all=@(Get-CimInstance Win32_Process); $owned=@(${child.pid}); do { $found=@($all | Where-Object { $_.ParentProcessId -in $owned -and $_.ProcessId -notin $owned } | Select-Object -ExpandProperty ProcessId); $owned += $found } while($found.Count); @($all | Where-Object { $_.ProcessId -in $owned } | ForEach-Object { $path=$_.ExecutablePath; if(-not $path){$path=(Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue).Path}; [pscustomobject]@{ProcessId=$_.ProcessId;ParentProcessId=$_.ParentProcessId;ExecutablePath=$path} }) | ConvertTo-Json -Compress`],{windowsHide:true,encoding:'utf8'}));
 for(const item of (Array.isArray(inventory)?inventory:[inventory]))if(item.ExecutablePath)item.CanonicalPath=await realpath(item.ExecutablePath);
 const canonicalBundle=await realpath(bundle);report.processes.at(-1).canonicalBundle=canonicalBundle;report.processes.at(-1).inventory=inventory;
 assert((Array.isArray(inventory)?inventory:[inventory]).some(p=>p.CanonicalPath?.toLowerCase()===join(canonicalBundle,'runtime/node.exe').toLowerCase()));
 assert((Array.isArray(inventory)?inventory:[inventory]).some(p=>p.CanonicalPath?.toLowerCase()===join(canonicalBundle,'runtime/webview2/msedgewebview2.exe').toLowerCase()));
}
async function close(){await bridge('test.close');await until(()=>child.exitCode!==null);assert.equal(child.exitCode,0);await browser.close();browser=undefined;}
async function collapse(){for(const details of await page.locator('.workbench-controls>details[open]').all())await details.locator(':scope>summary').click();}
async function add(kind){await collapse();await page.locator(`[data-add="${kind}"]`).click();await button('适配画布').click();return page.locator(`[data-node-id^="${kind.replaceAll('.','-')}-"]`).last().getAttribute('data-node-id');}
async function wire(from,port,to,input){await button('适配画布').click();await button(`${from} 输出 ${port}`).focus();await page.keyboard.press('Enter');await button(`${to} 输入 ${input}`).focus();await page.keyboard.press('Enter');}
const drafts=()=>page.evaluate(()=>new Promise((resolve,reject)=>{const request=indexedDB.open('agent-learning-workbench-v2');request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result,rows=db.transaction('drafts').objectStore('drafts').getAll();rows.onsuccess=()=>{db.close();resolve(rows.result);};};}));
try{
 report.beforeUsage=await count();await launch(bundles[0]);assert.equal(await page.locator('.teaching-canvas [data-node-id]').count(),0);report.checks.push('production packaged empty first canvas');
 let settings=page.locator('.workbench-controls>details').filter({has:page.getByLabel('API key',{exact:true})});await settings.locator(':scope>summary').click();let remember=page.getByLabel('记住连接（仅此 Windows 用户，加密保存）',{exact:true});assert.equal(await remember.isChecked(),false);
 await remember.check();await page.getByLabel('API key',{exact:true}).fill('g01-dummy-remember-only-no-dispatch');await button('绑定当前会话').click();await page.getByText(/会话已绑定 · 代次/).waitFor();await expect(remember).toBeChecked();await collapse();
 const current=await add('input.current'),model=await add('llm.call'),result=await add('output');await wire(current,'text',model,'text');await wire(model,'text',result,'text');
 const node=page.locator(`.react-flow__node[data-id="${result}"]`);await node.focus();await page.keyboard.press('ArrowRight');await expect(page.locator('.workbench-progress small')).toHaveText('已保存');
 report.beforeDraft=await drafts();report.checks.push('shelf nodes and keyboard port connections; saved graph and layout');
 for(const [width,height] of [[1440,900],[1366,768]]){execFileSync(python,[join(root,'apps/web/src/editor/sharedcanvas/harness/resize-native.py'),String(child.pid),String(width),String(height)],{windowsHide:true});await button('适配画布').click();await pause(200);const dimensions=await page.evaluate(()=>({width:window.innerWidth,height:window.innerHeight,dpr:window.devicePixelRatio}));assert.equal(dimensions.width,width);assert.equal(dimensions.height,height);report.dimensions.push(dimensions);await capture(`final-package-${width}x${height}`);}
 const beforeSession=await page.evaluate(()=>fetch('/api/v1/session').then(r=>r.json()).then(x=>x.sessionId));await close();report.checks.push('production flush/drain orderly close, exit zero');
 const afterClose=await count();assert.deepEqual(afterClose,report.beforeUsage);await launch(bundles[1]); settings=page.locator('.workbench-controls>details').filter({has:page.getByLabel('API key',{exact:true})}); remember=page.getByLabel('记住连接（仅此 Windows 用户，加密保存）',{exact:true});
 await expect(page.locator('.teaching-canvas [data-node-id]')).toHaveCount(3);await settings.locator(':scope>summary').click();await page.getByText(/会话已绑定 · 代次/).waitFor();await expect(remember).toBeChecked();
 assert.deepEqual((await drafts())[0].graph,report.beforeDraft[0].graph);assert.deepEqual((await drafts())[0].editorState.positions,report.beforeDraft[0].editorState.positions);assert.equal(report.identities[0].workspaceId,report.identities[1].workspaceId);
 const afterSession=await page.evaluate(()=>fetch('/api/v1/session').then(r=>r.json()).then(x=>x.sessionId));assert.notEqual(beforeSession,afterSession);report.sessions={beforeSession,afterSession};await collapse();await capture('final-package-second-directory');report.checks.push('second full extraction restores same real-origin workspace, draft/layout and dummy DPAPI binding with zero dispatch');
 await close();report.afterUsage=await count();assert.deepEqual(report.afterUsage,report.beforeUsage);report.events=(await readFile(join(data,'native-events.jsonl'),'utf8')).trim().split('\n').map(JSON.parse);
 const connections=await readdir(join(data,'connections'));report.connections=connections;for(const name of connections){const bytes=await readFile(join(data,'connections',name));assert(!bytes.includes(Buffer.from('g01-dummy-remember-only-no-dispatch')));}
 report.exeSha256=createHash('sha256').update(await readFile(join(bundles[0],'Agent学习.exe'))).digest('hex');report.status='passed independent native gates; real course and actual 100/125 DPI blocked';
}catch(error){report.status='failed';report.error=String(error.stack??error).replaceAll('g01-dummy-remember-only-no-dispatch','[REDACTED]');if(page){await capture('native-failure').catch(()=>{});await writeFile(join(output,'native-failure-dom.txt'),await page.locator('body').innerText());}process.exitCode=1;
}finally{if(browser)await browser.close();if(child?.exitCode===null)child.kill();await writeFile(join(output,'native-verification.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,checks:report.checks,error:report.error,usage:report.afterUsage,profile}));}
