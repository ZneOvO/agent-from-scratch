/** Bounded background diagnostic. Uses a new temporary profile, never a personal browser profile. */
import { chromium } from '@playwright/test';
import { spawn, execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import { promisify } from 'node:util';

const options = Object.fromEntries(process.argv.slice(2).map(argument => argument.replace(/^--/, '').split('=')));
const candidates = {
  chrome: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  edge: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  cft: 'C:/Users/23985/AppData/Local/ms-playwright/chromium-1243/chrome-win64/chrome.exe'
};
const browserName = options.browser ?? 'chrome';
if (!Object.hasOwn(candidates, browserName)) throw new Error('Choose --browser=chrome, edge, or cft');
const executablePath = candidates[browserName];
const phase = options.phase ?? 'launch';
if (!['launch', 'handles'].includes(phase)) throw new Error('Choose --phase=launch or handles');
const output = resolve(options.output ?? `docs/work-products/v0.1-local-first-three/N06/native-followup-${browserName}-${phase}.json`);
const sandboxRoot = await mkdtemp(join(tmpdir(), 'n06-native-probe-'));
const profilePath = join(sandboxRoot, 'profile');
const pseudoKey = 'N06-NATIVE-PROBE-FAKE-KEY-NOT-REAL';
const fixturePath = join(sandboxRoot, 'explicit-test-credential.json');
const report = { startedAt: new Date().toISOString(), browserName, phase, executablePath, isolation: { headless: true, windowsHide: true, ownTemporaryProfile: true, personalProfileRead: false, foregroundAutomation: false }, stages: [] };
const record = (stage, value) => { report.stages.push({ stage, ...value }); };
const errorFact = error => ({ name: error?.name ?? 'Error', code: error?.code ?? null, message: String(error?.message ?? error).replaceAll(pseudoKey, '<REDACTED>') });
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const bounded = async (promise, ms, label) => {
  let timer;
  try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms} ms`)), ms); })]); }
  finally { clearTimeout(timer); }
};
let child;
let browser;
let server;

const pageHtml = `<!doctype html><html><meta charset="utf-8"><title>N06 isolated native file probe</title>
<div id="drop" style="width:500px;height:300px;border:1px solid black">Native external file drop probe</div>
<button id="permission">Request read permission in headless context</button>
<button id="picker">Open native picker in headless context</button><script>
globalThis.probe = { drop: null, permission: null, picker: null };
document.querySelector('#drop').addEventListener('dragover', event => event.preventDefault());
document.querySelector('#drop').addEventListener('drop', async event => {
  event.preventDefault();
  try {
    const item = Array.from(event.dataTransfer.items).find(item => item.kind === 'file');
    globalThis.nativeHandle = await item.getAsFileSystemHandle();
    globalThis.probe.drop = { ok: true, kind: nativeHandle.kind, name: nativeHandle.name, trustedEvent: event.isTrusted };
  } catch(error) { globalThis.probe.drop = { ok: false, name: error.name, message: error.message }; }
});
document.querySelector('#picker').addEventListener('click', async () => {
  try { const handles = await showOpenFilePicker({multiple:false}); globalThis.probe.picker = { ok: true, count: handles.length }; }
  catch(error) { globalThis.probe.picker = { ok: false, name: error.name, message: error.message }; }
});
document.querySelector('#permission').addEventListener('click', async () => {
  try { const permission = await nativeHandle.requestPermission({mode:'read'}); globalThis.probe.permission = { ok: true, permission }; }
  catch(error) { globalThis.probe.permission = { ok: false, name: error.name, message: error.message }; }
});
</script></html>`;

async function launch() {
  const args = ['--headless=new', '--no-startup-window', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-extensions', '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0', `--user-data-dir=${profilePath}`, 'about:blank'];
  let stderr = '';
  child = spawn(executablePath, args, { windowsHide: true, detached: false, stdio: ['ignore', 'pipe', 'pipe'] });
  const endpoint = await bounded(new Promise((resolveEndpoint, reject) => {
    child.once('error', reject);
    child.once('exit', (code, signal) => reject(new Error(`Browser exited before CDP: code=${code}, signal=${signal}, stderr=${stderr.slice(-2500)}`)));
    child.stderr.on('data', chunk => { stderr += String(chunk); const match = /DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/[^\s]+)/.exec(stderr); if (match) resolveEndpoint(match[1]); });
  }), 12000, 'Browser launch');
  browser = await chromium.connectOverCDP(endpoint, { timeout: 10000 });
  const context = browser.contexts()[0];
  await context.route('**/*', route => new URL(route.request().url()).origin === report.origin ? route.continue() : route.abort());
  const page = await context.newPage();
  await page.goto(report.origin);
  return page;
}
async function closeBrowser() {
  const ownedChild = child;
  if (!ownedChild) return;
  const exited = ownedChild.exitCode !== null || ownedChild.signalCode !== null ? Promise.resolve() : once(ownedChild, 'exit').catch(() => undefined);
  if (browser) {
    try { const session = await browser.newBrowserCDPSession(); await session.send('Browser.close'); } catch { /* Browser may already have exited. */ }
    await browser.close().catch(() => undefined); browser = undefined;
  }
  if (ownedChild.pid && ownedChild.exitCode === null && ownedChild.signalCode === null) {
    await Promise.race([exited, delay(2000)]);
    if (ownedChild.exitCode === null && ownedChild.signalCode === null) await promisify(execFile)('taskkill', ['/PID', String(ownedChild.pid), '/T', '/F'], { windowsHide: true }).catch(() => undefined);
  }
  child = undefined;
}
async function storeNativeHandle(page) {
  return page.evaluate(async expectedKey => {
    const handle = globalThis.nativeHandle;
    const file = await handle.getFile();
    const permissions = { read: await handle.queryPermission({ mode: 'read' }), readwrite: await handle.queryPermission({ mode: 'readwrite' }) };
    const opened = globalThis.indexedDB.open('n06-native-handle-probe', 1);
    opened.onupgradeneeded = () => opened.result.createObjectStore('handles');
    const db = await new Promise((resolveDb, reject) => { opened.onsuccess = () => resolveDb(opened.result); opened.onerror = () => reject(opened.error); });
    const tx = db.transaction('handles', 'readwrite'); tx.objectStore('handles').put(handle, 'explicit-test-file');
    await new Promise((resolveTx, reject) => { tx.oncomplete = resolveTx; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });
    db.close();
    return { kind: handle.kind, name: handle.name, permissions, pseudoFileMatches: (await file.text()).includes(expectedKey), storedNativeHandle: true };
  }, pseudoKey);
}
async function readStoredHandle(page) {
  return page.evaluate(async () => {
    const opened = globalThis.indexedDB.open('n06-native-handle-probe', 1);
    const db = await new Promise((resolveDb, reject) => { opened.onsuccess = () => resolveDb(opened.result); opened.onerror = () => reject(opened.error); });
    const request = db.transaction('handles').objectStore('handles').get('explicit-test-file');
    const handle = await new Promise((resolveHandle, reject) => { request.onsuccess = () => resolveHandle(request.result); request.onerror = () => reject(request.error); });
    db.close(); globalThis.nativeHandle = handle;
    const result = { nativeHandleRestored: handle instanceof globalThis.FileSystemFileHandle, read: await handle.queryPermission({ mode: 'read' }), readwrite: await handle.queryPermission({ mode: 'readwrite' }) };
    try { const file = await handle.getFile(); result.fileReadable = true; result.bytes = file.size; }
    catch(error) { result.fileReadable = false; result.error = { name: error.name, message: error.message }; }
    return result;
  });
}

try {
  const file = await stat(executablePath); const bytes = await readFile(executablePath);
  report.executable = { bytes: file.size, mz: bytes.subarray(0, 2).toString('hex'), pe: bytes.subarray(bytes.readInt32LE(60), bytes.readInt32LE(60) + 6).toString('hex') };
  await writeFile(fixturePath, JSON.stringify({ configVersion: '1.0.0', connections: [{ bindingId: 'test-only', endpoint: 'https://example.com', model: 'test-only', options: {}, secret: pseudoKey }] }));
  server = createServer((request, response) => { response.writeHead(request.url === '/' ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8' }); response.end(request.url === '/' ? pageHtml : 'Not found'); });
  server.listen(0, '127.0.0.1'); await once(server, 'listening'); report.origin = `http://127.0.0.1:${server.address().port}`;
  let page = await launch();
  record('launch-and-capabilities', { ok: true, browserVersion: browser.version(), ...(await page.evaluate(() => ({ userAgent: globalThis.navigator.userAgent, secureContext: globalThis.isSecureContext, openPicker: typeof globalThis.showOpenFilePicker, savePicker: typeof globalThis.showSaveFilePicker, nativeHandleClass: typeof globalThis.FileSystemFileHandle }))) });
  if (phase === 'handles') {
    // Actual browser drag/drop over CDP into the isolated headless page. No DataTransfer or permission mocks.
    // This is browser automation, NOT proof of a human choosing a file or granting a native picker permission.
    const session = await page.context().newCDPSession(page);
    for (const type of ['dragEnter', 'dragOver', 'drop']) await session.send('Input.dispatchDragEvent', { type, x: 200, y: 150, data: { items: [], files: [fixturePath], dragOperationsMask: 1 } });
    await page.waitForFunction(() => globalThis.probe.drop !== null, null, { timeout: 5000 });
    const drop = await page.evaluate(() => globalThis.probe.drop); record('native-external-drop', drop);
    if (!drop.ok) throw new Error('Browser did not provide an external native handle');
    const stored = await storeNativeHandle(page);
    if (!stored.pseudoFileMatches || !stored.storedNativeHandle) throw new Error('Native handle/file identity or IndexedDB write was not verified');
    record('native-handle-idb-write', { ok: true, ...stored });
    await page.reload();
    const refreshed = await readStoredHandle(page);
    if (!refreshed.nativeHandleRestored) throw new Error('IndexedDB did not restore a native FileSystemFileHandle after refresh');
    record('native-handle-after-refresh', { ok: true, ...refreshed });
    await closeBrowser(); page = await launch();
    // Run before any Playwright evaluate or click on this new page: those can synthesize user activation.
    const pickerSession = await page.context().newCDPSession(page);
    const noGesture = await bounded(pickerSession.send('Runtime.evaluate', { expression: '(async()=>{const active=navigator.userActivation.isActive;try{await showOpenFilePicker();return {ok:true,userActivation:active}}catch(error){return {ok:false,userActivation:active,name:error.name,message:error.message}}})()', awaitPromise: true, returnByValue: true, userGesture: false }), 5000, 'Picker without gesture');
    record('native-picker-without-user-gesture', noGesture.result.value ?? { protocolError: noGesture.exceptionDetails?.text });
    const restarted = await readStoredHandle(page);
    if (!restarted.nativeHandleRestored) throw new Error('IndexedDB did not restore a native FileSystemFileHandle after browser restart');
    record('native-handle-after-browser-restart', { ok: true, ...restarted });
    // Test the picker before requesting permission: an unresolved permission prompt can block later pickers.
    await page.locator('#picker').click();
    try { await page.waitForFunction(() => globalThis.probe.picker !== null, null, { timeout: 4000 }); record('native-picker-with-automated-click', await page.evaluate(() => globalThis.probe.picker)); }
    catch (error) { record('native-picker-with-automated-click', { ok: false, ...errorFact(error), limitation: 'No human picker authorization was supplied or proven.' }); }
    await page.locator('#permission').click();
    try { await page.waitForFunction(() => globalThis.probe.permission !== null, null, { timeout: 4000 }); record('native-permission-with-automated-click', await page.evaluate(() => globalThis.probe.permission)); }
    catch (error) { record('native-permission-with-automated-click', { ok: false, ...errorFact(error), limitation: 'No human permission prompt authorization was supplied or proven.' }); }
  }
  report.probeCompleted = true;
} catch (error) { report.probeCompleted = false; record('probe-failure', errorFact(error)); process.exitCode = 1; }
finally {
  await closeBrowser();
  if (server) { server.closeAllConnections(); await new Promise(resolveClose => server.close(resolveClose)); }
  // Only remove the directory created by this script, after checking its resolved parent/name.
  const resolvedSandbox = resolve(sandboxRoot);
  if (dirname(resolvedSandbox) !== resolve(tmpdir()) || !basename(resolvedSandbox).startsWith('n06-native-probe-')) {
    process.exitCode = 1; report.temporaryProfileCleaned = false; record('cleanup-failure', { message: 'Refusing cleanup outside the generated probe directory' });
  } else {
    try { await rm(resolvedSandbox, { recursive: true, force: true }); report.temporaryProfileCleaned = true; }
    catch (error) { report.temporaryProfileCleaned = false; record('cleanup-failure', errorFact(error)); }
  }
  report.endedAt = new Date().toISOString();
  await mkdir(dirname(output), { recursive: true }); await writeFile(output, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
}
