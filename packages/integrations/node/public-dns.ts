import { z } from 'zod';
import { fault, IntegrationFault } from '../src/errors';
import { isProxyFakeAddress, publicAddress } from '../src/network-address';
import type { Address, Dispatcher, DnsResolver, WireResponse } from './network';

// Fixed public bootstrap addresses avoid a second lookup through the same Fake-IP DNS.
// Both providers retain HTTPS hostname/certificate and pinned socket verification.
const resolvers = [
  { endpoint: 'https://cloudflare-dns.com/dns-query', address: '1.1.1.1' },
  { endpoint: 'https://dns.google/resolve', address: '8.8.8.8' },
];
const MAX_DNS_BYTES = 64 * 1024;
const ATTEMPT_MS = 4000;
const answerSchema = z.object({
  Status: z.number().int(), TC: z.literal(false),
  Question: z.array(z.object({ name: z.string(), type: z.number().int() })).length(1),
  Answer: z.array(z.object({ name: z.string(), type: z.number().int(), data: z.string() })).max(256).optional(),
});
const canonical = (name: string) => name.toLowerCase().replace(/\.$/, '');

async function dnsBody(response: WireResponse, signal: AbortSignal): Promise<unknown> {
  if (response.status !== 200) throw new Error('DNS HTTP response rejected');
  const contentType = response.headers['content-type'];
  if (typeof contentType !== 'string' || !/^application\/(dns-json|json)(?:\s*;|$)/i.test(contentType)) throw new Error('DNS content type rejected');
  const encoding = response.headers['content-encoding'];
  if (encoding && encoding !== 'identity') throw new Error('DNS encoding rejected');
  const chunks: Uint8Array[] = []; let size = 0;
  for await (const chunk of response.body) {
    signal.throwIfAborted(); size += chunk.byteLength;
    if (size > MAX_DNS_BYTES) throw new Error('DNS response too large');
    chunks.push(chunk);
  }
  signal.throwIfAborted();
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function parseAnswers(value: unknown, hostname: string, type: 1 | 28): Address[] {
  const result = answerSchema.parse(value);
  if (result.Status !== 0 || canonical(result.Question[0]!.name) !== canonical(hostname) || result.Question[0]!.type !== type) throw new Error('DNS question or status rejected');
  const answers = result.Answer ?? [];
  const names = new Set([canonical(hostname)]);
  // Only the queried name and its bounded CNAME chain can supply addresses.
  for (let hop = 0; hop < 16; hop++) {
    const size = names.size;
    for (const record of answers) if (record.type === 5 && names.has(canonical(record.name))) names.add(canonical(record.data));
    if (size === names.size) break;
  }
  const selected: Address[] = [];
  for (const record of answers) {
    if (record.type !== 1 && record.type !== 28) continue;
    // Reject every restricted address, including a mixed public/private answer.
    const checked = publicAddress(record.data);
    if (checked.family !== (record.type === 1 ? 4 : 6)) throw new Error('DNS address family mismatch');
    if (record.type === type && names.has(canonical(record.name))) selected.push(checked);
  }
  return selected;
}

/** DNS requests never receive the target URL path, headers, credentials, or sent callback. */
export function createHttpsDnsResolver(dispatch: Dispatcher): DnsResolver {
  return async (hostname, signal) => {
    for (const resolver of resolvers) {
      signal.throwIfAborted();
      const stop = new AbortController();
      const timeout = setTimeout(() => stop.abort(), ATTEMPT_MS);
      const attemptSignal = AbortSignal.any([signal, stop.signal]);
      const pending = ([1, 28] as const).map(async type => {
        const url = new URL(resolver.endpoint);
        url.searchParams.set('name', hostname);
        url.searchParams.set('type', String(type));
        url.searchParams.set('edns_client_subnet', '0.0.0.0/0');
        const response = await dispatch({ url, address: publicAddress(resolver.address), method: 'GET',
          headers: { accept: 'application/dns-json', 'accept-encoding': 'identity' }, signal: attemptSignal, onSent() {} });
        try { return parseAnswers(await dnsBody(response, attemptSignal), hostname, type); }
        finally { await response.close(); }
      });
      try {
        const results = await Promise.allSettled(pending);
        const unsafe = results.find(item => item.status === 'rejected' && item.reason instanceof IntegrationFault);
        if (unsafe?.status === 'rejected') throw unsafe.reason;
        const failed = results.find(item => item.status === 'rejected');
        if (failed?.status === 'rejected') throw failed.reason;
        const addresses = results.flatMap(item => item.status === 'fulfilled' ? item.value : []);
        if (!addresses.length) throw new Error('DNS answer empty');
        return addresses;
      } catch (error) {
        signal.throwIfAborted();
        // A successful HTTPS answer containing unsafe addresses is final; another
        // resolver must not turn a failed security decision into an allowed request.
        if (error instanceof IntegrationFault) throw error;
      } finally {
        clearTimeout(timeout); stop.abort();
        await Promise.allSettled(pending);
      }
    }
    throw fault('DNS_PUBLIC_LOOKUP_FAILED', 'network', '检测到代理 Fake-IP，但 HTTPS 公共 DNS 解析失败。请检查网络是否允许访问公共 DNS，或在代理中将目标域名排除 Fake-IP 后重试。', ['endpoint'], true);
  };
}

export function createProxyAwareDns(systemDns: DnsResolver, publicDns: DnsResolver): DnsResolver {
  return async (hostname, signal) => {
    const addresses = await systemDns(hostname, signal);
    signal.throwIfAborted();
    if (!addresses.some(isProxyFakeAddress)) return addresses;
    // A real private/loopback result mixed with Fake-IP is still blocked immediately.
    for (const item of addresses) {
      if (isProxyFakeAddress(item)) continue;
      if (publicAddress(item.address).family !== item.family) throw fault('DNS_ADDRESS_INVALID', 'network', 'DNS 地址类型不一致。');
    }
    return publicDns(hostname, signal);
  };
}
