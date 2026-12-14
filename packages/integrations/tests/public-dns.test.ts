import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHttpsDnsResolver } from '../node/public-dns';
import type { Dispatcher, WireRequest, WireResponse } from '../node/network';
import { wire } from './fixtures';

function payload(input: WireRequest) {
  const name = input.url.searchParams.get('name')!;
  const type = Number(input.url.searchParams.get('type'));
  return { Status: 0, TC: false, Question: [{ name: name + '.', type }], Answer: [
    { name: name + '.', type: 5, data: 'cdn.example.' },
    { name: 'cdn.example.', type, data: type === 1 ? '93.184.216.34' : '2606:4700:4700::1111' },
  ] };
}
function json(value: unknown): WireResponse { return wire(JSON.stringify(value), { headers: { 'content-type': 'application/dns-json' } }); }
const signal = () => new AbortController().signal;
afterEach(() => vi.useRealTimers());

describe('HTTPS public DNS for proxy Fake-IP', () => {
  it('pins resolver addresses, validates both families and CNAMEs, and sends domain names only', async () => {
    const responses: WireResponse[] = [];
    const dispatch = vi.fn<Dispatcher>(async input => { const response = json(payload(input)); responses.push(response); return response; });
    const result = await createHttpsDnsResolver(dispatch)('example.com', signal());
    expect(result).toEqual([{ address: '93.184.216.34', family: 4 }, { address: '2606:4700:4700:0:0:0:0:1111', family: 6 }]);
    expect(dispatch).toHaveBeenCalledTimes(2);
    for (const [input] of dispatch.mock.calls) {
      expect(input.address).toEqual({ address: '1.1.1.1', family: 4 });
      expect(input.url.origin).toBe('https://cloudflare-dns.com'); expect(input.method).toBe('GET');
      expect(input.headers).toEqual({ accept: 'application/dns-json', 'accept-encoding': 'identity' });
      expect(input.body).toBeUndefined(); expect(input.url.searchParams.get('name')).toBe('example.com');
    }
    expect(responses.every(response => vi.mocked(response.close).mock.calls.length === 1)).toBe(true);
  });
  it('uses the alternate resolver only when the first cannot answer', async () => {
    const dispatch = vi.fn<Dispatcher>(async input => {
      if (input.address.address === '1.1.1.1') throw new Error('Network unavailable');
      expect(input.url.origin).toBe('https://dns.google'); expect(input.address.address).toBe('8.8.8.8');
      return json(payload(input));
    });
    await expect(createHttpsDnsResolver(dispatch)('example.com', signal())).resolves.toHaveLength(2);
    expect(dispatch).toHaveBeenCalledTimes(4);
  });
  it.each(['127.0.0.1', '10.0.0.1', '169.254.169.254', '198.18.0.5', '::ffff:8.8.8.8'])('blocks a public DNS answer containing %s without trying another resolver', async address => {
    const dispatch = vi.fn<Dispatcher>(async input => {
      const value = payload(input); value.Answer.push({ name: 'cdn.example.', type: address.includes(':') ? 28 : 1, data: address });
      return json(value);
    });
    await expect(createHttpsDnsResolver(dispatch)('example.com', signal())).rejects.toMatchObject({ diagnostic: { code: 'OUTBOUND_ADDRESS_BLOCKED' } });
    expect(dispatch).toHaveBeenCalledTimes(2);
  });
  it('does not mask an unsafe answer when the other family fails first', async () => {
    const dispatch = vi.fn<Dispatcher>(async input => {
      if (input.url.searchParams.get('type') === '1') throw new Error('HTTP failure');
      const value = payload(input); value.Answer.push({ name: 'cdn.example.', type: 28, data: '::1' });
      return json(value);
    });
    await expect(createHttpsDnsResolver(dispatch)('example.com', signal())).rejects.toMatchObject({ diagnostic: { code: 'OUTBOUND_ADDRESS_BLOCKED' } });
    expect(dispatch).toHaveBeenCalledTimes(2);
  });
  it.each(['truncated', 'question', 'question-type', 'nxdomain', 'empty', 'unrelated', 'oversize', 'redirect', 'html', 'bad-json'])('rejects %s responses, closes them, and reports an actionable DNS failure', async kind => {
    const responses: WireResponse[] = [];
    const dispatch = vi.fn<Dispatcher>(async input => {
      const value = payload(input);
      if (kind === 'truncated') value.TC = true;
      if (kind === 'question') value.Question[0]!.name = 'other.example';
      if (kind === 'question-type') value.Question[0]!.type = 255;
      if (kind === 'nxdomain') value.Status = 3;
      if (kind === 'empty') value.Answer = [];
      if (kind === 'unrelated') value.Answer = [{ name: 'unrelated.example', type: 1, data: '8.8.8.8' }];
      let response = json(value);
      if (kind === 'oversize') response = wire(' '.repeat(65537), { headers: { 'content-type': 'application/dns-json' } });
      if (kind === 'redirect') response = wire('', { status: 302, headers: { location: 'http://127.0.0.1/secret' } });
      if (kind === 'html') response = wire('<html>', { headers: { 'content-type': 'text/html' } });
      if (kind === 'bad-json') response = wire('{', { headers: { 'content-type': 'application/dns-json' } });
      responses.push(response); return response;
    });
    await expect(createHttpsDnsResolver(dispatch)('example.com', signal())).rejects.toMatchObject({ diagnostic: { code: 'DNS_PUBLIC_LOOKUP_FAILED', retryable: true } });
    expect(dispatch).toHaveBeenCalledTimes(4);
    expect(responses.every(response => vi.mocked(response.close).mock.calls.length === 1)).toBe(true);
  });
  it('bounds stalled queries and aborts both families', async () => {
    vi.useFakeTimers();
    const dispatch = vi.fn<Dispatcher>(async input => new Promise<never>((_resolve, reject) => {
      input.signal.addEventListener('abort', () => reject(input.signal.reason), { once: true });
    }));
    const pending = expect(createHttpsDnsResolver(dispatch)('example.com', signal())).rejects.toMatchObject({ diagnostic: { code: 'DNS_PUBLIC_LOOKUP_FAILED' } });
    await vi.advanceTimersByTimeAsync(8001); await pending;
    expect(dispatch).toHaveBeenCalledTimes(4);
    expect(dispatch.mock.calls.every(([input]) => input.signal.aborted)).toBe(true);
  });
  it('honors caller cancellation without attempting the second resolver', async () => {
    const controller = new AbortController();
    const dispatch = vi.fn<Dispatcher>(async input => new Promise<never>((_resolve, reject) => {
      input.signal.addEventListener('abort', () => reject(input.signal.reason), { once: true });
    }));
    const pending = expect(createHttpsDnsResolver(dispatch)('example.com', controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort(); await pending; expect(dispatch).toHaveBeenCalledTimes(2);
  });
});
