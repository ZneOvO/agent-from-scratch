import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { N07_KEY } from '../../../fixtures/n07/application';
const evidence = resolve(process.env.N03_EVIDENCE_DIR ?? 'docs/work-products/real-player-remediation-2026-10-11/n03/browser');
test.beforeAll(() => mkdirSync(evidence, { recursive: true }));
const count = async (page: Page) => (await (await page.request.get('/__n07/state')).json() as { requestCount: number }).requestCount;
const saved = async (page: Page) => page.evaluate(async () => {
  const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('agent-learning-workspace'); request.onsuccess = () => resolve(request.result); });
  const values: Record<string, unknown[]> = {};
  for (const name of ['drafts', 'completionSnapshots', 'progress']) values[name] = await new Promise<unknown[]>(resolve => { const request = db.transaction(name).objectStore(name).getAll(); request.onsuccess = () => resolve(request.result); });
  db.close(); return values;
});
test('automatic first visit, field focus and corrections, blank-input gates and recovery preserve work', async ({ page, browser }) => {
  const requests: string[] = []; const errors: string[] = [];
  page.on('request', request => { if (request.method() === 'POST') requests.push(new URL(request.url()).pathname); });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/'); await expect(page.getByRole('button', { name: '打开目录' })).toBeEnabled();
  expect(requests.filter(path => path.endsWith('/sessions'))).toHaveLength(1);
  await expect(page.getByRole('button', { name: '建立新会话' })).toHaveCount(0);
  await expect(page.locator('.banner')).not.toContainText('失效');
  const baseline = await count(page);
  await page.getByRole('button', { name: /^LLM Call/ }).click();
  const endpoint = page.getByLabel('服务地址', { exact: true }), model = page.getByLabel('模型名称', { exact: true }), key = page.getByLabel('API key model', { exact: true });
  const bind = page.getByRole('button', { name: '绑定当前会话', exact: true });
  await bind.click(); await expect(endpoint).toBeFocused();
  for (const field of [endpoint, model, key]) await expect(field).toHaveAttribute('aria-invalid', 'true');
  await page.screenshot({ path: resolve(evidence, '01-required-fields-focused.png'), fullPage: true });
  await endpoint.fill('https://example.com?token=unsafe-test-value'); await bind.click(); await expect(endpoint).toBeFocused();
  await expect(page.getByText(/不能包含账号、密码、查询参数/)).toBeVisible();
  await endpoint.fill('https://api.deepseek.com'); await expect(endpoint).toHaveAttribute('aria-invalid', 'false');
  await bind.click(); await expect(model).toBeFocused();
  await model.fill('deepseek-flash'); await bind.click(); await expect(key).toBeFocused();
  await key.fill('   '); await bind.click(); await expect(key).toHaveAttribute('aria-invalid', 'true');
  expect(requests.filter(path => path.endsWith('/credentials'))).toHaveLength(0);
  await key.fill(N07_KEY); await expect(key).toHaveAttribute('aria-invalid', 'false'); await bind.click();
  await expect(page.getByRole('tab', { name: '输入消息', exact: true })).toHaveAttribute('aria-selected', 'true');
  expect(requests.filter(path => path.endsWith('/credentials'))).toHaveLength(1); expect(await count(page)).toBe(baseline);
  const input = page.getByLabel('当前输入', { exact: true });
  for (const blank of ['', '   ', '\n\t\r', '\u3000\u00a0']) {
    await input.fill(blank); await page.getByRole('button', { name: '运行并评测', exact: true }).click();
    await expect(input).toBeFocused(); await expect(page.getByText(/请填写当前输入，不能只包含/)).toBeVisible();
  }
  expect(requests.filter(path => path.endsWith('/evaluations') || path.endsWith('/runs'))).toHaveLength(0);
  expect(await count(page)).toBe(baseline); expect((await saved(page)).completionSnapshots).toHaveLength(0);
  await page.screenshot({ path: resolve(evidence, '02-blank-input-zero-calls.png'), fullPage: true });
  const original = '  a different question\n'; await input.fill(original); await page.getByRole('button', { name: '运行并评测', exact: true }).click();
  await expect.poll(async () => (await saved(page)).completionSnapshots?.length).toBe(1);
  const before = await saved(page); expect(await count(page)).toBe(baseline + 1);
  for (const kind of ['expired', 'restarted'] as const) {
    const marker = await page.evaluate(() => JSON.parse(localStorage.getItem('agent-learning-platform-session-v1')!).instance as string);
    await page.route('**/api/v1/session', route => route.fulfill({ status: 401, headers: { 'content-type': 'application/json', 'X-Agent-Learning-Service-Instance': kind === 'restarted' ? 'controlled-restart-instance' : marker }, body: JSON.stringify({ protocolVersion: '1.0.0', error: { code: 'SESSION_EXPIRED', requestId: null, diagnostics: [{ code: 'SESSION_EXPIRED', message: '会话失效', source: 'configuration', severity: 'error', path: [], retryable: false }] } }) }));
    const creates = requests.filter(path => path.endsWith('/sessions')).length;
    await page.reload(); await expect(page.getByRole('button', { name: '建立新会话' })).toBeVisible();
    await expect(page.locator('.banner')).toContainText(kind === 'restarted' ? '课程服务已重新启动' : '后端会话已失效');
    expect(requests.filter(path => path.endsWith('/sessions'))).toHaveLength(creates);
    await page.screenshot({ path: resolve(evidence, `03-${kind}-preserves-work.png`), fullPage: true });
    await page.unroute('**/api/v1/session'); await page.getByRole('button', { name: '建立新会话' }).click();
    await expect(page.getByRole('button', { name: '打开目录' })).toBeEnabled(); await page.getByRole('button', { name: /^LLM Call/ }).click();
    await expect(endpoint).toHaveValue('https://api.deepseek.com'); await expect(model).toHaveValue('deepseek-flash'); await expect(key).toHaveValue('');
    expect((await saved(page)).completionSnapshots).toEqual(before.completionSnapshots); expect(await count(page)).toBe(baseline + 1);
  }
  expect(errors).toEqual([]);
  writeFileSync(resolve(evidence, 'onboarding-observations.json'), JSON.stringify({ browser: browser.version(), firstVisitSessionPosts: 1, invalidBindingPosts: 0, validBindingModelProbes: 0, blankStartPosts: 0, blankModelAndToolCalls: 0, blankNewCompletions: 0, normalTestModelCalls: 1, restoredCompletions: 1, restartAndExpiryRequireExplicitRebuild: true, restoredSecrets: 0, originalInput: original, pageErrors: errors, realCalls: 0 }, null, 2));
});
test('unreachable service offers retry without guessing expiry or creating a session', async ({ page }) => {
  let creates = 0; page.on('request', request => { if (request.method() === 'POST' && request.url().endsWith('/sessions')) creates++; });
  await page.route('**/api/v1/session', route => route.abort('connectionrefused'));
  await page.goto('/'); await expect(page.locator('.banner')).toContainText('暂时无法连接课程服务');
  await expect(page.getByRole('button', { name: '建立新会话' })).toHaveCount(0); expect(creates).toBe(0);
  await page.screenshot({ path: resolve(evidence, '04-service-unreachable.png'), fullPage: true });
  await page.unroute('**/api/v1/session'); await page.getByRole('button', { name: '重新连接课程服务' }).click();
  await expect(page.getByRole('button', { name: '打开目录' })).toBeEnabled(); expect(creates).toBe(1);
});
test('normal runs distinguish rejected key, missing model, bad service address and unavailable provider', async ({ page }) => {
  await page.goto('/'); await expect(page.getByRole('button', { name: '打开目录' })).toBeEnabled(); await page.getByRole('button', { name: /^LLM Call/ }).click();
  await page.getByLabel('服务地址', { exact: true }).fill('https://api.deepseek.com'); await page.getByLabel('模型名称', { exact: true }).fill('deepseek-flash');
  await page.getByLabel('API key model', { exact: true }).fill(N07_KEY); const baseline = await count(page);
  await page.getByRole('button', { name: '绑定当前会话', exact: true }).click(); await expect(page.getByRole('tab', { name: '输入消息', exact: true })).toHaveAttribute('aria-selected', 'true'); expect(await count(page)).toBe(baseline);
  for (const [prompt, message, field] of [['bad-key', '服务拒绝了密钥，请检查 API key。', 'API key model'], ['bad-model', '服务报告型号不存在或不可用。', '模型名称'], ['bad-address', '服务地址或资源不存在，请核对地址与型号。', '服务地址'], ['bad-service', '服务返回 HTTP 错误，本次请求未完成。', '']] as const) {
    await page.getByRole('tab', { name: '输入消息', exact: true }).click(); await page.getByLabel('当前输入', { exact: true }).fill(prompt); await page.getByRole('button', { name: '运行并评测', exact: true }).click();
    await expect(page.getByText(message, { exact: false }).first()).toBeVisible();
    if (field) { await page.getByRole('button', { name: `检查${field}`, exact: true }).click(); await expect(page.getByLabel(field, { exact: true })).toBeFocused(); }
  }
  expect(await count(page)).toBe(baseline + 4); expect((await saved(page)).completionSnapshots).toHaveLength(0);
  await page.screenshot({ path: resolve(evidence, '05-provider-service-error.png'), fullPage: true });
});
