// 第十关任务 3 自己动手（第七轮走查第 10 条）：演示里读书的帮手从开工到干完留出五六秒，看见“在干活”再去点“停止”，来得及。
// 节奏是演示真用的那一套，不点“帮我做这一步”。前面的任务直接写进草稿，再从上一个任务点“下一个任务”进来。
import type { Page } from '@playwright/test';
import { at, enterAfter, openDemo, runSample, step } from './by-hand';
import { button, expect, test } from './support';

test.use({ viewport: { width: 1920, height: 1080 } });

/** 顶栏上的几页。会话页右边也有一个“帮手”，不是它。 */
const tab = (page: Page, name: string) => page.getByRole('tablist', { name: '第十关入口' }).getByRole('tab', { name }).click();
async function calls(page: Page, times: string) { await tab(page, '帮手'); await page.getByLabel('最多叫它几次').selectOption(times); await button(page, '保存').click(); }
/** 新建一个会话，填示例文字，点“开始运行”，等到右边写着帮手在干活。 */
async function start(page: Page, name: string) {
  await tab(page, '会话'); await button(page, '新建会话').click(); const made = page.getByRole('dialog', { name: '新建会话' }); await made.getByLabel('会话名称').fill(name); await made.getByRole('button', { name: '确定', exact: true }).click(); await expect(page.locator('.session-talk-head h3')).toHaveText(name);
  await button(page, '示例文字：当前任务').click(); await page.waitForTimeout(600); await expect(page.locator('.session-status')).toContainText('方案已保存'); await button(page, '开始运行').click();
  await expect(page.getByRole('list', { name: '帮手现在在干什么' }).locator('li[data-status="running"]')).toHaveCount(3, { timeout: 30_000 });
}
/** 时间线上每个帮手从头一次叫模型到干完，各几秒。横条上写着“叫模型 · 1.5 秒–2.2 秒”。 */
const lasted = (page: Page) => page.locator('.helper-timeline-row:has(button)').evaluateAll(rows => rows.map(row => { const times = [...row.querySelectorAll('i:not([data-kind="queued"])')].flatMap(bar => [...bar.getAttribute('title')!.matchAll(/([\d.]+) 秒/g)].map(match => Number(match[1]))); return Math.max(...times) - Math.min(...times); }));

test('第十关任务 3 自己动手：看见帮手“在干活”，过一秒再点“停止”，三个帮手一起停，这一步打勾', async ({ page, model }) => {
  await openDemo(page, 'subagents'); await enterAfter(page, 'subagents', { done: 3, round: 2, reference: 2, advanced: 2 }, '有人没办成');
  await calls(page, '1'); await expect(button(page, '跳过这一步')).toHaveCount(0); await runSample(page, '只给一次'); await calls(page, '6'); await expect(step(page, '改回 6 次')).toHaveAttribute('data-state', 'done');
  // 让它干完的那次：每个帮手干了五秒以上。以前是两秒。
  await start(page, '改回来再跑'); await expect(at(page)).toContainText('点“停止”', { timeout: 30_000 }); await expect(page.locator('.helper-timeline-row')).toHaveCount(4); const times = await lasted(page); expect(times).toHaveLength(3); for (const time of times) expect(time).toBeGreaterThanOrEqual(5);
  await start(page, '中途停下'); await page.waitForTimeout(1_000); await button(page, '停止').click();
  await expect(step(page, '点“停止”')).toHaveAttribute('data-state', 'done', { timeout: 30_000 }); await expect(step(page, '点“停止”')).toContainText('停下时 3 个帮手在干活，都标着“被停下”，没有结果交给她。');
  await expect(page.locator('.helper-timeline-name small')).toHaveText(['被停下', '被停下', '被停下']); expect(model.requests).toHaveLength(0);
});
