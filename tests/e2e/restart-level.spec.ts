// 正式模式里“重走这一关”：用自己的 key，真的解锁规则。通关过的关重走，标记还在、后面的关还开着，key 不用重填；会话关重走，会话和进度回到开头。
import type { Page } from '@playwright/test';
import { button, closeModelConnection, expect, fillConnection, openCourse, openLevel, openModelConnection, passCanvasLevels, stored, test } from './support';

const rail = (page: Page) => page.locator('.guide-rail:visible'), level = (page: Page, title: string) => page.locator('#course-navigation .course-level').filter({ hasText: title });
/** 点“重走这一关”，在弹窗里点“从头开始”，再把重放的开场和介绍点掉。 */
async function restart(page: Page, says: string[]) {
  await button(page, '重走这一关').click(); const dialog = page.getByRole('dialog', { name: '重走这一关？' });
  for (const text of says) await expect(dialog).toContainText(text);
  await dialog.getByRole('button', { name: '从头开始', exact: true }).click(); await expect(dialog).toHaveCount(0);
  await page.locator('dialog.story-dialog[open]').getByRole('button', { name: '跳过', exact: true }).click(); await expect(page.locator('dialog.story-dialog[open]')).toHaveCount(0);
  for (const intro = page.locator('dialog.intro-dialog[open]'); await intro.count();) { await intro.locator('footer .primary').click(); await page.waitForTimeout(300); }
}

test('第一关填好 key 走到任务 2 就重走：画布空了，回到任务 1；再放一个 LLM Call，key 还在，点“保存并连接”就接上', async ({ page, model }) => {
  await openCourse(page); await page.locator('[data-add="llm.call"]').click(); await openModelConnection(page); await fillConnection(page); await closeModelConnection(page);
  await button(page, '下一个任务：回第一封信').click(); await expect(rail(page)).toContainText('本轮用户消息');
  await restart(page, ['模型连接']); await expect(page.locator('.canvas-node')).toHaveCount(0); await expect(rail(page)).toContainText('把 LLM Call 放到画布上'); await expect(level(page, '组装消息')).toHaveAttribute('data-state', 'locked');
  const greeted = model.greetings.length; await page.locator('[data-add="llm.call"]').click(); await openModelConnection(page); await expect(page.getByLabel('API key', { exact: true })).toHaveAttribute('placeholder', /key 已经填好/);
  await page.locator('[data-action=save-component-connection]').click(); await expect(page.locator('.connection-phase')).toHaveText('已连接'); expect(model.greetings).toHaveLength(greeted + 1);
});

test('前四关通关以后重走第二关：回到导入，标记和后面的关都在，接着用原来的连接；上次通过的方案能恢复；刷新以后还是这样', async ({ page }) => {
  await openCourse(page); await passCanvasLevels(page); await openLevel(page, '组装消息', 'compose-messages');
  await openModelConnection(page); await fillConnection(page); await closeModelConnection(page); const cards = await page.locator('.canvas-node').count();
  await restart(page, ['画布上现在搭的方案', '“已通关”的标记', '上次通过的方案', '模型连接']);
  await expect(page.locator('.canvas-node')).toHaveCount(3); await openModelConnection(page); await expect(page.locator('.connection-phase')).toHaveText('已连接'); await closeModelConnection(page);
  await page.locator('[data-action="toggle-results"]').click(); await button(page, '恢复上次通过的方案').click(); await button(page, '恢复').click(); await expect(page.locator('.canvas-node')).toHaveCount(6); expect(cards).toBeLessThanOrEqual(6);
  await expect(rail(page)).toContainText('导入'); await expect(level(page, '组装消息')).toHaveAttribute('data-state', 'passed'); await expect(level(page, '调用工具')).toHaveAttribute('data-state', 'passed'); await expect(level(page, '会话与运行控制')).toHaveAttribute('data-state', 'open');
  await page.reload(); await expect(rail(page)).toContainText('导入', { timeout: 30_000 }); await expect(level(page, '组装消息')).toHaveAttribute('data-state', 'passed');
});

test('第五关做了一点重走：会话删掉，方案回到第四关带过来的样子；后面没通关的关照旧锁着', async ({ page }) => {
  await openCourse(page); await passCanvasLevels(page); await openLevel(page, '会话与运行控制', 'session-control');
  await page.getByRole('tab', { name: /^会话/ }).click(); await button(page, '新建会话').click(); const making = page.getByRole('dialog', { name: '新建会话' }); await making.getByLabel('会话名称').fill('试一试'); await making.getByRole('button', { name: '确定', exact: true }).click();
  await expect(page.locator('.session-threads button')).toHaveCount(1); expect(await stored(page, 'agentSessions')).toHaveLength(1);
  await restart(page, ['这一关的全部会话和评测记录']);
  await expect(page.locator('.session-threads button')).toHaveCount(0); expect(await stored(page, 'agentSessions')).toHaveLength(0); expect(await stored<{ levelId: string }>(page, 'drafts')).toHaveLength(1);
  await expect(rail(page)).toContainText('第 1 / '); await expect(level(page, '会话与运行控制')).toHaveAttribute('data-state', 'open'); await expect(level(page, '上下文管理')).toHaveAttribute('data-state', 'locked');
});
