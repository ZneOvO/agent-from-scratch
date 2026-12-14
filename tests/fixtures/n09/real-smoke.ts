import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, isAbsolute } from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import { CredentialFileSchema, ObservationResponseSchema, StartEvaluationResponseSchema, EvaluationResponseSchema, WebpageResultSchema, VERSIONS } from '@agent-learning/contracts';
import { DEEPSEEK_SAMPLE } from '../../../packages/integrations/src';
import { createProductionApplication } from '../../../apps/server/src/production';
import { createCourseRegistration } from '../../../packages/levels/server';
import { callToolsInput, normalizeTaskUrl, TOOL_TASK_URL } from '../../../packages/levels/src';
import { toolSolution } from './solution';

// Manual-only. One bounded request with no retries. This flag records an authorized
// budget; the provider does not implement a billing hard cap for this request.
const args = process.argv.slice(2), credentialPath = args[args.indexOf('--credentials') + 1], spendingCap = Number(args[args.indexOf('--max-cny') + 1]);
if (!args.includes('--credentials') || !credentialPath || !isAbsolute(credentialPath) || !args.includes('--max-cny') || !Number.isFinite(spendingCap) || spendingCap <= 0 || spendingCap > 0.10) throw new Error('Provide explicitly authorized --credentials ABSOLUTE_PATH and --max-cny no more than 0.10.');
const solution = toolSolution(), input = callToolsInput();
const declaration = solution.agents[0]!.flow.nodes.find(node => node.id === 'call')!.config.tools;
const inputUtf8Bytes = Buffer.byteLength(JSON.stringify({ messages: input.messages, tools: declaration }));
const maximumInputTokens = inputUtf8Bytes + 2048;
const budget = { currency: 'CNY', pricingSource: 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing', checkedAt: '2026-09-24', inputCacheMissPerMillion: 2, outputPerMillion: 8, inputUtf8Bytes, maximumInputTokens, inputBound: 'One token per UTF-8 byte plus 2048 for fixed protocol/model formatting. Exact messages and declaration frozen below.', maximumOutputTokens: 512, maximumModelRequests: 1, maximumWebpageCalls: 1, modelTimeoutMs: 60000, toolTimeoutMs: 30000, maxDurationMs: 90000, retries: 0, conservativeMaximumCny: (maximumInputTokens * 2 + 512 * 8) / 1_000_000, taskChargedBeforeThisNodeCny: 0.10, thisNodeAllocationCny: 0.10, reservedAfterThisNodeCny: 0.80 };
if (budget.conservativeMaximumCny > spendingCap) throw new Error('The fixed request bound exceeds this node allocation.');
let credentialFormat: 'raw-key' | 'credential-json' = 'credential-json';
const config = (() => { try { const raw = readFileSync(credentialPath, 'utf8').trim(); if (/^sk-[A-Za-z0-9_-]+$/.test(raw)) { credentialFormat = 'raw-key'; return CredentialFileSchema.parse({ configVersion: VERSIONS.config, connections: [{ bindingId: 'model', ...DEEPSEEK_SAMPLE, secret: raw }] }); } return CredentialFileSchema.parse(JSON.parse(raw)); } catch { throw new Error('The explicit dedicated credentials file could not be read or validated.'); } })();
const connection = config.connections.find(item => item.endpoint === 'https://api.deepseek.com' && item.model === 'deepseek-flash');
if (!connection || DEEPSEEK_SAMPLE.model !== 'deepseek-flash') throw new Error('Only the explicitly authorized DeepSeek Flash connection is permitted.');
const evidenceDir = resolve('docs/work-products/v0.1-local-first-three/N09'); mkdirSync(evidenceDir, { recursive: true });
const testedCommit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim();
if (args.includes('--preflight')) {
  const preflight = { testedCommit, credentialAvailable: true, credentialFormat, endpoint: connection.endpoint, model: connection.model, thinking: 'disabled', budget, declaration, messages: input.messages, paidRequests: 0 };
  writeFileSync(resolve(evidenceDir, 'real-preflight.json'), JSON.stringify(preflight, null, 2)); console.log(JSON.stringify(preflight)); process.exit(0);
}
const reservation = createServer(); await new Promise<void>(accept => reservation.listen(0, '127.0.0.1', accept)); const address = reservation.address(); if (!address || typeof address === 'string') throw new Error('Local port unavailable.'); await new Promise<void>(accept => reservation.close(() => accept()));
const origin = `http://127.0.0.1:${address.port}`, registration = createCourseRegistration();
const { app } = await createProductionApplication({ origins: [origin], registration }); await app.listen({ host: '127.0.0.1', port: address.port }); let cookie = '';
async function call(path: string, body?: unknown) {
  const response = await fetch(`${origin}/api/v1${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { origin, cookie, ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const setCookie = response.headers.get('set-cookie'); if (setCookie) cookie = setCookie.split(';')[0]!;
  if (!response.ok) throw new Error(`Local smoke API rejected ${path.split('?')[0]} with HTTP ${response.status}; no retry.`); return response;
}
try {
  await call('/sessions', { protocolVersion: VERSIONS.api });
  const binding = (await (await call('/credentials', { protocolVersion: VERSIONS.api, requestId: randomUUID(), bindingId: 'model', endpoint: connection.endpoint, secret: connection.secret })).json()).binding;
  const startedAt = new Date().toISOString();
  const handle = StartEvaluationResponseSchema.parse(await (await call('/evaluations', { protocolVersion: VERSIONS.api, requestId: randomUUID(), levelId: 'call-tools', levelVersion: '1.0.0', solution, bindingRefs: [{ bindingId: 'model', generation: binding.generation }, { bindingId: 'webpage', generation: null }], purpose: 'evaluation', input })).json()).handle;
  let report = EvaluationResponseSchema.parse(await (await call(`/evaluations/${handle.evaluationId}`)).json()).report;
  while (!report.slots[0]?.attempts[0]?.runId && ['preparing', 'running'].includes(report.status)) { await new Promise(accept => setTimeout(accept, 50)); report = EvaluationResponseSchema.parse(await (await call(`/evaluations/${handle.evaluationId}`)).json()).report; }
  const runId = report.slots[0]?.attempts[0]?.runId; const stream = runId ? await (await call(`/runs/${runId}/events?afterSeq=0`)).text() : '';
  const observations = stream.split('\n\n').filter(frame => frame.includes('data: ')).map(frame => ObservationResponseSchema.parse(JSON.parse(frame.split('data: ')[1]!)));
  while (['preparing', 'running'].includes(report.status)) { await new Promise(accept => setTimeout(accept, 100)); report = EvaluationResponseSchema.parse(await (await call(`/evaluations/${handle.evaluationId}`)).json()).report; }
  const attempt = report.slots[0]?.attempts[0], evidence = attempt?.evidence, response = evidence?.modelResponses[0], usage = response?.usage;
  const requestContents = []; for (const record of evidence?.calls ?? []) { try { requestContents.push(await (await call(`/content/${record.requestRef.contentId}?runId=${record.runId}`)).json()); } catch { requestContents.push({ callId: record.callId, unavailable: true }); } }
  const tool = evidence?.toolResults[0]; const page = tool?.status === 'success' ? WebpageResultSchema.safeParse(tool.value) : undefined;
  const usageBasedUpperCny = usage?.inputTokens != null && usage.outputTokens != null ? (usage.inputTokens * 2 + usage.outputTokens * 8) / 1_000_000 : null;
  const output = { testedCommit, node: process.version, startedAt, endedAt: new Date().toISOString(), authorizedMaximumCny: spendingCap, credentialFormat, budget, usageBasedUpperCny, status: report.status, conclusion: report.conclusion, judgement: attempt?.judgement, calls: evidence?.calls, responses: evidence?.modelResponses, toolResults: evidence?.toolResults, requestContents, snapshotDeclaration: declaration, fixedInput: input, diagnostics: attempt?.diagnostics, streamEvents: observations.flatMap(item => item.observation.events).length, extraction: page?.success ? { title: page.data.title, textLength: page.data.textContent.length, blocks: page.data.blocks.length, codeBlocks: page.data.blocks.filter(block => block.kind === 'code').length, requestedUrl: page.data.requestedUrl, finalUrl: page.data.finalUrl, redirectChain: page.data.redirectChain, fetchedAt: page.data.fetchedAt } : null };
  const serialized = JSON.stringify(output, null, 2); if (serialized.includes(connection.secret) || serialized.includes(cookie)) throw new Error('Evidence privacy check failed.'); writeFileSync(resolve(evidenceDir, 'real-smoke.json'), serialized);
  if (report.status !== 'completed' || report.conclusion !== 'passed' || evidence?.calls.length !== 2 || evidence.calls.filter(call => call.kind === 'model').length !== 1 || evidence.calls.filter(call => call.kind === 'tool').length !== 1 || evidence.calls.some(call => call.origin !== 'real') || !page?.success || normalizeTaskUrl(page.data.requestedUrl) !== TOOL_TASK_URL || page.data.blocks.filter(block => block.kind === 'code').length === 0) throw new Error('Real smoke did not pass; preserved evidence without retry.');
  console.log('One actual DeepSeek Flash tool request and one real webpage extraction passed; redacted evidence saved.');
} finally { await app.close(); writeFileSync(resolve(evidenceDir, 'real-cleanup.json'), JSON.stringify({ testedCommit, closedAt: new Date().toISOString(), serviceClosed: true }, null, 2)); }
