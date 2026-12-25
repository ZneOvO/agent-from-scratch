// 一关从头自己动手走到通关，第七、八关的用例共用：删线、看对照、收好信。接着 by-hand.ts 用。
import type { Page } from '@playwright/test';
import { guide } from './by-hand';
import { button, expect } from './support';

/** 引导现在轮到的那一步，整段字。 */
export const now = (page: Page) => guide(page).locator('.guide-steps > li[data-state=now]');
/** 点线的中间选中，按 Delete 删掉。id 是画布上这根线的编号，“data/哪张:哪个口/哪张:哪个口”。 */
export async function cutWire(page: Page, id: string) {
  const wire = page.locator(`.session-wiring .react-flow__edge[data-id="${id}"]`), [x, y] = await wire.locator('path.canvas-wire-halo').evaluate((path: SVGPathElement) => { const middle = path.getPointAtLength(path.getTotalLength() / 2), box = path.getBBox(), seen = path.getBoundingClientRect(); return [seen.left + (middle.x - box.x) / (box.width || 1) * seen.width, seen.top + (middle.y - box.y) / (box.height || 1) * seen.height] as const; });
  await page.mouse.click(x, y); await page.keyboard.press('Delete'); await expect(wire).toHaveCount(0);
}
/** 要比一比的步骤：点“对照”，看过关上。 */
export async function openCompare(page: Page) { await now(page).getByRole('button', { name: '对照', exact: true }).click(); const dialog = page.locator('dialog.session-dialog[open]'); await expect(dialog).toBeVisible(); await dialog.getByRole('button', { name: '关闭' }).click(); await expect(dialog).toHaveCount(0); }
/** 评测过了，点“收好信”，看完收尾的剧情。 */
export async function finishLevel(page: Page) { await now(page).getByRole('button', { name: '收好信' }).click({ timeout: 60_000 }); await button(page, '收工').click(); }
