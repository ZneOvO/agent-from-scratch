/* global indexedDB, localStorage, fetch */
import { chromium, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { readTutorial } from './read-tutorial.mjs';
process.env.TEMP = 'D:/CodexTaskData/canvas-onboarding-refinement/n04/tmp'; process.env.TMP = process.env.TEMP;
const out = 'docs/work-products/canvas-onboarding-refinement/n04/inflight/' + Date.now(); await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ baseURL: 'http://127.0.0.1:5184', viewport: { width: 1440, height: 900 } }), page = await context.newPage();
const button = name => page.getByRole('button', { name, exact: true });
const post = path => page.evaluate(async path => (await fetch(path, { method: 'POST' })).json(), path);
const get = path => page.evaluate(async path => (await fetch(path)).json(), path);
const document = () => page.evaluate(() => new Promise(resolve => { const r = indexedDB.open('agent-learning-workbench-v2'); r.onsuccess = () => { const db = r.result, q = db.transaction('drafts').objectStore('drafts').getAll(); q.onsuccess = () => { db.close(); resolve(q.result); }; }; }));
const errors = []; page.on('pageerror', e => errors.push(String(e)));
try {
  await page.goto('/'); await readTutorial(page, 'connect-model');
  const baseline = await get('/fixture-baseline');
  await page.evaluate(b => new Promise(resolve => { const r = indexedDB.open('agent-learning-workbench-v2', 1); r.onsuccess = () => { const db = r.result, tx = db.transaction('drafts', 'readwrite'); for (const [id, value] of Object.entries(b.drafts)) tx.objectStore('drafts').put(value, `${b.workspaceId}/${id}`); tx.oncomplete = () => { db.close(); localStorage.setItem('agent-learning-selected-level', 'connect-model'); resolve(); }; }; }), baseline);
  await page.reload(); await readTutorial(page, 'connect-model');
  await page.locator('[data-settings=connection]>summary').click(); await page.getByLabel('API key', { exact: true }).fill('dummy-n04-local'); await button('绑定当前会话').click(); await expect(button('运行')).toBeEnabled(); await page.locator('[data-settings=connection]>summary').click();
  await post('/fixture-hold');
  let release; const held = new Promise(resolve => { release = resolve; }); let accepted;
  await page.route('**/api/v1/runs', async route => { if (route.request().method() !== 'POST') return route.continue(); const response = await route.fetch(); accepted = (await response.json()).handle.runId; await held; await route.fulfill({ response }); });
  await button('运行').click(); await expect.poll(() => accepted).toBeTruthy();
  await button('更多教学').click(); await expect(page.locator('.tutorial-player')).toBeVisible();
  release(); await expect(page.locator('.workbench-actions button').nth(1)).toBeEnabled();
  await page.keyboard.press('Escape'); await expect(button('更多教学')).toBeFocused();
  await expect(button('停止')).toBeEnabled(); await expect(page.locator('.workbench-output')).toContainText(accepted);
  const beforeStop = await get('/fixture-counts'); await button('停止').click(); await expect(button('停止')).toBeDisabled(); await post('/fixture-release');
  const run = await get(`/api/v1/runs/${accepted}/evidence`); expect(run.run.runId).toBe(accepted); expect(run.run.status).toBe('cancelled');
  await page.unroute('**/api/v1/runs');
  // A read-only restore lookup may be cancelled before starting its mutation transaction.
  await button('重新搭建 · 清空图').click(); await expect(page.locator('[data-node-id]')).toHaveCount(0);
  const beforeRestore = await document(); let queried = false, releaseRestore; const waitRestore = new Promise(resolve => { releaseRestore = resolve; });
  await page.route('**/canvas/levels/connect-model/last-passed', async route => { const response = await route.fetch(); queried = true; await waitRestore; await route.fulfill({ response }); });
  await button('恢复最后通过版').click(); await expect.poll(() => queried).toBe(true); await button('更多教学').click(); releaseRestore();
  await expect(page.locator('.workbench-progress small')).toHaveText('已保存'); await page.waitForTimeout(350); expect(await document()).toEqual(beforeRestore);
  await page.keyboard.press('Escape'); await page.unroute('**/canvas/levels/connect-model/last-passed');
  await button('恢复最后通过版').click(); await expect(page.locator('[data-node-id]')).toHaveCount(baseline.drafts['connect-model'].graph.nodes.length);
  // Once restore starts configuring, finish the accepted transaction before optional teaching.
  await page.locator('[data-settings=connection]>summary').click();
  await page.getByLabel('模型 API ID', {exact:true}).fill('deepseek-v4-flash'); await button('应用连接配置').click();
  await expect.poll(async () => (await document()).find(d => d.caseId === baseline.drafts['connect-model'].caseId)?.connection.model).toBe('deepseek-v4-flash');
  await page.locator('[data-settings=connection]>summary').click();
  let revokeAccepted = false, releaseConfig; const waitConfig = new Promise(resolve => { releaseConfig = resolve; });
  await page.route('**/api/v1/credentials/*/revoke', async route => { const response = await route.fetch(); revokeAccepted = true; await waitConfig; await route.fulfill({response}); });
  await button('恢复最后通过版').click(); await expect.poll(() => revokeAccepted).toBe(true);
  await expect(button('更多教学')).toBeDisabled(); await expect(button('重看入场教学')).toBeDisabled();
  await button('更多教学').evaluate(e => e.click()); await expect(page.locator('.tutorial-player')).not.toBeVisible();
  releaseConfig(); await expect(button('更多教学')).toBeEnabled(); await page.unroute('**/api/v1/credentials/*/revoke');
  const restored = (await document()).find(d => d.caseId === baseline.drafts['connect-model'].caseId);
  expect(restored.connection.model).toBe('deepseek-flash'); expect(restored.graph).toEqual((await get('/api/v1/canvas/levels/connect-model/last-passed')).completion.method.canonicalSolution);
  const compiled = await page.evaluate(async ({draft, workspaceId}) => (await fetch('/api/v1/canvas/compile', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({canvasVersion:'2.0.0',workspaceId,levelId:'connect-model',graph:draft.graph,maxModelCalls:draft.maxModelCalls,target:{kind:'case',taskSetVersion:'2.0.0',caseId:draft.caseId}})})).json(), {draft:restored,workspaceId:baseline.workspaceId});
  expect(compiled.method.methodHash).toBe((await get('/api/v1/canvas/levels/connect-model/last-passed')).completion.method.methodHash);
  // Directory focus must not steal optional teaching's return target.
  await button('打开目录').click(); await button('更多教学').click(); await page.keyboard.press('Escape'); await expect(button('更多教学')).toBeFocused();
  await page.locator('#course-navigation button').filter({hasText:'会话与运行控制'}).click(); await readTutorial(page, 'session-control');
  await page.getByRole('tab',{name:'Session 会话',exact:true}).click();
  for (const [name,topic] of [['A pause check','arithmetic'],['B pause check','conditionals']]) {
    await button('新建会话').click(); const dialog = page.getByRole('dialog',{name:'新建独立会话'});
    await dialog.getByLabel('会话名称').fill(name); await dialog.getByLabel('主题').selectOption(topic); await dialog.getByRole('button',{name:'确认保存',exact:true}).click(); await expect(page.locator('.session-main h3').first()).toHaveText(name);
    await page.getByLabel('当前任务文本',{exact:true}).fill('我的学习意图'); await button('准备输入（不启动）').click(); await expect(page.getByLabel('当前任务文本',{exact:true})).toHaveValue('');
  }
  await page.getByRole('tab',{name:'五轮教学',exact:true}).click(); await button('进入第 2 轮，显式连接新能力').click();
  const sessionDraft = () => page.evaluate(() => new Promise(resolve => { const r=indexedDB.open('agent-learning-workspace-v2'); r.onsuccess=()=>{const db=r.result,q=db.transaction('drafts').objectStore('drafts').getAll();q.onsuccess=()=>{db.close();resolve(q.result.find(d=>d.levelId==='session-control'));};};}));
  const beforeWire = await sessionDraft(), model=beforeWire.solution.agents[0].flow.nodes.find(n=>n.kind==='llm.call').id;
  const source=page.getByRole('button',{name:`${model} output response`,exact:true}),target=page.getByRole('button',{name:'session-save-tool input response',exact:true});
  await source.click(); await expect(source).toHaveAttribute('aria-pressed','true'); await button('更多教学').click(); await page.keyboard.press('Escape');
  await expect(source).toHaveAttribute('aria-pressed','false'); await target.click(); expect((await sessionDraft()).solution).toEqual(beforeWire.solution);
  await source.click(); await target.click(); await expect.poll(async()=> (await sessionDraft()).solution.agents[0].flow.nodes.find(n=>n.id==='session-save-tool').inputs.response).toEqual({kind:'output',nodeId:model,port:'response'});
  await writeFile(`${out}/result.json`, JSON.stringify({ accepted, status: run.run.status, beforeStop, after: await get('/fixture-counts'), errors, restoreReadCancelled: true, restoreConfigureGuarded: true, restoredMethodHash: compiled.method.methodHash, l5PendingWireCancelled: true, directoryFocusReturned: true }, null, 2));
  expect(errors).toEqual([]);
} catch (error) { await page.screenshot({ path: `${out}/failure.png` }); await writeFile(`${out}/failure.txt`, String(error) + '\n' + await page.locator('body').innerText()); throw error; }
finally { await browser.close(); }
