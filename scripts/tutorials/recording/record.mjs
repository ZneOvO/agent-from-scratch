/* global window, document, fetch, indexedDB, localStorage, Buffer, structuredClone */
// Records the tutorial clips from the real product (0.4.0 interface). Each clip drives the actual renderer
// with real pointer and keyboard events against the isolated service in ./server.ts, captures the frames
// Chromium produced, crops them to measured regions and encodes them. Nothing on screen is replaced or
// drawn in, except a pointer marker that follows the real pointer events.
//
//   node scripts/tutorials/recording/record.mjs [clip,clip…]
//
// Needs: the service from ./server.ts running; TUTORIAL_RECORD_ROOT (output directory); TUTORIAL_FFMPEG;
// TUTORIAL_PYTHON (a Python with Pillow). Optional: TUTORIAL_BROWSER_CHANNEL, TUTORIAL_RECORD_PORT.
import { chromium, expect } from '@playwright/test';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { spawnSync, execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { readTutorial } from '../../../tests/integration/canvas-onboarding-gate/read-tutorial.mjs';
import { encodeRecording, ffmpeg } from '../encode-recording.mjs';

const sourceCommit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
// A clip claims to show this commit's interface, so the product source must be exactly that commit.
if (execFileSync('git', ['status', '--porcelain', '--', 'apps/web/src', 'apps/server', 'packages'], { encoding: 'utf8' }).trim()) throw Error('Product source has uncommitted changes; commit before recording.');
const root = process.env.TUTORIAL_RECORD_ROOT, python = process.env.TUTORIAL_PYTHON;
if (!root || !python) throw Error('Set TUTORIAL_RECORD_ROOT and TUTORIAL_PYTHON.');
const origin = `http://127.0.0.1:${process.env.TUTORIAL_RECORD_PORT ?? 5295}`;
const browser = await chromium.launch({ headless: true, ...(process.env.TUTORIAL_BROWSER_CHANNEL ? { channel: process.env.TUTORIAL_BROWSER_CHANNEL } : {}) });
await mkdir(root, { recursive: true });
const button = (p, name) => p.getByRole('button', { name, exact: true });
const tab = (p, name) => p.getByRole('tab', { name, exact: true });

async function open(level, prepareDraft) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await context.newPage(), errors = [], external = [];
  await context.route('**/*', r => { if (new URL(r.request().url()).hostname !== '127.0.0.1') { external.push(r.request().url()); return r.abort(); } return r.continue(); });
  // The desktop host's bridge, answered by the service's in-memory connection store.
  await context.addInitScript(() => { const listeners = new Set(); window.chrome = { webview: { addEventListener: (_, fn) => listeners.add(fn), removeEventListener: (_, fn) => listeners.delete(fn), postMessage: async message => { const response = await fetch('/fixture-bridge', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ method: message.method, payload: message.payload }) }); const value = await response.json(); for (const fn of listeners) fn({ data: { v: 1, id: message.id, type: 'result', ok: response.ok, value } }); } } }; });
  // Failed API calls are kept with the clip: a banner on screen should be traceable to the request behind it.
  const apiFailures = []; page.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400 && !r.url().endsWith('/api/v1/session')) apiFailures.push({ at: Date.now(), status: r.status(), method: r.request().method(), path: new URL(r.url()).pathname }); });
  page.on('pageerror', e => errors.push(e.message)); await page.goto(origin); await readTutorial(page, 'connect-model');
  const baseline = await (await page.request.get(origin + '/fixture-baseline')).json();
  if (prepareDraft) prepareDraft(baseline.drafts[level]);
  await page.evaluate(b => new Promise((resolve, reject) => { const r = indexedDB.open('agent-learning-workbench-v2'); r.onerror = () => reject(r.error); r.onsuccess = () => { const db = r.result, tx = db.transaction('drafts', 'readwrite'); for (const [id, draft] of Object.entries(b.drafts)) tx.objectStore('drafts').put(draft, `${b.workspaceId}/${id}`); tx.oncomplete = () => { db.close(); localStorage.setItem('agent-learning-selected-level', b.level); resolve(); }; }; }), { ...baseline, level });
  await page.reload(); await readTutorial(page, level); await expect(button(page, '打开目录')).toBeEnabled();
  if (level !== 'session-control') await expect(page.locator('.canvas-node[data-node-id]')).toHaveCount(baseline.drafts[level].graph.nodes.length);
  await installPointer(page);
  return { context, page, errors, external, apiFailures, baseline, pointer: { x: 720, y: 450 } };
}
async function installPointer(page) { await page.evaluate(() => { const p = document.createElement('div'); p.id = 'recording-pointer'; p.setAttribute('aria-hidden', 'true'); p.style.cssText = 'position:fixed;left:0;top:0;width:23px;height:30px;z-index:2147483647;pointer-events:none;display:none;filter:drop-shadow(0 1px 2px #0006)'; p.innerHTML = '<svg width="23" height="30" viewBox="0 0 30 36"><path d="M3 2v28l8-8 6 12 6-3-6-12h11Z" fill="#111827" stroke="white" stroke-width="2"/></svg>'; document.body.append(p); document.addEventListener('pointermove', e => { const host = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body; if (p.parentElement !== host) host.append(p); p.style.display = 'block'; p.style.left = e.clientX + 'px'; p.style.top = e.clientY + 'px'; }, true); }); }
async function center(locator) { await locator.scrollIntoViewIfNeeded(); const b = await locator.boundingBox(); if (!b) throw Error('Missing action target'); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }
async function move(state, to) { const from = { ...state.pointer }; for (let i = 1; i <= 14; i++) { const p = { x: from.x + (to.x - from.x) * i / 14, y: from.y + (to.y - from.y) * i / 14 }; await state.page.mouse.move(p.x, p.y); await state.page.waitForTimeout(22); } state.pointer = to; }
async function tap(state, locator, double = false) { await move(state, await center(locator)); await state.page.waitForTimeout(180); if (double) await state.page.mouse.dblclick(state.pointer.x, state.pointer.y, { delay: 130 }); else await state.page.mouse.click(state.pointer.x, state.pointer.y, { delay: 100 }); if (state.cameraAfterTap) await state.cameraAfterTap(); await state.page.waitForTimeout(350); }
async function type(state, label, value) { const input = state.page.getByLabel(label, { exact: true }); await tap(state, input); await input.press('ControlOrMeta+A'); await input.pressSequentially(value, { delay: 45 }); await state.page.waitForTimeout(400); }
async function choose(state, label, value) { const input = state.page.getByLabel(label); await tap(state, input); await input.selectOption(value); await input.press('Escape'); await state.page.waitForTimeout(450); }
/** Connects the level's model to the saved example connection, through run settings and the real component panel. Not recorded. */
async function bindDefault(state) {
  const p = state.page;
  await button(p, '运行设置').click(); await p.locator('[data-settings="limits"] .run-settings-models button').first().click(); await expect(p.locator('.component-details')).toBeVisible();
  if ((await p.locator('.connection-phase').textContent()) !== '已连接') { await button(p, '已保存连接').click(); await p.getByLabel('选择已保存连接').selectOption('alpha'); await button(p, '保存并连接').click(); await expect(p.locator('.connection-phase')).toHaveText('已连接'); }
  await button(p, '关闭组件详情').click(); await expect(p.locator('.component-details')).toHaveCount(0);
  if (await p.locator('dialog[open]').count()) await p.keyboard.press('Escape');
}

async function record(id, state, size, initialTarget, posterPhase, action) {
  const dir = join(root, id); await mkdir(dir, { recursive: true }); const { page } = state, viewport = page.viewportSize(), frames = [], pending = [], phases = [], regions = []; let camera, recording = false, cameraTransition = false;
  /** Points the camera at what the selectors measure, at the clip's aspect ratio, never beyond the viewport. */
  async function frameRegion(selectors, label, padding = 10, align = 'center', textOnly = false) {
    const boxes = await page.locator(selectors).evaluateAll((nodes, textOnly) => nodes.filter(n => n.getClientRects().length).flatMap(n => { if (!textOnly) return [n.getBoundingClientRect().toJSON()]; const walker = document.createTreeWalker(n, 4), rects = []; let text; while ((text = walker.nextNode())) { if (!text.textContent.trim()) continue; const range = document.createRange(); range.selectNodeContents(text); for (const rect of range.getClientRects()) if (rect.width && rect.height) rects.push(rect.toJSON()); } return rects; }), textOnly);
    if (!boxes.length) throw Error('No camera target ' + selectors);
    const left = Math.min(...boxes.map(b => b.x)), top = Math.min(...boxes.map(b => b.y)), right = Math.max(...boxes.map(b => b.right)), bottom = Math.max(...boxes.map(b => b.bottom)), ratio = size[0] / size[1];
    let width = Math.max(600, right - left + padding * 2), height = bottom - top + padding * 2;
    if (width / height < ratio) width = height * ratio; else height = width / ratio;
    if (width > viewport.width) { width = viewport.width; height = width / ratio; }
    if (height > viewport.height) { height = viewport.height; width = height * ratio; }
    camera = { x: Math.round(Math.max(0, Math.min(viewport.width - width, (left + right - width) / 2))), y: Math.round(Math.max(0, Math.min(viewport.height - height, align === 'bottom' ? bottom + padding - height : align === 'top' ? top - padding : (top + bottom - height) / 2))), width: Math.floor(width), height: Math.floor(height) };
    regions.push({ label, selectors, camera: { ...camera }, targets: boxes, atFrame: frames.length });
    if (recording) { await page.mouse.move(state.pointer.x + 1, state.pointer.y); await page.waitForTimeout(100); }
    return camera;
  }
  const form = () => frameRegion('.component-details .detail-heading,.component-details .detail-tabs,.component-details .detail-intro,.connection-title,.connection-fields,.connection-message', 'component identity and connection form');
  await frameRegion(initialTarget, 'entry context');
  // After each tap the camera follows whatever now holds the interaction: the component details, a dialog, or the entry view again.
  let followed = false; state.cameraAfterTap = async () => {
    const connection = page.locator('.component-details .component-connection'), settings = page.locator('dialog.task-settings-dialog[open]'), verdict = page.locator('dialog.workbench-result[open]'), session = page.locator('dialog.session-dialog[open]');
    if (state.manualCamera) return;
    if (await verdict.count()) { followed = true; await frameRegion('dialog.workbench-result', 'evaluation verdict', 40); }
    else if (await settings.count()) { followed = true; await frameRegion('dialog.task-settings-dialog', 'shared settings dialog', 16); }
    else if (await session.count()) { followed = true; await frameRegion('dialog.session-dialog', 'session dialog', 16); }
    else if (await connection.count()) { followed = true; await form(); }
    else if (followed) { followed = false; await frameRegion(initialTarget, 'return to entry context'); }
  };
  async function transition(action) { cameraTransition = true; try { await action(); } finally { cameraTransition = false; await page.mouse.move(state.pointer.x + 1, state.pointer.y); await page.waitForTimeout(100); } }
  const cdp = await state.context.newCDPSession(page);
  cdp.on('Page.screencastFrame', event => { void cdp.send('Page.screencastFrameAck', { sessionId: event.sessionId }); if (!recording) return; const file = join(dir, `frame-${String(frames.length).padStart(5, '0')}.jpg`); frames.push({ file, t: event.metadata.timestamp, camera: { ...camera }, cameraTransition }); pending.push(writeFile(file, Buffer.from(event.data, 'base64'))); });
  async function mark(name) { await page.waitForTimeout(1300); phases.push({ name, frame: frames.length - 1, seconds: frames.length ? frames.at(-1).t - frames[0].t : 0, camera: { ...camera } }); await page.screenshot({ path: join(dir, 'raw-' + name + '.png') }); }
  recording = true; await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: viewport.width, maxHeight: viewport.height, everyNthFrame: 1 });
  try { await mark('start'); await action({ page, mark, form, frameRegion, transition }); await mark('result'); }
  catch (e) { await page.screenshot({ path: join(dir, 'failure.png') }); await writeFile(join(dir, 'failure.json'), JSON.stringify({ error: e.message, phases, regions, errors: state.errors, body: (await page.locator('body').innerText()).slice(0, 18000) }, null, 2)); throw e; }
  finally { recording = false; await cdp.send('Page.stopScreencast'); await Promise.all(pending); await writeFile(join(dir, 'capture.json'), JSON.stringify({ id, sourceCommit, frames, phases, regions, rawSize: [viewport.width, viewport.height], encodedSize: size, surface: 'headless Chromium, production renderer from source, isolated real backend, simulated host connection store', annotation: 'Only a pointer marker is added; it follows the actual pointer events. No controls or content are replaced.' }, null, 2)); }
  const focused = spawnSync(python, ['-X', 'utf8', 'scripts/tutorials/recording/focus-frames.py', join(dir, 'capture.json')], { encoding: 'utf8' }); await writeFile(join(dir, 'focus.log'), focused.stdout + focused.stderr); if (focused.status !== 0) throw Error(focused.stderr);
  const output = join(dir, id + '.webm'); const encoded = await encodeRecording({ frames: JSON.parse(await readFile(join(dir, 'focused.json'), 'utf8')), output, log: join(dir, 'encoder.log') });
  const phase = phases.find(p => p.name === posterPhase); if (!phase) throw Error('Unknown poster phase ' + posterPhase);
  const poster = spawnSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-ss', String(Math.min(encoded.duration - .2, phase.seconds + .3)), '-i', output, '-frames:v', '1', join(dir, id + '-poster.png')], { encoding: 'utf8' }); if (poster.status !== 0) throw Error(poster.stderr);
  const service = await (await page.request.get(origin + '/fixture-state')).json(); expect(service.real).toEqual({ model: 0, webpage: 0 }); expect(state.errors).toEqual([]); expect(state.external).toEqual([]);
  await writeFile(join(dir, 'recording.json'), JSON.stringify({ id, sourceCommit, output, encoded, posterPhase, phases, regions, counts: service.counts, requests: service.requests, bridgeCalls: service.bridgeCalls, errors: state.errors, external: state.external, apiFailures: state.apiFailures, real: service.real }, null, 2)); await state.context.close(); console.log(JSON.stringify({ id, frames: frames.length, duration: encoded.duration, output }));
}

const emptyGraph = draft => { draft.graph.nodes = []; draft.graph.edges = []; draft.editorState.positions = {}; draft.editorState.displayNames = {}; draft.editorState.selectedNodeIds = []; draft.editorState.selectedEdgeIds = []; draft.editorState.edgeCurves = {}; draft.editorState.viewport = { x: 0, y: 0, zoom: 1 }; };
const jobs = {
  'l1-connect': async () => {
    const state = await open('connect-model', emptyGraph), p = state.page; const box = await p.locator('[data-editable-surface]').boundingBox(), y = box.y + 400, xs = [box.x + 190, box.x + 560, box.x + 930]; // low enough to keep the guide card out of the close shot
    const drop = async (kind, x, dwell = 0) => { const source = await center(p.locator(`[data-add="${kind}"]`)); await move(state, source); await p.mouse.down(); await move(state, { x: source.x + 24, y: source.y + 12 }); await p.waitForTimeout(dwell); await move(state, { x, y }); await p.waitForTimeout(dwell); await p.mouse.up(); await p.waitForTimeout(600); return p.locator(`.canvas-node[data-node-id^="${kind.replaceAll('.', '-')}-"]`).getAttribute('data-node-id'); };
    const input = await drop('input.current', xs[0]), output = await drop('output', xs[2]);
    await p.locator('.canvas-surface').click({ position: { x: 40, y: box.height - 120 } }); // clear the selection ring before filming
    await record('l1-connect', state, [1120, 520], '.canvas-shelf-item,.canvas-node[data-node-id]', 'connected', async ({ page, mark, frameRegion, transition }) => {
      const model = await drop('llm.call', xs[1], 750); await mark('placed');
      await transition(() => frameRegion('.canvas-node[data-node-id]', 'three components and their sockets', 60));
      for (const [from, to] of [[input, model], [model, output]]) { const a = await center(page.locator(`[data-port="${from}:output:text"]`)), b = await center(page.locator(`[data-port="${to}:input:text"]`)); await move(state, a); await page.mouse.down(); await move(state, b); await page.waitForTimeout(700); await page.mouse.up(); await page.waitForTimeout(1100); }
      await expect(page.locator('.react-flow__edge')).toHaveCount(2); await mark('connected');
    });
  },
  'l1-connection': async () => {
    const state = await open('connect-model', emptyGraph), p = state.page; await p.locator('[data-add="llm.call"]').click(); await button(p, '适配画布').click(); await p.waitForTimeout(500);
    const id = await p.locator('.canvas-node[data-node-id]').getAttribute('data-node-id'), node = p.locator(`.canvas-node[data-node-id="${id}"] header`);
    await record('l1-connection', state, [960, 680], `.canvas-node[data-node-id="${id}"]`, 'filled', async ({ page, mark, form }) => {
      // New connection: the service, model name and address come filled in; the learner pastes a key.
      await tap(state, node, true); await expect(page.locator('.component-details')).toBeVisible(); await tap(state, button(page, '新连接')); await form(); await mark('full-form');
      await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue('deepseek-flash');
      await type(state, 'API key', 'demo-key-not-valid');
      await tap(state, page.locator('.connection-check input')); await expect(page.locator('.connection-check input')).toBeChecked(); await form(); await mark('filled');
      await tap(state, button(page, '保存并连接')); await expect(page.locator('.connection-phase')).toHaveText('已连接'); await expect(page.locator('.connection-message')).toContainText('已连接'); await form(); await mark('connected');
    });
  },
  'l1-connection-independent': async () => {
    const state = await open('connect-model', draft => { const a = draft.graph.nodes.find(n => n.kind === 'llm.call'), b = structuredClone(a); a.id = 'first'; a.config.bindingId = 'first-model'; b.id = 'second'; b.config.bindingId = 'second-model'; draft.graph.nodes = [a, b]; draft.graph.edges = []; draft.graph.bindings = ['first-model', 'second-model'].map(bindingId => ({ ...structuredClone(draft.graph.bindings[0]), bindingId })); draft.connectionSelections = Object.fromEntries(draft.graph.bindings.map(binding => [binding.bindingId, { connection: { ...draft.connection, id: binding.bindingId, options: binding.options }, preference: { savedConnectionId: null, autoRestore: false } }])); draft.editorState.positions = { first: { x: 130, y: 200 }, second: { x: 480, y: 200 } }; draft.editorState.displayNames = { first: 'LLM A', second: 'LLM B' }; draft.editorState.viewport = { x: 0, y: 0, zoom: 1 }; draft.editorState.selectedNodeIds = []; draft.editorState.edgeCurves = {}; });
    await record('l1-connection-independent', state, [960, 680], '.canvas-node[data-node-id]', 'b-beta', async ({ page, mark, form }) => {
      const close = () => tap(state, button(page, '关闭组件详情'));
      async function inspect(id) { await tap(state, page.locator(`.canvas-node[data-node-id="${id}"] header`), true); await expect(page.locator('.component-details .detail-heading h2')).toHaveText(id === 'first' ? 'LLM A' : 'LLM B'); await form(); }
      async function select(saved) { await tap(state, button(page, '已保存连接')); await choose(state, '选择已保存连接', saved); await form(); await tap(state, button(page, '保存并连接')); await expect(page.locator('.connection-phase')).toHaveText('已连接'); await form(); }
      await inspect('first'); await select('alpha'); await mark('a-alpha'); const aBinding = await page.locator('.component-connection').getAttribute('data-binding-id'); await close();
      await inspect('second'); await select('beta'); await mark('b-beta'); const bBinding = await page.locator('.component-connection').getAttribute('data-binding-id'); expect(aBinding).not.toBe(bBinding); await close();
      await inspect('first'); await expect(page.getByLabel('选择已保存连接')).toHaveValue('alpha'); await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue('deepseek-flash'); await mark('a-unchanged'); await close();
      await inspect('second'); await expect(page.getByLabel('选择已保存连接')).toHaveValue('beta'); await select('alpha'); await mark('b-reuses-alpha'); await close();
      for (const id of ['first', 'second']) { await inspect(id); await expect(page.getByLabel('选择已保存连接')).toHaveValue('alpha'); await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue('deepseek-flash'); await expect(page.locator('.connection-phase')).toHaveText('已连接'); await mark(id === 'first' ? 'reopened-a' : 'reopened-b'); if (id === 'first') await close(); }
      const service = await (await page.request.get(origin + '/fixture-state')).json(); expect(service.saved.find(x => x.id === 'beta').model).toBe('fixture-second');
    });
  },
  'l2-history': async () => {
    const state = await open('compose-messages'); await bindDefault(state); const p = state.page; await button(p, '适配画布').click(); await p.waitForTimeout(500);
    await record('l2-history', state, [960, 680], '.workbench-guide,.canvas-node[data-node-id]', 'real-history', async ({ page, mark, frameRegion }) => {
      state.manualCamera = true;
      await frameRegion('.workbench-status,.workbench-actions', 'run this round\'s question', 16, 'top'); await tap(state, button(page, '运行'));
      await expect(page.locator('.workbench-output>details>summary').first()).toContainText('可以评测了'); await frameRegion('.result-rail-head,.workbench-output > details:first-of-type', 'the question and the reply', 16); await mark('run-complete');
      state.manualCamera = false;
      // The verdict opens a moment after the click, so the camera is pointed at it once it is there.
      await tap(state, button(page, '评测本次结果')); await expect(page.locator('dialog.workbench-result')).toContainText('练习通过'); await frameRegion('dialog.workbench-result', 'evaluation verdict', 40); await mark('evaluated');
      await tap(state, page.locator('dialog.workbench-result').getByRole('button', { name: '把这次问答加入历史', exact: true })); await expect(page.locator('dialog.task-settings-dialog')).toBeVisible(); await mark('input-dialog');
      await tap(state, button(page, '把这次问答加入历史，进入下一轮')); await expect(page.locator('[data-settings=input]')).toContainText('之前加入的对话 · 2 条');
      await tap(state, page.locator('[data-settings=input] details>summary').filter({ hasText: '之前加入的对话' })); await mark('real-history');
      await expect(page.getByLabel('历史消息 1', { exact: true })).not.toHaveValue(''); await expect(page.getByLabel('历史消息 2', { exact: true })).not.toHaveValue(''); await expect(page.getByLabel('本轮用户消息', { exact: true })).toHaveValue('');
      state.manualCamera = true;
      await tap(state, page.locator('dialog.task-settings-dialog').getByRole('button', { name: '关闭', exact: true })); await frameRegion('.workbench-heading .workbench-title,.workbench-heading .workbench-stage,.workbench-guide', 'next round', 16, 'top'); await expect(page.locator('.workbench-stage')).toContainText('2/4'); await mark('next-round');
      await tap(state, button(page, '查看任务')); await frameRegion('dialog.task-reader', 'the task now carries the history', 16); await expect(page.locator('dialog.task-reader')).toContainText('之前加入的对话 · 2 条'); await mark('task-history');
    });
  },
  'l3-results': async () => {
    const state = await open('call-tools'); await bindDefault(state); const p = state.page; await button(p, '适配画布').click(); await p.waitForTimeout(500);
    await record('l3-results', state, [960, 680], '.canvas-node[data-node-id="tool"],.canvas-node[data-node-id="output"]', 'source-url', async ({ page, mark, frameRegion }) => {
      state.manualCamera = true; const details = page.locator('.component-details');
      await frameRegion('.workbench-status,.workbench-actions', 'run the connected tool graph', 16, 'top'); await tap(state, button(page, '运行'));
      await expect(page.locator('.workbench-output>details>summary').first()).toContainText('可以评测了'); if (await page.locator('.result-rail').count()) await tap(state, button(page, '收起结果'));
      await frameRegion('.canvas-node[data-node-id="tool"],.canvas-node[data-node-id="output"]', 'tool results reach the actual output', 40); await mark('run-complete');
      await tap(state, page.locator('.canvas-node[data-node-id="tool"] header'), true); await expect(details).toBeVisible(); await tap(state, tab(page, '本轮详情'));
      // The panel is a narrow column: each shot frames the part being read, not the whole column.
      const call = details.locator('.detail-conversation').first(); await expect(call).toContainText('工具请求：read_webpage');
      await frameRegion('.component-details .detail-heading,.component-details .detail-tabs,.component-details .detail-conversation', 'the request the model made: which page to read', 12, 'top'); await mark('tool-request');
      const content = call.locator('summary').filter({ hasText: /^内容/ }).first(); await content.scrollIntoViewIfNeeded(); if (await content.locator('..').getAttribute('open') === null) await tap(state, content);
      await details.locator('.detail-property').filter({ has: page.getByText('title', { exact: true }) }).last().scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
      await frameRegion('.component-details .detail-conversation .detail-property:has(> strong:text-is("requestedUrl")),.component-details .detail-conversation .detail-property:has(> strong:text-is("finalUrl")),.component-details .detail-conversation .detail-property:has(> strong:text-is("title"))', 'the page that was read', 24); await mark('source-url');
      await frameRegion('.component-details .detail-heading,.canvas-toolbar', 'close the details', 12); await tap(state, button(page, '关闭组件详情')); await frameRegion('.canvas-toolbar', 'open the results from the toolbar', 40, 'bottom'); await tap(state, page.locator('[data-action=toggle-results]')); await expect(page.locator('.result-rail')).toBeVisible(); await frameRegion('.result-rail-head,.workbench-output > details:first-of-type', 'the same content in the results', 12, 'top');
      for (let round = 0; round < 3; round++) for (const summary of await page.locator('.workbench-output > details:first-of-type details:not([open]) > summary').all()) { if (!/^(收到的结果|result|0|value|第 1 项)/.test((await summary.textContent()) ?? '')) continue; await summary.scrollIntoViewIfNeeded(); await page.waitForTimeout(200); await tap(state, summary); }
      await page.locator('.workbench-output .detail-property').filter({ has: page.getByText('title', { exact: true }) }).last().scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
      await frameRegion('.workbench-output .detail-property:has(> strong:text-is("requestedUrl")),.workbench-output .detail-property:has(> strong:text-is("finalUrl")),.workbench-output .detail-property:has(> strong:text-is("title"))', 'the actual output received the same page', 24); await mark('output-same');
    });
  },
  'l4-layers': async () => {
    // The level 4 graph is too large to read whole. The initial viewport (layout only, not a change to the
    // work) puts two connected components just above the toolbar, so the layer buttons and the ports share a shot.
    let focus = [];
    const state = await open('build-loop', draft => { focus = ['history.loop', 'llm.call'].map(kind => draft.graph.nodes.find(n => n.kind === kind).id); const at = focus.map(id => draft.editorState.positions[id]), zoom = .9, left = Math.min(...at.map(a => a.x)), right = Math.max(...at.map(a => a.x)) + 264, bottom = Math.max(...at.map(a => a.y)) + 280; draft.editorState.viewport = { x: 590 - (left + right) / 2 * zoom, y: 742 - bottom * zoom, zoom }; draft.editorState.selectedNodeIds = []; draft.editorState.selectedEdgeIds = []; }), p = state.page;
    await p.locator('.canvas-view-menu > summary').click(); await p.getByLabel('显示执行端口', { exact: true }).uncheck(); await p.locator('.canvas-view-menu').evaluate(menu => { menu.open = false; }); await p.waitForTimeout(400);
    await record('l4-layers', state, [1120, 620], '.canvas-toolbar,' + focus.map(id => `.canvas-node[data-node-id="${id}"]`).join(','), 'control', async ({ page, mark }) => {
      await tap(state, button(page, '数据')); await mark('data'); await tap(state, button(page, '执行')); await expect(page.locator('.canvas-port.control-port')).not.toHaveCount(0); await mark('control'); await tap(state, button(page, '全部')); await mark('both');
    });
  },
  'l5-sessions': async () => {
    const state = await open('session-control'), p = state.page; await tab(p, '会话').click();
    await record('l5-sessions', state, [1120, 620], '.session-list h3,.session-list button,.session-main', 'back-to-a', async ({ page, mark, frameRegion }) => {
      state.manualCamera = true; const identity = () => frameRegion('.session-list h3,.session-list button,.session-main > .session-toolbar,.session-main > p,.session-chat', 'which session is selected', 16, 'top');
      async function create(name, topic) { await identity(); await tap(state, button(page, '新建会话')); await frameRegion('dialog.session-dialog', 'create a session', 16); await type(state, '会话名称', name); await choose(state, '主题', topic); await tap(state, page.getByRole('dialog', { name: '新建会话' }).getByRole('button', { name: '确定', exact: true })); await expect(page.locator('.session-main h3').first()).toHaveText(name); await identity(); await mark(name.startsWith('A') ? 'created-a' : 'created-b'); }
      // The example text fills the box; saving keeps it in this session without running.
      async function prepared(subject) { await page.locator('.session-inputs').scrollIntoViewIfNeeded(); await frameRegion('.session-inputs', 'this session\'s current task', 16); await tap(state, button(page, '使用示例文字：当前任务')); await frameRegion('dialog.session-dialog', 'the example text', 16); await tap(state, button(page, '填入输入框')); await frameRegion('.session-inputs', 'save the task without running', 16); await expect(page.getByLabel('当前任务文本', { exact: true })).toHaveValue(new RegExp(subject)); await tap(state, button(page, '保存输入，先不运行')); await expect(page.locator('.session-pending')).toContainText(subject); await page.locator('.session-pending').scrollIntoViewIfNeeded(); await frameRegion('[aria-label="输入操作账本"]', 'the saved input waits in this session', 20); }
      await create('A 算术', 'arithmetic'); await prepared('算术'); await mark('prepared-a');
      await page.locator('.session-tab-content').evaluate(panel => { panel.scrollTop = 0; });
      await create('B 条件分支', 'conditionals'); await prepared('条件分支'); await mark('prepared-b');
      await page.locator('.session-tab-content').evaluate(panel => { panel.scrollTop = 0; }); await identity();
      await tap(state, page.locator('.session-list button').filter({ hasText: 'A 算术' })); await expect(page.locator('.session-main h3').first()).toHaveText('A 算术'); await identity(); await mark('back-to-a');
      await expect(page.locator('.session-pending')).toContainText('算术'); await expect(page.locator('.session-pending')).not.toContainText('条件分支'); await page.locator('.session-pending').scrollIntoViewIfNeeded(); await frameRegion('[aria-label="输入操作账本"]', 'A keeps its own saved input', 20); await mark('a-input-retained');
    });
  },
  'l5-model-connection': async () => {
    const state = await open('session-control'), p = state.page; await tab(p, '接线').click();
    // Both LLM Calls start from a saved choice, connected through the real dialog (not recorded).
    for (const [id, saved] of [['call', 'alpha'], ['review', 'beta']]) { await p.locator(`[data-configure-model="${id}"]`).click(); await button(p, '已保存连接').click(); await p.getByLabel('选择已保存连接').selectOption(saved); await button(p, '保存并连接').click(); await expect(p.locator('.connection-phase')).toHaveText('已连接'); await button(p, '回到接线').click(); }
    const before = await (await p.request.get(origin + '/fixture-state')).json(), entries = '.session-tabs,.session-model-connections > button';
    await record('l5-model-connection', state, [960, 680], entries, 'call-full-form', async ({ page, mark, form, frameRegion }) => {
      // The first LLM Call switches to a new connection with a pasted key; the second keeps its own saved one.
      for (const [id, saved] of [['call', 'alpha'], ['review', 'beta']]) {
        await tap(state, page.locator(`[data-configure-model="${id}"]`)); await expect(page.locator('dialog.component-details .detail-heading h2')).toHaveText(/^LLM Call/); await expect(page.getByLabel('选择已保存连接')).toHaveValue(saved); await form(); await mark(id + '-saved-choice');
        if (id === 'call') { await tap(state, button(page, '新连接')); await form(); await mark(id + '-full-form'); await type(state, 'API key', 'demo-' + id + '-key-not-valid'); await form(); }
        await tap(state, button(page, '保存并连接')); await expect(page.locator('.connection-phase')).toHaveText('已连接'); await form(); await mark(id + '-connected');
        state.manualCamera = true; await frameRegion('.detail-footer', 'back to the wiring', 10, 'bottom'); await mark(id + '-return-action'); await tap(state, button(page, '回到接线')); state.manualCamera = false;
        await expect(tab(page, '接线')).toHaveAttribute('aria-selected', 'true'); await expect(page.locator('.session-model-connections > button')).toHaveCount(2); await frameRegion(entries, 'the wiring after ' + id, 20); await mark(id + '-returned');
      }
      const after = await (await page.request.get(origin + '/fixture-state')).json(); expect(after.counts).toEqual(before.counts); expect(after.requests).toEqual(before.requests);
    });
  },
};
try { const chosen = process.argv[2]?.split(',') ?? Object.keys(jobs); for (const id of chosen) { if (!jobs[id]) throw Error('Unknown clip ' + id); await jobs[id](); } } finally { await browser.close(); }
