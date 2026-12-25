// 画布上的手感：摆放、删旧线、点线、提示牌。按 1920×1080 看，用演示走，不用填 key。
import type { Page } from '@playwright/test';
import { button, expect, test } from './support';

test.use({ viewport: { width: 1920, height: 1080 } });
const help = async (page: Page, step: string) => { await expect(page.locator('.guide-announce')).toContainText(step, { timeout: 60_000 }); await button(page, '帮我做这一步').first().click(); };
const card = async (page: Page, id: string) => (await page.locator(`.canvas-node[data-node-id^="${id}"]`).boundingBox())!;
const chosen = (page: Page) => page.locator('.react-flow__edge.selected').evaluateAll(edges => edges.map(edge => edge.getAttribute('aria-label')));

test('第一关：“双击这里”的牌子在组件下面，不被“配置 / 删除”挡住', async ({ page }) => {
  await page.goto('/?demo=connect-model'); await expect(page.getByText('这是演示', { exact: true })).toBeVisible({ timeout: 60_000 });
  await page.locator('[data-add="llm.call"]').click(); const tag = page.locator('.canvas-spot-tag'); await expect(tag).toHaveText('双击这里，打开设置');
  const [label, bar, model] = [(await tag.boundingBox())!, (await page.locator('.canvas-node-actions').boundingBox())!, await card(page, 'llm-call')];
  expect(label.y).toBeGreaterThan(model.y + model.height); expect(bar.y + bar.height).toBeLessThan(model.y);
});
test('第二关演示：三样排成一行；组装放到 LLM Call 左边；旧线亮起来，点附近或者点端口都选中它，按 Delete 只删它', async ({ page }) => {
  await page.goto('/?demo=compose-messages'); await expect(page.locator('.canvas-node')).toHaveCount(3, { timeout: 60_000 }); await page.waitForTimeout(500);
  const [input, model, output] = [await card(page, 'current'), await card(page, 'call'), await card(page, 'output')], shelf = (await page.locator('.canvas-shelf').boundingBox())!, rail = (await page.locator('.guide-rail').boundingBox())!;
  expect(input.x).toBeGreaterThan(shelf.x + shelf.width); expect(model.x).toBeGreaterThan(input.x + input.width); expect(output.x).toBeGreaterThan(model.x + model.width); expect(output.x + output.width).toBeLessThan(rail.x);
  expect(Math.abs(input.y - model.y)).toBeLessThan(2); expect(Math.abs(output.y - model.y)).toBeLessThan(2);

  // “消息列表”导入时不出现；进了工牌任务卡片往下长，左上角不动，三样还是一排。
  const list = page.locator('[data-port="call:input:messages"]'); await expect(list).toHaveCount(0); await button(page, '跳过导入').click(); await expect(list).toHaveCount(1);
  const grown = await card(page, 'call'); expect(Math.abs(grown.x - model.x)).toBeLessThan(2); expect(Math.abs(grown.y - model.y)).toBeLessThan(2); expect(grown.height).toBeGreaterThan(model.height); expect(grown.y + grown.height).toBeLessThan(1080);
  await help(page, '放上“系统提示”和“消息组装”'); await page.waitForTimeout(400);
  const [compose, moved, last] = [await card(page, 'messages-build'), await card(page, 'call'), await card(page, 'output')];
  expect(compose.x + compose.width).toBeLessThan(moved.x); expect(Math.abs(compose.y - moved.y)).toBeLessThan(2); expect(last.x + last.width).toBeLessThan(rail.x);
  await help(page, '在工牌上写她的名字'); await help(page, '把工牌接到组装上'); await help(page, '把信接到组装上');

  const old = page.locator('.react-flow__edge').filter({ has: page.locator('.canvas-wire-cut') }), wires = page.locator('.react-flow__edge'), tag = page.locator('.canvas-cut-tag'), name = '数据 current.text 到 call.text';
  await expect(old).toHaveAttribute('aria-label', name); await expect(tag).toHaveText('点这根，再按 Delete'); await expect(wires).toHaveCount(4);
  // 点它起头的端口：和新线共用这个口，也选中旧线，不进接线状态。
  const port = (await page.locator('[data-port="current:output:text"]').boundingBox())!; await page.mouse.click(port.x + port.width / 2, port.y + port.height / 2);
  expect(await chosen(page)).toEqual([name]); await expect(page.locator('.teaching-canvas')).toHaveAttribute('data-wiring', 'false'); await expect(page.locator('.react-flow__node.selected')).toHaveCount(0);
  await page.mouse.click(1000, 900); expect(await chosen(page)).toEqual([]);
  // 没点准，差 20px 也算。
  const middle = await old.locator('.react-flow__edge-path').evaluate((path: SVGPathElement) => { const p = path.getPointAtLength(path.getTotalLength() / 2), m = path.getScreenCTM()!; return { x: p.x * m.a + m.e, y: p.y * m.d + m.f }; });
  await page.mouse.click(middle.x, middle.y + 20); expect(await chosen(page)).toEqual([name]); await expect(tag).toContainText('按 Delete 删掉');
  await page.mouse.click(1000, 900); expect(await chosen(page)).toEqual([]);
  // 牌子贴在这根线上：线从牌子的框里穿过去。点牌子也选中它。
  const label = (await tag.boundingBox())!, through = await old.locator('.react-flow__edge-path').evaluate((path: SVGPathElement, box) => { const m = path.getScreenCTM()!, total = path.getTotalLength(); return Array.from({ length: 401 }, (_, i) => path.getPointAtLength(total * i / 400)).some(p => { const x = p.x * m.a + m.e, y = p.y * m.d + m.f; return x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height; }); }, label);
  expect(through).toBe(true); await tag.click(); expect(await chosen(page)).toEqual([name]); await expect(tag).toContainText('按 Delete 删掉');
  await page.keyboard.press('Delete'); await expect(wires).toHaveCount(3); await expect(old).toHaveCount(0); await expect(page.locator('.canvas-node')).toHaveCount(5); await expect(page.locator('.guide-announce')).toContainText('把叠好的消息交给电话线');
});
test('第三关演示：收成模块、整理，双击进去只看得到里面几样，谁也不压着谁；回到上一层，外面几样还在原处', async ({ page }) => {
  // 打开时已经收着：先拆开，再自己收。
  await page.goto('/?demo=call-tools'); await expect(page.locator('.canvas-node')).toHaveCount(3, { timeout: 60_000 }); await page.waitForTimeout(500); await page.locator('.canvas-module-release').dispatchEvent('click'); await expect(page.locator('.canvas-node')).toHaveCount(6);
  for (const [i, id] of ['current', 'past', 'system', 'compose'].entries()) await page.locator(`.canvas-node[data-node-id="${id}"] header`).click(i ? { modifiers: ['Shift'] } : {});
  await button(page, '收成模块').click(); const module = page.locator('.canvas-module-card[data-module="context"]'); await expect(module).toContainText('上下文组装'); await expect(module).toContainText('4 样'); await expect(page.locator('.canvas-node')).toHaveCount(3);
  await button(page, '整理布局').click(); await page.waitForTimeout(400); const model = await card(page, 'call'), output = await card(page, 'output'), closed = (await module.boundingBox())!; expect(model.x).toBeGreaterThan(closed.x + closed.width);

  // 里面：四样，加一个输出块。标签压不到线底下，点得到。
  await module.locator('header').dblclick(); const bar = page.locator('.canvas-module-bar'); await expect(bar).toContainText('上下文组装'); await page.waitForTimeout(300); await expect(page.locator('.canvas-node[data-node-id]')).toHaveCount(4); await expect(page.locator('.canvas-module-block')).toHaveCount(1);
  const boxes = await page.locator('.canvas-node').evaluateAll(nodes => nodes.map(node => { const { x, y, width, height } = node.getBoundingClientRect(); return { id: node.getAttribute('data-node-id') ?? '输出块', x, y, width, height }; })); expect(boxes).toHaveLength(5);
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${a.id} 压着 ${b.id}`).toBe(true);
  const rail = (await page.locator('.guide-rail').boundingBox())!; expect(Math.max(...boxes.map(b => b.x + b.width))).toBeLessThan(rail.x); await expect(page.locator('.react-flow__node.selected')).toHaveCount(0);

  await page.locator('.canvas-module-back').click(); await expect(module).toBeVisible(); await expect(bar).toHaveCount(0); await page.waitForTimeout(300);
  for (const [id, before] of [['call', model], ['output', output]] as const) { const now = await card(page, id); expect(Math.abs(now.x - before.x)).toBeLessThan(1); expect(Math.abs(now.width - before.width)).toBeLessThan(1); }
});
test('第三关演示：详情开着，按住 Shift 照样一次选好几样、收成模块；右边的详情不换人，看过的 LLM Call 不会一起选上', async ({ page }) => {
  // 打开时已经收着：先拆开，再自己收。
  await page.goto('/?demo=call-tools'); await expect(page.locator('.canvas-node')).toHaveCount(3, { timeout: 60_000 }); await page.waitForTimeout(500); await page.locator('.canvas-module-release').dispatchEvent('click'); await expect(page.locator('.canvas-node')).toHaveCount(6);
  const pick = (id: string) => page.locator(`.canvas-node[data-node-id="${id}"] header`), title = page.locator('.component-details h2').first();
  // 双击打开，在详情里点一下：键盘焦点进了详情，以前到这一步 Shift 就不管用了。画布上不再点 LLM Call：再点一下算自己选中它，会一起合进去。
  await pick('call').dblclick(); await expect(title).toBeVisible(); const name = (await title.textContent())!; await page.locator('.component-details').getByRole('tab', { name: '本轮详情' }).click(); await expect(page.locator('.component-details :focus')).toHaveCount(1);
  for (const id of ['current', 'past', 'system', 'compose']) await pick(id).click({ modifiers: ['Shift'] });
  expect((await page.locator('.react-flow__node.selected .canvas-node').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-node-id')))).sort()).toEqual(['compose', 'current', 'past', 'system']); await expect(title).toHaveText(name);
  await button(page, '收成模块').click(); const module = page.locator('.canvas-module-card[data-module="context"]'); await expect(module).toContainText('上下文组装'); await expect(module).toContainText('4 样');
});
