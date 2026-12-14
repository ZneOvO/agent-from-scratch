import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { N07_KEY } from '../../../fixtures/n07/application';
const evidence = resolve(process.env.N02_EVIDENCE_DIR ? process.env.N02_EVIDENCE_DIR + '/N07' : 'docs/work-products/v0.1-local-first-three/N07');
test.beforeAll(() => mkdirSync(evidence, { recursive: true }));
async function moduleTab(page: Page, module: 'LLM Call' | '消息组装' | 'read_webpage 工具', tab?: string) {
  await page.getByRole('button', { name: new RegExp('^' + module) }).click();
  if (tab) await page.getByRole('tab', { name: tab, exact: true }).click();
}
async function state(page: Page): Promise<{ requestCount: number; requests: { messages: { role: string; content: string }[]; max_tokens: number; model: string; thinking: unknown }[] }> { return (await page.request.get('/__n07/state')).json(); }
async function storage(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => { const request = indexedDB.open('agent-learning-workspace'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const values: Record<string, unknown[]> = {};
    for (const name of db.objectStoreNames) if (name !== 'credentialFileHandles') values[name] = await new Promise<unknown[]>((resolve, reject) => { const request = db.transaction(name).objectStore(name).getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    db.close(); return values;
  });
}
async function open(page: Page) {
  await page.goto('/'); await expect(page.getByRole('button', { name: '打开目录' })).toBeEnabled(); await moduleTab(page, 'LLM Call', '配置');
  await expect(page.getByRole('heading', { name: '连接模型', exact: true })).toBeVisible();
  await expect(page.getByLabel('服务地址', { exact: true })).toHaveValue(''); await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue('');
}
async function bind(page: Page) {
  await page.getByLabel('服务地址', { exact: true }).fill('https://api.deepseek.com'); await page.getByLabel('模型名称', { exact: true }).fill('deepseek-flash');
  await page.getByLabel('API key model', { exact: true }).fill(N07_KEY); await page.getByRole('button', { name: '绑定当前会话' }).click();
  await expect(page.getByRole('tab', { name: '输入消息', exact: true })).toHaveAttribute('aria-selected', 'true');
}
test('complete first learning UI: real blank drafts, teaching return, graded hints, one click, immutable completion and failed retry', async ({ page, browser }) => {
  const pageErrors: string[] = []; page.on('pageerror', error => pageErrors.push(error.message));
  await open(page); const initial = (await state(page)).requestCount;
  await expect(page.getByText('是否已有 API key？', { exact: true })).toBeVisible();
  const savedInitial = JSON.stringify((await storage(page)).drafts); expect(savedInitial).toContain('"endpoint":""'); expect(savedInitial).toContain('"model":""'); expect(savedInitial).not.toContain('PLEASE_CONFIGURE_MODEL');
  await expect(page.getByRole('tab')).toHaveCount(1); await expect(page.getByRole('button', { name: '运行并评测', exact: true })).not.toBeVisible(); expect((await state(page)).requestCount).toBe(initial);
  await page.getByRole('button', { name: '查看教学' }).click();
  await expect(page.getByRole('heading', { name: '从 API key 到第一次回复', exact: true })).toBeVisible();
  const official = page.getByRole('link', { name: 'DeepSeek 开放平台', exact: true }); await expect(official).toHaveAttribute('target', '_blank'); await expect(official).toHaveAttribute('rel', 'noopener noreferrer');
  await page.screenshot({ path: resolve(evidence, 'teaching-top.png'), fullPage: true });
  await page.locator('.teaching').evaluate(element => { element.scrollTop = element.scrollHeight; }); await page.screenshot({ path: resolve(evidence, 'teaching-diagrams.png'), fullPage: true });
  await page.getByRole('button', { name: '返回关卡继续配置' }).click();
  await page.getByLabel('服务地址', { exact: true }).fill('https://api.deepseek.com');
  await page.getByRole('button', { name: '如何获取 API key？' }).click(); await page.getByRole('button', { name: '返回关卡继续配置' }).click(); await expect(page.getByLabel('服务地址', { exact: true })).toHaveValue('https://api.deepseek.com');
  for (let i = 1; i <= 3; i++) { await page.getByRole('button', { name: new RegExp(`^提示 ${i}`) }).click(); await page.getByRole('button', { name: '返回关卡继续配置' }).click(); }
  await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue(''); await expect(page.getByLabel('API key model', { exact: true })).toHaveValue('');
  await page.getByLabel('模型名称', { exact: true }).fill('deepseek-flash'); await expect.poll(async () => JSON.stringify((await storage(page)).drafts)).toContain('deepseek-flash');
  await page.reload(); await moduleTab(page, 'LLM Call', '配置'); await expect(page.getByLabel('服务地址', { exact: true })).toHaveValue('https://api.deepseek.com'); await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue('deepseek-flash'); await expect(page.getByLabel('API key model', { exact: true })).toHaveValue('');
  await bind(page); await page.getByLabel('当前输入', { exact: true }).fill('🙂'.repeat(2001)); await page.getByRole('button', { name: '运行并评测', exact: true }).click(); await expect(page.getByText(/没有截断，也没有发送模型请求/)).toBeVisible(); expect((await state(page)).requestCount).toBe(initial);
  await page.getByLabel('当前输入', { exact: true }).fill('length'); await page.getByRole('button', { name: '运行并评测', exact: true }).click();
  await expect.poll(async () => (await storage(page)).completionSnapshots?.length).toBe(1); await expect(page.getByText('回复达到长度上限。', { exact: true })).toBeVisible();
  await expect(page.getByText('服务未提供 / 服务未提供', { exact: true })).toBeVisible(); await expect(page.getByRole('button', { name: '继续尝试', exact: true })).toBeVisible();
  expect((await state(page)).requestCount - initial).toBe(1); const first = (await storage(page)).completionSnapshots![0];
  await page.screenshot({ path: resolve(evidence, 'first-completed.png'), fullPage: true });
  await page.getByRole('button', { name: '继续尝试', exact: true }).click(); await page.getByLabel('当前输入', { exact: true }).fill('any topic'); await page.getByRole('button', { name: '运行并评测', exact: true }).click();
  await expect.poll(async () => (await storage(page)).completionSnapshots?.length).toBe(2); expect((await storage(page)).completionSnapshots).toContainEqual(first);
  await page.getByLabel('当前输入', { exact: true }).fill('bad-key'); await page.getByRole('button', { name: '运行并评测', exact: true }).click();
  await expect(page.getByText(/回复未完成。本次不通关/)).toBeVisible(); await expect(page.getByRole('button', { name: '检查API key model', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '检查API key model', exact: true }).click(); await expect(page.getByLabel('API key model', { exact: true })).toBeFocused(); expect((await storage(page)).completionSnapshots).toHaveLength(2);
  const persisted = await storage(page); expect(JSON.stringify(persisted)).not.toContain(N07_KEY); expect(pageErrors).toEqual([]);
  const requests = (await state(page)).requests.slice(initial); expect(requests).toHaveLength(3); expect(requests.every(item => item.messages.length === 1 && item.max_tokens === 512 && item.model === 'deepseek-flash')).toBe(true);
  await page.screenshot({ path: resolve(evidence, 'failed-retry-old-progress.png'), fullPage: true });
  writeFileSync(resolve(evidence, 'browser-observations.json'), JSON.stringify({ testedCommit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim(), browser: browser.version(), node: process.version, requests, screenshots: ['teaching-top.png', 'teaching-diagrams.png', 'first-completed.png', 'failed-retry-old-progress.png'], genuinelyEmptyStoredDraft: true, emptyConfigAndOversizeCalls: 0, modelProbeCalls: 0, completions: 2, failedRetryPreservedProgress: true, pageErrors, secretAbsentFromAllStores: true, realProviderCalls: 0 }, null, 2));
});
test('stop leaves partial text incomplete and late data / reload cannot award a completion', async ({ page }) => {
  await open(page);  await bind(page); const initial = (await state(page)).requestCount;
  await page.getByLabel('当前输入', { exact: true }).fill('stop'); await page.getByRole('button', { name: '运行并评测', exact: true }).click();
  await expect(page.getByLabel('流式回复')).toContainText('这是'); await page.getByRole('button', { name: '停止运行', exact: true }).first().click(); await expect(page.getByText(/回复未完成。本次不通关/)).toBeVisible();
  await expect.poll(async () => JSON.stringify((await storage(page)).reportSummaries)).toContain('cancelled'); await page.waitForTimeout(3200);
  expect((await storage(page)).completionSnapshots).toHaveLength(0); expect((await state(page)).requestCount - initial).toBe(1); await expect(page.getByLabel('流式回复').getByRole('region', { name: '模型回复', exact: true })).toHaveText('这是');
  await page.screenshot({ path: resolve(evidence, 'stopped.png'), fullPage: true }); await page.reload(); await moduleTab(page, 'LLM Call', '配置'); expect((await state(page)).requestCount - initial).toBe(1); expect((await storage(page)).completionSnapshots).toHaveLength(0);
});
test('narrow course layout remains usable', async ({ page }) => {
  await page.setViewportSize({ width: 420, height: 950 }); await open(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true); await page.screenshot({ path: resolve(evidence, 'narrow-layout.png'), fullPage: true });
});

test('progressive graph, binding gate, fullscreen and recovery preserve the draft without probing', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/'); await expect(page.getByRole('button', { name: '打开目录' })).toBeEnabled();
  await expect(page.locator('.module-node')).toHaveCount(1);
  await expect(page.getByLabel('模块功能页')).not.toBeVisible();
  await page.screenshot({ path: resolve(evidence, '01-graph-desktop.png'), fullPage: true });
  await moduleTab(page, 'LLM Call'); await expect(page.getByRole('tab')).toHaveCount(1);
  await page.screenshot({ path: resolve(evidence, '02-config-docked.png'), fullPage: true });
  const baseline = (await state(page)).requestCount;
  await bind(page); await expect(page.getByRole('tab', { name: '输入消息', exact: true })).toHaveAttribute('aria-selected', 'true'); await expect(page.getByRole('tab', { name: '输入消息', exact: true })).toBeFocused();
  await page.getByLabel('当前输入', { exact: true }).fill('我的内容在模块切换与全屏往返后仍保留');
  await page.getByRole('tab', { name: '配置', exact: true }).click();
  await page.getByLabel('模型名称', { exact: true }).fill('different-model');
  await page.getByLabel('API key model').fill(N07_KEY + '-replacement'); await expect(page.getByLabel('API key model')).toBeFocused();
  await page.getByRole('button', { name: '绑定当前会话', exact: true }).click(); await expect(page.getByRole('tab', { name: '输入消息', exact: true })).toBeFocused(); await page.getByRole('tab', { name: '配置', exact: true }).click();
  await expect(page.getByRole('tab', { name: '配置', exact: true })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: '输入消息', exact: true }).click();
  await page.getByRole('button', { name: '运行并评测', exact: true }).hover();
  await page.screenshot({ path: resolve(evidence, '03-input-docked-hover.png'), fullPage: true });
  await page.getByRole('button', { name: '全屏显示', exact: true }).click();
  await expect(page.getByLabel('运行日志', { exact: true })).not.toBeVisible();
  await page.screenshot({ path: resolve(evidence, '04-input-fullscreen.png'), fullPage: true });
  await page.keyboard.press('Escape'); await expect(page.getByLabel('当前输入', { exact: true })).toHaveValue('我的内容在模块切换与全屏往返后仍保留');
  await expect(page.getByRole('button', { name: '全屏显示', exact: true })).toBeFocused();
  await page.screenshot({ path: resolve(evidence, '04-return-docked.png'), fullPage: true });
  await page.evaluate(() => { document.documentElement.style.zoom = '2'; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('tab', { name: '输入消息', exact: true }).focus(); await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('tab', { name: '配置', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowRight'); await expect(page.getByRole('tab', { name: '输入消息', exact: true })).toBeFocused();
  await page.getByRole('button', { name: '全屏显示', exact: true }).click(); await page.keyboard.press('Escape');
  await expect(page.getByLabel('当前输入', { exact: true })).toHaveValue('我的内容在模块切换与全屏往返后仍保留');
  await page.screenshot({ path: resolve(evidence, 'input-200-percent.png'), fullPage: true });
  await page.evaluate(() => { document.documentElement.style.zoom = ''; });
  await page.getByRole('button', { name: '收起功能页', exact: true }).click();
  await expect(page.locator('.module-node')).toBeFocused(); await moduleTab(page, 'LLM Call');
  await expect(page.getByRole('tab', { name: '输入消息', exact: true })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: '配置', exact: true }).click(); await page.getByRole('button', { name: '撤销', exact: true }).click();
  await page.getByRole('tab', { name: '输入消息', exact: true }).click(); await expect(page.getByRole('button', { name: '运行并评测', exact: true })).toBeDisabled();
  await expect(page.getByLabel('当前输入', { exact: true })).toHaveValue('我的内容在模块切换与全屏往返后仍保留');
  expect((await state(page)).requestCount).toBe(baseline);
  await expect.poll(async () => JSON.stringify((await storage(page)).drafts)).toContain('modules.v1.input');
  await page.reload(); await moduleTab(page, 'LLM Call'); await expect(page.getByRole('tab', { name: '配置', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByLabel('API key model')).toHaveValue(''); await bind(page);
  await expect(page.getByLabel('当前输入', { exact: true })).toHaveValue('我的内容在模块切换与全屏往返后仍保留'); expect((await state(page)).requestCount).toBe(baseline);
});
