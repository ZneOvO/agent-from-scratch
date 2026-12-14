import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { Draft, CompletionSnapshot, ConversationRevision } from '@agent-learning/contracts';
import { composeState } from '../../../../apps/web/src/levels/compose';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { N08_KEY } from '../../../fixtures/n08/application';
import { COMPOSE_INPUTS, JSON_INSTRUCTION } from '../../../../packages/levels/src';
const evidence = resolve(process.env.N02_EVIDENCE_DIR ? process.env.N02_EVIDENCE_DIR + '/N08' : 'docs/work-products/v0.1-local-first-three/N08');
test.beforeAll(() => mkdirSync(evidence, { recursive: true }));
async function moduleTab(page: Page, module: 'LLM Call' | '消息组装' | 'read_webpage 工具', tab?: string) {
  await page.getByRole('button', { name: new RegExp('^' + module) }).click();
  if (tab) await page.getByRole('tab', { name: tab, exact: true }).click();
}
async function state(page: Page): Promise<{ requestCount: number; requests: { messages: { role: string; content: string }[]; max_tokens: number; model: string }[] }> { return (await page.request.get('/__n08/state')).json(); }
async function storage(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => { const request = indexedDB.open('agent-learning-workspace'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const all = async (name: string) => new Promise<unknown[]>((resolve, reject) => { const request = db.transaction(name).objectStore(name).getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const drafts = await all('drafts') as Draft[], snapshots = await all('completionSnapshots') as CompletionSnapshot[], heads = await all('conversationHeads') as {draftId: string; revisionId: string}[], revisions = await all('conversationRevisions') as ConversationRevision[];
    const draft = drafts.find(item => item.levelId === 'compose-messages')!; const head = heads.find(item => item.draftId === draft?.draftId); const conversation = revisions.find(item => item.revisionId === head?.revisionId)!;
    db.close(); return { draft, snapshots, conversation, revisions };
  });
}
async function enterSecond(page: Page) {
  await page.goto('/'); await expect(page.getByRole('button', { name: '打开目录', exact: true })).toBeEnabled(); await moduleTab(page, 'LLM Call', '配置');
  await page.getByLabel('服务地址', { exact: true }).fill('https://api.deepseek.com'); await page.getByLabel('模型名称', { exact: true }).fill('deepseek-flash'); await page.getByLabel('API key model').fill(N08_KEY); await page.getByRole('button', { name: '绑定当前会话' }).click();
  await expect(page.getByRole('tab', { name: '输入消息', exact: true })).toHaveAttribute('aria-selected', 'true'); await page.getByRole('button', { name: '运行并评测', exact: true }).click();
  await page.getByRole('button', { name: '进入下一关：组织消息' }).click(); await expect(page.getByRole('heading', { name: '组织消息', exact: true })).toBeVisible();
  await expect(page.getByLabel('服务地址', { exact: true })).toHaveValue('https://api.deepseek.com'); await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue('deepseek-flash');
  await expect.poll(async () => (await storage(page)).conversation?.history.length).toBe(0); await moduleTab(page, '消息组装', '组织消息');
}
test('four real-module rounds, same fourth evaluation, immutable completion, future-only automatic history and rollback', async ({ page, browser }) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await enterSecond(page); const baseline = (await state(page)).requestCount;
  await page.setViewportSize({ width: 1440, height: 1000 }); await page.screenshot({ path: resolve(evidence, '07-messages-docked.png'), fullPage: true }); await page.setViewportSize({ width: 390, height: 1600 }); await page.screenshot({ path: resolve(evidence, '08-messages-narrow.png'), fullPage: true }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); await page.setViewportSize({ width: 1440, height: 1050 }); await expect(page.getByLabel('系统提示词', { exact: true })).toHaveValue(''); await moduleTab(page, '消息组装', '组织消息'); await page.getByLabel('系统提示词', { exact: true }).fill('你是耐心的学习计划助手。');
  for (const round of [1, 2, 3]) {
    await expect(page.getByLabel('当前输入', { exact: true })).toHaveValue(COMPOSE_INPUTS[round - 1]!);
    await page.getByRole('button', { name: `运行第 ${round} 轮`, exact: true }).click();
    await moduleTab(page, '消息组装', '会话历史'); const add = page.getByRole('button', { name: '将回复加入历史', exact: true }); await expect(add).toBeEnabled();
    await expect(page.getByLabel('当前回复历史状态')).toContainText('本次完整回复尚未加入历史');
    await expect(page.getByText('本次输入和真实助手回复已各加入一次；下一次请求仍需手动点击。', { exact: true })).toHaveCount(0);
    if (round === 3) await page.screenshot({ path: resolve(evidence, 'third-reply-unsaved.png'), fullPage: true });
    expect((await storage(page)).conversation.history).toHaveLength((round - 1) * 2); expect((await storage(page)).snapshots).toHaveLength(1);
    await add.click(); await expect(page.getByRole('tab', { name: round === 3 ? '输出格式' : '组织消息', exact: true })).toHaveAttribute('aria-selected', 'true'); await expect(page.getByRole('tab', { name: round === 3 ? '输出格式' : '组织消息', exact: true })).toBeFocused();
    await expect.poll(async () => (await storage(page)).conversation.history.length).toBe(round * 2);
    await expect(page.getByRole('tab', { name: round === 3 ? '输出格式' : '组织消息', exact: true })).toHaveAttribute('aria-selected', 'true');
  }
  await expect.poll(async () => (await storage(page)).draft.editorState.fieldValues['modules.v1.format']).toBe(true);
  const fourInputs = (await state(page)).requests.slice(baseline); expect(fourInputs.map(request => request.messages.length)).toEqual([2, 4, 6]);
  await moduleTab(page, '消息组装', '组织消息'); await page.getByLabel('系统提示词', { exact: true }).fill('你是耐心的学习计划助手。\n' + JSON_INSTRUCTION);
  await page.getByRole('button', { name: '检查方案与代码', exact: true }).click(); await expect(page.getByLabel('API 编译结果')).toContainText('查看与当前配置对应的 TypeScript');
  await page.screenshot({ path: resolve(evidence, 'fourth-before.png'), fullPage: true });
  await page.getByRole('button', { name: '运行第 4 轮并评测', exact: true }).click();
  await expect(page.getByLabel('自动拼装会话历史')).toBeChecked(); await expect(page.getByLabel('学习计划卡片')).toContainText('认识变量'); await expect(page.getByLabel('学习计划卡片')).toContainText('Python入门');
  await expect.poll(async () => (await storage(page)).snapshots.length).toBe(2);
  const passed = (await storage(page)).snapshots.find(item => item.levelId === 'compose-messages')!;
  expect(passed.evaluationSnapshot.fixedInput.messages).toHaveLength(8); expect(passed.evaluationSnapshot.solution.agents[0]!.flow.nodes[0]!.config.autoHistory).toBe(false);
  expect((await storage(page)).conversation.history).toHaveLength(6); expect((await state(page)).requestCount - baseline).toBe(4);
  await page.screenshot({ path: resolve(evidence, 'plan-completed.png'), fullPage: true });
  await moduleTab(page, '消息组装', '组织消息'); await page.getByLabel('当前输入', { exact: true }).fill('wrong-json'); await page.getByRole('button', { name: '运行第 4 轮并评测', exact: true }).click();
  await expect.poll(async () => (await storage(page)).conversation.history.length).toBe(8); await expect(page.getByLabel('学习计划卡片')).toContainText('sessionsPerWeek'); expect((await storage(page)).snapshots).toContainEqual(passed);
  await expect(page.getByLabel('当前回复历史状态')).toContainText('本次输入和真实助手回复已各加入一次');
  const previousCount = (await state(page)).requestCount;
  await moduleTab(page, '消息组装', '会话历史'); await page.getByLabel('自动拼装会话历史').uncheck(); await moduleTab(page, '消息组装', '组织消息'); await moduleTab(page, '消息组装', '会话历史'); await page.getByLabel('自动拼装会话历史').check(); await moduleTab(page, '消息组装', '组织消息'); expect((await storage(page)).conversation.history).toHaveLength(8); expect((await state(page)).requestCount).toBe(previousCount);
  await moduleTab(page, '消息组装', '会话历史'); await page.getByLabel('自动拼装会话历史').uncheck(); await moduleTab(page, '消息组装', '组织消息');
  await moduleTab(page, '消息组装', '组织消息'); await page.getByLabel('当前输入', { exact: true }).fill('slow-late'); await page.getByRole('button', { name: '运行第 4 轮并评测', exact: true }).click();
  await expect.poll(async () => (await state(page)).requestCount).toBe(previousCount + 1);
  await moduleTab(page, '消息组装', '会话历史'); await page.getByLabel('自动拼装会话历史').check(); await moduleTab(page, '消息组装', '组织消息'); await expect(page.getByRole('button', { name: '运行第 4 轮并评测', exact: true })).toBeEnabled();
  await expect.poll(async () => composeState((await storage(page)).draft).attempts.at(-1)?.complete).toBe(true); expect((await storage(page)).conversation.history).toHaveLength(8);
  await moduleTab(page, '消息组装', '组织消息'); await page.getByLabel('当前输入', { exact: true }).fill('disconnect'); await page.getByRole('button', { name: '运行第 4 轮并评测', exact: true }).click();
  await expect.poll(async () => composeState((await storage(page)).draft).attempts.at(-1)?.complete).toBe(false); expect((await storage(page)).conversation.history).toHaveLength(8);
  let releasePreparing: (() => Promise<void>) | undefined;
  await page.route('**/api/v1/evaluations/*', async route => { if (route.request().method() !== 'GET' || releasePreparing) { await route.continue(); return; } const response = await route.fetch(); await new Promise<void>(resolve => { releasePreparing = async () => { await route.fulfill({ response }); resolve(); }; }); });
  await moduleTab(page, '消息组装', '组织消息'); await page.getByLabel('当前输入', { exact: true }).fill('slow-late'); await page.getByRole('button', { name: '运行第 4 轮并评测', exact: true }).click();
  await expect(page.getByRole('button', { name: '停止评测', exact: true })).toBeVisible(); await expect.poll(async () => Boolean(releasePreparing)).toBe(true);
  await moduleTab(page, '消息组装', '会话历史'); await page.getByRole('button', { name: '恢复尝试 2 的发送前消息', exact: true }).click();
  await moduleTab(page, '消息组装', '组织消息'); await expect(page.getByLabel('当前输入', { exact: true })).toHaveValue(COMPOSE_INPUTS[1]);
  await releasePreparing!(); await page.unroute('**/api/v1/evaluations/*');
  await expect.poll(async () => (await storage(page)).conversation.generation).toBe(1); await page.waitForTimeout(2100);
  expect((await storage(page)).conversation.history).toHaveLength(2); await expect(page.getByRole('tab', { name: '输出格式', exact: true })).toBeVisible(); expect(composeState((await storage(page)).draft).attempts.length).toBe(8); expect((await storage(page)).snapshots).toContainEqual(passed);
  await page.screenshot({ path: resolve(evidence, 'rollback-retains-records.png'), fullPage: true });
  await page.reload(); await page.getByRole('button', { name: '打开目录', exact: true }).click(); await page.getByRole('button', { name: /02.*组织消息/ }).click(); await moduleTab(page, '消息组装', '组织消息');
  await expect(page.getByLabel('当前输入', { exact: true })).toHaveValue(COMPOSE_INPUTS[1]); expect((await storage(page)).conversation.history).toHaveLength(2);
  expect(errors).toEqual([]); const persisted = await storage(page); expect(JSON.stringify(persisted)).not.toContain(N08_KEY);
  writeFileSync(resolve(evidence, 'browser-observations.json'), JSON.stringify({ testedCommit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim(), browser: browser.version(), node: process.version, fourRoundRequestMessageCounts: [2,4,6,8], fourthExtraCalls: 0, manualPairs: 3, autoDoesNotBackfillPassingReply: true, wrongCompleteAdded: true, togglesNeverCall: true, midflightEnableOnlyFuture: true, partialNeverAdded: true, rollbackGeneration: persisted.conversation.generation, historyAfterRollback: persisted.conversation.history.length, retainedAttempts: composeState(persisted.draft).attempts.length, immutablePassingSnapshot: true, reloadRestored: true, pageErrors: errors, realProviderCalls: 0 }, null, 2));
});
test('rollback waits for a pending start handle, limits produce zero calls and narrow layout is usable', async ({ page }) => {
  await enterSecond(page); await moduleTab(page, '消息组装', '组织消息'); await page.getByLabel('系统提示词', { exact: true }).fill('学习助手'); await page.getByRole('button', { name: '运行第 1 轮', exact: true }).click(); await moduleTab(page, '消息组装', '会话历史'); await expect(page.getByRole('button', { name: '将回复加入历史', exact: true })).toBeEnabled();
  const original = (await storage(page)).conversation; const baseline = (await state(page)).requestCount;
  await moduleTab(page, '消息组装', '组织消息'); await page.getByLabel('系统提示词', { exact: true }).fill('🙂'.repeat(2001)); await page.getByRole('button', { name: '运行第 1 轮', exact: true }).click(); await expect(page.getByText(/system 超过 2,000/)).toBeVisible();
  await moduleTab(page, '消息组装', '组织消息'); await page.getByLabel('系统提示词', { exact: true }).fill('学习助手'); await moduleTab(page, '消息组装', '组织消息'); await page.getByLabel('当前输入', { exact: true }).fill('🙂'.repeat(2001)); await page.getByRole('button', { name: '运行第 1 轮', exact: true }).click(); await expect(page.getByText(/没有截断，也没有发送模型请求/)).toBeVisible(); expect((await state(page)).requestCount).toBe(baseline);
  await moduleTab(page, '消息组装', '组织消息'); await page.getByLabel('当前输入', { exact: true }).fill('slow-late');
  let release: (() => Promise<void>) | undefined;
  await page.route('**/api/v1/runs', async route => { const response = await route.fetch(); await new Promise<void>(resolve => { release = async () => { await route.fulfill({ response }); resolve(); }; }); });
  await page.getByRole('button', { name: '运行第 1 轮', exact: true }).click(); await expect.poll(async () => Boolean(release)).toBe(true);
  await moduleTab(page, '消息组装', '会话历史'); await page.getByRole('button', { name: '恢复尝试 1 的发送前消息', exact: true }).click(); expect((await storage(page)).conversation.generation).toBe(0); await release!();
  await expect.poll(async () => (await storage(page)).conversation.generation).toBe(1); await page.waitForTimeout(2100);
  const restored = await storage(page); expect(restored.conversation.currentInput).toBe(original.currentInput); expect(restored.conversation.history).toHaveLength(0); expect(composeState(restored.draft).attempts[0]!.bindings[0]).toMatchObject({ model: 'deepseek-flash', endpoint: 'https://api.deepseek.com', options: {} }); expect(composeState(restored.draft).attempts).toHaveLength(2); expect(composeState(restored.draft).attempts[1]!.complete).toBe(false);
  expect((await state(page)).requestCount).toBe(baseline + 1);
  await page.setViewportSize({ width: 420, height: 950 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true); await page.screenshot({ path: resolve(evidence, 'narrow-pending-rollback.png'), fullPage: true });
});

test('a hidden message module processes its reply but a failed history save cannot advance', async ({ page }) => {
  await enterSecond(page); await page.getByLabel('系统提示词', { exact: true }).fill('学习助手');
  const before = (await state(page)).requestCount;
  await page.getByRole('button', { name: '运行第 1 轮', exact: true }).click();
  await moduleTab(page, 'LLM Call', '配置');
  await expect.poll(async () => composeState((await storage(page)).draft).attempts[0]?.complete).toBe(true);
  await expect(page.getByRole('tab', { name: '配置', exact: true })).toHaveAttribute('aria-selected', 'true');
  await moduleTab(page, '消息组装', '会话历史');
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args: Parameters<IDBObjectStore['add']>) {
      if (this.name === 'conversationRevisions' && args[0]?.teachingRound === 2 && args[0]?.history?.length === 2) { IDBObjectStore.prototype.add = original; throw new DOMException('Test failure of the combined history and advancement write', 'QuotaExceededError'); }
      return original.apply(this, args);
    };
  });
  await page.getByRole('button', { name: '将回复加入历史', exact: true }).click();
  await expect(page.getByText('历史未能保存。请保留页面并重试；不会重新调用模型。', { exact: true })).toBeVisible();
  expect((await storage(page)).conversation.teachingRound).toBe(1); expect((await storage(page)).conversation.history).toHaveLength(0); expect((await storage(page)).conversation.sourceRunIds).toHaveLength(0); expect(composeState((await storage(page)).draft).attempts[0]?.applied).not.toBe(true);
  await page.getByRole('button', { name: '将回复加入历史', exact: true }).click();
  await expect(page.getByRole('tab', { name: '组织消息', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect.poll(async () => (await storage(page)).conversation.teachingRound).toBe(2);
  expect((await storage(page)).conversation.history).toHaveLength(2); expect((await state(page)).requestCount).toBe(before + 1);
});
