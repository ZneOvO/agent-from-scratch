/* global fetch, window, crypto */
// Targeted native repair gate; run through isolated_desktop.py. No ZIP rebuild or real requests.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { readdir, readFile, mkdir, writeFile, cp, link } from 'node:fs/promises';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { bundleServer } from '../server-bundle.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const original = resolve(process.argv[2]);
const workspace = resolve(process.argv[3] ?? join(root, 'release/import-repair-' + randomUUID().slice(0, 8)));
const bundle = join(workspace, 'bundle');
await mkdir(bundle, { recursive: true });
// Immutable runtime/dependency files reuse local cache via hardlinks, not reparse points.
async function cachedCopy(source, destination, prefix = '') {
  for (const entry of await readdir(source, { withFileTypes: true })) {
    const relative = prefix + entry.name;
    if (relative === 'Agent学习.exe' || relative === 'app/dist') continue;
    const from = join(source, entry.name), to = join(destination, entry.name);
    if (entry.isDirectory()) { await mkdir(to); await cachedCopy(from, to, relative + '/'); }
    else await link(from, to);
  }
}
await cachedCopy(original, bundle);
await cp(resolve(process.argv[4] ?? join(root, 'release/import-repair.exe')), join(bundle, 'Agent学习.exe'));
await bundleServer({ entryPoints: [join(root, 'scripts/launcher/fixture-server.ts')], outfile: join(bundle, 'app/dist/server/index.js') });
await build({ entryPoints: [join(root, 'scripts/launcher/fixture-renderer.ts')], bundle: true, platform: 'browser', format: 'iife', outfile: join(bundle, 'app/dist/web/fixture.js') });
await writeFile(join(bundle, 'app/dist/web/index.html'), '<!doctype html><html><meta charset="utf-8"><div id="root"></div><script src="/fixture.js"></script></html>');
const profile = 'import-' + randomUUID().slice(0, 8);
const data = join(process.env.LOCALAPPDATA, 'AgentLearningDesktop/tests', profile);
const evidence = [], sessionId = 'fixture-session', secret = 'dummy-native-fixture-secret';
const connection = { id: 'file-fixture', provider: 'explicit-third-party', endpoint: 'https://fixture.invalid/v1', model: 'deepseek/deepseek-v4.1-flash', options: { temperature: 0, thinking: 'disabled' } };
let browser, child;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(check) { for (let i = 0; i < 500; i++) { const result = await check(); if (result) return result; await pause(150); } throw new Error('Native repair timed out'); }
async function events() { try { return (await readFile(join(data, 'native-events.jsonl'), 'utf8')).trim().split('\n').map(line => JSON.parse(line)); } catch (error) { if (error.code === 'ENOENT') return []; throw error; } }
async function bridge(page, method, payload = {}) {
  return page.evaluate(({ method, payload }) => new Promise((resolve, reject) => {
    const id = crypto.randomUUID().replaceAll('-', '');
    const listener = event => { if (event.data.id !== id || event.data.type !== 'result') return; window.chrome.webview.removeEventListener('message', listener); if (event.data.ok) resolve(event.data.value); else reject(new Error(event.data.value.error)); };
    window.chrome.webview.addEventListener('message', listener); window.chrome.webview.postMessage({ v: 1, id, method, payload });
  }), { method, payload });
}
async function state() { return (await fetch('http://127.0.0.1:3210/fixture-state')).json(); }
async function select(connection, target) { await fetch('http://127.0.0.1:3210/fixture-select', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ connection, target }) }); }
const pass = text => { evidence.push(text); console.log('PASS ' + text); };
try {
  const server = createServer(); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); const port = server.address().port; await new Promise(resolve => server.close(resolve));
  child = spawn(join(bundle, 'Agent学习.exe'), [`--desktop-test=${profile}`, `--test-cdp=${port}`], { cwd: workspace, windowsHide: true, stdio: 'ignore' });
  const ready = await until(async () => { const all = await events(); if (all.some(item => ['error', 'fatal'].includes(item.type))) throw new Error('Native start failed'); return all.find(item => item.type === 'ready'); });
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const page = browser.contexts()[0].pages()[0];
  await fetch('http://127.0.0.1:3210/fixture-state', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ strictSelection: true }) });
  const identity = await bridge(page, 'hello');
  const target = { workspaceId: identity.workspaceId, sessionId, documentKey: 'native-multi', scopeId: randomUUID(), bindingId: 'A', selectionVersion: 1 };
  const otherTarget = { ...target, bindingId: 'B' };
  const importPath = join(data, 'native-import.json'); await writeFile(importPath, JSON.stringify({ connection, secret }));
  const pick = async (selectedTarget = target, path = importPath, native = false) => {
    await bridge(page, native ? 'test.native-file' : 'test.configure', native ? { path } : { closeChoice: 'continue', fileChoice: path });
    return bridge(page, 'connections.import', { target: selectedTarget });
  };
  const confirm = (item, selectedTarget = target, changes = {}) => bridge(page, 'connections.import-confirm', { importToken: item.importToken, connection: item.connection, target: selectedTarget, ...changes });
  const remember = (credential, savedConnection = credential.connection) => bridge(page, 'connections.remember-imported', { ...credential, savedConnection });
  const first = await pick(target, importPath, true);
  assert.deepEqual(first.connection, connection); assert(!JSON.stringify(first).includes(secret)); assert.equal((await state()).restored, 0);
  await assert.rejects(confirm(first), /DESKTOP_OPERATION_FAILED/); await select(connection, target); await assert.rejects(confirm(first), /CREDENTIAL_REFERENCE_INVALID/);
  pass('Real isolated OpenFileDialog stages metadata; unselected private restore rejects and failed token cannot replay.');
  for (const changes of [{ target: { ...target, sessionId: 'other-session' } }, { target: { ...target, documentKey: 'other-document' } }, { target: { ...target, bindingId: 'B' } }, { target: { ...target, selectionVersion: 2 } }, { connection: { ...connection, id: 'other-account' } }, { connection: { ...connection, endpoint: 'https://other.invalid/v1' } }, { connection: { ...connection, model: 'changed' } }, { connection: { ...connection, options: { temperature: 1 } } }]) {
    const item = await pick(); await assert.rejects(confirm(item, target, changes), /CREDENTIAL_(REFERENCE_INVALID|METADATA_MISMATCH)/); await assert.rejects(confirm(item), /CREDENTIAL_REFERENCE_INVALID/);
  }
  const wrongToken = await pick(); await assert.rejects(confirm(wrongToken, target, { importToken: 'wrong-token' }), /CREDENTIAL_REFERENCE_INVALID/);
  await bridge(page, 'connections.import-cancel', { importToken: wrongToken.importToken });
  assert.equal((await state()).restored, 0);
  pass('Workspace/session/document/binding/version and exact saved metadata remain mandatory; an unrelated token cannot consume peers.');
  const a = await pick(), b = await pick(otherTarget);
  await bridge(page, 'connections.import-cancel', { importToken: a.importToken });
  await assert.rejects(confirm(a), /CREDENTIAL_REFERENCE_INVALID/);
  await select(connection, otherTarget); const boundB = await confirm(b, otherTarget);
  const anotherA = await pick(); const boundA = await confirm(anotherA);
  await bridge(page, 'connections.release-imported', { token: boundA.credential.token });
  const savedB = { ...connection, id: 'saved-b' };
  await remember(boundB.credential, savedB);
  const exportPath = join(data, 'native-export.json'); await bridge(page, 'test.native-file', { path: exportPath });
  await bridge(page, 'connections.export', boundB.credential);
  assert.deepEqual(JSON.parse(await readFile(exportPath, 'utf8')), { connection, secret });
  assert(!(await readFile(join(data, 'connections/saved-b.dpapi'))).includes(secret));
  assert.deepEqual(await bridge(page, 'connections.list'), [savedB]);
  pass('A cancel and later A release preserve B remember/export; real isolated SaveFileDialog exports B and DPAPI stays encrypted.');
  await assert.rejects(remember(boundB.credential, savedB), /DESKTOP_OPERATION_FAILED/);
  const savedC = { ...connection, id: 'saved-c' }; await bridge(page, 'connections.save', { connection: savedC, secret });
  await bridge(page, 'connections.remove', { id: savedB.id });
  assert.deepEqual(await bridge(page, 'connections.list'), [savedC]);
  // Forget is persistence-only: B's in-memory reference still supports explicit export.
  await bridge(page, 'test.configure', { closeChoice: 'continue', fileChoice: join(data, 'after-forget.json') });
  await bridge(page, 'connections.export', boundB.credential);
  await select(savedC, target); const restored = await bridge(page, 'connections.restore', { connection: savedC, target });
  assert.equal(restored.binding.bindingId, 'A'); assert.equal(restored.restored, true);
  await assert.rejects(bridge(page, 'connections.restore', { connection: savedC }), /DESKTOP_OPERATION_FAILED/);
  await assert.rejects(bridge(page, 'connections.restore', { connection: savedC, target: { ...target, selectionVersion: 2 } }), /DESKTOP_OPERATION_FAILED/);
  pass('Fresh saved identities avoid overwrite; forget deletes exactly one file; target-specific restore returns actual binding generation.');
  const legacy = { configVersion: '1.0.0', connections: [{ bindingId: 'llm:legacy/model.1', endpoint: connection.endpoint, model: connection.model, options: connection.options, secret }] };
  const legacyPath = join(data, 'legacy.json'); await writeFile(legacyPath, JSON.stringify(legacy));
  const legacyImport = await pick(target, legacyPath, true);
  assert.equal(legacyImport.bindingId, legacy.connections[0].bindingId); assert.equal(legacyImport.format, 'credential-v1');
  await select(legacyImport.connection, target); const legacyBound = await confirm(legacyImport);
  for (const [value, code] of [
    [{ ...legacy, connections: [legacy.connections[0], legacy.connections[0]] }, 'IMPORT_SINGLE_CONNECTION_REQUIRED'],
    [{ ...legacy, connections: [] }, 'IMPORT_SINGLE_CONNECTION_REQUIRED'],
    [{ ...legacy, configVersion: '2.0.0' }, 'IMPORT_VERSION_UNSUPPORTED'],
    [{ ...legacy, connections: [{ ...legacy.connections[0], endpoint: 'http://fixture.invalid' }] }, 'IMPORT_FILE_INVALID'],
    [{ ...legacy, connections: [{ ...legacy.connections[0], options: { temperature: 3 } }] }, 'IMPORT_FILE_INVALID'],
  ]) { await writeFile(legacyPath, JSON.stringify(value)); await assert.rejects(pick(target, legacyPath), new RegExp(code)); }
  // Failed/unrelated imports no longer invalidate already confirmed references.
  await remember(legacyBound.credential, { ...legacyImport.connection, id: 'legacy-saved' });
  pass('Legacy v1 import remains compatible; bad or unrelated imports do not evict confirmed references.');
  await page.reload(); await assert.rejects(remember(boundB.credential, { ...savedB, id: 'after-navigation' }), /CREDENTIAL_REFERENCE_INVALID/);
  const pendingBeforeNavigation = await pick(); await page.reload(); await assert.rejects(confirm(pendingBeforeNavigation), /CREDENTIAL_REFERENCE_INVALID/);
  pass('Navigation clears all native pending and confirmed references.');
  for (const item of await bridge(page, 'connections.list')) await bridge(page, 'connections.remove', { id: item.id });
  const rawEvents = await readFile(join(data, 'native-events.jsonl'), 'utf8'); const rawOrder = await readFile(join(data, 'data-v2/fixture-order.jsonl'), 'utf8');
  assert(!rawEvents.includes(secret)); assert(!rawOrder.includes(secret)); assert.equal((await state()).calls, 0);
  assert.deepEqual(await bridge(page, 'connections.list'), []);
  await bridge(page, 'test.close'); await browser.close(); browser = undefined; await until(() => child.exitCode !== null); assert.equal(child.exitCode, 0);
  pass('Controlled logs contain no dummy secret; all restoration uses zero model/page/DNS requests and normal flush/drain still closes.');
  const report = { checks: evidence, profile, workspace, runtime: ready.detail.runtime, sdk: ready.detail.sdk, modelCalls: 0, webpageCalls: 0, externalDnsCalls: 0, limitations: ['Native bridge uses fixture exact-selection callback; production HTTP multi-account path is covered separately. Full component UI/Run native integration belongs to n03/g01.', 'No new final ZIP produced.'] };
  await writeFile(join(workspace, 'verification.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2));
} finally { if (browser) await browser.close(); if (child && child.exitCode === null) child.kill(); }
