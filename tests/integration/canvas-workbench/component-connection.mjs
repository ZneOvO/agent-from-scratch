import { expect } from '@playwright/test';
/** Actual instance form, with fixture-only keys. No authorization markers are injected. */
export async function canvasModelConnection(page, nodeId, edit) {
  const button = name => page.getByRole('button', { name, exact: true });
  const openPanels = [];
  for (const panel of await page.locator('.workbench-controls>details').all()) if (await panel.getAttribute('open') !== null) openPanels.push(panel);
  await page.locator(`[data-node-id="${nodeId}"] .canvas-node-inspect`).focus(); await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: '模型连接', exact: true })).toBeVisible();
  const bound = await page.locator('.connection-phase').textContent() === '已绑定';
  if (!bound) { await button('新连接').click(); await page.getByLabel('API key', { exact: true }).fill('dummy-canvas-ui-only'); }
  if (edit) await edit();
  if (!bound || edit) { await page.locator('[data-action=save-component-connection]').click(); await expect(page.locator('.connection-phase')).toHaveText('已绑定'); }
  await button('关闭组件详情').click();
  // Opening component details closes the teaching-input panel. Return through
  // the actual summaries so a caller can continue reading or appending history.
  for (const panel of openPanels) if (await panel.getAttribute('open') === null) await panel.locator(':scope>summary').click();
}
