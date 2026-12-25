// 模块：选中几样收成一张模块卡，双击进去，里外各接各的，再出来。四个模块各走一遍，全程用鼠标，不点“帮我做这一步”做模块里的事。
// 在演示里做：模型的回复是预设好的，别的都是正式代码。按 1920×1080 看。
import type { Locator, Page } from '@playwright/test';
import { enterAfter, openDemo, readDraft, runSample, step, toWiring } from './by-hand';
import { intoModule, outOfModule } from './session-page';
import { button, expect, test } from './support';

test.use({ viewport: { width: 1920, height: 1080 } });
const canvas = (page: Page) => page.locator('.teaching-canvas:visible');
const ids = (page: Page) => canvas(page).locator('.canvas-node[data-node-id]').evaluateAll(nodes => nodes.map(node => (node as HTMLElement).dataset.nodeId!));
const module = (page: Page, kind: string) => canvas(page).locator(`.canvas-module-card[data-module="${kind}"]`);
const blocks = (page: Page) => canvas(page).locator('.canvas-module-block');
const notice = (page: Page) => canvas(page).locator('.canvas-notice');
/** 点一张，按住 Shift 接着点，最后点“收成模块”。 */
async function collect(page: Page, ...cards: readonly string[]) {
  for (const [i, id] of cards.entries()) await canvas(page).locator(`.canvas-node[data-node-id="${id}"] header`).click(i ? { modifiers: ['Shift'] } : {});
  await expect(canvas(page).locator('.react-flow__node.selected')).toHaveCount(cards.length); await page.locator('.canvas-module-collect:visible').click();
}
async function take(page: Page, kind: string) {
  const before = await ids(page); await page.locator(`[data-add="${kind}"]:visible`).click(); await expect.poll(async () => (await ids(page)).length).toBe(before.length + 1);
  return (await ids(page)).find(id => !before.includes(id))!;
}
/** 用鼠标从口拖到口。“模块.X”是模块卡上的口，写成 module-tools.enter；在里面，输入块、输出块写成“输入.X”“输出.X”。 */
async function drag(page: Page, wire: string, inside?: string) {
  const [from, to] = wire.split(' → ').map((end, index) => { const cut = end.lastIndexOf('.'), id = end.slice(0, cut), port = end.slice(cut + 1); return `${id === '输入' || id === '输出' ? `module-${inside}:${port}` : id}:${index ? 'input' : 'output'}:${port}`; }) as [string, string];
  const center = async (key: string) => { const box = (await canvas(page).locator(`[data-port="${key}"]`).boundingBox())!; return [box.x + box.width / 2, box.y + box.height / 2] as const; };
  await page.waitForTimeout(400); const [x, y] = await center(from), [u, v] = await center(to);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move((x + u) / 2, (y + v) / 2, { steps: 6 }); await page.mouse.move(u, v, { steps: 6 }); await page.mouse.up();
  for (const key of [from, to]) await expect(canvas(page).locator('.canvas-port').filter({ has: page.locator(`[data-port="${key}"]`) }), `${wire}：${key}`).toHaveAttribute('data-connected', 'true');
}
/** 这一层的卡谁也不压着谁，都露在组件箱和右边引导之间。 */
async function apart(page: Page) {
  await page.waitForTimeout(400); const box = async (locator: Locator) => locator.evaluateAll(nodes => nodes.map(node => { const { x, y, width, height } = node.getBoundingClientRect(); return { name: node.querySelector('header,strong,[data-port]')?.textContent || node.className, x, y, width, height }; }));
  const all = await box(canvas(page).locator('.canvas-node')), frame = (await canvas(page).boundingBox())!;
  for (const [i, a] of all.entries()) {
    expect(a.x >= frame.x && a.y >= frame.y && a.x + a.width <= frame.x + frame.width && a.y + a.height <= frame.y + frame.height, `${a.name} 露不全`).toBe(true);
    for (const b of all.slice(i + 1)) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${a.name} 压着 ${b.name}`).toBe(true);
  }
}
const solution = async (page: Page, levelId: string) => JSON.stringify((await readDraft(page, levelId)).solution);

test('上下文组装（第三关）：少选一样会说差什么；收好了双击进去，删一张、另拿一张接上，出来以后外面的线照旧，跑一次', async ({ page, model }) => {
  test.setTimeout(180_000);
  // 打开时已经收着：先拆开，再自己收。
  await page.goto('/?demo=call-tools'); await expect(page.locator('.canvas-node')).toHaveCount(3, { timeout: 60_000 }); await page.waitForTimeout(500); await page.locator('.canvas-module-release').dispatchEvent('click'); await expect(page.locator('.canvas-node')).toHaveCount(6);
  // 工牌上的格式要求和模块没关系，这一步替他做，回信才和预设的对得上。
  await expect(page.locator('.guide-announce')).toContainText('把工牌上登记单的格式要求删掉', { timeout: 60_000 }); await button(page, '帮我做这一步').first().click(); await expect(page.locator('.guide-announce')).toContainText('点“运行”，听听她怎么答');
  await collect(page, 'current', 'past', 'system'); await expect(notice(page)).toContainText('还差“消息组装”'); await expect(page.locator('.canvas-node')).toHaveCount(6); await page.mouse.click(1000, 900);
  await collect(page, 'current', 'past', 'system', 'compose'); await expect(notice(page)).toContainText('已收成“上下文组装”，里面有 4 样');
  // 四个模块一种样子：一排小图标，它管什么停上去才显示。
  const face = module(page, 'context'); await expect(face).toContainText('4 样'); await expect(face.locator('.canvas-folder-icons > span')).toHaveCount(4); await expect(face.locator('.canvas-folder')).toHaveAttribute('title', /^把发给模型的消息备齐。/); await expect(face).not.toContainText('把发给模型的消息备齐'); await expect(face).toContainText('双击进去看'); await expect(page.locator('.canvas-node')).toHaveCount(3); await apart(page);

  await intoModule(page, 'context'); await expect(page.locator('.canvas-module-bar')).toContainText('第三关'); expect((await ids(page)).sort()).toEqual(['compose', 'current', 'past', 'system']); await expect(blocks(page)).toHaveCount(1); await expect(blocks(page)).toContainText('输出'); await apart(page);
  await page.locator('.canvas-node[data-node-id="compose"] header').click(); await page.keyboard.press('Delete'); await expect(page.locator('.canvas-module-bar')).toContainText('“上下文组装”的“消息列表”，里面还没接。');
  // 输出块是固定的：点中它按 Delete，删不掉。正中间是端口的名字，点那块写着“输出”的小牌子才是点块。
  await blocks(page).locator('.canvas-module-block-tag').click(); await page.keyboard.press('Delete'); await expect(blocks(page)).toHaveCount(1);
  const compose = await take(page, 'messages.build'); await button(page, '整理布局').click(); await apart(page);
  for (const wire of [`system.text → ${compose}.system`, `past.messages → ${compose}.history`, `current.text → ${compose}.currentInput`, `${compose}.messages → 输出.messages`]) await drag(page, wire, 'context');
  await expect(page.locator('.canvas-module-bar')).not.toContainText('还没接'); await outOfModule(page); await expect(face).toContainText('4 样'); await expect(face).not.toContainText('还没接');
  await page.locator('[data-port="call:input:messages"]').waitFor(); await button(page, '运行').click(); await expect(page.locator('.letter-results')).toContainText('打不开链接', { timeout: 60_000 }); expect(model.requests).toHaveLength(0);
});

test('工具执行（第五关）：拆开再收回来，方案一个字不变；保存会话进去拿、进去接，外面还没接会说清楚，接上就打勾', async ({ page, model }) => {
  test.setTimeout(240_000); const level = 'session-control';
  // 第五关的演示不弹开场，不能用 openDemo 等“跳过”。
  await page.goto(`/?demo=${level}`); await expect(page.locator('.guide-announce').last()).toContainText('任务 1', { timeout: 60_000 }); await enterAfter(page, level, { done: 1, round: 1, reference: 0, advanced: 2 }, '记进登记簿'); await toWiring(page); await button(page, '整理布局').click(); await apart(page);
  const before = await solution(page, level), face = module(page, 'tools'); await expect(face).toContainText('2 样');
  await face.locator('header').click(); await face.locator('.canvas-module-release').click(); await expect(face).toHaveCount(0); await expect(notice(page)).toContainText('已拆开“工具执行”'); 
  await button(page, '整理布局').click(); await page.waitForTimeout(400); await collect(page, 'tool', 'got'); await expect(face).toContainText('2 样'); expect(await solution(page, level)).toBe(before);

  await intoModule(page, 'tools'); await expect(blocks(page)).toHaveCount(4); const save = await take(page, 'session.save'); await button(page, '整理布局').click(); await apart(page);
  for (const wire of [`got.next → ${save}.enter`, `${save}.next → 输出.again`, `tool.results → ${save}.results`, `输入.response → ${save}.response`]) await drag(page, wire, 'tools');
  await expect(page.locator('.canvas-module-bar')).toContainText('“工具执行”的“原始响应”，外面还没接。'); await expect(step(page, '资料取回来，先记一笔')).not.toHaveAttribute('data-state', 'done');
  await outOfModule(page); await expect(face).toContainText('3 样'); await expect(face).toContainText('“原始响应”外面还没接');
  // 只接了一头的线，接上当场就存：不等，马上刷新，还在。
  await page.reload(); await toWiring(page); await expect(face).toContainText('“原始响应”外面还没接');
  await drag(page, 'call.response → module-tools.response'); await expect(face).not.toContainText('还没接'); await expect(step(page, '资料取回来，先记一笔')).toHaveAttribute('data-state', 'done');
  expect(model.requests).toHaveLength(0);
});

test('答复处理（第六关）：进关时已经收好；拆开、收回、进去再出来，方案一个字不变，撤销也回得去', async ({ page }) => {
  test.setTimeout(180_000); const level = 'context-management';
  await openDemo(page, level); await toWiring(page); await expect(page.locator('.canvas-module-card:visible')).toHaveCount(3); await button(page, '整理布局').click(); await apart(page);
  const face = module(page, 'answer'), before = await solution(page, level), outside = await ids(page), size = (await face.locator('.canvas-folder-title span').textContent())!;
  await face.locator('header').click(); await face.locator('.canvas-module-release').click(); await expect(face).toHaveCount(0); const members = (await ids(page)).filter(id => !outside.includes(id)); expect(`${members.length} 样`).toBe(size);
  await button(page, '整理布局').click(); await page.waitForTimeout(400); await collect(page, ...members); await expect(face).toContainText(size); expect(await solution(page, level)).toBe(before);
  await canvas(page).getByRole('button', { name: '撤销', exact: true }).click(); await expect(face).toHaveCount(0); await canvas(page).getByRole('button', { name: '重做', exact: true }).click(); await expect(face).toContainText(size);
  await intoModule(page, 'answer'); await expect(blocks(page)).toHaveCount(4); expect((await ids(page)).sort()).toEqual([...members].sort()); await apart(page); await outOfModule(page); expect(await solution(page, level)).toBe(before);
});

test('上下文压缩（第六关）：写摘要的三样收起来，进去拿“检查用量”接好，出来接进那一圈；新建会话跑一次，半路自己压缩', async ({ page, model }) => {
  test.setTimeout(300_000); const level = 'context-management';
  await openDemo(page, level); await enterAfter(page, level, { done: 3, round: 3, reference: 3, advanced: 4 }, '自动压缩'); await toWiring(page); await button(page, '整理布局').click(); await page.waitForTimeout(400);
  const nodes = (await readDraft(page, level)).solution.agents[0]!.flow.nodes, only = (kind: string) => nodes.filter(node => node.kind === kind).map(node => node.id), [split, update] = [only('context.split')[0]!, only('context.update')[0]!], writer = only('llm.call').find(id => id !== 'call')!;
  await collect(page, split, writer, update); const face = module(page, 'compaction'); await expect(face).toContainText('3 样'); await button(page, '整理布局').click(); await apart(page);

  await intoModule(page, 'compaction'); await expect(blocks(page)).toHaveCount(3); const check = await take(page, 'context.check'); await button(page, '整理布局').click(); await apart(page);
  for (const wire of [`输入.enter → ${check}.enter`, `${check}.under → 输出.under`, `${check}.over → ${split}.enter`, `${update}.next → 输出.done`]) await drag(page, wire, 'compaction');
  await outOfModule(page); await expect(face).toContainText('4 样'); for (const wire of ['history.next → module-compaction.enter', 'module-compaction.under → call.enter', 'module-compaction.done → history.repeat']) await drag(page, wire);
  await expect(face).not.toContainText('还没'); await runSample(page, '再读一遍'); await expect(page.getByRole('region', { name: '上下文', exact: true })).toContainText('压缩：约');
  expect(model.requests).toHaveLength(0);
});
