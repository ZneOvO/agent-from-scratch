/* global window, crypto, fetch, document, indexedDB, requestAnimationFrame */
import { bundleServer } from '../../../scripts/server-bundle.mjs';
import { spawn, execFileSync } from 'node:child_process';
import { readdir, mkdir, readFile, writeFile, link, cp } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createServer } from 'node:net';
import { randomUUID, createHash } from 'node:crypto';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { journey } from '../canvas-workbench/journey.mjs';
import { loopJourney } from './journey.mjs';
const root = process.cwd(), original = resolve(process.argv[2]), revisedExe = resolve(process.argv[3]);
const workspace = join(root, 'release/n07-native-fixture'), bundle = join(workspace, 'bundle');
const output = join(root, 'docs/work-products/first-four-canvas-experience/n07');
await mkdir(bundle, { recursive: true }); await mkdir(output, { recursive: true });
async function cachedCopy(source, destination, prefix = '') {
  for (const entry of await readdir(source, { withFileTypes: true })) {
    const relative = prefix + entry.name; if (relative === 'Agent学习.exe' || relative === 'app/dist') continue;
    const from = join(source, entry.name), to = join(destination, entry.name);
    if (entry.isDirectory()) { await mkdir(to, { recursive: true }); await cachedCopy(from, to, relative + '/'); } else await link(from, to).catch(error => { if (error.code !== 'EEXIST') throw error; });
  }
}
await cachedCopy(original, bundle); await cp(revisedExe, join(bundle, 'Agent学习.exe'));
await bundleServer({ entryPoints: ['tests/integration/canvas-workbench/server.ts'], outfile: join(bundle, 'app/dist/server/index.js') });
await cp(join(root, 'dist/web'), join(bundle, 'app/dist/web'), { recursive: true });
const visualOnly = process.argv.includes('--resume');
const previous = visualOnly ? JSON.parse(await readFile(join(output, 'native-verification.json'), 'utf8')) : undefined;
const profile = previous?.profile ?? 'n07-' + randomUUID().slice(0, 8), data = join(process.env.LOCALAPPDATA, 'AgentLearningDesktop/tests', profile);
let browser, child, identity; const checks = [], dimensions = [], geometry = [];
let compactMeasurement, sessionRestart;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(check) { for (let i = 0; i < 240; i++) { const result = await check(); if (result) return result; await pause(200); } throw new Error('Native condition timeout'); }
async function bridge(page, method) { return page.evaluate(method => new Promise((resolve, reject) => { const id = crypto.randomUUID().replaceAll('-', ''); const listener = event => { if (event.data.id !== id) return; window.chrome.webview.removeEventListener('message', listener); if (event.data.ok) resolve(event.data.value); else reject(new Error('Native operation failed')); }; window.chrome.webview.addEventListener('message', listener); window.chrome.webview.postMessage({ v: 1, id, method, payload: {} }); }), method); }
async function launch() {
  const server = createServer(); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); const port = server.address().port; await new Promise(resolve => server.close(resolve));
  child = spawn(join(bundle, 'Agent学习.exe'), [`--desktop-test=${profile}`, `--test-cdp=${port}`], { cwd: workspace, windowsHide: true, stdio: 'ignore', env: { ...process.env, CANVAS_UI_NATIVE: '1' } });
  await until(async () => { try { return (await fetch(`http://127.0.0.1:${port}/json/version`)).ok; } catch { return false; } });
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); const page = browser.contexts()[0].pages()[0];
  await page.getByRole('heading', { name: '从零开始的 Agent 学习', exact: true }).waitFor();
  identity = await bridge(page, 'hello'); assert.equal(identity.test, true); page.setDefaultTimeout(15_000); return page;
}
async function close(page) { await bridge(page, 'test.close'); await until(() => child.exitCode !== null); assert.equal(child.exitCode, 0); await browser.close(); browser = undefined; }
async function capture(page, name) { if (name.startsWith('workbench-') || name === 'restarted-draft') { for (const details of await page.locator('.workbench-controls>details[open], .workbench-output>details[open]').all()) await details.locator(':scope>summary').click(); } if (name.startsWith('workbench-')) { const measured = await page.evaluate(() => ({ canvasBottom: document.querySelector('.teaching-canvas').getBoundingClientRect().bottom, footerTop: document.querySelector('.workbench-output').getBoundingClientRect().top, controlsBottom: document.querySelector('.react-flow__controls').getBoundingClientRect().bottom, viewportHeight: window.innerHeight })); assert(measured.canvasBottom <= measured.footerTop); assert(measured.controlsBottom <= measured.canvasBottom); assert(measured.canvasBottom <= measured.viewportHeight); geometry.push({ name, ...measured }); } const result = await bridge(page, 'test.capture'); await cp(result.path, join(output, name + '.png')); checks.push(name); console.log('PASS ' + name); }
try {
  let page = await launch();
  const prerequisites = previous?.prerequisites ?? await journey(page, async () => {}, async () => { await close(page); page = await launch(); return page; });
  // Respect the unchanged production start-rate window after the accelerated prerequisite journey.
  if (!visualOnly) await page.waitForTimeout(61_000);
  const result = previous?.result ?? await loopJourney(page, name => capture(page, name));
  if (visualOnly) {
    await page.getByRole('button', { name: '打开目录', exact: true }).click(); await page.locator('nav[aria-label="课程导航"]').getByRole('button').filter({ hasText: '会话与运行控制' }).click();
    await page.getByRole('tab', { name: '内核编辑', exact: true }).click();
    await page.getByLabel('本次模型调用上限').selectOption('7'); await close(page); page = await launch();
    await page.getByRole('tab', { name: '内核编辑', exact: true }).click(); assert.equal(await page.getByLabel('本次模型调用上限').inputValue(), '7');
    await page.getByLabel('API key', { exact: true }).fill('dummy-canvas-ui-only'); await page.getByRole('button', { name: '绑定当前会话', exact: true }).click(); await page.getByText(/会话已绑定 · 代次/).waitFor();
    await page.getByRole('button', { name: '打开目录', exact: true }).click(); await page.locator('nav[aria-label="课程导航"]').getByRole('button').filter({ hasText: '构建循环' }).click();
    await page.getByText(/连接与共同设置/).click(); await page.getByRole('button', { name: '撤销并忘记连接', exact: true }).click(); await page.getByText('尚未绑定', { exact: true }).waitFor();
    await page.getByRole('button', { name: '打开目录', exact: true }).click(); await page.locator('nav[aria-label="课程导航"]').getByRole('button').filter({ hasText: '会话与运行控制' }).click();
    await page.getByText('尚未绑定', { exact: true }).waitFor(); assert.equal(await page.getByText(/会话已绑定 · 代次/).count(), 0);
    sessionRestart = { immediatelyClosedAfterBudgetSave: 7, hiddenPanelRechecksRevocation: true }; await capture(page, '07-session-restart-binding');
  }
  await page.getByRole('button', { name: '打开目录', exact: true }).click(); await page.locator('nav[aria-label="课程导航"]').getByRole('button').filter({ hasText: '构建循环' }).click();
  await page.getByRole('heading', { name: '搭出循环', exact: true }).waitFor();
  // Arrange the learner's existing document through ordinary keyboard movement only.
  const readDraft = () => page.evaluate(() => new Promise((resolve, reject) => { const request = indexedDB.open('agent-learning-workbench-v2'); request.onerror = () => reject(request.error); request.onsuccess = () => { const db = request.result; const rows = db.transaction('drafts').objectStore('drafts').getAll(); rows.onsuccess = () => { db.close(); resolve(rows.result.find(d => d.graph.nodes.some(n => n.kind === 'history.loop'))); }; }; }));
  const beforeCompact = await readDraft(), modelId = beforeCompact.graph.nodes.find(node => node.kind === 'llm.call').id;
  const height = () => page.locator(`.teaching-canvas [data-node-id="${modelId}"]`).evaluate(el => el.offsetHeight);
  await page.getByLabel('紧凑端口', { exact: true }).uncheck(); await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const expandedHeight = await height(); await page.getByLabel('紧凑端口', { exact: true }).check();
  await until(async () => await height() < expandedHeight);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.deepEqual((await readDraft()).graph, beforeCompact.graph); compactMeasurement = { expandedHeight, compactHeight: await height(), graphUnchanged: true };
  compactMeasurement.edgeAlignment = await page.evaluate(() => [...document.querySelectorAll('.react-flow__edge')].map(edge => {
    const path = edge.querySelector('.react-flow__edge-path'), match = edge.getAttribute('aria-label').match(/^(?:控制|数据) (.+)\.([^.]+) 到 (.+)\.([^.]+)$/);
    const errors = [0, 1].map(end => { const point = path.getPointAtLength(end ? path.getTotalLength() : 0).matrixTransform(path.getScreenCTM()); const handle = document.querySelector(`[data-port="${match[end ? 3 : 1]}:${end ? 'input' : 'output'}:${match[end ? 4 : 2]}"]`).getBoundingClientRect(); return Math.hypot(point.x - (end ? handle.left : handle.right), point.y - handle.y - handle.height / 2); });
    return { edge: edge.getAttribute('data-id'), maxError: Math.max(...errors) };
  }));
  assert(compactMeasurement.edgeAlignment.every(edge => edge.maxError < 3), JSON.stringify(compactMeasurement));
  const drawing = result.passed.completion.method.canonicalSolution;
  const arrangement = { 'input.current': [0, 0], 'input.history': [220, 0], 'system.prompt': [440, 0], 'tools.define': [660, 0], 'messages.build': [880, 0], output: [1100, 0], 'history.loop': [0, 250], 'llm.call': [220, 250], 'branch.tools': [440, 250], 'tools.execute': [660, 250], 'messages.appendToolResults': [880, 250] };
  for (const node of drawing.nodes) {
    const [x, y] = arrangement[node.kind], position = beforeCompact.editorState.positions[node.id];
    const element = page.locator(`.react-flow__node[data-id="${node.id}"]`); await element.focus();
    for (const [distance, negative, positive] of [[x - position.x, 'ArrowLeft', 'ArrowRight'], [y - position.y, 'ArrowUp', 'ArrowDown']]) for (let i = 0; i < Math.abs(Math.round(distance / 10)); i++) await page.keyboard.press(distance < 0 ? negative : positive);
  }
  await page.locator('.workbench-progress small').filter({ hasText: '已保存' }).waitFor();
  await page.locator('.workbench-heading').scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: '适配画布', exact: true }).click();
  execFileSync(process.env.CANVAS_PYTHON, [join(root, 'apps/web/src/editor/sharedcanvas/harness/resize-native.py'), String(child.pid), '1440', '900'], { windowsHide: true });
  await page.getByRole('button', { name: '适配画布', exact: true }).click();
  dimensions.push(await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio }))); assert.equal(dimensions.at(-1).width, 1440); assert.equal(dimensions.at(-1).height, 900); await capture(page, 'workbench-1440x900');
  execFileSync(process.env.CANVAS_PYTHON, [join(root, 'apps/web/src/editor/sharedcanvas/harness/resize-native.py'), String(child.pid), '1366', '768'], { windowsHide: true });
  await page.getByRole('button', { name: '适配画布', exact: true }).click();
  dimensions.push(await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio }))); assert.equal(dimensions.at(-1).width, 1366); assert.equal(dimensions.at(-1).height, 768); await capture(page, 'workbench-1366x768');
  const before = await page.locator('.teaching-canvas [data-node-id]').count(), savedDrawing = await readDraft(); await close(page); page = await launch();
  await page.getByRole('heading', { name: '搭出循环', exact: true }).waitFor(); assert.equal(await page.locator('.teaching-canvas [data-node-id]').count(), before);
  await page.locator('.workbench-progress strong').filter({ hasText: '此方法 2/2' }).waitFor(); assert.equal(await page.getByLabel('紧凑端口', { exact: true }).isChecked(), true); const reopenedDrawing = await readDraft(); assert.deepEqual(reopenedDrawing.graph, savedDrawing.graph); assert.deepEqual(reopenedDrawing.editorState.positions, savedDrawing.editorState.positions); compactMeasurement.restoredWithoutManualToggleOrFit = true; await until(() => page.getByLabel('紧凑端口', { exact: true }).isEnabled()); await capture(page, 'restarted-draft'); await close(page);
  const events = await readFile(join(data, 'native-events.jsonl'), 'utf8');
  await writeFile(join(output, visualOnly ? 'native-visual-verification.json' : 'native-verification.json'), JSON.stringify({ profile, identity, exeSha256: createHash('sha256').update(await readFile(revisedExe)).digest('hex'), checks, dimensions, geometry, compactMeasurement, sessionRestart, prerequisites: { counts: prerequisites.counts, restartEvidence: prerequisites.restartEvidence }, ...(visualOnly ? { fixtureProvenance: 'native-verification.json; reused only for UI/layout/recovery checks, no new runs' } : { result }), dpiMeaning: 'Native host reports 96 DPI and WebView DPR1; system monitor scale is not asserted as 100%.', events: events.trim().split('\n').map(line => JSON.parse(line)), realExternalCalls: { model: 0, webpage: 0, dns: 0 } }, null, 2));
} catch (error) {
  if (browser) { const page = browser.contexts()[0].pages()[0]; await capture(page, 'failure').catch(() => {}); await writeFile(join(output, 'failure-dom.txt'), await page.locator('body').innerText()); }
  throw error;
} finally { if (browser) await browser.close(); if (child?.exitCode === null) child.kill(); }
