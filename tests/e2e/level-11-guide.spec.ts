// 第十一关的引导，在真的浏览器里量（1920×1080）：题目页本站那份自己展开；任务 2 要用的两块在帮手页底下，轮到哪步就滚到哪；四处的字不顶着左边。
import type { Page } from '@playwright/test';
import { at, enterAfter, openDemo } from './by-hand';
import { button, expect, test } from './support';

test.use({ viewport: { width: 1920, height: 1080 } });

/** 这一块整个露在外面，没被上下切掉。 */
const whole = (page: Page, look: string) => page.locator(`.session-tab-content [data-look="${look}"]:visible`).evaluate(element => { const box = element.getBoundingClientRect(), outer = element.closest('.session-tab-content')!.getBoundingClientRect(); return box.top >= outer.top && box.bottom <= outer.bottom; });
/** 里面第一块字离左边多远。 */
const gap = (page: Page) => page.locator('.session-tab-content').evaluate(element => Math.min(...[...element.querySelectorAll('p, summary, h3')].filter(item => item.getClientRects().length).map(item => item.getBoundingClientRect().left)) - element.getBoundingClientRect().left);

test('第十一关：本站那份题自己展开，气泡贴着它；帮手页自己滚到“预演”，再滚到“没人在旁边那组”；字不顶着左边', async ({ page, model }) => {
  await openDemo(page, 'integrated');
  const cards = page.locator('.question-card'), bubble = page.locator('.coach-bubble'); await expect(cards.first()).toContainText('上午您要说的话'); expect(await cards.evaluateAll(items => items.map(item => (item as HTMLDetailsElement).open))).toEqual([true, false, false, false, false]);
  await expect(bubble).toContainText('本站这份题'); const home = (await cards.first().boundingBox())!; await expect.poll(async () => Math.abs((await bubble.boundingBox())!.y - home.y - home.height)).toBeLessThan(30);
  expect(await gap(page)).toBeGreaterThan(16); await page.getByRole('tab', { name: '交付' }).click(); await expect(page.locator('.delivery-rules')).toBeVisible(); expect(await gap(page)).toBeGreaterThan(16);

  await enterAfter(page, 'integrated', { done: 2, round: 1, reference: 2, advanced: 1 }, '没人在旁边');
  await expect(at(page)).toContainText('在“帮手”页的“预演”里'); await expect(page.locator('.helpers-panel')).toBeVisible(); await expect.poll(() => whole(page, 'preview')).toBe(true);
  await page.getByLabel('预演哪个帮手').selectOption('修周报的'); await page.getByLabel('没人在旁边', { exact: true }).check(); await expect(at(page)).toContainText('六件都改对'); await expect.poll(() => whole(page, 'group')).toBe(true);
  await button(page, '一键试').click(); await expect(page.locator('.anniversary-group tbody tr')).toHaveCount(6); await expect.poll(() => whole(page, 'group')).toBe(true);
  expect(model.requests).toHaveLength(0);
});
