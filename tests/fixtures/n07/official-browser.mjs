import { chromium } from '@playwright/test';
import { writeFileSync, copyFileSync } from 'node:fs';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const evidence = 'docs/work-products/v0.1-local-first-three/N07';
try {
  const page = await context.newPage();
  const response = await page.goto('https://platform.deepseek.com/', { waitUntil: 'domcontentloaded', timeout: 25000 });
  await page.waitForTimeout(1500);
  const text = await page.locator('body').innerText();
  await page.screenshot({ path: `${evidence}/official-platform-public.png`, clip: { x: 565, y: 240, width: 370, height: 410 } });
  copyFileSync(`${evidence}/official-platform-public.png`, 'apps/web/public/teaching/connect-model/official-sign-in.png');
  writeFileSync(`${evidence}/official-browser.json`, JSON.stringify({ checkedAt: new Date().toISOString(), browser: browser.version(), source: 'https://platform.deepseek.com/', finalUrl: page.url(), status: response?.status(), text, authenticated: false, accountActions: [], note: 'Isolated temporary browser; no personal profile, credentials, registration, authentication, payment or key creation.' }, null, 2));
} catch (error) { writeFileSync(`${evidence}/official-browser.json`, JSON.stringify({ checkedAt: new Date().toISOString(), error: String(error), authenticated: false, accountActions: [] }, null, 2)); }
finally { await context.close(); await browser.close(); }
