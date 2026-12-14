import { describe, it, expect, vi } from 'vitest';
import { writeFileSync } from 'node:fs';
import { lookup } from 'node:dns/promises';
import { connect as tlsConnect } from 'node:tls';
const observations = vi.hoisted(() => [] as unknown[]);
const control = vi.hoisted(() => ({ abort: () => {} }));
vi.mock('undici', async importActual => {
  const actual = await importActual<typeof import('undici')>();
  return { ...actual,
    buildConnector: ((options: Parameters<typeof actual.buildConnector>[0]) => {
      observations.push({ at: 'factory-options', timeout: options.timeout, allowH2: options.allowH2 });
      const connect = actual.buildConnector(options);
      return ((opts, callback) => connect(opts, (error, socket) => {
        if (process.env.DEBUG_MODE === 'abort') control.abort();
        if (process.env.DEBUG_MODE === 'busy') Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1500);
        if (process.env.DEBUG_CLOSE_SOCKET === '1') socket?.destroy();
        observations.push({ at: 'factory-callback', options: opts, error: error?.message, remoteAddress: socket?.remoteAddress, destroyed: socket?.destroyed, readable: socket?.readable, writable: socket?.writable });
        callback(error, socket);
      })) as ReturnType<typeof actual.buildConnector>;
    }),
    Agent: class TlsOnlyAgent extends actual.Agent {
      constructor(options: ConstructorParameters<typeof actual.Agent>[0]) {
        const connect = options?.connect;
        if (typeof connect !== 'function') throw Error('Expected production connector');
        super({ ...options, connect: (opts, callback) => connect(opts, (error, socket) => {
          observations.push({ at: 'pinned-guard-result', error: error?.message });
          // Never give Agent a usable socket: zero HTTP bytes, regardless of guard verdict.
          socket?.destroy(); callback(error ?? Error('TLS_ONLY_STOP_BEFORE_HTTP'), null);
        }) });
      }
    }
  };
});
import { createPublicTransport } from '../../../packages/integrations/node/network';
describe('DEBUG-L05 production DNS/Agent/connector, TLS only, no credentials', () => {
  it('gets past the public-address guard before the mandatory no-HTTP stop', async () => {
    let sent = 0; let observed: unknown;
    const controller = new AbortController(); control.abort = () => controller.abort(Error('DEBUG_REQUEST_ABORT'));
    const dns = await lookup('api.deepseek.com', { all: true, verbatim: true }); observations.push({ at: 'dns-observation', dns });
    try { await createPublicTransport().open({ url: 'https://api.deepseek.com/chat/completions', method: 'POST', headers: {}, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]), secretOrigin: 'https://api.deepseek.com', maxDownloadBytes: 1, maxDecodedBytes: 1, maxRedirects: 0, onSent() { sent++; } }); }
    catch (error) { observed = error; }
    writeFileSync(`docs/work-products/level-05-session-control/g01/production-connector-debug-${process.env.DEBUG_MODE ?? (process.env.DEBUG_CLOSE_SOCKET === '1' ? 'closed' : 'normal')}.json`, JSON.stringify({ noCredentials: true, injectedClose: process.env.DEBUG_CLOSE_SOCKET === '1', httpSent: sent, observations, error: observed instanceof Error ? { name: observed.name, message: observed.message, stack: observed.stack } : observed }, null, 2));
    expect(sent).toBe(0); expect(observed).toHaveProperty('message', process.env.DEBUG_MODE === 'abort' ? 'DEBUG_REQUEST_ABORT' : 'TLS_ONLY_STOP_BEFORE_HTTP');
  });
  it('compares direct Node TLS with no HTTP writer', async () => {
    const dns = await lookup('api.deepseek.com', { all: true, verbatim: true }); const address = dns[0]!;
    const result = await new Promise(resolve => {
      const socket = tlsConnect({ host: 'api.deepseek.com', servername: 'api.deepseek.com', port: 443, lookup: (_host, options, callback) => { if (options.all) callback(null, [address]); else callback(null, address.address, address.family); } });
      socket.setTimeout(15000, () => socket.destroy(Error('DEBUG_TLS_TIMEOUT')));
      socket.once('secureConnect', () => { resolve({ remoteAddress: socket.remoteAddress, destroyed: socket.destroyed, authorized: socket.authorized }); socket.destroy(); });
      socket.once('error', error => resolve({ error: error.message }));
    });
    writeFileSync('docs/work-products/level-05-session-control/g01/direct-node-tls-debug.json', JSON.stringify({ noCredentials: true, httpRequests: 0, dns, result }, null, 2));
    expect(result).toHaveProperty('remoteAddress', address.address);
  });
});
