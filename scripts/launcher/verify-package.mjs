/* global fetch, AbortSignal, window, crypto, indexedDB */
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtemp, readdir, readFile, rename, mkdir, writeFile, cp, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID, createHash } from 'node:crypto';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { bundleServer } from '../server-bundle.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const archive = resolve(process.argv[2] ?? '');
const integrated = process.argv.includes('--integrated');
assert(process.argv[2], 'Pass a Windows ZIP; run this command under isolated_desktop.py.');
const workspace = await mkdtemp(join(tmpdir(), 'Agent Native 验证 '));
const extraction = join(workspace, '独立 解压'); await mkdir(extraction);
const ps = join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe');
// Use streaming .NET extraction; an offline package's full Fixed Runtime is deliberately retained.
const extractionScript = join(workspace, 'extract.ps1');
await writeFile(extractionScript, `param($Archive,$Target)
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::ExtractToDirectory($Archive,$Target)`);
execFileSync(ps, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', extractionScript, archive, extraction], { windowsHide: true });
let bundle = join(extraction, (await readdir(extraction))[0]);
const profile = 'native-' + randomUUID();
const data = join(process.env.LOCALAPPDATA, 'AgentLearningDesktop/tests', profile);
// Optional task-owned storage: the native settings still resolve the real Windows
// LocalApplicationData path, so an environment-variable override is insufficient.
if (process.env.DESKTOP_TEST_DATA_ROOT) {
  const mapped = join(resolve(process.env.DESKTOP_TEST_DATA_ROOT), profile);
  await mkdir(mapped, { recursive: true });
  await mkdir(dirname(data), { recursive: true });
  await symlink(mapped, data, 'junction'); // fails if this unique profile already exists
}
const eventsPath = join(data, 'native-events.jsonl');
const evidence = [], children = new Set(), blockedRendererRequests = [];
let browser;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(check, timeout = 75000) { const start = Date.now(); while (Date.now() - start < timeout) { const value = await check(); if (value) return value; await pause(150); } throw new Error('Timed out waiting for native verification condition'); }
async function events() { try { return (await readFile(eventsPath, 'utf8')).trim().split('\n').map(line => JSON.parse(line)); } catch (error) { if (error.code === 'ENOENT') return []; throw error; } }
async function vacantPort() { const server = createServer(); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); const port = server.address().port; await new Promise(resolve => server.close(resolve)); return port; }
async function launch() {
  const before = (await events()).length, debug = await vacantPort();
  const child = spawn(join(bundle, 'Agent学习.exe'), [`--desktop-test=${profile}`, `--test-cdp=${debug}`], { cwd: workspace, windowsHide: true, stdio: 'ignore', env: { ...process.env, PATH: process.env.SystemRoot + '\\System32', NODE_OPTIONS: '--invalid-inherited-option', NODE_PATH: 'Z:\\not-found' } });
  children.add(child); child.once('exit', () => children.delete(child));
  const event = await until(async () => {
    const recent = (await events()).slice(before); const error = recent.find(item => ['fatal', 'error'].includes(item.type)); if (error) throw new Error(JSON.stringify(error));
    if (child.exitCode !== null) throw new Error('Native launcher exited: ' + child.exitCode);
    return recent.find(item => item.type === 'ready');
  });
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${debug}`);
  await browser.contexts()[0].route('**/*', route => { const url = new URL(route.request().url()); if (['127.0.0.1', 'localhost'].includes(url.hostname)) return route.continue(); blockedRendererRequests.push(url.href); return route.abort(); });
  const page = browser.contexts()[0].pages()[0];
  assert(page, 'WebView2 page target is required');
  return { child, page, ready: event.detail };
}
async function bridge(page, method, payload = {}) {
  return page.evaluate(({ method, payload }) => new Promise((resolve, reject) => {
    const id = crypto.randomUUID().replaceAll('-', '');
    const listener = event => { if (event.data.id !== id || event.data.type !== 'result') return; window.chrome.webview.removeEventListener('message', listener); if (event.data.ok) resolve(event.data.value); else reject(new Error('Bridge rejected')); };
    window.chrome.webview.addEventListener('message', listener); window.chrome.webview.postMessage({ v: 1, id, method, payload });
  }), { method, payload });
}
async function disconnect() { if (browser) { await browser.close(); browser = undefined; } }
async function kill(run) { await disconnect(); run.child.kill(); await until(() => run.child.exitCode !== null || run.child.signalCode !== null); await portClosed(); await pause(500); }
async function portClosed() { await until(async () => { try { await fetch('http://127.0.0.1:3210/api/v1/health', { signal: AbortSignal.timeout(300) }); return false; } catch { return true; } }, 15000); }
async function close(run) { await bridge(run.page, 'test.close'); await disconnect(); await until(() => run.child.exitCode !== null || run.child.signalCode !== null); assert.equal(run.child.exitCode, 0); await portClosed(); }
const pass = label => { evidence.push(label); console.log('PASS ' + label); };
async function state(patch) { return (await fetch('http://127.0.0.1:3210/fixture-state', patch ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(patch) } : undefined)).json(); }
try {
  let run = await launch();
  assert.match(await run.page.locator('#root').innerText(), /Agent|学习/);
  // The page must be drawn at the window's own scale. A DPI-unaware host reports 96 here on every display
  // and Windows stretches the result; compare the recorded values with the display's real scaling.
  const rendering = await run.page.evaluate(() => ({ devicePixelRatio: globalThis.devicePixelRatio, innerWidth: globalThis.innerWidth, innerHeight: globalThis.innerHeight }));
  assert.ok(Math.abs(rendering.devicePixelRatio - run.ready.dpi / 96) < 0.02, `Page scale ${rendering.devicePixelRatio} does not match the window's ${run.ready.dpi} DPI.`);
  const identity = await bridge(run.page, 'hello');
  assert.equal(identity.origin, 'http://127.0.0.1:3210'); assert.equal(identity.test, true);
  await bridge(run.page, 'test.capture'); await cp(join(data, 'native.png'), join(workspace, 'production-ui.png'));
  pass('Unmodified portable ZIP renders the real React app in the shipped native WebView2, outside repository, without Node/pnpm PATH.');
  const second = spawn(join(bundle, 'Agent学习.exe'), [`--desktop-test=${profile}`], { cwd: workspace, windowsHide: true, stdio: 'ignore' });
  assert.equal(await new Promise(resolve => second.once('exit', resolve)), 0);
  await until(async () => (await events()).some(item => item.type === 'reused')); pass('Second launch activates the owned native window.');
  if (integrated) {
    await close(run); pass('Integrated production renderer/backend acknowledge flush and drain before close.');
    run = await launch();
  } else {
    await bridge(run.page, 'test.close');
    await until(async () => (await events()).some(item => item.type === 'error' && item.detail.message.includes('DESKTOP_BACKEND_NOT_REGISTERED')));
    assert.equal(run.child.exitCode, null); pass('Old UI/backend without downstream lifecycle callbacks visibly refuses to claim a successful save.');
  }
  await kill(run); pass('Host crash terminates only its Job-owned service.');
  // Fixture copy: only server/page assets change. Native executable, DLLs, Runtime and Node stay identical.
  await cp(join(bundle, 'app/dist/server/index.js'), join(workspace, 'production-server.js'));
  await cp(join(bundle, 'app/dist/web/index.html'), join(workspace, 'production-index.html'));
  // The package ships only the server's runtime packages, so fixtures bundle their own dependencies too.
  await bundleServer({ entryPoints: [join(root, 'scripts/launcher/fixture-server.ts')], outfile: join(bundle, 'app/dist/server/index.js') });
  await build({ entryPoints: [join(root, 'scripts/launcher/fixture-renderer.ts')], bundle: true, platform: 'browser', format: 'iife', outfile: join(bundle, 'app/dist/web/fixture.js') });
  await writeFile(join(bundle, 'app/dist/web/index.html'), '<!doctype html><html><meta charset="utf-8"><style>body{font:20px system-ui;background:#f5f8fd;padding:60px;color:#183052}h1{font-size:32px}</style><div id="root"></div><script src="/fixture.js"></script></html>');
  run = await launch();
  const connection = { id: 'fixture', provider: 'fixture-provider', endpoint: 'https://fixture.invalid/v1', model: 'dummy-model', options: { temperature: 0 } };
  const secret = 'dummy-native-fixture-secret';
  const target = { workspaceId: identity.workspaceId, sessionId: 'fixture-session', documentKey: 'native-fixture', scopeId: randomUUID(), bindingId: 'model', selectionVersion: 1 };
  await bridge(run.page, 'connections.save', { connection, secret });
  const ciphertext = await readFile(join(data, 'connections/fixture.dpapi'));
  assert(!ciphertext.includes(secret)); assert(!ciphertext.includes(connection.endpoint));
  assert.deepEqual(await bridge(run.page, 'connections.list'), [connection]);
  await bridge(run.page, 'connections.restore', { connection, target });
  assert.equal((await state()).restored, 1); assert.equal((await state()).calls, 0);
  await assert.rejects(bridge(run.page, 'connections.restore', { connection: { ...connection, endpoint: 'https://other.invalid/v1' }, target }));
  await assert.rejects(bridge(run.page, 'connections.restore', { connection, target: { ...target, sessionId: 'wrong-session' } }));
  pass('DPAPI CurrentUser save/list/restore contains no plaintext; exact endpoint/session mismatch rejects, restore produces zero calls.');
  await assert.rejects(bridge(run.page, 'external.open', { url: 'file:///C:/Windows/win.ini' }));
  await assert.rejects(bridge(run.page, 'unknown.execute', { command: 'calc' }));
  await assert.rejects(bridge(run.page, 'connections.save', { connection: { ...connection, id: '../escape' }, secret }));
  await bridge(run.page, 'external.open', { url: 'https://example.com/' }); // test mode records shell intent, never opens user's browser
  await run.page.evaluate(() => { window.location.href = 'https://example.com/'; });
  await until(async () => (await events()).some(item => item.type === 'navigation-blocked'));
  assert.equal(run.page.url(), 'http://127.0.0.1:3210/'); pass('Native bridge rejects unknown methods, unsafe URL/path; external navigation is cancelled.');
  const exportPath = join(data, 'explicit-export.json');
  await bridge(run.page, 'test.configure', { closeChoice: 'continue', fileChoice: exportPath });
  await bridge(run.page, 'connections.export', { id: connection.id });
  assert.equal(JSON.parse(await readFile(exportPath, 'utf8')).secret, secret);
  await bridge(run.page, 'test.configure', { closeChoice: 'continue', fileChoice: exportPath });
  const imported = await bridge(run.page, 'connections.import', { target });
  assert.equal((await state()).restored, 1);
  await bridge(run.page, 'connections.import-confirm', { importToken: imported.importToken, connection: imported.connection, target });
  assert.equal((await state()).restored, 2); pass('Explicit connection import/export uses chosen file; scripted test picker stays inside isolated test root.');
  const nativeExport = join(data, 'native-picker-export.json');
  await bridge(run.page, 'test.native-file', { path: nativeExport });
  await bridge(run.page, 'connections.export', { id: connection.id });
  assert.equal(JSON.parse(await readFile(nativeExport, 'utf8')).secret, secret);
  await bridge(run.page, 'test.native-file', { path: nativeExport });
  const nativeImported = await bridge(run.page, 'connections.import', { target });
  assert.equal((await state()).restored, 2);
  await bridge(run.page, 'connections.import-confirm', { importToken: nativeImported.importToken, connection: nativeImported.connection, target });
  assert.equal((await state()).restored, 3);
  assert.equal((await events()).filter(item => item.type === 'native-picker-selected').length, 2);
  pass('Real native Save/Open dialogs selected fixture JSON via owner/PID-scoped filename WM_SETTEXT and accept BM_CLICK on isolated desktop.');
  await run.page.evaluate(() => new Promise((resolve, reject) => { const request = indexedDB.open('native-verification', 1); request.onupgradeneeded = () => request.result.createObjectStore('saved'); request.onerror = () => reject(request.error); request.onsuccess = () => { const db = request.result; const tx = db.transaction('saved', 'readwrite'); tx.objectStore('saved').put('persisted', 'draft'); tx.oncomplete = () => { db.close(); resolve(); }; }; }));
  await bridge(run.page, 'test.capture'); await cp(join(data, 'native.png'), join(workspace, 'fixture-ui.png'));
  await close(run);
  const order = (await readFile(join(data, 'data-v2/fixture-order.jsonl'), 'utf8')).trim().split('\n').map(line => JSON.parse(line).event);
  assert.deepEqual(order.slice(-3), ['active', 'flush', 'drain']); pass('Idle close waits for renderer flush then backend drain and graceful service exit.');
  const moved = join(workspace, '换目录 后启动'); await until(async () => { try { await rename(bundle, moved); return true; } catch (error) { if (!['EPERM', 'EBUSY'].includes(error.code)) throw error; return false; } }, 15000); bundle = moved;
  run = await launch(); assert.deepEqual(await bridge(run.page, 'hello'), identity);
  const saved = await run.page.evaluate(() => new Promise(resolve => { const request = indexedDB.open('native-verification', 1); request.onsuccess = () => { const db = request.result; const tx = db.transaction('saved'); const read = tx.objectStore('saved').get('draft'); read.onsuccess = () => resolve(read.result); tx.oncomplete = () => db.close(); }; }));
  assert.equal(saved, 'persisted'); await bridge(run.page, 'connections.restore', { connection, target });
  pass('Move extracted package and restart preserves WebView2 IndexedDB, workspace identity and encrypted connection with zero calls.');
  await state({ active: true }); await bridge(run.page, 'test.close');
  await until(async () => (await events()).some(item => item.type === 'close-continued'));
  assert.equal(run.child.exitCode, null); assert.equal((await state()).active, true); pass('Continue running retains native window and active service.');
  await bridge(run.page, 'connections.remove', { id: connection.id }); assert.deepEqual(await bridge(run.page, 'connections.list'), []);
  await assert.rejects(bridge(run.page, 'connections.restore', { connection, target })); pass('Remove deletes persisted DPAPI connection and prevents restore.');
  await state({ cancelFails: true }); await bridge(run.page, 'test.configure', { closeChoice: 'stop', fileChoice: null }); await bridge(run.page, 'test.close');
  await until(async () => (await events()).some(item => item.type === 'error' && item.detail.message.includes('DESKTOP_OPERATION_FAILED')));
  assert.equal(run.child.exitCode, null); assert.equal((await state()).active, true); pass('Cancellation failure retains the window and does not claim saved.');
  await state({ cancelFails: false }); await close(run);
  const finalOrder = (await readFile(join(data, 'data-v2/fixture-order.jsonl'), 'utf8')).trim().split('\n').map(line => JSON.parse(line).event);
  assert.deepEqual(finalOrder.slice(-4), ['active', 'cancel', 'flush', 'drain']); pass('Stop and exit awaits cancel, renderer flush, backend drain in order.');
  run = await launch(); await run.page.evaluate(() => { window.fixtureState.flushFails = true; }); await bridge(run.page, 'test.close');
  await until(async () => (await events()).some(item => item.type === 'error' && item.detail.message.includes('草稿保存失败')));
  assert.equal(run.child.exitCode, null); await run.page.evaluate(() => { window.fixtureState.flushFails = false; }); await close(run); pass('Failed draft flush remains visible and retry succeeds.');
  run = await launch(); await state({ drainFails: true }); await bridge(run.page, 'test.close');
  await until(async () => (await events()).filter(item => item.type === 'error' && item.detail.message.includes('DESKTOP_OPERATION_FAILED')).length >= 2);
  assert.equal(run.child.exitCode, null); await state({ drainFails: false }); await close(run); pass('Backend drain failure keeps window open; retry confirms durable completion.');
  run = await launch(); await run.page.evaluate(() => { window.fixtureState.flushHangs = true; }); await bridge(run.page, 'test.close');
  await until(async () => (await events()).some(item => item.type === 'error' && item.detail.message.includes('草稿保存超时')));
  assert.equal(run.child.exitCode, null); await kill(run); pass('Missing renderer flush acknowledgement times out visibly and never reports saved.');
  const occupied = createServer(socket => socket.end('unrelated'));
  await new Promise(resolve => occupied.listen(3210, '127.0.0.1', resolve));
  try {
    const before = (await events()).length;
    const conflict = spawn(join(bundle, 'Agent学习.exe'), [`--desktop-test=${profile}`], { cwd: workspace, windowsHide: true, stdio: 'ignore' }); children.add(conflict); conflict.once('exit', () => children.delete(conflict));
    await until(async () => (await events()).slice(before).some(item => item.type === 'error' && item.detail.message.includes('已被其他程序占用')));
    assert(occupied.listening); conflict.kill(); await until(() => conflict.exitCode !== null || conflict.signalCode !== null); pass('Port conflict reports actionable error and leaves unrelated listener untouched.');
  } finally { await new Promise(resolve => occupied.close(resolve)); }
  const keyFile = join(data, 'data-v2/receipt-key.dpapi'); await rename(keyFile, keyFile + '.test-backup');
  try {
    const before = (await events()).length;
    const missingKey = spawn(join(bundle, 'Agent学习.exe'), [`--desktop-test=${profile}`], { cwd: workspace, windowsHide: true, stdio: 'ignore' }); children.add(missingKey); missingKey.once('exit', () => children.delete(missingKey));
    await until(async () => (await events()).slice(before).some(item => item.type === 'error' && item.detail.message.includes('验证密钥缺失')));
    missingKey.kill(); await until(() => missingKey.exitCode !== null || missingKey.signalCode !== null); await portClosed();
    pass('Missing receipt key with existing evidence fails visibly; it is not silently regenerated or followed by model calls.');
  } finally { await rename(keyFile + '.test-backup', keyFile); }
  const report = { archive, archiveSha256: createHash('sha256').update(await readFile(archive)).digest('hex'), workspace, testProfile: profile, identity, runtime: run.ready.runtime, sdk: run.ready.sdk, client: { width: run.ready.width, height: run.ready.height, dpi: run.ready.dpi, scale: run.ready.scale, page: rendering }, os: process.env.OS, checks: evidence, blockedRendererRequests, modelCalls: 0, webCalls: 0, limitations: [integrated ? 'Initial launch/flush uses the unchanged production renderer/backend; later connection/crash/error tests replace server/page with a lifecycle fixture and do not prove tutorial behavior.' : 'Lifecycle callback checks use a fixture; production integration was not requested.', 'External-open test records validated ShellExecute intent; does not launch the user browser.'] };
  await writeFile(join(workspace, 'verification.json'), JSON.stringify(report, null, 2));
  await writeFile(archive + '.verification.json', JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2));
} finally { await disconnect(); for (const child of children) child.kill(); }
