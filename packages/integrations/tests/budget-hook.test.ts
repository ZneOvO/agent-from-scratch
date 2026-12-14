import { describe, expect, it } from 'vitest';
import { createPublicTransport } from '../node/network';
import type { DispatchReservation, PublicRequest } from '../node/network';

const input = (): PublicRequest => ({ url: 'https://docs.python.org/3/tutorial/introduction.html', method: 'GET', signal: new AbortController().signal, maxDownloadBytes: 10000, maxDecodedBytes: 10000, maxRedirects: 5, onSent() {} });
const dns = async () => [{ address: '93.184.216.34', family: 4 as const }];
describe('durable outbound budget reservation seam', () => {
  it('awaits persistent reservation before dispatch, counts each redirect, and never retries a failed dispatch', async () => {
    const audit: DispatchReservation[] = [], order: string[] = []; let sent = 0;
    const transport = createPublicTransport({ dns, async beforeDispatch(value) { order.push('reserve'); await Promise.resolve(); audit.push(value); order.push('reserved'); }, async dispatch(request) { sent++; order.push('dispatch'); request.onSent(); return { status: sent === 1 ? 302 : 200, headers: sent === 1 ? { location: '/3/tutorial/controlflow.html' } : {}, body: { async *[Symbol.asyncIterator]() { yield Buffer.from('complete'); } }, close: async () => {} }; } });
    const response = await transport.open(input()); for await (const _chunk of response.body) { /* Complete read. */ } await response.close();
    expect(order).toEqual(['reserve', 'reserved', 'dispatch', 'reserve', 'reserved', 'dispatch']); expect(audit.map(r => [r.kind, r.redirectIndex])).toEqual([['webpage', 0], ['webpage', 1]]);
    let failedCalls = 0; const failed = createPublicTransport({ dns, beforeDispatch: async value => { audit.push(value); }, dispatch: async () => { failedCalls++; throw Error('socket fixture'); } });
    await expect(failed.open({ ...input(), method: 'POST', url: 'https://api.deepseek.com/chat/completions', body: '{}' })).rejects.toThrow(); expect(failedCalls).toBe(1); expect(audit.at(-1)?.kind).toBe('model');
  });
  it('blocks before any send if the ledger rejects or fails to persist, including a redirect exhausting the budget', async () => {
    let sent = 0; const denied = createPublicTransport({ dns, beforeDispatch: async () => { throw Error('ledger full'); }, dispatch: async () => { sent++; throw Error('must not dispatch'); } });
    await expect(denied.open(input())).rejects.toThrow('ledger full'); expect(sent).toBe(0);
    let reserved = 0; const limited = createPublicTransport({ dns, beforeDispatch: async () => { if (++reserved > 1) throw Error('quota exhausted'); }, dispatch: async () => { sent++; return { status: 302, headers: { location: '/3/next.html' }, body: { async *[Symbol.asyncIterator]() {} }, close: async () => {} }; } });
    await expect(limited.open(input())).rejects.toThrow('quota exhausted'); expect(sent).toBe(1); expect(reserved).toBe(2);
  });
});
