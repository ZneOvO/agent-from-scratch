/* global fetch */
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, writeFile, stat, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { unzipSync } from 'fflate';
// The SDK (managed DLLs + loader) is always shipped. The ~670 MB Fixed Runtime is only
// prepared for the offline package; the default package uses the system Evergreen runtime.
export async function prepareWebView2(root, { fixedRuntime = false } = {}) {
  const lock = JSON.parse(await readFile(join(root, 'scripts/launcher/webview2-lock.json'), 'utf8'));
  const cache = join(root, 'release/cache'); await mkdir(cache, { recursive: true });
  async function obtain(spec, name) {
    const target = join(cache, name);
    let bytes;
    try { bytes = await readFile(target); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (!bytes) { const response = await fetch(spec.url); if (!response.ok) throw new Error(`Official download failed: ${response.status}`); bytes = Buffer.from(await response.arrayBuffer()); await writeFile(target, bytes, { flag: 'wx' }); }
    if (createHash('sha256').update(bytes).digest('hex') !== spec.sha256) throw new Error(`Checksum mismatch: ${name}`);
    return { target, bytes };
  }
  const sdkArchive = await obtain(lock.sdk, 'webview2-sdk.zip');
  const sdk = join(cache, 'sdk');
  // Always re-extract verified sources; cached extracted DLLs are not trusted.
  for (const [name, bytes] of Object.entries(unzipSync(sdkArchive.bytes))) {
    if (name.endsWith('/')) continue;
    if (name.split('/').some(part => part === '..') || name.startsWith('/')) throw new Error('Invalid SDK path');
    const target = join(sdk, name); await mkdir(join(target, '..'), { recursive: true }); await writeFile(target, bytes);
  }
  if (!fixedRuntime) return { sdk, runtime: undefined, lock };
  const runtimeArchive = await obtain(lock.runtime, 'webview2-runtime.cab');
  const fixed = await mkdtemp(join(cache, '.fixed-'));
  const runtime = join(fixed, lock.runtime.directory);
  // Expand into a fresh private cache tree, so stale extracted files cannot enter a release.
  execFileSync('expand.exe', [runtimeArchive.target, '-F:*', fixed], { stdio: 'ignore', windowsHide: true });
  await stat(join(runtime, 'msedgewebview2.exe'));
  if (!(await readdir(runtime)).length) throw new Error('Empty Fixed Runtime');
  const license = await readFile(join(root, 'scripts/launcher/licenses', lock.runtime.licenseFile));
  if (createHash('sha256').update(license).digest('hex') !== lock.runtime.licenseSha256) throw new Error('Runtime license checksum mismatch');
  return { sdk, runtime, lock };
}
