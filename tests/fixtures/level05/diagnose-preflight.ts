import { lookup, resolve4, resolve6 } from 'node:dns/promises';
import { buildConnector } from 'undici';
import { writeFileSync } from 'node:fs';
import { publicAddress } from '../../../packages/integrations/node/network';
const hostname = 'api.deepseek.com';
const dns = await lookup(hostname, { all: true, verbatim: true });
const records = await Promise.allSettled([resolve4(hostname), resolve6(hostname)]);
const handshakes = [];
for (const item of dns) {
  const checked = publicAddress(item.address);
  handshakes.push(await new Promise(resolve => {
    const connector = buildConnector({ timeout: 15000, allowH2: false, lookup: (_host, options, callback) => { if (options.all) callback(null, [checked]); else callback(null, checked.address, checked.family); } });
    connector({ hostname, host: hostname, protocol: 'https:', port: '443', servername: hostname }, (error, socket) => {
      if (error) { resolve({ selected: checked, errorName: error.name, errorCode: 'code' in error ? error.code : null, message: error.message, httpRequests: 0 }); return; }
      const result = { selected: checked, remoteAddress: socket.remoteAddress ?? null, remoteFamily: socket.remoteFamily, destroyed: socket.destroyed, readable: socket.readable, writable: socket.writable, httpRequests: 0, verified: false, validationError: null as string | null };
      try { const actual = publicAddress(socket.remoteAddress ?? ''); result.verified = actual.address === checked.address && actual.family === checked.family; } catch (cause) { result.validationError = cause instanceof Error ? cause.message : String(cause); }
      socket.destroy(); resolve(result);
    });
  }));
}
const result = { at: new Date().toISOString(), credentialRead: false, httpRequests: 0, providerModelRequests: 0, dns, records: records.map((value, index) => ({ type: index ? 'AAAA' : 'A', status: value.status, result: value.status === 'fulfilled' ? value.value : { code: value.reason.code, message: value.reason.message } })), handshakes, historicalInvalidAddressNotCaptured: true };
writeFileSync('docs/work-products/level-05-session-control/g01/preflight-diagnosis.json', JSON.stringify(result, null, 2)); console.log(JSON.stringify(result));
