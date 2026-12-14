/* global window */
import { chromium, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
const output = process.env.TUTORIAL_EVIDENCE_DIR ?? 'docs/work-products/canvas-onboarding-refinement/n02';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
const page = await context.newPage(), result = { checks: [], errors: [] };
page.on('pageerror', error => result.errors.push(error.message));
async function stopped() {
  await expect.poll(() => page.locator('video').evaluate(video => video.paused)).toBe(true);
  const time = await page.locator('video').evaluate(video => video.currentTime); await page.waitForTimeout(350);
  expect(await page.locator('video').evaluate(video => video.currentTime)).toBe(time);
}
async function playing() {
  await expect.poll(() => page.locator('video').evaluate(video => video.paused)).toBe(false);
  const time = await page.locator('video').evaluate(video => video.currentTime); await page.waitForTimeout(350);
  expect(await page.locator('video').evaluate(video => video.currentTime)).toBeGreaterThan(time);
}
try {
  await page.goto(`${process.env.TUTORIAL_BASE_URL ?? 'http://127.0.0.1:5192'}/src/tutorials/harness/tutorial.html`);
  await page.evaluate(() => window.tutorialHarness.locate('messages', 'messages-flow'));
  await expect(page.locator('video')).toBeVisible(); await stopped();
  await page.getByRole('button', { name: '继续演示' }).click(); await playing(); result.checks.push('reduced default Continue explicitly starts playback');
  await page.getByRole('checkbox', { name: '减少动态效果' }).uncheck(); await playing();
  await page.getByRole('button', { name: '重播', exact: true }).click(); await playing();
  await page.getByRole('checkbox', { name: '减少动态效果' }).check(); await stopped(); result.checks.push('enabling reduced motion revokes an earlier manual replay override');
  await page.getByRole('button', { name: '重播', exact: true }).click(); await playing();
  await page.getByRole('button', { name: '暂停演示' }).click(); await stopped();
  await page.getByRole('button', { name: '继续演示' }).click(); await playing(); result.checks.push('reduced explicit replay, pause and continue remain usable');
  await page.screenshot({ path: `${output}/reduced-control-verified.png` });
  await page.evaluate(() => window.tutorialHarness.locate('sessions', 'sessions-ownership'));
  await expect(page.locator('[data-page-id="sessions-ownership"]')).toBeVisible();
  await expect.poll(() => page.locator('.tutorial-media-stage img').evaluate(image => image.naturalWidth)).toBe(960);
  await page.screenshot({ path: `${output}/more-sessions-last-page.png` });
  result.checks.push('remaining representative static page sessions-ownership rendered from local SVG');
  expect(result.errors).toEqual([]); result.ok = true;
} catch (error) { result.ok = false; result.failure = error.stack; process.exitCode = 1; }
finally { await browser.close(); await writeFile(`${output}/reduced-control-results.json`, JSON.stringify(result, null, 2)); console.log(JSON.stringify(result, null, 2)); }
