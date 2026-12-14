import { readFileSync, mkdirSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { chromium, expect } from '@playwright/test';
import { z } from 'zod';
import { SessionSubmissionResponseSchema, CompletionSnapshotSchema, CredentialFileSchema, ModelBindingSchema, ModelRequestSchema, ModelResponseSchema, RunReportSchema, SessionInputSchema, SessionRunResponseSchema, StartSessionRunRequestSchema } from '@agent-learning/contracts';
import { parseSessionArtifact, compareSessionArtifacts } from '../../../packages/levels/src/session-artifact';
import { sessionRoundInput } from '../../../packages/levels/src';
import { createProductionApplication } from '../../../apps/server/src/production';
import { openRealLedger, REAL_LEDGER_PATH } from './real-ledger';
import type { ReviewedRecovery, ReviewedPreDispatchRecovery, ReviewedProviderContinuation, ReviewedTopicRepair, ReviewedAdditionalTopicRepair } from './real-ledger';
import { stored, draft, tab, create, select, wireRound } from './real-browser';
import { restoreActualState } from './real-state-restore';
import { measureActualSubmission } from './real-capacity';

// Deliberately not a test fixture and not enabled by import/default invocation.
// Approval metadata is written only after the user's credential-source decision
// and Manager review. This runner never discovers credential files.
if (!process.argv.includes('--enable-real')) { console.log('Real execution disabled. Runner requires reviewed authorization metadata and --enable-real.'); process.exit(0); }
const candidate = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim();
if (execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8', windowsHide: true }).trim()) throw Error('Real execution requires a clean fixed candidate before writing evidence.');
const repairIndex = process.argv.indexOf('--repair-topic');
const repairTopic = repairIndex < 0 ? null : process.argv[repairIndex + 1];
if (repairTopic !== null && repairTopic !== 'arithmetic' && repairTopic !== 'conditionals') throw Error('Unknown repair topic.');
const commandCode = repairTopic !== null || process.argv.includes('--resume-commandcode'), afterPreflight = process.argv.includes('--resume-after-preflight'), resume = commandCode || afterPreflight || process.argv.includes('--resume-real');
const authorization = JSON.parse(readFileSync(REAL_LEDGER_PATH + '.authorization.json', 'utf8')) as { approved: boolean; candidate: string; sourcePath: string; sourceFormat: string; approvedBy: string; additionalRound4AApproved?: boolean; recovery?: ReviewedRecovery; recoveryStateSha256?: string; preDispatchRecovery?: Omit<ReviewedPreDispatchRecovery, 'report' | 'trace'>; providerContinuation?: ReviewedProviderContinuation; topicRepair?: ReviewedTopicRepair; additionalTopicRepair?: ReviewedAdditionalTopicRepair };
if (!authorization.approved || authorization.approvedBy !== 'user' || authorization.candidate !== candidate || !authorization.sourcePath || !['raw-key', 'credential-config', 'url-following-key'].includes(authorization.sourceFormat)) throw Error('Reviewed authorization metadata does not match this fixed candidate.');
if (resume && !commandCode && (authorization.additionalRound4AApproved !== true || (afterPreflight ? !authorization.preDispatchRecovery : authorization.recovery?.additionalRound4AApproved !== true || !authorization.recoveryStateSha256))) throw Error('Additional Round 4 A exception/recovery is not explicitly authorized. Dispatch remains frozen.');
if (commandCode && (!authorization.providerContinuation || authorization.sourceFormat !== 'url-following-key')) throw Error('Explicit user provider continuation is required.');
const repairReview = repairTopic === 'conditionals' ? authorization.additionalTopicRepair : authorization.topicRepair;
if (repairTopic && (!repairReview || repairReview.topic !== repairTopic || repairTopic === 'conditionals' && (authorization.additionalTopicRepair?.approvedBy !== 'user' || authorization.additionalTopicRepair.additionalFailedTopicRepairApproved !== true))) throw Error('Pinned repair review and explicit user approval for the additional topic are required.');
const out = resolve(`docs/work-products/level-05-session-control/g01/${repairTopic ? 'real-commandcode-repair-' + repairTopic : commandCode ? 'real-commandcode' : afterPreflight ? 'real-resumed-after-preflight' : resume ? 'real-resumed' : 'real'}`);
if (existsSync(out) && readdirSync(out).length) throw Error('Existing real evidence cannot be overwritten; use the reviewed recovery entry and a new evidence directory.');
const recoveryBytes = resume ? gunzipSync(readFileSync(`docs/work-products/level-05-session-control/g01/${repairTopic === 'conditionals' ? 'real-commandcode-repair-arithmetic' : repairTopic ? 'real-commandcode' : commandCode ? 'real-resumed-after-preflight' : afterPreflight ? 'real-resumed' : 'real-recovery-readonly-settled'}/browser-state.json.gz`)) : null;
if (recoveryBytes && createHash('sha256').update(recoveryBytes).digest('hex') !== (repairTopic ? repairReview?.browserStateSha256 : commandCode ? authorization.providerContinuation?.browserStateSha256 : afterPreflight ? authorization.preDispatchRecovery?.traceEvidenceSha256 : authorization.recoveryStateSha256)) throw Error('Reviewed recovery browser state hash mismatch.');
if (resume && !afterPreflight && !commandCode && createHash('sha256').update(gunzipSync(readFileSync('docs/work-products/level-05-session-control/g01/real/browser-state.json.gz'))).digest('hex') !== authorization.recovery?.evidenceSha256) throw Error('Original interrupted evidence hash differs from reviewed audit.');
let preDispatchReview: ReviewedPreDispatchRecovery | undefined;
if (afterPreflight) {
  const review = authorization.preDispatchRecovery!;
  const terminalBytes = gunzipSync(readFileSync('docs/work-products/level-05-session-control/g01/real-resumed/failure-actual-terminal.json.gz'));
  if (createHash('sha256').update(terminalBytes).digest('hex') !== review.terminalEvidenceSha256) throw Error('Reviewed rejected terminal evidence hash mismatch.');
  const terminals = z.array(SessionRunResponseSchema).parse(JSON.parse(terminalBytes.toString())); if (terminals.length !== 1 || !terminals[0]?.report) throw Error('Exactly one rejected terminal report is required.');
  const browserState = JSON.parse(recoveryBytes!.toString()) as { origins: { indexedDB: { stores: { name: string; records: { value: unknown }[] }[] }[] }[] };
  const traceSchema = z.object({ runId: z.string(), cursor: z.number().int(), gaps: z.array(z.unknown()), events: z.array(z.object({ seq: z.number().int(), type: z.string(), payload: z.record(z.string(), z.unknown()) })) });
  const traces = browserState.origins[0]!.indexedDB[0]!.stores.find(store => store.name === 'events')?.records.map(record => traceSchema.parse(record.value)) ?? [];
  const trace = traces.find(trace => trace.runId === terminals[0]!.report!.runId); if (!trace) throw Error('Complete rejected-Run trace missing.');
  preDispatchReview = { ...review, report: terminals[0].report, trace };
}
const ledger = openRealLedger(REAL_LEDGER_PATH, { sourceApproved: true, candidate }, false, resume && !afterPreflight && !commandCode ? authorization.recovery : undefined, preDispatchReview, commandCode && !repairTopic ? authorization.providerContinuation : undefined, repairTopic === 'arithmetic' ? authorization.topicRepair : undefined, repairTopic === 'conditionals' ? authorization.additionalTopicRepair : undefined);
const authorizedText = readFileSync(authorization.sourcePath, 'utf8').trim();
mkdirSync(out, { recursive: true });
const save = (name: string, value: unknown) => { const bytes = Buffer.from(JSON.stringify(value)); if (bytes.includes(Buffer.from(secret))) throw Error('Evidence privacy guard failed.'); writeFileSync(resolve(out, name + '.json.gz'), gzipSync(bytes)); writeFileSync(resolve(out, name + '.summary.json'), JSON.stringify({ bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') })); };
const proof = JSON.parse(readFileSync('docs/work-products/level-04-build-loop/g01/real/completion-proof.json', 'utf8'));
const source = CompletionSnapshotSchema.parse(proof.completion); if (source.snapshotId !== 'completion-a2bba8db-bc25-422c-a5d1-a50abc809135') throw Error('Actual fourth-level source changed.');
const inheritedModel = ModelBindingSchema.parse(source.evaluationSnapshot.solution.bindings.find(binding => binding.kind === 'model'));
if (!inheritedModel || inheritedModel.kind !== 'model' || inheritedModel.endpoint !== 'https://api.deepseek.com' || inheritedModel.model !== 'deepseek-v4-flash' || JSON.stringify(inheritedModel.options) !== '{}') throw Error('Inherited model/configuration changed.');
const originalModel = commandCode ? ModelBindingSchema.parse({ ...inheritedModel, endpoint: authorization.providerContinuation!.endpoint, model: authorization.providerContinuation!.model }) : inheritedModel;
const sourceLines = authorizedText.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
const sourceUrlIndex = sourceLines.findIndex(line => line.replace(/\/$/, '') === originalModel.endpoint);
if (commandCode && (sourceLines.filter(line => /^https?:\/\//.test(line)).length !== 1 || sourceUrlIndex < 0 || sourceUrlIndex + 2 !== sourceLines.length)) throw Error('Explicit URL-adjacent source format mismatch.');
const selectedSecret = commandCode ? sourceLines[sourceUrlIndex + 1] : authorization.sourceFormat === 'raw-key' ? authorizedText : CredentialFileSchema.parse(JSON.parse(authorizedText)).connections.find(connection => connection.bindingId === originalModel.bindingId && connection.endpoint === originalModel.endpoint && connection.model === originalModel.model)?.secret;
if (!selectedSecret || /\s/.test(selectedSecret)) throw Error('Explicitly selected credential format/source has no matching single key.');
const secret: string = selectedSecret;
const origin = 'http://127.0.0.1:30925';
let dispatchFrozen = false;
const { app } = await createProductionApplication({ origins: [origin], webRoot: resolve('dist/web'), agentSessionUserDataDirectory: resolve('test-results/g01-real-authentication'), sessionModelContextValidator: (binding, request) => { if (dispatchFrozen) throw Error('Acceptance dispatch frozen after failure.'); return ledger.validator(binding, request); } });
await app.listen({ host: '127.0.0.1', port: 30925 });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const restored = repairTopic && recoveryBytes ? await restoreActualState(browser, JSON.parse(recoveryBytes.toString())) : null;
const context = restored?.context ?? await browser.newContext({ viewport: { width: 1440, height: 1000 }, ...(recoveryBytes ? { storageState: JSON.parse(recoveryBytes.toString()) } : {}) });
if (restored) save('complete-import-proof', { checks: restored.checks, expectedStateSha256: restored.expectedStateSha256, actualStateSha256: restored.actualStateSha256 });
const page = await context.newPage(); page.setDefaultTimeout(30000);
let expected: { topic: 'arithmetic' | 'conditionals'; round: 2 | 3 | 4 | 5 } | null = null;
let active: { chainId: string; sessionId: string; runIds: Set<string>; followUpCommands: Set<string> } | null = null;
let gateFailure = '', success = false, repairCheckpointComplete = false;
const manualWindows: unknown[] = [];
let repairRunIds: string[] = [];
const transportSizes: unknown[] = [];
const roundTwo = new Map<string, { notes: string[]; sources: string[] }>();
const roundThree: unknown[] = [];
function copyLedger() {
  const bytes = readFileSync(REAL_LEDGER_PATH); if (bytes.includes(Buffer.from(secret))) throw Error('Ledger privacy guard failed.');
  writeFileSync(resolve(out, 'level05-real-ledger.jsonl'), bytes); writeFileSync(resolve(out, 'ledger-sha256.txt'), createHash('sha256').update(bytes).digest('hex') + '\n');
}
async function verifyHistory(round: number, topic: string, runIds: Set<string>, firstCallId: string | undefined) {
  const blobs = await stored(page, 'sessionBlobs');
  const calls = blobs.map(value => (value as { content: { record?: { kind: string; runId: string; callId: string }; request?: { request?: unknown }; response?: unknown } }).content).filter(content => content.record?.kind === 'model' && content.response !== undefined && runIds.has(content.record.runId));
  const requests = calls.map(call => ModelRequestSchema.parse(call.request?.request));
  save(`request-observation-${round}-${topic}`, calls.map(call => { const response = ModelResponseSchema.parse(call.response); return { runId: call.record!.runId, callId: call.record!.callId, usage: response.usage, reasoningTokens: 'unknown: production contract does not retain provider reasoning detail', finishReason: response.finishReason, completion: response.completion, toolCalls: response.message.tool_calls?.length ?? 0 }; }));
  if (round === 4) {
    const supplements = (await stored(page, 'sessionInputs')).map(value => SessionInputSchema.parse(value)).filter(input => input.kind === 'supplement' && input.consumedByRunId && runIds.has(input.consumedByRunId) && input.effectiveCallId);
    const effective = supplements.filter(input => { const call = calls.find(call => call.record?.callId === input.effectiveCallId); return call && ModelRequestSchema.parse(call.request?.request).messages.some(message => typeof message.content === 'string' && message.content.includes(input.text)); });
    save(`round-4-${topic}-supplement-proof`, { actualRunIds: [...runIds], effective });
    if (!effective.some(input => input.source === (topic === 'arithmetic' ? 'manual' : 'teachingPreset'))) throw Error('Round 4 actual supplement did not enter a verified request.');
  }
  if (round === 2) {
    const notes = calls.map(call => ModelResponseSchema.parse(call.response).message).filter(message => message.role === 'assistant' && typeof message.content === 'string').map(message => message.content!);
    const sources = requests.flatMap(request => request.messages.filter(message => message.role === 'tool').map(message => message.content));
    if (!notes.length || !sources.length) throw Error('Round 2 did not save actual notes and complete source.'); roundTwo.set(topic, { notes, sources });
  }
  if (round === 3) {
    const prior = roundTwo.get(topic); if (!prior) throw Error('Missing own Round 2 evidence.');
    const firstCall = calls.find(call => call.record?.callId === firstCallId); if (!firstCall) throw Error('Missing Round 3 actual first call from terminal report.'); const first = ModelRequestSchema.parse(firstCall.request?.request);
    const contents = first.messages.map(message => message.content);
    if (!prior.notes.every(note => contents.includes(note)) || !prior.sources.every(source => contents.includes(source))) throw Error('Own Round 2 notes/source absent from first Round 3 request.');
    const other = [...roundTwo.entries()].filter(([key]) => key !== topic).flatMap(([, value]) => value.notes).filter(note => !prior.notes.includes(note));
    if (other.some(note => contents.includes(note))) throw Error('Other session notes leaked into Round 3.');
    roundThree.push({ topic, actualRunIds: [...runIds], ownNotes: prior.notes.length, ownSources: prior.sources.length, otherDistinctNotesAbsent: true, request: first }); save('round-3-history-proof', roundThree);
  }
}
page.on('response', response => { if (response.url().startsWith(origin + '/api/v1/')) transportSizes.push({ path: new URL(response.url()).pathname, status: response.status(), responseBytes: response.headers()['content-length'] ?? 'unknown' }); });
await page.route('**/api/v1/**', async route => {
  const request = route.request(), path = new URL(request.url()).pathname;
  try {
    if (request.method() !== 'POST') return route.continue();
    const body = request.postDataJSON();
    if (path !== '/api/v1/credentials') transportSizes.push({ path, requestBytes: request.postDataBuffer()?.length ?? 0 });
    if (path === '/api/v1/credentials') {
      if (body.bindingId !== originalModel.bindingId || body.endpoint !== originalModel.endpoint || body.secret !== 'LOCAL-LEVEL05-PLACEHOLDER') throw Error('Unexpected credential bridge request.');
      const response = await page.request.post(origin + path, { headers: { origin }, data: { ...body, secret } }); return route.fulfill({ response });
    }
    if (path === '/api/v1/runs' || path === '/api/v1/evaluations') throw Error('Legacy paid entry prohibited.');
    if (/\/agent-sessions\/[^/]+\/runs$/.test(path)) {
      if (!expected || active) throw Error('Unexpected additional manual Run.'); const start = StartSessionRunRequestSchema.parse(body);
      if (start.maxModelCalls !== 6 || start.levelId !== 'session-control' || JSON.stringify(start.solution.bindings.find(binding => binding.kind === 'model')) !== JSON.stringify(originalModel)) throw Error('Start policy changed.');
      if (repairTopic && start.configurationFingerprint !== repairReview!.configurationFingerprint) throw Error('Repair must use reviewed revised common configuration.');
      ledger.begin(start.runChainId, expected.topic, expected.round, repairTopic === 'conditionals' ? 'repair-exception' : repairTopic ? 'repair' : resume && expected.round === 4 && expected.topic === 'arithmetic' ? 'exception' : 'main'); active = { chainId: start.runChainId, sessionId: start.agentSessionId, runIds: new Set(), followUpCommands: new Set() };
    }
    if (/\/inputs$/.test(path) && body.kind === 'followUp') {
      if (!active || expected?.round !== 5) throw Error('Follow-up outside fifth-round chain.');
      active.followUpCommands.add(body.commandId); if (active.followUpCommands.size > 1) throw Error('Only one queued successor authorized in each real fifth-round chain.');
    }
    if (/\/consumptions\/[^/]+\/confirm$/.test(path)) {
      const connection = body.connection; if (!active || connection.runChainId !== active.chainId || connection.agentSessionId !== active.sessionId) throw Error('Consumption is outside authorized chain.');
      // Register the actual server Run before the browser can release its initial
      // consumption barrier. A third automatic Run cannot dispatch a model call.
      const response = await page.request.get(`${origin}/api/v1/agent-sessions/${encodeURIComponent(connection.agentSessionId)}/runs/${encodeURIComponent(connection.runId)}?workspaceId=${encodeURIComponent(connection.workspaceId)}`, { headers: { origin } });
      if (!response.ok()) throw Error('Cannot verify actual Run before consumption ack.'); const actual = SessionRunResponseSchema.parse(await response.json());
      if (actual.state.connection.runChainId !== active.chainId || actual.state.connection.runId !== connection.runId) throw Error('Actual Run identity mismatch.');
      ledger.registerRun(active.chainId, connection.runId); active.runIds.add(connection.runId);
    }
    await route.continue();
  } catch (error) { gateFailure = error instanceof Error ? error.message : 'Gate failed'; await route.abort(); }
});
async function saveState(label: string) {
  const tables = ['drafts', 'agentSessions', 'sessionHeads', 'sessionGroups', 'sessionInputs', 'sessionConsumptions', 'sessionEvidence', 'sessionBlobs', 'sessionRuns', 'sessionSubmissions', 'completionSnapshots'];
  const data: Record<string, unknown> = {}; for (const table of tables) data[table] = await stored(page, table); save(label, data);
  const state = await context.storageState({ indexedDB: true }); save('browser-state', { ...state, cookies: [] });
}
async function rebindAfterReload() {
  await tab(page, '内核编辑');
  if (commandCode) { await page.getByLabel('服务地址', { exact: true }).fill(originalModel.endpoint); await page.getByLabel('模型名称', { exact: true }).fill(originalModel.model); }
  await page.getByText('凭据与配置文件', { exact: true }).click();
  await page.locator('.session-workspace input[type=file]').setInputFiles({ name: 'reviewed-local-binding.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ configVersion: '1.0.0', connections: [{ bindingId: originalModel.bindingId, endpoint: originalModel.endpoint, model: originalModel.model, options: originalModel.options, secret: 'LOCAL-LEVEL05-PLACEHOLDER' }] })) });
  await expect(page.getByText('已读取凭据文件并重新绑定当前后端会话。')).toBeVisible();
}
async function actualActiveRuns() {
  if (!active) return [];
  const workspaceId = (await stored(page, 'agentSessions')).find(value => (value as { agentSessionId: string }).agentSessionId === active!.sessionId) as { workspaceId: string } | undefined;
  if (!workspaceId) throw Error('Active workspace identity missing.');
  const values = [];
  for (const runId of active.runIds) {
    const response = await page.request.get(`${origin}/api/v1/agent-sessions/${encodeURIComponent(active.sessionId)}/runs/${encodeURIComponent(runId)}?workspaceId=${encodeURIComponent(workspaceId.workspaceId)}`, { headers: { origin } });
    if (!response.ok()) throw Error('Actual active Run unavailable.'); values.push(SessionRunResponseSchema.parse(await response.json()));
  }
  return values;
}
async function settleFailure() {
  dispatchFrozen = true; // No new permit/reservation while collecting failure evidence.
  await page.screenshot({ path: resolve(out, 'failure-before-settlement.png'), fullPage: true }).catch(() => undefined);
  const before = await actualActiveRuns(); save('failure-actual-before-stop', before);
  for (const value of before) if (['starting', 'running', 'stopping'].includes(value.state.status)) {
    const connection = value.state.connection;
    const response = await page.request.post(`${origin}/api/v1/agent-sessions/${encodeURIComponent(connection.agentSessionId)}/runs/${encodeURIComponent(connection.runId)}/stop`, { headers: { origin }, data: { schemaVersion: '1.0.0', workspaceId: connection.workspaceId, agentSessionId: connection.agentSessionId, commandId: randomUUID(), connection } });
    if (!response.ok()) throw Error('Cannot settle failed acceptance Run.');
  }
  if (before.length) await expect.poll(async () => (await actualActiveRuns()).every(value => !['starting', 'running', 'stopping'].includes(value.state.status)), { timeout: 130000 }).toBe(true);
  const terminal = await actualActiveRuns(); save('failure-actual-terminal', terminal);
  await expect(page.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 30000 });
  if (active && terminal.every(value => value.report && ['completed', 'failed', 'cancelled', 'interrupted'].includes(value.report.status))) { ledger.reconcile(active.chainId, terminal.map(value => value.report!)); active = null; }
}
try {
  await page.goto(origin); await page.getByRole('button', { name: '建立新会话', exact: true }).click(); await expect(page.getByRole('button', { name: '打开目录' })).toBeEnabled();
  if (resume) {
    await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible(); await tab(page, 'Session 会话');
    await page.getByRole('button', { name: '恢复连接与已保存会话', exact: true }).click(); await expect(page.getByRole('button', { name: '恢复连接与已保存会话', exact: true })).toBeEnabled({ timeout: 60000 });
    expect((await draft(page)).editorState.fieldValues.sessionRound).toBe(repairTopic ? 5 : 4); expect(ledger.count()).toBe(repairTopic ? repairReview!.expectedPermits : commandCode ? 11 : afterPreflight ? 9 : 8);
    const preserved = JSON.stringify({ groups: await stored(page, 'sessionGroups'), evidence: await stored(page, 'sessionEvidence'), blobs: await stored(page, 'sessionBlobs') });
    await rebindAfterReload();
    expect(JSON.stringify({ groups: await stored(page, 'sessionGroups'), evidence: await stored(page, 'sessionEvidence'), blobs: await stored(page, 'sessionBlobs') })).toBe(preserved);
    save('provider-binding-change', { binding: originalModel, oldSignedHistoryUnchangedSha256: createHash('sha256').update(preserved).digest('hex'), viaVisibleFieldsAndCredentialPanel: true });
    await saveState('recovered-original-workspace');
  } else {
  await page.evaluate(async encoded => { const snapshot = JSON.parse(encoded); const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); }); const tx = db.transaction(['completionSnapshots', 'progress'], 'readwrite'); tx.objectStore('completionSnapshots').put(snapshot); tx.objectStore('progress').put({ levelId: 'build-loop', completedSnapshotIds: [snapshot.snapshotId], acceptedEvaluationIds: [snapshot.evaluationId], unlockedCapabilities: snapshot.rewards, updatedAt: snapshot.createdAt }); await new Promise<void>(resolve => { tx.oncomplete = () => resolve(); }); db.close(); localStorage.setItem('agent-learning-selected-level', 'build-loop'); }, JSON.stringify(source));
  await page.reload(); await page.getByRole('button', { name: '进入下一关：会话与运行控制', exact: true }).click(); await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible(); expect((await draft(page)).baseSnapshotId).toBe(source.snapshotId);
  await page.getByRole('button', { name: '我还不熟悉，逐轮学习', exact: true }).click(); await tab(page, '内核编辑'); await page.getByText('凭据与配置文件', { exact: true }).click();
  await page.locator('.session-workspace input[type=file]').setInputFiles({ name: 'reviewed-local-binding.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ configVersion: '1.0.0', connections: [{ bindingId: originalModel.bindingId, endpoint: originalModel.endpoint, model: originalModel.model, options: originalModel.options, secret: 'LOCAL-LEVEL05-PLACEHOLDER' }] })) });
  await expect(page.getByText('已读取凭据文件并重新绑定当前后端会话。')).toBeVisible(); await tab(page, 'Session 会话');
  for (const [name, topic] of [['A 算术学习', 'arithmetic'], ['B 条件分支学习', 'conditionals']]) { await create(page, name!, topic!); await page.getByRole('button', { name: '准备输入（不启动）', exact: true }).click(); }
  expect(ledger.count()).toBe(0); await saveState('round-1');
  }
  for (const round of (repairTopic ? [5] as const : resume ? [4, 5] as const : [2, 3, 4, 5] as const)) {
    if (!repairTopic && !(resume && round === 4)) { await tab(page, '五轮教学'); await page.getByRole('button', { name: `进入第 ${round} 轮，显式连接新能力` }).click(); await wireRound(page, round); }
    if (round === 3) { await page.reload(); await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible(); await rebindAfterReload(); }
    for (const topic of (repairTopic ? [repairTopic] as const : ['arithmetic', 'conditionals'] as const)) {
      expected = { round, topic }; await select(page, topic === 'arithmetic' ? 'A 算术学习' : 'B 条件分支学习'); const input = sessionRoundInput(round, topic);
      await page.getByRole('textbox', { name: '当前任务文本', exact: true }).fill(input.initial);
      if (round === 4) await page.getByRole('textbox', { name: '补充文本', exact: true }).fill(input.supplement);
      if (round === 5) await page.getByRole('textbox', { name: '后续任务文本', exact: true }).fill(input.followUp);
      if (round >= 4) await page.getByRole('checkbox', { name: /准备教学预设/ }).setChecked(round === 4 && topic === 'conditionals');
      const before = ledger.count(), startAt = Date.now(); await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click();
      await expect.poll(() => { if (gateFailure) throw Error(gateFailure); return ledger.count(); }, { timeout: 30000 }).toBeGreaterThan(before);
      await expect.poll(async () => {
        if (gateFailure) throw Error(gateFailure); const chain = active as { runIds: Set<string> } | null; const runId = chain?.runIds.values().next().value; if (!runId) return false;
        const response = await page.request.get(`${origin}/api/v1/runs/${encodeURIComponent(runId)}`, { headers: { origin } }); if (!response.ok()) return false;
        const report = RunReportSchema.parse((await response.json()).report);
        if (['completed', 'failed', 'cancelled', 'interrupted'].includes(report.status) && !report.calls.some(call => call.kind === 'model' && call.origin === 'real' && call.status !== 'rejected')) throw Error(`Actual Run ended before provider dispatch: ${report.status}; ${report.diagnostics.map(diagnostic => diagnostic.code).join(', ')}`);
        return report.calls.some(call => call.kind === 'model' && call.origin === 'real' && call.status !== 'rejected');
      }, { timeout: 30000 }).toBe(true);
      if (round === 5 || round === 4 && topic === 'arithmetic') {
        const button = page.getByRole('button', { name: round === 5 ? '加入后续队列' : '提交补充', exact: true }); const firstObservedMs = Date.now() - startAt, initiallyDisabled = !(await button.isEnabled()); let terminalStatus: string | null = null;
        await expect.poll(async () => {
          if (await button.isEnabled()) return true;
          const latest = (await actualActiveRuns()).at(-1); if (latest && !['starting', 'running', 'stopping'].includes(latest.state.status)) { terminalStatus = latest.state.status; return true; }
          return false;
        }, { timeout: 130000, intervals: [100, 250, 500] }).toBe(true);
        const submittedAt = Date.now();
        if (!terminalStatus && await button.isEnabled()) { await button.focus(); await page.keyboard.press('Enter'); manualWindows.push({ round, topic, firstObservedMs, initiallyDisabled, attemptMs: submittedAt - startAt, attempted: true }); }
        else { manualWindows.push({ round, topic, firstObservedMs, initiallyDisabled, attemptMs: submittedAt - startAt, attempted: false, actualTerminalStatus: terminalStatus, reason: 'Actual Run terminal before ordinary manual button became available' }); throw Error('Verified terminal manual window missed; preserve terminal evidence, do not retry automatically.'); }
      }
      await expect(page.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 650000 }); if (gateFailure) throw Error(gateFailure);
      const chain = active as { chainId: string; runIds: Set<string> } | null; if (!chain) throw Error('Missing active ledger chain.');
      const reports = (await stored(page, 'sessionHeads')).flatMap(value => (value as { reports?: unknown[] }).reports ?? []).map(value => RunReportSchema.parse(value)).filter(report => chain.runIds.has(report.runId));
      ledger.reconcile(chain.chainId, reports); if (repairTopic) repairRunIds = [...chain.runIds]; active = null; await saveState(`round-${round}-${topic}`); await verifyHistory(round, topic, chain.runIds, reports[0]?.calls.find(call => call.kind === 'model')?.callId);
      if (reports.length !== (round === 5 ? 2 : 1) || reports.some(report => report.status !== 'completed')) throw Error('Real chain did not complete the authorized Run count. No automatic retry.');
    }
  }
  if (repairTopic === 'arithmetic') {
    expected = null; dispatchFrozen = true;
    await saveState('repair-chain-terminal'); save('manual-windows', manualWindows);
    const callsBefore = ledger.count();
    const blobs = (await stored(page, 'sessionBlobs')).map(value => (value as { content: { record?: { runId: string; kind: string }; response?: unknown } }).content);
    const outputs = repairRunIds.map(runId => { const selected = blobs.filter(value => value.record?.runId === runId && value.record.kind === 'model' && value.response).map(value => ModelResponseSchema.parse(value.response)).at(-1); if (!selected || selected.completion !== 'complete' || selected.finishReason !== 'stop' || !selected.message.content) throw Error('Repair output missing or incomplete'); return selected.message.content; });
    const exercise = parseSessionArtifact(outputs[0]!, { kind: 'exercise', topic: 'arithmetic' }), final = parseSessionArtifact(outputs[1]!, { kind: 'self-test', topic: 'arithmetic' });
    const differences = exercise.ok && final.ok ? compareSessionArtifacts(exercise.value, final.value) : [];
    save('repair-artifact-check', { actualRunIds: repairRunIds, exercise, final, differences, formalSubmissionPassed: false, scope: 'Original public artifact parser and unchanged question comparison only; signed combined submission waits for same-configuration B.' });
    await tab(page, '作品与交付'); await page.getByRole('button', { name: '交付评测：确认 A / B 实际材料' }).click();
    const responsePromise = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/v1/submissions', { timeout: 120000 });
    await page.getByRole('dialog', { name: '确认实际 A / B 交付' }).getByRole('button', { name: '确认交付已有两份作品' }).click();
    const response = await responsePromise, body: unknown = await response.json();
    save('repair-mixed-configuration-submission', { status: response.status(), body, expectedReason: 'B retains old fingerprint; no combined formal conclusion allowed' });
    await saveState('repair-after-submission'); expect(ledger.count()).toBe(callsBefore);
    if (response.ok() || !JSON.stringify(body).includes('SESSION_EVIDENCE_INVALID')) throw Error('Unexpected mixed-configuration submission outcome; inspect without retry.');
    if (!exercise.ok || !final.ok || differences.length) throw Error('Arithmetic repair fails public artifact checks; no automatic retry.');
    save('repair-checkpoint', { topic: repairTopic, publicArtifactChecks: 'passed', actualRunIds: repairRunIds, combinedFormalStatus: 'blocked-by-old-B-configuration', callsBeforeSubmission: callsBefore, callsAfterSubmission: ledger.count(), overallAcceptanceComplete: false, secondTopicRepairAuthorized: false });
    repairCheckpointComplete = true; ledger.close();
  } else {
  expected = null; dispatchFrozen = true; await tab(page, '作品与交付'); const before = ledger.count();
  await page.getByRole('button', { name: '交付评测：确认 A / B 实际材料' }).click();
  const formalResponsePromise = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/v1/submissions', { timeout: 120000 });
  await page.getByRole('dialog', { name: '确认实际 A / B 交付' }).getByRole('button', { name: '确认交付已有两份作品' }).click();
  const formalResponse = await formalResponsePromise, formalBody: unknown = await formalResponse.json(); save('actual-formal-response', { status: formalResponse.status(), body: formalBody });
  if (!formalResponse.ok()) throw Error('Formal submission HTTP rejection; no automatic retry.');
  const formal = SessionSubmissionResponseSchema.parse(formalBody);
  if (repairTopic === 'conditionals') { expect(formal.snapshot.configurationFingerprint).toBe(repairReview!.configurationFingerprint); expect(formal.snapshot.arithmetic.exerciseRunId).toBe('run-90f91e8b-e443-499a-ab2e-4937de705067'); expect(formal.snapshot.arithmetic.finalRunId).toBe('run-50398047-0230-4dce-974e-8eae7953bf20'); }
  if (formal.report.status !== 'passed') throw Error('Actual formal report is ' + formal.report.status + '; preserve result without retry.');
  await expect(page.getByRole('heading', { name: '两份作品通过', exact: true })).toBeVisible({ timeout: 180000 }); expect(ledger.count()).toBe(before);
  await saveState('formal-delivery'); save('manual-windows', manualWindows); const completion = CompletionSnapshotSchema.parse((await stored(page, 'completionSnapshots')).find(value => (value as { levelId: string }).levelId === 'session-control')); save('completion', completion);
  expect(completion.evaluationSnapshot.sessionSubmission?.bindings.find(binding => binding.kind === 'model')).toEqual(originalModel);
  const sizing = measureActualSubmission(completion); save('context-sizing', { ...sizing, transportSizes, manualWindows, browserStorageEstimate: await page.evaluate(() => navigator.storage.estimate()) });
  for (const width of [1440, 420, 390]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: resolve(out, `formal-delivery-${width}.png`), fullPage: true }); }
  await page.reload(); await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible();
  expect((await stored(page, 'completionSnapshots')).some(value => (value as { snapshotId: string }).snapshotId === completion.snapshotId)).toBe(true); expect(ledger.count()).toBe(before);
  save('persistence-proof', { snapshotId: completion.snapshotId, browserReloadRetained: true, callsBeforeSubmission: before, callsAfterSubmissionAndReload: ledger.count() });
  ledger.success({ snapshotId: completion.snapshotId, callsBeforeSubmission: before, callsAfterSubmission: ledger.count(), candidate }); success = true; ledger.close();
  copyLedger();
  }
} catch (error) { dispatchFrozen = true; let settlementError: string | null = null; await settleFailure().catch(cause => { settlementError = cause instanceof Error ? cause.message : String(cause); }); await saveState('interrupted-evidence').catch(() => undefined); save('failure', { message: error instanceof Error ? error.message : String(error), candidate, permits: ledger.count(), gateFailure, manualWindows, settlementError, unknownPermitsRetained: true }); process.exitCode = 1;
} finally { copyLedger(); await browser.close(); await app.close(); if (success) console.log('Real A/B acceptance passed; stopped immediately.'); else if (repairCheckpointComplete) console.log('Arithmetic repair checkpoint preserved; second-topic repair not authorized and overall gate remains incomplete.'); else console.log('Acceptance incomplete. Lock and every permit retained; Manager review required before any further dispatch.'); }
