import { open, readFile, unlink, mkdir } from 'node:fs/promises';
import { dirname, isAbsolute } from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { BeforeDispatch, DispatchReservation } from '../../../packages/integrations/src';

export const REAL_CALL_LIMITS = Object.freeze({ model: 48, webpage: 24 });
const Usage = z.strictObject({ model: z.number().int().nonnegative(), webpage: z.number().int().nonnegative(), dns: z.number().int().nonnegative() });
const Reserve = z.strictObject({ schemaVersion: z.literal('1.0.0'), event: z.literal('reserve'), id: z.uuid(), sequence: z.number().int().positive(), at: z.iso.datetime(), kind: z.enum(['model', 'webpage', 'dns']), url: z.url(), method: z.enum(['GET', 'POST']), redirectIndex: z.number().int().nonnegative(), requestBytes: z.number().int().nonnegative(), usage: Usage });
const Result = z.strictObject({ schemaVersion: z.literal('1.0.0'), event: z.literal('result'), id: z.uuid(), at: z.iso.datetime(), sent: z.boolean(), status: z.number().int().nullable(), outcome: z.enum(['response', 'dispatch-error']) });
const Event = z.discriminatedUnion('event', [Reserve, Result]);
const Lock = z.strictObject({ pid: z.number().int().positive(), nonce: z.uuid() });
export class RealCallBudgetFault extends Error { constructor(readonly code: string) { super(code); } }
function authorized(input: DispatchReservation) {
  const url = new URL(input.url);
  if (url.username || url.password || url.protocol !== 'https:') return false;
  if (input.kind === 'model') return input.method === 'POST' && url.hostname === 'api.deepseek.com' && ['/chat/completions', '/v1/chat/completions'].includes(url.pathname) && !url.search;
  if (input.kind === 'webpage') return input.method === 'GET' && url.hostname === 'docs.python.org';
  return input.method === 'GET' && ['cloudflare-dns.com', 'dns.google'].includes(url.hostname) && ['api.deepseek.com', 'docs.python.org'].includes(url.searchParams.get('name')?.replace(/\.$/, '') ?? '') && ['/dns-query', '/resolve'].includes(url.pathname);
}
/** g01 opts into this from an isolated formal desktop profile. The gateway remains real.
 * Reservations, failed attempts and unresolved crash reservations all consume quota. */
export async function createPersistentRealCallBudget(path: string, testBoundary: { afterContendedGuardRead?: () => Promise<void> } = {}) {
  if (!isAbsolute(path)) throw new RealCallBudgetFault('REAL_LEDGER_ABSOLUTE_PATH_REQUIRED');
  await mkdir(dirname(path), { recursive: true });
  const guardPath = `${path}.guard`, owner = { pid: process.pid, nonce: randomUUID() };
  let guard;
  try { guard = await open(guardPath, 'wx', 0o600); }
  catch (error) {
    if (!error || typeof error !== 'object' || Reflect.get(error, 'code') !== 'EEXIST') throw error;
    const existing = Lock.parse(JSON.parse(await readFile(guardPath, 'utf8')));
    await testBoundary.afterContendedGuardRead?.();
    let alive = true; try { process.kill(existing.pid, 0); } catch (failure) { if (failure && typeof failure === 'object' && Reflect.get(failure, 'code') === 'ESRCH') alive = false; }
    if (alive) throw new RealCallBudgetFault('REAL_LEDGER_ALREADY_OWNED');
    // Recovery itself has one exclusive owner. A second dead-PID observer cannot
    // unlink the first recovery's newly published guard (the compare/delete race).
    const recoveryPath = `${guardPath}.recovery`;
    let recovery;
    try { recovery = await open(recoveryPath, 'wx', 0o600); }
    catch (failure) { if (failure && typeof failure === 'object' && Reflect.get(failure, 'code') === 'EEXIST') throw new RealCallBudgetFault('REAL_LEDGER_RECOVERY_BUSY'); throw failure; }
    try {
      await recovery.writeFile(JSON.stringify(owner)); await recovery.sync();
      const current = Lock.parse(JSON.parse(await readFile(guardPath, 'utf8')));
      let currentAlive = true; try { process.kill(current.pid, 0); } catch (failure) { if (failure && typeof failure === 'object' && Reflect.get(failure, 'code') === 'ESRCH') currentAlive = false; }
      if (currentAlive || current.pid !== existing.pid || current.nonce !== existing.nonce) throw new RealCallBudgetFault('REAL_LEDGER_ALREADY_OWNED');
      // Only this recovery owner can remove the explicitly named stale companion.
      await unlink(guardPath); guard = await open(guardPath, 'wx', 0o600);
    } finally { await recovery.close(); await unlink(recoveryPath); }
  }
  try { await guard.writeFile(JSON.stringify(owner)); await guard.sync(); } finally { await guard.close(); }
  const file = await open(path, 'a+', 0o600);
  const usage = { model: 0, webpage: 0, dns: 0 }, reservations = new Set<string>(), results = new Set<string>(); let sequence = 0;
  try {
    const bytes = await file.readFile('utf8');
    if (bytes && !bytes.endsWith('\n')) throw new RealCallBudgetFault('REAL_LEDGER_INCOMPLETE');
    for (const line of bytes.split('\n').filter(Boolean)) {
      const event = Event.parse(JSON.parse(line));
      if (event.event === 'reserve') {
        if (!authorized(event) || reservations.has(event.id) || event.sequence !== ++sequence) throw new RealCallBudgetFault('REAL_LEDGER_INVALID');
        usage[event.kind]++; if (JSON.stringify(usage) !== JSON.stringify(event.usage)) throw new RealCallBudgetFault('REAL_LEDGER_INVALID'); reservations.add(event.id);
      } else { if (!reservations.has(event.id) || results.has(event.id)) throw new RealCallBudgetFault('REAL_LEDGER_INVALID'); results.add(event.id); }
    }
    if (usage.model > REAL_CALL_LIMITS.model || usage.webpage > REAL_CALL_LIMITS.webpage) throw new RealCallBudgetFault('REAL_LEDGER_OVER_LIMIT');
  } catch (error) { await file.close(); await unlink(guardPath); throw error; }
  let queue: Promise<unknown> = Promise.resolve(), closed = false, poisoned = false;
  const serial = <T>(work: () => Promise<T>) => { const next = queue.then(work); queue = next.catch(() => undefined); return next; };
  async function append(event: z.infer<typeof Event>) { if (closed || poisoned) throw new RealCallBudgetFault('REAL_LEDGER_UNAVAILABLE'); try { await file.writeFile(`${JSON.stringify(event)}\n`); await file.sync(); } catch (error) { poisoned = true; throw error; } }
  const beforeDispatch: BeforeDispatch = input => serial(async () => {
    if (!authorized(input)) throw new RealCallBudgetFault('REAL_AUDIT_TARGET_BLOCKED');
    if (input.kind !== 'dns' && usage[input.kind] >= REAL_CALL_LIMITS[input.kind]) throw new RealCallBudgetFault('REAL_CALL_BUDGET_EXHAUSTED');
    const id = randomUUID(), next = { ...usage, [input.kind]: usage[input.kind] + 1 };
    await append({ schemaVersion: '1.0.0', event: 'reserve', id, sequence: sequence + 1, at: new Date().toISOString(), ...input, usage: next });
    Object.assign(usage, next); sequence++; reservations.add(id);
    return { settled: result => serial(async () => { if (results.has(id)) throw new RealCallBudgetFault('REAL_LEDGER_DUPLICATE_RESULT'); await append({ schemaVersion: '1.0.0', event: 'result', id, at: new Date().toISOString(), ...result }); results.add(id); }) };
  });
  return { beforeDispatch, usage: () => ({ ...usage }), async close() { await queue; if (closed) return; closed = true; await file.close(); const current = Lock.parse(JSON.parse(await readFile(guardPath, 'utf8'))); if (current.pid !== owner.pid || current.nonce !== owner.nonce) throw new RealCallBudgetFault('REAL_LEDGER_OWNER_CHANGED'); await unlink(guardPath); } };
}
