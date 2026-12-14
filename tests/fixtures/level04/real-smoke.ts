import { mkdirSync, readFileSync, writeFileSync, existsSync, renameSync, openSync, closeSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chromium, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { CompletionSnapshotSchema, StartRunRequestSchema, RunResponseSchema, EvaluationResponseSchema, LevelManifestSchema, ModelRequestSchema, ObservationResponseSchema, ContentRefSchema, ContentResponseSchema, ToolResultSchema, WebpageResultSchema, projectToolResult } from '@agent-learning/contracts';
import type { RunReport } from '@agent-learning/contracts';
import type { LoopAttempt } from '../../../apps/web/src/levels/loop-state';
import { buildLoopSavedMessages, buildLoopLevel, buildLoopRules, BUILD_LOOP_PROMPTS, BUILD_LOOP_URLS } from '../../../packages/levels/src';
import { importCompletedLoop } from '../../../apps/web/src/levels/loop-state';
import { compile } from '../../../packages/authoring/src';
import { createCapabilityRegistry } from '../../../packages/capabilities/src';
import { createProductionApplication } from '../../../apps/server/src/production';

// Manual, single-process acceptance runner. Never wraps an adapter or supplies evidence.
const enabled = process.argv.includes('--enable-real');
const fixture = process.argv.includes('--fixture');
const injectFailure = process.argv.includes('--fixture-observer-failure');
const recoverableFixture = process.argv.includes('--fixture-recoverable-tool');
const recovery = process.argv.includes('--recover-report-read-failure');
const resume = process.argv.includes('--resume-final');
if (fixture && enabled || (injectFailure || recoverableFixture) && !fixture) throw new Error('Fixture and real modes must remain isolated.');
if (!enabled && !fixture) { console.log('Real calls disabled. Explicit --enable-real is required.'); process.exit(0); }
const out = resolve(`docs/work-products/level-04-build-loop/g01/${fixture ? `runner-fixture-${injectFailure ? 'failure' : recoverableFixture ? 'recoverable' : 'success'}-${Date.now()}` : 'real'}`);
console.log(`Evidence directory: ${out}`);
mkdirSync(out, { recursive: true });
const ledgerPath = resolve(out, 'budget-ledger.json');
type Entry = { requestId: string; testedCommit: string; round: number; reserved: number; at: string; state: 'uncertain' | 'reported'; permanentlyConsumedUnknown?: boolean; recoveryDecision?: string; runId?: string; actualSent?: number; usage?: unknown };
type Ledger = { maximum: 14; maximumFinalAttempts: 2; success: boolean; credentialReads: number; entries: Entry[] };
const ledger: Ledger = existsSync(ledgerPath) ? JSON.parse(readFileSync(ledgerPath, 'utf8')) : { maximum: 14, maximumFinalAttempts: 2, success: false, credentialReads: 0, entries: [] };
const testedCommit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim();
if (recovery) {
  const old = ledger.entries[0];
  if (fixture || ledger.entries.length !== 1 || old?.requestId !== '46029e56-c165-4c47-8533-b75c5afb4875' || old.state !== 'uncertain' || old.reserved !== 1 || old.permanentlyConsumedUnknown) throw new Error('Recovery applies only to the fixed documented failure.');
  old.permanentlyConsumedUnknown = true;
  old.recoveryDecision = 'Manager 2026-09-30: permanently consume the uncertain 1 within the original total 14; one explicit repaired teaching restart, no automatic retry. Actual sent and usage remain unknown.';
}
if (ledger.success || ledger.entries.some(e => e.state === 'uncertain' && !e.permanentlyConsumedUnknown)) throw new Error('Success or unresolved reservation exists; no new dispatch.');
if (!resume && !recovery && ledger.entries.length) throw new Error('Previous calls exist; teaching cannot be repeated.');
const selectedLimit = resume ? Math.min(6, 14 - ledger.entries.reduce((n, e) => n + e.reserved, 0)) : 6;
if (selectedLimit < 2) throw new Error('No permitted final budget remains.');
if (resume && !existsSync(resolve(out, 'browser-state.json'))) throw new Error('No saved browser state to resume.');
const lockPath = resolve(out, 'active.lock');
const lock = openSync(lockPath, 'wx'); // Deliberately retained after crash; requires diagnosis before reuse.
closeSync(lock);
let secret = '';
function save(name: string, value: unknown) {
  const text = JSON.stringify(value, null, 2);
  if (secret && text.includes(secret)) throw new Error('Privacy guard rejected evidence.');
  writeFileSync(resolve(out, name), text);
}
function persist() { save('budget-ledger.next.json', ledger); renameSync(resolve(out, 'budget-ledger.next.json'), ledgerPath); }
if (recovery) persist();
const original = JSON.parse(readFileSync('docs/work-products/v0.1-local-first-three/R01/corrected-real-path.json', 'utf8'));
const snapshot = CompletionSnapshotSchema.parse(original.finalState.completionSnapshots.find((s: { levelId: string }) => s.levelId === 'call-tools'));
const hash = createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
if (hash !== '9e186164116b06995c19376d36f6adb17a7706eae0c7e7af1c9034db126b68de') throw new Error('Actual source snapshot changed.');
const model = snapshot.evaluationSnapshot.solution.bindings.find(b => b.kind === 'model');
if (model?.kind !== 'model' || model.endpoint !== 'https://api.deepseek.com' || model.model !== 'deepseek-v4-flash' || JSON.stringify(model.options) !== '{}') throw new Error('Actual source binding changed.');
const origin = fixture ? 'http://127.0.0.1:30884' : 'http://127.0.0.1:30885';
const fixtureHost = fixture ? await (await import('./application')).level04Fixture(undefined, { webRoot: resolve('dist/web'), chooseStep: messages => {
  if (recoverableFixture && messages.at(-1)?.role === 'tool' && messages.at(-1)?.content?.includes('"error"')) return { urls: Object.values(BUILD_LOOP_URLS) };
  if (messages.at(-1)?.role === 'tool') return {};
  if (messages.at(-1)?.content === BUILD_LOOP_PROMPTS[2]) return { text: '整除得到商5，余数2。' };
  if (recoverableFixture && messages.some(m => m.content?.includes(BUILD_LOOP_URLS.conditionals))) return { urls: ['https://docs.python.org/missing'] };
  return { urls: messages.some(m => m.content?.includes(BUILD_LOOP_URLS.conditionals)) ? Object.values(BUILD_LOOP_URLS) : [BUILD_LOOP_URLS.arithmetic] };
} }) : undefined;
const { app } = fixtureHost ?? await createProductionApplication({ origins: [origin], webRoot: resolve('dist/web') });
await app.listen({ host: '127.0.0.1', port: fixture ? 30884 : 30885 });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, ...(resume ? { storageState: resolve(out, 'browser-state.json') } : {}) });
const page = await context.newPage();
page.setDefaultTimeout(20000);
const errors: string[] = [];
page.on('pageerror', e => errors.push(e.message));
let gateError = '';
let bindingForwarded = false;
await page.route('**/api/v1/**', async route => {
  const request = route.request(), path = new URL(request.url()).pathname;
  if (request.method() !== 'POST' || path === '/api/v1/sessions' || path === '/api/v1/compile' || path.endsWith('/cancel')) return route.continue();
  try {
    if (path === '/api/v1/credentials' && !bindingForwarded && secret) {
      const body = request.postDataJSON();
      if (body.bindingId !== model.bindingId || body.endpoint !== model.endpoint || body.secret !== 'LOCAL-ACCEPTANCE-PLACEHOLDER') throw new Error('Unexpected credential request.');
      bindingForwarded = true;
      const response = await page.request.post(`${origin}${path}`, { headers: { origin }, data: { ...body, secret } });
      return route.fulfill({ response }); // Genuine production reply, containing only binding status.
    }
    if (!['/api/v1/runs', '/api/v1/evaluations'].includes(path)) throw new Error('Unapproved browser mutation blocked.');
    const body = StartRunRequestSchema.parse(request.postDataJSON()), round = Number(body.input.task.round);
    if (body.levelId !== 'build-loop' || ![1, 2, 3].includes(round) || body.purpose !== (round === 3 ? 'evaluation' : 'teaching') || path !== (round === 3 ? '/api/v1/evaluations' : '/api/v1/runs')) throw new Error('Unexpected paid entry.');
    const binding = body.solution.bindings.find(b => b.kind === 'model');
    if (JSON.stringify(binding) !== JSON.stringify(model)) throw new Error('Actual source model binding changed.');
    if (ledger.success || ledger.entries.some(e => e.state === 'uncertain' && !e.permanentlyConsumedUnknown)) throw new Error('Previous dispatch not reconciled.');
    const reserved = round === 3 ? selectedLimit : 1;
    if (Number(body.input.task.maxModelCalls) !== selectedLimit) throw new Error('Public selected limit differs from reserved profile.');
    if (round !== 3 && ledger.entries.some(e => e.round === round && !e.permanentlyConsumedUnknown)) throw new Error('Teaching cannot retry.');
    if (round === 3 && ledger.entries.filter(e => e.round === 3).length >= 2) throw new Error('Final attempts exhausted.');
    if (ledger.entries.reduce((n, e) => n + e.reserved, 0) + reserved > 14) throw new Error('Total reservation exhausted.');
    ledger.entries.push({ requestId: body.requestId, testedCommit, round, reserved, at: new Date().toISOString(), state: 'uncertain' });
    persist(); // MUST succeed before allowing the genuine production request.
    save(`start-${ledger.entries.length}.json`, body);
    console.log(`Reserved round ${round}: ${reserved}; total reserved ${ledger.entries.reduce((n, e) => n + e.reserved, 0)}/14.`);
    await route.continue();
  } catch (error) { gateError = error instanceof Error ? error.message : 'Guard failed'; await route.abort(); }
});
async function stored(table: string) {
  return page.evaluate(async name => {
    const db = await new Promise<IDBDatabase>((ok, fail) => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
    const values = await new Promise<unknown[]>((ok, fail) => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); }); db.close(); return values;
  }, table);
}
async function wire(from: string, to: string, keyboard = false) {
  const panel = page.locator('#module-panel'), source = panel.getByRole('button', { name: from, exact: true }), target = panel.getByRole('button', { name: to, exact: true });
  if (keyboard) { await source.focus(); await page.keyboard.press('Enter'); } else await source.click();
  await expect(source).toHaveAttribute('aria-pressed', 'true');
  if (keyboard) { await target.focus(); await page.keyboard.press('Space'); } else await target.click();
  await expect(source).toHaveAttribute('aria-pressed', 'false');
}
async function shot(name: string) { await page.screenshot({ path: resolve(out, name + '.png'), fullPage: true }); }
async function getJson(path: string) {
  const response = await page.request.get(`${origin}/api/v1${path}`, { headers: { origin } });
  const body: unknown = await response.json();
  if (!response.ok()) { save('api-read-error.json', { path, status: response.status(), body }); throw new Error(`Read ${path} failed HTTP ${response.status()}.`); }
  return body;
}
async function actualToolResults(runId: string) {
  const response = await page.request.get(`${origin}/api/v1/runs/${runId}/events?afterSeq=0`, { headers: { origin } });
  if (!response.ok()) throw new Error(`Existing event read failed HTTP ${response.status()}.`);
  const frames = (await response.text()).split('\n\n').filter(frame => frame.includes('data: ')).map(frame => ObservationResponseSchema.parse(JSON.parse(frame.split('data: ')[1]!)));
  save('final-event-observations.json', frames);
  const results = [];
  for (const event of frames.flatMap(f => f.observation.events).filter(e => e.type === 'node.completed' && e.nodeId === 'execute')) {
    if (event.runId !== runId) throw new Error('Tool event run mismatch.');
    let payload = event.payload as Record<string, unknown>;
    const ref = ContentRefSchema.safeParse(payload.contentRef);
    if (ref.success) {
      const content = ContentResponseSchema.parse(await getJson(`/content/${ref.data.contentId}?runId=${runId}`));
      const bytes = Buffer.from(JSON.stringify(content.content));
      if (content.runId !== runId || content.contentRef.contentId !== ref.data.contentId || bytes.length !== ref.data.byteLength || createHash('sha256').update(bytes).digest('hex') !== ref.data.digest) throw new Error('Tool event content identity mismatch.');
      payload = content.content as Record<string, unknown>;
    }
    results.push(...ToolResultSchema.array().parse((payload.outputs as Record<string, unknown>)?.results));
  }
  save('actual-tool-results.json', results);
  return results;
}
type ActiveStart = { round: number; handle: { runId?: string; evaluationId?: string }; index: number };
let activeStart: ActiveStart | undefined;
async function saveStores(label: string) {
  save(label, { attempts: await stored('loopAttempts'), snapshots: await stored('completionSnapshots'), conversations: await stored('conversationRevisions'), heads: await stored('conversationHeads'), events: await stored('events') });
  const browserState = await context.storageState({ indexedDB: true });
  save('browser-state.json', { ...browserState, cookies: [] });
}
async function settle(start: ActiveStart): Promise<RunReport> {
  const { round, handle, index } = start;
  const entry = ledger.entries[index - 1]!;
  let report: RunReport | undefined;
  for (let i = 0; i < 660; i++) {
    if (round === 3) {
      const result = EvaluationResponseSchema.parse(await getJson(`/evaluations/${handle.evaluationId}`)).report;
      const runId = result.slots.flatMap(s => s.attempts).at(-1)?.runId;
      if (runId) report = RunResponseSchema.parse(await getJson(`/runs/${runId}`)).report;
      if (['completed', 'incomplete'].includes(result.status)) { ledger.success = result.conclusion === 'passed'; persist(); save(`evaluation-${index}.json`, result); break; }
    } else {
      report = RunResponseSchema.parse(await getJson(`/runs/${handle.runId}`)).report;
      if (!['queued', 'running'].includes(report.status)) break;
    }
    await new Promise(ok => setTimeout(ok, 500));
  }
  if (!report || ['queued', 'running'].includes(report.status)) throw new Error('Timed out; reservation remains uncertain.');
  Object.assign(entry, { state: 'reported', runId: report.runId, actualSent: report.calls.filter(c => c.kind === 'model' && c.status !== 'rejected').length, usage: report.usage ?? 'unknown' }); persist();
  console.log(`Round ${round} terminal ${report.status}: actual model requests ${entry.actualSent}; reserved ${entry.reserved}; passed ${ledger.success}.`);
  save(`report-${index}.json`, report);
  const contents = [];
  for (const call of report.calls) for (const ref of [call.requestRef, call.resultRef]) if (ref) contents.push(await getJson(`/content/${ref.contentId}?runId=${report.runId}`));
  save(`contents-${index}.json`, contents);
  return report;
}
async function run(round: number) {
  const url = round === 3 ? '/api/v1/evaluations' : '/api/v1/runs';
  const responsePromise = page.waitForResponse(r => new URL(r.url()).pathname === url && r.request().method() === 'POST', { timeout: 30000 });
  await page.getByRole('button', { name: round === 3 ? '运行第 3 轮并评测' : `运行第 ${round} 轮`, exact: true }).click();
  const response = await responsePromise;
  const body = await response.json(); save(`start-response-${ledger.entries.length}.json`, { status: response.status(), body });
  if (!response.ok()) throw new Error(`Start failed HTTP ${response.status()}; reservation remains.`);
  activeStart = { round, handle: body.handle, index: ledger.entries.length };
  save(`active-start-${ledger.entries.length}.json`, activeStart);
  if (injectFailure) throw new Error('FIXTURE_ONLY_OBSERVER_EXCEPTION_AFTER_START');
  const report = await settle(activeStart);
  const entry = ledger.entries[activeStart.index - 1]!;
  if (report.calls.some(c => c.origin !== (fixture ? 'test' : 'real'))) throw new Error('Call origin mismatch.');
  if (entry.actualSent! > entry.reserved) throw new Error('Budget invariant failed.');
  await expect(page.getByRole('button', { name: '停止运行', exact: true })).toHaveCount(0, { timeout: 20000 });
  const attempts = await stored('loopAttempts') as LoopAttempt[];
  const current = attempts.find(a => a.runId === report.runId);
  if (!current?.evidence || current.error) throw new Error('UI did not save complete authenticated evidence.');
  if (current.evidence.calls.filter(c => c.record.kind === 'model').some(c => ModelRequestSchema.parse(c.request).maxOutputTokens !== 2048)) throw new Error('Actual output token limit differs.');
  if (JSON.stringify(current.before.draft.solution.bindings.find(b => b.kind === 'model')) !== JSON.stringify(model)) throw new Error('Persisted model binding changed.');
  if (round === 2) {
    const first = attempts.find(a => a.before.conversation.teachingRound === 1);
    const saved = first?.report && buildLoopSavedMessages(first.report.outputs.result);
    const request = current.evidence.calls.find(c => c.record.kind === 'model')?.request as { messages?: unknown[] } | undefined;
    if (!saved || JSON.stringify(current.before.conversation.history) !== JSON.stringify(saved) || JSON.stringify(request?.messages?.slice(0, -1)) !== JSON.stringify(saved)) throw new Error('Actual second request differs from first saved assistant/tool group.');
    save('round1-to-round2-proof.json', { firstRunId: first?.runId, secondRunId: report.runId, exactHistoryAndActualMessages: true, messageGroup: saved });
  }
  if (round === 3 && (current.before.conversation.history.length || current.before.conversation.sourceRunIds.length)) throw new Error('Final task inherited old history.');
  await saveStores(`stores-${ledger.entries.length}.json`);
  await page.getByRole('tab', { name: '实际消息与结果' }).click(); await shot(`round${round}-actual`);
  if (round === 2) {
    const requestDetails = page.getByLabel('本次实际消息证据').locator('details').filter({ has: page.getByText('实际发送请求（完整）', { exact: true }) }).first();
    await requestDetails.locator('summary').click();
    const scroll = await requestDetails.locator('pre').evaluate(el => { el.scrollTop = el.scrollHeight; return { height: el.clientHeight, scrollHeight: el.scrollHeight, scrolled: el.scrollTop }; });
    if (scroll.scrolled <= 0) throw new Error('Long actual request is not scrollable.');
    save('long-message-scroll.json', scroll); await shot('round2-full-actual-tool-messages'); await requestDetails.locator('summary').click();
  }
  if (report.status !== 'completed' || round === 3 && !ledger.success) throw new Error(`Round ${round} did not pass; no automatic retry.`);
  activeStart = undefined;
}
async function openFourth(p: Page) { await p.getByRole('button', { name: '打开目录' }).click(); await p.getByRole('button', { name: /04.*构建循环/ }).click(); await p.getByRole('button', { name: /工具循环 第/ }).click(); }
try {
  await page.goto(origin); await page.getByRole('button', { name: '建立新会话' }).click();
  await expect(page.getByRole('button', { name: '打开目录' })).toBeEnabled();
  if (!resume) {
    await page.evaluate(async sourceJson => {
      const source = JSON.parse(sourceJson);
      const db = await new Promise<IDBDatabase>(ok => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => ok(r.result); });
      const tx = db.transaction(['completionSnapshots', 'progress'], 'readwrite'); tx.objectStore('completionSnapshots').put(source); tx.objectStore('progress').put({ levelId: 'call-tools', completedSnapshotIds: [source.snapshotId], acceptedEvaluationIds: [source.evaluationId], unlockedCapabilities: source.rewards, updatedAt: source.createdAt });
      await new Promise<void>((ok, fail) => { tx.oncomplete = () => ok(); tx.onerror = () => fail(tx.error); }); db.close();
    }, JSON.stringify(snapshot)); await page.reload();
  }
  await openFourth(page);
  if (!resume) await page.getByRole('button', { name: '直接动手' }).click();
  await page.getByRole('button', { name: '查看教学', exact: true }).click(); await shot('on-demand-help'); await page.getByRole('button', { name: '返回接线', exact: true }).click();
  await page.getByRole('button', { name: '收起日志', exact: true }).click(); await page.getByRole('button', { name: '展开日志', exact: true }).click();
  await page.getByRole('tab', { name: '配置与限制' }).click();
  await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue(model.model);
  await page.getByLabel('本次模型调用上限', { exact: true }).selectOption(String(selectedLimit));
  await expect(page.getByLabel('本次模型调用上限', { exact: true })).toHaveValue(String(selectedLimit));
  await expect.poll(async () => {
    const drafts = await stored('drafts') as { levelId: string; editorState: { fieldValues: Record<string, unknown> } }[];
    return drafts.find(d => d.levelId === 'build-loop')?.editorState.fieldValues.loopMaxModelCalls;
  }).toBe(selectedLimit);
  await getJson('/session'); await getJson('/courses/1.1.0');
  save('read-preflight.json', { sameOriginSessionAndCourseReads: true, performedBeforeCredentialRead: true, fixture, testedCommit });
  if (fixture) secret = 'fixture-no-real-key';
  else {
    ledger.credentialReads++; persist();
    try { const raw = readFileSync('C:/Users/23985/Documents/ChatGPT/从零开始的agent学习/api_key_fortest.txt', 'utf8').trim(); secret = /^sk-[A-Za-z0-9_-]+$/.test(raw) ? raw : JSON.parse(raw).connections.find((c: { endpoint: string }) => c.endpoint === model.endpoint)?.secret; } catch { throw new Error('Explicit credential source invalid.'); }
  }
  if (!secret) throw new Error('Explicit credential unavailable.');
  await page.getByLabel('API key model').fill('LOCAL-ACCEPTANCE-PLACEHOLDER');
  await page.getByRole('button', { name: '绑定当前会话', exact: true }).click();
  await expect(page.getByText('后端会话已绑定。', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: '连接执行图' }).click();
  if (!resume) {
    await shot('round1-initial');
    await wire('messages output messages', 'append input messages'); await wire('call output response', 'append input response'); await wire('execute output results', 'append input results', true);
    const append = page.locator('#module-panel [data-node-id="append"]');
    await append.locator('summary').click();
    await page.getByRole('button', { name: '断开 append.results', exact: true }).focus(); await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: '运行第 1 轮', exact: true })).toBeDisabled(); await shot('round1-disconnected-diagnostic');
    await wire('execute output results', 'append input results', true);
    await run(1); await page.getByRole('button', { name: '保存本轮并进入第 2 轮' }).click(); await page.getByRole('tab', { name: '连接执行图' }).click(); await shot('round2-initial');
    await wire('messages.resume output messages', 'continue input messages', true); await run(2);
    await page.getByRole('button', { name: '保存本轮并进入第 3 轮' }).click(); await page.getByRole('tab', { name: '连接执行图' }).click(); await shot('round3-initial');
    await wire('requests output requests', 'has-requests input value'); await wire('append output messages', 'save-history input value');
    await page.getByRole('button', { name: /循环消息状态/ }).click(); await page.getByRole('button', { name: 'continue input messages', exact: true }).click();
    await page.getByLabel('has-requests 分支条件').selectOption('tools');
    for (const [from, to] of [['requests', 'has-requests'], ['append', 'save-history'], ['save-history', 'continue']]) await wire(`${from} exit next`, `${to} entry enter`);
    await wire('has-requests exit true', 'execute entry enter'); await wire('has-requests exit false', 'finish entry enter', true);
  }
  await shot('round3-connected'); await run(3);
  await expect(page.getByRole('region', { name: '通关奖励' })).toBeVisible();
  const completions = (await stored('completionSnapshots')).map(s => CompletionSnapshotSchema.parse(s));
  const completion = completions.find(s => s.levelId === 'build-loop');
  if (!completion || createHash('sha256').update(JSON.stringify(completions.find(s => s.levelId === 'call-tools'))).digest('hex') !== hash) throw new Error('Actual completion missing or source mutated.');
  const finalAttempt = (await stored('loopAttempts') as LoopAttempt[]).find(a => a.evaluationId === completion.evaluationId);
  if (!finalAttempt?.evidence || JSON.stringify(completion.evaluationSnapshot.solution) !== JSON.stringify(finalAttempt.before.draft.solution)) throw new Error('Completion is not the actual passed graph.');
  for (const trusted of finalAttempt.evidence.pages) await expect(page.getByLabel('知识卡')).toContainText(trusted.title);
  if (finalAttempt.evidence.pages.length < 2) throw new Error('Missing actual trusted pages.');
  const transmittedTools = finalAttempt.evidence.calls.filter(c => c.record.kind === 'model').flatMap(c => ModelRequestSchema.parse(c.request).messages.filter(m => m.role === 'tool'));
  const originalResults = await actualToolResults(finalAttempt.runId!);
  const successfulSources = new Set<string>();
  let preservedErrors = 0;
  for (const message of transmittedTools) {
    if (message.role !== 'tool') throw new Error('Expected tool message.');
    const actual = originalResults.find(result => result.tool_call_id === message.tool_call_id && projectToolResult(result) === message.content);
    if (!actual) throw new Error('Transmitted tool message differs from the original result/ID.');
    if (actual.status === 'error') { preservedErrors++; continue; }
    const content = JSON.parse(message.content!);
    const trusted = WebpageResultSchema.parse(actual.value);
    if (!trusted || Object.keys(content).sort().join(',') !== 'sourceUrl,textContent,title' || content.textContent !== trusted.textContent || content.title !== trusted.title) throw new Error('Tool wire projection is incomplete or contains repeated blocks.');
    successfulSources.add(content.sourceUrl);
  }
  if (successfulSources.size !== 2 || [...successfulSources].some(url => !finalAttempt.evidence!.pages.some(p => p.finalUrl === url && Object.values(BUILD_LOOP_URLS).some(target => target === p.requestedUrl)))) throw new Error('Final requests did not contain both complete target-page tool results.');
  const receiver = LevelManifestSchema.parse({ ...buildLoopLevel, id: 'test-receiver', authoring: { ...buildLoopLevel.authoring, rules: { ...buildLoopRules(3, 2), editableSlots: [] } }, starter: { template: completion.evaluationSnapshot.solution, imports: [] } });
  const imported = importCompletedLoop(completion, receiver);
  const compiled = compile(imported.draft.solution, receiver.authoring.rules, createCapabilityRegistry());
  if (!compiled.ok || imported.conversation.history.length || imported.conversation.sourceRunIds.length || JSON.stringify(imported.draft.solution.bindings) !== JSON.stringify(completion.evaluationSnapshot.bindings)) throw new Error('Actual reward inheritance failed.');
  save('actual-reward-inheritance.json', { sourceSnapshotId: completion.snapshotId, targetIsTestOnlyNotRegistered: true, targetMaxModelCalls: 2, compilePassed: true, imported });
  save('completion-proof.json', { completion, sourceUnchanged: true, finalHistoryEmpty: true, trustedPages: finalAttempt.evidence.pages, matchingActualGraph: true, transmittedToolMessages: transmittedTools.length, successfulToolMessagesUseCompleteThreeFields: true, preservedOriginalErrorMessages: preservedErrors, successfulSources: [...successfulSources] });
  await page.getByText('展开实际通过的工具循环与限制', { exact: true }).click(); await shot('real-reward-expanded');
  for (const width of [1440, 420, 390]) { await page.setViewportSize({ width, height: 1000 }); await page.getByLabel('知识卡').scrollIntoViewIfNeeded(); await page.screenshot({ path: resolve(out, `real-cards-${width}.png`) }); }
  save('summary.json', { testedCommit, evidenceOrigin: fixture ? 'test' : 'real', externalModelCalls: fixture ? 0 : 'see ledger: known actual plus permanently unknown consumed reservation', node: process.version, browser: browser.version(), sourceSnapshotHash: hash, model, ledger, errors, credentialBridge: 'The UI received a non-secret placeholder; Node bound the credential into the same application session and forwarded the genuine binding response. No run/evaluation/content response was substituted.', billing: 'Request-count authorization only; no monetary cap or estimated invoice.', finishedAt: new Date().toISOString() });
  console.log(`${fixture ? 'Fixture' : 'Real'} three-round UI acceptance passed; further model requests are locked.`);
} catch (error) {
  let recoveryReadError = '';
  try {
    if (activeStart) {
      await settle(activeStart); // Observe only the existing reserved run; never click start again.
      await expect(page.getByRole('button', { name: '停止运行', exact: true })).toHaveCount(0, { timeout: 20000 });
    }
  } catch (readError) { recoveryReadError = readError instanceof Error ? readError.message : 'Existing-run collection failed'; }
  await saveStores('exception-stores.json').catch(() => { recoveryReadError += '; browser-store collection failed'; });
  save('exception-collection.json', { fixture, activeStart, recoveryReadError, ledger, existingRunOnly: true, startedAgain: false });
  save('failure.json', { message: secret && error instanceof Error ? error.message.replaceAll(secret, '[redacted]') : error instanceof Error ? error.message : 'Acceptance failed', gateError, ledger, errors });
  await shot('failure').catch(() => {});
  const expectedFixtureFailure = injectFailure && error instanceof Error && error.message === 'FIXTURE_ONLY_OBSERVER_EXCEPTION_AFTER_START' && !recoveryReadError && ledger.entries.length === 1 && ledger.entries[0]?.state === 'reported' && ledger.entries[0]?.actualSent === 1;
  console.error(expectedFixtureFailure ? 'Injected fixture exception: original run/report/content/stores preserved; no repeat dispatch.' : 'Acceptance stopped; inspect redacted failure.json. No retry performed.');
  process.exitCode = expectedFixtureFailure ? 0 : 1;
} finally {
  if (fixtureHost) save('fixture-dispatch-counts.json', { evidenceOrigin: 'test', externalModelCalls: 0, modelRequests: fixtureHost.modelRequests.length, toolRequests: fixtureHost.toolRequests.length });
  secret = ''; await context.close(); await browser.close(); await app.close();
  const { unlinkSync } = await import('node:fs'); unlinkSync(lockPath);
}
