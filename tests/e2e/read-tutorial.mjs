import { expect } from '@playwright/test';
/** Real visible pages and the final Start. Never writes the reading database. */
export async function readTutorial(page, level) {
  // 第一到四关没有入场教学：引导在右侧，跟着任务走。
  if (level === 'connect-model' || level === 'compose-messages' || level === 'call-tools' || level === 'build-loop') { await expect(page.locator('.canvas-workbench')).toBeVisible({ timeout: 30000 }); return; }
  const entry = page.locator('.tutorial-entry');
  await expect(entry).toBeVisible({ timeout: 30000 });
  if (level) await expect(entry).toHaveAttribute('data-level', level);
  await expect(entry).toHaveAttribute('data-ready', 'true');
  if (await entry.getAttribute('data-required') !== 'true') return;
  const modal = page.locator('dialog.tutorial-player');
  await expect(modal).toBeVisible();
  const pageCount = await modal.locator('.tutorial-dots button').count();
  for (let count = 0; count < pageCount; count++) {
    const next = modal.getByRole('button', { name: '下一页 →', exact: true });
    if (!await next.count()) break;
    await expect(next).toBeEnabled(); await next.click();
  }
  const start = modal.getByRole('button', { name: '开始搭建', exact: true });
  await expect(start).toBeEnabled(); await start.click();
  await expect(modal).not.toBeVisible();
  await expect(entry).toHaveAttribute('data-required', 'false');
  await expect(entry).toHaveAttribute('data-persistence', 'saved');
}
