import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const root = process.env.CANVAS_EVIDENCE;
if (!root) throw Error('CANVAS_EVIDENCE must name an isolated output directory');
await mkdir(root, { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const errors = []; page.on('pageerror', error => errors.push(String(error)));
const origin = process.env.CANVAS_HARNESS_ORIGIN ?? 'http://127.0.0.1:5293';
try {
  await page.goto(`${origin}/src/editor/sharedcanvas/harness/interaction.html?profile=polish-visual-${Date.now()}`);
  await page.getByRole('button', { name: '参考 11/20', exact: true }).click();
  await page.getByRole('button', { name: '缩放 1', exact: true }).click();
  const ids = await page.getByLabel('近景组件').locator('option').evaluateAll(options => options.map(o => o.value).filter(Boolean));
  const targets = [];
  for (const zoom of [.8, 1, 1.5, 2]) {
    await page.getByRole('button', { name: `缩放 ${zoom === .8 ? '.8' : zoom}`, exact: true }).click();
    for (const id of ids) {
      await page.getByLabel('近景组件').selectOption(id); await page.waitForTimeout(40);
      const ports = await page.locator(`.canvas-node[data-node-id="${id}"] [data-port]`).evaluateAll(elements => elements.map(el => { const r = el.getBoundingClientRect(); return { id: el.dataset.port, x: r.x, y: r.y, w: r.width, h: r.height }; }));
      for (const p of ports) { assert(p.w >= 23.99 && p.h >= 23.99); for (const q of ports) if (p !== q) assert(p.x + p.w <= q.x + .1 || q.x + q.w <= p.x + .1 || p.y + p.h <= q.y + .1 || q.y + q.h <= p.y + .1, `overlap ${p.id} ${q.id} at ${zoom}`); }
      targets.push({ zoom, id, ports });
      if (zoom === 1) await page.locator(`.canvas-node[data-node-id="${id}"]`).screenshot({ path: join(root, `card-${id}.png`) });
    }
  }
  await page.getByRole('button', { name: '缩放 1', exact: true }).click();
  for (const id of ['llm', 'history', 'branch']) {
    const option = page.getByLabel('近景组件').locator(`option[value="${id}"]`);
    if (!await option.count()) continue;
    await page.getByLabel('近景组件').selectOption(id); await page.waitForTimeout(150);
    await page.screenshot({ path: join(root, `shared-${id}.png`) });
    await page.locator(`.canvas-node[data-node-id="${id}"]`).screenshot({ path: join(root, `card-${id}.png`) });
  }
  await page.goto(`${origin}/src/editor/session/harness/index.html`);
  await page.locator('.loop-node').first().waitFor();
  await page.screenshot({ path: join(root, 'session-kernel.png'), fullPage: true });
  const sessionIds = await page.locator('.loop-node').evaluateAll(nodes => nodes.map(n => n.dataset.nodeId));
  for (const id of sessionIds) {
    const card = page.locator(`.loop-node[data-node-id="${id}"]`);
    if (await card.count()) await card.screenshot({ path: join(root, `session-${id}.png`) });
  }
  await page.getByRole('button', { name: '加载实际复合夹具' }).click();
  await page.getByRole('button', { name: /展开实际组件/ }).first().click();
  await page.locator('.loop-editor').last().screenshot({ path: join(root, 'session-readonly-expansion.png') });
  assert(await page.locator('.loop-editor').last().getByRole('button', { name: / input | output | entry | exit / }).evaluateAll(nodes => nodes.every(n => n.disabled)));
  await writeFile(join(root, 'visual.json'), JSON.stringify({ errors, browser: browser.version(), ids, sessionIds, targets, externalRequests: 0, mode: 'headless isolated context' }, null, 2));
  if (errors.length) throw Error(errors.join('\n'));
} finally { await browser.close(); }
