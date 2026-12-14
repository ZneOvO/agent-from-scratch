import { canvasModelConnection } from '../tests/integration/canvas-workbench/component-connection.mjs';
// Actual built WorkspaceApp, isolated headless browser, fixture server only.
/* global indexedDB, localStorage, fetch, structuredClone */
import { chromium, expect } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { readTutorial } from '../tests/integration/canvas-onboarding-gate/read-tutorial.mjs';
const root = process.env.BUDGET_BROWSER_OUTPUT, baseline = process.env.BUDGET_BASELINE_FIXTURE;
if (!root || !baseline) throw Error('Explicit isolated evidence paths required');
await mkdir(root, { recursive: true });
const vectors = JSON.parse(await readFile(join(baseline, 'canvas-vectors.json'), 'utf8'));
const sessionVector = JSON.parse(await readFile(join(baseline, 'session-vector.json'), 'utf8'));
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const origin = 'http://127.0.0.1:5291';
const capture = async name => page.screenshot({path:join(root,name+'.png')});
const evidence = { startedAt: new Date().toISOString(), headless: true, readRequests: [], externalRequests: [], actions: [], errors: [], requests: [], failedResponses: [] };
await page.route('**/*', route => { const url = new URL(route.request().url()); if (url.hostname === '127.0.0.1') return route.continue(); evidence.externalRequests.push(url.href); return route.abort(); });
page.on('pageerror', error => evidence.errors.push(error.message));
page.on('response', async response => { if (response.status() >= 400) evidence.failedResponses.push({ at: new Date().toISOString(), url: response.url(), status: response.status(), body: await response.text().catch(() => '') }); });
page.on('request', request => {
  if (request.method() === 'GET' && request.url().includes('/api/v1/')) evidence.readRequests.push({ at: new Date().toISOString(), path: new URL(request.url()).pathname });
  if (request.url().includes('/api/v1/') && request.method() === 'POST' && /canvas\/compile|\/runs$|session-compile/.test(request.url())) {
    const body = request.postDataJSON(); evidence.requests.push({ at: new Date().toISOString(), path: new URL(request.url()).pathname, budgetPolicy: body.budgetPolicy ?? null, maxModelCalls: body.maxModelCalls, outputTokens: body.graph?.nodes?.filter(n => n.kind === 'llm.call').map(n => ({ id: n.id, tokens: n.config.maxOutputTokens })) });
  }
});
const workspace = '53a1f0b4-bc9f-4392-b24f-b79d01ca1461';
const button = name => page.getByRole('button', { name, exact: true });
// Repeated full application openings retain the production 240 reads/minute limit.
async function reloadPaced() { await page.waitForTimeout(8000); await page.reload(); }
async function readDraft(level) {
  return page.evaluate(async ({ workspace, level }) => {
    const db = await new Promise((resolve, reject) => { const r = indexedDB.open('agent-learning-workbench-v2', 1); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    try { return await new Promise((resolve, reject) => { const r = db.transaction('drafts').objectStore('drafts').get(`${workspace}/${level}`); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); } finally { db.close(); }
  }, { workspace, level });
}
async function record(label, level) {
  const draft = await readDraft(level), value = { at: new Date().toISOString(), label, level, budgetPolicy: draft.budgetPolicy ?? null, maxModelCalls: draft.maxModelCalls, models: draft.graph.nodes.filter(n => n.kind === 'llm.call').map(n => ({ id: n.id, tokens: n.config.maxOutputTokens })), graph: draft.graph, outputBudgetMigration: draft.outputBudgetMigration, currentInput: draft.currentInput, editorState: draft.editorState };
  evidence.actions.push(value); return value;
}
async function selectLevel(level) { await page.evaluate(level => localStorage.setItem('agent-learning-selected-level', level), level); await reloadPaced(); await readTutorial(page, level); await expect(page.locator('.canvas-workbench')).toBeVisible(); }
async function openModel(id = 'call') { await page.locator(`[data-node-id="${id}"] .canvas-node-inspect`).focus(); await page.keyboard.press('Enter'); await expect(page.getByRole('dialog').filter({ has: page.getByRole('tab', { name: '配置', exact: true }) })).toBeVisible(); await page.locator('.detail-instance-options>summary').click(); }
async function stable(level, policy, tokens) { await expect.poll(async () => { const d = await readDraft(level); return { policy: d.budgetPolicy ?? 'canvas-legacy-v1', tokens: d.graph.nodes.filter(n => n.kind === 'llm.call').map(n => n.config.maxOutputTokens) }; }).toEqual({ policy, tokens }); }
async function readSession() {
  return page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => { const r = indexedDB.open('agent-learning-workspace-v2', 3); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    try { return await new Promise((resolve, reject) => { const r = db.transaction('drafts').objectStore('drafts').index('level').getAll(['session-control', '1.0.0']); r.onsuccess = () => resolve(r.result.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]); r.onerror = () => reject(r.error); }); } finally { db.close(); }
  });
}
async function sessionRecord(label) { const d = await readSession(), value = { at: new Date().toISOString(), label, level: 'session-control', budgetPolicy: d.editorState.fieldValues.budgetPolicy ?? null, maxModelCalls: d.editorState.fieldValues.sessionBudget, models: d.solution.agents[0].flow.nodes.filter(n => n.kind === 'llm.call').map(n => ({ id: n.id, tokens: n.config.maxOutputTokens })), solution: d.solution, outputBudgetMigration: d.outputBudgetMigration }; evidence.actions.push(value); return value; }
async function sessionStable(policy, tokens) { await expect.poll(async () => { const d = await readSession(); return { policy: d.editorState.fieldValues.budgetPolicy ?? 'session-legacy-v1', tokens: d.solution.agents[0].flow.nodes.filter(n => n.kind === 'llm.call').map(n => n.config.maxOutputTokens) }; }).toEqual({ policy, tokens }); }
async function openSessionModel() { await page.getByRole('tab', { name: '内核编辑', exact: true }).click(); await button('配置模型 call').click(); await expect(page.getByRole('dialog', { name: 'LLM Call · call', exact: true })).toBeVisible(); await expect(page.getByLabel('单次输出 token 上限')).toBeVisible(); }
async function sessionVisible() { await expect(page.locator('.session-workspace')).toBeVisible({ timeout: 30000 }); }
async function runCanvas(level, tokens) {
  const d = await readDraft(level);
  for (const node of d.graph.nodes.filter(n => n.kind === 'llm.call')) await canvasModelConnection(page, node.id);
  const before = (await (await page.request.get(origin+'/fixture-requests')).json()).length;
  const started = page.waitForResponse(r => r.url().endsWith('/api/v1/runs') && r.request().method() === 'POST');
  await button('运行').click(); const response = await started; assert.equal(response.status(),200);
  const id = (await response.json()).handle.runId;
  await expect(page.locator('.workbench-output summary').first()).toContainText('完整证据已保存');
  const wire = (await (await page.request.get(origin+'/fixture-requests')).json()).slice(before).filter(r=>r.method==='POST');
  assert(wire.length); for(const r of wire) assert.equal(r.body.max_tokens,tokens);
  const snapshot = await page.evaluate(async id => (await fetch(`/api/v1/runs/${id}/evidence`)).json(),id);
  evidence.actions.push({label:'actual-adapter-wire',level,runId:id,tokens,wire,snapshot});
}
try {
  await page.goto(origin); await readTutorial(page, 'connect-model');
  await expect.poll(async()=> (await readDraft('connect-model'))?.outputBudgetMigration?.state).toBe('checked');
  const empty = await readDraft('connect-model'); await record('new-empty-checked','connect-model');
  await page.evaluate(async ({workspace,empty,vectors})=>{
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('agent-learning-workbench-v2',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    const tx=db.transaction('drafts','readwrite');
    for(const v of vectors){const d={...structuredClone(empty),graph:v.request.graph,editorState:v.request.editorState,maxModelCalls:v.request.maxModelCalls,currentInput:v.request.target.currentInput??'fixture teaching',round:1};delete d.budgetPolicy;delete d.outputBudgetMigration;tx.objectStore('drafts').put(d,`${workspace}/${v.levelId}`);}
    await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});db.close();
  },{workspace,empty,vectors});
  for(const v of vectors){
    await selectLevel(v.levelId); const expected=v.request.graph.nodes.filter(n=>n.kind==='llm.call').map(()=>8192);
    await stable(v.levelId,'canvas-output-8192-v1',expected); await expect(button('撤销本次预算升级')).toBeEnabled();
    await record('auto-existing-legacy',v.levelId); await capture(`${v.levelId}-migration-notice`);
    await openModel(); await expect(page.getByLabel('单次输出 token 上限',{exact:true})).toHaveValue('8192'); await capture(`${v.levelId}-actual-instance`);await button('关闭组件详情').click();
  }
  await selectLevel('connect-model'); await button('撤销本次预算升级').click(); await stable('connect-model','canvas-legacy-v1',[512]);await record('reopen-persistent-undo','connect-model');
  await reloadPaced();await expect(page.locator('.canvas-workbench')).toBeVisible();await stable('connect-model','canvas-legacy-v1',[512]);await record('reopen-does-not-force-again','connect-model');
  await openModel();await button('采用新默认值（8192）').click();await button('应用配置').click();await button('关闭组件详情').click();await stable('connect-model','canvas-output-8192-v1',[8192]);
  await runCanvas('connect-model',8192);
  await openModel();await page.getByLabel('单次输出 token 上限',{exact:true}).fill('512');await button('应用配置').click();await button('关闭组件详情').click();await stable('connect-model','canvas-output-8192-v1',[512]);
  await runCanvas('connect-model',512);await record('manual-512-wire','connect-model');
  await page.locator('.react-flow__node[data-id="call"]').click();await button('复制所选组件').click();await stable('connect-model','canvas-output-8192-v1',[512,512]);await record('copy-low-value-independent-binding','connect-model');
  await button('撤销').click();await stable('connect-model','canvas-output-8192-v1',[512]);
  await button('恢复最后通过版').click();await stable('connect-model','canvas-legacy-v1',[512]);await reloadPaced();await expect(page.locator('.canvas-workbench')).toBeVisible();await stable('connect-model','canvas-legacy-v1',[512]);await record('explicit-restore-does-not-force-again','connect-model');
  await selectLevel('build-loop');await runCanvas('build-loop',8192);
  await page.evaluate(()=>localStorage.setItem('agent-learning-selected-level','session-control'));await reloadPaced();await readTutorial(page,'session-control');await sessionVisible();
  await sessionStable('session-output-8192-v1',[8192]);await sessionRecord('new-L4-L5-inheritance-upgraded');await capture('session-inherited-migration');
  const inherited=await readSession();
  await page.evaluate(async({draft,solution})=>{draft.solution=solution;draft.editorState.fieldValues.sessionRound=5;delete draft.editorState.fieldValues.budgetPolicy;delete draft.outputBudgetMigration;const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('agent-learning-workspace-v2',3);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});const tx=db.transaction('drafts','readwrite');tx.objectStore('drafts').put(draft);await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});db.close();},{draft:inherited,solution:sessionVector.solution});
  await reloadPaced();await sessionVisible();await sessionStable('session-output-8192-v1',[8192,8192]);await sessionRecord('L5-existing-legacy-auto');await capture('session-existing-migration');
  await openSessionModel();await expect(page.getByLabel('单次输出 token 上限',{exact:true})).toHaveValue('8192');await capture('session-parameters-default-visible');await button('返回内核').click();
  await reloadPaced();await sessionVisible();await button('撤销本次预算升级').click();await sessionStable('session-legacy-v1',[4096,4096]);await sessionRecord('L5-reopen-undo');
  await reloadPaced();await sessionVisible();await sessionStable('session-legacy-v1',[4096,4096]);await sessionRecord('L5-undo-no-force-on-reopen');
  assert.deepEqual(evidence.externalRequests,[]);assert.deepEqual(evidence.errors,[]);
  evidence.fixtureCounts=await(await page.request.get(origin+'/fixture-counts')).json();assert.deepEqual(evidence.fixtureCounts.external,{model:0,webpage:0,dns:0});
  evidence.status='passed';console.log(JSON.stringify({status:'passed',actions:evidence.actions.length,requests:evidence.requests.length,fixtureCounts:evidence.fixtureCounts}));
} catch(error) { evidence.status='failed';evidence.failure=String(error);evidence.visibleText=await page.locator('body').innerText();await capture('failure');console.error(error);process.exitCode=1; }
finally {evidence.finishedAt=new Date().toISOString();await writeFile(join(root,'browser-evidence.json'),JSON.stringify(evidence,null,2));await context.close();await browser.close();}
