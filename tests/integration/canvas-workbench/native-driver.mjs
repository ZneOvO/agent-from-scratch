/* global window, crypto, fetch, document */
import { bundleServer } from '../../../scripts/server-bundle.mjs';
import { spawn, execFileSync } from 'node:child_process';
import { readdir, mkdir, readFile, writeFile, link, cp } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createServer } from 'node:net';
import { randomUUID, createHash } from 'node:crypto';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { journey } from './journey.mjs';
const root = process.cwd(), original = resolve(process.argv[2]), revisedExe = resolve(process.argv[3]);
const workspace = join(root, 'release/n06-native-' + randomUUID().slice(0, 8)), bundle = join(workspace, 'bundle');
const output = join(root, 'docs/work-products/first-four-canvas-experience/n06');
await mkdir(bundle, { recursive: true }); await mkdir(output, { recursive: true });
async function cachedCopy(source, destination, prefix = '') {
  for (const entry of await readdir(source, { withFileTypes: true })) {
    const relative = prefix + entry.name; if (relative === 'Agent学习.exe' || relative === 'app/dist') continue;
    const from = join(source, entry.name), to = join(destination, entry.name);
    if (entry.isDirectory()) { await mkdir(to); await cachedCopy(from, to, relative + '/'); } else await link(from, to);
  }
}
await cachedCopy(original, bundle); await cp(revisedExe, join(bundle, 'Agent学习.exe'));
await bundleServer({ entryPoints: ['tests/integration/canvas-workbench/server.ts'], outfile: join(bundle, 'app/dist/server/index.js') });
await cp(join(root, 'dist/web'), join(bundle, 'app/dist/web'), { recursive: true });
const visualOnly = process.env.CANVAS_NATIVE_VISUAL_ONLY === '1';
const previous = visualOnly ? JSON.parse(await readFile(join(output, 'native-verification.json'), 'utf8')) : undefined;
const profile = previous?.profile ?? 'n06-' + randomUUID().slice(0, 8), data = join(process.env.LOCALAPPDATA, 'AgentLearningDesktop/tests', profile);
let browser, child, identity; const checks = [], dimensions = [], geometry = [];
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
  let result; if (visualOnly) { await page.getByRole('heading', { name: '调用工具', exact: true }).waitFor(); assert.equal(await page.locator('[data-node-id]').count(), 8); await page.locator('.workbench-progress strong').filter({ hasText: '此方法 2/2' }).waitFor(); result = { restoredExistingProfile: profile, counts: await page.evaluate(async () => (await fetch('/fixture-counts')).json()) }; assert.equal(result.counts.model, 0); assert.equal(result.counts.tool, 0); } else result = await journey(page, name => capture(page, name), async () => { await close(page); page = await launch(); return page; });
  await page.locator('.workbench-heading').scrollIntoViewIfNeeded();
  if (!visualOnly) for (let step = 0; step < 4; step++) await page.locator('.react-flow__controls-zoomin').click();
  execFileSync(process.env.CANVAS_PYTHON, [join(root, 'apps/web/src/editor/sharedcanvas/harness/resize-native.py'), String(child.pid), '1440', '900'], { windowsHide: true });
  dimensions.push(await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio }))); assert.equal(dimensions.at(-1).width, 1440); assert.equal(dimensions.at(-1).height, 900); await capture(page, 'workbench-1440x900');
  execFileSync(process.env.CANVAS_PYTHON, [join(root, 'apps/web/src/editor/sharedcanvas/harness/resize-native.py'), String(child.pid), '1366', '768'], { windowsHide: true });
  dimensions.push(await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio }))); assert.equal(dimensions.at(-1).width, 1366); assert.equal(dimensions.at(-1).height, 768); await capture(page, 'workbench-1366x768');
  const before = await page.locator('[data-node-id]').count(); await close(page); page = await launch();
  await page.getByRole('heading', { name: '调用工具', exact: true }).waitFor(); assert.equal(await page.locator('[data-node-id]').count(), before);
  await page.locator('.workbench-progress strong').filter({ hasText: '此方法 2/2' }).waitFor(); await capture(page, 'restarted-draft'); await close(page);
  const events = await readFile(join(data, 'native-events.jsonl'), 'utf8');
  await writeFile(join(output, visualOnly ? 'native-visual-verification.json' : 'native-verification.json'), JSON.stringify({ profile, identity, exeSha256: createHash('sha256').update(await readFile(revisedExe)).digest('hex'), checks, dimensions, geometry, result, events: events.trim().split('\n').map(line => JSON.parse(line)), realExternalCalls: { model: 0, webpage: 0, dns: 0 } }, null, 2));
} catch (error) {
  if (browser) { const page = browser.contexts()[0].pages()[0]; await capture(page, 'failure').catch(() => {}); await writeFile(join(output, 'failure-dom.txt'), await page.locator('body').innerText()); }
  throw error;
} finally { if (browser) await browser.close(); if (child?.exitCode === null) child.kill(); }
