// 第六关的模块：写摘要的那一串收成“上下文压缩”，收完画面露得全；任务 4 先进去接，再到外面接。选中、拖线都用鼠标，按 1920×1080 看。
// 在演示里做：模型的回复是预设好的，别的都是正式代码。
import type { Page } from '@playwright/test';
import { at, drag, enterAfter, guide, intoModule, openDemo, outOfModule, step, take, toWiring } from './by-hand';
import { button, expect, test } from './support';

test.use({ viewport: { width: 1920, height: 1080 } });
const LEVEL = 'context-management', COLLECT = '把这一串收成一个模块', ringed = (page: Page) => page.locator('.session-wiring .canvas-node').filter({ has: page.locator('.canvas-spot-tag') });
const help = async (page: Page, then: string) => { const press = guide(page).getByRole('button', { name: '帮我做这一步' }); await expect(press).toBeEnabled(); await press.click(); await expect(at(page)).toContainText(then, { timeout: 60_000 }); };
/** 露不全的几张：左边、上边出了画布，右边进了引导底下，底下压着工具条。 */
async function cut(page: Page) {
  await page.waitForTimeout(400); const frame = (await page.locator('.teaching-canvas:visible').boundingBox())!, right = (await guide(page).boundingBox())!.x, bottom = (await button(page, '整理布局').boundingBox())!.y;
  return page.locator('.session-wiring .canvas-node').evaluateAll((nodes, edge) => nodes.filter(node => { const box = node.getBoundingClientRect(); return box.left < edge.left || box.top < edge.top || box.right > edge.right || box.bottom > edge.bottom; }).map(node => node.querySelector('header')?.textContent), { left: frame.x, top: frame.y, right, bottom });
}

test('第六关：照着圈出来的几张收成“上下文压缩”，收完一张都没露不全；单独点“压缩”能用；任务 4 里面外面各接各的，两头都接上才打勾', async ({ page, model }) => {
  test.setTimeout(240_000); await openDemo(page, LEVEL); await enterAfter(page, LEVEL, { done: 1, round: 1, reference: 0, advanced: 0 }, '写成摘要');
  await help(page, '把旧内容写成摘要'); await toWiring(page); await help(page, COLLECT);
  // 替他接完，画面挪去对着新拿的几张，上面一排在外头。收完自己露全。
  expect((await cut(page)).length).toBeGreaterThan(0); await expect(step(page, COLLECT)).toContainText('它叫“上下文压缩”');
  await expect(ringed(page)).toHaveCount(3); while (await ringed(page).count()) await ringed(page).first().locator('header').click({ modifiers: ['Shift'] });
  await page.locator('.canvas-module-collect:visible').click(); await expect(at(page)).toContainText('点“压缩”'); expect(await cut(page)).toEqual([]);
  const face = page.locator('.canvas-module-card[data-module="compaction"]:visible'); await expect(face).toContainText('3 样'); await expect(face).not.toContainText('还没');
  await guide(page).getByRole('button', { name: '去会话' }).click(); await button(page, '压缩').click(); await expect(at(page)).toContainText('用新的示例文字接着干', { timeout: 60_000 });

  await enterAfter(page, LEVEL, { done: 3, round: 3, reference: 3, advanced: 3 }, '自动压缩'); await toWiring(page); await button(page, '整理布局').click();
  const first = step(page, '每次叫她之前，先看一眼用量'), second = step(page, '超过了，先压缩，再接着转'); await expect(first).toContainText('进到“上下文压缩”里改。'); await expect(ringed(page)).toHaveText(/上下文压缩.*双击进去/);
  await intoModule(page, 'compaction'); const check = await take(page, 'context.check'); await button(page, '整理布局').click();
  await drag(page, `module-compaction:enter.enter → ${check}.enter`); await drag(page, `${check}.under → module-compaction:under.under`); await expect(first).not.toHaveAttribute('data-state', 'done');
  await outOfModule(page); await drag(page, 'history.next → module-compaction.enter'); await drag(page, 'module-compaction.under → call.enter'); await expect(first).toHaveAttribute('data-state', 'done');
  await expect(second).toContainText('里面接好，外面也要接上。'); await second.getByText('卡住了').click(); await expect(second).toContainText('里面：超过了去“划分历史”'); await expect(second).toContainText('外面：循环历史接到“进入”');
  await help(page, '用示例文字让她把十三份重读一遍'); expect(model.requests).toHaveLength(0);
});

test('第六关：很旧的进度，没收过模块就到了任务 4：页面不报错，不卡住，在外面接也打勾', async ({ page, model }) => {
  test.setTimeout(120_000); await openDemo(page, LEVEL); await enterAfter(page, LEVEL, { done: 3, round: 3, reference: 3, advanced: 3 }, '自动压缩'); await toWiring(page);
  await expect(page.locator('.canvas-module-card[data-module="compaction"]')).toHaveCount(0); const [split, update] = await Promise.all(['划分历史', '应用摘要'].map(name => page.locator('.session-wiring .canvas-node[data-node-id]').filter({ has: page.locator('header').getByText(name, { exact: true }) }).getAttribute('data-node-id')));
  const check = await take(page, 'context.check'); await button(page, '整理布局').click();
  await drag(page, `history.next → ${check}.enter`); await drag(page, `${check}.under → call.enter`); await expect(step(page, '每次叫她之前，先看一眼用量')).toHaveAttribute('data-state', 'done');
  await drag(page, `${check}.over → ${split}.enter`); await drag(page, `${update}.next → history.repeat`); await expect(at(page)).toContainText('用示例文字让她把十三份重读一遍'); expect(model.requests).toHaveLength(0);
});
