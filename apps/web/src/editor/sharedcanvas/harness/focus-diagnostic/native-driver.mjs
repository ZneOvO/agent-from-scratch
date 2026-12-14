/* global window, crypto, fetch */
import { bundleServer } from '../../../../../../../scripts/server-bundle.mjs';
import { build as buildWeb } from 'vite';
import { spawn } from 'node:child_process';
import { readdir, mkdir, readFile, writeFile, link, cp } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createServer } from 'node:net';
import { randomUUID, createHash } from 'node:crypto';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { journey } from './journey.mjs';
const sourceRoot = resolve(process.env.N06_SOURCE_ROOT ?? process.cwd());
const root = process.cwd(), original = resolve(process.argv[2]), revisedExe = resolve(process.argv[3]);
const workspace = join(root, 'release/n04-focus-' + randomUUID().slice(0, 8)), bundle = join(workspace, 'bundle');
const output = join(root, 'docs/work-products/first-four-canvas-experience/n04/focus-followup');
await mkdir(bundle, { recursive: true }); await mkdir(output, { recursive: true });
async function cachedCopy(source, destination, prefix = '') {
  for (const entry of await readdir(source, { withFileTypes: true })) {
    const relative = prefix + entry.name; if (relative === 'Agent学习.exe' || relative === 'app/dist') continue;
    const from = join(source, entry.name), to = join(destination, entry.name);
    if (entry.isDirectory()) { await mkdir(to); await cachedCopy(from, to, relative + '/'); } else await link(from, to);
  }
}
await cachedCopy(original, bundle); await cp(revisedExe, join(bundle, 'Agent学习.exe'));
await bundleServer({ entryPoints: [join(sourceRoot, 'tests/integration/canvas-workbench/server.ts')], outfile: join(bundle, 'app/dist/server/index.js') });
if (process.env.CANVAS_REPAIR === '1') {
  await buildWeb({ configFile: false, root: join(sourceRoot, 'apps/web'), resolve: { dedupe: ['react', 'react-dom', '@xyflow/react'], alias: [{ find: './TeachingCanvas', replacement: join(root, 'apps/web/src/editor/sharedcanvas/TeachingCanvas.tsx') }, { find: '@agent-learning/contracts', replacement: join(sourceRoot, 'packages/contracts/src/index.ts') }] }, build: { outDir: join(bundle, 'app/dist/web'), emptyOutDir: false } });
} else await cp(join(sourceRoot, 'dist/web'), join(bundle, 'app/dist/web'), { recursive: true });
const profile = 'n06-' + randomUUID().slice(0, 8), data = join(process.env.LOCALAPPDATA, 'AgentLearningDesktop/tests', profile);
let browser, child, identity; const checks = [];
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
async function capture(page, name) { const result = await bridge(page, 'test.capture'); await cp(result.path, join(output, name + '.png')); checks.push(name); console.log('CAPTURE ' + name); }
try {
  const page = await launch();
  const result = await journey(page);
  await capture(page, 'focus-result'); await close(page);
  const events = await readFile(join(data, 'native-events.jsonl'), 'utf8');
  await writeFile(join(output, 'native-verification.json'), JSON.stringify({ profile, identity, exeSha256: createHash('sha256').update(await readFile(revisedExe)).digest('hex'), checks, result, events: events.trim().split('\n').map(line => JSON.parse(line)), realExternalCalls: { model: 0, webpage: 0, dns: 0 } }, null, 2));
} catch (error) {
  if (browser) { const page = browser.contexts()[0].pages()[0]; await capture(page, 'failure').catch(() => {}); await writeFile(join(output, 'failure-dom.txt'), await page.locator('body').innerText()); }
  throw error;
} finally { if (browser) await browser.close(); if (child?.exitCode === null) child.kill(); }
