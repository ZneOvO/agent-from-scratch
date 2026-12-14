/* global indexedDB, innerWidth, innerHeight, getComputedStyle, structuredClone, Buffer */
// Run ONLY through the isolated Windows desktop harness, with the unchanged
// product renderer/native host and connections-server.ts compiled into a bundle copy.
import { readFile, writeFile, readdir, realpath, lstat, rename, cp } from 'node:fs/promises';
import { resolve, join, relative, isAbsolute, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createNative, expect, assert, workspaceId, hash } from './common.mjs';
import { readTutorial } from '../canvas-onboarding-gate/read-tutorial.mjs';

const s = await createNative(process.argv[2], 'connections');
const secrets = { A: 'dummy-fixture-account-a', B: 'dummy-fixture-account-b', C: 'dummy-fixture-account-c' };
const metadata = {
  A: { provider: 'deepseek', endpoint: 'https://api.deepseek.com', model: 'deepseek-flash', options: { thinking: 'disabled' } },
  B: { provider: 'deepseek', endpoint: 'https://api.deepseek.com', model: 'deepseek-flash', options: { thinking: 'disabled' } },
  C: { provider: 'fixture-second', endpoint: 'https://fixture-second.example/v1', model: 'fixture-second', options: { temperature: 0.2 } },
};
const ids = {}, nodes = {}, runLedger = [], inputFixtures = [], generations = [];
let generation = 1, expectedCounts = { model: 0, tool: 0 }, restoreDirectory;
const page = () => s.page;
const button = name => s.button(name);
const phase = () => page().locator('.connection-phase');
const message = () => page().locator('.connection-message');
const panel = () => page().getByRole('region', { name: '模型连接', exact: true });
const current = () => s.draft('connect-model');
const state = () => s.get('/fixture-state');
const list = () => s.bridge('connections.list'); // Read-only real native metadata, never a vault substitute.
const bindingId = (draft, node) => draft.graph.nodes.find(n => n.id === node).config.bindingId;

async function countsUnchanged() {
  const value = await state();
  assert.deepEqual(value.counts, expectedCounts, 'only explicit product Runs may dispatch');
  assert.deepEqual(value.real, { model: 0, webpage: 0 });
  assert.deepEqual(s.external, [], 'renderer attempted an external request');
  return value;
}
async function quiet(name, action) {
  return s.step(name, async () => { await countsUnchanged(); const result = await action(); await countsUnchanged(); return result; });
}
async function closeDetails() {
  await button('关闭组件详情').click();
  await expect(page().locator('dialog.component-details')).not.toBeVisible();
}
async function inspect(id, fromStatus = false) {
  if (fromStatus) {
    await button('运行设置').click();
    const settings = page().locator('[data-settings=limits]');
    await settings.getByRole('button').filter({ hasText: new RegExp('^' + id + ' ·') }).click();
  } else {
    await button('适配画布').click();
    await page().locator(`[data-node-id="${id}"] header`).dblclick();
  }
  await expect(page().locator('dialog.component-details')).toBeVisible();
  await expect(panel()).toBeVisible();
}
async function advanced() {
  const details = page().locator('.connection-advanced');
  if (!await details.evaluate(el => el.open)) await details.locator('summary').click();
}
async function saved(id) {
  await button('已保存连接').click();
  await page().getByLabel('选择已保存连接', { exact: true }).selectOption(id);
  await button('保存配置并恢复连接').click();
  await expect(phase()).toHaveText('已绑定');
}
async function fillNew(account) {
  const m = metadata[account];
  await button('新连接').click();
  await page().getByLabel('模型服务', { exact: true }).fill(m.provider);
  await page().getByLabel('服务地址', { exact: true }).fill(m.endpoint);
  await page().getByLabel('模型 API ID', { exact: true }).fill(m.model);
  await advanced();
  await page().getByLabel('temperature', { exact: true }).fill(m.options.temperature === undefined ? '' : String(m.options.temperature));
  await page().getByLabel('topP', { exact: true }).fill('');
  await page().getByLabel('思考模式', { exact: true }).selectOption(m.options.thinking ?? '');
  await page().getByLabel('API key', { exact: true }).fill(secrets[account]);
  await page().getByRole('checkbox', { name: '记住连接（当前 Windows 用户加密保存）', exact: true }).check();
  await page().locator('.connection-advanced > summary').click();
}
async function newSaved(account) {
  const before = new Set((await list()).map(item => item.id));
  await fillNew(account); await button('保存配置').click();
  await expect(phase()).toHaveText('已绑定');
  await expect(page().getByLabel('API key', { exact: true })).toHaveValue('');
  await expect.poll(async () => (await list()).filter(item => !before.has(item.id)).length).toBe(1);
  const item = (await list()).find(item => !before.has(item.id));
  assert.match(item.id, /^saved-[a-f0-9]{32}$/);
  assert.deepEqual(item, { id: item.id, ...metadata[account] });
  const bytes = await readFile(await profilePath(`connections/${item.id}.dpapi`, true));
  for (const secret of Object.values(secrets)) assert(!bytes.includes(Buffer.from(secret)), 'DPAPI file contains fixture plaintext');
  return item.id;
}
async function add(kind) {
  await page().locator(`[data-add="${kind}"]`).click(); await button('适配画布').click();
  return page().locator(`[data-node-id^="${kind.replaceAll('.', '-')}-"]`).last().getAttribute('data-node-id');
}
async function wire(from, output, to, input) {
  await button(`${from} 输出 ${output}`).focus(); await page().keyboard.press('Enter');
  await button(`${to} 输入 ${input}`).focus(); await page().keyboard.press('Enter');
}
async function navigate(title, level) {
  await button('打开目录').click();
  await page().locator('nav.course-navigation').getByRole('button').filter({ hasText: title }).click();
  await readTutorial(page(), level);
}
async function bindingStatus(id) {
  const event = (await state()).events.findLast(event => event.path === '/api/v1/canvas/connection' && event.target?.bindingId === id);
  assert(event, `no real selection for ${id}`);
  const result = await s.post('/api/v1/canvas/connection-status', event.target);
  return { target: event.target, binding: result.binding };
}
async function stableReopen(node) {
  const id = await panel().getAttribute('data-binding-id'), before = await bindingStatus(id);
  await closeDetails(); await inspect(node);
  await expect(message()).not.toContainText('已取消导入');
  assert.deepEqual(await bindingStatus(id), before);
  return before;
}
async function run(accounts, toolCount = 0) {
  await countsUnchanged();
  const before = await state(), beforeRefs = new Map();
  const draft = await s.draft(accounts.length > 2 ? 'build-loop' : 'connect-model');
  for (const binding of draft.graph.bindings.filter(b => b.kind === 'model')) beforeRefs.set(binding.bindingId, await bindingStatus(binding.bindingId));
  const pending = page().waitForResponse(r => r.url().endsWith('/api/v1/runs') && r.request().method() === 'POST');
  await expect(button('运行')).toBeEnabled(); await button('运行').click();
  const response = await pending; assert(response.ok());
  const body = response.request().postDataJSON(), id = (await response.json()).handle.runId;
  await expect.poll(async () => (await s.get('/api/v1/runs/' + id)).status, { timeout: 60000 }).toBe('completed');
  await expect(button('停止')).toBeDisabled();
  expectedCounts = { model: expectedCounts.model + accounts.length, tool: expectedCounts.tool + toolCount };
  const after = await countsUnchanged(), requests = after.requests.slice(before.requests.length);
  assert.deepEqual(requests.map(request => request.account), accounts);
  const evidence = await s.get('/api/v1/runs/' + id + '/evidence');
  assert.equal(evidence.evidence.modelCalls.length, accounts.length);
  for (const ref of body.bindingRefs.filter(ref => beforeRefs.has(ref.bindingId))) {
    assert.equal(ref.generation, beforeRefs.get(ref.bindingId).binding?.generation, 'Run must use this binding actual generation');
  }
  for (const [index, request] of requests.entries()) {
    const call = evidence.evidence.modelCalls[index], m = metadata[accounts[index]], binding = body.graph.bindings.find(b => b.bindingId === call.request.bindingId);
    assert(binding); assert.equal(binding.endpoint, m.endpoint); assert.equal(binding.model, m.model); assert.deepEqual(binding.options, m.options);
    assert.equal(request.endpoint, new URL(m.endpoint).origin); assert.equal(request.model, m.model);
    assert.equal(request.temperature, m.options.temperature ?? null); assert.equal(request.topP, m.options.topP ?? null);
    assert.deepEqual(request.thinking, m.options.thinking ? { type: m.options.thinking } : null);
    assert.deepEqual(request.messages, call.request.messages.map(({ messageId: _messageId, ...wire }) => wire)); assert.equal(request.maxTokens, call.request.maxOutputTokens);
  }
  const result = { id, generation, body, refs: Object.fromEntries(beforeRefs), requests, run: evidence.run, evidence: evidence.evidence };
  runLedger.push(result); await s.json('run-ledger.json', runLedger); return result;
}
async function evaluate(expected) {
  const pending = page().waitForResponse(r => /\/runs\/[^/]+\/evaluate$/.test(r.url()));
  await expect(button('评测本次结果')).toBeEnabled(); await button('评测本次结果').click();
  const response = await pending; assert(response.ok()); const result = await response.json();
  assert.equal(result.judgment.outcome, expected); await expect(button('运行')).toBeEnabled(); return result;
}
async function compile(draft) {
  const value = await s.post('/api/v1/canvas/compile', { canvasVersion: '2.0.0', workspaceId, levelId: 'connect-model', graph: draft.graph, maxModelCalls: draft.maxModelCalls, target: { kind: 'case', taskSetVersion: '2.0.0', caseId: 'connect-explain' } });
  assert(value.method, 'legacy representative must retain a compilable method'); return value.method.methodHash;
}
async function restart(label) {
  const before = await countsUnchanged(); generations.push({ generation, counts: before.counts, expectedCounts });
  await s.json(`fixture-generation-${generation}.json`, before); await s.close();
  await cp(join(s.out, 'native-events.jsonl'), join(s.out, `native-events-generation-${generation}.jsonl`));
  generation++; expectedCounts = { model: 0, tool: 0 }; await s.launch();
  await expect(page().locator('dialog.tutorial-player')).not.toBeVisible();
  await countsUnchanged(); await s.capture(label);
}

// All mutation paths are resolved inside this fresh profile's real D: target.
// C: s.data is the known junction created by common; child symlinks are rejected.
async function profilePath(name, existing = false) {
  const root = await realpath(s.data), mapped = await realpath(s.mapped);
  assert.equal(root.toLowerCase(), mapped.toLowerCase());
  assert.equal(resolve(s.identity.profileRoot).toLowerCase(), resolve(s.data, 'profile-v2').toLowerCase());
  const candidate = resolve(root, name), suffix = relative(root, candidate);
  assert(suffix && suffix !== '..' && !suffix.startsWith('..' + sep) && !isAbsolute(suffix), 'profile child path required');
  const pieces = suffix.split(sep);
  for (let i = 1; i <= pieces.length; i++) {
    const child = join(root, ...pieces.slice(0, i));
    try { assert(!(await lstat(child)).isSymbolicLink(), 'nested reparse point forbidden'); }
    catch (error) { if (error.code !== 'ENOENT' || existing) throw error; }
  }
  return candidate;
}
async function safeMove(from, to) {
  const source = await profilePath(from, true), destination = await profilePath(to);
  await assert.rejects(lstat(destination), error => error.code === 'ENOENT', 'move must not overwrite an existing path');
  await rename(source, destination);
}
async function blockPersistence() {
  const tag = randomUUID(), held = `connections-held-${tag}`, blocker = `connections-blocker-preserved-${tag}`;
  await safeMove('connections', held);
  let blocked = false;
  restoreDirectory = async () => {
    if (blocked) { await safeMove('connections', blocker); blocked = false; }
    await safeMove(held, 'connections'); restoreDirectory = undefined;
  };
  await writeFile(await profilePath('connections'), 'isolated fixture persistence blocker; not a credential', { flag: 'wx' }); blocked = true;
  return { held, blocker, physicalProfile: await realpath(s.data), junctionProfile: s.data };
}
async function exportCurrent(filename, account) {
  const destination = await profilePath(filename);
  // Native's test-only path allowlist uses its C: junction spelling, while all
  // filesystem operations above/below use the verified real D: profile target.
  await advanced(); await s.bridge('test.native-file', { path: resolve(s.data, filename) }); await button('导出凭据文件').click();
  await expect.poll(async () => { try { return (await lstat(destination)).isFile(); } catch { return false; } }).toBe(true);
  const bytes = await readFile(destination), value = JSON.parse(bytes.toString('utf8'));
  // Never put exported plaintext or a secret digest in evidence.
  assert.equal(value.secret, secrets[account]); assert.equal(value.connection.model, metadata[account].model);
  return { filename, account, bytes: bytes.length, nativeFileExists: true };
}
async function importCurrent(filename) {
  await profilePath(filename, true);
  await advanced(); await s.bridge('test.native-file', { path: resolve(s.data, filename) });
  await button('导入凭据文件').click();
  await expect(page().getByRole('region', { name: '确认导入', exact: true })).toBeVisible();
}
async function putInputFixture(database, value, key, reason) {
  inputFixtures.push({ database, key: key ?? value.draftId, reason, beforeExecutionOnly: true, value });
  await s.json('input-fixtures.json', inputFixtures);
  await page().evaluate(({ database, value, key }) => new Promise((resolve, reject) => {
    const request = indexedDB.open(database); request.onerror = () => reject(request.error);
    request.onsuccess = () => { const db = request.result, tx = db.transaction('drafts', 'readwrite');
      if (key === undefined) tx.objectStore('drafts').put(value); else tx.objectStore('drafts').put(value, key);
      tx.oncomplete = () => { db.close(); resolve(); }; tx.onerror = () => { db.close(); reject(tx.error); };
    };
  }), { database, value, key });
}
async function kernel() {
  if (await button('我还不熟悉，逐轮学习').isVisible()) await button('我还不熟悉，逐轮学习').click();
  if (await button('全屏工作区').isVisible()) await button('全屏工作区').click();
  await page().getByRole('tab', { name: '内核编辑', exact: true }).click();
}
async function modelEntry(node, binding, savedId, screenshot) {
  await page().locator(`[data-configure-model="${node}"]`).click();
  const dialog = page().locator('dialog.component-details'); await expect(dialog).toBeVisible();
  await expect(dialog.locator('h2')).toHaveText('LLM Call · ' + node);
  await expect(panel()).toHaveAttribute('data-binding-id', binding);
  await expect(page().getByLabel('选择已保存连接', { exact: true })).toHaveValue(savedId);
  await expect(phase()).toHaveText('已绑定'); await expect(message()).not.toContainText('已取消导入');
  const back = button('返回内核'); await back.scrollIntoViewIfNeeded();
  const box = await back.boundingBox(), viewport = await page().evaluate(() => ({ width: innerWidth, height: innerHeight }));
  assert(box && box.y >= 0 && box.y + box.height <= viewport.height && box.x + box.width <= viewport.width);
  await s.capture(screenshot); await back.click(); await expect(dialog).not.toBeVisible();
  return { node, binding, savedId, box, viewport };
}

try {
  await s.launch(); await countsUnchanged(); await readTutorial(page(), 'connect-model');
  const initialPassed = Object.fromEntries(await Promise.all(['connect-model', 'build-loop'].map(async level => [level, (await s.get(`/api/v1/canvas/levels/${level}/last-passed`)).completion])));
  await s.json('trusted-initial-completions.json', initialPassed);
  await quiet('V03 actual node forms create three real DPAPI accounts', async () => {
    nodes.input = await add('input.current'); nodes.a = await add('llm.call'); nodes.b = await add('llm.call'); nodes.output = await add('output');
    await inspect(nodes.a); await s.resize(1366, 768); await fillNew('A');
    const form = await panel().evaluate(el => ({ height: innerHeight, fields: [...el.querySelectorAll('.connection-fields input,.connection-fields select,[data-action="save-component-connection"]')].map(field => ({ label: field.getAttribute('aria-label') ?? field.textContent, top: field.getBoundingClientRect().top, bottom: field.getBoundingClientRect().bottom })) }));
    assert(form.fields.every(field => field.top >= 0 && field.bottom <= form.height)); await s.capture('01-current-model-full-form');
    ids.A = await newSaved('A'); ids.B = await newSaved('B'); assert.notEqual(ids.A, ids.B);
    await saved(ids.A); await stableReopen(nodes.a); await closeDetails();
    await inspect(nodes.b); ids.C = await newSaved('C'); await closeDetails();
    const draft = await current(); assert.notEqual(bindingId(draft, nodes.a), bindingId(draft, nodes.b));
    await wire(nodes.input, 'text', nodes.a, 'text'); await wire(nodes.a, 'text', nodes.b, 'text'); await wire(nodes.b, 'text', nodes.output, 'text');
    return { ids: { ...ids }, nodes, form };
  });
  let oldRun, oldGrade;
  await s.step('V04 actual two-model Run uses A/C and original exactly-one-call grading fails', async () => {
    oldRun = await run(['A', 'C']); oldGrade = await evaluate('failure'); oldRun.run = await s.get('/api/v1/runs/' + oldRun.id);
    await countsUnchanged(); return { runId: oldRun.id, refs: oldRun.body.bindingRefs, judgment: oldGrade.judgment };
  });
  await quiet('V04 account-only rotation preserves graph/method; normal modal close preserves exact selection/ref', async () => {
    const before = await current(), methodHash = await compile(before);
    await inspect(nodes.a); await saved(ids.B); await stableReopen(nodes.a); await closeDetails();
    assert.deepEqual((await current()).graph, before.graph); assert.equal(await compile(await current()), methodHash);
    assert.deepEqual(await s.get('/api/v1/runs/' + oldRun.id), oldRun.run); return { methodHash };
  });
  await s.step('V04 same metadata different account B dispatches B/C', async () => ({ runId: (await run(['B', 'C'])).id }));
  await quiet('V04 two bindings select one saved item independently', async () => {
    await inspect(nodes.a); await saved(ids.A); await closeDetails(); await inspect(nodes.b); await saved(ids.A); await closeDetails();
    const draft = await current(), a = await bindingStatus(bindingId(draft, nodes.a)), b = await bindingStatus(bindingId(draft, nodes.b));
    assert.notEqual(a.target.bindingId, b.target.bindingId); assert(a.binding && b.binding); return { a, b };
  });
  await s.step('V04 shared saved item still dispatches two independent bindings', async () => ({ runId: (await run(['A', 'A'])).id }));
  await quiet('V05/06 unbind survives true host restart, peer and saved files remain', async () => {
    const draft = await current(), a = bindingId(draft, nodes.a), b = bindingId(draft, nodes.b), peer = await bindingStatus(b);
    await inspect(nodes.a); await advanced(); await button('解绑当前组件').click(); await expect(phase()).toHaveText('待绑定'); await closeDetails();
    assert.equal((await current()).connectionSelections[a].preference.autoRestore, false); assert.deepEqual(await bindingStatus(b), peer);
    assert((await list()).some(item => item.id === ids.A)); await restart('02-unbind-cold-restart');
    await inspect(nodes.a); await expect(phase()).toHaveText('待绑定'); await expect(page().getByRole('checkbox', { name: '记住连接（当前 Windows 用户加密保存）', exact: true })).not.toBeChecked(); await closeDetails();
    await inspect(nodes.b); await expect(phase()).toHaveText('已绑定'); await expect(page().getByLabel('选择已保存连接')).toHaveValue(ids.A); await saved(ids.C); await closeDetails();
    await inspect(nodes.a); await saved(ids.A); await closeDetails(); return { a, b, savedIds: (await list()).map(item => item.id) };
  });
  await quiet('V03/05 real DPAPI write failure, failed retry, same-window successful retry preserves binding', async () => {
    await inspect(nodes.a); await fillNew('A'); const paths = await blockPersistence();
    try {
      await button('保存配置').click(); await expect(message()).toContainText('加密保存未完成'); await expect(button('仅重试加密保存')).toBeVisible();
      const id = await panel().getAttribute('data-binding-id'), bound = await bindingStatus(id); assert(bound.binding);
      await s.capture('03-dpapi-write-failure'); await button('仅重试加密保存').click(); await expect(button('仅重试加密保存')).toBeEnabled();
      await expect(message()).toContainText('加密保存未完成'); assert.deepEqual(await bindingStatus(id), bound);
      await restoreDirectory(); await button('仅重试加密保存').click(); await expect(message()).toContainText('已记住连接');
      await expect(message()).not.toContainText('未完成'); await expect(button('仅重试加密保存')).toHaveCount(0); await expect(phase()).toHaveText('已绑定');
      assert.deepEqual(await bindingStatus(id), bound); await s.capture('04-dpapi-retry-success'); await stableReopen(nodes.a); await saved(ids.A); await closeDetails();
      return { paths, bound };
    } finally { if (restoreDirectory) await restoreDirectory(); }
  });
  await quiet('V05 native picker pending cancel and confirmed import are target-local; completed import survives close/export', async () => {
    await inspect(nodes.b); const exported = await exportCurrent('product-C-export.json', 'C'); const b = await bindingStatus(await panel().getAttribute('data-binding-id')); await closeDetails();
    const graph = (await current()).graph; await inspect(nodes.a); const a = await bindingStatus(await panel().getAttribute('data-binding-id'));
    await importCurrent('product-C-export.json'); await s.capture('05-native-import-confirmation'); await button('取消导入').click();
    await expect(page().getByRole('region', { name: '确认导入', exact: true })).toHaveCount(0);
    assert.deepEqual((await current()).graph, graph); assert.deepEqual(await bindingStatus(a.target.bindingId), a); assert.deepEqual(await bindingStatus(b.target.bindingId), b);
    await importCurrent('product-C-export.json'); await button('保留文件配置并绑定').click(); await expect(phase()).toHaveText('已绑定');
    await expect(page().getByRole('region', { name: '确认导入', exact: true })).toHaveCount(0); await stableReopen(nodes.a);
    const confirmedExport = await exportCurrent('product-confirmed-C-export.json', 'C'); assert.deepEqual(await bindingStatus(b.target.bindingId), b);
    await saved(ids.A); await closeDetails(); return { exported, confirmedExport, peer: b };
  });
  await quiet('V06 forget removes exactly B file without revoking either current consumer', async () => {
    await inspect(nodes.a); await saved(ids.B); await closeDetails(); await inspect(nodes.b); await saved(ids.B); await closeDetails();
    const draft = await current(), before = [await bindingStatus(bindingId(draft, nodes.a)), await bindingStatus(bindingId(draft, nodes.b))];
    const files = (await readdir(await profilePath('connections', true))).sort(); await inspect(nodes.a); await advanced(); await button('忘记已保存连接').click();
    await expect(message()).toContainText('当前会话授权保持'); await expect(phase()).toHaveText('已绑定'); await closeDetails();
    assert.deepEqual((await readdir(await profilePath('connections', true))).sort(), files.filter(file => file !== ids.B + '.dpapi'));
    assert.deepEqual([await bindingStatus(bindingId(draft, nodes.a)), await bindingStatus(bindingId(draft, nodes.b))], before); return { forgotten: ids.B, refs: before };
  });
  await s.step('V06 forgotten saved item still has two current authorizations', async () => ({ runId: (await run(['B', 'B'])).id }));
  await quiet('V05/06 forgotten item does not return after host restart; A/C exact restore remains available', async () => {
    await restart('06-forget-cold-restart');
    for (const node of [nodes.a, nodes.b]) { await inspect(node); await expect(phase()).not.toHaveText('已绑定'); await closeDetails(); }
    assert(!(await list()).some(item => item.id === ids.B)); await inspect(nodes.a); ids.B = await newSaved('B'); await saved(ids.A); await closeDetails();
    await inspect(nodes.b); await saved(ids.C); await closeDetails(); await restart('07-exact-A-C-cold-restore');
    for (const [node, id] of [[nodes.a, ids.A], [nodes.b, ids.C]]) { await inspect(node); await expect(phase()).toHaveText('已绑定'); await expect(page().getByLabel('选择已保存连接')).toHaveValue(id); await stableReopen(node); await closeDetails(); }
    assert.deepEqual(await s.get('/api/v1/runs/' + oldRun.id), oldRun.run); return { ids: { ...ids } };
  });
  await quiet('V07 explicit legacy shared input: read/drag/teaching preserve graph, hash, judgment and old Run', async () => {
    const draft = await current(), a = bindingId(draft, nodes.a), b = bindingId(draft, nodes.b), legacy = structuredClone(draft);
    legacy.graph.nodes.find(node => node.id === nodes.b).config.bindingId = a;
    legacy.graph.bindings = legacy.graph.bindings.filter(binding => binding.bindingId !== b);
    legacy.graph.bindings.push({ ...legacy.graph.bindings.find(binding => binding.bindingId === a), bindingId: 'historical-orphan' });
    legacy.connection = (await list()).find(item => item.id === ids.A); legacy.connectionHistory = [legacy.connection, (await list()).find(item => item.id === ids.B)];
    delete legacy.connectionSelections; delete legacy.connectionHistoryByBinding;
    await putInputFixture('agent-learning-workbench-v2', legacy, `${workspaceId}/connect-model`, 'old shared graph + explicit singular A + same-metadata B history + historical orphan; no grade/completion fabricated');
    await page().reload(); await readTutorial(page(), 'connect-model'); const before = await current(), method = await compile(before);
    await inspect(nodes.a); await expect(page().getByLabel('选择已保存连接')).toHaveValue(ids.A); await closeDetails(); await inspect(nodes.b); await closeDetails();
    await button('适配画布').click(); const handle = page().locator(`[data-node-id="${nodes.a}"] header`), box = await handle.boundingBox(); assert(box);
    await page().mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page().mouse.down(); await page().mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 35, { steps: 8 }); await page().mouse.up();
    await expect.poll(async () => JSON.stringify((await current()).editorState.positions)).not.toBe(JSON.stringify(before.editorState.positions));
    await button('更多教学').click(); await expect(page().locator('dialog.tutorial-player')).toBeVisible(); await page().keyboard.press('Escape');
    assert.deepEqual((await current()).graph, before.graph); assert.equal(await compile(await current()), method); assert.deepEqual(await s.get('/api/v1/runs/' + oldRun.id), oldRun.run);
    await s.capture('08-legacy-shared-read-only'); return { sharedBinding: a, methodHash: method, oldRunId: oldRun.id, judgment: oldGrade.judgment };
  });
  await quiet('V07 shared import cancel leaves graph untouched; explicit save splits one instance; delete/clear undo preserve stable IDs', async () => {
    const before = await current(), method = await compile(before), oldId = bindingId(before, nodes.a), files = (await list()).map(item => item.id).sort();
    await inspect(nodes.a); await importCurrent('product-C-export.json'); await button('取消导入').click(); await expect(page().getByRole('region', { name: '确认导入' })).toHaveCount(0);
    assert.deepEqual((await current()).graph, before.graph); await saved(ids.A); await closeDetails();
    const split = await current(), newId = bindingId(split, nodes.a); assert.notEqual(newId, oldId); assert.equal(bindingId(split, nodes.b), oldId); assert.notEqual(await compile(split), method);
    await inspect(nodes.a); await saved(ids.B); await closeDetails(); assert.deepEqual((await current()).graph, split.graph);
    const beforeDelete = await current(); await page().locator(`[data-node-id="${nodes.a}"] .canvas-node-delete`).focus(); await page().keyboard.press('Enter');
    await expect.poll(async () => (await current()).graph.bindings.some(binding => binding.bindingId === newId)).toBe(false);
    assert((await current()).graph.bindings.some(binding => binding.bindingId === oldId)); assert((await current()).graph.bindings.some(binding => binding.bindingId === 'historical-orphan'));
    await button('撤销').click(); await expect.poll(async () => (await current()).graph).toEqual(beforeDelete.graph);
    await inspect(nodes.a); await expect(phase()).toHaveText('待绑定'); await closeDetails();
    const beforeClear = await current(); await button('重新搭建 · 清空图').click(); await expect(page().locator('[data-node-id]')).toHaveCount(0);
    assert.deepEqual((await current()).graph.bindings.map(binding => binding.bindingId), ['historical-orphan']);
    await button('撤销').click(); await expect.poll(async () => (await current()).graph).toEqual(beforeClear.graph);
    assert.deepEqual((await list()).map(item => item.id).sort(), files); assert.deepEqual(await s.get('/api/v1/runs/' + oldRun.id), oldRun.run);
    for (const [level, completion] of Object.entries(initialPassed)) assert.deepEqual((await s.get(`/api/v1/canvas/levels/${level}/last-passed`)).completion, completion);
    return { oldId, newId, methodBefore: method, methodAfter: await compile(split), savedIds: files };
  });
  let originalCompletion, completionMap, l4Snapshot;
  await quiet('V08 restore trusted L4 input and configure every model through actual current-node UI', async () => {
    await navigate('构建循环', 'build-loop'); await expect(page().locator('.workbench-notice')).toContainText('外部模型/工具');
    const response = page().waitForResponse(r => r.url().endsWith('/canvas/levels/build-loop/last-passed')); await button('恢复最后通过版').click();
    const initial = await (await response).json(); assert(initial.completion.method.canonicalSolution.nodes.some(node => node.id === 'review'));
    await expect(page().locator('[data-node-id="review"]')).toBeVisible();
    await inspect('call', true); await page().getByText('实例参数与显示名称', { exact: true }).click(); await page().getByLabel('单次输出 token 上限', { exact: true }).fill('1237'); await saved(ids.A); await closeDetails();
    await inspect('review', true); await saved(ids.C); await closeDetails();
    return { initialCompletionMethod: initial.completion.method.methodHash, initialStateOnly: true, actualModelIds: { call: ids.A, review: ids.C } };
  });
  await s.step('V08 actual native L4 two-task completion fixes exact A/C source', async () => {
    for (const [task, accounts, tools] of [['loop-two-pages', ['C', 'A', 'A'], 2], ['loop-three-pages', ['C', 'A', 'A', 'A'], 3]]) {
      await page().getByLabel('选择任务').selectOption(task); await run(accounts, tools); const grade = await evaluate('success'); if (grade.completion) originalCompletion = grade.completion;
    }
    assert(originalCompletion); const method = originalCompletion.method.methodHash;
    await expect.poll(async () => (await s.draft('build-loop')).passedConnectionSelections?.[method]?.model?.preference.savedConnectionId).toBe(ids.A);
    l4Snapshot = await s.draft('build-loop'); completionMap = structuredClone(l4Snapshot.passedConnectionSelections);
    assert.equal(completionMap[method]['review-model'].preference.savedConnectionId, ids.C);
    await s.json('native-completion-source.json', { completion: originalCompletion, selections: completionMap }); return { methodHash: method, completedAt: originalCompletion.completedAt, source: completionMap[method] };
  });
  await quiet('V08 same-method account B without reevaluation cannot rewrite completion A/C', async () => {
    await inspect('call', true); await saved(ids.B); await closeDetails(); assert.deepEqual((await s.draft('build-loop')).graph, l4Snapshot.graph);
    assert.deepEqual((await s.draft('build-loop')).passedConnectionSelections, completionMap);
    assert.deepEqual((await s.get('/api/v1/canvas/levels/build-loop/last-passed')).completion, originalCompletion); return { currentAccount: 'B', sourceAccount: 'A' };
  });
  await s.step('V08 reevaluation under B preserves immutable completion A/C', async () => {
    await page().getByLabel('选择任务').selectOption('loop-two-pages'); await run(['C', 'B', 'B'], 2); const grade = await evaluate('success');
    assert.deepEqual(grade.completion, originalCompletion); assert.deepEqual((await s.draft('build-loop')).passedConnectionSelections, completionMap);
    await countsUnchanged(); return { methodHash: grade.completion.method.methodHash, completedAt: grade.completion.completedAt };
  });
  await quiet('V08 actual L5 per-node forms inherit all exact saved sources with desktop connection identity', async () => {
    await navigate('会话与运行控制', 'session-control'); await kernel(); await expect(page().locator('[data-configure-model]')).toHaveCount(2);
    const identities = [await modelEntry('call', 'model', ids.A, '09-L5-call'), await modelEntry('review', 'review-model', ids.C, '10-L5-review')];
    const draft = (await s.readStore('agent-learning-workspace-v2', 'drafts')).find(value => value.levelId === 'session-control');
    assert.equal(draft.editorState.fieldValues.canvasConnections.model.preference.savedConnectionId, ids.A);
    assert.equal(draft.editorState.fieldValues.canvasConnections['review-model'].preference.savedConnectionId, ids.C);
    const business = (await s.readStore('agent-learning-workspace-v2', 'workspaceIdentity')).find(value => value.key === 'primary');
    assert(business); assert.notEqual(business.workspaceId, workspaceId);
    const bindings = [await bindingStatus('model'), await bindingStatus('review-model')];
    for (const item of bindings) { assert.equal(item.target.workspaceId, s.identity.workspaceId); assert.equal(item.target.documentKey, draft.draftId); assert(item.binding); }
    await expect(page().getByLabel('本次模型调用上限')).toHaveValue('6');
    return { identities, connectionWorkspace: workspaceId, businessWorkspace: business.workspaceId, bindings, sessionControllerRunBoundary: 'covered separately by g01 session.mjs; no Session Run fabricated here' };
  });
  await quiet('V08 native minimum window call/review and long-ID entry preserve identity and reachable return', async () => {
    const dimensions = await s.resize(1008, 661, true), viewport = dimensions.browser;
    await page().locator('.session-workspace').evaluate(el => { el.scrollTop = 0; });
    for (const id of ['call', 'review']) {
      const box = await page().locator(`[data-configure-model="${id}"]`).boundingBox(); assert(box && box.y >= 0 && box.y + box.height <= viewport.height && box.x + box.width <= viewport.width);
    }
    await s.capture('11-L5-minimum-kernel'); await modelEntry('call', 'model', ids.A, '12-L5-minimum-call'); await modelEntry('review', 'review-model', ids.C, '13-L5-minimum-review');
    const draft = (await s.readStore('agent-learning-workspace-v2', 'drafts')).find(value => value.levelId === 'session-control'), longId = 'review-with-a-long-stable-component-identifier-'.repeat(4).slice(0, 160);
    const renamed = JSON.parse(JSON.stringify(draft).replaceAll('"review"', JSON.stringify(longId)));
    await putInputFixture('agent-learning-workspace-v2', renamed, undefined, 'layout-only input fixture: rename review node/references to 160 characters; no progress, Run, grade or completion injection');
    await page().reload(); await kernel(); const entry = page().locator(`[data-configure-model="${longId}"]`); await entry.scrollIntoViewIfNeeded();
    const geometry = await entry.evaluate(el => ({ width: innerWidth, rect: el.getBoundingClientRect().toJSON(), client: el.clientWidth, scroll: el.scrollWidth, display: getComputedStyle(el).display }));
    assert(geometry.rect.left >= 0 && geometry.rect.right <= geometry.width && geometry.scroll <= geometry.client); assert.equal(geometry.display, 'block');
    await s.capture('14-L5-minimum-long-id'); const identity = await modelEntry(longId, 'review-model', ids.C, '15-L5-minimum-long-id-dialog');
    assert.deepEqual((await s.get('/api/v1/canvas/levels/build-loop/last-passed')).completion, originalCompletion); return { dimensions, geometry, identity };
  });
  const finalState = await countsUnchanged(); generations.push({ generation, counts: finalState.counts, expectedCounts });
  await s.json(`fixture-generation-${generation}.json`, finalState);
  assert.deepEqual(s.errors, []); assert.deepEqual(s.external, []);
  await s.close(); await cp(join(s.out, 'native-events.jsonl'), join(s.out, `native-events-generation-${generation}.jsonl`));
  const captures = [];
  for (const name of await readdir(s.out)) if (name.endsWith('.png')) captures.push({ name, sha256: hash(await readFile(join(s.out, name))) });
  const nativeEvents = await readFile(join(s.data, 'native-events.jsonl'), 'utf8');
  for (const secret of Object.values(secrets)) assert(!nativeEvents.includes(secret), 'native log leaked fixture secret');
  assert((nativeEvents.match(/native-picker-selected/g) ?? []).length >= 5, 'real owned native file dialogs must have completed');
  await s.json('result.json', { status: 'pass', surface: 'actual product renderer + WebView2 host + CurrentUser DPAPI + closed fixture backend', identity: s.identity, bundle: s.bundle, steps: s.actions, ids, generations, captures, realExternalCalls: 0,
    limitations: ['Only explicit fixture model/tool Runs dispatch; no external model/webpage dispatch. Not an OS-wide network sandbox.', 'Pending native import cancel/confirmed-import close/export are exercised; inflight picker/confirm races and expiration retain n02/n03 targeted evidence, not claimed rerun.', 'Session activeRun/queue/history/recovery final native journey belongs to g01 session.mjs; this journey verifies L4 completion provenance, every L5 model entry and distinct workspace identities.', 'Legacy graph and long node ID are recorded input fixtures, never fabricated completion evidence.', 'test.capture is host WebView2 renderer capture; desktop composition/DPI claims require the separate g01 physical gate.'] });
} catch (error) {
  if (s.page) { await s.capture('failure').catch(() => {}); await s.json('fatal.json', { error: String(error), stack: error.stack, generation, expectedCounts, steps: s.actions, errors: s.errors }); }
  throw error;
} finally {
  if (restoreDirectory) await restoreDirectory();
  await s.cleanup();
}
