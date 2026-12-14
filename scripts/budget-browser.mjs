// Actual built WorkspaceApp, isolated headless browser, fixture server only.
/* global indexedDB, localStorage, IDBObjectStore, DOMException, structuredClone */
import { chromium, expect } from '@playwright/test';
import { readFile, writeFile, mkdir, cp } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { readTutorial } from '../tests/integration/canvas-onboarding-gate/read-tutorial.mjs';
import { createNative } from '../tests/integration/canvas-onboarding-native/common.mjs';
const root = process.env.BUDGET_BROWSER_OUTPUT, baseline = process.env.BUDGET_BASELINE_FIXTURE;
if (!root || !baseline) throw Error('Explicit isolated evidence paths required');
await mkdir(root, { recursive: true });
const vectors = JSON.parse(await readFile(join(baseline, 'canvas-vectors.json'), 'utf8'));
const sessionVector = JSON.parse(await readFile(join(baseline, 'session-vector.json'), 'utf8'));
const native = process.env.BUDGET_NATIVE_BUNDLE ? await createNative(process.env.BUDGET_NATIVE_BUNDLE,'budget') : null;
if(native){try{process.env.CANVAS_UI_NATIVE='1';await native.launch();await native.close();await cp(join(baseline,'canvas-store'),join(native.mapped,'data-v2/canvas-ui-fixture'),{recursive:true});await native.launch();await native.resize(1440,900);}catch(error){await native.cleanup();throw error;}}
const browser = native?.browser ?? await chromium.launch({ headless: true });
const context = native ? browser.contexts()[0] : await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = native?.page ?? await context.newPage();
const origin = native ? 'http://127.0.0.1:3210' : 'http://127.0.0.1:5291';
const capture = async name => native ? cp(await native.capture(name),join(root,name+'.png')) : page.screenshot({path:join(root,name+'.png')});
const evidence = { startedAt: new Date().toISOString(), headless: !native, nativeEvidence: native?.out ?? null, readRequests: [], externalRequests: [], actions: [], errors: [], requests: [], failedResponses: [] };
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
  const draft = await readDraft(level), value = { at: new Date().toISOString(), label, level, budgetPolicy: draft.budgetPolicy ?? null, maxModelCalls: draft.maxModelCalls, models: draft.graph.nodes.filter(n => n.kind === 'llm.call').map(n => ({ id: n.id, tokens: n.config.maxOutputTokens })), graph: draft.graph };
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
async function sessionRecord(label) { const d = await readSession(), value = { at: new Date().toISOString(), label, level: 'session-control', budgetPolicy: d.editorState.fieldValues.budgetPolicy ?? null, maxModelCalls: d.editorState.fieldValues.sessionBudget, models: d.solution.agents[0].flow.nodes.filter(n => n.kind === 'llm.call').map(n => ({ id: n.id, tokens: n.config.maxOutputTokens })), solution: d.solution }; evidence.actions.push(value); return value; }
async function sessionStable(policy, tokens) { await expect.poll(async () => { const d = await readSession(); return { policy: d.editorState.fieldValues.budgetPolicy ?? 'session-legacy-v1', tokens: d.solution.agents[0].flow.nodes.filter(n => n.kind === 'llm.call').map(n => n.config.maxOutputTokens) }; }).toEqual({ policy, tokens }); }
async function openSessionModel() { await page.getByRole('tab', { name: '内核编辑', exact: true }).click(); await button('配置模型 call').click(); await expect(page.getByRole('dialog', { name: 'LLM Call · call', exact: true })).toBeVisible(); await page.locator('.detail-instance-options>summary').click(); }
async function failNextDraftSave() { await page.evaluate(() => { const original = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (...args) { if (this.name === 'drafts') { IDBObjectStore.prototype.put = original; throw new DOMException('isolated fixture write failure', 'QuotaExceededError'); } return original.apply(this, args); }; }); }
async function sessionVisible() { await expect(page.locator('.session-workspace')).toBeVisible({ timeout: 30000 }); }
try {
  if(!native)await page.goto(origin); await readTutorial(page, 'connect-model');
  const empty = await readDraft('connect-model'); assert.equal(empty.budgetPolicy, 'canvas-output-8192-v1'); await record('new-empty-current', 'connect-model');
  // Only initial isolated fixture state is seeded. All configuration mutations use product controls.
  await page.evaluate(async ({ workspace, empty, vectors }) => {
    const db = await new Promise((resolve, reject) => { const r = indexedDB.open('agent-learning-workbench-v2', 1); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    const tx = db.transaction('drafts', 'readwrite'); for (const v of vectors) { const d = { ...structuredClone(empty), graph: v.request.graph, editorState: v.request.editorState, maxModelCalls: v.request.maxModelCalls, currentInput: v.request.target.currentInput ?? 'fixture teaching', round: 1 }; delete d.budgetPolicy; tx.objectStore('drafts').put(d, `${workspace}/${v.levelId}`); }
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); }); db.close();
  }, { workspace, empty, vectors });
  for (const v of vectors) { await selectLevel(v.levelId); assert.deepEqual((await record('legacy-open', v.levelId)).graph, v.request.graph); await openModel(); await expect(page.getByLabel('单次输出 token 上限', { exact: true })).toHaveValue(String(v.request.graph.nodes.find(n => n.kind === 'llm.call').config.maxOutputTokens)); await capture(`${v.levelId}-legacy`); await button('取消 / 关闭').click(); }
  await selectLevel('connect-model'); await button('整理布局').click(); await button('适配画布').click();
  await page.locator('.react-flow__node[data-id="call"]').click(); await button('复制所选组件').click(); await stable('connect-model', 'canvas-legacy-v1', [512, 512]); await record('copy-keeps-old-value-and-policy', 'connect-model'); await button('撤销').click(); await stable('connect-model', 'canvas-legacy-v1', [512]);
  await page.locator('[data-add="llm.call"]').click(); await stable('connect-model', 'canvas-output-8192-v1', [512, 8192]); await record('old-document-add-8192', 'connect-model'); await button('撤销').click(); await stable('connect-model', 'canvas-legacy-v1', [512]); await record('undo-add-restores-policy', 'connect-model');
  await openModel(); await button('采用新默认值（8192）').click(); await button('取消 / 关闭').click(); await stable('connect-model', 'canvas-legacy-v1', [512]); await record('cancel-staged-adoption', 'connect-model');
  await openModel(); await button('采用新默认值（8192）').click(); await button('应用配置').click(); await stable('connect-model', 'canvas-output-8192-v1', [8192]); await capture('adopted-8192'); await button('关闭组件详情').click(); await record('adopt-applies-value-and-policy', 'connect-model');
  await reloadPaced(); await expect(page.locator('.canvas-workbench')).toBeVisible(); await stable('connect-model', 'canvas-output-8192-v1', [8192]); await record('reopen-adopted', 'connect-model');
  await button('恢复最后通过版').click(); await stable('connect-model', 'canvas-legacy-v1', [512]); await record('restore-passed-restores-policy', 'connect-model');
  await openModel(); await button('采用新默认值（8192）').click(); await button('应用配置').click(); await stable('connect-model', 'canvas-output-8192-v1', [8192]); await button('关闭组件详情').click(); await button('撤销').click(); await stable('connect-model', 'canvas-legacy-v1', [512]); await record('undo-adoption-restores-identity', 'connect-model');
  await openModel(); await button('采用新默认值（8192）').click(); await failNextDraftSave(); await button('应用配置').click(); await expect(page.locator('.detail-footer')).toContainText('isolated fixture write failure'); await stable('connect-model', 'canvas-legacy-v1', [512]); await capture('adoption-save-failure'); await record('failed-adoption-restores-value-and-policy', 'connect-model'); await button('关闭组件详情').click();
  await openModel(); await button('应用配置').click(); await expect(page.locator('.detail-footer')).toContainText('已应用当前配置'); await button('关闭组件详情').click();
  await selectLevel('build-loop'); await button('运行设置').click(); await page.getByLabel('探索模型调用上限').selectOption('3'); await expect.poll(async () => (await readDraft('build-loop')).maxModelCalls).toBe(3); await button('关闭设置').click(); await button('恢复最后通过版').click(); await expect.poll(async () => (await readDraft('build-loop')).maxModelCalls).toBe(5); await record('restore-L4-original-five-calls', 'build-loop');
  await page.evaluate(() => localStorage.setItem('agent-learning-selected-level', 'session-control')); await reloadPaced(); await readTutorial(page, 'session-control'); await sessionVisible();
  const inherited = await sessionRecord('L4-to-new-L5-current-policy-old-node-value'); assert.equal(inherited.budgetPolicy, 'session-output-8192-v1'); assert.deepEqual(inherited.models.map(n => n.tokens), [2048]);
  const inheritedDraft = await readSession();
  await page.evaluate(async ({ draft, solution }) => {
    draft.solution = solution; draft.editorState.fieldValues.sessionRound = 5; delete draft.editorState.fieldValues.budgetPolicy;
    const db = await new Promise((resolve, reject) => { const r = indexedDB.open('agent-learning-workspace-v2', 3); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); const tx = db.transaction('drafts', 'readwrite'); tx.objectStore('drafts').put(draft); await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); }); db.close();
  }, { draft: inheritedDraft, solution: sessionVector.solution });
  await reloadPaced(); await sessionVisible(); await sessionStable('session-legacy-v1', [4096, 4096]); await sessionRecord('L5-legacy-open'); await openSessionModel(); await capture('session-legacy'); await button('采用新默认值（8192）').click(); await button('返回内核').click(); await sessionStable('session-legacy-v1', [4096, 4096]); await sessionRecord('L5-cancel-staged-adoption');
  await openSessionModel(); await button('采用新默认值（8192）').click(); await failNextDraftSave(); await button('应用实例参数').click(); await expect(page.locator('.detail-footer')).toContainText('配置未保存'); await sessionStable('session-legacy-v1', [4096, 4096]); await sessionRecord('L5-failed-adoption-keeps-policy-and-value'); await capture('session-save-failure');
  await button('应用实例参数').click(); await sessionStable('session-output-8192-v1', [8192, 4096]); await sessionRecord('L5-adopt-8192'); await capture('session-adopted'); await button('返回内核').click(); await button('撤销上次组件配置').click(); await sessionStable('session-legacy-v1', [4096, 4096]); await sessionRecord('L5-undo-restores-original-policy-and-value');
  await openSessionModel(); await button('采用新默认值（8192）').click(); await button('应用实例参数').click(); await sessionStable('session-output-8192-v1', [8192, 4096]); await button('返回内核').click(); await reloadPaced(); await sessionVisible(); await sessionStable('session-output-8192-v1', [8192, 4096]); await sessionRecord('L5-reopen-adopted');
  const counts = await (await page.request.get(origin+'/fixture-counts')).json(); assert.deepEqual(counts.external, { model: 0, webpage: 0, dns: 0 }); assert.equal(counts.model, 0); assert.equal(counts.tool, 0); evidence.fixtureCounts = counts;
  assert.deepEqual(evidence.errors, []); assert.deepEqual(evidence.externalRequests, []);
  evidence.status = 'passed'; console.log(JSON.stringify({ status: evidence.status, actions: evidence.actions.length, requests: evidence.requests.length, fixtureCounts: counts }));
} catch (error) { evidence.status = 'failed'; evidence.failure = String(error); evidence.visibleText = await page.locator('body').innerText(); await capture('failure'); console.error(error); process.exitCode = 1; }
finally { evidence.finishedAt = new Date().toISOString(); await writeFile(join(root, 'browser-evidence.json'), JSON.stringify(evidence, null, 2)); if(native){if(evidence.status==='passed')await native.close();await native.cleanup();}else{await context.close();await browser.close();} }
