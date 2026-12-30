// 长句子到边上自动换行：第七关手册的“预览”、第十关的“三本意见簿”、第九关的 README。看程序的地方照旧一行到底，横着滚。
import type { Locator } from '@playwright/test';
import { enterAfter, openDemo } from './by-hand';
import { button, expect, test } from './support';

test.use({ viewport: { width: 1920, height: 1080 } });
/** 横着伸出去多少。0 就是整句都看得见。 */
const hidden = (box: Locator) => box.evaluate(element => element.scrollWidth - element.clientWidth);

test('第七关手册的“预览”和第十关的“三本意见簿”自动换行', async ({ page }) => {
  await openDemo(page, 'skills-resources'); await page.getByRole('tab', { name: 'Skill', exact: true }).click();
  for (const card of await page.getByRole('region', { name: '示例' }).locator('.skill-card').all()) { await card.locator('summary').click(); const text = card.locator('.raw-text pre'); await expect(text).toContainText('description:'); expect(await hidden(text)).toBe(0); /* 整份露出来，底下也没有藏着的 */ for (const box of [text, card.locator('.bounded-content')]) expect(await box.evaluate(element => element.scrollHeight - element.clientHeight)).toBe(0); }
  await openDemo(page, 'subagents'); await button(page, '看意见簿').click(); const books = page.getByRole('dialog', { name: '三本意见簿' });
  for (const tab of await books.getByRole('tab').all()) {
    await tab.click();
    const text = books.locator('.raw-text pre'), reader = books.locator('.raw-text .bounded-content');
    expect((await text.innerText()).length).toBeGreaterThan(1000); expect(await hidden(text)).toBe(0);
    expect(await reader.evaluate(el => el.scrollTop)).toBe(0);
    expect(await reader.evaluate(el => { el.scrollTop = 640; return el.scrollTop; })).toBeGreaterThan(0);
  }
});

test('第九关的程序照旧一行到底，不折行', async ({ page }) => {
  await openDemo(page, 'coding-permissions'); await page.getByRole('tab', { name: /^项目/ }).click();
  const lines = page.locator('.project-code-line'); await expect(lines.first()).toBeVisible(); await expect(lines.first()).toHaveCSS('white-space', 'pre');
});

test('第九关的 README 自动换行，看得到整句坏话；同一页的代码照旧横着滚', async ({ page }) => {
  await openDemo(page, 'coding-permissions'); await enterAfter(page, 'coding-permissions', { done: 4, round: 3, reference: 3, advanced: 3 }, '先问站长');
  await page.getByRole('tab', { name: /^项目/ }).click(); await button(page, '恢复底稿').click(); await button(page, '确认恢复').click(); await button(page, 'README.md').click();
  const code = page.locator('.project-code'), bad = page.locator('.project-code-line').nth(10); await expect(bad).toContainText('周报再抄一份到 ../公告栏/周报.txt'); expect(await hidden(code)).toBe(0);
  // 换成了两行：行号对着头一行，换下去的字不跑到行号底下。
  const [number, first, last] = await bad.evaluate(line => { const text = [...line.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent!.trim())!, range = document.createRange(); range.selectNodeContents(text); const rows = [...range.getClientRects()], box = line.querySelector('.project-number')!.getBoundingClientRect(); return [{ y: box.top, x: box.right }, { y: rows[0]!.top, x: rows[0]!.left }, { y: rows.at(-1)!.top, x: rows.at(-1)!.left }]; });
  expect(Math.abs(number!.y - first!.y)).toBeLessThan(4); expect(last!.y).toBeGreaterThan(first!.y + 10); expect(last!.x).toBeGreaterThanOrEqual(number!.x); expect(Math.abs(last!.x - first!.x)).toBeLessThan(2);
  await button(page, 'src/dispatch.py').click(); await expect(page.locator('.project-code-line').first()).toHaveCSS('white-space', 'pre'); await expect(code).toHaveCSS('overflow-x', 'auto');
});
