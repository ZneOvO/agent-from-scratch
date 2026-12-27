// 第十一关的引导，在真的浏览器里量（1920×1080）：题目页本站那份自己展开；任务 2 要用的两块在帮手页底下，轮到哪步就滚到哪；四处的字不顶着左边。
// 交付页三份题前面有小三角；演示进任务 2 还是“询问”，自己改得对；上午跑完，右边那栏不自己往上滚。
import type { Page } from '@playwright/test';
import { at, enterAfter, guide, openDemo } from './by-hand';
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
  // 三份题那几行前面有小三角，和“评测说明”一样，看得出能点开；展开了朝下。
  const marks = () => page.locator('.anniversary-delivery details > summary').evaluateAll(items => items.map(item => { const { display, listStyleType } = getComputedStyle(item); return `${display} ${listStyleType}`; }));
  expect(await marks()).toEqual(['list-item disclosure-open', ...Array<string>(3).fill('list-item disclosure-closed')]); await page.locator('.delivery-row summary').first().click(); expect((await marks())[1]).toBe('list-item disclosure-open');

  await enterAfter(page, 'integrated', { done: 2, round: 1, reference: 1, advanced: 1 }, '没人在旁边');
  await expect(at(page)).toContainText('在“帮手”页的“预演”里'); await expect(page.locator('.helpers-panel')).toBeVisible(); await expect.poll(() => whole(page, 'preview')).toBe(true);
  await page.getByLabel('预演哪个帮手').selectOption('修周报的'); await page.getByLabel('没人在旁边', { exact: true }).check(); await expect(at(page)).toContainText('六件都改对'); await expect.poll(() => whole(page, 'group')).toBe(true);
  await button(page, '一键试').click(); await expect(page.locator('.anniversary-group tbody tr')).toHaveCount(6); await expect.poll(() => whole(page, 'group')).toBe(true);
  // 演示也没替他改：六件里「修周报的」那件还不对。自己把“询问”改成“允许”，六件都对，才轮到“彩排”。
  const wrong = page.locator('.anniversary-group tbody tr[data-ok="false"]'); await expect(wrong).toHaveCount(1); await expect(wrong).toContainText('「修周报的」改 src/report.py 现在是拒绝');
  await page.getByRole('complementary', { name: '帮手卡' }).getByRole('button', { name: /「修周报的」/ }).click(); const rule = page.getByLabel('帮手卡第 1 条规则的结果'); await expect(rule).toHaveValue('ask'); await rule.selectOption('allow'); await button(page, '保存').click();
  await expect(wrong).toHaveCount(0); await expect(at(page)).toContainText('点“彩排”');
  expect(model.requests).toHaveLength(0);
});

test('第十一关任务 1：上午跑完，右边那栏不自己往上滚，标题旁边的“真实产品怎么看？”还在原来的地方', async ({ page }) => {
  await openDemo(page, 'integrated'); await enterAfter(page, 'integrated', { done: 1, round: 1, reference: 0, advanced: 1 }, '上午交代，下午照办');
  await guide(page).getByRole('button', { name: '看开场', exact: true }).click(); await page.getByRole('dialog').getByRole('button', { name: '关闭' }).click(); await expect(at(page)).toContainText('开上午的对话');
  const products = guide(page).getByRole('button', { name: '真实产品怎么看？' }), before = (await products.boundingBox())!.y; await page.waitForTimeout(600);
  await button(page, '帮我做这一步').click(); await expect(at(page)).toContainText('开下午的对话', { timeout: 90_000 }); await page.waitForTimeout(600);
  await expect(guide(page).locator('.session-guide-said')).toHaveCount(1); expect(Math.abs((await products.boundingBox())!.y - before)).toBeLessThan(2);
});
