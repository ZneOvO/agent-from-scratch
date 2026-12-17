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

test('选思考模式和强度；思考和回答分开显示，默认收起', async ({ page, model }) => {
  const reasoning = '站长问的是寄信，先想想要带什么。'; model.answer = () => ({ reasoning, text: '写清收信人就行。' });
  await openCourse(page); await buildFirstLevel(page); await openModelConnection(page);
  await button(page, '新连接').click(); await page.getByText('模型参数（可选）', { exact: true }).click();
  const thinking = page.getByLabel('思考模式', { exact: true }), effort = page.getByLabel('思考强度', { exact: true });
  await expect(thinking).toHaveValue(''); await thinking.selectOption('disabled'); await expect(effort).toBeDisabled();
  await thinking.selectOption('enabled'); await effort.selectOption('high');
  await fillConnection(page); await closeModelConnection(page); await button(page, '运行').click();
  await expect(button(page, '评测本次结果')).toBeEnabled({ timeout: 60_000 }); await openResults(page);
  expect(model.requests.map(item => [item.thinking, item.effort])).toEqual([[{ type: 'enabled' }, 'high']]);
  const results = page.locator('#workbench-results'), thoughts = results.getByText(reasoning);
  await expect(results.getByText('写清收信人就行。').first()).toBeVisible(); await expect(thoughts).toBeHidden();
  await results.getByText('思考过程', { exact: true }).click(); await expect(thoughts).toBeVisible();
});

test('接线的几种手势：拖到卡片上、点一下拿起再点、从输入口反着拉；空白处松手就收回，拔起的线不会丢', async ({ page }) => {
  await openCourse(page);
  for (const kind of ['input.current', 'llm.call', 'output']) await page.locator(`[data-add="${kind}"]`).click();
  await button(page, '适配画布').click(); await page.waitForTimeout(400);
  const spot = async (kind: string, side: 'input' | 'output') => { const id = await page.locator(`.canvas-node[data-node-id^="${kind.replaceAll('.', '-')}-"]`).getAttribute('data-node-id'), box = (await page.locator(`[data-port="${id}:${side}:text"]`).boundingBox())!; return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; };
  const question = await spot('input.current', 'output'), call = await spot('llm.call', 'input'), reply = await spot('llm.call', 'output'), answer = await spot('output', 'input');
  const wires = page.locator('.react-flow__edge'), hand = page.locator('.canvas-wire-preview > g'), surface = (await page.locator('.canvas-surface').boundingBox())!, blank = { x: surface.x + surface.width - 90, y: surface.y + surface.height - 130 };
  const drag = async (from: { x: number; y: number }, to: { x: number; y: number }) => { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 10 }); };

  // 空白处松手：线收回来，什么都没接。
  await drag(question, blank); await expect(hand).toHaveAttribute('data-state', 'free'); await page.mouse.up(); await expect(hand).toHaveCount(0); await expect(wires).toHaveCount(0);
  // 不用瞄准端口，拖到卡片中间就行。
  await drag(question, { x: call.x + 90, y: call.y - 40 }); await expect(hand).toHaveAttribute('data-state', 'snapped'); await page.mouse.up(); await expect(wires).toHaveCount(1); await expect(hand).toHaveCount(0);
  // 点一下拿起来，线跟着指针走，再点一下放下。Esc 也能放下。
  await page.mouse.click(reply.x, reply.y); await page.mouse.move(blank.x, blank.y, { steps: 6 }); await expect(hand).toHaveAttribute('data-state', 'free'); await page.keyboard.press('Escape'); await expect(hand).toHaveCount(0); await expect(wires).toHaveCount(1);
  await page.mouse.click(reply.x, reply.y); await page.mouse.move(answer.x - 12, answer.y, { steps: 6 }); await expect(hand).toHaveAttribute('data-state', 'snapped'); await page.mouse.click(answer.x - 12, answer.y); await expect(wires).toHaveCount(2);
  // 从输入口反着拉，接上同一根。
  await page.keyboard.press('Control+z'); await expect(wires).toHaveCount(1);
  await drag(answer, reply); await expect(hand).toHaveAttribute('data-state', 'snapped'); await page.mouse.up(); await expect(wires).toHaveCount(2);
  // 已经接着线的输入口：拔起来，放到空白处，原来的线还在。
  await drag(answer, blank); await expect(hand).toHaveAttribute('data-state', 'free'); await page.mouse.up(); await expect(hand).toHaveCount(0); await expect(wires).toHaveCount(2);
  // 画出来的是曲线，不是折线。
  for (const path of await page.locator('.react-flow__edge-path').all()) { const d = (await path.getAttribute('d'))!; expect(d).toMatch(/ C /); expect(d).not.toMatch(/[LQHV]/); }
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
  await expect(page.locator('#course-navigation .course-level[data-state=upcoming]')).toHaveText([/第 9 关/, /第 10 关/, /第 11 关 · 综合挑战未开放/]);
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

test('OpenAI 走 Responses 接口：能选思考强度，看得到思考摘要', async ({ page, context }) => {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, sent: { url: string; body: Record<string, unknown> }[] = [];
  const item = { type: 'message', id: 'msg_1', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: '欢迎光临，这里是驿站。', annotations: [] }] };
  const events = [{ type: 'response.reasoning_summary_text.delta', output_index: 0, summary_index: 0, delta: '开业第一天，要热情一点。' }, { type: 'response.output_item.done', output_index: 0, item: { type: 'reasoning', id: 'rs_1', summary: [], encrypted_content: 'gAAAA' } },
    { type: 'response.output_text.delta', output_index: 1, delta: '欢迎光临，这里是驿站。' }, { type: 'response.output_item.done', output_index: 1, item }, { type: 'response.completed', response: { usage: { input_tokens: 20, output_tokens: 60, total_tokens: 80, output_tokens_details: { reasoning_tokens: 45 } } } }];
  await context.route('https://api.openai.com/**', route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    sent.push({ url: route.request().url(), body: route.request().postDataJSON() });
    return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/event-stream' }, body: events.map(event => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join('') });
  });
  await openCourse(page); await buildFirstLevel(page); await openModelConnection(page); await button(page, '新连接').click();
  await page.getByLabel('模型服务', { exact: true }).selectOption({ label: 'OpenAI' }); await page.getByLabel('模型名称', { exact: true }).fill('gpt-x');
  await page.getByText('模型参数（可选）', { exact: true }).click(); await page.getByLabel('思考强度', { exact: true }).selectOption('high');
  await fillConnection(page); await closeModelConnection(page); await button(page, '运行').click();
  await expect(button(page, '评测本次结果')).toBeEnabled({ timeout: 60_000 }); await openResults(page);
  expect(sent.map(request => [request.url, request.body.reasoning, request.body.store])).toEqual([['https://api.openai.com/v1/responses', { effort: 'high', summary: 'auto' }, false]]);
  const results = page.locator('#workbench-results'); await expect(page.getByTestId('usage-line')).toContainText('其中思考 45');
  await results.getByText('思考过程', { exact: true }).click(); await expect(results.getByText('开业第一天，要热情一点。')).toBeVisible();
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
