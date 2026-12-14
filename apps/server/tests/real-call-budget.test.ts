import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, writeFile, mkdir, link, copyFile, rm, access } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { createPersistentRealCallBudget } from '../src/real-call-budget';
import { createPublicTransport } from '../../../packages/integrations/node/network';

const execute = promisify(execFile), roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) { if (!resolve(root).startsWith(resolve(tmpdir()) + sep) || !root.split(sep).at(-1)?.startsWith('canvas-n03-')) throw Error('Unsafe fixture cleanup'); await rm(root, { recursive: true, force: true }); } });
async function directory() { const root = await mkdtemp(join(tmpdir(), 'canvas-n03-')); roots.push(root); return root; }
const reservation = (kind: 'model' | 'webpage' | 'dns' = 'model') => ({ kind, method: kind === 'model' ? 'POST' as const : 'GET' as const, url: kind === 'model' ? 'https://api.deepseek.com/chat/completions' : kind === 'webpage' ? 'https://docs.python.org/3/library/json.html' : 'https://dns.google/resolve?name=docs.python.org&type=1', redirectIndex: 0, requestBytes: 0 });
describe('formal desktop real-call ledger opt-in', () => {
  it('persists reservations before every dispatch, preserves failure/crash usage after restart, blocks nonofficial models and concurrent owners', async () => {
    const path = join(await directory(), 'ledger.jsonl'), budget = await createPersistentRealCallBudget(path);
    await expect(createPersistentRealCallBudget(path)).rejects.toMatchObject({ code: 'REAL_LEDGER_ALREADY_OWNED' });
    await expect(budget.beforeDispatch({ ...reservation(), url: 'https://api.other-provider.example/chat/completions' })).rejects.toMatchObject({ code: 'REAL_AUDIT_TARGET_BLOCKED' });
    const dns = await budget.beforeDispatch(reservation('dns')); await dns?.settled({ outcome: 'response', status: 200, sent: true });
    let sends = 0;
    const transport = createPublicTransport({ dns: async () => [{ address: '93.184.216.34', family: 4 }], beforeDispatch: budget.beforeDispatch, dispatch: async () => { sends++; const lines = (await readFile(path, 'utf8')).trim().split('\n').map(line => JSON.parse(line)); expect(lines.at(-1)).toMatchObject({ event: 'reserve', kind: 'model' }); throw Error('failed attempt fixture'); } });
    await expect(transport.open({ ...reservation(), signal: new AbortController().signal, maxDownloadBytes: 100, maxDecodedBytes: 100, maxRedirects: 0, onSent() {} })).rejects.toThrow('failed attempt fixture');
    expect(sends).toBe(1); await budget.beforeDispatch(reservation('webpage')); // Simulate a crash before its result.
    expect(budget.usage()).toEqual({ model: 1, webpage: 1, dns: 1 }); await budget.close();
    const reopened = await createPersistentRealCallBudget(path); expect(reopened.usage()).toEqual({ model: 1, webpage: 1, dns: 1 }); await reopened.close();
    expect(await readFile(path, 'utf8')).not.toMatch(/authorization|secret|headers|messages|body/i);
  });
  it('enforces 48/24 before dispatch and never resets malformed existing ledgers', async () => {
    const path = join(await directory(), 'ledger.jsonl'), budget = await createPersistentRealCallBudget(path);
    for (let i = 0; i < 48; i++) await budget.beforeDispatch(reservation());
    for (let i = 0; i < 24; i++) await budget.beforeDispatch(reservation('webpage'));
    await expect(budget.beforeDispatch(reservation())).rejects.toMatchObject({ code: 'REAL_CALL_BUDGET_EXHAUSTED' }); await expect(budget.beforeDispatch(reservation('webpage'))).rejects.toMatchObject({ code: 'REAL_CALL_BUDGET_EXHAUSTED' });
    await budget.beforeDispatch(reservation('dns')); expect(budget.usage()).toEqual({ model: 48, webpage: 24, dns: 1 }); await budget.close();
    const reopened = await createPersistentRealCallBudget(path); await expect(reopened.beforeDispatch(reservation())).rejects.toMatchObject({ code: 'REAL_CALL_BUDGET_EXHAUSTED' }); await reopened.close();
    await writeFile(path, '{"partial":'); await expect(createPersistentRealCallBudget(path)).rejects.toMatchObject({ code: 'REAL_LEDGER_INCOMPLETE' }); expect(await readFile(path, 'utf8')).toBe('{"partial":');
  });
  it('proves the unchanged native LocalService passes the explicit audit variable to its owned Node child', async () => {
    const root = await directory();
    for (const path of ['runtime', 'app/dist/server', 'app/dist/web', 'app/node_modules/jsdom']) await mkdir(join(root, path), { recursive: true });
    try { await link(process.execPath, join(root, 'runtime/node.exe')); }
    catch (error) {
      if (!error || typeof error !== 'object' || Reflect.get(error, 'code') !== 'EXDEV') throw error;
      // Isolated D: fixtures can live on a different volume from the C: runtime.
      await copyFile(process.execPath, join(root, 'runtime/node.exe'));
    }
    await writeFile(join(root, 'release.json'), '{}'); await writeFile(join(root, 'app/node_modules/jsdom/package.json'), '{}'); await writeFile(join(root, 'app/dist/web/index.html'), 'fixture');
    await writeFile(join(root, 'app/dist/server/index.js'), "require('node:readline').createInterface({input:process.stdin}).once('line',()=>{require('node:fs').writeFileSync(require('node:path').resolve('../env-seen.json'),JSON.stringify({audit:process.env.AGENT_LEARNING_REAL_CALL_LEDGER,mode:process.env.NODE_ENV,port:process.env.PORT}));process.exit(0)});");
    const exe = join(root, 'budget-host.exe'), ledger = join(root, 'isolated-audit.jsonl');
    await execute('C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe', ['/nologo', '/target:exe', '/platform:x64', `/out:${exe}`, '/r:System.Net.Http.dll', '/r:System.Web.Extensions.dll', resolve('scripts/launcher/LocalService.cs'), resolve('tests/fixtures/canvas-budget-host.cs')], { cwd: process.cwd(), windowsHide: true });
    await execute(exe, [root], { cwd: root, windowsHide: true, timeout: 15000, env: { ...process.env, AGENT_LEARNING_REAL_CALL_LEDGER: ledger } });
    expect(JSON.parse(await readFile(join(root, 'env-seen.json'), 'utf8'))).toEqual({ audit: ledger, mode: 'production', port: '3210' });
  });
  it.each(['exit-immediately', 'exit-before-parent-event'])('linearizes two dead-owner recovery processes after both observed the same stale guard (%s)', async rejectionMode => {
    const root = await directory(), path = join(root, 'recovery-ledger.jsonl');
    const initial = await createPersistentRealCallBudget(path); await initial.beforeDispatch(reservation()); await initial.close();
    const before = await readFile(path, 'utf8'), dead = Number((await execute(process.execPath, ['-e', 'process.stdout.write(String(process.pid))'], { windowsHide: true })).stdout);
    await writeFile(`${path}.guard`, JSON.stringify({ pid: dead, nonce: randomUUID() }));
    const children = ['a', 'b'].map(label => spawn(process.execPath, ['--import', 'tsx', resolve('tests/fixtures/canvas-budget-recovery-child.ts'), path, root, label, rejectionMode], { cwd: process.cwd(), windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }));
    const lifecycleErrors: Error[] = [], stderr = children.map(() => '');
    const exited = children.map((child, index) => {
      child.on('error', error => lifecycleErrors.push(error));
      for (const stream of [child.stdin, child.stdout, child.stderr]) stream.on('error', error => lifecycleErrors.push(error));
      child.stderr.on('data', data => { stderr[index] += String(data); });
      return new Promise<{ code: number | null; signal: NodeJS.Signals | null }>(resolve => child.once('close', (code, signal) => resolve({ code, signal })));
    });
    const replies = children.map((child, index) => new Promise<{ opened: boolean; code?: string }>((resolve, reject) => {
      let buffer = '', replied = false; const timer = setTimeout(() => reject(Error(`Recovery fixture child timeout: ${stderr[index]}`)), 15000);
      child.stdout.on('data', data => {
        buffer += String(data);
        if (!replied && buffer.includes('\n')) {
          replied = true; clearTimeout(timer);
          try { resolve(JSON.parse(buffer.split('\n')[0]!)); } catch (error) { reject(error); }
        }
      });
      child.once('error', error => { clearTimeout(timer); reject(error); });
      child.once('close', (code, signal) => { clearTimeout(timer); if (!replied) reject(Error(`Recovery fixture closed before replying (${code}, ${signal}): ${stderr[index]}`)); });
    }));
    // Observe early failures while the parent waits at the stale-owner barrier.
    const repliesReady = Promise.all(replies).then(results => ({ results }), error => ({ error }));
    try {
      for (let i = 0; i < 1000; i++) { try { await access(join(root, 'observed-a')); await access(join(root, 'observed-b')); break; } catch { if (i === 999) throw Error('Both contenders did not reach dead-owner read'); await new Promise(resolve => setTimeout(resolve, 10)); } }
      await writeFile(join(root, 'recover-go'), 'release both observed stale owners');
      const outcome = await repliesReady; if ('error' in outcome) throw outcome.error;
      const results = outcome.results; expect(results.filter(result => result.opened)).toHaveLength(1); expect(results.filter(result => !result.opened).map(result => result.code)).toEqual(expect.arrayContaining([expect.stringMatching(/REAL_LEDGER_(RECOVERY_BUSY|ALREADY_OWNED)/)]));
      if (rejectionMode === 'exit-before-parent-event') {
        const rejected = children[results.findIndex(result => !result.opened)]!;
        if (!rejected.pid) throw Error('Rejected contender did not spawn');
        // Keep exit/close callbacks queued while the real OS process exits.
        // The old broadcast checked exitCode === null in this exact window.
        writeFileSync(join(root, 'rejected-exit-go'), 'allow the rejected contender to exit');
        const deadline = Date.now() + 5000, pause = new Int32Array(new SharedArrayBuffer(4));
        for (;;) {
          try { process.kill(rejected.pid, 0); }
          catch (error) { if (error && typeof error === 'object' && Reflect.get(error, 'code') === 'ESRCH') break; throw error; }
          if (Date.now() >= deadline) throw Error('Rejected contender did not exit');
          Atomics.wait(pause, 0, 0, 10);
        }
        expect(rejected.exitCode).toBeNull(); expect(rejected.killed).toBe(false);
      }
      // Only an opened contender is waiting for input; exitCode is not a
      // readiness signal for the rejected process or its pipe.
      const winner = children[results.findIndex(result => result.opened)]!;
      await new Promise<void>((resolve, reject) => winner.stdin.write('release\n', error => error ? reject(error) : resolve()));
      winner.stdin.end();
      const exits = await Promise.all(exited); expect(exits).toEqual(children.map(() => ({ code: 0, signal: null })));
      expect(lifecycleErrors).toEqual([]); expect(stderr).toEqual(children.map(() => ''));
      expect(await readFile(path, 'utf8')).toBe(before);
      const reopened = await createPersistentRealCallBudget(path); expect(reopened.usage()).toEqual({ model: 1, webpage: 0, dns: 0 }); await reopened.close();
      if (process.env.CANVAS_EVIDENCE_DIR) await writeFile(join(resolve(process.env.CANVAS_EVIDENCE_DIR), rejectionMode === 'exit-immediately' ? 'budget-concurrent-recovery.json' : `budget-concurrent-recovery-${rejectionMode}.json`), JSON.stringify({ fixtureOnly: true, rejectionMode, bothReadSameDeadOwner: true, contenders: results, exclusiveOwners: 1, rejectedExitedBeforeParentEvent: rejectionMode === 'exit-before-parent-event', childCloseResults: exits, lifecycleErrors: 0, originalLedgerUnchanged: true, preservedUsage: { model: 1, webpage: 0, dns: 0 }, realCalls: { model: 0, webpage: 0, dns: 0 } }, null, 2));
    } finally { for (const child of children) { child.stdin.destroy(); if (child.exitCode === null && child.signalCode === null) child.kill(); } await Promise.all(exited); }
  });
});
