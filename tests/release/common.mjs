/* global indexedDB */
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { createHash } from 'node:crypto';
export const evidence = resolve('docs/work-products/v0.1-local-first-three/R01');
mkdirSync(evidence, { recursive: true });
export const testedCommit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim();
export const sha256 = value => createHash('sha256').update(value).digest('hex');
export function save(name, value, secrets = []) { const text = JSON.stringify({ testedCommit, ...value }, null, 2); if (secrets.some(secret => secret && text.includes(secret))) throw Error('Evidence privacy guard rejected output'); writeFileSync(resolve(evidence, name), text); }
export async function production() {
  const reservation = createServer(); await new Promise(resolve => reservation.listen(0, '127.0.0.1', resolve)); const port = reservation.address().port; await new Promise(resolve => reservation.close(resolve));
  const child = spawn(process.execPath, ['dist/server/index.js'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: String(port), NODE_ENV: 'production' } });
  let stdout = '', stderr = ''; child.stdout.on('data', chunk => { stdout += chunk; }); child.stderr.on('data', chunk => { stderr += chunk; });
  const origin = `http://127.0.0.1:${port}`;
  try {
    for (let count = 0; count < 600; count++) { if (child.exitCode !== null) throw Error('Production process exited early'); try { if ((await globalThis.fetch(`${origin}/api/v1/health`)).ok) break; } catch { /* local startup polling only */ } await new Promise(resolve => setTimeout(resolve, 100)); }
    if (!(await globalThis.fetch(`${origin}/api/v1/health`)).ok) throw Error('Production unavailable');
  } catch (error) {
    if (child.exitCode === null) { const exit = once(child, 'exit'); child.kill(); await exit; }
    save('startup-failure.json', { origin, servicePid: child.pid, stdout, stderr, processClosed: true }); throw error;
  }
  return { origin, child, async close() { if (child.exitCode === null) { const exit = once(child, 'exit'); child.kill(); await exit; } let closed = false; try { await globalThis.fetch(`${origin}/api/v1/health`); } catch { closed = true; } return { servicePid: child.pid, serverExited: child.exitCode !== null || child.signalCode !== null, portClosed: closed, stdout, stderr, closedAt: new Date().toISOString() }; } };
}
export async function storage(page) {
  return page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => { const request = indexedDB.open('agent-learning-workspace'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const result = {}; for (const name of db.objectStoreNames) { if (name === 'credentialFileHandles') continue; result[name] = await new Promise((resolve, reject) => { const request = db.transaction(name).objectStore(name).getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); }); } db.close(); return result;
  });
}
export function conversation(state, levelId) { const draft = state.drafts.find(item => item.levelId === levelId); const head = state.conversationHeads.find(item => item.draftId === draft.draftId); return state.conversationRevisions.find(item => item.revisionId === head.revisionId); }
export function buildManifest() {
  const entries = []; const walk = dir => { for (const entry of readdirSync(dir, { withFileTypes: true })) { const path = resolve(dir, entry.name); if (entry.isDirectory()) walk(path); else { const bytes = readFileSync(path); entries.push({ path: relative(process.cwd(), path).replaceAll('\\', '/'), bytes: bytes.length, sha256: sha256(bytes) }); } } }; walk(resolve('dist'));
  return { productVersion: JSON.parse(readFileSync('package.json', 'utf8')).version, node: process.version, pnpm: '11.19.0', lockfileSha256: sha256(readFileSync('pnpm-lock.yaml')), files: entries };
}
