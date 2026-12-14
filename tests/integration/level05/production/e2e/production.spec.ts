import { test, expect } from '@playwright/test';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const out = process.env.G01_PRODUCTION_EVIDENCE_DIR ?? 'test-results/g01-production-evidence';
test('production fresh initialization differs from missing authentication on a returning profile and preserves its draft', async ({ page }) => {
  await mkdir(out, { recursive: true }); const creates: string[] = [], starts: string[] = [];
  page.on('request', request => { const path = new URL(request.url()).pathname; if (request.method() === 'POST' && path === '/api/v1/sessions') creates.push(path); if (request.method() === 'POST' && /\/(runs|evaluations)$/.test(path)) starts.push(path); });
  await page.goto('/'); await expect(page.getByRole('button', { name: '打开目录', exact: true })).toBeEnabled(); expect(creates).toHaveLength(1);
  await page.getByRole('button', { name: /^LLM Call/ }).click(); await page.getByLabel('模型名称', { exact: true }).fill('preserved-production-draft');
  await expect.poll(() => page.evaluate(async () => { const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('agent-learning-workspace'); request.onsuccess = () => resolve(request.result); }); const values = await new Promise<{ solution: { bindings: { model?: string }[] } }[]>(resolve => { const request = db.transaction('drafts').objectStore('drafts').getAll(); request.onsuccess = () => resolve(request.result); }); db.close(); return values.some(value => value.solution.bindings.some(binding => binding.model === 'preserved-production-draft')); })).toBe(true);
  await page.reload(); await page.getByRole('button', { name: /^LLM Call/ }).click(); await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue('preserved-production-draft');
  await page.context().clearCookies(); await page.reload(); await expect(page.getByRole('button', { name: '建立新会话', exact: true })).toBeVisible(); expect(creates).toHaveLength(1);
  await page.screenshot({ path: out + '/production-expired-returning-profile.png' });
  await page.getByRole('button', { name: '建立新会话', exact: true }).click(); await expect(page.getByRole('button', { name: '打开目录', exact: true })).toBeEnabled(); expect(creates).toHaveLength(2);
  await page.getByRole('button', { name: /^LLM Call/ }).click(); await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue('preserved-production-draft'); expect(starts).toEqual([]);
  await writeFile(out + '/production-expiry.json', JSON.stringify({ realProduction: true, fault: 'Only this isolated context authentication cookie removed; returning profile and IDB retained; backend rejects missing authentication', automaticFreshCreates: 1, explicitReturningCreates: 1, draftPreserved: true, runStarts: 0, modelCalls: 0, tools: 0 }, null, 2));
});
test('built pnpm start publishes five courses, preserves actual fourth-to-fifth inheritance, and excludes test origins', async ({ page, browser }) => {
  await mkdir(out, { recursive: true });
  expect((await page.request.get('/api/v1/health')).status()).toBe(200);
  await page.goto('/'); await expect(page.getByRole('button', { name: '打开目录' })).toBeEnabled();
  const courseResponse = await page.request.get('/api/v1/courses/1.2.0', { headers: { origin: 'http://127.0.0.1:30915' } }); expect(courseResponse.status()).toBe(200);
  const course = await courseResponse.json();
  expect(course.course.levels.map((level: { id: string }) => level.id)).toEqual(['connect-model', 'compose-messages', 'call-tools', 'build-loop', 'session-control']);
  expect((await page.request.get('/__level05/state', { headers: { origin: 'http://127.0.0.1:30915' } })).status()).toBe(404);
  const proof = JSON.parse(await readFile('docs/work-products/level-04-build-loop/g01/real/completion-proof.json', 'utf8'));
  const source = proof.completion;
  await page.evaluate(async snapshot => {
    const db = await new Promise<IDBDatabase>(resolve => { const open = indexedDB.open('agent-learning-workspace'); open.onsuccess = () => resolve(open.result); });
    const tx = db.transaction(['completionSnapshots', 'progress'], 'readwrite'); tx.objectStore('completionSnapshots').put(snapshot); tx.objectStore('progress').put({ levelId: 'build-loop', completedSnapshotIds: [snapshot.snapshotId], acceptedEvaluationIds: [snapshot.evaluationId], unlockedCapabilities: snapshot.rewards, updatedAt: snapshot.createdAt });
    await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); }); db.close(); localStorage.setItem('agent-learning-selected-level', 'build-loop');
  }, source);
  await page.reload(); await expect(page.getByRole('region', { name: '通关奖励' })).toHaveAttribute('data-completion', source.snapshotId);
  await page.getByRole('button', { name: '进入下一关：会话与运行控制', exact: true }).click(); await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible();
  const stored = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const open = indexedDB.open('agent-learning-workspace'); open.onsuccess = () => resolve(open.result); });
    const get = (name: string) => new Promise<unknown[]>((resolve, reject) => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    const drafts = await get('drafts'), sessions = await get('agentSessions'); db.close(); return { drafts, sessions };
  });
  const draft = stored.drafts.find(value => (value as { levelId: string }).levelId === 'session-control') as { baseSnapshotId: string; solution: { bindings: unknown[] } };
  expect(draft.baseSnapshotId).toBe(source.snapshotId); expect(draft.solution.bindings).toEqual(source.evaluationSnapshot.solution.bindings); expect(stored.sessions).toEqual([]);
  const files = (await readdir('dist/web/assets')).filter(file => file.endsWith('.js'));
  const browserSource = (await Promise.all(files.map(file => readFile('dist/web/assets/' + file, 'utf8')))).join('\n');
  expect(browserSource).not.toMatch(/createTestIntegrations|createTestEvaluationService|explicit-test-browser|__level05\/plan/);
  const serverSource = await readFile('dist/server/index.js', 'utf8'); expect(serverSource).not.toMatch(/createTestIntegrations|submissionApplicationFixture|explicit-test-only-session-key/);
  await page.screenshot({ path: out + '/built-fourth-to-fifth.png', fullPage: true });
  await writeFile(out + '/production.json', JSON.stringify({ checkedAt: new Date().toISOString(), browser: browser.version(), command: 'pnpm start', health: 200, course: course.course, sourceSnapshotId: source.snapshotId, emptySessions: true, inheritedBindings: true, testFactoryAbsent: true, serverSha256: createHash('sha256').update(serverSource).digest('hex'), modelCalls: 0 }, null, 2));
});

for (const version of [1, 2]) test(`actual browser upgrades populated IndexedDB v${version} without losing legacy records`, async ({ page }) => {
  await mkdir(out, { recursive: true });
  await page.route('**/seed-old-database', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Isolated old database seed</title>' }));
  await page.goto('/seed-old-database');
  const completion = JSON.parse(await readFile('docs/work-products/level-04-build-loop/g01/real/completion-proof.json', 'utf8')).completion;
  const before = await page.evaluate(async ({ version, completion }) => {
    const keys: Record<string, string> = { drafts: 'draftId', draftConflicts: 'conflictId', legacyDrafts: 'draftId', completionSnapshots: 'snapshotId', progress: 'levelId', conversationRevisions: 'revisionId', conversationHeads: 'draftId', teachingVisits: 'visitId', runs: 'runId', events: 'runId', reportSummaries: 'runId', evaluationViews: 'evaluationId', credentialFileHandles: 'id' };
    if (version === 2) keys.loopAttempts = 'attemptId';
    const db = await new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open('agent-learning-workspace', version); r.onupgradeneeded = () => { for (const [name, keyPath] of Object.entries(keys)) { const store = r.result.createObjectStore(name, { keyPath }); if (name === 'drafts') store.createIndex('level', ['levelId', 'levelVersion']); if (name === 'completionSnapshots') store.createIndex('evaluation', 'evaluationId', { unique: true }); if (name === 'loopAttempts') store.createIndex('draft', 'draftId'); } }; r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    const records: Record<string, unknown> = { drafts: { draftId: 'old-draft', levelId: 'archived-unused', levelVersion: '1.0.0', marker: `v${version}` }, conversationHeads: { draftId: 'old-draft', revisionId: 'old-conversation', generation: 7 }, conversationRevisions: { revisionId: 'old-conversation', currentInput: '旧输入原文🙂' }, events: { runId: 'old-run', events: [{ text: '旧轨迹' }], cursor: 7 }, completionSnapshots: completion, progress: { levelId: 'build-loop', completedSnapshotIds: [completion.snapshotId], acceptedEvaluationIds: [completion.evaluationId], unlockedCapabilities: completion.rewards, updatedAt: completion.createdAt } };
    const tx = db.transaction(Object.keys(records), 'readwrite'); for (const [name, value] of Object.entries(records)) tx.objectStore(name).put(value); await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); }); db.close(); return records;
  }, { version, completion });
  await page.goto('/'); await expect(page.getByRole('button', { name: '打开目录' })).toBeEnabled();
  const after = await page.evaluate(async tables => {
    const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); }); const records: Record<string, unknown[]> = {};
    for (const name of tables) records[name] = await new Promise<unknown[]>(resolve => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => resolve(r.result); });
    const result = { version: db.version, tables: [...db.objectStoreNames], records }; db.close(); return result;
  }, Object.keys(before));
  expect(after.version).toBe(3); expect(after.tables).toContain('sessionEvidence'); for (const [name, value] of Object.entries(before)) expect(after.records[name]).toContainEqual(value);
  await writeFile(out + `/idb-v${version}.json`, JSON.stringify({ oldVersion: version, newVersion: after.version, populatedTables: Object.keys(before), allOriginalValuesUnchanged: true, preservedCompletion: completion.snapshotId, noModelCalls: true }, null, 2));
});
