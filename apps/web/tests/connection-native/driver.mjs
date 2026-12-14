/* global window, crypto, fetch, Buffer */
/** Run via isolated_desktop.py; hardlink immutable runtime files, write only owned fixture assets. */
import { build } from 'esbuild';
import { bundleServer } from '../../../../scripts/server-bundle.mjs';
import { spawn } from 'node:child_process';
import { readdir, mkdir, readFile, writeFile, link, cp } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createServer } from 'node:net';
import { randomUUID, createHash } from 'node:crypto';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
const root = process.cwd(), original = resolve(process.argv[2]), revisedExe = resolve(process.argv[3]);
const workspace = join(root, 'release/n05-native-' + randomUUID().slice(0, 8)), bundle = join(workspace, 'bundle');
const output = join(root, 'docs/work-products/first-four-canvas-experience/n05');
await mkdir(bundle, { recursive: true });
async function cachedCopy(source, destination, prefix = '') {
  for (const entry of await readdir(source, { withFileTypes: true })) {
    const relative = prefix + entry.name; if (relative === 'Agent学习.exe' || relative === 'app/dist') continue;
    const from = join(source, entry.name), to = join(destination, entry.name);
    if (entry.isDirectory()) { await mkdir(to); await cachedCopy(from, to, relative + '/'); } else await link(from, to);
  }
}
await cachedCopy(original, bundle); await cp(revisedExe, join(bundle, 'Agent学习.exe'));
await bundleServer({ entryPoints: ['apps/web/tests/connection-native/server.ts'], outfile: join(bundle, 'app/dist/server/index.js') });
await build({ entryPoints: ['apps/web/tests/connection-native/main.tsx'], bundle: true, platform: 'browser', format: 'esm', target: 'es2022', outfile: join(bundle, 'app/dist/web/fixture.js') });
await writeFile(join(bundle, 'app/dist/web/index.html'), '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>连接原生验证</title><link rel="stylesheet" href="/fixture.css"><style>body{padding:24px}#root{max-width:880px;margin:auto}.credentials{padding:20px;background:#fff}fieldset{margin:12px 0}input:not([type=checkbox]){width:100%}</style><div id="root"></div><script type="module" src="/fixture.js"></script></html>');
const profile = 'n05-' + randomUUID().slice(0, 8), data = join(process.env.LOCALAPPDATA, 'AgentLearningDesktop/tests', profile);
const secret = ['dummy', 'n05', 'never-real'].join('-'), checks = [];
let browser, child, ready;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(check) { for (let i = 0; i < 240; i++) { const result = await check(); if (result) return result; await pause(200); } throw new Error('Native condition timeout'); }
async function bridge(page, method, payload = {}) { return page.evaluate(({ method, payload }) => new Promise((resolve, reject) => { const id = crypto.randomUUID().replaceAll('-', ''); const listener = event => { if (event.data.id !== id) return; window.chrome.webview.removeEventListener('message', listener); if (event.data.ok) resolve(event.data.value); else reject(new Error('Native operation failed')); }; window.chrome.webview.addEventListener('message', listener); window.chrome.webview.postMessage({ v: 1, id, method, payload }); }), { method, payload }); }
async function launch() {
  const server = createServer(); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); const port = server.address().port; await new Promise(resolve => server.close(resolve));
  child = spawn(join(bundle, 'Agent学习.exe'), [`--desktop-test=${profile}`, `--test-cdp=${port}`], { cwd: workspace, windowsHide: true, stdio: 'ignore' });
  await until(async () => { try { const response = await fetch(`http://127.0.0.1:${port}/json/version`); return response.ok; } catch { return false; } });
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); const page = browser.contexts()[0].pages()[0];
  await page.getByRole('heading', { name: '模型连接', exact: true }).waitFor();
  ready = await bridge(page, 'hello'); assert.equal(ready.test, true); return page;
}
async function close(page) { await bridge(page, 'test.close'); await until(() => child.exitCode !== null); assert.equal(child.exitCode, 0); await browser.close(); browser = undefined; }
async function capture(page, name) { assert(!(await page.locator('body').innerText()).includes(secret)); assert.equal(await page.getByLabel('API key', { exact: true }).inputValue(), ''); const result = await bridge(page, 'test.capture'); await cp(result.path, join(output, name + '.png')); }
const pass = message => { checks.push(message); console.log('PASS ' + message); };
try {
  let page = await launch();
  assert.equal(await page.getByRole('checkbox').isChecked(), false);
  await page.getByLabel('API key', { exact: true }).fill(secret); await page.getByRole('checkbox').check(); await page.getByRole('button', { name: '绑定当前会话', exact: true }).click();
  await page.getByText('会话已绑定 · 代次 1', { exact: true }).waitFor(); await until(async () => { try { return (await readFile(join(data, 'connections/model.dpapi'))).length > 0; } catch { return false; } });
  assert(!(await readFile(join(data, 'connections/model.dpapi'))).includes(Buffer.from(secret)));
  await capture(page, 'native-bound'); pass('Explicit remember stores DPAPI ciphertext; panel contains no key after binding.');
  await close(page); page = await launch(); await page.getByText('会话已绑定 · 代次 1', { exact: true }).waitFor();
  assert.equal(await page.getByRole('checkbox').isChecked(), true); assert.deepEqual(await (await fetch('http://127.0.0.1:3210/fixture-counts')).json(), { external: 0 });
  await capture(page, 'native-restored'); pass('Fresh owned Node/session restores exact saved connection; external model/tool/DNS calls = 0.');
  await page.getByRole('checkbox').uncheck(); await page.getByRole('status').filter({ hasText: '已取消记住' }).waitFor(); assert.deepEqual(await bridge(page, 'connections.list'), []);
  pass('Cancel remember removes the DPAPI copy and leaves current session bound.');
  await page.getByLabel('服务地址', { exact: true }).fill('https://other.example/v1'); await page.getByRole('button', { name: '应用连接配置' }).click(); await page.getByText('尚未绑定', { exact: true }).waitFor();
  assert.equal(await page.getByLabel('API key', { exact: true }).inputValue(), ''); pass('Endpoint change revokes old binding and requires key reentry.');
  await page.getByText('独立凭据文件', { exact: true }).click();
  const path = join(data, 'old-credential.json'); await writeFile(path, JSON.stringify({ configVersion: '1.0.0', connections: [{ bindingId: 'legacy-model', endpoint: 'https://third.example/v1', model: 'explicit-custom', options: { temperature: 0.2 }, secret }] }));
  await bridge(page, 'test.native-file', { path }); await page.getByRole('button', { name: '导入凭据文件', exact: true }).click(); await page.getByRole('group', { name: '确认导入', exact: true }).waitFor();
  assert((await page.getByRole('group', { name: '确认导入', exact: true }).innerText()).includes('legacy-model'));
  await page.getByRole('group', { name: '确认导入', exact: true }).scrollIntoViewIfNeeded(); await capture(page, 'native-import-review');
  await page.getByRole('button', { name: '保留文件配置并绑定' }).click(); await page.getByRole('status').filter({ hasText: '当前会话已绑定' }).waitFor();
  assert.equal(await page.getByLabel('服务地址', { exact: true }).inputValue(), 'https://third.example/v1'); assert.equal(await page.getByLabel('模型 API ID').inputValue(), 'explicit-custom'); assert.equal(await page.getByRole('checkbox').isChecked(), false);
  pass('Real native file picker stages legacy metadata; UI confirmation preserves explicit endpoint/model/options without saving.');
  const exportPath = join(data, 'explicit-export.json'); await bridge(page, 'test.native-file', { path: exportPath }); await page.getByRole('button', { name: '导出凭据文件', exact: true }).click();
  await until(async () => { try { return JSON.parse(await readFile(exportPath, 'utf8')).secret === secret; } catch { return false; } });
  pass('Explicit native save dialog exports a non-remembered imported connection.');
  await page.getByRole('button', { name: '使用官方预设…' }).click(); assert.equal(await page.getByLabel('服务地址', { exact: true }).inputValue(), 'https://third.example/v1');
  await page.getByRole('button', { name: '确认使用官方预设并清空密钥' }).click(); await page.getByText('尚未绑定', { exact: true }).waitFor(); assert.equal(await page.getByLabel('服务地址', { exact: true }).inputValue(), 'https://api.deepseek.com');
  assert.equal(await page.getByLabel('模型 API ID').inputValue(), 'deepseek-flash'); await capture(page, 'native-corrected');
  assert.deepEqual(await (await fetch('http://127.0.0.1:3210/fixture-counts')).json(), { external: 0 }); pass('Official correction requires confirmation and reentry; total external calls remain zero.');
  await close(page);
  const nativeEvents = await readFile(join(data, 'native-events.jsonl'), 'utf8'); assert(!nativeEvents.includes(secret));
  await writeFile(join(output, 'native-verification.json'), JSON.stringify({ profile, identity: ready, exeSha256: createHash('sha256').update(await readFile(revisedExe)).digest('hex'), checks, external: { model: 0, tool: 0, dns: 0 }, dummyInControlledOutput: false, nativeEvents: JSON.parse('[' + nativeEvents.trim().split('\n').join(',') + ']') }, null, 2));
} finally { if (browser) await browser.close(); if (child?.exitCode === null) child.kill(); }
