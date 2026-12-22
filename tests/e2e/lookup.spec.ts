// 引导头部的“随手查”和“重看开场”：第一关（画布关）和第五关（会话关）共用，两边都看。按 1920×1080 看，用演示走，不用填 key。
import type { Page } from '@playwright/test';
import { API_DOCS } from '../../apps/web/src/levels/canvas/lookup';
import { button, expect, test } from './support';

test.use({ viewport: { width: 1920, height: 1080 } });
/** 设了 E2E_SHOTS 就把画面存下来，给人看。 */
const shot = (page: Page, name: string) => process.env.E2E_SHOTS ? page.waitForTimeout(700).then(() => page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}.png` })) : Promise.resolve();
const box = async (page: Page, selector: string) => (await page.locator(selector).boundingBox())!;

for (const { name, id, address, ready, groups } of [
  { name: '第一关', id: 'level-1', address: '/?demo=connect-model', ready: (page: Page) => page.getByText('这是演示', { exact: true }), groups: ['常见的词', '接上模型', '花钱和 token', '画布和组件'] },
  { name: '第五关', id: 'level-5', address: '/?demo=session-control', ready: (page: Page) => page.getByRole('region', { name: '第五关工作区' }), groups: ['这一关', '接上模型', '花钱和 token', '组件'] },
]) {
  test(`${name}的随手查：一页盖住引导，目录分组，翻到一条再翻回来；“重看开场”在旁边`, async ({ page }) => {
    await page.goto(address); await expect(ready(page)).toBeVisible({ timeout: 60_000 });
    const panel = page.getByRole('region', { name: '随手查' }), head = page.locator('.guide-head');
    await expect(head.getByRole('button')).toHaveText(['随手查', '重看开场', '']); await shot(page, `lookup-${id}-1-closed`);
    // 三个按钮排在一行里，没有挤出头部。
    const tops = await head.getByRole('button').evaluateAll(buttons => buttons.map(item => Math.round(item.getBoundingClientRect().top))); expect(new Set(tops).size).toBe(1);
    expect(await head.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await button(page, '随手查').click(); await expect(panel.locator('.guide-lookup-group > h3')).toHaveText(groups); await shot(page, `lookup-${id}-2-list`);
    // 从头部的下边一直盖到卡片的底，左右也盖满。
    await page.waitForTimeout(300);
    const card = await box(page, '.guide-card'), top = await box(page, '.guide-head'), sheet = await box(page, '.guide-lookup-panel');
    expect(Math.abs(sheet.y - (top.y + top.height))).toBeLessThanOrEqual(1); expect(Math.abs(sheet.y + sheet.height - (card.y + card.height))).toBeLessThanOrEqual(2); expect(Math.abs(sheet.width - card.width)).toBeLessThanOrEqual(2);
    for (const [title, file] of [['信很短，怎么算几十个 token', '3-tokens'], ['API 文档在哪看', '4-docs']] as const) {
      await panel.getByRole('button', { name: title, exact: true }).click(); await expect(panel.locator('h3')).toHaveText([title]); await shot(page, `lookup-${id}-${file}`);
      expect(await panel.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
      await panel.getByRole('button', { name: '全部条目' }).click(); await expect(panel.locator('.guide-lookup-group > h3')).toHaveText(groups); await expect(panel.getByRole('button', { name: title, exact: true })).toBeFocused();
    }
    await page.keyboard.press('Escape'); await expect(panel).toHaveCount(0); await expect(button(page, '随手查')).toBeFocused();
    await head.getByRole('button', { name: '重看开场' }).click(); await expect(page.locator('dialog[open]')).toBeVisible(); await shot(page, `lookup-${id}-5-opening`);
  });
}

test('随手查里的网址：每家点一遍，都在新标签页打开，这一页还在原处', async ({ page, context }) => {
  // 测试不联网：这几个网址由测试自己应答，只看点了以后去的是不是那里。网址能不能打开，是人工逐个核对的。
  const opened: string[] = [];
  await context.route(url => API_DOCS.some(link => link.href === url.href), route => { opened.push(route.request().url()); return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>文档</title>' }); });
  await page.goto('/?demo=connect-model'); await expect(page.getByText('这是演示', { exact: true })).toBeVisible({ timeout: 60_000 });
  await button(page, '随手查').click(); const panel = page.getByRole('region', { name: '随手查' }); await panel.getByRole('button', { name: 'API 文档在哪看', exact: true }).click();
  const links = panel.getByRole('link'); await expect(links).toHaveCount(API_DOCS.length);
  for (let index = 0; index < API_DOCS.length; index++) {
    const tab = context.waitForEvent('page'); await links.nth(index).click(); const next = await tab; await next.waitForLoadState(); expect(next.url()).toBe(API_DOCS[index]!.href); await next.close();
  }
  expect(opened).toEqual(API_DOCS.map(link => link.href)); await expect(panel.locator('h3')).toHaveText(['API 文档在哪看']);
});
