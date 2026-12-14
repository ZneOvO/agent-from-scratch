# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: boundaries.spec.ts >> browser reconnect and stop win against an already claimed successor waiting at consumption acknowledgement
- Location: tests\integration\level05\e2e\boundaries.spec.ts:108:1

# Error details

```
TimeoutError: page.waitForResponse: Timeout 15000ms exceeded while waiting for event "response"
```

# Page snapshot

```yaml
- main [ref=f2e3]:
  - generic [ref=f2e4]:
    - generic [ref=f2e9]:
      - heading "从零开始的 Agent 学习" [level=1] [ref=f2e10]
      - generic [ref=f2e11]: 当前关卡：会话与运行控制
    - generic [ref=f2e12]:
      - button "打开目录" [ref=f2e13] [cursor=pointer]
      - button "收起日志" [expanded] [ref=f2e16] [cursor=pointer]
      - generic [ref=f2e19]: v0.3.0
  - status [ref=f2e20]: 作品保存在当前浏览器。清除站点数据会删除本地存档。
  - generic [ref=f2e22]:
    - group
    - region "第五关工作区" [ref=f2e24]:
      - generic [ref=f2e25]:
        - generic [ref=f2e26]:
          - generic [ref=f2e27]: LEVEL 05 · 第 5 / 5 轮
          - heading "会话与运行控制" [level=2] [ref=f2e28]
          - paragraph [ref=f2e29]: 同一内核，独立的算术与条件分支会话。
        - generic [ref=f2e30]:
          - button "课程目录" [ref=f2e31] [cursor=pointer]
          - button "全屏工作区" [ref=f2e32] [cursor=pointer]
      - status [ref=f2e33]:
        - text: 正在运行 · 活动归属：边界 A · 草稿已保存
        - generic [ref=f2e34]: · Run run-66cbd689-0ecb-4d0a-8bec-c17d0f9fb7b3 · 连接代次 1
      - status [ref=f2e35]: 运行已启动；保存与生效由真实确认决定。
      - alert "会话操作反馈" [ref=f2e36]:
        - paragraph [ref=f2e37]: 连接或响应未获确认，远端操作可能已经完成。
        - paragraph [ref=f2e38]: 输入操作请查询原结果；运行状态请重新查询，不要重复启动或投递。
        - button "重新查询会话状态" [ref=f2e39] [cursor=pointer]
        - group [ref=f2e40]:
          - generic "查看技术详情" [ref=f2e41] [cursor=pointer]
      - generic [ref=f2e42]:
        - button "停止当前工作区任务" [ref=f2e43] [cursor=pointer]
        - button "恢复连接与已保存会话" [ref=f2e44] [cursor=pointer]
        - generic [ref=f2e45]: 刷新可接回原 Run，预算不重置；排队任务保持暂停。
      - tablist "第五关入口" [ref=f2e46]:
        - tab "五轮教学" [ref=f2e47] [cursor=pointer]
        - tab "内核编辑" [ref=f2e48] [cursor=pointer]
        - tab "Session 会话" [selected] [ref=f2e49] [cursor=pointer]
        - tab "作品与交付" [ref=f2e50] [cursor=pointer]
      - generic [ref=f2e51]:
        - complementary [ref=f2e52]:
          - heading "独立会话" [level=3] [ref=f2e53]
          - button "边界 A · 算术 · 正在执行" [pressed] [ref=f2e54] [cursor=pointer]:
            - text: 边界 A
            - generic [ref=f2e55]: · 算术 · 正在执行
          - button "新建会话" [ref=f2e56] [cursor=pointer]
        - generic [ref=f2e57]:
          - generic [ref=f2e58]:
            - heading "边界 A" [level=3] [ref=f2e59]
            - generic [ref=f2e60]:
              - button "改名" [disabled] [ref=f2e61]
              - button "删除会话" [disabled] [ref=f2e62]
              - button "返回内核" [ref=f2e63] [cursor=pointer]
          - paragraph [ref=f2e64]: 完整历史 1 组 · 保存 revision 1
          - generic "真实保存的聊天" [ref=f2e65]:
            - article [ref=f2e66]:
              - strong [ref=f2e67]: user
              - paragraph [ref=f2e68]: 边界测试
            - article [ref=f2e69]:
              - strong [ref=f2e70]: assistant
              - paragraph [ref=f2e71]: 前序完整结束
          - region "当前 Run 实时观察" [ref=f2e72]:
            - paragraph [ref=f2e73]: 运行轨迹已保存 · 观察文本尚未等同于有效历史
          - generic [ref=f2e74]:
            - generic [ref=f2e75]:
              - generic [ref=f2e76]:
                - text: 当前任务
                - textbox "当前任务文本" [ref=f2e77]
              - generic [ref=f2e78]: 0 / 2000 字符
              - generic [ref=f2e79]:
                - button "准备输入（不启动）" [disabled] [ref=f2e80]
                - button "提交并启动当前任务" [disabled] [ref=f2e81]
            - generic [ref=f2e82]:
              - generic [ref=f2e83]:
                - text: 补充当前任务
                - textbox "补充文本" [ref=f2e84]: 改为面向零基础学习者，只保留4道选择题，其中保留任务已公开的两道必保留题，并为每题增加一条常见错误提醒。
              - generic [ref=f2e85]: 52 / 2000 字符
              - button "提交补充" [ref=f2e87] [cursor=pointer]
            - generic [ref=f2e88]:
              - generic [ref=f2e89]:
                - text: 排队下一任务
                - textbox "后续任务文本" [ref=f2e90]
              - generic [ref=f2e91]: 0 / 2000 字符
              - button "加入后续队列" [disabled] [ref=f2e93]
          - generic [ref=f2e94]:
            - checkbox "准备教学预设：首次真实模型请求发出后，按普通入口提交后续任务；过晚会保留原文" [disabled] [ref=f2e95]
            - text: 准备教学预设：首次真实模型请求发出后，按普通入口提交后续任务；过晚会保留原文
          - paragraph [ref=f2e96]: 每会话最多 3 条待处理补充、3 项未开始后续任务；每次手动启动后最多自动接续 3 项。
          - region "输入操作账本" [ref=f2e97]:
            - heading "输入与暂停待办" [level=4] [ref=f2e98]
            - article [ref=f2e99]:
              - paragraph [ref=f2e100]: 领取后与重连停止竞态
              - generic [ref=f2e101]: 后续任务 · 手动输入 · 已消费 · 尚未实际发出
            - article [ref=f2e102]:
              - paragraph [ref=f2e103]: 边界测试
              - generic [ref=f2e104]: 当前任务 · 手动输入 · 已生效 · call c00480e4-926d-4286-8f59-919acc17c34b
          - group [ref=f2e105]:
            - generic "完整有效历史与实际请求详情" [ref=f2e106] [cursor=pointer]
```

# Test source

```ts
  17  |   await page.evaluate(async snapshot => { const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); }); const tx = db.transaction(['completionSnapshots', 'progress'], 'readwrite'); tx.objectStore('completionSnapshots').put(snapshot); tx.objectStore('progress').put({ levelId: 'build-loop', completedSnapshotIds: [snapshot.snapshotId], acceptedEvaluationIds: [snapshot.evaluationId], unlockedCapabilities: snapshot.rewards, updatedAt: snapshot.createdAt }); await new Promise<void>(resolve => { tx.oncomplete = () => resolve(); }); db.close(); localStorage.setItem('agent-learning-selected-level', 'build-loop'); }, snapshot);
  18  |   await page.reload(); await page.getByRole('button', { name: '进入下一关：会话与运行控制', exact: true }).click(); await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible();
  19  |   const draft = DraftSchema.parse((await stored(page, 'drafts')).find(value => (value as { levelId: string }).levelId === 'session-control')); draft.solution = sessionRoundReference(importBuildLoopToSession(snapshot), 5); draft.editorState.fieldValues.sessionRound = 5;
  20  |   await page.evaluate(async encoded => { const draft = JSON.parse(encoded); const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); }); const tx = db.transaction('drafts', 'readwrite'); tx.objectStore('drafts').put(draft); await new Promise<void>(resolve => { tx.oncomplete = () => resolve(); }); db.close(); }, JSON.stringify(draft)); await page.reload();
  21  |   await page.getByRole('tab', { name: '内核编辑', exact: true }).click(); await page.getByText('凭据与配置文件', { exact: true }).click(); await page.getByRole('textbox', { name: 'API key model', exact: true }).fill('explicit-test-only-boundary-key'); await page.getByRole('button', { name: '绑定当前会话', exact: true }).click(); await expect(page.getByText('后端会话已绑定。')).toBeVisible();
  22  |   await page.getByRole('tab', { name: 'Session 会话', exact: true }).click(); await page.getByRole('button', { name: '新建会话', exact: true }).click(); await page.getByRole('dialog').getByLabel('会话名称').fill('边界 A'); await page.getByRole('dialog').getByRole('button', { name: '确认保存' }).click(); await expect(page.getByRole('dialog')).not.toBeVisible();
  23  |   await page.getByRole('textbox', { name: '当前任务文本' }).fill('边界测试'); await mkdir(out, { recursive: true });
  24  | }
  25  | const state = async (page: Page) => (await (await page.request.get('/__level05/state')).json()) as { calls: number; requests: unknown[]; tools: string[] };
  26  | const inputs = async (page: Page) => (await stored(page, 'sessionInputs')).map(value => SessionInputSchema.parse(value));
  27  | async function queue(page: Page, text: string) { await page.getByRole('textbox', { name: '后续任务文本' }).fill(text); await page.getByRole('button', { name: '加入后续队列', exact: true }).click(); await expect.poll(async () => (await inputs(page)).some(input => input.text === text && input.acceptedAt !== null)).toBe(true); }
  28  | 
  29  | test('dispatched model can coexist with a temporarily disabled manual button until the start action settles', async ({ page }) => {
  30  |   await setup(page); const before = await state(page); let held = false, releaseArchive: (() => void) | undefined;
  31  |   const archiveGate = new Promise<void>(resolve => { releaseArchive = resolve; });
  32  |   await page.route('**/api/v1/agent-sessions/*?workspaceId=*', async route => {
  33  |     if (/^\/api\/v1\/agent-sessions\/[^/]+$/.test(new URL(route.request().url()).pathname) && (await state(page)).calls > before.calls && !held) { held = true; await archiveGate; }
  34  |     await route.continue();
  35  |   });
  36  |   await page.request.post('/__level05/boundary-plan', { data: { hold: true, steps: [{ text: 'actual response' }] } });
  37  |   await page.getByRole('textbox', { name: '补充文本', exact: true }).fill('启动动作落定后的真实普通入口');
  38  |   await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click();
  39  |   await expect.poll(async () => (await state(page)).calls).toBe(before.calls + 1); await expect.poll(() => held).toBe(true);
  40  |   const button = page.getByRole('button', { name: '提交补充', exact: true }); await expect(button).toBeDisabled();
  41  |   await page.screenshot({ path: out + '/start-settling-disabled.png', fullPage: true }); releaseArchive?.();
  42  |   await expect(button).toBeEnabled(); await button.focus(); await page.keyboard.press('Enter'); await expect.poll(async () => (await inputs(page)).some(input => input.kind === 'supplement' && input.acceptedAt !== null)).toBe(true);
  43  |   await page.getByRole('button', { name: '停止当前工作区任务' }).click(); await page.request.post('/__level05/release'); await expect(page.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible();
  44  |   await writeFile(out + '/start-settling-disabled.json', JSON.stringify({ externalOrigin: 'test', actualDispatchedCalls: 1, archiveReadHeldDuringStart: true, buttonInitiallyDisabled: true, sameRunButtonEnabledAfterArchiveSettled: true, ordinaryKeyboardSupplementAccepted: true, noArtificialRealProviderDelay: true }, null, 2));
  45  | });
  46  | 
  47  | test('browser enforces 3 supplements, 3 queued inputs, Unicode 2000 and three automatic successors without chain reset', async ({ page }) => {
  48  |   test.setTimeout(120000); await setup(page); const before = await state(page);
  49  |   await page.request.post('/__level05/boundary-plan', { data: { hold: true, steps: Array.from({ length: 8 }, (_, index) => ({ text: `ordinary-complete-${index}` })) } });
  50  |   await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click(); await expect.poll(async () => (await state(page)).calls).toBe(before.calls + 1);
  51  |   const text = page.getByRole('textbox', { name: '补充文本', exact: true });
  52  |   await text.fill('🙂'.repeat(2001)); await expect(page.getByRole('button', { name: '提交补充', exact: true })).toBeDisabled(); expect(await text.inputValue()).toBe('🙂'.repeat(2001)); expect((await inputs(page)).filter(input => input.kind === 'supplement')).toHaveLength(0);
  53  |   for (const value of ['🙂'.repeat(2000), '独立补充二', '独立补充三']) { await text.fill(value); await page.getByRole('button', { name: '提交补充', exact: true }).click(); await expect.poll(async () => (await inputs(page)).some(input => input.text === value && input.acceptedAt !== null)).toBe(true); }
  54  |   await text.fill('保留第四条补充'); await page.getByRole('button', { name: '提交补充', exact: true }).click(); expect(await text.inputValue()).toBe('保留第四条补充'); expect((await inputs(page)).filter(input => input.kind === 'supplement' && input.acceptedAt !== null)).toHaveLength(3);
  55  |   for (const value of ['队列一', '队列二', '队列三']) await queue(page, value);
  56  |   await page.getByRole('textbox', { name: '后续任务文本' }).fill('保留第四条队列'); await page.getByRole('button', { name: '加入后续队列', exact: true }).click(); expect(await page.getByRole('textbox', { name: '后续任务文本' }).inputValue()).toBe('保留第四条队列');
  57  |   expect((await inputs(page)).filter(input => input.kind === 'followUp' && input.acceptedAt !== null)).toHaveLength(3);
  58  |   await page.screenshot({ path: out + '/capacity-accepted.png', fullPage: true });
  59  |   // Initial ordinary response is saved, then all three supplements become separate
  60  |   // user messages on the same Run's next model request.
  61  |   await page.request.post('/__level05/release-once'); await expect.poll(async () => (await state(page)).calls).toBe(before.calls + 2);
  62  |   const second = (await state(page)).requests.at(-1) as { role: string; content: string }[];
  63  |   expect(second.filter(message => message.role === 'user').slice(-3).map(message => message.content)).toEqual(['🙂'.repeat(2000), '独立补充二', '独立补充三']);
  64  |   await page.request.post('/__level05/release-once'); await expect.poll(async () => (await state(page)).calls).toBe(before.calls + 3);
  65  |   await queue(page, '追加仍不重置链上限');
  66  |   for (const calls of [before.calls + 4, before.calls + 5]) { await page.request.post('/__level05/release-once'); await expect.poll(async () => (await state(page)).calls).toBe(calls); }
  67  |   await page.request.post('/__level05/release'); await expect(page.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 30000 });
  68  |   const final = await inputs(page); expect(final.find(input => input.text === '追加仍不重置链上限')?.state).toBe('paused'); expect((await state(page)).calls).toBe(before.calls + 5);
  69  |   expect((await stored(page, 'sessionRuns')).length).toBe(4);
  70  |   await writeFile(out + '/capacity.json', JSON.stringify({ supplements: 3, followUps: 3, maxCodePoints: 2000, separateUsers: true, automaticSuccessors: 3, actualRuns: 4, modelCalls: 5, appendedPaused: true }, null, 2));
  71  | });
  72  | 
  73  | test('browser stops a two-tool batch after its first dispatched tool without saving a partial history group', async ({ page }) => {
  74  |   await setup(page); const before = await state(page);
  75  |   await page.request.post('/__level05/boundary-plan', { data: { holdTool: true, steps: [{ urls: Object.values(BUILD_LOOP_URLS) }, { text: 'must never dispatch' }] } });
  76  |   await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click(); await expect.poll(async () => (await state(page)).tools.length).toBe(before.tools.length + 1);
  77  |   await page.getByRole('button', { name: '停止当前工作区任务' }).click(); await page.request.post('/__level05/release-tool'); await expect(page.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 30000 });
  78  |   const after = await state(page); expect(after.tools.length).toBe(before.tools.length + 1); expect(after.calls).toBe(before.calls + 1); expect(await stored(page, 'sessionGroups')).toEqual([]);
  79  |   await page.screenshot({ path: out + '/partial-tool-stop.png', fullPage: true }); await writeFile(out + '/partial-tool-stop.json', JSON.stringify({ modelCalls: 1, tools: 1, plannedTools: 2, savedGroups: 0 }, null, 2));
  80  | });
  81  | 
  82  | test('browser absent beyond the real reconnect grace interrupts the Run and leaves queue paused for manual continuation', async ({ page, context }) => {
  83  |   test.setTimeout(100000); await setup(page); const before = await state(page);
  84  |   await page.request.post('/__level05/boundary-plan', { data: { hold: true, steps: [{ text: 'late complete response' }] } }); await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click(); await expect.poll(async () => (await state(page)).calls).toBe(before.calls + 1); await queue(page, '长失联后仅手动继续');
  85  |   const runs = await stored(page, 'sessionRuns'); const started = Date.now(); await page.close();
  86  |   await new Promise(resolve => setTimeout(resolve, 47000));
  87  |   await context.request.post('http://127.0.0.1:30905/__level05/release');
  88  |   const reopened = await context.newPage(); await reopened.goto('/'); await expect(reopened.getByRole('region', { name: '第五关工作区' })).toBeVisible(); await reopened.getByRole('tab', { name: 'Session 会话', exact: true }).click();
  89  |   await expect(reopened.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 30000 });
  90  |   await expect(reopened.locator('.session-pending').filter({ hasText: '长失联后仅手动继续' })).toContainText('暂停待处理');
  91  |   expect((await state(reopened)).calls).toBe(before.calls + 1); expect((await stored(reopened, 'sessionRuns')).map(value => (value as { runId: string }).runId)).toEqual(runs.map(value => (value as { runId: string }).runId));
  92  |   const heads = await stored(reopened, 'sessionHeads'); expect(JSON.stringify(heads)).toContain('interrupted'); await reopened.screenshot({ path: out + '/long-disconnect.png', fullPage: true });
  93  |   await writeFile(out + '/long-disconnect.json', JSON.stringify({ actualAbsenceMs: Date.now() - started, productionDisconnectAfterMs: 15000, productionGraceMs: 30000, modelCalls: 1, sameRunIds: true, interrupted: true, queuePaused: true }, null, 2));
  94  | });
  95  | 
  96  | test('browser trace cleanup preserves complete history and tampered authentication remains readable but unverifiable after restore', async ({ page }) => {
  97  |   await setup(page); const before = await state(page); await page.request.post('/__level05/boundary-plan', { data: { steps: [{ text: '完整历史在轨迹清理后仍可读' }] } });
  98  |   await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click(); await expect.poll(async () => (await state(page)).calls).toBe(before.calls + 1); await expect(page.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 30000 });
  99  |   const tables = ['sessionHeads', 'sessionGroups', 'sessionEvidence', 'sessionBlobs']; const original: Record<string, unknown[]> = {}; for (const name of tables) original[name] = await stored(page, name);
  100 |   const runId = (await stored(page, 'sessionRuns'))[0] as { runId: string };
  101 |   await page.evaluate(async runId => { const path = '/src/workspace/store.ts'; const { IndexedWorkspace } = await import(path); const workspace = new IndexedWorkspace('agent-learning-workspace'); await workspace.clearTrace(runId); await workspace.close(); }, runId.runId);
  102 |   for (const name of tables) expect(await stored(page, name)).toEqual(original[name]);
  103 |   await page.evaluate(async () => { const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); }); const tx = db.transaction('sessionEvidence', 'readwrite'), store = tx.objectStore('sessionEvidence'); const records = await new Promise<{ authenticationTag: string }[]>(resolve => { const r = store.getAll(); r.onsuccess = () => resolve(r.result); }); for (const record of records) { record.authenticationTag = '0'.repeat(64); store.put(record); } await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); }); db.close(); });
  104 |   await page.request.post('/__level05/restart'); await page.reload(); await page.getByRole('button', { name: '建立新会话', exact: true }).click(); await page.getByRole('tab', { name: 'Session 会话', exact: true }).click(); await expect(page.getByRole('alert').filter({ hasText: '部分来源无法验证' })).toBeVisible(); await expect(page.getByLabel('真实保存的聊天')).toContainText('完整历史在轨迹清理后仍可读'); expect((await state(page)).calls).toBe(before.calls + 1);
  105 |   await page.screenshot({ path: out + '/tampered-readable.png', fullPage: true }); await writeFile(out + '/trace-corruption.json', JSON.stringify({ clearTracePreservedTables: tables, tamperedAuthenticationRejected: true, historyReadable: true, restoreModelCalls: 0 }, null, 2));
  106 | });
  107 | 
  108 | test('browser reconnect and stop win against an already claimed successor waiting at consumption acknowledgement', async ({ page, context }) => {
  109 |   test.setTimeout(90000); await setup(page); const before = await state(page); let firstRun = '', claimedRun = '', releaseAck: (() => void) | undefined;
  110 |   const ackGate = new Promise<void>(resolve => { releaseAck = resolve; });
  111 |   await context.route('**/consumptions/*/confirm', async route => { const body = route.request().postDataJSON(); const runId = body.connection.runId; if (!firstRun) firstRun = runId; else if (runId !== firstRun) { claimedRun = runId; await ackGate; } await route.continue().catch(() => undefined); });
  112 |   await page.request.post('/__level05/boundary-plan', { data: { hold: true, steps: [{ text: '前序完整结束' }, { text: 'claimed successor must not dispatch after stop' }] } });
  113 |   await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click(); await expect.poll(async () => (await state(page)).calls).toBe(before.calls + 1); await queue(page, '领取后与重连停止竞态'); await page.request.post('/__level05/release'); await expect.poll(() => claimedRun).not.toBe('');
  114 |   const claimedInput = (await inputs(page)).find(input => input.text === '领取后与重连停止竞态'); expect(claimedInput?.state).toBe('consumed'); expect(claimedInput?.consumedByRunId).toBe(claimedRun); await expect(page.locator('.session-pending').filter({ hasText: '领取后与重连停止竞态' }).getByRole('button', { name: '撤回', exact: true })).toHaveCount(0);
  115 |   const other = await context.newPage(); await other.goto('/'); await expect(other.getByRole('button', { name: '停止当前工作区任务' })).toBeVisible();
  116 |   // Establish the intended winner at the actual protocol boundary before releasing the old ACK.
> 117 |   const stopped = other.waitForResponse(response => new URL(response.url()).pathname.endsWith('/stop') && response.ok());
      |                         ^ TimeoutError: page.waitForResponse: Timeout 15000ms exceeded while waiting for event "response"
  118 |   await other.getByRole('button', { name: '停止当前工作区任务' }).click(); await stopped; releaseAck?.();
  119 |   await expect(other.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 30000 }); expect((await state(other)).calls).toBe(before.calls + 1);
  120 |   expect(claimedRun).not.toBe(firstRun); const rows = await stored(other, 'sessionRuns'); expect(rows.some(value => (value as { runId: string }).runId === claimedRun)).toBe(true);
  121 |   await other.screenshot({ path: out + '/claimed-reconnect-stop.png', fullPage: true }); await writeFile(out + '/claimed-reconnect-stop.json', JSON.stringify({ predecessorRun: firstRun, claimedRun, realConsumptionAckHeld: true, reconnectThenStop: true, claimedInputCannotWithdraw: true, claimedInputRunId: claimedInput?.consumedByRunId, lateOldAckNoDispatch: true, modelCalls: 1 }, null, 2)); await other.close();
  122 | });
  123 | 
  124 | 
  125 | test('n02 browser 3+1 rejection: refresh/remove has zero withdraw, rebind/preview continues only selected paused task', async ({ page }) => {
  126 |   await setup(page); const before = await state(page); let withdrawals = 0;
  127 |   page.on('request', request => { if (new URL(request.url()).pathname.endsWith('/withdraw')) withdrawals++; });
  128 |   await page.request.post('/__level05/boundary-plan', { data: { hold: true, steps: [{ text: '原运行保存完成' }, { text: '只执行所选任务' }] } });
  129 |   await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click(); await expect.poll(async () => (await state(page)).calls).toBe(before.calls + 1);
  130 |   for (const text of ['选择继续这一项', '保留待办二', '保留待办三']) await queue(page, text);
  131 |   await page.getByRole('textbox', { name: '后续任务文本' }).fill('第四条拒绝后移除'); await page.getByRole('button', { name: '加入后续队列', exact: true }).click();
  132 |   const rejected = page.locator('.session-pending').filter({ hasText: '第四条拒绝后移除' });
  133 |   await expect(rejected).toHaveAttribute('data-acceptance', 'rejected'); await expect(rejected.getByRole('button', { name: '撤回', exact: true })).toHaveCount(0);
  134 |   const notice = page.getByRole('alert', { name: '会话操作反馈' }); await expect(notice).toContainText('容量上限'); await expect(notice.locator('pre')).not.toBeVisible();
  135 |   await notice.getByText('查看技术详情').click(); await expect(notice.locator('pre')).toContainText('SESSION_QUEUE_FULL'); await notice.getByText('查看技术详情').click();
  136 |   await page.screenshot({ path: out + '/n02-rejected-reason.png', fullPage: true });
  137 |   await page.reload(); await page.getByRole('tab', { name: 'Session 会话', exact: true }).click();
  138 |   await expect(rejected).toHaveAttribute('data-acceptance', 'rejected'); await rejected.getByRole('button', { name: '移除草稿', exact: true }).click(); await expect(rejected).toHaveCount(0);
  139 |   await page.request.post('/__level05/release'); await expect(page.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 30000 });
  140 |   await page.reload(); await page.getByRole('tab', { name: 'Session 会话', exact: true }).click(); await expect(rejected).toHaveCount(0); expect(withdrawals).toBe(0);
  141 |   const selected = page.locator('.session-pending').filter({ hasText: '选择继续这一项' }); await expect(selected).toContainText('暂停待处理');
  142 |   expect((await state(page)).calls).toBe(before.calls + 1);
  143 |   await page.getByRole('tab', { name: '内核编辑', exact: true }).click(); await page.getByText('凭据与配置文件', { exact: true }).click(); await page.getByRole('textbox', { name: 'API key model', exact: true }).fill('explicit-test-only-rebind-key'); await page.getByRole('button', { name: '绑定当前会话', exact: true }).click(); await expect(page.getByText('后端会话已绑定。')).toBeVisible();
  144 |   await page.getByRole('tab', { name: 'Session 会话', exact: true }).click(); await selected.getByRole('button', { name: '预览并手动继续', exact: true }).click();
  145 |   const dialog = page.getByRole('dialog', { name: '确认手动继续' }); await expect(dialog).toContainText('选择继续这一项'); expect((await state(page)).calls).toBe(before.calls + 1);
  146 |   await page.screenshot({ path: out + '/n02-selected-preview.png', fullPage: true }); await dialog.getByRole('button', { name: '确认以当前配置手动继续' }).click(); await expect(dialog).not.toBeVisible();
  147 |   await expect.poll(async () => (await state(page)).calls).toBe(before.calls + 2); await expect(page.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 30000 });
  148 |   const final = await inputs(page); expect(final.filter(input => input.kind === 'followUp' && input.state === 'paused').map(input => input.text).sort()).toEqual(['保留待办三', '保留待办二'].sort());
  149 |   expect(final.find(input => input.text === '选择继续这一项')?.state).toBe('consumed'); expect(final.some(input => input.text === '第四条拒绝后移除')).toBe(false);
  150 |   await page.screenshot({ path: out + '/n02-selected-complete.png', fullPage: true });
  151 |   await writeFile(out + '/n02-rejection-refresh.json', JSON.stringify({ origin: 'test', acceptedFollowUps: 3, rejected: 1, withdrawalRequests: withdrawals, removedAfterTwoReloads: true, modelCallsBeforeContinue: 1, modelCallsAfterContinue: (await state(page)).calls - before.calls, pausedRemaining: 2, rebindPreviewExplicitContinue: true }, null, 2));
  152 | });
  153 | 
  154 | test('n02 browser lost submission queries original command after refresh without delete or redispatch', async ({ page }) => {
  155 |   await setup(page); const before = await state(page); const submissions: string[] = [], queries: string[] = []; let firstQuery = true;
  156 |   await page.route('**/api/v1/agent-sessions/*/inputs', async route => { submissions.push(route.request().postDataJSON().commandId); await route.fetch(); await route.abort('failed'); });
  157 |   await page.route('**/api/v1/agent-sessions/*/commands/*?*', async route => {
  158 |     const commandId = new URL(route.request().url()).pathname.split('/').at(-1)!; queries.push(commandId);
  159 |     if (firstQuery) { firstQuery = false; await route.fulfill({ json: { commandId, state: 'unknown', input: null, diagnostics: [] } }); } else await route.continue();
  160 |   });
  161 |   await page.getByRole('textbox', { name: '当前任务文本' }).fill('丢失响应仍只有一条'); await page.getByRole('button', { name: '准备输入（不启动）', exact: true }).click();
  162 |   const row = page.locator('.session-pending').filter({ hasText: '丢失响应仍只有一条' }); await expect(row).toHaveAttribute('data-acceptance', 'unknown');
  163 |   await expect(row.getByRole('button', { name: '移除草稿', exact: true })).toHaveCount(0); await expect(row.getByRole('button', { name: '重新提交草稿', exact: true })).toHaveCount(0);
  164 |   await page.reload(); await page.getByRole('tab', { name: 'Session 会话', exact: true }).click(); await expect(row.getByRole('button', { name: '查询原提交结果' })).toBeVisible();
  165 |   await page.screenshot({ path: out + '/n02-unknown-after-refresh.png', fullPage: true }); await row.getByRole('button', { name: '查询原提交结果' }).click(); await expect(row).toHaveAttribute('data-acceptance', 'accepted');
  166 |   expect(submissions).toHaveLength(1); expect(queries.length).toBeGreaterThanOrEqual(2); expect(new Set(queries)).toEqual(new Set(submissions)); expect((await inputs(page)).filter(input => input.text === '丢失响应仍只有一条')).toHaveLength(1); expect((await state(page)).calls).toBe(before.calls);
  167 |   await page.screenshot({ path: out + '/n02-unknown-reconciled.png', fullPage: true });
  168 |   await writeFile(out + '/n02-unknown.json', JSON.stringify({ origin: 'test', submissionCommandIds: submissions, queryCommandIds: queries, modelCalls: 0, inputs: 1, cannotDeleteUnknown: true }, null, 2));
  169 | });
  170 | 
  171 | 
  172 | test('n02 browser generation rejection queries reserved start before opening an editable credential panel', async ({ page }) => {
  173 |   await setup(page); const before = await state(page); let starts = 0, cancelledReservations = 0;
  174 |   page.on('request', request => { if (/start-commands.*\/cancel/.test(request.url())) cancelledReservations++; });
  175 |   await page.route('**/api/v1/agent-sessions/*/runs', async route => {
  176 |     starts++; await route.fulfill({ status: 400, json: { schemaVersion: '1.0.0', error: { code: 'SESSION_SCOPE', commandId: route.request().postDataJSON().commandId, currentInput: null, diagnostics: [{ code: 'SESSION_SCOPE', message: 'Existing credential binding generation has changed.', severity: 'error', source: 'configuration', path: [], retryable: false }] } } });
  177 |   });
  178 |   await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click();
  179 |   const notice = page.getByRole('alert', { name: '会话操作反馈' }); await expect(notice).toContainText('凭据已变更'); await expect(notice.locator('pre')).not.toBeVisible();
  180 |   await expect(page.getByRole('button', { name: '提交并启动当前任务', exact: true })).toBeDisabled();
  181 |   await page.getByRole('button', { name: '返回内核重新绑定', exact: true }).click(); await expect(page.getByRole('tab', { name: '内核编辑', exact: true })).toHaveAttribute('aria-selected', 'true');
  182 |   await page.getByText('凭据与配置文件', { exact: true }).click(); await expect(page.getByRole('textbox', { name: 'API key model', exact: true })).toBeEnabled();
  183 |   expect(cancelledReservations).toBe(1); expect(starts).toBe(1); expect((await state(page)).calls).toBe(before.calls); expect((await inputs(page)).filter(input => input.kind === 'initial')).toHaveLength(1);
  184 |   await page.screenshot({ path: out + '/n02-rebind-after-query.png', fullPage: true });
  185 |   await writeFile(out + '/n02-generation-rebind.json', JSON.stringify({ origin: 'test', controlledGenerationRejection: true, starts, cancelledReservations, credentialPanelEditableAfterQuery: true, retainedInputs: 1, modelCalls: 0 }, null, 2));
  186 | });
  187 | 
```