import { cp, mkdir, mkdtemp, readFile, rename, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectProductionLicenses, copyProductionDependencies } from './launcher/copy-dependencies.mjs';
import { prepareWebView2 } from './launcher/prepare-webview2.mjs';
import { zipDirectory } from './launcher/zip-directory.mjs';

if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('Build this Windows x64 package on Windows x64.');
// Default: use the system Evergreen WebView2 Runtime (built into Windows 11, normally present on Windows 10).
// --offline additionally bundles the ~670 MB Fixed Runtime for machines without it.
const offline = process.argv.includes('--offline');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
if (process.versions.node !== manifest.engines.node) throw new Error(`Package with Node ${manifest.engines.node}; found ${process.versions.node}.`);
const nodeLock = JSON.parse(await readFile(join(root, 'scripts/launcher/node-lock.json'), 'utf8'));
if (nodeLock.version !== process.versions.node || createHash('sha256').update(await readFile(process.execPath)).digest('hex') !== nodeLock.sha256) throw new Error('Node executable does not match the locked official distribution.');
execFileSync(process.execPath, [join(root, 'scripts/build.mjs')], { cwd: root, stdio: 'inherit', windowsHide: true });
const runtimePackages = JSON.parse(await readFile(join(root, 'dist/server/runtime-packages.json'), 'utf8')).packages;
const releaseRoot = join(root, 'release');
await mkdir(releaseRoot, { recursive: true });
const staging = await mkdtemp(join(releaseRoot, '.staging-'));
const webview = await prepareWebView2(root, { fixedRuntime: offline });
const app = join(staging, 'app');
await mkdir(app, { recursive: true });
// Source maps are development aids; the launcher never persists backend stack traces.
await cp(join(root, 'dist'), join(app, 'dist'), { recursive: true, filter: source => !source.endsWith('.map') });
await writeFile(join(app, 'package.json'), JSON.stringify({ name: manifest.name, version: manifest.version, private: true, type: 'module' }, null, 2));
console.log(`Copying runtime packages (${runtimePackages.join(', ')}) as portable files…`);
const dependencies = await copyProductionDependencies(root, join(app, 'node_modules'), runtimePackages);
console.log(`Copied ${dependencies.packages.length} runtime packages (${dependencies.copies} directory copies).`);
await mkdir(join(staging, 'runtime'));
await cp(process.execPath, join(staging, 'runtime', 'node.exe'));
// Vendored from the matching upstream Node tag, including runtime third-party notices.
await cp(join(root, 'scripts/launcher/licenses', `node-v${process.versions.node}.txt`), join(staging, 'runtime', 'LICENSE.txt'));
await cp(join(root, 'scripts/launcher/README.txt'), join(staging, '使用说明.txt'));
// Bundled server/web code no longer carries package directories, so ship every production license here.
const licenses = await collectProductionLicenses(root);
await writeFile(join(staging, 'THIRD-PARTY-NOTICES.json'), JSON.stringify(licenses.packages, null, 2));
await writeFile(join(staging, 'THIRD-PARTY-LICENSES.txt'), licenses.text);
if (offline) {
  await cp(webview.runtime, join(staging, 'runtime/webview2'), { recursive: true });
  await cp(join(root, 'scripts/launcher/licenses/webview2-fixed-runtime.html'), join(staging, 'WebView2-Runtime-LICENSE.html'));
}
for (const dll of ['Core', 'WinForms']) await cp(join(webview.sdk, `lib/net462/Microsoft.Web.WebView2.${dll}.dll`), join(staging, `Microsoft.Web.WebView2.${dll}.dll`));
await cp(join(webview.sdk, 'runtimes/win-x64/native/WebView2Loader.dll'), join(staging, 'WebView2Loader.dll'));
for (const name of ['LICENSE.txt', 'NOTICE.txt']) await cp(join(webview.sdk, name), join(staging, `WebView2-SDK-${name}`));
await cp(join(root, 'scripts/launcher/webview2-lock.json'), join(staging, 'webview2-lock.json'));
const powershell = join(process.env.SystemRoot ?? 'C:/Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe');
execFileSync(powershell, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', join(root, 'scripts/launcher/build-native.ps1'), '-Source', join(root, 'scripts/launcher/Launcher.cs'), '-Destination', join(staging, 'Agent学习.exe'), '-Sdk', webview.sdk], { stdio: 'inherit', windowsHide: true });
await writeFile(join(staging, 'Agent学习.exe.config'), '<?xml version="1.0" encoding="utf-8"?><configuration><startup><supportedRuntime version="v4.0" sku=".NETFramework,Version=v4.8"/></startup></configuration>');
const timestamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
const name = `AgentLearning-${manifest.version}-windows-x64${offline ? '-offline' : ''}-${timestamp}`;
const runtime = offline ? { mode: 'fixed', version: webview.lock.runtime.version } : { mode: 'evergreen', minimumVersion: '120.0.0.0' };
await writeFile(join(staging, 'release.json'), JSON.stringify({ product: 'agent-learning', version: manifest.version, node: process.versions.node, platform: 'windows-x64', builtAt: new Date().toISOString(), origin: 'http://127.0.0.1:3210', webview2: { sdk: webview.lock.sdk.version, runtime }, storage: 'LocalAppData/AgentLearningDesktop', desktopBridge: 1, runtimePackages, packageCount: dependencies.packages.length, packageCopies: dependencies.copies }, null, 2));
const destination = join(releaseRoot, name);
await rename(staging, destination);
console.log('Creating portable ZIP…');
const { sha256, bytes, files } = await zipDirectory(destination, `${destination}.zip`);
console.log(JSON.stringify({ directory: destination, zip: `${destination}.zip`, zipBytes: bytes, files, sha256, webview2: runtime, dependencies: dependencies.packages.length }, null, 2));
