import { readTutorial } from '../canvas-onboarding-gate/read-tutorial.mjs';
/* global indexedDB, fetch, document, localStorage, innerWidth, innerHeight, getComputedStyle */
import { chromium, expect } from '@playwright/test';
import { mkdtemp,mkdir,writeFile,rm } from 'node:fs/promises';
import { join,resolve } from 'node:path';
import { tmpdir } from 'node:os';
const out=resolve(process.env.CANVAS_WORKSHOP_EVIDENCE ?? 'docs/work-products/canvas-onboarding-refinement/n04/workshop');await mkdir(out,{recursive:true});
await rm(join(out,'verification.json'),{force:true});
const startedAt=Date.now();
const profile=await mkdtemp(join(tmpdir(),'canvas-workshop-browser-n04-'));
let context=await chromium.launchPersistentContext(profile,{headless:true,viewport:{width:1440,height:900}}),page=context.pages()[0];
const errors=[],checks=[],geometry=[];
const watch=()=>page.on('pageerror',error=>errors.push(String(error)));watch();
const button=name=>page.getByRole('button',{name,exact:true});
const get=path=>page.evaluate(async path=>{const r=await fetch(path);if(!r.ok)throw Error(`${path}: ${r.status}`);return r.json();},path);
const post=path=>page.evaluate(async path=>{const r=await fetch(path,{method:'POST'});if(!r.ok)throw Error(`${path}: ${r.status}`);return r.json();},path);
const counts=()=>get('/fixture-counts');
const stored=()=>page.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open('agent-learning-workbench-v2');r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,rows=db.transaction('drafts').objectStore('drafts').getAll();rows.onsuccess=()=>{db.close();resolve(rows.result);};};}));
const draft=async()=> (await stored()).find(d=>d.graph.nodes.some(n=>n.id==='history'));
const saved=()=>expect(page.locator('.workbench-progress small')).toHaveText('已保存');
const close=async()=>{if(await button('关闭组件详情').count())await button('关闭组件详情').click();for(const d of await page.locator('.workbench-controls>details[open],.workbench-output>details[open],.workbench-diagnostics[open]').all())await d.locator(':scope>summary').click();};
const inspect=async(id,tab='配置')=>{await close();await page.locator(`.react-flow__node[data-id="${id}"]`).press('Enter');await page.getByRole('tab',{name:tab,exact:true}).click();};
const shot=async(name,both=false)=>{for(const size of both?[{width:1440,height:900},{width:1366,height:768}]:[{width:1440,height:900}]){await page.setViewportSize(size);if(name.startsWith('l4-')){await button('全图概览').click();await expect.poll(()=>page.evaluate(()=>{const r=document.querySelector('.canvas-surface').getBoundingClientRect();return [...document.querySelectorAll('[data-node-id]')].every(n=>{const b=n.getBoundingClientRect();return b.left>=r.left&&b.right<=r.right&&b.top>=r.top&&b.bottom<=r.bottom;});})).toBe(true);}await page.screenshot({path:join(out,`${name}-${size.width}x${size.height}.png`)});const metrics=await page.evaluate(()=>{const box=selector=>{const e=document.querySelector(selector);if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom};};return {viewport:{width:innerWidth,height:innerHeight},overflow:document.documentElement.scrollWidth>innerWidth,canvas:box('.workbench-canvas'),surface:box('.canvas-surface'),nodeBounds:[...document.querySelectorAll('[data-node-id]')].map(n=>{const r=n.getBoundingClientRect();return {id:n.getAttribute('data-node-id'),x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom};}),heading:box('.workbench-heading'),dialog:box('.component-details'),footer:box('.detail-footer'),paper:getComputedStyle(document.querySelector('.canvas-workbench')).backgroundColor};});expect(metrics.overflow).toBe(false);expect(metrics.canvas.height).toBeGreaterThan(size.height*.52);expect(metrics.paper).toBe('rgb(255, 253, 248)');if(metrics.dialog){expect(metrics.dialog.y).toBeGreaterThanOrEqual(0);expect(metrics.dialog.bottom).toBeLessThanOrEqual(size.height);expect(metrics.footer.bottom).toBeLessThanOrEqual(size.height);}geometry.push({name,...metrics});}await page.setViewportSize({width:1440,height:900});};
const start=async(status='completed')=>{await close();const response=page.waitForResponse(r=>r.url().endsWith('/api/v1/runs')&&r.request().method()==='POST');await button('运行').click();const result=await response;expect(result.ok(),await result.text()).toBe(true);const id=(await result.json()).handle.runId;await expect.poll(async()=>(await get(`/api/v1/runs/${id}/evidence`)).run.status).toBe(status);await expect(page.locator('.workbench-output')).toContainText(id);await expect(page.locator('.workbench-output>details>summary')).toContainText('完整证据已保存');return get(`/api/v1/runs/${id}/evidence`);};
try {
  await page.goto('http://127.0.0.1:3199/');await readTutorial(page,'connect-model');await expect(page.getByRole('heading',{name:'接通模型',exact:true})).toBeVisible();
  const baseline=await get('/fixture-baseline');expect(baseline.snapshots).toHaveLength(9);
  // Import only a freshly generated, pinned pre-overhaul v2 store fixture. Scores came from service evaluation.
  await page.evaluate(b=>new Promise((resolve,reject)=>{const r=indexedDB.open('agent-learning-workbench-v2',1);r.onupgradeneeded=()=>r.result.createObjectStore('drafts');r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,tx=db.transaction('drafts','readwrite');for(const [level,draft] of Object.entries(b.drafts))tx.objectStore('drafts').put(draft,`${b.workspaceId}/${level}`);tx.oncomplete=()=>{db.close();localStorage.setItem('agent-learning-selected-level','build-loop');resolve();};};}),baseline);
  await page.reload();await readTutorial(page,'build-loop');await expect(page.getByRole('heading',{name:'搭出循环',exact:true})).toBeVisible();await saved();
  expect((await draft()).graph).toEqual(baseline.drafts['build-loop'].graph);
  expect((await draft()).editorState).toEqual(baseline.drafts['build-loop'].editorState);
  for(const item of baseline.snapshots){const current=await get(`/api/v1/runs/${item.run.run.runId}/evidence`);expect(current).toEqual(item.run);}
  for(const [level,old] of Object.entries(baseline.drafts)){const passed=await get(`/api/v1/canvas/levels/${level}/last-passed`);const original=baseline.snapshots.findLast(s=>s.run.run.levelId===level).result.completion;expect(passed.completion.method).toEqual(original.method);expect(passed.completion.editorState).toEqual(old.editorState);}
  checks.push('pinned legacy v2 drafts, nine durable historical Runs and four passed versions preserved after service reopen');
  await expect(button('评测本次结果')).toBeEnabled();const before=await counts();
  await button('重新搭建 · 清空图').click();await saved();await expect(page.locator('[data-node-id]')).toHaveCount(0);
  await page.locator('.workbench-output>details>summary').click();await button('阅读组件真实 I/O').click();await expect(page.locator('.component-details')).toContainText('旧记录 · 仅供阅读');await page.getByRole('tab',{name:'配置',exact:true}).click();await expect(page.locator('.component-details')).toContainText('此实例已从当前图移除');await expect(button('应用配置')).toBeDisabled();await close();await button('撤销').click();await saved();await expect(button('评测本次结果')).toBeEnabled();checks.push('cleared invalid graph can still read removed-instance frozen record without editable fabricated current configuration');
  await button('全图概览').click();await shot('l4-overview',true);
  await button('数据').click();await shot('l4-data');await button('执行').click();await shot('l4-control');await button('全部').click();
  await inspect('call');await expect(page.getByRole('checkbox',{name:/设为控制入口/})).toBeVisible();await shot('configuration',true);
  await page.getByLabel('显示名称',{exact:true}).fill('观察模型');await button('应用配置').click();await close();await saved();
  expect((await draft()).editorState.displayNames.call).toBe('观察模型');await expect(button('评测本次结果')).toBeEnabled();
  await button('撤销').click();await saved();expect((await draft()).editorState.displayNames.call).toBeUndefined();await button('重做').click();await saved();expect((await draft()).editorState.displayNames.call).toBe('观察模型');
  await inspect('call');await page.getByRole('spinbutton',{name:'单次输出 token 上限',exact:true}).fill('1024');await button('应用配置').click();await close();await saved();
  expect((await draft()).graph.nodes.find(n=>n.id==='call').config.maxOutputTokens).toBe(1024);await expect(button('评测本次结果')).toBeDisabled();
  await inspect('call','本轮详情');await expect(page.locator('.component-details')).toContainText('不同');await shot('frozen-after-config');
  await close();await button('撤销').click();await saved();expect((await draft()).graph.nodes.find(n=>n.id==='call').config.maxOutputTokens).toBe(2048);await expect(button('评测本次结果')).toBeEnabled();
  expect(await counts()).toEqual(before);checks.push('configuration and display name use one real canvas/store undo history; nonsemantic name preserves grading; frozen snapshot readable; zero calls');
  // Reconnect an actual edge carrying a manually edited route, then undo as one transaction.
  await button('适配画布').click();const edge=page.locator('.react-flow__edge[data-id="current-compose"]');await edge.press('Enter');
  await page.locator('[data-curve="current-compose"]').press('ArrowRight');await saved();const routed=await draft();expect(routed.editorState.edgeCurves['current-compose']).toHaveLength(1);
  await page.locator('[data-reconnect="current-compose:output"]').press('Enter');await button('system 输出 text').focus();await page.keyboard.press('Enter');await saved();
  expect((await draft()).graph.edges.find(e=>e.id==='current-compose').from.nodeId).toBe('system');expect((await draft()).editorState.edgeCurves['current-compose']).toBeUndefined();
  await button('撤销').click();await saved();expect((await draft()).graph).toEqual(routed.graph);expect((await draft()).editorState.edgeCurves).toEqual(routed.editorState.edgeCurves);
  await expect(button('评测本次结果')).toBeEnabled();checks.push('real reconnect clears obsolete route; one undo restores graph and route; layout preserves method eligibility');
  await page.locator('[data-settings=connection]>summary').click();await page.getByLabel('API key',{exact:true}).fill('dummy-n04-workshop-only');await button('绑定当前会话').click();await expect(button('运行')).toBeEnabled();await close();
  // A newly added same-kind node has no old activation. Invalid graph remains readable but preflight has no Run.
  await page.locator('[data-add="llm.call"]').click();const added=(await draft()).graph.nodes.find(n=>n.kind==='llm.call'&&n.id!=='call').id;
  await inspect(added,'本轮详情');await expect(page.locator('.component-details')).toContainText('该实例不在本次运行的图中');await close();
  const beforePreflight=await counts();await button('运行').click();await expect(page.locator('.workbench-status')).toContainText('未启动，未产生本轮证据');await expect(button('评测本次结果')).toBeDisabled();
  await expect(page.locator('.workbench-output')).not.toContainText(baseline.snapshots.at(-1).run.run.runId);
  await inspect('call','本轮详情');await expect(page.locator('.component-details')).toContainText('未启动，未产生本轮证据');await close();
  await button('阅读旧记录').click();await expect(page.locator('.component-details')).toContainText('旧记录 · 仅供阅读');await expect(page.locator('.component-details')).toContainText(baseline.snapshots.at(-1).run.run.runId);await shot('preflight-old-record');await close();
  expect(await counts()).toEqual(beforePreflight);await button('撤销').click();await expect(button('评测本次结果')).toBeDisabled();checks.push('invalid graph and same-type new node do not inherit evidence; preflight clears current output/evaluation, explicit old reader only');
  const success=await start();await expect(button('评测本次结果')).toBeEnabled();
  await inspect('call','本轮详情');await expect(page.locator('.component-details')).toContainText(success.run.runId);
  const activationButtons=page.locator('.detail-activations button');
  const actualActivations=success.evidence.activations.filter(a=>a.nodeId===success.run.sourceMap.nodes.find(n=>n.userNodeId==='call').runtimeNodeId);
  await expect(activationButtons).toHaveCount(3);await activationButtons.nth(1).click();
  await expect(page.locator('.detail-io-grid')).toHaveCount(1);await expect(page.locator('.detail-io-grid')).toHaveAttribute('data-activation-id',actualActivations[1].activationId);
  expect(success.evidence.modelCalls[1].request.messages).toHaveLength(5);
  checks.push('actual second of three activations selected; unique DOM I/O matches real activation ID and five-message model request');
  await shot('latest-loop',true);await close();
  await inspect('tool');await page.getByRole('spinbutton',{name:'单次工具请求上限',exact:true}).fill('1');await button('应用配置').click();await close();
  const failed=await start('failed');expect(failed.run.report.diagnostics.some(d=>d.code==='TOOL_BATCH_LIMIT')).toBe(true);await expect(button('评测本次结果')).toBeDisabled();
  await inspect('tool','本轮详情');await expect(page.locator('.component-details')).toContainText('尚无输出');await shot('failed-known-input');await close();
  await button('撤销').click();await expect(button('评测本次结果')).toBeDisabled();await page.reload();await expect(page.locator('.workbench-output')).toContainText(failed.run.runId);await expect(button('评测本次结果')).toBeDisabled();checks.push('latest failed genuine TOOL_BATCH_LIMIT remains current even after restoring old-success configuration and reload');
  await page.locator('[data-settings=connection]>summary').click();await page.getByLabel('API key',{exact:true}).fill('dummy-n04-workshop-only');await button('绑定当前会话').click();await close();
  await post('/fixture-hold');const accepted=page.waitForResponse(r=>r.url().endsWith('/api/v1/runs')&&r.request().method()==='POST');await button('运行').click();const stoppedId=(await (await accepted).json()).handle.runId;
  await expect(button('停止')).toBeEnabled();await inspect('call');await expect(button('应用配置')).toBeDisabled();await expect(page.locator('.component-details')).toContainText('运行中');const focus=page.getByRole('tab',{name:'本轮详情',exact:true});await focus.click();await page.waitForTimeout(1100);await expect(focus).toBeFocused();await close();
  await button('停止').click();await expect(page.locator('.workbench-output>details>summary')).toContainText('已停止');await expect(button('评测本次结果')).toBeDisabled();await inspect('output','本轮详情');await expect(page.locator('.component-details')).toContainText('本轮未执行');await shot('stopped-unexecuted');await close();await post('/fixture-release');checks.push('new Run switches immediately; active polling retains dialog focus; stop shows partial/unexecuted current Run and cannot evaluate earlier success');
  // Respect the unchanged production read-rate window during the rapid reload matrix.
  while(Date.now()-startedAt<61_000)await page.waitForTimeout(Math.min(30_000,61_000-(Date.now()-startedAt)));
  // Actual late response for the old case, then current scope and two identity negative responses.
  let pending,release;const delayed=new Promise(resolve=>{release=resolve;});
  await page.route('**/api/v1/canvas/latest-attempt',async route=>{const body=route.request().postDataJSON();if(body.scope.caseId==='loop-three-pages'){const response=await route.fetch();pending=true;await delayed;await route.fulfill({response});}else await route.continue();});
  await page.getByLabel('选择任务').selectOption('loop-two-pages');await expect(button('评测本次结果')).toBeEnabled();
  await page.getByLabel('选择任务').selectOption('loop-three-pages');await expect.poll(()=>pending).toBe(true);await page.getByLabel('选择任务').selectOption('loop-two-pages');await expect(button('评测本次结果')).toBeEnabled();release();await page.waitForTimeout(350);
  const oldTwo=baseline.snapshots.find(s=>s.run.run.target.kind==='case'&&s.run.run.target.caseId==='loop-two-pages').run.run.runId;
  await expect(page.locator('.workbench-output')).toContainText(oldTwo);await expect(page.locator('.workbench-output')).not.toContainText(stoppedId);await page.unroute('**/api/v1/canvas/latest-attempt');
  for(const patch of [{workspaceId:'foreign-workspace'},{origin:'real'}]){await page.route('**/api/v1/canvas/latest-attempt',async route=>{const response=await route.fetch(),body=await response.json();if(body.run)Object.assign(body.run,patch);await route.fulfill({response,json:body});});await page.reload();await expect(page.locator('.workbench-output')).toContainText('本轮读取失败');await expect(button('评测本次结果')).toBeDisabled();await page.unroute('**/api/v1/canvas/latest-attempt');}
  await page.route('**/api/v1/runs/*/evidence',async route=>{await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(success)});});
  await page.reload();await expect(button('评测本次结果')).toBeDisabled();await inspect('call','本轮详情');await expect(page.locator('.component-details')).toContainText('证据与所选 Run 不符');await expect(page.locator('.detail-io-grid')).toHaveCount(0);await close();await page.unroute('**/api/v1/runs/*/evidence');
  await page.reload();await expect(button('评测本次结果')).toBeEnabled();checks.push('late old-scope actual response discarded; workspace/origin and cross-Run evidence mismatch block evaluation without mixed I/O');
  const grade=await get(`/api/v1/canvas/levels/build-loop/progress?workspaceId=${baseline.workspaceId}&methodHash=${encodeURIComponent(baseline.snapshots.at(-1).run.run.method.methodHash)}`);expect(grade).toEqual(baseline.snapshots.at(-1).result.progress);
  await saved();const beforeRestart=await draft(),beforeRead=await counts();await context.close();context=await chromium.launchPersistentContext(profile,{headless:true,viewport:{width:1440,height:900}});page=context.pages()[0];watch();await page.goto('http://127.0.0.1:3199/');await expect(button('评测本次结果')).toBeEnabled();await saved();const reopened=await draft();expect(reopened.graph).toEqual(beforeRestart.graph);expect(reopened.editorState).toEqual(beforeRestart.editorState);expect(await counts()).toEqual(beforeRead);
  for(const item of baseline.snapshots)expect(await get(`/api/v1/runs/${item.run.run.runId}/evidence`)).toEqual(item.run);
  checks.push('real browser profile closed/reopened with graph, routes, names and viewport intact; historical v2 evidence unchanged; reads zero calls');
  await button('打开目录').click();await page.locator('nav').getByRole('button').filter({hasText:'连接模型'}).click();await expect(page.getByRole('heading',{name:'接通模型',exact:true})).toBeVisible();await inspect('call');await expect(page.getByRole('checkbox',{name:/设为控制入口/})).toHaveCount(0);await close();checks.push('entry editing remains L4-only; earlier course does not introduce control configuration');
  expect(errors).toEqual([]);await rm(join(out,'failure.txt'),{force:true});await rm(join(out,'failure.png'),{force:true});
  await writeFile(join(out,'verification.json'),JSON.stringify({surface:'headless Chromium, real production React renderer and fixture application service',profile,checks,geometry,counts:await counts(),seedCounts:baseline.seedCounts,external:{model:0,webpage:0},runIds:{success:success.run.runId,failed:failed.run.runId,stopped:stoppedId},errors},null,2));
} catch(error){await page.screenshot({path:join(out,'failure.png')});await writeFile(join(out,'failure.txt'),String(error)+'\n'+await page.locator('body').innerText());throw error;}
finally{await context.close();}
