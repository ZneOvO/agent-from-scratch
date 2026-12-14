import { mkdir, writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
// The journey uses only visible UI controls. No graph, solution or score injection.
// @ts-expect-error Shared native/browser driver is intentionally plain JavaScript.
import { journey } from './journey.mjs';
test('empty canvas, teaching and seven public cases, durable replay and restore', async ({ page }) => {
  await page.goto('/'); const result = await journey(page); for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) { await page.setViewportSize(viewport); const geometry = await page.evaluate(() => ({ canvasBottom: document.querySelector('.teaching-canvas')!.getBoundingClientRect().bottom, railLeft: document.querySelector('.result-rail')!.getBoundingClientRect().left, canvasRight: document.querySelector('.teaching-canvas')!.getBoundingClientRect().right, controlsBottom: document.querySelector('.react-flow__controls')!.getBoundingClientRect().bottom })); expect(geometry.canvasRight).toBeLessThanOrEqual(geometry.railLeft); expect(geometry.controlsBottom).toBeLessThanOrEqual(geometry.canvasBottom); expect(geometry.canvasBottom).toBeLessThan(viewport.height); } const out = process.env.CANVAS_WORKBENCH_EVIDENCE ?? 'docs/work-products/canvas-onboarding-refinement/n04/canvas-workbench'; await mkdir(out, { recursive: true }); await writeFile(out + '/browser-journey.json', JSON.stringify({ surface: 'development Chromium only', ...result }, null, 2));
});
