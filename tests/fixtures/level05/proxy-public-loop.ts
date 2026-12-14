import { lookup } from 'node:dns/promises';
import { writeFileSync } from 'node:fs';
import { createPublicTransport, readBytes } from '../../../packages/integrations/node/network';
import { IntegrationFault } from '../../../packages/integrations/src/errors';
const phase = process.argv[2]; if (!['before', 'after'].includes(phase ?? '')) throw Error('Use before or after');
const dns = [];
for (const host of ['api.commandcode.ai', 'api.deepseek.com', 'docs.python.org']) dns.push({ host, answers: await lookup(host, { all: true, verbatim: true }) });
let sent = false; const result: Record<string, unknown> = { phase, dns, credentialRead: false, modelPosts: 0 };
try {
  const response = await createPublicTransport().open({ url: 'https://api.commandcode.ai/provider/v1/models', method: 'GET', headers: {}, signal: AbortSignal.timeout(20000), maxDownloadBytes: 1024 * 1024, maxDecodedBytes: 1024 * 1024, maxRedirects: 0, onSent() { sent = true; } });
  result.status = response.status;
  try { const text = (await readBytes(response.body)).toString(); result.exactModelListed = text.includes('deepseek/deepseek-v4.1-flash'); result.responseBytes = Buffer.byteLength(text); } finally { await response.close(); }
} catch (error) { result.error = error instanceof IntegrationFault ? error.diagnostic : { name: error instanceof Error ? error.name : 'UnknownError' }; }
result.sent = sent; writeFileSync(`docs/work-products/level-05-session-control/g01/proxy-public-loop-${phase}.json`, JSON.stringify(result, null, 2)); console.log(JSON.stringify(result)); if (!sent || result.status !== 200 || !result.exactModelListed) process.exitCode = 1;
