/* global indexedDB, localStorage */
import { chromium, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { readTutorial } from './read-tutorial.mjs';
process.env.TEMP = 'D:/CodexTaskData/canvas-onboarding-refinement/n04/tmp'; process.env.TMP = process.env.TEMP;
const out = 'docs/work-products/canvas-onboarding-refinement/n04/entry/' + new Date().toISOString().replaceAll(':', '-'); await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ baseURL: 'http://127.0.0.1:5184', viewport: { width: 1440, height: 900 } });
const page = await context.newPage(), errors = [], external = [], checks = [];
page.on('pageerror', e => errors.push(String(e)));
await context.route('**/*', route => { const url = new URL(route.request().url()); if (!['127.0.0.1', 'localhost'].includes(url.hostname)) { external.push(url.href); return route.abort(); } return route.continue(); });
const button = name => page.getByRole('button', { name, exact: true });
const get = async path => (await page.request.get(path)).json();
const stored = () => page.evaluate(() => new Promise((resolve, reject) => { const r = indexedDB.open('agent-learning-workbench-v2'); r.onerror = () => reject(r.error); r.onsuccess = () => { const db = r.result, tx = db.transaction('drafts'), q = tx.objectStore('drafts').getAll(); q.onsuccess = () => { db.close(); resolve(q.result); }; }; }));
const modal = page.locator('.tutorial-player');
try {
  await page.goto('http://127.0.0.1:5184/');
  await expect(modal).toBeVisible({ timeout: 60000 });
  const image=modal.locator('img'); await expect.poll(()=>image.evaluate(i=>i.complete&&i.naturalWidth>0)).toBe(true);
  const initialMedia=await image.evaluate(i=>({src:i.currentSrc,width:i.naturalWidth,height:i.naturalHeight}));
  for(const viewport of [{width:1440,height:900},{width:1366,height:768}]){await page.setViewportSize(viewport); await page.screenshot({path:`${out}/connect-model-intro-${viewport.width}.png`});expect((await modal.locator('.tutorial-footer').boundingBox()).y+(await modal.locator('.tutorial-footer').boundingBox()).height).toBeLessThanOrEqual(viewport.height);}
  await page.setViewportSize({width:1440,height:900});
  const before = await get('/fixture-counts');
  await expect(modal.locator('.tutorial-dots button').nth(2)).toBeDisabled();
  await expect(page.locator('.canvas-workbench')).toHaveAttribute('inert', '');
  await expect(button('运行')).toBeDisabled();
  const initial = await stored();
  await page.keyboard.press('Delete');
  await page.locator('[data-add="llm.call"]').evaluate(e => e.click());
  expect(await stored()).toEqual(initial);
  await button('下一页 →').click(); await expect(modal.locator('.tutorial-page')).toHaveAttribute('data-page-id', 'l1-intro-llm-call');
  await page.keyboard.press('Escape'); await expect(modal).not.toBeVisible();
  await expect(page.locator('#course-navigation')).toHaveAttribute('aria-hidden', 'false');
  await page.locator('#course-navigation button').filter({ hasText: '连接模型' }).click();
  await expect(modal.locator('.tutorial-page')).toHaveAttribute('data-page-id', 'l1-intro-llm-call');
  while(await button('下一页 →').count()){await expect(button('下一页 →')).toBeEnabled();await button('下一页 →').click();} await expect(button('开始搭建')).toBeEnabled();
  await page.keyboard.press('Escape'); await page.reload();
  await expect(button('开始搭建')).toBeEnabled();
  await expect(button('运行')).toBeDisabled();
  await button('开始搭建').click();
  await expect(page.locator('.tutorial-entry')).toHaveAttribute('data-persistence', 'saved');
  await expect(page.locator('.canvas-workbench')).not.toHaveAttribute('inert', '');
  checks.push('fresh profile guards keyboard/programmatic add; unseen dot cannot jump; Esc resumes page; all pages without Start stays locked after reload');
  await page.reload(); await expect(page.locator('.tutorial-entry')).toHaveAttribute('data-required', 'false');
  await expect(modal).not.toBeVisible();
  await button('更多教学').click(); await expect(modal).toBeVisible();
  await expect(modal.getByRole('tab')).toHaveCount(4);
  await page.keyboard.press('Escape'); await expect(button('更多教学')).toBeFocused();
  const baseline = await get('/fixture-baseline');
  await page.evaluate(b => new Promise((resolve, reject) => { const r = indexedDB.open('agent-learning-workbench-v2', 1); r.onerror = () => reject(r.error); r.onsuccess = () => { const db = r.result, tx = db.transaction('drafts', 'readwrite'); for (const [id, d] of Object.entries(b.drafts)) tx.objectStore('drafts').put(d, `${b.workspaceId}/${id}`); tx.oncomplete = () => { db.close(); resolve(); }; }; }), baseline);
  for (const level of ['compose-messages', 'call-tools', 'build-loop', 'session-control']) {
    await page.evaluate(level => localStorage.setItem('agent-learning-selected-level', level), level); await page.reload();
    await expect(modal).toBeVisible();
    for (const width of [1440, 1366]) { await page.setViewportSize({ width, height: width === 1440 ? 900 : 768 }); await page.screenshot({ path: `${out}/${level}-intro-${width}.png` }); }
    await readTutorial(page, level);
    if (level !== 'session-control') { const value = (await stored()).find(d => d.caseId === baseline.drafts[level].caseId && JSON.stringify(d.graph) === JSON.stringify(baseline.drafts[level].graph)); expect(value).toBeTruthy(); }
    await button('更多教学').click(); await expect(modal.getByRole('tab')).toHaveCount(level === 'build-loop' || level === 'session-control' ? 5 : 4); await page.keyboard.press('Escape'); await expect(button('更多教学')).toBeFocused();
  }
  checks.push('startup restoration on all five scopes; old nine-case methods/drafts unchanged; old passed progress requires new intro; optional topics and return focus');
  expect(await get('/fixture-counts')).toEqual(before);
  expect(errors).toEqual([]); expect(external).toEqual([]);
  await writeFile(`${out}/result.json`, JSON.stringify({ initialMedia, checks, before, after: await get('/fixture-counts'), errors, external, surface: 'headless Chromium; real page reading events' }, null, 2));
} catch (error) { await page.screenshot({ path: `${out}/failure.png` }); await writeFile(`${out}/failure.txt`, String(error) + '\n' + JSON.stringify(errors) + '\n' + await page.locator('body').innerText()); throw error; }
finally { await browser.close(); }
