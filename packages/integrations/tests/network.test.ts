import { gzipSync } from 'node:zlib';
import { Socket } from 'node:net';
import type { buildConnector } from 'undici';
import { describe, expect, it, vi } from 'vitest';
import { createPublicTransport, normalizePublicUrl, publicAddress, type Dispatcher, type WireRequest } from '../testing';
import { createPinnedConnector, readBytes } from '../node/network';
import { wire } from './fixtures';

function request(url = 'https://example.com/path') { return { url, method: 'GET' as const, signal: new AbortController().signal, maxDownloadBytes: 2 * 1024 * 1024, maxDecodedBytes: 2 * 1024 * 1024, maxRedirects: 5, onSent: vi.fn() }; }

describe('public network policy', () => {
  it.each(['GET', 'POST'] as const)('resolves proxy Fake-IP to a checked public address before %s, without sending to the fake peer', async method => {
    const publicDns = vi.fn(async () => [{ address: '93.184.216.34', family: 4 as const }]);
    const dispatch = vi.fn<Dispatcher>(async () => wire('response'));
    const transport = createPublicTransport({ dns: async () => [{ address: '198.18.0.6', family: 4 }], publicDns, dispatch });
    const input = { ...request(), method };
    const response = await transport.open(input);
    expect(publicDns).toHaveBeenCalledWith('example.com', input.signal);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch.mock.calls[0]?.[0]).toMatchObject({ address: { address: '93.184.216.34', family: 4 }, method });
    await response.close();
  });
  it.each(['127.0.0.1', '10.0.0.1', '169.254.169.254', '::ffff:8.8.8.8'])('never bypasses a mixed Fake-IP/private DNS response containing %s', async address => {
    const publicDns = vi.fn(async () => [{ address: '8.8.8.8', family: 4 as const }]);
    const dispatch = vi.fn(async () => wire(''));
    const input = request();
    const dns = async () => [{ address: '198.18.0.1', family: 4 as const }, { address, family: address.includes(':') ? 6 as const : 4 as const }];
    await expect(createPublicTransport({ dns, publicDns, dispatch }).open(input)).rejects.toMatchObject({ diagnostic: { code: 'OUTBOUND_ADDRESS_BLOCKED' } });
    expect(publicDns).not.toHaveBeenCalled(); expect(dispatch).not.toHaveBeenCalled(); expect(input.onSent).not.toHaveBeenCalled();
  });
  it('checks every public DNS answer and refuses a literal Fake-IP URL', async () => {
    const publicDns = vi.fn(async () => [{ address: '8.8.8.8', family: 4 as const }, { address: '127.0.0.1', family: 4 as const }]);
    const dispatch = vi.fn(async () => wire(''));
    const transport = createPublicTransport({ dns: async () => [{ address: '198.19.255.254', family: 4 }], publicDns, dispatch });
    await expect(transport.open(request())).rejects.toMatchObject({ diagnostic: { code: 'OUTBOUND_ADDRESS_BLOCKED' } });
    await expect(transport.open(request('https://198.18.0.1/'))).rejects.toMatchObject({ diagnostic: { code: 'OUTBOUND_ADDRESS_BLOCKED' } });
    expect(publicDns).toHaveBeenCalledTimes(1); expect(dispatch).not.toHaveBeenCalled();
  });
  it('does not use public DNS for normal addresses and repeats the check at redirects', async () => {
    const publicDns = vi.fn(async () => [{ address: '8.8.4.4', family: 4 as const }]);
    const dns = vi.fn().mockResolvedValueOnce([{ address: '8.8.8.8', family: 4 }]).mockResolvedValueOnce([{ address: '198.18.0.2', family: 4 }]);
    const first = wire('', { status: 302, headers: { location: 'https://redirect.example/article' } });
    const dispatch = vi.fn<Dispatcher>().mockResolvedValueOnce(first).mockResolvedValueOnce(wire('ok'));
    const input = request(); const response = await createPublicTransport({ dns, publicDns, dispatch }).open(input);
    expect(publicDns).toHaveBeenCalledExactlyOnceWith('redirect.example', input.signal);
    expect(dispatch.mock.calls[1]?.[0].address.address).toBe('8.8.4.4'); expect(first.close).toHaveBeenCalledOnce(); await response.close();
  });
  it('cancels during public DNS without sending a model or webpage request', async () => {
    const controller = new AbortController();
    const publicDns = vi.fn(async (_host: string, signal: AbortSignal) => new Promise<never>((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true })));
    const dispatch = vi.fn(async () => wire(''));
    const input = { ...request(), signal: controller.signal };
    const pending = createPublicTransport({ dns: async () => [{ address: '198.18.0.2', family: 4 }], publicDns, dispatch }).open(input);
    const rejected = expect(pending).rejects.toBeDefined();
    await vi.waitFor(() => expect(publicDns).toHaveBeenCalledOnce()); controller.abort(); await rejected;
    expect(dispatch).not.toHaveBeenCalled(); expect(input.onSent).not.toHaveBeenCalled();
  });
  it.each(['127.0.0.1', '10.0.0.2', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '192.0.2.1', '224.0.0.1', '240.0.0.1', '::1', '::', 'fc00::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:8.8.8.8', '2001:db8::1', '2002:0808:0808::1', '64:ff9b::808:808', 'fe80::1%eth0'])('rejects non-public and translation address %s', address => { expect(() => publicAddress(address)).toThrow(); });
  it.each(['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111'])('allows public unicast %s', address => { expect(publicAddress(address).address).toBeTruthy(); });
  it.each(['http://127.1/', 'http://2130706433/', 'http://0x7f000001/', 'http://[::1]/', 'ftp://example.com/', 'https://user:pass@example.com/', 'https://example.com:8443/', 'http://example.com:443/'])('rejects unsafe URL %s', url => { expect(() => normalizePublicUrl(url)).toThrow(); });
  it('normalizes host/scheme/default port/fragment while preserving path and query semantics', () => {
    expect(normalizePublicUrl('HTTPS://EXAMPLE.COM:443/a?b=2#heading').href).toBe('https://example.com/a?b=2');
    expect(() => normalizePublicUrl('http://example.com/a', 'http://example.com')).toThrow();
    expect(() => normalizePublicUrl('https://different.example/a', 'https://example.com')).toThrow();
    expect(() => normalizePublicUrl('https://example.com/a?key=secret', 'https://example.com')).toThrow();
  });
  it('rejects mixed public/private DNS and never hands off the request', async () => {
    const dispatch = vi.fn(async () => wire(''));
    const transport = createPublicTransport({ dns: async () => [{ address: '8.8.8.8', family: 4 }, { address: '10.0.0.1', family: 4 }], dispatch });
    const input = request(); await expect(transport.open(input)).rejects.toMatchObject({ diagnostic: { code: 'OUTBOUND_ADDRESS_BLOCKED' } });
    expect(dispatch).not.toHaveBeenCalled(); expect(input.onSent).not.toHaveBeenCalled();
  });
  it('pins the one checked address, resolves every redirect again, and blocks rebinding', async () => {
    const dns = vi.fn().mockResolvedValueOnce([{ address: '8.8.8.8', family: 4 }]).mockResolvedValueOnce([{ address: '127.0.0.1', family: 4 }]);
    const first = wire('', { status: 302, headers: { location: '/second' } });
    const dispatch = vi.fn(async (input: WireRequest) => { expect(input.address).toEqual({ address: '8.8.8.8', family: 4 }); return first; });
    await expect(createPublicTransport({ dns, dispatch }).open(request())).rejects.toMatchObject({ diagnostic: { code: 'OUTBOUND_ADDRESS_BLOCKED' } });
    expect(dns).toHaveBeenCalledTimes(2); expect(dispatch).toHaveBeenCalledTimes(1); expect(first.close).toHaveBeenCalledTimes(1);
  });
  it('records controlled redirects and never forwards a model key to any redirect', async () => {
    const dispatch = vi.fn(async () => wire('', { status: 307, headers: { location: 'https://other.example/collect' } }));
    const transport = createPublicTransport({ dns: async () => [{ address: '8.8.8.8', family: 4 }], dispatch });
    await expect(transport.open({ ...request(), method: 'POST', body: '{}', headers: { authorization: 'Bearer fixture-key' }, secretOrigin: 'https://example.com' })).rejects.toMatchObject({ diagnostic: { code: 'MODEL_REDIRECT_BLOCKED' } });
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch.mock.calls[0]).toBeDefined();
  });
  it('follows up to five redirects; a sixth is rejected without a seventh request', async () => {
    let calls = 0;
    const transport = createPublicTransport({ dns: async () => [{ address: '8.8.8.8', family: 4 }], dispatch: async () => { calls++; return wire('', { status: 302, headers: { location: '/hop-' + calls } }); } });
    await expect(transport.open(request())).rejects.toMatchObject({ diagnostic: { code: 'REDIRECT_LIMIT' } }); expect(calls).toBe(6);
  });
  it('counts the network entity and decoded bytes independently without accepting truncation', async () => {
    const compressed = gzipSync(Buffer.alloc(300, 65));
    const create = (body: Uint8Array, encoding = 'identity') => createPublicTransport({ dns: async () => [{ address: '8.8.8.8', family: 4 }], dispatch: async () => wire(body, { headers: { 'content-encoding': encoding } }) });
    const decoded = await create(compressed, 'gzip').open({ ...request(), maxDownloadBytes: 100, maxDecodedBytes: 200 });
    await expect(readBytes(decoded.body)).rejects.toMatchObject({ diagnostic: { code: 'DECODED_LIMIT' } }); await decoded.close();
    const network = await create(Buffer.alloc(301)).open({ ...request(), maxDownloadBytes: 300 });
    await expect(readBytes(network.body)).rejects.toMatchObject({ diagnostic: { code: 'DOWNLOAD_LIMIT' } }); await network.close();
    const exact = await create(Buffer.alloc(300)).open({ ...request(), maxDownloadBytes: 300, maxDecodedBytes: 300 });
    expect((await readBytes(exact.body)).length).toBe(300); await exact.close();
  });
  it('rejects malformed compressed responses without leaking the raw error', async () => {
    const transport = createPublicTransport({ dns: async () => [{ address: '8.8.8.8', family: 4 }], dispatch: async () => wire('broken gzip', { headers: { 'content-encoding': 'gzip' } }) });
    const response = await transport.open(request());
    await expect(readBytes(response.body)).rejects.toMatchObject({ diagnostic: { code: 'BODY_DECODE_FAILED', source: 'protocol' } }); await response.close();
  });
  it('refuses an actual socket whose peer differs from the pinned public address and keeps original TLS hostname', async () => {
    const socket = new Socket(); Object.defineProperty(socket, 'remoteAddress', { value: '1.1.1.1' });
    let options: buildConnector.Options | undefined;
    const connector = createPinnedConnector({ address: '8.8.8.8', family: 4 }, () => (input, callback) => { options = input; callback(null, socket); });
    const error = await new Promise<Error | null>(resolve => connector({ hostname: 'original.example', protocol: 'https:', port: '443', servername: 'original.example' }, (...args) => resolve(args[0])));
    expect(error).toMatchObject({ diagnostic: { code: 'CONNECTION_ADDRESS_CHANGED' } }); expect(socket.destroyed).toBe(true);
    expect(options).toMatchObject({ hostname: 'original.example', servername: 'original.example' });
  });
});
