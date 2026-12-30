// 学习者自己的进度：填 key、做第一关、解锁、刷新、信任自己填的服务地址。模型的回复是假的，别的都是正式代码。
import type { Page } from '@playwright/test';
import { button, closeModelConnection, databases, expect, FAKE_KEY, fillConnection, openCourse, openLevel, openModelConnection, openResults, passCanvasLevels, stored, test } from './support';
import { GREETING } from '../../apps/web/src/credentials/greeting';
import { CANVAS_LEVEL_IDS, getCanvasTaskSet } from '../../packages/levels/src/canvas-tasks';

const guide = (page: Page) => page.locator('.guide-rail');
/** 任务 1：放上 LLM Call，按 connect 的做法连上模型。 */
async function connectFirst(page: Page, connect: () => Promise<void>) {
  await page.locator('[data-add="llm.call"]').click(); await openModelConnection(page); await connect(); await closeModelConnection(page);
}
/** 任务 2：放上另外两个组件，连两条线。 */
async function buildRest(page: Page) {
  await button(page, '下一个任务：回第一封信').click();
  for (const kind of ['input.current', 'output']) await page.locator(`[data-add="${kind}"]`).click();
  await button(page, '适配画布').click(); await page.waitForTimeout(400);
  const id = (kind: string) => page.locator(`.canvas-node[data-node-id^="${kind.replaceAll('.', '-')}-"]`).getAttribute('data-node-id');
  const [input, model, output] = [await id('input.current'), await id('llm.call'), await id('output')];
  for (const [from, to] of [[input, model], [model, output]]) {
    const a = (await page.locator(`[data-port="${from}:output:text"]`).boundingBox())!, b = (await page.locator(`[data-port="${to}:input:text"]`).boundingBox())!;
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 }); await page.mouse.up();
  }
  await expect(page.locator('.react-flow__edge')).toHaveCount(2);
}
/** 从空画布到第一封信回好。 */
async function firstLetter(page: Page, connect: () => Promise<void> = () => fillConnection(page)) {
  await connectFirst(page, connect); await buildRest(page); await button(page, '运行').click();
  await expect(guide(page)).toContainText('任务 2 完成', { timeout: 60_000 });
}
/** 设了 E2E_SHOTS 就把画面存下来，给人看。 */
const shot = (page: Page, name: string) => process.env.E2E_SHOTS ? page.waitForTimeout(700).then(() => page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}.png` })) : Promise.resolve();

test('第一关从头到尾：开场、选员工、401 再改对、两封信、收尾；第二关解锁；刷新后进度还在，没有记住的 key 不在', async ({ page, model }) => {
  // 这个用例要看剧情和选人，先把准备好的记录清掉。
  await page.addInitScript(() => { if (location.origin !== 'null' && !sessionStorage.getItem('fresh')) { sessionStorage.setItem('fresh', '1'); localStorage.clear(); } });
  await page.goto('/?learn');
  const dialog = page.locator('dialog[open]'), rail = guide(page), strip = page.locator('.guide-strip'), unfold = page.locator('.guide-strip-toggle'), says = page.locator('.guide-rail .employee-bubble');
  await expect(dialog).toContainText('就会有人打来应聘'); await shot(page, '01-opening'); await button(page, '去接线').click();
  await expect(dialog).toContainText('Agent 是能把一件事办完的 AI'); await expect(dialog).toContainText('1 / 2'); await shot(page, '01-agent'); await button(page, '下一个').click();
  await expect(dialog).toContainText('电话线。电话那头是大语言模型'); await button(page, '知道了').click();
  // 后面任务的新组件介绍，一页一页点过去。
  await page.addLocatorHandler(page.locator('dialog.intro-dialog[open]'), async overlay => { await overlay.locator('footer .primary').click(); }, { noWaitAfter: true });

  // 任务 1。组件箱只有一个组件；打开设置，引导让成一条，逐栏介绍自己出来。一家都没选，没选就存不上。
  await expect(page.locator('[data-add]')).toHaveCount(1); await expect(rail).toContainText('把 LLM Call 放到画布上'); await expect(button(page, '运行')).toBeDisabled(); await shot(page, '02-task-1');
  await page.locator('[data-add="llm.call"]').click(); await page.locator('.canvas-node header').dblclick();
  await expect(strip).toContainText('第 3 / 4 步'); await expect(strip).toContainText('填好模型连接');
  const bubble = page.locator('.coach-bubble'), service = page.getByLabel('模型服务', { exact: true });
  await expect(bubble).toContainText('1 / 5'); await expect(service).toHaveValue(''); await shot(page, '02-tour');
  await page.locator('[data-action=save-component-connection]').click(); await expect(page.locator('.connection-message').first()).toContainText('先选一家模型服务');
  await service.selectOption('deepseek'); await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue('deepseek-flash');
  for (const title of ['模型名称', '服务地址', 'API key', '保存并连接']) { await bubble.getByRole('button', { name: '下一栏' }).click(); await expect(bubble.locator('h4')).toHaveText(title); }
  // Esc 先收气泡，设置还开着。
  await page.keyboard.press('Escape'); await expect(bubble).toHaveCount(0); await expect(page.locator('.component-details')).toBeVisible();
  // 填了一半去翻引导，填的东西还在。
  await page.getByLabel('API key', { exact: true }).fill(FAKE_KEY); await unfold.click(); await expect(page.locator('.guide-over')).toContainText('还没有 key？'); await shot(page, '03-strip-open');
  await page.keyboard.press('Escape'); await expect(page.locator('.guide-over')).toHaveCount(0); await expect(page.locator('.component-details')).toBeVisible(); await expect(page.getByLabel('API key', { exact: true })).toHaveValue(FAKE_KEY); await shot(page, '04-strip');
  // 点“保存并连接”会真的打一次招呼。没打通就不算接通，也没人来应聘；改好再点一次，再打一次。
  model.refuse = 401; await page.locator('[data-action=save-component-connection]').click(); await expect(page.locator('.connection-phase')).toHaveText('key 不对'); await expect(dialog).toHaveCount(0); await shot(page, '04-greeting-401');
  // 设置正开着，不放“打开 LLM Call 的设置”：点了什么都不会变。
  await expect(strip).toContainText('401：API key 不对'); await expect(button(page, '打开 LLM Call 的设置')).toHaveCount(0);
  model.refuse = undefined; await page.getByLabel('API key', { exact: true }).fill(FAKE_KEY); await page.locator('[data-action=save-component-connection]').click(); await expect(page.locator('.connection-phase')).toHaveText('已连接'); await expect(page.locator('.connection-message').first()).toContainText('打通了，对方回话了'); await shot(page, '04-greeting');
  expect(model.greetings.map(item => item.messages)).toEqual([[{ role: 'user', content: GREETING }], [{ role: 'user', content: GREETING }]]); expect(model.requests).toHaveLength(0);
  await expect(dialog).toContainText('电话响了，有人来应聘'); await shot(page, '05-pick'); await page.locator('.staff-card').filter({ hasText: 'GPT' }).click(); await page.getByRole('textbox', { name: '叫什么？' }).fill('小白'); await button(page, '就是她了').click();
  await expect(dialog).toContainText('站长，您好。我是小白。'); await button(page, '跳过').click();
  await expect(page.locator('.component-details')).toHaveCount(0); await expect(rail).toContainText('任务 1 完成'); await expect(says).toContainText('第一通电话得您打过来'); await expect(page.locator('.employee-model')).toHaveText('正在用的模型：deepseek-flash'); await shot(page, '06-task-1-done');

  // 任务 2。第一次往外打，key 不对。
  await buildRest(page); await expect(rail).toContainText('点右上角的“运行”'); await shot(page, '07-task-2');
  model.refuse = 401; await button(page, '运行').click();
  await expect(rail.getByRole('alert')).toContainText('401，API key 不对'); await expect(says).toContainText('是不是电话卡不对'); await expect(page.locator('.canvas-node[data-node-id^=llm-call]')).toContainText('401 · key 不对'); await shot(page, '08-401');
  await button(page, '打开 LLM Call 的设置').click(); await expect(page.locator('.connection-phase')).toHaveText('key 不对'); await expect(strip).toContainText('重新粘贴一次'); await shot(page, '09-401-details');
  await button(page, '运行').click(); await expect(rail.getByRole('alert')).toContainText('去 DeepSeek 平台重新建一个 key'); await expect(says).toContainText('要不换一张新卡');
  model.refuse = undefined; await button(page, '打开 LLM Call 的设置').click(); await page.getByLabel('API key', { exact: true }).fill(FAKE_KEY); await page.locator('[data-action=save-component-connection]').click(); await expect(page.locator('.connection-phase')).toHaveText('已连接');
  await closeModelConnection(page); await expect(rail.getByRole('alert')).toHaveCount(0); await expect(says).toContainText('换好卡了');
  await button(page, '运行').click(); await expect(strip).toContainText('任务 2 完成', { timeout: 60_000 }); await expect(page.locator('.letter-results .letter-answer')).toContainText('模型的回复（deepseek-flash）'); await expect(page.locator('.letter-results .letter-answer')).toContainText('信封'); await shot(page, '10-first-reply');
  await unfold.click(); await expect(page.locator('.guide-over')).toContainText('学到了：连线就是消息走的路');

  // 任务 3 就是通关检验。模型只收到这一封信。
  await button(page, '下一个任务：再来一封').click(); await expect(rail).toContainText('还是我，东西备齐了'); await expect(says).toContainText('线不用动'); await shot(page, '11-task-3');
  // 结果栏开着、模型还没回：只说正在等，跑完的组件先交出来的东西（客人的信）不能当成回信。
  await openResults(page); model.hold(); await button(page, '运行').click(); const results = page.locator('.letter-results'); await expect(results).toContainText('正在等回信'); await expect.poll(() => model.requests.length).toBe(4); await expect(results.locator('.letter-answer')).toHaveCount(0); await expect(results).not.toContainText('到了驿站怎么寄'); await shot(page, '11-waiting'); model.release();
  await expect(strip).toContainText('看看模型这次收到了什么', { timeout: 60_000 }); await expect(strip).toContainText('“还是我”是哪位'); await expect(results.locator('.letter-answer')).toContainText('模型的回复（deepseek-flash）'); await expect(page.locator('.letter-results')).toContainText('token 是模型算长度的单位'); await shot(page, '12-second-reply');
  expect(model.requests.at(-1)!.messages).toEqual([{ role: 'user', content: '还是我，东西备齐了。到了驿站怎么寄？请列出三个简短的步骤。' }]);
  await expect(page.locator('#course-navigation .course-level').filter({ hasText: '组装消息' })).toHaveAttribute('data-state', 'open');
  // 打开不算看完，点了气泡上的“看完了”才算。
  await button(page, '看模型收到了什么').click(); await expect(bubble).toContainText('模型并不知道“还是我”指的是谁'); await expect(strip).toContainText('看看模型这次收到了什么'); await shot(page, '13-look'); await button(page, '看完了').click(); await expect(strip).toContainText('收好信，结束这一关');
  // “收好信”就在顶条上，不用先展开。
  await strip.getByRole('button', { name: '收好信', exact: true }).click(); await expect(dialog).toContainText('我明天还来');
  // 信和员工说的话在同一页，按一下就收工。
  await expect(dialog).toContainText('明天我还认得出来吗'); await shot(page, '14-closing'); await button(page, '收工').click();
  await expect(rail).toContainText('这一关通关了'); await expect(button(page, '进入第二关')).toBeVisible(); await expect(page.getByTestId('usage-line')).toHaveCount(0); await shot(page, '15-passed');

  // 通关以后能写自己的信。
  await page.locator('.canvas-node[data-node-id^=input-current] header').dblclick(); await button(page, '写自己的信').click(); const own = page.getByLabel('您的信', { exact: true }); await expect(own).toHaveValue(''); await own.pressSequentially('你是谁？'); await expect(own).toHaveValue('你是谁？'); await button(page, '关闭').click();
  await button(page, '运行').click(); await expect(page.locator('.letter-results')).toContainText('您的信：你是谁？', { timeout: 60_000 }); expect(model.requests.at(-1)!.messages).toEqual([{ role: 'user', content: '你是谁？' }]);

  expect(model.requests).toHaveLength(5);
  expect(model.requests.every(item => item.url === 'https://api.deepseek.com/chat/completions' && item.authorization === `Bearer ${FAKE_KEY}`)).toBe(true);
  await page.reload();
  await expect(page.locator('#course-navigation .course-level').filter({ hasText: '组装消息' })).toHaveAttribute('data-state', 'open');
  await expect(page.locator('.react-flow__edge')).toHaveCount(2); await expect(dialog).toHaveCount(0); await expect(page.locator('.employee-name')).toHaveText('小白'); await expect(page.locator('.employee-model')).toHaveText('还没接上模型');
  await expect(page.locator('.canvas-node').filter({ hasText: 'LLM Call' })).toContainText('模型未连接，双击设置');
  await openModelConnection(page); await expect(page.locator('.connection-phase')).toHaveText('未连接');
  // 没有勾"记住"：key 不在浏览器的任何一个库里。
  for (const database of await databases(page)) {
    const dump = await page.evaluate(async name => { const db = await new Promise<IDBDatabase>(resolve => { const open = indexedDB.open(name); open.onsuccess = () => resolve(open.result); }); const all = await Promise.all([...db.objectStoreNames].map(table => new Promise(resolve => { const read = db.transaction(table).objectStore(table).getAll(); read.onsuccess = () => resolve(read.result); }))); db.close(); return JSON.stringify(all); }, database);
    expect(dump, database).not.toContain(FAKE_KEY);
  }
});

test('选思考模式和强度；思考和回答分开显示，默认收起', async ({ page, model }) => {
  const reasoning = '站长问的是寄信，先想想要带什么。'; model.answer = () => ({ reasoning, text: '写清收信人就行。' });
  await openCourse(page);
  await firstLetter(page, async () => {
    // 先选服务：换服务会把思考的设置清掉。
    await button(page, '新连接').click(); await page.getByLabel('模型服务', { exact: true }).selectOption('deepseek'); await page.getByText('模型参数（可选）', { exact: true }).click();
    const thinking = page.getByLabel('思考模式', { exact: true }), effort = page.getByLabel('思考强度', { exact: true });
    await expect(thinking).toHaveValue(''); await thinking.selectOption('disabled'); await expect(effort).toBeDisabled();
    await thinking.selectOption('enabled'); await effort.selectOption('high'); await fillConnection(page);
  });
  expect(model.requests.map(item => [item.thinking, item.effort])).toEqual([[{ type: 'enabled' }, 'high']]);
  const results = page.locator('#workbench-results'), thoughts = results.getByText(reasoning);
  await expect(results.getByText('写清收信人就行。').first()).toBeVisible(); await expect(thoughts).toBeHidden();
  await results.getByText('思考过程', { exact: true }).click(); await expect(thoughts).toBeVisible();
});

test('接线的几种手势：拖到卡片上、点一下拿起再点、从输入口反着拉；空白处松手就收回，拔起的线不会丢', async ({ page }) => {
  // 另外两个组件到任务 2 才有，所以先把任务 1 做完。
  await openCourse(page); await connectFirst(page, () => fillConnection(page)); await button(page, '下一个任务：回第一封信').click();
  for (const kind of ['input.current', 'output']) await page.locator(`[data-add="${kind}"]`).click();
  await button(page, '适配画布').click(); await page.waitForTimeout(400);
  const spot = async (kind: string, side: 'input' | 'output') => { const id = await page.locator(`.canvas-node[data-node-id^="${kind.replaceAll('.', '-')}-"]`).getAttribute('data-node-id'), box = (await page.locator(`[data-port="${id}:${side}:text"]`).boundingBox())!; return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; };
  const question = await spot('input.current', 'output'), call = await spot('llm.call', 'input'), reply = await spot('llm.call', 'output'), answer = await spot('output', 'input');
  const wires = page.locator('.react-flow__edge'), hand = page.locator('.canvas-wire-preview > g'), surface = (await page.locator('.canvas-surface').boundingBox())!, rail = (await guide(page).boundingBox())!, blank = { x: rail.x - 90, y: surface.y + surface.height - 130 };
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
  await expect(page.locator('#course-navigation .course-level[data-state=upcoming]')).toHaveCount(0);
  // 每次运行至少问一次模型，第四关在循环里还要多问几次。次数跟着题目走，不写死。
  const runs = CANVAS_LEVEL_IDS.reduce((sum, id) => { const set = getCanvasTaskSet(id)!; return sum + set.teachingRounds + set.cases.length; }, 0);
  expect(model.requests.length).toBeGreaterThan(runs);
  await openLevel(page, '会话与运行控制', 'session-control');
  await expect(page.getByRole('region', { name: '第五关工作区' })).toBeVisible();
});

test('在“模型服务”里选一家常用服务：地址自动填好，不用信任就能连', async ({ page, context, model }) => {
  await context.route('https://api.moonshot.cn/**', route => model.handle(route));
  await openCourse(page);
  await firstLetter(page, async () => {
    await button(page, '新连接').click(); await page.getByLabel('模型服务', { exact: true }).selectOption({ label: 'Kimi' });
    await expect(page.getByLabel('服务地址', { exact: true })).toHaveValue('https://api.moonshot.cn/v1');
    await page.getByLabel('模型名称', { exact: true }).fill('e2e-kimi-model'); await fillConnection(page);
    await expect(page.getByRole('region', { name: '信任服务地址' })).toHaveCount(0);
  });
  expect(model.requests.map(item => [item.url, item.model])).toEqual([['https://api.moonshot.cn/v1/chat/completions', 'e2e-kimi-model']]);
  // 删掉 LLM Call 再放一个：接着用刚才选的那家，只要重新填 key。
  await page.locator('.canvas-node[data-node-id^=llm-call] header').click(); await button(page, '删除 LLM Call').click(); await expect(page.locator('.canvas-node')).toHaveCount(2);
  await page.locator('[data-add="llm.call"]').click(); await openModelConnection(page);
  await expect(page.getByLabel('模型服务', { exact: true })).toHaveValue('Kimi'); await expect(page.getByLabel('模型名称', { exact: true })).toHaveValue('e2e-kimi-model'); await expect(page.locator('.connection-phase')).toHaveText('未连接');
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
  await openCourse(page);
  await firstLetter(page, async () => {
    await button(page, '新连接').click(); await page.getByLabel('模型服务', { exact: true }).selectOption({ label: 'OpenAI' }); await page.getByLabel('模型名称', { exact: true }).fill('gpt-x');
    await page.getByText('模型参数（可选）', { exact: true }).click(); await page.getByLabel('思考强度', { exact: true }).selectOption('high'); await fillConnection(page);
  });
  // 第一次是接电话线时打的招呼，走的也是这个接口、这份设置。
  expect(sent).toHaveLength(2); expect(JSON.stringify(sent[0]!.body)).toContain(GREETING);
  expect(sent.slice(1).map(request => [request.url, request.body.reasoning, request.body.store])).toEqual([['https://api.openai.com/v1/responses', { effort: 'high', summary: 'auto' }, false]]);
  const results = page.locator('#workbench-results'); await expect(page.getByTestId('usage-line')).toContainText('其中思考 45');
  await results.getByText('思考过程', { exact: true }).click(); await expect(results.getByText('开业第一天，要热情一点。')).toBeVisible();
});

test('自己填的服务地址：没有信任之前连不上，信任并重新加载以后才能连', async ({ page, context, model, blocked }) => {
  const outside: string[] = []; blocked.push('https://models.example', 'https://other.example');
  await context.route('https://models.example/**', route => { outside.push(route.request().url()); return model.handle(route); });
  await openCourse(page); await page.locator('[data-add="llm.call"]').click();
  await openModelConnection(page); await page.getByLabel('模型名称', { exact: true }).fill('my-model').catch(() => undefined);
  await fillConnection(page, { endpoint: 'https://models.example/v1', remember: true, phase: '还没打招呼' });
  const approval = page.getByRole('region', { name: '信任服务地址' }); await expect(approval).toContainText('https://models.example');
  // 绕过页面自己的检查也不行：浏览器按 CSP 拦下。
  expect(await page.evaluate(() => fetch('https://models.example/v1/anything').then(() => 'sent', () => 'blocked'))).toBe('blocked');
  expect(outside).toEqual([]);
  await Promise.all([page.waitForEvent('load'), approval.getByRole('button', { name: '信任这个地址并重新加载' }).click()]);
  // 信任以前没有打招呼，这时再点一次“保存并连接”，打通才算接好。
  await openModelConnection(page); await expect(page.locator('.connection-phase')).toHaveText('还没打招呼'); await expect(approval).toHaveCount(0); expect(outside).toEqual([]);
  await page.locator('[data-action=save-component-connection]').click(); await expect(page.locator('.connection-phase')).toHaveText('已连接'); expect(model.greetings).toHaveLength(1); await closeModelConnection(page);
  await buildRest(page); await button(page, '运行').click(); await expect(guide(page)).toContainText('任务 2 完成', { timeout: 60_000 });
  expect(outside).toEqual(['https://models.example/v1/chat/completions', 'https://models.example/v1/chat/completions']);
  expect(await page.evaluate(() => fetch('https://other.example/').then(() => 'sent', () => 'blocked'))).toBe('blocked');
});
