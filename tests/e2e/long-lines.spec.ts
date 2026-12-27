// 长句子到边上自动换行：第七关手册的“预览”、第十关的“三本意见簿”。看程序的地方照旧一行到底，横着滚。
import type { Locator } from '@playwright/test';
import { openDemo } from './by-hand';
import { button, expect, test } from './support';

test.use({ viewport: { width: 1920, height: 1080 } });
/** 横着伸出去多少。0 就是整句都看得见。 */
const hidden = (box: Locator) => box.evaluate(element => element.scrollWidth - element.clientWidth);

test('第七关手册的“预览”和第十关的“三本意见簿”自动换行', async ({ page }) => {
  await openDemo(page, 'skills-resources'); await page.getByRole('tab', { name: 'Skill', exact: true }).click();
  for (const card of await page.getByRole('region', { name: '示例' }).locator('.skill-card').all()) { await card.locator('summary').click(); const text = card.locator('.raw-text pre'); await expect(text).toContainText('description:'); expect(await hidden(text)).toBe(0); /* 整份露出来，底下也没有藏着的 */ for (const box of [text, card.locator('.bounded-content')]) expect(await box.evaluate(element => element.scrollHeight - element.clientHeight)).toBe(0); }
  await openDemo(page, 'subagents'); await button(page, '看意见簿').click(); const books = page.getByRole('dialog', { name: '三本意见簿' });
  for (const tab of await books.getByRole('tab').all()) { await tab.click(); const text = books.locator('.raw-text pre'); expect((await text.innerText()).length).toBeGreaterThan(1000); expect(await hidden(text)).toBe(0); }
});

test('第九关的程序照旧一行到底，不折行', async ({ page }) => {
  await openDemo(page, 'coding-permissions'); await page.getByRole('tab', { name: /^项目/ }).click();
  const lines = page.locator('.project-code-line'); await expect(lines.first()).toBeVisible(); await expect(lines.first()).toHaveCSS('white-space', 'pre');
});
