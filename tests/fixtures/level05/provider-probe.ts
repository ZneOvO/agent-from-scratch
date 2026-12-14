import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { z } from 'zod';
import { createPublicTransport, readBytes } from '../../../packages/integrations/node/network';
import { IntegrationFault } from '../../../packages/integrations/src/errors';
import { REAL_LEDGER_PATH } from './real-ledger';

if (!process.argv.includes('--enable-probe')) { console.log('Provider probe disabled; no credential, ledger or network access.'); process.exit(0); }
const endpoint = 'https://api.commandcode.ai/provider/v1', model = 'deepseek/deepseek-v4.1-flash';
const authorization = z.object({ approvedBy: z.literal('user'), approved: z.literal(true), candidate: z.string(), sourcePath: z.string().min(1), sourceFormat: z.literal('url-following-key'), probeId: z.string().min(1), endpoint: z.literal(endpoint), model: z.literal(model), maximumPosts: z.literal(1), maxOutputTokens: z.literal(128), ledgerSha256: z.string().regex(/^[a-f0-9]{64}$/), expectedPermits: z.literal(10) }).parse(JSON.parse(readFileSync(REAL_LEDGER_PATH + '.provider-probe.authorization.json', 'utf8')));
const candidate = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim();
if (candidate !== authorization.candidate || execFileSync('git', ['diff', 'HEAD', '--name-only'], { encoding: 'utf8', windowsHide: true }).trim()) throw Error('Reviewed candidate or tracked source differs.');
const out = resolve('docs/work-products/level-05-session-control/g01/provider-probe-after-proxy');
if (existsSync(out)) throw Error('Existing probe evidence must not be overwritten.');
const lines = readFileSync(authorization.sourcePath, 'utf8').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
const urls = lines.filter(line => /^https?:\/\//.test(line));
const urlIndex = lines.findIndex(line => line.replace(/\/$/, '') === endpoint);
const selected = lines[urlIndex + 1];
if (urls.length !== 1 || urlIndex < 0 || !selected || /\s/.test(selected) || selected.length < 12 || /^https?:\/\//.test(selected) || urlIndex + 2 !== lines.length) throw Error('Explicit url-following-key source must end with the unique expected URL and its adjacent single key.');
// Only the explicitly selected service's adjacent key is used; preceding lines are never sent or tried.
const secret = selected;
const hash = (bytes: string | Buffer) => createHash('sha256').update(bytes).digest('hex');
const lock = openSync(REAL_LEDGER_PATH + '.lock', 'wx'); writeFileSync(lock, JSON.stringify({ pid: process.pid, candidate, probeId: authorization.probeId })); fsyncSync(lock); closeSync(lock);
const original = readFileSync(REAL_LEDGER_PATH, 'utf8');
const rowSchema = z.object({ sequence: z.number().int(), previous: z.string(), at: z.string(), kind: z.string(), data: z.record(z.string(), z.unknown()), hash: z.string() });
const rows = original.trimEnd().split('\n').map(line => rowSchema.parse(JSON.parse(line)));
if (!original.endsWith('\n') || hash(original) !== authorization.ledgerSha256 || rows[0]?.data.maximum !== 72 || rows[0]?.data.testOnly !== false) throw Error('Canonical ledger policy/hash differs.');
for (const [index, row] of rows.entries()) { const { hash: digest, ...payload } = row; if (row.sequence !== index + 1 || row.previous !== (rows[index - 1]?.hash ?? 'GENESIS') || hash(JSON.stringify(payload)) !== digest) throw Error('Canonical ledger chain invalid.'); }
const count = () => rows.filter(row => row.kind === 'permit').length;
if (count() !== authorization.expectedPermits || count() >= 72 || rows.some(row => ['permit', 'probeConsumption', 'providerProbeResult'].includes(row.kind) && row.data.probeId === authorization.probeId)) throw Error('Probe already consumed or cumulative budget differs.');
if (!rows.some(row => row.kind === 'providerProbeAuthorization' && row.data.probeId === authorization.probeId && row.data.endpoint === endpoint && row.data.model === model && row.data.maximumPosts === 1)) throw Error('Manager probe authorization audit missing.');
const append = (kind: string, data: Record<string, unknown>) => { const payload = { sequence: rows.length + 1, previous: rows.at(-1)!.hash, at: new Date().toISOString(), kind, data }; const row = { ...payload, hash: hash(JSON.stringify(payload)) }; const fd = openSync(REAL_LEDGER_PATH, 'a'); try { writeFileSync(fd, JSON.stringify(row) + '\n'); fsyncSync(fd); } finally { closeSync(fd); } rows.push(row); };
mkdirSync(out); const started = Date.now(); let sent = false; let publicGetSent = false;
const result: Record<string, unknown> = { candidate, probeId: authorization.probeId, endpoint, selectedModel: model, courseRun: false, courseFingerprintAcceptance: false, automaticRetry: false, maxOutputTokens: 128 };
const safeError = (error: unknown) => error instanceof IntegrationFault ? error.diagnostic : { name: error instanceof Error ? error.name : 'UnknownError', message: 'Probe failed; arbitrary external error text withheld.' };
const providerError = (text: string) => {
  try {
    const value = z.object({ error: z.object({ code: z.union([z.string(), z.number()]).optional(), type: z.string().optional() }) }).parse(JSON.parse(text));
    const clean = (item: unknown) => item === undefined ? undefined : String(item).split(secret).join('<REDACTED>').slice(0, 96).replace(/[^a-zA-Z0-9_.<>-]/g, '_');
    return { code: clean(value.error.code), type: clean(value.error.type), responseBodyWithheld: true };
  } catch { return { code: 'PROVIDER_HTTP_ERROR', responseBodyWithheld: true }; }
};
try {
  const transport = createPublicTransport();
  const listing = await transport.open({ url: endpoint + '/models', method: 'GET', headers: {}, signal: AbortSignal.timeout(20000), maxDownloadBytes: 1024 * 1024, maxDecodedBytes: 1024 * 1024, maxRedirects: 0, onSent() { publicGetSent = true; } });
  let listText: string; try { listText = (await readBytes(listing.body)).toString(); } finally { await listing.close(); }
  result.modelsHttpStatus = listing.status;
  if (listing.status !== 200) { result.modelsSafeError = providerError(listText); throw Error('Public model listing failed.'); }
  const catalog = z.object({ data: z.array(z.object({ id: z.string() })) }).parse(JSON.parse(listText));
  result.exactModelListed = catalog.data.some(item => item.id === model);
  if (listing.status !== 200 || !result.exactModelListed) throw Error('Exact provider model not confirmed.');
  // One durable canonical permit, then a separate one-shot consumption event before POST.
  append('permit', { phase: 'provider-probe', probeId: authorization.probeId, candidate, endpoint, model, maxOutputTokens: 128, courseRun: false, conservative: true });
  append('probeConsumption', { probeId: authorization.probeId, maximumPosts: 1, cumulativePermits: count() });
  const body = JSON.stringify({ model, messages: [{ role: 'user', content: 'Reply with exactly: OK' }], stream: true, stream_options: { include_usage: true }, max_tokens: 128 });
  const response = await transport.open({ url: endpoint + '/chat/completions', method: 'POST', headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' }, body, secretOrigin: new URL(endpoint).origin, signal: AbortSignal.timeout(60000), maxDownloadBytes: 65536, maxDecodedBytes: 65536, maxRedirects: 0, onSent() { sent = true; } });
  result.httpStatus = response.status;
  let text: string; try { text = (await readBytes(response.body)).toString(); } finally { await response.close(); }
  if (response.status !== 200) { result.safeError = providerError(text); throw Error('Provider HTTP failed.'); }
  const chunks = text.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).trim()).filter(value => value && value !== '[DONE]').map(value => JSON.parse(value));
  const chunkSchema = z.object({ model: z.string().optional(), usage: z.unknown().optional(), choices: z.array(z.object({ finish_reason: z.string().nullable().optional(), delta: z.object({ content: z.string().nullable().optional() }).optional() })).optional() });
  const parsed = chunks.map(chunk => chunkSchema.parse(chunk));
  result.returnedModels = [...new Set(parsed.map(chunk => chunk.model).filter(Boolean))]; result.finishReasons = parsed.flatMap(chunk => chunk.choices?.map(choice => choice.finish_reason).filter(Boolean) ?? []); result.usage = parsed.findLast(chunk => chunk.usage != null)?.usage ?? 'unknown'; result.responseText = parsed.flatMap(chunk => chunk.choices?.map(choice => choice.delta?.content ?? '') ?? []).join('').slice(0, 500); result.streamDone = text.includes('data: [DONE]');
} catch (error) { result.safeError ??= safeError(error); process.exitCode = 1; }
finally {
  Object.assign(result, { sent, publicGetSent, elapsedMs: Date.now() - started, cumulativePermits: count(), lockRetained: true });
  const safe = JSON.parse(JSON.stringify(result).split(secret).join('<REDACTED>')); append('providerProbeResult', safe);
  writeFileSync(resolve(out, 'result.json'), JSON.stringify(safe, null, 2)); const bytes = readFileSync(REAL_LEDGER_PATH); writeFileSync(resolve(out, 'level05-real-ledger.jsonl'), bytes); writeFileSync(resolve(out, 'ledger-sha256.txt'), hash(bytes) + '\n'); console.log(JSON.stringify(safe));
}
