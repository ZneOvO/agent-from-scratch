/* global document, window, requestAnimationFrame, getComputedStyle, PointerEvent, Event */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { chromium } from '@playwright/test';

const output = resolve(process.env.CANVAS_EVIDENCE ?? 'docs/work-products/canvas-onboarding-refinement/n01-preview/viewport');
const origin = process.env.CANVAS_HARNESS_ORIGIN ?? 'http://127.0.0.1:5193';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
// This fixture only exercises the actual TeachingCanvas. No service or external requests are needed.
await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
const page = await context.newPage(), reports = [], errors = [];
page.on('pageerror', error => errors.push(String(error)));
const write = (name, value) => writeFile(join(output, name), JSON.stringify(value, null, 2));
const snapshot = async () => JSON.parse(await page.getByTestId('snapshot').textContent());
const changes = async () => JSON.parse(await page.getByTestId('changes').textContent());
const frames = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const button = name => page.getByRole('button', { name, exact: true });
const reset = async zoom => { await button('空图').click(); await button(`缩放 ${zoom === .8 ? '.8' : zoom}`).click(); await frames(); };
const preview = () => page.evaluate(() => window.__previewMeasurement());
const fits = value => {
  assert(value, 'preview exists in the first drawable frame');
  assert(value.body && value.title && value.ports.length, 'real body, title and sockets exist');
  for (const [name, r] of Object.entries({ bounds: value.bounds, body: value.body, title: value.title, ...Object.fromEntries(value.ports.map((r, i) => [`socket${i}`, r])) })) {
    assert(r.left >= -.05 && r.top >= -.05 && r.right <= value.viewport.width + .05 && r.bottom <= value.viewport.height + .05, `${name} is clipped: ${JSON.stringify(r)}`);
  }
  assert(value.pointerTransparent, 'preview and descendants never intercept pointer hit testing');
};
const step = async (name, action) => {
  try { reports.push({ name, pass: true, detail: await action() }); console.log('PASS', name); }
  catch (error) { reports.push({ name, pass: false, error: String(error), preview: await preview() }); console.log('FAIL', name, String(error)); await page.screenshot({ path: join(output, `${name.replaceAll(/[^a-z0-9.-]/gi, '-')}-failure.png`) }); }
  finally { await page.mouse.up(); await page.keyboard.press('Escape'); await write('results.json', reports); }
};
try {
  await page.goto(`${origin}/src/editor/sharedcanvas/harness/interaction.html?profile=preview-viewport-${Date.now()}`);
  await page.getByTestId('snapshot').waitFor({ state: 'attached' });
  await page.evaluate(() => {
    window.__previewMeasurement = () => {
      const p = document.querySelector('.canvas-component-preview'); if (!p) return null;
      const rect = e => e.getBoundingClientRect().toJSON();
      const zoom = JSON.parse(document.querySelector('[data-testid="snapshot"]').textContent).editorState.viewport.zoom;
      return { kind: p.dataset.previewKind, bounds: rect(p), body: rect(p.querySelector('.component-assembly')), title: rect(p.querySelector('.canvas-node-caption')), viewport: { width: window.innerWidth, height: window.innerHeight }, pointerTransparent: [p, ...p.querySelectorAll('*')].every(e => getComputedStyle(e).pointerEvents === 'none'), ports: [...p.querySelectorAll('.canvas-port .react-flow__handle')].map(e => {
        const r = e.getBoundingClientRect(), s = getComputedStyle(e, '::after');
        // Include the actual socket pseudo-element border and its 1px outer outline.
        const width = (parseFloat(s.width) + (s.boxSizing === 'border-box' ? 0 : parseFloat(s.borderLeftWidth) + parseFloat(s.borderRightWidth)) + 2) * zoom;
        const height = (parseFloat(s.height) + (s.boxSizing === 'border-box' ? 0 : parseFloat(s.borderTopWidth) + parseFloat(s.borderBottomWidth)) + 2) * zoom;
        return { left: r.x + r.width / 2 - width / 2, right: r.x + r.width / 2 + width / 2, top: r.y + r.height / 2 - height / 2, bottom: r.y + r.height / 2 + height / 2 };
      }) };
    };
  });
  for (const size of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(size);
    for (const zoom of [.8, 1, 1.5, 2]) for (const kind of ['llm.call', 'input.history', 'tools.execute']) await step(`${size.width}-${kind}-${zoom}`, async () => {
      await reset(zoom); const before = await snapshot();
      const shelfButton = page.locator(`[data-add="${kind}"]`); await shelfButton.scrollIntoViewIfNeeded();
      const source = await shelfButton.boundingBox(), from = { x: 87, y: source.y + source.height / 2 };
      assert(from.x > source.x && from.x < source.x + source.width, 'native narrow-shelf pointer lies within the real button');
      await page.mouse.move(from.x, from.y); await page.mouse.down();
      // Observe before the first threshold-crossing pointer event, not after a settled screenshot.
      await page.evaluate(() => { window.__firstPreview = null; window.addEventListener('pointermove', () => requestAnimationFrame(() => { window.__firstPreview = window.__previewMeasurement(); }), { once: true, capture: true }); });
      await page.mouse.move(from.x + 8, from.y); await frames();
      const first = await page.evaluate(() => window.__firstPreview); fits(first); assert.equal(first.kind, kind);
      assert.deepEqual(await snapshot(), before); assert.equal((await changes()).length, 0);
      await page.screenshot({ path: join(output, `${size.width}-${kind}-${zoom}-first.png`) });
      const trajectory = [];
      // Outside the valid surface: both left/window bottom and top/window right boundaries.
      for (const point of [{ x: 2, y: size.height - 2 }, { x: 95, y: size.height - 2 }, { x: size.width - 2, y: 2 }]) {
        await page.mouse.move(point.x, point.y); await frames(); const measurement = await preview(); fits(measurement); trajectory.push({ point, measurement }); assert.deepEqual(await snapshot(), before);
      }
      const surface = await page.locator('.canvas-surface').boundingBox();
      // Crossing to a valid canvas point immediately restores the original center anchor, even near its edge.
      const entry = { x: surface.x + 1, y: surface.y + 1 };
      await page.mouse.move(entry.x, entry.y); await frames();
      const entryHeader = await page.locator('.canvas-component-preview header').boundingBox();
      assert(Math.abs(entryHeader.x + entryHeader.width / 2 - entry.x) < .1); assert(Math.abs(entryHeader.y + entryHeader.height / 2 - entry.y) < .1);
      const drop = { x: surface.x + 400, y: surface.y + 300 };
      await page.mouse.move(drop.x, drop.y, { steps: 8 }); await frames();
      const header = await page.locator('.canvas-component-preview header').boundingBox();
      assert(Math.abs(header.x + header.width / 2 - drop.x) < .1); assert(Math.abs(header.y + header.height / 2 - drop.y) < .1);
      assert.deepEqual(await snapshot(), before); assert.equal((await changes()).length, 0);
      assert.equal(await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('.canvas-component-preview'), drop), false);
      await page.mouse.up(); await frames(); const after = await snapshot();
      assert.equal(after.graph.nodes.length, 1); assert.equal(await page.locator('.canvas-component-preview').count(), 0);
      assert.equal((await changes()).filter(c => c.reason === 'add').length, 1);
      const node = after.graph.nodes[0], mounted = await page.locator(`[data-node-id="${node.id}"] header`).boundingBox();
      assert(Math.abs(mounted.x - header.x) < .1); assert(Math.abs(mounted.y - header.y) < .1);
      await button('撤销').click(); assert.deepEqual((await snapshot()).graph, before.graph); assert(await button('撤销').isDisabled());
      await button('重做').click(); assert.deepEqual((await snapshot()).graph, after.graph);
      return { first, trajectory, entry, entryHeader, drop, header, mounted, before, after };
    });
  }
  for (const mode of ['outside-release', 'escape', 'pointercancel', 'blur', 'lock', 'suspend', 'application-exit']) await step(`cancel-${mode}`, async () => {
    await reset(2); const before = await snapshot(), b = await page.locator('[data-add="llm.call"]').boundingBox();
    await page.mouse.move(87, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(95, b.y + b.height / 2); await frames(); fits(await preview());
    if (mode === 'escape') await page.keyboard.press('Escape');
    else if (mode === 'pointercancel') await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1 })));
    else if (mode === 'blur') await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    else if (mode === 'lock' || mode === 'suspend') await page.getByLabel(mode === 'lock' ? '运行锁' : '教学暂停', { exact: true }).evaluate(el => el.click());
    else if (mode === 'application-exit') await page.mouse.move(-20, -20);
    else await page.mouse.move(95, 760);
    await page.mouse.up(); await frames(); assert.equal(await page.locator('.canvas-component-preview').count(), 0); assert.deepEqual(await snapshot(), before); assert.equal((await changes()).length, 0);
    if (mode === 'lock' || mode === 'suspend') await page.getByLabel(mode === 'lock' ? '运行锁' : '教学暂停', { exact: true }).uncheck();
  });
  await write('summary.json', { pass: reports.every(r => r.pass) && !errors.length, checks: reports.length, errors, browser: browser.version(), surface: 'headless Chromium; actual TeachingCanvas with isolated fixture; no native claim', realModelRequests: 0, realWebRequests: 0 });
  assert.deepEqual(errors, []); assert(reports.every(r => r.pass), `${reports.filter(r => !r.pass).length} preview checks failed`);
} finally { await browser.close(); }
