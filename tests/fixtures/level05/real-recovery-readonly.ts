import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { AgentSessionReadResponseSchema, SessionCompilationResponseSchema } from '@agent-learning/contracts';
import { sessionRoundInput } from '../../../packages/levels/src';
import { chromium, expect } from '@playwright/test';
import { createProductionApplication } from '../../../apps/server/src/production';
import { REAL_LEDGER_PATH } from './real-ledger';
import { restoreActualState } from './real-state-restore';
import { stored, draft, select } from './real-browser';

// This entry never reads credentials, opens the budget writer, unlocks or starts Runs.
// Additional R4 A dispatch requires a separately reviewed explicit exception.
const archiveFixed = process.argv.includes('--archive-fixed');
const diagnostic = process.argv.includes('--conditionals-repair-diagnostic');
const conditionalsRepair = diagnostic || process.argv.includes('--conditionals-repair');
const topicRepair = conditionalsRepair || process.argv.includes('--topic-repair');
const commandCode = process.argv.includes('--commandcode'), afterPreflight = process.argv.includes('--after-preflight');
const origin = 'http://127.0.0.1:30925', out = resolve(`docs/work-products/level-05-session-control/g01/${diagnostic ? 'real-conditionals-restore-diagnostic' : conditionalsRepair ? archiveFixed ? 'real-conditionals-repair-readonly-fixed' : 'real-conditionals-repair-readonly' : topicRepair ? 'real-topic-repair-readonly' : commandCode ? 'real-commandcode-readonly' : afterPreflight ? 'real-recovery-after-preflight-readonly' : 'real-recovery-readonly-settled'}`);
const lockBefore = readFileSync(REAL_LEDGER_PATH + '.lock');
const ledgerBefore = readFileSync(REAL_LEDGER_PATH); const ledgerHash = createHash('sha256').update(ledgerBefore).digest('hex');
const prior = JSON.parse(gunzipSync(readFileSync(`docs/work-products/level-05-session-control/g01/${conditionalsRepair ? 'real-commandcode-repair-arithmetic' : topicRepair ? 'real-commandcode' : commandCode ? 'real-resumed-after-preflight' : afterPreflight ? 'real-resumed' : 'real'}/browser-state.json.gz`)).toString());
let validatorAttempts = 0, blockedStarts = 0;
const { app } = await createProductionApplication({ origins: [origin], webRoot: resolve('dist/web'), agentSessionUserDataDirectory: resolve('test-results/g01-real-authentication'), sessionModelContextValidator: () => { validatorAttempts++; throw Error('READONLY_RECOVERY_DISPATCH_FROZEN'); } });
await app.listen({ host: '127.0.0.1', port: 30925 }); const browser = await chromium.launch({ channel: 'msedge', headless: true });
const restored = topicRepair ? await restoreActualState(browser, prior) : null;
const context = restored?.context ?? await browser.newContext({ storageState: prior, viewport: { width: 1440, height: 1000 } });
if (restored) { mkdirSync(out, { recursive: true }); writeFileSync(resolve(out, 'complete-import-proof.json'), JSON.stringify({ inputSha256: createHash('sha256').update(JSON.stringify(prior)).digest('hex'), checks: restored.checks, fullBackupSha256: restored.actualStateSha256, allRowsPreserved: true }, null, 2)); }
const page = await context.newPage();
const failures: unknown[] = [], captures: Promise<void>[] = [];
page.on('response', response => { if (response.url().startsWith(origin + '/api/v1/') && response.status() >= 400) captures.push((async () => { const request = response.request(), body = request.postDataJSON(); failures.push({ path: new URL(response.url()).pathname, status: response.status(), method: request.method(), requestFields: body ? Object.keys(body) : [], requestBytes: request.postDataBuffer()?.length ?? 0, response: await response.json().catch(() => null) }); })()); });
await context.route('**/api/v1/**', async route => {
  const path = new URL(route.request().url()).pathname;
  if (topicRepair && path === '/api/v1/credentials' && route.request().postDataJSON()?.secret === 'NONSECRET-READONLY-PREFLIGHT-PLACEHOLDER') { await route.continue(); return; }
  if (route.request().method() === 'POST' && (/\/agent-sessions\/[^/]+\/runs$/.test(path) || ['/api/v1/runs', '/api/v1/evaluations', '/api/v1/credentials'].includes(path))) { blockedStarts++; await route.abort(); return; }
  await route.continue();
});
try {
  await page.goto(origin); await page.getByRole('button', { name: '建立新会话', exact: true }).click(); await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible();
  await page.getByRole('tab', { name: 'Session 会话', exact: true }).click();
  await page.getByRole('button', { name: '恢复连接与已保存会话', exact: true }).click();
  await expect(page.getByRole('button', { name: '恢复连接与已保存会话', exact: true })).toBeEnabled({ timeout: 60000 });
  await expect(page.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 60000 });
  await expect(page.getByRole('button', { name: '新建会话', exact: true })).toBeEnabled();
  await Promise.all(captures);
  if (diagnostic) { mkdirSync(out, { recursive: true }); writeFileSync(resolve(out, 'http-failures.json'), JSON.stringify(failures, null, 2)); await page.screenshot({ path: resolve(out, 'restore-failure.png'), fullPage: true }); }
  const restoreFailures = () => failures.filter(value => (value as { method: string; path: string }).method === 'POST' && (value as { path: string }).path.includes('/archive'));
  expect(restoreFailures(), 'Actual archive restore HTTP must succeed').toEqual([]);
  const backendProof = [];
  for (const session of await stored(page, 'agentSessions') as { name: string; agentSessionId: string; workspaceId: string }[]) {
    await select(page, session.name);
    let verified: ReturnType<typeof AgentSessionReadResponseSchema.parse> | undefined;
    await expect.poll(async () => { await Promise.all(captures); if (restoreFailures().length) throw Error('Actual archive restore HTTP failed'); const response = await page.request.get(origin + '/api/v1/agent-sessions/' + encodeURIComponent(session.agentSessionId) + '?workspaceId=' + encodeURIComponent(session.workspaceId), { headers: { origin } }); if (!response.ok()) return false; verified = AgentSessionReadResponseSchema.parse(await response.json()); return true; }, { timeout: 60000 }).toBe(true);
    expect(verified!.archive.history.unverifiableGroupIds).toEqual([]); backendProof.push({ agentSessionId: session.agentSessionId, groups: verified!.archive.history.groups.length, actualBackendGetStatus: 200, unverifiableGroupIds: verified!.archive.history.unverifiableGroupIds });
  }
  mkdirSync(out, { recursive: true }); writeFileSync(resolve(out, 'actual-backend-recovery.json'), JSON.stringify(backendProof, null, 2));
  const originalTables = prior.origins[0].indexedDB[0].stores as { name: string; records: { value: unknown }[] }[];
  const originalHistory = JSON.stringify({ groups: originalTables.find(store => store.name === 'sessionGroups')!.records.map(record => record.value), evidence: originalTables.find(store => store.name === 'sessionEvidence')!.records.map(record => record.value), blobs: originalTables.find(store => store.name === 'sessionBlobs')!.records.map(record => record.value) });
  const historyBefore = JSON.stringify({ groups: await stored(page, 'sessionGroups'), evidence: await stored(page, 'sessionEvidence'), blobs: await stored(page, 'sessionBlobs') });
  expect(historyBefore).toBe(originalHistory);
  writeFileSync(resolve(out, 'original-materials-unchanged.json'), JSON.stringify({ allGroupsEvidenceAndBlobsUnchanged: true, originalSha256: createHash('sha256').update(originalHistory).digest('hex'), actualSha256: createHash('sha256').update(historyBefore).digest('hex'), arithmeticExerciseRunId: 'run-90f91e8b-e443-499a-ab2e-4937de705067', arithmeticFinalRunId: 'run-50398047-0230-4dce-974e-8eae7953bf20' }, null, 2));
  if (commandCode) {
    await page.getByRole('tab', { name: '内核编辑', exact: true }).click();
    await page.getByLabel('服务地址', { exact: true }).fill('https://api.commandcode.ai/provider/v1');
    await page.getByLabel('模型名称', { exact: true }).fill('deepseek/deepseek-v4.1-flash');
    await expect.poll(async () => (await draft(page)).solution.bindings.find(binding => binding.kind === 'model')).toMatchObject({ endpoint: 'https://api.commandcode.ai/provider/v1', model: 'deepseek/deepseek-v4.1-flash' });
    expect(JSON.stringify({ groups: await stored(page, 'sessionGroups'), evidence: await stored(page, 'sessionEvidence'), blobs: await stored(page, 'sessionBlobs') })).toBe(historyBefore);
  }
  mkdirSync(out, { recursive: true });
  if (topicRepair) {
    const current = await draft(page); expect(current.editorState.fieldValues.sessionRound).toBe(5);
    const model = current.solution.bindings.find(binding => binding.kind === 'model')!;
    await page.getByRole('tab', { name: '内核编辑', exact: true }).click(); await page.getByText('凭据与配置文件', { exact: true }).click();
    const bindingResponsePromise = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/v1/credentials');
    await page.locator('.session-workspace input[type=file]').setInputFiles({ name: 'nonsecret-preflight-only.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ configVersion: '1.0.0', connections: [{ bindingId: model.bindingId, endpoint: model.endpoint, model: model.model, options: model.options, secret: 'NONSECRET-READONLY-PREFLIGHT-PLACEHOLDER' }] })) });
    const bindingResponse = await bindingResponsePromise; expect(bindingResponse.ok()).toBe(true); const generation = (await bindingResponse.json()).binding.generation as number;
    await expect(page.getByText('已读取凭据文件并重新绑定当前后端会话。')).toBeVisible();
    const sessions = await stored(page, 'agentSessions') as { workspaceId: string }[];
    const response = await page.request.post(origin + '/api/v1/session-compile', { headers: { origin }, data: { schemaVersion: '1.0.0', workspaceId: sessions[0]!.workspaceId, levelId: current.levelId, levelVersion: current.levelVersion, solution: current.solution, bindingRefs: current.solution.bindings.map(binding => ({ bindingId: binding.bindingId, generation: binding.kind === 'tool' ? 0 : generation })), maxModelCalls: 6, topic: 'arithmetic', currentInput: sessionRoundInput(5, 'arithmetic').initial } });
    const responseBody: unknown = await response.json(); writeFileSync(resolve(out, 'compile-response.json'), JSON.stringify({ status: response.status(), body: responseBody })); expect(response.ok()).toBe(true); const compiled = SessionCompilationResponseSchema.parse(responseBody); expect(compiled.result.ok).toBe(true);
    expect(compiled.configurationFingerprint).toBe('403a780ea4a8e5acf5f572635fedede20589e94ec808ee0375e84dbdaa4a18ac');
    for (const topic of ['arithmetic', 'conditionals'] as const) { const input = sessionRoundInput(5, topic); expect([...input.initial].length).toBeLessThanOrEqual(2000); expect([...input.followUp].length).toBeLessThanOrEqual(2000); writeFileSync(resolve(out, 'public-input-' + topic + '.json'), JSON.stringify(input, null, 2)); }
    await select(page, 'B 条件分支学习'); await expect(page.getByRole('button', { name: '提交并启动当前任务', exact: true })).toBeEnabled();
    writeFileSync(resolve(out, 'preflight.json'), JSON.stringify({ configurationFingerprint: compiled.configurationFingerprint, compileSucceeded: true, actualBackendArchivesVerified: true, selectedTopic: 'conditionals', startEnabledWithoutStarting: true, bindingGenerations: 'non-secret placeholder bound locally; no provider request; user key not read', userKeyRead: false, modelCalls: 0 }, null, 2));
  }

  const data: Record<string, unknown> = {}; for (const table of ['drafts', 'agentSessions', 'sessionHeads', 'sessionGroups', 'sessionInputs', 'sessionEvidence', 'sessionBlobs', 'sessionRuns']) data[table] = await stored(page, table);
  const state = await context.storageState({ indexedDB: true }); const bytes = Buffer.from(JSON.stringify({ ...state, cookies: [] }));
  writeFileSync(resolve(out, 'browser-state.json.gz'), gzipSync(bytes)); writeFileSync(resolve(out, 'state.json.gz'), gzipSync(Buffer.from(JSON.stringify(data))));
  await page.screenshot({ path: resolve(out, 'cold-recovery.png'), fullPage: true });
  expect(createHash('sha256').update(readFileSync(REAL_LEDGER_PATH)).digest('hex')).toBe(ledgerHash); expect(readFileSync(REAL_LEDGER_PATH + '.lock').equals(lockBefore)).toBe(true); expect(validatorAttempts).toBe(0); expect(blockedStarts).toBe(0);
  writeFileSync(resolve(out, 'observation.json'), JSON.stringify({ dispatchFrozen: true, userKeyRead: false, commandCodeUiBindingChanged: commandCode, signedHistoryUnchangedSha256: createHash('sha256').update(historyBefore).digest('hex'), ledgerUnchangedSha256: ledgerHash, permits: ledgerBefore.toString().split('\n').filter(line => line.includes('"kind":"permit"')).length, lockUnchanged: true, lockSha256: createHash('sha256').update(lockBefore).digest('hex'), validatorAttempts, blockedStarts, browserStateBytes: bytes.length, browserStateSha256: createHash('sha256').update(bytes).digest('hex'), extraRoundFourARunAuthorized: afterPreflight, terminalRunNotInvented: true }, null, 2));
} finally { await browser.close(); await app.close(); }
