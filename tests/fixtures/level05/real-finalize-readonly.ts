import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { chromium, expect } from '@playwright/test';
import { CompletionSnapshotSchema, SessionSubmissionResponseSchema } from '@agent-learning/contracts';
import { createProductionApplication } from '../../../apps/server/src/production';
import { REAL_LEDGER_PATH } from './real-ledger';
import { restoreActualState } from './real-state-restore';
import { stored, tab } from './real-browser';
import { measureActualSubmission } from './real-capacity';

// Recover the already persisted successful response after inspector-cache eviction.
// Never read credentials, unlock/write the ledger, start Runs, or resubmit works.
const source = resolve('docs/work-products/level-05-session-control/g01/real-commandcode-repair-conditionals');
const settledOnly = process.argv.includes('--settled-only');
const out = resolve('docs/work-products/level-05-session-control/g01/' + (settledOnly ? 'real-final-settled' : 'real-final-closeout-verified'));
if (existsSync(out)) throw Error('Do not overwrite prior closeout evidence.');
mkdirSync(out);
const hash = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');
const save = (name: string, value: unknown) => { const bytes = Buffer.from(JSON.stringify(value)); writeFileSync(resolve(out, name + '.json.gz'), gzipSync(bytes)); writeFileSync(resolve(out, name + '.summary.json'), JSON.stringify({ bytes: bytes.length, sha256: hash(bytes) })); };
const ledger = readFileSync(REAL_LEDGER_PATH), lock = readFileSync(REAL_LEDGER_PATH + '.lock');
const count = ledger.toString().trim().split('\n').map(line => JSON.parse(line) as { kind: string }).filter(row => row.kind === 'permit').length;
expect(count).toBe(25);
const stateBytes = gunzipSync(readFileSync(resolve(source, 'browser-state.json.gz')));
const prior = JSON.parse(stateBytes.toString());
let validatorAttempts = 0, blockedPosts = 0;
const blockedPaths: string[] = [];
const origin = 'http://127.0.0.1:30925';
const { app } = await createProductionApplication({ origins: [origin], webRoot: resolve('dist/web'), agentSessionUserDataDirectory: resolve('test-results/g01-real-authentication'), sessionModelContextValidator: () => { validatorAttempts++; throw Error('FINALIZER_PROVIDER_DISPATCH_FROZEN'); } });
await app.listen({ host: '127.0.0.1', port: 30925 });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const restored = await restoreActualState(browser, prior);
  save('complete-import-proof', { inputBytes: stateBytes.length, inputSha256: hash(stateBytes), checks: restored.checks, exactExportSha256: restored.actualStateSha256 });
  const context = restored.context;
  await context.route('**/api/v1/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    if (request.method() !== 'GET' && path !== '/api/v1/sessions' && !/^\/api\/v1\/agent-sessions\/[^/]+\/(?:restore$|archive-uploads(?:\/|$))/.test(path)) { blockedPosts++; blockedPaths.push(path); await route.abort(); return; }
    await route.continue();
  });
  const page = await context.newPage();
  const archiveResponses: { path: string; status: number }[] = [];
  page.on('response', response => { if (response.request().method() === 'POST' && /\/(?:restore|complete)$/.test(new URL(response.url()).pathname)) archiveResponses.push({ path: new URL(response.url()).pathname, status: response.status() }); });
  await page.goto(origin); await page.getByRole('button', { name: '建立新会话', exact: true }).click();
  await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible();
  await tab(page, '作品与交付');
  await expect(page.getByRole('heading', { name: '两份作品通过', exact: true })).toBeVisible();
  if (settledOnly) {
    await expect(page.getByRole('button', { name: '恢复连接与已保存会话', exact: true })).toBeEnabled({ timeout: 120000 });
    await expect(page.getByText('正在重连原 Run · 草稿已保存', { exact: true })).not.toBeVisible();
    expect(archiveResponses.length).toBeGreaterThanOrEqual(2); expect(archiveResponses.every(response => response.status === 200)).toBe(true);
    for (const width of [1440, 420, 390]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: resolve(out, `formal-delivery-${width}.png`), fullPage: true }); }
    expect(readFileSync(REAL_LEDGER_PATH).equals(ledger)).toBe(true); expect(readFileSync(REAL_LEDGER_PATH + '.lock').equals(lock)).toBe(true); expect(validatorAttempts).toBe(0); expect(blockedPosts).toBe(0);
    save('settled-proof', { restoreButtonEnabled: true, archiveResponses, formalPassedHeadingVisible: true, ledgerSha256: hash(ledger), permits: count, lockUnchanged: true, validatorAttempts, blockedPosts, userKeyRead: false });
    console.log('Cold recovery settled, two actual archive completions HTTP200, formal passed, zero model calls.');
  } else {
  const submissions = (await stored(page, 'sessionSubmissions')).map(value => SessionSubmissionResponseSchema.parse(value));
  const formal = submissions.find(value => value.report.status === 'passed');
  if (!formal) throw Error('Persisted actual formal success missing.');
  expect(formal.snapshot.configurationFingerprint).toBe('403a780ea4a8e5acf5f572635fedede20589e94ec808ee0375e84dbdaa4a18ac');
  expect(formal.snapshot.arithmetic.exerciseRunId).toBe('run-90f91e8b-e443-499a-ab2e-4937de705067');
  expect(formal.snapshot.arithmetic.finalRunId).toBe('run-50398047-0230-4dce-974e-8eae7953bf20');
  expect(formal.snapshot.conditionals.exerciseRunId).toBe('run-27ad121b-e57c-4c2c-859d-ee8dc89dec4d');
  expect(formal.snapshot.conditionals.finalRunId).toBe('run-ccc4c5b0-2b62-42cb-8175-5e7139be4c62');
  if (!formal.evaluationReport) throw Error('Actual formal evaluation report missing.');
  expect(formal.evaluationReport.slots).toHaveLength(1);
  expect(formal.evaluationReport.slots[0]?.acceptedResult?.runId).toBe(formal.snapshot.arithmetic.finalRunId);
  expect(formal.evaluationReport.slots[0]?.acceptedResult?.outcome).toBe('success');
  save('persisted-actual-formal-response', formal);
  const completion = CompletionSnapshotSchema.parse((await stored(page, 'completionSnapshots')).find(value => (value as { levelId: string }).levelId === 'session-control'));
  expect(completion.evaluationId).toBe(formal.report.submissionId);
  save('completion', completion);
  save('context-sizing', { ...measureActualSubmission(completion), originalStateBytes: stateBytes.length, persistedFormalResponseJsonBytes: Buffer.byteLength(JSON.stringify(formal)), httpResponseBytes: 'unknown: original inspector cache evicted; persisted decoded JSON measured separately', browserStorageEstimate: await page.evaluate(() => navigator.storage.estimate()) });
  for (const width of [1440, 420, 390]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: resolve(out, `formal-delivery-${width}.png`), fullPage: true }); }
  await page.reload(); await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible(); await tab(page, '作品与交付');
  await expect(page.getByRole('heading', { name: '两份作品通过', exact: true })).toBeVisible();
  expect((await stored(page, 'completionSnapshots')).some(value => (value as { snapshotId: string }).snapshotId === completion.snapshotId)).toBe(true);
  expect(readFileSync(REAL_LEDGER_PATH).equals(ledger)).toBe(true); expect(readFileSync(REAL_LEDGER_PATH + '.lock').equals(lock)).toBe(true);
  expect(validatorAttempts).toBe(0); expect(blockedPosts).toBe(0);
  save('persistence-proof', { snapshotId: completion.snapshotId, originalResponseSource: 'Actual UI-persisted SessionSubmissionResponse; no new submission or invented HTTP status', formalStatus: formal.report.status, accepted: '1/1', actualArithmeticAnchor: formal.snapshot.arithmetic.finalRunId, callsBeforeSubmission: 25, callsAfterSubmissionAndReload: count, ledgerSha256: hash(ledger), lockUnchanged: true, userKeyRead: false, validatorAttempts, blockedPosts, browserReloadRetained: true });
  writeFileSync(resolve(out, 'level05-real-ledger.jsonl'), ledger); writeFileSync(resolve(out, 'ledger-sha256.txt'), hash(ledger) + '\n');
  console.log('Persisted actual formal 1/1 passed; reload retained; 25 permits unchanged; zero model calls.');
  }
} finally { writeFileSync(resolve(out, 'network-guard.json'), JSON.stringify({ validatorAttempts, blockedPosts, blockedPaths, userKeyRead: false })); await browser.close(); await app.close(); }
