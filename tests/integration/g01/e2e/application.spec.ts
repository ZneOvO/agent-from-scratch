import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FAKE_KEY } from '../../../fixtures/g01/mechanism';

const evidenceDir = resolve('docs/work-products/v0.1-local-first-three/G01');
test.beforeAll(() => { mkdirSync(evidenceDir, { recursive: true }); });
async function open(page: Page) {
  await page.goto('/'); await page.getByRole('button', { name: '建立新会话' }).click();
  await expect(page.getByRole('heading', { name: 'G01 临时机制关' })).toBeVisible();
  await page.getByRole('button', { name: '直接进入配置' }).click();
}
async function bind(page: Page) {
  const details = page.locator('details.credentials'); if (!await details.getAttribute('open')) await details.locator('summary').click();
  await page.getByLabel('API key model').fill(FAKE_KEY); await page.getByRole('button', { name: '绑定当前会话' }).click();
  await expect(page.getByText('后端会话已绑定。', { exact: true })).toBeVisible();
}
async function state(page: Page): Promise<{ requestCount: number; requests: { messages: { role: string; content: string }[] }[] }> { return (await page.request.get('/__g01/state')).json(); }
async function storage(page: Page) {
  return page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => { const request = indexedDB.open('agent-learning-workspace'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const values: Record<string, unknown[]> = {};
    for (const name of database.objectStoreNames) {
      if (name === 'credentialFileHandles') continue;
      values[name] = await new Promise<unknown[]>((resolve, reject) => { const request = database.transaction(name).objectStore(name).getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    }
    database.close(); return values;
  });
}
test('real HTTP browser: edit, refresh, code, one scored call, SSE, immutable completion and secret-free storage', async ({ page, browser }) => {
  const failures: string[] = []; page.on('pageerror', error => failures.push(error.message));
  const browserConsole: string[] = []; page.on('console', message => browserConsole.push(message.text()));
  await open(page); const initial = (await state(page)).requestCount;
  await page.getByLabel('模型名称').fill('draft-edited-model');
  await expect.poll(async () => JSON.stringify((await storage(page)).drafts)).toContain('draft-edited-model');
  await page.reload(); await expect(page.getByLabel('模型名称')).toHaveValue('draft-edited-model');
  await page.getByLabel('模型名称').fill('deepseek-flash'); await page.getByLabel('当前输入').fill('浏览器编辑的固定输入');
  await bind(page);
  const compileResponse = page.waitForResponse(response => response.url().endsWith('/api/v1/compile') && response.request().method() === 'POST');
  await page.getByRole('button', { name: '检查方案与代码' }).click();
  const compiled = (await (await compileResponse).json()).result;
  expect(compiled.ok).toBe(true); expect(compiled.sourceMap.entries.some((entry: { nodeId: string; code: unknown }) => entry.nodeId === 'call' && entry.code)).toBe(true);
  await page.getByRole('button', { name: '运行并评测', exact: true }).click();
  await expect.poll(async () => (await storage(page)).completionSnapshots?.length).toBe(1);
  const calls = await state(page); expect(calls.requestCount - initial).toBe(1); expect(calls.requests.at(-1)!.messages.at(-1)!.content).toBe('浏览器编辑的固定输入');
  const persisted = await storage(page); expect(JSON.stringify(persisted)).not.toContain(FAKE_KEY);
  const fixedSnapshot = persisted.completionSnapshots![0] as { evaluationSnapshot: { fixedInput: { task: { prompt: string } }; sourceMap: { entries: { nodeId: string; code: unknown }[] } } };
  expect(fixedSnapshot.evaluationSnapshot.fixedInput.task.prompt).toBe('浏览器编辑的固定输入');
  expect(fixedSnapshot.evaluationSnapshot.sourceMap.entries.filter(entry => entry.nodeId === 'call')).toEqual(compiled.sourceMap.entries.filter((entry: { nodeId: string }) => entry.nodeId === 'call'));
  const savedRun = persisted.runs![0] as { runId: string };
  const sse = await (await page.request.get(`/api/v1/runs/${savedRun.runId}/events?afterSeq=0`, { headers: { origin: 'http://127.0.0.1:3187' } })).text();
  expect(sse).toContain('node.started'); expect(sse).not.toContain(FAKE_KEY);
  expect(JSON.stringify(persisted.events)).toContain('node.started'); expect(JSON.stringify(persisted.events)).toContain('call');
  await page.screenshot({ path: resolve(evidenceDir, 'browser-completed.png'), fullPage: true });
  await page.getByLabel('模型名称').fill('later-unexecuted-draft');
  await expect.poll(async () => JSON.stringify((await storage(page)).drafts)).toContain('later-unexecuted-draft');
  expect((await storage(page)).completionSnapshots).toEqual(persisted.completionSnapshots);
  await page.reload(); await expect.poll(async () => (await storage(page)).completionSnapshots?.length).toBe(1); expect((await state(page)).requestCount).toBe(calls.requestCount);
  expect(failures).toEqual([]); expect(browserConsole.join('\n')).not.toContain(FAKE_KEY);
  writeFileSync(resolve(evidenceDir, 'browser-observations.json'), JSON.stringify({ testedCommit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim(), browser: browser.version(), node: process.version, requestsThisClick: 1, actualMessages: calls.requests.at(-1)!.messages, completionSnapshots: persisted.completionSnapshots?.length, persistedStores: Object.keys(persisted), sourceMapCall: compiled.sourceMap.entries.filter((entry: { nodeId: string }) => entry.nodeId === 'call'), fakeKeyAbsentFromStoresAndSse: true, reloadRequests: 0, pageErrors: failures, realDeepSeek: 'NOT_RUN: dedicated credential path and spending cap absent' }, null, 2));
});
test('real HTTP browser: stop, ignore a late model stream, query and refresh without another external request', async ({ page }) => {
  await open(page); await bind(page); await page.getByLabel('当前输入').fill('hold browser stop'); const initial = (await state(page)).requestCount;
  await page.getByRole('button', { name: '试运行', exact: true }).click();
  await expect.poll(async () => (await state(page)).requestCount - initial).toBe(1);
  await page.getByRole('button', { name: '停止运行', exact: true }).click();
  await expect.poll(async () => JSON.stringify((await storage(page)).reportSummaries)).toContain('cancelled');
  await page.waitForTimeout(1000);
  expect((await state(page)).requestCount - initial).toBe(1);
  expect(JSON.stringify((await storage(page)).reportSummaries)).toContain('cancelled');
  await page.screenshot({ path: resolve(evidenceDir, 'browser-stopped.png'), fullPage: true });
  await page.reload(); expect((await state(page)).requestCount - initial).toBe(1);
});
