import { writeFile } from 'node:fs/promises';
import { createPublicTransport } from '../../../packages/integrations/src/network';
import { safeFailure } from '../../../packages/integrations/src/errors';

// One unauthenticated GET to the API origin: no completion, credentials, or alternate transport.
const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 20_000);
let sent = false;
let response;
let outcome;
try {
  response = await createPublicTransport().open({ url: 'https://api.deepseek.com/', method: 'GET', headers: { accept: 'application/json' }, signal: controller.signal, maxDownloadBytes: 16_384, maxDecodedBytes: 16_384, maxRedirects: 2, onSent() { sent = true; } });
  outcome = { transportReached: true, httpStatus: response.status, requestedUrl: response.requestedUrl, finalUrl: response.finalUrl };
} catch (error) {
  outcome = { transportReached: false, diagnostic: safeFailure(error, controller.signal) };
  process.exitCode = 1;
} finally {
  clearTimeout(timer);
  await response?.close();
}
const report = { time: new Date().toISOString(), transport: 'unchanged createPublicTransport', method: 'GET', sent, credentialReads: 0, modelRequests: 0, providerCompatibilityProven: false, ...outcome };
await writeFile(new URL('./model-network-preflight.json', import.meta.url), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
