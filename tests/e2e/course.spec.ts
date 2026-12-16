// 学习者自己的进度：填 key、做第一关、解锁、刷新、信任自己填的服务地址。模型的回复是假的，别的都是正式代码。
import type { Page } from '@playwright/test';
import { button, closeModelConnection, databases, expect, FAKE_KEY, fillConnection, openCourse, openLevel, openModelConnection, openResults, passCanvasLevels, stored, test } from './support';

/** 从空画布开始，放三个组件、连两条线。 */
async function buildFirstLevel(page: Page) {
  for (const kind of ['input.current', 'llm.call', 'output']) await page.locator(`[data-add="${kind}"]`).click();
  await button(page, '适配画布').click(); await page.waitForTimeout(400);
  const id = (kind: string) => page.locator(`.canvas-node[data-node-id^="${kind.replaceAll('.', '-')}-"]`).getAttribute('data-node-id');
  const [input, model, output] = [await id('input.current'), await id('llm.call'), await id('output')];
  for (const [from, to] of [[input, model], [model, output]]) {
    const a = (await page.locator(`[data-port="${from}:output:text"]`).boundingBox())!, b = (await page.locator(`[data-port="${to}:input:text"]`).boundingBox())!;
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 }); await page.mouse.up();
  }
  await expect(page.locator('.react-flow__edge')).toHaveCount(2);
}
async function runAndEvaluate(page: Page) {
  await button(page, '运行').click();
  const evaluate = button(page, '评测本次结果'); await expect(evaluate).toBeEnabled({ timeout: 60_000 }); await evaluate.click();
}

test('第一关从空画布做到通关，第二关解锁；刷新后进度还在，没有记住的 key 不在', async ({ page, model }) => {
  await openCourse(page); await buildFirstLevel(page);
  await openModelConnection(page); await fillConnection(page); await closeModelConnection(page);
  await runAndEvaluate(page);
  for (let task = 0; task < 2; task++) {
    const next = page.getByRole('button', { name: /^(开始做正式题|做下一题|下一题|继续)/ }).first();
    await expect(next).toBeVisible(); await next.click(); await runAndEvaluate(page); await expect(page.getByText('本题通过').first()).toBeVisible();
  }
  // 第一关只显示用量，上下文页从第二关开始。
  await page.keyboard.press('Escape'); await openResults(page);
  await expect(page.getByTestId('usage-line')).toHaveText(/^输入 [\d,]+ token · 输出 [\d,]+ token/); await expect(page.getByRole('region', { name: '上下文', exact: true })).toHaveCount(0);
  expect(model.requests).toHaveLength(3);
  expect(model.requests.every(item => item.url === 'https://api.deepseek.com/chat/completions' && item.authorization === `Bearer ${FAKE_KEY}`)).toBe(true);
  await page.reload();
  await expect(page.locator('#course-navigation .course-level').filter({ hasText: '组装消息' })).toHaveAttribute('data-state', 'open');
  await expect(page.locator('.react-flow__edge')).toHaveCount(2);
  await openModelConnection(page); await expect(page.locator('.connection-phase')).toHaveText('未连接');
  // 没有勾"记住"：key 不在浏览器的任何一个库里。
  for (const database of await databases(page)) {
    const dump = await page.evaluate(async name => { const db = await new Promise<IDBDatabase>(resolve => { const open = indexedDB.open(name); open.onsuccess = () => resolve(open.result); }); const all = await Promise.all([...db.objectStoreNames].map(table => new Promise(resolve => { const read = db.transaction(table).objectStore(table).getAll(); read.onsuccess = () => resolve(read.result); }))); db.close(); return JSON.stringify(all); }, database);
    expect(dump, database).not.toContain(FAKE_KEY);
  }
});

test('记住连接：刷新后自动连上；删掉保存的连接就没有了', async ({ page }) => {
  await openCourse(page); await page.locator('[data-add="llm.call"]').click();
  await openModelConnection(page); await fillConnection(page, { remember: true }); await closeModelConnection(page);
  expect(await stored(page, 'connections', 'agent-learning-connections-v1')).toHaveLength(1);
  await page.reload();
  await openModelConnection(page); await expect(page.locator('.connection-phase')).toHaveText('已连接');
  await page.getByText('管理连接', { exact: true }).click(); await button(page, '删除保存的连接').click();
  await expect(page.locator('.connection-message')).toContainText('已删掉保存的连接');
  expect(await stored(page, 'connections', 'agent-learning-connections-v1')).toEqual([]);
});

test('第 1–4 关依次解锁，第五关接过第四关的方案', async ({ page, model }) => {
  await openCourse(page); await passCanvasLevels(page);
  await expect(page.locator('#course-navigation .course-level[data-state=passed]')).toHaveCount(4);
  await expect(page.locator('#course-navigation .course-level[data-state=upcoming]')).toHaveText([/第 6 关 · 上下文管理与压缩未开放/, /第 7 关/, /第 8 关/, /第 9 关/, /第 10 关/, /第 11 关 · 综合挑战未开放/]);
  expect(model.requests.length).toBeGreaterThan(18);
  await openLevel(page, '会话与运行控制', 'session-control');
  await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible();
});

test('在“模型服务”里选一家常用服务：地址自动填好，不用信任就能连', async ({ page, context, model }) => {
  await context.route('https://api.moonshot.cn/**', route => model.handle(route));
  await openCourse(page); await buildFirstLevel(page); await openModelConnection(page); await button(page, '新连接').click();
  await page.getByLabel('模型服务', { exact: true }).selectOption({ label: 'Kimi' });
  await expect(page.getByLabel('服务地址', { exact: true })).toHaveValue('https://api.moonshot.cn/v1');
  await page.getByLabel('模型名称', { exact: true }).fill('e2e-kimi-model'); await fillConnection(page);
  await expect(page.getByRole('region', { name: '信任服务地址' })).toHaveCount(0); await closeModelConnection(page);
  await runAndEvaluate(page);
  expect(model.requests.map(item => [item.url, item.model])).toEqual([['https://api.moonshot.cn/v1/chat/completions', 'e2e-kimi-model']]);
});

test('自己填的服务地址：没有信任之前连不上，信任并重新加载以后才能连', async ({ page, context, model, blocked }) => {
  const outside: string[] = []; blocked.push('https://models.example', 'https://other.example');
  await context.route('https://models.example/**', route => { outside.push(route.request().url()); return model.handle(route); });
  await openCourse(page); await buildFirstLevel(page);
  await openModelConnection(page); await page.getByLabel('模型名称', { exact: true }).fill('my-model').catch(() => undefined);
  await fillConnection(page, { endpoint: 'https://models.example/v1', remember: true });
  const approval = page.getByRole('region', { name: '信任服务地址' }); await expect(approval).toContainText('https://models.example');
  // 绕过页面自己的检查也不行：浏览器按 CSP 拦下。
  expect(await page.evaluate(() => fetch('https://models.example/v1/anything').then(() => 'sent', () => 'blocked'))).toBe('blocked');
  expect(outside).toEqual([]);
  await Promise.all([page.waitForEvent('load'), approval.getByRole('button', { name: '信任这个地址并重新加载' }).click()]);
  await openModelConnection(page); await expect(page.locator('.connection-phase')).toHaveText('已连接'); await expect(approval).toHaveCount(0); await closeModelConnection(page);
  await runAndEvaluate(page);
  expect(outside).toEqual(['https://models.example/v1/chat/completions']);
  expect(await page.evaluate(() => fetch('https://other.example/').then(() => 'sent', () => 'blocked'))).toBe('blocked');
});
