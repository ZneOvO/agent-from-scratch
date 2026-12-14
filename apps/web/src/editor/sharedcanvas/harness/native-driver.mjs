/* global window, crypto, innerWidth, innerHeight, devicePixelRatio */
/** Run only under isolated_desktop.py. Extracts an owned fixture COPY of the n01 ZIP. */
import { build } from 'esbuild';
import { bundleServer } from '../../../../../../scripts/server-bundle.mjs';
import { execFileSync, spawn } from 'node:child_process';
import { mkdir, readFile, writeFile, readdir, cp, access } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createServer } from 'node:net';
import { randomUUID } from 'node:crypto';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { exerciseCanvas } from './pointer-journey.mjs';
const root = process.cwd();
const archive = resolve(process.argv[2]);
const base = join(process.env.TEMP, 'n04-native-fixture-v2');
const output = resolve('docs/work-products/first-four-canvas-experience/n04');
await mkdir(base, { recursive: true }); await mkdir(output, { recursive: true });
const extracted = join(base, 'bundle');
try { await access(extracted); } catch {
  const ps = join(base, 'extract.ps1');
  await writeFile(ps, 'param($Archive,$Target)\nAdd-Type -AssemblyName System.IO.Compression.FileSystem\n[System.IO.Compression.ZipFile]::ExtractToDirectory($Archive,$Target)');
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', ps, archive, extracted], { windowsHide: true });
}
const bundle = join(extracted, (await readdir(extracted))[0]);
await bundleServer({ entryPoints: ['apps/web/src/editor/sharedcanvas/harness/server.ts'], outfile: join(bundle, 'app/dist/server/index.js') });
await build({ entryPoints: ['apps/web/src/editor/sharedcanvas/harness/main.tsx'], bundle: true, platform: 'browser', format: 'esm', target: 'es2022', outfile: join(bundle, 'app/dist/web/fixture.js') });
const css = await readFile(join(bundle, 'app/dist/web/fixture.css'), 'utf8');
await writeFile(join(bundle, 'app/dist/web/index.html'), '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>Native canvas fixture</title><style>body{margin:0}' + css + '</style><div id="root"></div><script type="module" src="/fixture.js"></script></html>');
const profile = 'canvas-' + randomUUID().slice(0, 8);
const data = join(process.env.LOCALAPPDATA, 'AgentLearningDesktop/tests', profile);
const server = createServer(); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); const debug = server.address().port; await new Promise(resolve => server.close(resolve));
const child = spawn(join(bundle, 'Agent学习.exe'), [`--desktop-test=${profile}`, `--test-cdp=${debug}`], { cwd: base, windowsHide: false, stdio: 'ignore' });
let browser;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(check) { for (let i = 0; i < 240; i++) { const value = await check(); if (value) return value; await pause(250); } throw new Error('Native start timed out'); }
async function bridge(page, method) { return page.evaluate(method => new Promise((resolve, reject) => { const id = crypto.randomUUID().replaceAll('-', ''); const listener = event => { if (event.data.id !== id) return; window.chrome.webview.removeEventListener('message', listener); if (event.data.ok) resolve(event.data.value); else reject(new Error('Bridge failed')); }; window.chrome.webview.addEventListener('message', listener); window.chrome.webview.postMessage({ v: 1, id, method, payload: {} }); }), method); }
try {
  await until(async () => { try { return (await readFile(join(data, 'native-events.jsonl'), 'utf8')).includes('"ready"'); } catch { return false; } });
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${debug}`);
  const page = browser.contexts()[0].pages()[0];
  page.on('pageerror', error => console.error('PAGE ERROR', error));
  const identity = await bridge(page, 'hello'); assert.equal(identity.test, true);
  const capture = async name => { const result = await bridge(page, 'test.capture'); await cp(result.path, join(output, name + '.png')); };
  await exerciseCanvas(page, output, capture);
  execFileSync(process.env.CANVAS_PYTHON, [join(root, 'apps/web/src/editor/sharedcanvas/harness/resize-native.py'), String(child.pid), '1366', '768'], { windowsHide: true });
  await page.waitForTimeout(300); await page.getByRole('button', { name: '适配画布', exact: true }).click(); await page.waitForTimeout(300); await capture('canvas-1366x768');
  assert.equal(await page.evaluate(() => window.innerWidth), 1366);
  await writeFile(join(output, 'native-metadata.json'), JSON.stringify({ identity, nativeEvents: await readFile(join(data, 'native-events.jsonl'), 'utf8'), viewport: await page.evaluate(() => ({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio })) }, null, 2));
  await bridge(page, 'test.close');
  await until(() => child.exitCode !== null);
  assert.equal(child.exitCode, 0);
  console.log('PASS native pointer journey and awaited flush/close');
} catch (error) {
  if (browser) { const page = browser.contexts()[0].pages()[0]; const result = await bridge(page, 'test.capture').catch(() => undefined); if (result) await cp(result.path, join(output, 'failure.png')); await writeFile(join(output, 'failure-dom.txt'), await page.locator('body').innerText()); }
  throw error;
} finally { if (browser) await browser.close(); if (child.exitCode === null) child.kill(); }
