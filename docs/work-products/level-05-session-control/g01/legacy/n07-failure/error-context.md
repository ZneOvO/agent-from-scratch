# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: course.spec.ts >> complete first learning UI: real blank drafts, teaching return, graded hints, one click, immutable completion and failed retry
- Location: tests\integration\n07\e2e\course.spec.ts:32:1

# Error details

```
Test timeout of 60000ms exceeded.
```

```
Error: locator.click: Test timeout of 60000ms exceeded.
Call log:
  - waiting for getByRole('button', { name: '运行并评测', exact: true })

```

# Page snapshot

```yaml
- main [ref=f1e3]:
  - generic [ref=f1e4]:
    - generic [ref=f1e9]:
      - heading "从零开始的 Agent 学习" [level=1] [ref=f1e10]
      - generic [ref=f1e11]: 当前关卡：连接模型
    - generic [ref=f1e12]:
      - button "打开目录" [ref=f1e13] [cursor=pointer]
      - button "收起日志" [expanded] [ref=f1e16] [cursor=pointer]
      - generic [ref=f1e19]: v0.3.0
  - status [ref=f1e20]: 作品保存在当前浏览器。清除站点数据会删除本地存档。
  - group [ref=f1e23]:
    - status [ref=f1e24]: 消息草稿已保存。
    - generic [ref=f1e25]:
      - generic [ref=f1e27]:
        - generic [ref=f1e28]:
          - paragraph [ref=f1e29]: 把第一次真实调用变成看得见的过程
          - heading "连接模型" [level=2] [ref=f1e30]
        - status [ref=f1e31]: 已保存到当前浏览器
      - complementary "运行日志" [ref=f1e32]:
        - region "运行观察" [ref=f1e33]:
          - heading "运行日志" [level=2] [ref=f1e35]
          - generic [ref=f1e36]: 等待第一次运行
          - status [ref=f1e40]: 尚未运行
          - group [ref=f1e41]:
            - generic "运行时间线 · 0 条事件" [ref=f1e42] [cursor=pointer]
          - group [ref=f1e43]:
            - generic "本地运行记录" [ref=f1e44] [cursor=pointer]
```

# Test source

```ts
  1   | import { expect, test } from '@playwright/test';
  2   | import type { Page } from '@playwright/test';
  3   | import { execFileSync } from 'node:child_process';
  4   | import { mkdirSync, writeFileSync } from 'node:fs';
  5   | import { resolve } from 'node:path';
  6   | import { N07_KEY } from '../../../fixtures/n07/application';
  7   | const evidence = resolve(process.env.N02_EVIDENCE_DIR ? process.env.N02_EVIDENCE_DIR + '/N07' : 'docs/work-products/v0.1-local-first-three/N07');
  8   | test.beforeAll(() => mkdirSync(evidence, { recursive: true }));
  9   | async function moduleTab(page: Page, module: 'LLM Call' | '消息组装' | 'read_webpage 工具', tab?: string) {
  10  |   await page.getByRole('button', { name: new RegExp('^' + module) }).click();
  11  |   if (tab) await page.getByRole('tab', { name: tab, exact: true }).click();
  12  | }
  13  | async function state(page: Page): Promise<{ requestCount: number; requests: { messages: { role: string; content: string }[]; max_tokens: number; model: string; thinking: unknown }[] }> { return (await page.request.get('/__n07/state')).json(); }
  14  | async function storage(page: Page) {
  15  |   return page.evaluate(async () => {
  16  |     const db = await new Promise<IDBDatabase>((resolve, reject) => { const request = indexedDB.open('agent-learning-workspace'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  17  |     const values: Record<string, unknown[]> = {};
  18  |     for (const name of db.objectStoreNames) if (name !== 'credentialFileHandles') values[name] = await new Promise<unknown[]>((resolve, reject) => { const request = db.transaction(name).objectStore(name).getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  19  |     db.close(); return values;
  20  |   });
  21  | }
  22  | async function open(page: Page) {
  23  |   await page.goto('/'); await page.getByRole('button', { name: '建立新会话' }).click(); await moduleTab(page, 'LLM Call', '配置');
  24  |   await expect(page.getByRole('heading', { name: '连接模型', exact: true })).toBeVisible();
  25  |   await expect(page.getByLabel('服务地址', { exact: true })).toHaveValue(''); await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue('');
  26  | }
  27  | async function bind(page: Page) {
  28  |   await page.getByLabel('服务地址', { exact: true }).fill('https://api.deepseek.com'); await page.getByLabel('模型名称', { exact: true }).fill('deepseek-flash');
  29  |   await page.getByLabel('API key model', { exact: true }).fill(N07_KEY); await page.getByRole('button', { name: '绑定当前会话' }).click();
  30  |   await expect(page.getByRole('tab', { name: '输入消息', exact: true })).toHaveAttribute('aria-selected', 'true');
  31  | }
  32  | test('complete first learning UI: real blank drafts, teaching return, graded hints, one click, immutable completion and failed retry', async ({ page, browser }) => {
  33  |   const pageErrors: string[] = []; page.on('pageerror', error => { pageErrors.push(error.message); console.error('N07 page error:', error.stack ?? error.message); });
  34  |   await open(page); const initial = (await state(page)).requestCount;
  35  |   await expect(page.getByText('是否已有 API key？', { exact: true })).toBeVisible();
  36  |   const savedInitial = JSON.stringify((await storage(page)).drafts); expect(savedInitial).toContain('"endpoint":""'); expect(savedInitial).toContain('"model":""'); expect(savedInitial).not.toContain('PLEASE_CONFIGURE_MODEL');
  37  |   await expect(page.getByRole('tab')).toHaveCount(1); await expect(page.getByRole('button', { name: '运行并评测', exact: true })).not.toBeVisible(); expect((await state(page)).requestCount).toBe(initial);
  38  |   await page.getByRole('button', { name: '查看教学' }).click();
  39  |   await expect(page.getByRole('heading', { name: '从 API key 到第一次回复', exact: true })).toBeVisible();
  40  |   const official = page.getByRole('link', { name: 'DeepSeek 开放平台', exact: true }); await expect(official).toHaveAttribute('target', '_blank'); await expect(official).toHaveAttribute('rel', 'noopener noreferrer');
  41  |   await page.screenshot({ path: resolve(evidence, 'teaching-top.png'), fullPage: true });
  42  |   await page.locator('.teaching').evaluate(element => { element.scrollTop = element.scrollHeight; }); await page.screenshot({ path: resolve(evidence, 'teaching-diagrams.png'), fullPage: true });
  43  |   await page.getByRole('button', { name: '返回关卡继续配置' }).click();
  44  |   await page.getByLabel('服务地址', { exact: true }).fill('https://api.deepseek.com');
  45  |   await page.getByRole('button', { name: '如何获取 API key？' }).click(); await page.getByRole('button', { name: '返回关卡继续配置' }).click(); await expect(page.getByLabel('服务地址', { exact: true })).toHaveValue('https://api.deepseek.com');
  46  |   for (let i = 1; i <= 3; i++) { await page.getByRole('button', { name: new RegExp(`^提示 ${i}`) }).click(); await page.getByRole('button', { name: '返回关卡继续配置' }).click(); }
  47  |   await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue(''); await expect(page.getByLabel('API key model', { exact: true })).toHaveValue('');
  48  |   await page.getByLabel('模型名称', { exact: true }).fill('deepseek-flash'); await expect.poll(async () => JSON.stringify((await storage(page)).drafts)).toContain('deepseek-flash');
  49  |   await page.reload(); await moduleTab(page, 'LLM Call', '配置'); await expect(page.getByLabel('服务地址', { exact: true })).toHaveValue('https://api.deepseek.com'); await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue('deepseek-flash'); await expect(page.getByLabel('API key model', { exact: true })).toHaveValue('');
> 50  |   await bind(page); await page.getByLabel('当前输入', { exact: true }).fill('🙂'.repeat(2001)); await page.getByRole('button', { name: '运行并评测', exact: true }).click(); await expect(page.getByText(/没有截断，也没有发送模型请求/)).toBeVisible(); expect((await state(page)).requestCount).toBe(initial);
      |                                                                                                                                                            ^ Error: locator.click: Test timeout of 60000ms exceeded.
  51  |   await page.getByLabel('当前输入', { exact: true }).fill('length'); await page.getByRole('button', { name: '运行并评测', exact: true }).click();
  52  |   await expect.poll(async () => (await storage(page)).completionSnapshots?.length).toBe(1); await expect(page.getByText('回复达到长度上限。', { exact: true })).toBeVisible();
  53  |   await expect(page.getByText('服务未提供 / 服务未提供', { exact: true })).toBeVisible(); await expect(page.getByRole('button', { name: '继续尝试', exact: true })).toBeVisible();
  54  |   expect((await state(page)).requestCount - initial).toBe(1); const first = (await storage(page)).completionSnapshots![0];
  55  |   await page.screenshot({ path: resolve(evidence, 'first-completed.png'), fullPage: true });
  56  |   await page.getByRole('button', { name: '继续尝试', exact: true }).click(); await page.getByLabel('当前输入', { exact: true }).fill('any topic'); await page.getByRole('button', { name: '运行并评测', exact: true }).click();
  57  |   await expect.poll(async () => (await storage(page)).completionSnapshots?.length).toBe(2); expect((await storage(page)).completionSnapshots).toContainEqual(first);
  58  |   await page.getByLabel('当前输入', { exact: true }).fill('bad-key'); await page.getByRole('button', { name: '运行并评测', exact: true }).click();
  59  |   await expect(page.getByText(/回复未完成。本次不通关/)).toBeVisible(); await expect(page.getByRole('button', { name: '检查API key model', exact: true })).toBeVisible();
  60  |   await page.getByRole('button', { name: '检查API key model', exact: true }).click(); await expect(page.getByLabel('API key model', { exact: true })).toBeFocused(); expect((await storage(page)).completionSnapshots).toHaveLength(2);
  61  |   const persisted = await storage(page); expect(JSON.stringify(persisted)).not.toContain(N07_KEY); expect(pageErrors).toEqual([]);
  62  |   const requests = (await state(page)).requests.slice(initial); expect(requests).toHaveLength(3); expect(requests.every(item => item.messages.length === 1 && item.max_tokens === 512 && item.model === 'deepseek-flash')).toBe(true);
  63  |   await page.screenshot({ path: resolve(evidence, 'failed-retry-old-progress.png'), fullPage: true });
  64  |   writeFileSync(resolve(evidence, 'browser-observations.json'), JSON.stringify({ testedCommit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim(), browser: browser.version(), node: process.version, requests, screenshots: ['teaching-top.png', 'teaching-diagrams.png', 'first-completed.png', 'failed-retry-old-progress.png'], genuinelyEmptyStoredDraft: true, emptyConfigAndOversizeCalls: 0, modelProbeCalls: 0, completions: 2, failedRetryPreservedProgress: true, pageErrors, secretAbsentFromAllStores: true, realProviderCalls: 0 }, null, 2));
  65  | });
  66  | test('stop leaves partial text incomplete and late data / reload cannot award a completion', async ({ page }) => {
  67  |   await open(page);  await bind(page); const initial = (await state(page)).requestCount;
  68  |   await page.getByLabel('当前输入', { exact: true }).fill('stop'); await page.getByRole('button', { name: '运行并评测', exact: true }).click();
  69  |   await expect(page.getByLabel('流式回复')).toContainText('这是'); await page.getByRole('button', { name: '停止运行', exact: true }).first().click(); await expect(page.getByText(/回复未完成。本次不通关/)).toBeVisible();
  70  |   await expect.poll(async () => JSON.stringify((await storage(page)).reportSummaries)).toContain('cancelled'); await page.waitForTimeout(3200);
  71  |   expect((await storage(page)).completionSnapshots).toHaveLength(0); expect((await state(page)).requestCount - initial).toBe(1); await expect(page.getByLabel('流式回复')).toHaveText('这是');
  72  |   await page.screenshot({ path: resolve(evidence, 'stopped.png'), fullPage: true }); await page.reload(); await moduleTab(page, 'LLM Call', '配置'); expect((await state(page)).requestCount - initial).toBe(1); expect((await storage(page)).completionSnapshots).toHaveLength(0);
  73  | });
  74  | test('narrow course layout remains usable', async ({ page }) => {
  75  |   await page.setViewportSize({ width: 420, height: 950 }); await open(page);
  76  |   expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true); await page.screenshot({ path: resolve(evidence, 'narrow-layout.png'), fullPage: true });
  77  | });
  78  | 
  79  | test('progressive graph, binding gate, fullscreen and recovery preserve the draft without probing', async ({ page }) => {
  80  |   await page.setViewportSize({ width: 1440, height: 1000 });
  81  |   await page.goto('/'); await page.getByRole('button', { name: '建立新会话' }).click();
  82  |   await expect(page.locator('.module-node')).toHaveCount(1);
  83  |   await expect(page.getByLabel('模块功能页')).not.toBeVisible();
  84  |   await page.screenshot({ path: resolve(evidence, '01-graph-desktop.png'), fullPage: true });
  85  |   await moduleTab(page, 'LLM Call'); await expect(page.getByRole('tab')).toHaveCount(1);
  86  |   await page.screenshot({ path: resolve(evidence, '02-config-docked.png'), fullPage: true });
  87  |   const baseline = (await state(page)).requestCount;
  88  |   await bind(page); await expect(page.getByRole('tab', { name: '输入消息', exact: true })).toHaveAttribute('aria-selected', 'true'); await expect(page.getByRole('tab', { name: '输入消息', exact: true })).toBeFocused();
  89  |   await page.getByLabel('当前输入', { exact: true }).fill('我的内容在模块切换与全屏往返后仍保留');
  90  |   await page.getByRole('tab', { name: '配置', exact: true }).click();
  91  |   await page.getByLabel('模型名称', { exact: true }).fill('different-model');
  92  |   await page.getByLabel('API key model').fill(N07_KEY + '-replacement'); await expect(page.getByLabel('API key model')).toBeFocused();
  93  |   await page.getByRole('button', { name: '绑定当前会话', exact: true }).click(); await expect(page.getByRole('tab', { name: '输入消息', exact: true })).toBeFocused(); await page.getByRole('tab', { name: '配置', exact: true }).click();
  94  |   await expect(page.getByRole('tab', { name: '配置', exact: true })).toHaveAttribute('aria-selected', 'true');
  95  |   await page.getByRole('tab', { name: '输入消息', exact: true }).click();
  96  |   await page.getByRole('button', { name: '运行并评测', exact: true }).hover();
  97  |   await page.screenshot({ path: resolve(evidence, '03-input-docked-hover.png'), fullPage: true });
  98  |   await page.getByRole('button', { name: '全屏显示', exact: true }).click();
  99  |   await expect(page.getByLabel('运行日志', { exact: true })).not.toBeVisible();
  100 |   await page.screenshot({ path: resolve(evidence, '04-input-fullscreen.png'), fullPage: true });
  101 |   await page.keyboard.press('Escape'); await expect(page.getByLabel('当前输入', { exact: true })).toHaveValue('我的内容在模块切换与全屏往返后仍保留');
  102 |   await expect(page.getByRole('button', { name: '全屏显示', exact: true })).toBeFocused();
  103 |   await page.screenshot({ path: resolve(evidence, '04-return-docked.png'), fullPage: true });
  104 |   await page.evaluate(() => { document.documentElement.style.zoom = '2'; });
  105 |   expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  106 |   await page.getByRole('tab', { name: '输入消息', exact: true }).focus(); await page.keyboard.press('ArrowLeft');
  107 |   await expect(page.getByRole('tab', { name: '配置', exact: true })).toBeFocused();
  108 |   await page.keyboard.press('ArrowRight'); await expect(page.getByRole('tab', { name: '输入消息', exact: true })).toBeFocused();
  109 |   await page.getByRole('button', { name: '全屏显示', exact: true }).click(); await page.keyboard.press('Escape');
  110 |   await expect(page.getByLabel('当前输入', { exact: true })).toHaveValue('我的内容在模块切换与全屏往返后仍保留');
  111 |   await page.screenshot({ path: resolve(evidence, 'input-200-percent.png'), fullPage: true });
  112 |   await page.evaluate(() => { document.documentElement.style.zoom = ''; });
  113 |   await page.getByRole('button', { name: '收起功能页', exact: true }).click();
  114 |   await expect(page.locator('.module-node')).toBeFocused(); await moduleTab(page, 'LLM Call');
  115 |   await expect(page.getByRole('tab', { name: '输入消息', exact: true })).toHaveAttribute('aria-selected', 'true');
  116 |   await page.getByRole('tab', { name: '配置', exact: true }).click(); await page.getByRole('button', { name: '撤销', exact: true }).click();
  117 |   await page.getByRole('tab', { name: '输入消息', exact: true }).click(); await expect(page.getByRole('button', { name: '运行并评测', exact: true })).toBeDisabled();
  118 |   await expect(page.getByLabel('当前输入', { exact: true })).toHaveValue('我的内容在模块切换与全屏往返后仍保留');
  119 |   expect((await state(page)).requestCount).toBe(baseline);
  120 |   await expect.poll(async () => JSON.stringify((await storage(page)).drafts)).toContain('modules.v1.input');
  121 |   await page.reload(); await moduleTab(page, 'LLM Call'); await expect(page.getByRole('tab', { name: '配置', exact: true })).toHaveAttribute('aria-selected', 'true');
  122 |   await expect(page.getByLabel('API key model')).toHaveValue(''); await bind(page);
  123 |   await expect(page.getByLabel('当前输入', { exact: true })).toHaveValue('我的内容在模块切换与全屏往返后仍保留'); expect((await state(page)).requestCount).toBe(baseline);
  124 | });
  125 | 
```