import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, isAbsolute } from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import { CredentialFileSchema, ObservationResponseSchema, StartEvaluationResponseSchema, EvaluationResponseSchema, VERSIONS } from '@agent-learning/contracts';
import { DEEPSEEK_SAMPLE } from '../../../packages/integrations/src';
import { createProductionApplication } from '../../../apps/server/src/production';
import { mechanismRegistration } from './mechanism';

// This script is manual-only: no environment secret discovery, no default path and no retries.
const args = process.argv.slice(2), credentialPath = args[args.indexOf('--credentials') + 1], spendingCap = Number(args[args.indexOf('--max-cny') + 1]);
if (!args.includes('--credentials') || !credentialPath || !isAbsolute(credentialPath) || !args.includes('--max-cny') || !Number.isFinite(spendingCap) || spendingCap <= 0) throw new Error('Provide explicitly authorized --credentials ABSOLUTE_PATH and --max-cny AMOUNT.');
const budget = { currency: 'CNY', source: 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing', checkedAt: '2026-09-09T10:52:06.297Z', inputCacheMissPerMillion: 3, outputPerMillion: 9, conservativeInputTokens: 1024, maximumOutputTokens: 512, maximumRequests: 1, maximumDurationMs: 60_000, retries: 0, conservativeMaximumCny: 0.00768 };
if (spendingCap < budget.conservativeMaximumCny) throw new Error('The explicit cap is below this fixed single-request conservative estimate.');
let credentialFormat: 'raw-key' | 'credential-json' = 'credential-json';
const config = (() => { try {
  const raw = readFileSync(credentialPath, 'utf8').trim();
  if (/^sk-[A-Za-z0-9_-]+$/.test(raw)) {
    credentialFormat = 'raw-key';
    return CredentialFileSchema.parse({ configVersion: VERSIONS.config, connections: [{ bindingId: 'model', ...DEEPSEEK_SAMPLE, secret: raw }] });
  }
  return CredentialFileSchema.parse(JSON.parse(raw));
} catch { throw new Error('The dedicated credentials file could not be read or validated.'); } })();
const connection = config.connections.find(item => item.endpoint === DEEPSEEK_SAMPLE.endpoint && item.model === DEEPSEEK_SAMPLE.model);
if (!connection) throw new Error('The explicit file must contain the approved DeepSeek sample connection.');
if (args.includes('--preflight')) {
  console.log(JSON.stringify({ credentialAvailable: true, credentialFormat, endpoint: DEEPSEEK_SAMPLE.endpoint, model: DEEPSEEK_SAMPLE.model, thinking: 'disabled', budget, paidRequests: 0 }));
  process.exit(0);
}
const reservation = createServer(); await new Promise<void>(accept => reservation.listen(0, '127.0.0.1', accept)); const address = reservation.address();
if (!address || typeof address === 'string') throw new Error('Local port unavailable.');
await new Promise<void>(accept => reservation.close(() => accept()));
const origin = `http://127.0.0.1:${address.port}`, registration = mechanismRegistration('production');
const { app } = await createProductionApplication({ origins: [origin], registration });
await app.listen({ host: '127.0.0.1', port: address.port });
let cookie = '';
async function call(path: string, body?: unknown) {
  const response = await fetch(`${origin}/api/v1${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { origin, cookie, ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const setCookie = response.headers.get('set-cookie'); if (setCookie) cookie = setCookie.split(';')[0]!;
  if (!response.ok) throw new Error(`Local smoke API rejected ${path.split('?')[0]} with HTTP ${response.status}; no automatic retry.`);
  return response;
}
try {
  await call('/sessions', { protocolVersion: VERSIONS.api });
  const binding = (await (await call('/credentials', { protocolVersion: VERSIONS.api, requestId: randomUUID(), bindingId: 'model', endpoint: DEEPSEEK_SAMPLE.endpoint, secret: connection.secret })).json()).binding;
  const manifest = registration.catalog.getLevel('connect-model', '1.0.0')!, startedAt = new Date().toISOString();
  const handle = StartEvaluationResponseSchema.parse(await (await call('/evaluations', { protocolVersion: VERSIONS.api, requestId: randomUUID(), levelId: manifest.id, levelVersion: manifest.version, solution: manifest.starter.template, bindingRefs: [{ bindingId: 'model', generation: binding.generation }], purpose: 'evaluation', input: { inputVersion: '1.0.0', task: { prompt: '请用一句简短中文向初学者问好。' }, messages: [{ role: 'user', content: '请用一句简短中文向初学者问好。' }], conversationRevisionId: null, conversationGeneration: null } })).json()).handle;
  let report = EvaluationResponseSchema.parse(await (await call(`/evaluations/${handle.evaluationId}`)).json()).report;
  while (!report.slots[0]?.attempts[0]?.runId && ['preparing', 'running'].includes(report.status)) { await new Promise(accept => setTimeout(accept, 30)); report = EvaluationResponseSchema.parse(await (await call(`/evaluations/${handle.evaluationId}`)).json()).report; }
  const runId = report.slots[0]?.attempts[0]?.runId;
  const stream = runId ? await (await call(`/runs/${runId}/events?afterSeq=0`)).text() : '';
  const observations = stream.split('\n\n').filter(frame => frame.includes('data: ')).map(frame => ObservationResponseSchema.parse(JSON.parse(frame.split('data: ')[1]!)));
  while (['preparing', 'running'].includes(report.status)) { await new Promise(accept => setTimeout(accept, 100)); report = EvaluationResponseSchema.parse(await (await call(`/evaluations/${handle.evaluationId}`)).json()).report; }
  const evidence = report.slots[0]?.attempts[0]?.evidence;
  const usage = evidence?.modelResponses[0]?.usage;
  const usageBasedUpperCny = usage?.inputTokens != null && usage.outputTokens != null ? (usage.inputTokens * budget.inputCacheMissPerMillion + usage.outputTokens * budget.outputPerMillion) / 1_000_000 : null;
  const output = { testedCommit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim(), node: process.version, startedAt, endedAt: new Date().toISOString(), authorizedMaximumCny: spendingCap, credentialFormat, budget, usageBasedUpperCny, spend: 'Peak cache-miss pricing upper estimate, not an invoice or provider-enforced billing cap. One fixed short input, 512 output tokens maximum, no retries.', status: report.status, conclusion: report.conclusion, calls: evidence?.calls, responses: evidence?.modelResponses, diagnostics: report.slots[0]?.attempts[0]?.diagnostics, streamedDeltaEvents: observations.flatMap(item => item.observation.events).filter(event => event.type === 'model.delta').length };
  const serialized = JSON.stringify(output, null, 2);
  if (serialized.includes(connection.secret) || serialized.includes(cookie)) throw new Error('Evidence privacy check failed.');
  mkdirSync(resolve('docs/work-products/v0.1-local-first-three/G01'), { recursive: true });
  writeFileSync(resolve('docs/work-products/v0.1-local-first-three/G01/real-smoke.json'), serialized);
  if (report.status !== 'completed' || report.conclusion !== 'passed' || evidence?.calls.length !== 1 || evidence.calls[0]?.origin !== 'real' || output.streamedDeltaEvents < 1) throw new Error('Real smoke did not pass; preserved redacted evidence without retry.');
  console.log('One real DeepSeek streaming request passed; redacted evidence saved.');
} finally { await app.close(); }
