import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { DraftSchema, SessionInputSchema } from '@agent-learning/contracts';
import { importBuildLoopToSession, sessionRoundReference, BUILD_LOOP_URLS } from '../../../../packages/levels/src';
const out = process.env.LEVEL05_EVIDENCE_DIR ? process.env.LEVEL05_EVIDENCE_DIR + '/boundaries' : 'docs/work-products/level-05-session-control/g01/browser-boundaries';
async function stored(page: Page, name: string) {
  return page.evaluate(async name => { const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); }); const values = await new Promise<unknown[]>(resolve => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => resolve(r.result); }); db.close(); return values; }, name);
}
async function setup(page: Page) {
  await page.goto('/');
  const establish = page.getByRole('button', { name: '建立新会话', exact: true }), directory = page.getByRole('button', { name: '打开目录' });
  await expect.poll(async () => await establish.isVisible() || await directory.isEnabled()).toBe(true);
  if (await establish.isVisible()) await establish.click();
  await expect(directory).toBeEnabled();
  const snapshot = await (await page.request.get('/__level05/seed')).json();
  await page.evaluate(async snapshot => { const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); }); const tx = db.transaction(['completionSnapshots', 'progress'], 'readwrite'); tx.objectStore('completionSnapshots').put(snapshot); tx.objectStore('progress').put({ levelId: 'build-loop', completedSnapshotIds: [snapshot.snapshotId], acceptedEvaluationIds: [snapshot.evaluationId], unlockedCapabilities: snapshot.rewards, updatedAt: snapshot.createdAt }); await new Promise<void>(resolve => { tx.oncomplete = () => resolve(); }); db.close(); localStorage.setItem('agent-learning-selected-level', 'build-loop'); }, snapshot);
  await page.reload(); await page.getByRole('button', { name: '进入下一关：会话与运行控制', exact: true }).click(); await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible();
  const draft = DraftSchema.parse((await stored(page, 'drafts')).find(value => (value as { levelId: string }).levelId === 'session-control')); draft.solution = sessionRoundReference(importBuildLoopToSession(snapshot), 5); draft.editorState.fieldValues.sessionRound = 5;
  await page.evaluate(async encoded => { const draft = JSON.parse(encoded); const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); }); const tx = db.transaction('drafts', 'readwrite'); tx.objectStore('drafts').put(draft); await new Promise<void>(resolve => { tx.oncomplete = () => resolve(); }); db.close(); }, JSON.stringify(draft)); await page.reload();
  await page.getByRole('tab', { name: '内核编辑', exact: true }).click(); await page.getByText('凭据与配置文件', { exact: true }).click(); await page.getByRole('textbox', { name: 'API key model', exact: true }).fill('explicit-test-only-boundary-key'); await page.getByRole('button', { name: '绑定当前会话', exact: true }).click(); await expect(page.getByText('后端会话已绑定。')).toBeVisible();
  await page.getByRole('tab', { name: 'Session 会话', exact: true }).click(); await page.getByRole('button', { name: '新建会话', exact: true }).click(); await page.getByRole('dialog').getByLabel('会话名称').fill('边界 A'); await page.getByRole('dialog').getByRole('button', { name: '确认保存' }).click(); await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.getByRole('textbox', { name: '当前任务文本' }).fill('边界测试'); await mkdir(out, { recursive: true });
}
const state = async (page: Page) => (await (await page.request.get('/__level05/state')).json()) as { calls: number; requests: unknown[]; tools: string[] };
const inputs = async (page: Page) => (await stored(page, 'sessionInputs')).map(value => SessionInputSchema.parse(value));
async function queue(page: Page, text: string) { await page.getByRole('textbox', { name: '后续任务文本' }).fill(text); await page.getByRole('button', { name: '加入后续队列', exact: true }).click(); await expect.poll(async () => (await inputs(page)).some(input => input.text === text && input.acceptedAt !== null)).toBe(true); }

test('dispatched model can coexist with a temporarily disabled manual button until the start action settles', async ({ page }) => {
  await setup(page); const before = await state(page); let held = false, releaseArchive: (() => void) | undefined;
  const archiveGate = new Promise<void>(resolve => { releaseArchive = resolve; });
  await page.route('**/api/v1/agent-sessions/*?workspaceId=*', async route => {
    if (/^\/api\/v1\/agent-sessions\/[^/]+$/.test(new URL(route.request().url()).pathname) && (await state(page)).calls > before.calls && !held) { held = true; await archiveGate; }
    await route.continue();
  });
  await page.request.post('/__level05/boundary-plan', { data: { hold: true, steps: [{ text: 'actual response' }] } });
  await page.getByRole('textbox', { name: '补充文本', exact: true }).fill('启动动作落定后的真实普通入口');
  await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click();
  await expect.poll(async () => (await state(page)).calls).toBe(before.calls + 1); await expect.poll(() => held).toBe(true);
  const button = page.getByRole('button', { name: '提交补充', exact: true }); await expect(button).toBeDisabled();
  await page.screenshot({ path: out + '/start-settling-disabled.png', fullPage: true }); releaseArchive?.();
  await expect(button).toBeEnabled(); await button.focus(); await page.keyboard.press('Enter'); await expect.poll(async () => (await inputs(page)).some(input => input.kind === 'supplement' && input.acceptedAt !== null)).toBe(true);
  await page.getByRole('button', { name: '停止当前工作区任务' }).click(); await page.request.post('/__level05/release'); await expect(page.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible();
  await writeFile(out + '/start-settling-disabled.json', JSON.stringify({ externalOrigin: 'test', actualDispatchedCalls: 1, archiveReadHeldDuringStart: true, buttonInitiallyDisabled: true, sameRunButtonEnabledAfterArchiveSettled: true, ordinaryKeyboardSupplementAccepted: true, noArtificialRealProviderDelay: true }, null, 2));
});

test('browser enforces 3 supplements, 3 queued inputs, Unicode 2000 and three automatic successors without chain reset', async ({ page }) => {
  test.setTimeout(120000); await setup(page); const before = await state(page);
  await page.request.post('/__level05/boundary-plan', { data: { hold: true, steps: Array.from({ length: 8 }, (_, index) => ({ text: `ordinary-complete-${index}` })) } });
  await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click(); await expect.poll(async () => (await state(page)).calls).toBe(before.calls + 1);
  const text = page.getByRole('textbox', { name: '补充文本', exact: true });
  await text.fill('🙂'.repeat(2001)); await expect(page.getByRole('button', { name: '提交补充', exact: true })).toBeDisabled(); expect(await text.inputValue()).toBe('🙂'.repeat(2001)); expect((await inputs(page)).filter(input => input.kind === 'supplement')).toHaveLength(0);
  for (const value of ['🙂'.repeat(2000), '独立补充二', '独立补充三']) { await text.fill(value); await page.getByRole('button', { name: '提交补充', exact: true }).click(); await expect.poll(async () => (await inputs(page)).some(input => input.text === value && input.acceptedAt !== null)).toBe(true); }
  await text.fill('保留第四条补充'); await page.getByRole('button', { name: '提交补充', exact: true }).click(); expect(await text.inputValue()).toBe('保留第四条补充'); expect((await inputs(page)).filter(input => input.kind === 'supplement' && input.acceptedAt !== null)).toHaveLength(3);
  for (const value of ['队列一', '队列二', '队列三']) await queue(page, value);
  await page.getByRole('textbox', { name: '后续任务文本' }).fill('保留第四条队列'); await page.getByRole('button', { name: '加入后续队列', exact: true }).click(); expect(await page.getByRole('textbox', { name: '后续任务文本' }).inputValue()).toBe('保留第四条队列');
  expect((await inputs(page)).filter(input => input.kind === 'followUp' && input.acceptedAt !== null)).toHaveLength(3);
  await page.screenshot({ path: out + '/capacity-accepted.png', fullPage: true });
  // Initial ordinary response is saved, then all three supplements become separate
  // user messages on the same Run's next model request.
  await page.request.post('/__level05/release-once'); await expect.poll(async () => (await state(page)).calls).toBe(before.calls + 2);
  const second = (await state(page)).requests.at(-1) as { role: string; content: string }[];
  expect(second.filter(message => message.role === 'user').slice(-3).map(message => message.content)).toEqual(['🙂'.repeat(2000), '独立补充二', '独立补充三']);
  await page.request.post('/__level05/release-once'); await expect.poll(async () => (await state(page)).calls).toBe(before.calls + 3);
  await queue(page, '追加仍不重置链上限');
  for (const calls of [before.calls + 4, before.calls + 5]) { await page.request.post('/__level05/release-once'); await expect.poll(async () => (await state(page)).calls).toBe(calls); }
  await page.request.post('/__level05/release'); await expect(page.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 30000 });
  const final = await inputs(page); expect(final.find(input => input.text === '追加仍不重置链上限')?.state).toBe('paused'); expect((await state(page)).calls).toBe(before.calls + 5);
  expect((await stored(page, 'sessionRuns')).length).toBe(4);
  await writeFile(out + '/capacity.json', JSON.stringify({ supplements: 3, followUps: 3, maxCodePoints: 2000, separateUsers: true, automaticSuccessors: 3, actualRuns: 4, modelCalls: 5, appendedPaused: true }, null, 2));
});

test('browser stops a two-tool batch after its first dispatched tool without saving a partial history group', async ({ page }) => {
  await setup(page); const before = await state(page);
  await page.request.post('/__level05/boundary-plan', { data: { holdTool: true, steps: [{ urls: Object.values(BUILD_LOOP_URLS) }, { text: 'must never dispatch' }] } });
  await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click(); await expect.poll(async () => (await state(page)).tools.length).toBe(before.tools.length + 1);
  const timeline: {event:string;at:number}[] = [];
  page.on('request', request => { if(request.url().endsWith('/stop')) timeline.push({event:'stop-request-sent',at:Date.now()}); });
  const accepted = page.waitForResponse(response => response.url().endsWith('/stop') && response.request().method() === 'POST');
  timeline.push({event:'stop-click',at:Date.now()}); await page.getByRole('button', { name: '停止当前工作区任务' }).click();
  // This Session stop response acknowledges the cancellation marker, not cleanup.
  // Coordinator.stop returns immediately after stopRun; legacy cancel drain differs.
  try { const stopped = await accepted; expect(stopped.status()).toBe(200); expect(['stopping','cancelled']).toContain((await stopped.json()).state.status); timeline.push({event:'server-stop-accepted',at:Date.now()}); } finally { timeline.push({event:'release-tool',at:Date.now()}); await page.request.post('/__level05/release-tool'); } await mkdir(out,{recursive:true}); await writeFile(out+'/partial-tool-stop-timeline.json',JSON.stringify(timeline,null,2)); await expect(page.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 30000 });
  const after = await state(page); expect(after.tools.length).toBe(before.tools.length + 1); expect(after.calls).toBe(before.calls + 1); expect(await stored(page, 'sessionGroups')).toEqual([]);
  await page.screenshot({ path: out + '/partial-tool-stop.png', fullPage: true }); await writeFile(out + '/partial-tool-stop.json', JSON.stringify({ modelCalls: 1, tools: 1, plannedTools: 2, savedGroups: 0 }, null, 2));
});

test('browser absent beyond the real reconnect grace interrupts the Run and leaves queue paused for manual continuation', async ({ page, context }) => {
  test.setTimeout(100000); await setup(page); const before = await state(page);
  await page.request.post('/__level05/boundary-plan', { data: { hold: true, steps: [{ text: 'late complete response' }] } }); await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click(); await expect.poll(async () => (await state(page)).calls).toBe(before.calls + 1); await queue(page, '长失联后仅手动继续');
  const runs = await stored(page, 'sessionRuns'); const started = Date.now(); await page.close();
  await new Promise(resolve => setTimeout(resolve, 47000));
  await context.request.post('http://127.0.0.1:30905/__level05/release');
  const reopened = await context.newPage(); await reopened.goto('/'); await expect(reopened.getByRole('region', { name: '第五关工作区' })).toBeVisible(); await reopened.getByRole('tab', { name: 'Session 会话', exact: true }).click();
  await expect(reopened.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 30000 });
  await expect(reopened.locator('.session-pending').filter({ hasText: '长失联后仅手动继续' })).toContainText('暂停待处理');
  expect((await state(reopened)).calls).toBe(before.calls + 1); expect((await stored(reopened, 'sessionRuns')).map(value => (value as { runId: string }).runId)).toEqual(runs.map(value => (value as { runId: string }).runId));
  const heads = await stored(reopened, 'sessionHeads'); expect(JSON.stringify(heads)).toContain('interrupted'); await reopened.screenshot({ path: out + '/long-disconnect.png', fullPage: true });
  await writeFile(out + '/long-disconnect.json', JSON.stringify({ actualAbsenceMs: Date.now() - started, productionDisconnectAfterMs: 15000, productionGraceMs: 30000, modelCalls: 1, sameRunIds: true, interrupted: true, queuePaused: true }, null, 2));
});

test('browser trace cleanup preserves complete history and tampered authentication remains readable but unverifiable after restore', async ({ page }) => {
  await setup(page); const before = await state(page); await page.request.post('/__level05/boundary-plan', { data: { steps: [{ text: '完整历史在轨迹清理后仍可读' }] } });
  await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click(); await expect.poll(async () => (await state(page)).calls).toBe(before.calls + 1); await expect(page.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 30000 });
  const tables = ['sessionHeads', 'sessionGroups', 'sessionEvidence', 'sessionBlobs']; const original: Record<string, unknown[]> = {}; for (const name of tables) original[name] = await stored(page, name);
  const runId = (await stored(page, 'sessionRuns'))[0] as { runId: string };
  await page.evaluate(async runId => { const path = '/src/workspace/store.ts'; const { IndexedWorkspace } = await import(path); const workspace = new IndexedWorkspace('agent-learning-workspace'); await workspace.clearTrace(runId); await workspace.close(); }, runId.runId);
  for (const name of tables) expect(await stored(page, name)).toEqual(original[name]);
  await page.evaluate(async () => { const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('agent-learning-workspace'); r.onsuccess = () => resolve(r.result); }); const tx = db.transaction('sessionEvidence', 'readwrite'), store = tx.objectStore('sessionEvidence'); const records = await new Promise<{ authenticationTag: string }[]>(resolve => { const r = store.getAll(); r.onsuccess = () => resolve(r.result); }); for (const record of records) { record.authenticationTag = '0'.repeat(64); store.put(record); } await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); }); db.close(); });
  await page.request.post('/__level05/restart'); await page.reload(); await page.getByRole('button', { name: '建立新会话', exact: true }).click(); await page.getByRole('tab', { name: 'Session 会话', exact: true }).click(); await expect(page.getByRole('alert').filter({ hasText: '部分来源无法验证' })).toBeVisible(); await expect(page.getByLabel('真实保存的聊天')).toContainText('完整历史在轨迹清理后仍可读'); expect((await state(page)).calls).toBe(before.calls + 1);
  await page.screenshot({ path: out + '/tampered-readable.png', fullPage: true }); await writeFile(out + '/trace-corruption.json', JSON.stringify({ clearTracePreservedTables: tables, tamperedAuthenticationRejected: true, historyReadable: true, restoreModelCalls: 0 }, null, 2));
});

test('browser reconnect and stop win against an already claimed successor waiting at consumption acknowledgement', async ({ page, context }) => {
  test.setTimeout(90000); await setup(page); const before = await state(page); let firstRun = '', claimedRun = '', releaseAck: (() => void) | undefined;
  const ackGate = new Promise<void>(resolve => { releaseAck = resolve; });
  await context.route('**/consumptions/*/confirm', async route => { const body = route.request().postDataJSON(); const runId = body.connection.runId; if (!firstRun) firstRun = runId; else if (runId !== firstRun) { claimedRun = runId; console.log('claimed held ACK', body.connection); await ackGate; } await route.continue().catch(() => undefined); });
  await page.request.post('/__level05/boundary-plan', { data: { hold: true, steps: [{ text: '前序完整结束' }, { text: 'claimed successor must not dispatch after stop' }] } });
  await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click(); await expect.poll(async () => (await state(page)).calls).toBe(before.calls + 1); await queue(page, '领取后与重连停止竞态'); await page.request.post('/__level05/release'); await expect.poll(() => claimedRun).not.toBe('');
  const claimedInput = (await inputs(page)).find(input => input.text === '领取后与重连停止竞态'); expect(claimedInput?.state).toBe('consumed'); expect(claimedInput?.consumedByRunId).toBe(claimedRun); await expect(page.locator('.session-pending').filter({ hasText: '领取后与重连停止竞态' }).getByRole('button', { name: '撤回', exact: true })).toHaveCount(0);
  const other = await context.newPage();
  other.on('request', request => { if (/\/(stop|reconnect|cancel)$/.test(new URL(request.url()).pathname)) console.log('claimed boundary request', new URL(request.url()).pathname, request.postDataJSON()); });
  other.on('response', async response => { if (/\/(stop|reconnect|cancel)$/.test(new URL(response.url()).pathname)) console.log('claimed boundary response', response.status(), new URL(response.url()).pathname, await response.text()); });
  await other.goto('/'); await expect(other.getByRole('button', { name: '停止当前工作区任务' })).toBeVisible();
  // Establish the intended winner at the actual protocol boundary before releasing the old ACK.
  const stopped = other.waitForResponse(response => new URL(response.url()).pathname.endsWith('/stop'));
  await other.getByRole('button', { name: '停止当前工作区任务' }).click();
  try { const response = await stopped; expect(response.ok(), await response.text()).toBe(true); }
  catch (error) { console.log('claimed stop failure remote state', await other.evaluate(async workspaceId => (await fetch('/api/v1/workspaces/' + workspaceId + '/session-run', { headers: { 'x-agent-workspace-id': workspaceId } })).json(), claimedInput!.workspaceId)); throw error; }
  finally { releaseAck?.(); }
  await expect(other.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 30000 }); expect((await state(other)).calls).toBe(before.calls + 1);
  expect(claimedRun).not.toBe(firstRun); const rows = await stored(other, 'sessionRuns'); expect(rows.some(value => (value as { runId: string }).runId === claimedRun)).toBe(true);
  await other.screenshot({ path: out + '/claimed-reconnect-stop.png', fullPage: true }); await writeFile(out + '/claimed-reconnect-stop.json', JSON.stringify({ predecessorRun: firstRun, claimedRun, realConsumptionAckHeld: true, reconnectThenStop: true, claimedInputCannotWithdraw: true, claimedInputRunId: claimedInput?.consumedByRunId, lateOldAckNoDispatch: true, modelCalls: 1 }, null, 2)); await other.close();
});


test('n02 browser 3+1 rejection: refresh/remove has zero withdraw, rebind/preview continues only selected paused task', async ({ page }) => {
  await setup(page); const before = await state(page); let withdrawals = 0;
  page.on('request', request => { if (new URL(request.url()).pathname.endsWith('/withdraw')) withdrawals++; });
  await page.request.post('/__level05/boundary-plan', { data: { hold: true, steps: [{ text: '原运行保存完成' }, { text: '只执行所选任务' }] } });
  await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click(); await expect.poll(async () => (await state(page)).calls).toBe(before.calls + 1);
  for (const text of ['选择继续这一项', '保留待办二', '保留待办三']) await queue(page, text);
  await page.getByRole('textbox', { name: '后续任务文本' }).fill('第四条拒绝后移除'); await page.getByRole('button', { name: '加入后续队列', exact: true }).click();
  const rejected = page.locator('.session-pending').filter({ hasText: '第四条拒绝后移除' });
  await expect(rejected).toHaveAttribute('data-acceptance', 'rejected'); await expect(rejected.getByRole('button', { name: '撤回', exact: true })).toHaveCount(0);
  const notice = page.getByRole('alert', { name: '会话操作反馈' }); await expect(notice).toContainText('容量上限'); await expect(notice.locator('pre')).not.toBeVisible();
  await notice.getByText('查看技术详情').click(); await expect(notice.locator('pre')).toContainText('SESSION_QUEUE_FULL'); await notice.getByText('查看技术详情').click();
  await page.screenshot({ path: out + '/n02-rejected-reason.png', fullPage: true });
  await page.reload(); await page.getByRole('tab', { name: 'Session 会话', exact: true }).click();
  await expect(rejected).toHaveAttribute('data-acceptance', 'rejected'); await rejected.getByRole('button', { name: '移除草稿', exact: true }).click(); await expect(rejected).toHaveCount(0);
  await page.request.post('/__level05/release'); await expect(page.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 30000 });
  await page.reload(); await page.getByRole('tab', { name: 'Session 会话', exact: true }).click(); await expect(rejected).toHaveCount(0); expect(withdrawals).toBe(0);
  const selected = page.locator('.session-pending').filter({ hasText: '选择继续这一项' }); await expect(selected).toContainText('暂停待处理');
  expect((await state(page)).calls).toBe(before.calls + 1);
  await page.getByRole('tab', { name: '内核编辑', exact: true }).click(); await page.getByText('凭据与配置文件', { exact: true }).click(); await page.getByRole('textbox', { name: 'API key model', exact: true }).fill('explicit-test-only-rebind-key'); await page.getByRole('button', { name: '绑定当前会话', exact: true }).click(); await expect(page.getByText('后端会话已绑定。')).toBeVisible();
  await page.getByRole('tab', { name: 'Session 会话', exact: true }).click(); await selected.getByRole('button', { name: '预览并手动继续', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '确认手动继续' }); await expect(dialog).toContainText('选择继续这一项'); expect((await state(page)).calls).toBe(before.calls + 1);
  await page.screenshot({ path: out + '/n02-selected-preview.png', fullPage: true }); await dialog.getByRole('button', { name: '确认以当前配置手动继续' }).click(); await expect(dialog).not.toBeVisible();
  await expect.poll(async () => (await state(page)).calls).toBe(before.calls + 2); await expect(page.getByRole('button', { name: '停止当前工作区任务' })).not.toBeVisible({ timeout: 30000 });
  const final = await inputs(page); expect(final.filter(input => input.kind === 'followUp' && input.state === 'paused').map(input => input.text).sort()).toEqual(['保留待办三', '保留待办二'].sort());
  expect(final.find(input => input.text === '选择继续这一项')?.state).toBe('consumed'); expect(final.some(input => input.text === '第四条拒绝后移除')).toBe(false);
  await page.screenshot({ path: out + '/n02-selected-complete.png', fullPage: true });
  await writeFile(out + '/n02-rejection-refresh.json', JSON.stringify({ origin: 'test', acceptedFollowUps: 3, rejected: 1, withdrawalRequests: withdrawals, removedAfterTwoReloads: true, modelCallsBeforeContinue: 1, modelCallsAfterContinue: (await state(page)).calls - before.calls, pausedRemaining: 2, rebindPreviewExplicitContinue: true }, null, 2));
});

test('n02 browser lost submission queries original command after refresh without delete or redispatch', async ({ page }) => {
  await setup(page); const before = await state(page); const submissions: string[] = [], queries: string[] = []; let firstQuery = true;
  await page.route('**/api/v1/agent-sessions/*/inputs', async route => { submissions.push(route.request().postDataJSON().commandId); await route.fetch(); await route.abort('failed'); });
  await page.route('**/api/v1/agent-sessions/*/commands/*?*', async route => {
    const commandId = new URL(route.request().url()).pathname.split('/').at(-1)!; queries.push(commandId);
    if (firstQuery) { firstQuery = false; await route.fulfill({ json: { commandId, state: 'unknown', input: null, diagnostics: [] } }); } else await route.continue();
  });
  await page.getByRole('textbox', { name: '当前任务文本' }).fill('丢失响应仍只有一条'); await page.getByRole('button', { name: '准备输入（不启动）', exact: true }).click();
  const row = page.locator('.session-pending').filter({ hasText: '丢失响应仍只有一条' }); await expect(row).toHaveAttribute('data-acceptance', 'unknown');
  await expect(row.getByRole('button', { name: '移除草稿', exact: true })).toHaveCount(0); await expect(row.getByRole('button', { name: '重新提交草稿', exact: true })).toHaveCount(0);
  await page.reload(); await page.getByRole('tab', { name: 'Session 会话', exact: true }).click(); await expect(row.getByRole('button', { name: '查询原提交结果' })).toBeVisible();
  await page.screenshot({ path: out + '/n02-unknown-after-refresh.png', fullPage: true }); await row.getByRole('button', { name: '查询原提交结果' }).click(); await expect(row).toHaveAttribute('data-acceptance', 'accepted');
  expect(submissions).toHaveLength(1); expect(queries.length).toBeGreaterThanOrEqual(2); expect(new Set(queries)).toEqual(new Set(submissions)); expect((await inputs(page)).filter(input => input.text === '丢失响应仍只有一条')).toHaveLength(1); expect((await state(page)).calls).toBe(before.calls);
  await page.screenshot({ path: out + '/n02-unknown-reconciled.png', fullPage: true });
  await writeFile(out + '/n02-unknown.json', JSON.stringify({ origin: 'test', submissionCommandIds: submissions, queryCommandIds: queries, modelCalls: 0, inputs: 1, cannotDeleteUnknown: true }, null, 2));
});


test('n02 browser generation rejection queries reserved start before opening an editable credential panel', async ({ page }) => {
  await setup(page); const before = await state(page); let starts = 0, cancelledReservations = 0;
  page.on('request', request => { if (/start-commands.*\/cancel/.test(request.url())) cancelledReservations++; });
  await page.route('**/api/v1/agent-sessions/*/runs', async route => {
    starts++; await route.fulfill({ status: 400, json: { schemaVersion: '1.0.0', error: { code: 'SESSION_SCOPE', commandId: route.request().postDataJSON().commandId, currentInput: null, diagnostics: [{ code: 'SESSION_SCOPE', message: 'Existing credential binding generation has changed.', severity: 'error', source: 'configuration', path: [], retryable: false }] } } });
  });
  await page.getByRole('button', { name: '提交并启动当前任务', exact: true }).click();
  const notice = page.getByRole('alert', { name: '会话操作反馈' }); await expect(notice).toContainText('凭据已变更'); await expect(notice.locator('pre')).not.toBeVisible();
  await expect(page.getByRole('button', { name: '提交并启动当前任务', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '返回内核重新绑定', exact: true }).click(); await expect(page.getByRole('tab', { name: '内核编辑', exact: true })).toHaveAttribute('aria-selected', 'true');
  await page.getByText('凭据与配置文件', { exact: true }).click(); await expect(page.getByRole('textbox', { name: 'API key model', exact: true })).toBeEnabled();
  expect(cancelledReservations).toBe(1); expect(starts).toBe(1); expect((await state(page)).calls).toBe(before.calls); expect((await inputs(page)).filter(input => input.kind === 'initial')).toHaveLength(1);
  await page.screenshot({ path: out + '/n02-rebind-after-query.png', fullPage: true });
  await writeFile(out + '/n02-generation-rebind.json', JSON.stringify({ origin: 'test', controlledGenerationRejection: true, starts, cancelledReservations, credentialPanelEditableAfterQuery: true, retainedInputs: 1, modelCalls: 0 }, null, 2));
});
