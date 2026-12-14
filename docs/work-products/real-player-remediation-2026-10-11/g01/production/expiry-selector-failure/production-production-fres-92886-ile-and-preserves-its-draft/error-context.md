# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: production.spec.ts >> production fresh initialization differs from missing authentication on a returning profile and preserves its draft
- Location: tests\integration\level05\production\e2e\production.spec.ts:5:1

# Error details

```
Test timeout of 60000ms exceeded.
```

```
Error: locator.fill: Test timeout of 60000ms exceeded.
Call log:
  - waiting for getByLabel('当前输入', { exact: true })
    - locator resolved to <textarea rows="5" aria-label="当前输入">请用不超过 100 字解释什么是 Agent，并举一个实际用途的例子。</textarea>
    - fill("真实生产返回资料的原草稿🙂")
  - attempting fill action
    2 × waiting for element to be visible, enabled and editable
      - element is not visible
    - retrying fill action
    - waiting 20ms
    2 × waiting for element to be visible, enabled and editable
      - element is not visible
    - retrying fill action
      - waiting 100ms
    116 × waiting for element to be visible, enabled and editable
        - element is not visible
      - retrying fill action
        - waiting 500ms

```

# Page snapshot

```yaml
- main [ref=e3]:
  - generic [ref=e4]:
    - generic [ref=e9]:
      - heading "从零开始的 Agent 学习" [level=1] [ref=e10]
      - generic [ref=e11]: 当前关卡：连接模型
    - generic [ref=e12]:
      - button "打开目录" [ref=e13] [cursor=pointer]
      - button "收起日志" [expanded] [ref=e16] [cursor=pointer]
      - generic [ref=e19]: v0.3.0
  - status [ref=e20]: 作品保存在当前浏览器。清除站点数据会删除本地存档。
  - group [ref=e23]:
    - generic [ref=e24]:
      - generic [ref=e25]:
        - generic [ref=e26]:
          - generic [ref=e27]:
            - paragraph [ref=e28]: 把第一次真实调用变成看得见的过程
            - heading "连接模型" [level=2] [ref=e29]
          - status [ref=e30]: 已保存到当前浏览器
        - generic [ref=e31]:
          - generic "组件图区域" [ref=e32]:
            - button "LLM Call 一次模型调用 待配置 · 点击打开" [pressed] [ref=e35] [cursor=pointer]:
              - strong [ref=e39]: LLM Call
              - generic [ref=e40]: 一次模型调用
              - generic [ref=e41]: 待配置 · 点击打开
          - generic "模块功能页" [ref=e42]:
            - generic [ref=e43]:
              - button "收起功能页" [ref=e44] [cursor=pointer]
              - button "全屏显示" [ref=e48] [cursor=pointer]
            - generic [ref=e51]:
              - generic [ref=e56]:
                - heading "LLM Call" [level=3] [ref=e57]
                - generic [ref=e58]: 连接、输入与回复
              - generic [ref=e59]: 待配置 · 点击打开
            - tablist "模块功能" [ref=e60]:
              - tab "配置" [active] [selected] [ref=e61] [cursor=pointer]
            - tabpanel "配置" [ref=e62]:
              - generic [ref=e64]:
                - region "方案编辑" [ref=e65]:
                  - generic [ref=e66]:
                    - generic [ref=e67]: 服务地址
                    - textbox "服务地址" [ref=e68]
                  - generic [ref=e69]:
                    - generic [ref=e70]: 模型名称
                    - textbox "模型名称" [ref=e71]
                - generic [ref=e72]:
                  - paragraph [ref=e73]: 凭据会发送到同源后端，仅用于绑定的模型连接。作品自动保存与凭据文件分开。
                  - generic [ref=e74]:
                    - generic [ref=e75]:
                      - generic [ref=e76]: API key · model
                      - textbox "API key model" [ref=e77]
                    - generic [ref=e78]:
                      - button "绑定当前会话" [ref=e79] [cursor=pointer]
                      - button "撤销" [ref=e80] [cursor=pointer]
                      - generic [ref=e81]: 未绑定
                  - group [ref=e82]:
                    - generic "独立凭据文件" [ref=e83] [cursor=pointer]
                  - status [ref=e84]: 密钥仅在当前页面会话中保留；点击保存才会写入凭据文件。
            - generic [ref=e85]:
              - button "如何获取 API key？" [ref=e86] [cursor=pointer]
              - link "查看官方余额与充值" [ref=e87] [cursor=pointer]:
                - /url: https://platform.deepseek.com/top_up
              - paragraph [ref=e88]: 是否已有 API key？
              - generic [ref=e89]:
                - button "查看教学" [ref=e90] [cursor=pointer]
                - button "提示 1" [ref=e91] [cursor=pointer]
      - complementary "运行日志" [ref=e92]:
        - region "运行观察" [ref=e93]:
          - heading "运行日志" [level=2] [ref=e95]
          - generic [ref=e96]: 等待第一次运行
          - status [ref=e100]: 尚未运行
          - group [ref=e101]:
            - generic "运行时间线 · 0 条事件" [ref=e102] [cursor=pointer]
          - group [ref=e103]:
            - generic "本地运行记录" [ref=e104] [cursor=pointer]
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
  3  | import { createHash } from 'node:crypto';
  4  | const out = process.env.G01_PRODUCTION_EVIDENCE_DIR ?? 'test-results/g01-production-evidence';
  5  | test('production fresh initialization differs from missing authentication on a returning profile and preserves its draft', async ({ page }) => {
  6  |   await mkdir(out, { recursive: true }); const creates: string[] = [], starts: string[] = [];
  7  |   page.on('request', request => { const path = new URL(request.url()).pathname; if (request.method() === 'POST' && path === '/api/v1/sessions') creates.push(path); if (request.method() === 'POST' && /\/(runs|evaluations)$/.test(path)) starts.push(path); });
  8  |   await page.goto('/'); await expect(page.getByRole('button', { name: '打开目录', exact: true })).toBeEnabled(); expect(creates).toHaveLength(1);
> 9  |   await page.getByRole('button', { name: /^LLM Call/ }).click(); await page.getByLabel('当前输入', { exact: true }).fill('真实生产返回资料的原草稿🙂');
     |                                                                                                                 ^ Error: locator.fill: Test timeout of 60000ms exceeded.
  10 |   await expect.poll(() => page.evaluate(async () => { const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('agent-learning-workspace'); request.onsuccess = () => resolve(request.result); }); const values = await new Promise<{ currentInput: string }[]>(resolve => { const request = db.transaction('conversationRevisions').objectStore('conversationRevisions').getAll(); request.onsuccess = () => resolve(request.result); }); db.close(); return values.some(value => value.currentInput === '真实生产返回资料的原草稿🙂'); })).toBe(true);
  11 |   await page.reload(); await page.getByRole('button', { name: /^LLM Call/ }).click(); await expect(page.getByLabel('当前输入', { exact: true })).toHaveValue('真实生产返回资料的原草稿🙂');
  12 |   await page.context().clearCookies(); await page.reload(); await expect(page.getByRole('button', { name: '建立新会话', exact: true })).toBeVisible(); expect(creates).toHaveLength(1);
  13 |   await page.screenshot({ path: out + '/production-expired-returning-profile.png' });
  14 |   await page.getByRole('button', { name: '建立新会话', exact: true }).click(); await expect(page.getByRole('button', { name: '打开目录', exact: true })).toBeEnabled(); expect(creates).toHaveLength(2);
  15 |   await page.getByRole('button', { name: /^LLM Call/ }).click(); await expect(page.getByLabel('当前输入', { exact: true })).toHaveValue('真实生产返回资料的原草稿🙂'); expect(starts).toEqual([]);
  16 |   await writeFile(out + '/production-expiry.json', JSON.stringify({ realProduction: true, fault: 'Only this isolated context authentication cookie removed; returning profile and IDB retained; backend rejects missing authentication', automaticFreshCreates: 1, explicitReturningCreates: 1, draftPreserved: true, runStarts: 0, modelCalls: 0, tools: 0 }, null, 2));
  17 | });
  18 | test('built pnpm start publishes five courses, preserves actual fourth-to-fifth inheritance, and excludes test origins', async ({ page, browser }) => {
  19 |   await mkdir(out, { recursive: true });
  20 |   expect((await page.request.get('/api/v1/health')).status()).toBe(200);
  21 |   await page.goto('/'); await expect(page.getByRole('button', { name: '打开目录' })).toBeEnabled();
  22 |   const courseResponse = await page.request.get('/api/v1/courses/1.2.0', { headers: { origin: 'http://127.0.0.1:30915' } }); expect(courseResponse.status()).toBe(200);
  23 |   const course = await courseResponse.json();
  24 |   expect(course.course.levels.map((level: { id: string }) => level.id)).toEqual(['connect-model', 'compose-messages', 'call-tools', 'build-loop', 'session-control']);
  25 |   expect((await page.request.get('/__level05/state', { headers: { origin: 'http://127.0.0.1:30915' } })).status()).toBe(404);
  26 |   const proof = JSON.parse(await readFile('docs/work-products/level-04-build-loop/g01/real/completion-proof.json', 'utf8'));
  27 |   const source = proof.completion;
  28 |   await page.evaluate(async snapshot => {
  29 |     const db = await new Promise<IDBDatabase>(resolve => { const open = indexedDB.open('agent-learning-workspace'); open.onsuccess = () => resolve(open.result); });
  30 |     const tx = db.transaction(['completionSnapshots', 'progress'], 'readwrite'); tx.objectStore('completionSnapshots').put(snapshot); tx.objectStore('progress').put({ levelId: 'build-loop', completedSnapshotIds: [snapshot.snapshotId], acceptedEvaluationIds: [snapshot.evaluationId], unlockedCapabilities: snapshot.rewards, updatedAt: snapshot.createdAt });
  31 |     await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); }); db.close(); localStorage.setItem('agent-learning-selected-level', 'build-loop');
  32 |   }, source);
  33 |   await page.reload(); await expect(page.getByRole('region', { name: '通关奖励' })).toHaveAttribute('data-completion', source.snapshotId);
  34 |   await page.getByRole('button', { name: '进入下一关：会话与运行控制', exact: true }).click(); await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible();
  35 |   const stored = await page.evaluate(async () => {
  36 |     const db = await new Promise<IDBDatabase>(resolve => { const open = indexedDB.open('agent-learning-workspace'); open.onsuccess = () => resolve(open.result); });
  37 |     const get = (name: string) => new Promise<unknown[]>((resolve, reject) => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
  38 |     const drafts = await get('drafts'), sessions = await get('agentSessions'); db.close(); return { drafts, sessions };
  39 |   });
  40 |   const draft = stored.drafts.find(value => (value as { levelId: string }).levelId === 'session-control') as { baseSnapshotId: string; solution: { bindings: unknown[] } };
  41 |   expect(draft.baseSnapshotId).toBe(source.snapshotId); expect(draft.solution.bindings).toEqual(source.evaluationSnapshot.solution.bindings); expect(stored.sessions).toEqual([]);
  42 |   const files = (await readdir('dist/web/assets')).filter(file => file.endsWith('.js'));
  43 |   const browserSource = (await Promise.all(files.map(file => readFile('dist/web/assets/' + file, 'utf8')))).join('\n');
  44 |   expect(browserSource).not.toMatch(/createTestIntegrations|createTestEvaluationService|explicit-test-browser|__level05\/plan/);
  45 |   const serverSource = await readFile('dist/server/index.js', 'utf8'); expect(serverSource).not.toMatch(/createTestIntegrations|submissionApplicationFixture|explicit-test-only-session-key/);
  46 |   await page.screenshot({ path: out + '/built-fourth-to-fifth.png', fullPage: true });
  47 |   await writeFile(out + '/production.json', JSON.stringify({ checkedAt: new Date().toISOString(), browser: browser.version(), command: 'pnpm start', health: 200, course: course.course, sourceSnapshotId: source.snapshotId, emptySessions: true, inheritedBindings: true, testFactoryAbsent: true, serverSha256: createHash('sha256').update(serverSource).digest('hex'), modelCalls: 0 }, null, 2));
  48 | });
  49 | 
  50 | for (const version of [1, 2]) test(`actual browser upgrades populated IndexedDB v${version} without losing legacy records`, async ({ page }) => {
  51 |   await mkdir(out, { recursive: true });
  52 |   await page.route('**/seed-old-database', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Isolated old database seed</title>' }));
  53 |   await page.goto('/seed-old-database');
  54 |   const completion = JSON.parse(await readFile('docs/work-products/level-04-build-loop/g01/real/completion-proof.json', 'utf8')).completion;
  55 |   const before = await page.evaluate(async ({ version, completion }) => {
  56 |     const keys: Record<string, string> = { drafts: 'draftId', draftConflicts: 'conflictId', legacyDrafts: 'draftId', completionSnapshots: 'snapshotId', progress: 'levelId', conversationRevisions: 'revisionId', conversationHeads: 'draftId', teachingVisits: 'visitId', runs: 'runId', events: 'runId', reportSummaries: 'runId', evaluationViews: 'evaluationId', credentialFileHandles: 'id' };
  57 |     if (version === 2) keys.loopAttempts = 'attemptId';
  58 |     const db = await new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open('agent-learning-workspace', version); r.onupgradeneeded = () => { for (const [name, keyPath] of Object.entries(keys)) { const store = r.result.createObjectStore(name, { keyPath }); if (name === 'drafts') store.createIndex('level', ['levelId', 'levelVersion']); if (name === 'completionSnapshots') store.createIndex('evaluation', 'evaluationId', { unique: true }); if (name === 'loopAttempts') store.createIndex('draft', 'draftId'); } }; r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
  59 |     const records: Record<string, unknown> = { drafts: { draftId: 'old-draft', levelId: 'archived-unused', levelVersion: '1.0.0', marker: `v${version}` }, conversationHeads: { draftId: 'old-draft', revisionId: 'old-conversation', generation: 7 }, conversationRevisions: { revisionId: 'old-conversation', currentInput: '旧输入原文🙂' }, events: { runId: 'old-run', events: [{ text: '旧轨迹' }], cursor: 7 }, completionSnapshots: completion, progress: { levelId: 'build-loop', completedSnapshotIds: [completion.snapshotId], acceptedEvaluationIds: [completion.evaluationId], unlockedCapabilities: completion.rewards, updatedAt: completion.createdAt } };
  60 |     const tx = db.transaction(Object.keys(records), 'readwrite'); for (const [name, value] of Object.entries(records)) tx.objectStore(name).put(value); await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); }); db.close(); return records;
  61 |   }, { version, completion });
  62 |   await page.goto('/'); await expect(page.getByRole('button', { name: '打开目录' })).toBeEnabled();
  63 |   const after = await page.evaluate(async tables => {
  64 |     const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); }); const records: Record<string, unknown[]> = {};
  65 |     for (const name of tables) records[name] = await new Promise<unknown[]>(resolve => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => resolve(r.result); });
  66 |     const result = { version: db.version, tables: [...db.objectStoreNames], records }; db.close(); return result;
  67 |   }, Object.keys(before));
  68 |   expect(after.version).toBe(3); expect(after.tables).toContain('sessionEvidence'); for (const [name, value] of Object.entries(before)) expect(after.records[name]).toContainEqual(value);
  69 |   await writeFile(out + `/idb-v${version}.json`, JSON.stringify({ oldVersion: version, newVersion: after.version, populatedTables: Object.keys(before), allOriginalValuesUnchanged: true, preservedCompletion: completion.snapshotId, noModelCalls: true }, null, 2));
  70 | });
  71 | 
```