// 导入和“先跑一次”不给跳过（docs/plans/learner-experience/real-products-and-level-10-spec.md 第二节）：跑到一半断了不算，写清楚，再点一次能接着走。
// 第四关用学习页面（模型是假的），断三种：服务商拒绝、自己点停止、跑着的时候刷新。第十、十一关用演示，跑到一半自己停下。按 1920×1080 看。
import type { Page } from '@playwright/test';
import { openDemo, step } from './by-hand';
import { button, expect, fillConnection, openCourse, openLevel, openModelConnection, passCanvasLevels, test } from './support';

test.use({ viewport: { width: 1920, height: 1080 } });
/** 设了 E2E_SHOTS 就把画面存下来，给人看。 */
const shot = (page: Page, name: string) => process.env.E2E_SHOTS ? page.waitForTimeout(500).then(() => page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}.png` })) : Promise.resolve();
const at = (page: Page) => page.locator('.guide-announce').last(), now = (page: Page) => page.locator('.guide-steps > li[aria-current=step]'), noSkip = (page: Page) => expect(page.locator('.guide-rail').getByRole('button', { name: /跳过/ })).toHaveCount(0);
const AGAIN = '刚才那次没跑成，不算';

test('第四关从没有位置记录的进度打开，Tool Use 也在引导栏外面', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await openCourse(page); await passCanvasLevels(page); await openLevel(page, '搭建循环', 'build-loop');
  const tool = page.locator('.canvas-node').filter({ hasText: 'Tool Use' });
  await expect(tool).toBeInViewport({ ratio: 0.99 });
  await tool.click({ trial: true });
});

test('第四关导入跑到一半断了：拒绝、停止、刷新都不算，说清再点一次；跑成了接着走', async ({ page, model }) => {
  test.setTimeout(120_000);
  await openCourse(page); await passCanvasLevels(page); await openLevel(page, '搭建循环', 'build-loop');
  const run = button(page, '运行').first(), first = '听听她怎么答', row = page.locator('.guide-steps > li').filter({ hasText: first }), connect = async () => { await openModelConnection(page); await fillConnection(page); await button(page, '关闭组件详情').click(); await expect(run).toBeEnabled(); };
  await noSkip(page); await connect(); await expect(at(page)).toContainText(first); await noSkip(page); await shot(page, '04-导入-1-没有跳过'); await expect(now(page)).not.toContainText(AGAIN);
  model.refuse = 503; await run.click(); await expect(now(page)).toContainText(`${AGAIN}。再点一次“运行”。`); await expect(at(page)).toContainText('卡住了'); await expect(row).toHaveAttribute('data-state', 'now'); await shot(page, '04-导入-2-服务商拒绝');
  model.refuse = undefined; model.hold(); await run.click(); await button(page, '停止').click(); model.release(); await expect(run).toBeVisible(); await expect(now(page)).toContainText(AGAIN); await expect(row).toHaveAttribute('data-state', 'now'); await shot(page, '04-导入-3-自己停下');
  // 跑着的时候刷新：key 没了，先重新接上；接好还是这一步，还说得出那次不算。
  model.hold(); await run.click(); await expect(button(page, '停止')).toBeVisible(); await page.reload(); model.release(); await expect(at(page)).toContainText('重新接上电话线', { timeout: 60_000 }); await connect(); await expect(at(page)).toContainText(first); await expect(now(page)).toContainText(AGAIN); await shot(page, '04-导入-4-刷新过');
  await run.click(); await expect(at(page)).toContainText('第 2 / 3 步。找另一份资料写在哪'); await shot(page, '04-导入-5-接着走');
});

test('第十关导入跑到一半点“停止”：不算，再新建一个会话跑一次，接着走', async ({ page, model }) => {
  test.setTimeout(180_000);
  await openDemo(page, 'subagents'); await noSkip(page); await expect(at(page)).toContainText('打开一本意见簿看看'); await button(page, '帮我做这一步').click(); const books = page.locator('dialog.session-dialog[open]'); await expect(books).toBeVisible(); await books.getByRole('button', { name: '关闭' }).click();
  await expect(at(page)).toContainText('新建一个会话，用示例文字跑一次'); await button(page, '帮我做这一步').click();
  // 还没叫到她就停：那句话没用掉。读上书了再停：要新建一个会话。两种都不算，刷新过也说得出来。
  await button(page, '停止').click({ timeout: 30_000 }); await expect(now(page)).toContainText(AGAIN, { timeout: 30_000 }); await noSkip(page); await shot(page, '10-导入-1-停下');
  // 又跑起来了：正在跑的时候不说上次没跑成。
  const rerunning = async () => { await expect(button(page, '停止')).toBeVisible({ timeout: 30_000 }); await expect(page.locator('.chat-tools').last()).toBeVisible({ timeout: 30_000 }); expect(await page.evaluate(() => { const step = document.querySelector('.guide-steps > li[aria-current=step]')!, stop = [...document.querySelectorAll('button')].some(item => item.textContent?.trim() === '停止'); return { stop, title: step.textContent!.includes('新建一个会话，用示例文字跑一次'), missed: step.textContent!.includes('没跑成') }; })).toEqual({ stop: true, title: true, missed: false }); };
  await button(page, '帮我做这一步').click(); await rerunning(); await button(page, '停止').click(); await expect(now(page)).toContainText(`${AGAIN}。再新建一个会话，用示例文字跑一次。`, { timeout: 30_000 }); await shot(page, '10-导入-2-读到一半停下');
  await page.reload(); await expect(now(page)).toContainText(AGAIN, { timeout: 60_000 });
  // 导入那次读到第三本就放不下了，停在那儿也算跑过。
  await button(page, '帮我做这一步').click(); await rerunning(); await shot(page, '10-导入-4-重跑的时候'); await expect(step(page, '新建一个会话，用示例文字跑一次')).toHaveAttribute('data-state', 'done', { timeout: 60_000 }); await expect(at(page)).toContainText('看看这次发给模型的消息'); await shot(page, '10-导入-3-接着走'); expect(model.requests).toHaveLength(0);
});

test('第十一关彩排到一半点“停下彩排”：不算，再点一次“彩排”，判过了才往下走', async ({ page, model }) => {
  test.setTimeout(300_000); // 测试真在 Pyodide 里跑，第一次要先把 Python 装进沙箱。
  await openDemo(page, 'integrated'); await noSkip(page); await page.locator('.coach-bubble').getByRole('button', { name: '看完了' }).click(); await expect(at(page)).toContainText('点“彩排”'); await expect(now(page)).toContainText('大约叫 22 次模型。');
  await button(page, '帮我做这一步').click();
  const practice = page.locator('.anniversary-more');
  await expect(button(page, '停下彩排')).toHaveCount(2, { timeout: 60_000 });
  await expect(page.locator('.session-stop')).toHaveText('停下彩排');
  await practice.locator('summary').click();
  await expect(practice).toContainText('彩排和评测时始终没人在旁边');
  const status = page.locator('.session-status');
  await expect(status).toContainText(/正在彩排\s*·\s*本站\s*·\s*上午/);
  await expect(status).not.toContainText('正在彩排 · 正在运行');
  await expect(practice.getByRole('checkbox')).toBeDisabled();
  await practice.locator('summary').click();
  await page.locator('.session-stop').click({ timeout: 60_000 });
  // 顶部和输入框都能停下整次彩排。自己点的取消不应报错、叫人刷新。
  await expect(button(page, '彩排')).toBeEnabled({ timeout: 60_000 });
  await expect(status).toContainText('已停止');
  await expect(page.getByText('操作没完成。', { exact: false })).toHaveCount(0);
  await button(page, '彩排').click();
  await expect(page.locator('.session-stop')).toHaveText('停下彩排', { timeout: 60_000 });
  await page.locator('.anniversary-bar').getByRole('button', { name: '停下彩排' }).click();
  await expect(button(page, '彩排')).toBeEnabled({ timeout: 60_000 });
  await expect(page.getByText('操作没完成。', { exact: false })).toHaveCount(0);
  // 自己停下的彩排不留记录：这一步没打勾，还是叫他点“彩排”。
  await expect(button(page, '彩排')).toBeVisible({ timeout: 60_000 }); await expect(at(page)).toContainText('点“彩排”'); await expect(step(page, '点“彩排”')).toHaveAttribute('data-state', 'now'); await noSkip(page); await shot(page, '11-导入-1-停下彩排');
  await page.getByRole('tab', { name: /^会话/ }).click(); await button(page, '彩排').click(); await expect(step(page, '点“彩排”')).toHaveAttribute('data-state', 'done', { timeout: 240_000 }); await expect(at(page)).toContainText('看看判了哪几条'); await shot(page, '11-导入-2-接着走'); expect(model.requests).toHaveLength(0);
  const verdict = page.locator('.anniversary-checks');
  for (const ok of [true, false]) {
    const item = verdict.locator(`li[data-ok="${ok}"]`).first();
    await expect(item).toBeVisible();
    expect(await item.evaluate(el => getComputedStyle(el).color !== getComputedStyle(el.parentElement!).color)).toBe(true);
  }
});
