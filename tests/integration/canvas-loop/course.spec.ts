import { mkdir, writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
// @ts-expect-error Shared native/browser UI journey is plain JavaScript.
import { journey } from '../canvas-workbench/journey.mjs';
// @ts-expect-error Shared native/browser UI journey is plain JavaScript.
import { loopJourney } from './journey.mjs';
test('actual learner L4 three rounds, two cases and fresh L5 session continuation', async ({ page }) => {
  await page.route('**/*', route => ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
  page.on('response', async response => { if (response.url().includes('/api/v1/') && response.status() >= 400) console.log('HTTP', response.url(), response.status(), await response.text()); });
  const out = process.env.CANVAS_LOOP_EVIDENCE ?? 'docs/work-products/canvas-onboarding-refinement/n04/canvas-loop'; await mkdir(out, { recursive: true });
  const capture = async (name: string) => { if (name.includes('complete')) await expect(page.locator('.workbench-result')).toBeVisible(); for (const size of name.includes('complete') ? [{ width:1440,height:900 },{ width:1366,height:768 }] : [{ width:1440,height:900 }]) { await page.setViewportSize(size); await page.screenshot({ path:`${out}/${name}-${size.width}x${size.height}.png` }); } await page.setViewportSize({width:1440,height:900}); };
  await page.goto('/'); await journey(page, (name: string) => capture(`l1-3-${name}`));
  // The UI fixture completes 17 run starts in seconds; respect the production 20/min start limit.
  await page.waitForTimeout(61_000); const result = await loopJourney(page, (name: string) => capture(`l4-5-${name}`));
  await writeFile(out + '/browser-journey.json', JSON.stringify({ surface: 'development Chromium', ...result }, null, 2));
});
test.afterEach(async ({ page }, info) => { if (info.status !== info.expectedStatus) { const out = process.env.CANVAS_LOOP_EVIDENCE ?? 'docs/work-products/canvas-onboarding-refinement/n04/canvas-loop'; await mkdir(out, { recursive: true }); await writeFile(out + '/browser-failure-dom.txt', await page.locator('body').innerText()); } });
