// 第八轮走查第 5、9、16 条，在真的浏览器里量（1920×1080）。
// 第十关：“保存”钉在“帮手”页最底下，滚到哪都看得见；改了没保存就点“开始运行”，不跑，翻回来说一声；“对照”两边的时间线用同一把尺子。
// 第九关导入：点了“跑测试”，气泡自己收掉，结果一个字也不被压着。不点“帮我做这一步”。
import type { Page } from '@playwright/test';
import { at, enterAfter, openDemo, runSample, step } from './by-hand';
import { button, expect, test } from './support';

test.use({ viewport: { width: 1920, height: 1080 } });

const tab = (page: Page, level: string, name: string) => page.getByRole('tablist', { name: `${level}入口` }).getByRole('tab', { name });

test('第十关任务 2 自己动手：“同时几个”要保存才算数，没保存不跑；跑完两边对照，短的那次画得短', async ({ page, model }) => {
  test.setTimeout(300_000);
  await openDemo(page, 'subagents'); await enterAfter(page, 'subagents', { done: 1, round: 1, reference: 1, advanced: 0 }, '招一个帮手'); await runSample(page, '一个一个读'); await expect(step(page, '用示例文字跑一次')).toHaveAttribute('data-state', 'done');
  await enterAfter(page, 'subagents', { done: 2, round: 1, reference: 1, advanced: 1 }, '一起派出去'); const helpers = tab(page, '第十关', '帮手'), save = button(page, '保存'), scroll = page.locator('.helpers-scroll');
  await expect(helpers).toHaveAttribute('aria-selected', 'true'); expect(await scroll.evaluate(element => element.scrollHeight > element.clientHeight + 100)).toBe(true);
  for (const top of [0, 300, 99_999]) { await scroll.evaluate((element, y) => { element.scrollTop = y; }, top); await expect(save).toBeInViewport({ ratio: 1 }); }
  await page.getByLabel('同时几个').selectOption('3'); await expect(page.locator('.helpers-save')).toContainText('改了，还没保存。'); await expect(step(page, '把“同时几个”改成 3')).toHaveAttribute('data-state', 'now');
  // 没保存就去跑：不跑，翻回来说一声，改的还在。
  await tab(page, '第十关', '会话').click(); await expect(helpers.getByRole('img', { name: '改了还没保存' })).toBeVisible(); await button(page, '新建会话').click(); const made = page.getByRole('dialog', { name: '新建会话' }); await made.getByLabel('会话名称').fill('一起读'); await made.getByRole('button', { name: '确定', exact: true }).click(); await expect(page.locator('.session-talk-head h3')).toHaveText('一起读');
  await button(page, '示例文字：当前任务').click(); await button(page, '开始运行').click(); await expect(helpers).toHaveAttribute('aria-selected', 'true'); await expect(page.locator('.session-toast')).toContainText('改了还没保存'); await expect(page.getByLabel('同时几个')).toHaveValue('3');
  await save.click(); await expect(page.locator('.helpers-save')).toContainText('存好了。'); await expect(step(page, '把“同时几个”改成 3')).toHaveAttribute('data-state', 'done');
  await tab(page, '第十关', '会话').click(); await expect(button(page, '开始运行')).toBeEnabled(); await button(page, '开始运行').click(); await expect(at(page)).toContainText('看看时间线', { timeout: 60_000 }); await button(page, '看完了').click(); await button(page, '对照').click();
  // 横线一共多长，和写着的秒数一样的比例。
  const sides = await page.locator('dialog.compare-dialog[open] section[aria-label="时间线"]').evaluateAll(all => all.map(side => ({ length: side.querySelector('.helper-timeline-track')!.getBoundingClientRect().width, seconds: Number(/一共 ([\d.]+) 秒/.exec(side.textContent!)![1]) })));
  expect(sides).toHaveLength(2); const [slow, quick] = sides as [typeof sides[number], typeof sides[number]]; expect(quick.seconds).toBeLessThan(slow.seconds); expect(Math.abs(quick.length / slow.length - quick.seconds / slow.seconds)).toBeLessThan(0.06);
  expect(model.requests).toHaveLength(0);
});

test('第九关导入：气泡叫他点“跑测试”，点了气泡就收掉，结果没被压着，这一步打勾', async ({ page, model }) => {
  test.setTimeout(180_000);
  await openDemo(page, 'coding-permissions'); const bubble = page.locator('.coach-bubble'); await expect(bubble).toContainText('点“跑测试”'); await button(page, '跑测试').click(); await expect(bubble).toHaveCount(0);
  const result = page.locator('.project-tests-headline'); await expect(result).toContainText('没过', { timeout: 120_000 }); await expect(step(page, '到“项目”看看派件程序')).toHaveAttribute('data-state', 'done'); await expect(bubble).toHaveCount(0);
  expect(await page.locator('.project-tests li').evaluateAll(items => items.every(item => { const box = item.getBoundingClientRect(); return item.contains(document.elementFromPoint(box.left + 30, box.top + 8)); }))).toBe(true); expect(model.requests).toHaveLength(0);
});
