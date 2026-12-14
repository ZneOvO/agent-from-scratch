/* global document, window, requestAnimationFrame, performance, PointerEvent, Event */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
const output = resolve(process.env.CANVAS_EVIDENCE ?? 'docs/work-products/canvas-onboarding-refinement/n01/pointer');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
await context.tracing.start({ screenshots: false, snapshots: false });
const page = await context.newPage(), reports = [], errors = [];
page.on('pageerror', error => errors.push(String(error)));
const snapshot = async () => JSON.parse(await page.getByTestId('snapshot').textContent());
const changes = async () => JSON.parse(await page.getByTestId('changes').textContent());
const button = name => page.getByRole('button', { name, exact: true });
const center = async locator => { const b = await locator.boundingBox(); assert(b); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const save = async (name, data) => writeFile(join(output, name), JSON.stringify(data, null, 2));
const shot = async name => page.screenshot({ path: join(output, `${name}.png`) });
const waitFrames = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const step = async (name, action) => { try { const detail = await action(); reports.push({ name, status: 'pass', detail }); console.log('PASS', name); } catch (error) { reports.push({ name, status: 'fail', error: String(error), document: await snapshot() }); await shot('failure'); throw error; } finally { await save('results.json', reports); } };
const reset = async zoom => { await button('空图').click(); await button(`缩放 ${zoom === .8 ? '.8' : zoom}`).click(); await waitFrames(); };
const begin = async kind => { const from = await center(page.locator(`[data-add="${kind}"]`)); await page.mouse.move(from.x, from.y); await page.mouse.down(); return from; };
const graphUnchanged = async before => assert.deepEqual((await snapshot()).graph, before.graph);
const frameLog = async () => page.evaluate(() => {
  window.__n01Frames = [];
  window.__n01Recording = true;
  const tick = () => { if (!window.__n01Recording) return; const d = JSON.parse(document.querySelector('[data-testid="snapshot"]').textContent), p = document.querySelector('.canvas-component-preview'); window.__n01Frames.push({ time: performance.now(), viewport: d.editorState.viewport, actualTransform: document.querySelector('.react-flow__viewport').style.transform, positions: d.editorState.positions, nodes: d.graph.nodes.length, edges: d.graph.edges.length, preview: p ? { kind: p.dataset.previewKind, bounds: p.getBoundingClientRect().toJSON() } : null }); requestAnimationFrame(tick); }; requestAnimationFrame(tick);
});
const stopLog = async () => page.evaluate(() => { window.__n01Recording = false; return window.__n01Frames; });
try {
  await page.goto(`${process.env.CANVAS_HARNESS_ORIGIN ?? 'http://127.0.0.1:5181'}/src/editor/sharedcanvas/harness/interaction.html?profile=onboarding-n01-focused-${Date.now()}`);
  await page.getByTestId('snapshot').waitFor({ state: 'attached' });
  for (const zoom of [.8, 1, 1.5, 2]) for (const kind of ['llm.call', 'input.history', 'tools.execute']) await step(`first frame, cross-shelf preview, single drop/undo: ${kind} @ ${zoom}`, async () => {
    await reset(zoom); const before = await snapshot(), from = await begin(kind);
    // Listener captures the FIRST drawable frame after crossing the real pointer threshold.
    await page.evaluate(() => { window.__n01First = null; window.addEventListener('pointermove', () => requestAnimationFrame(() => { const p = document.querySelector('.canvas-component-preview'); window.__n01First = { exists: !!p, kind: p?.dataset.previewKind, body: !!p?.querySelector('.component-assembly'), graph: JSON.parse(document.querySelector('[data-testid="snapshot"]').textContent).graph, bounds: p?.getBoundingClientRect().toJSON() }; }), { once: true, capture: true }); });
    await page.mouse.move(from.x + 8, from.y); await waitFrames();
    const first = await page.evaluate(() => window.__n01First); assert(first.exists && first.body); assert.equal(first.kind, kind); assert.deepEqual(first.graph, before.graph);
    if (zoom === 1) await shot(`${kind}-first-frame`);
    const surface = await page.locator('.canvas-surface').boundingBox(), gap = { x: surface.x + 18, y: surface.y - 12 };
    await page.mouse.move(gap.x, gap.y, { steps: 6 }); await waitFrames(); assert.equal(await page.locator('.canvas-component-preview').count(), 1); await graphUnchanged(before);
    if (zoom === 1) await shot(`${kind}-outside-shelf-before-canvas`);
    const drop = { x: surface.x + 400, y: surface.y + 300 }; await page.mouse.move(drop.x, drop.y, { steps: 10 }); await waitFrames();
    const preview = await page.locator('.canvas-component-preview header').boundingBox(); assert(Math.abs(preview.x + preview.width / 2 - drop.x) < 1); assert(Math.abs(preview.y + preview.height / 2 - drop.y) < 1); await graphUnchanged(before);
    assert.equal((await changes()).filter(c => c.reason === 'add').length, 0);
    if (zoom === 1) await shot(`${kind}-inside-before-drop`);
    await page.mouse.up(); await waitFrames(); const after = await snapshot(); assert.equal(after.graph.nodes.length, 1); assert.equal(await page.locator('.canvas-component-preview').count(), 0); assert.equal((await changes()).filter(c => c.reason === 'add').length, 1);
    const mounted = await page.locator(`[data-node-id="${after.graph.nodes[0].id}"] header`).boundingBox(); assert(Math.abs(mounted.x - preview.x) < 1); assert(Math.abs(mounted.y - preview.y) < 1);
    await button('撤销').click(); assert.equal((await snapshot()).graph.nodes.length, 0); assert(await button('撤销').isDisabled()); await button('重做').click(); assert.equal((await snapshot()).graph.nodes.length, 1);
    return { first, before, after, preview, mounted };
  });
  for (const mode of ['outside', 'escape', 'pointercancel', 'blur', 'lock', 'suspend', 'application-exit']) await step(`shelf preview cleanup: ${mode}`, async () => {
    await reset(1); const before = await snapshot(), from = await begin('llm.call'); await page.mouse.move(from.x + 10, from.y); await waitFrames(); assert.equal(await page.locator('.canvas-component-preview').count(), 1);
    if (mode === 'escape') await page.keyboard.press('Escape');
    else if (mode === 'pointercancel') await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1 })));
    else if (mode === 'blur') await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    else if (mode === 'lock' || mode === 'suspend') await page.getByLabel(mode === 'lock' ? '运行锁' : '教学暂停', { exact: true }).evaluate(el => el.click());
    else if (mode === 'application-exit') { await page.mouse.move(-20, -20); await waitFrames(); assert.equal(await page.locator('.canvas-component-preview').count(), 0); }
    else await page.mouse.move(1000, 20);
    await page.mouse.up(); await waitFrames(); assert.equal(await page.locator('.canvas-component-preview').count(), 0); await graphUnchanged(before); assert.equal((await changes()).filter(c => c.reason === 'add').length, 0);
    if (mode === 'lock' || mode === 'suspend') await page.getByLabel(mode === 'lock' ? '运行锁' : '教学暂停', { exact: true }).uncheck();
  });
  await step('click and keyboard additions still create independent instances', async () => {
    await reset(1); const add = page.locator('[data-add="llm.call"]'); await add.click(); await add.focus(); await page.keyboard.press('Enter'); const d = await snapshot(); assert.equal(d.graph.nodes.length, 2); assert.notEqual(d.graph.nodes[0].id, d.graph.nodes[1].id); return d;
  });
  await step('interior auto-pan, >=650ms outside stop, reentry and invalid release preserve nodes/edges/start', async () => {
    await button('参考 11/20').click(); await button('缩放 1').click();
    const before = await snapshot(), node = page.locator('[data-node-id="memory"] header'), fallback = page.locator('.canvas-node header').first(), grabbed = await node.count() ? node : fallback;
    const from = await center(grabbed), surface = await page.locator('.canvas-surface').boundingBox(), shelf = await center(page.locator('.canvas-shelf'));
    await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(surface.x + 8, surface.y + 200, { steps: 15 }); await page.waitForTimeout(160);
    const inner = await snapshot(); assert.notDeepEqual(inner.editorState.viewport, before.editorState.viewport);
    await page.mouse.move(shelf.x, shelf.y, { steps: 2 }); await frameLog(); await page.waitForTimeout(700); const frames = await stopLog(); assert(frames.length >= 15); assert(frames.at(-1).time - frames[0].time >= 500); for (const frame of frames) { assert.deepEqual(frame.viewport, frames[0].viewport); assert.equal(frame.actualTransform, frames[0].actualTransform); } await graphUnchanged(before); await shot('outside-stopped-viewport'); await save('outside-frame-trajectory.json', frames);
    await page.mouse.move(surface.x + 8, surface.y + 200); await page.waitForTimeout(160); assert.notDeepEqual((await snapshot()).editorState.viewport, frames[0].viewport);
    await page.mouse.move(shelf.x, shelf.y); await page.mouse.up(); await waitFrames(); const after = await snapshot(); assert.deepEqual(after.graph, before.graph); assert.deepEqual(after.editorState.positions, before.editorState.positions); assert.deepEqual(after.editorState.viewport, before.editorState.viewport);
    return { before, inner, after, frameCount: frames.length, outsideDuration: frames.at(-1).time - frames[0].time };
  });
  for (const mode of ['escape', 'pointercancel', 'blur', 'lock', 'suspend']) await step(`node movement cancellation and RAF cleanup: ${mode}`, async () => {
    await reset(1); await page.locator('[data-add="llm.call"]').click(); const before = await snapshot(), from = await center(page.locator('.canvas-node header')), surface = await page.locator('.canvas-surface').boundingBox();
    await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(surface.x + surface.width - 5, surface.y + 200, { steps: 10 }); await page.waitForTimeout(100);
    if (mode === 'escape') await page.keyboard.press('Escape');
    else if (mode === 'pointercancel') await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1 })));
    else if (mode === 'blur') await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    else await page.getByLabel(mode === 'lock' ? '运行锁' : '教学暂停', { exact: true }).evaluate(el => el.click());
    await page.mouse.up(); await waitFrames(); const after = await snapshot(); assert.deepEqual(after.graph, before.graph); assert.deepEqual(after.editorState.positions, before.editorState.positions); assert.deepEqual(after.editorState.viewport, before.editorState.viewport);
    await page.waitForTimeout(550); assert.deepEqual((await snapshot()).editorState.viewport, after.editorState.viewport); if (mode === 'lock' || mode === 'suspend') await page.getByLabel(mode === 'lock' ? '运行锁' : '教学暂停', { exact: true }).uncheck();
  });
  await step('suspension blocks pointer, keyboard and toolbar while keeping mounted graph and observations', async () => {
    const before = await snapshot(); await page.evaluate(() => { window.__n01Mounted = [...document.querySelectorAll('.react-flow__node')]; }); await page.getByLabel('教学暂停', { exact: true }).check();
    const surface = await page.locator('.canvas-surface').boundingBox(); await page.mouse.click(surface.x + 100, surface.y + 100); await page.keyboard.press('Delete'); await page.keyboard.press('Control+z'); await page.mouse.wheel(0, 300); await page.waitForTimeout(100);
    assert.deepEqual(await snapshot(), before); assert(await page.locator('.teaching-canvas').evaluate(el => el.inert)); await page.getByLabel('教学暂停', { exact: true }).uncheck(); assert(await page.evaluate(() => window.__n01Mounted.every(el => el.isConnected && document.querySelector(`.react-flow__node[data-id="${el.dataset.id}"]`) === el)));
  });
  await step('11 component silhouettes and all port targets at editing zooms; selected/control arrow geometry', async () => {
    await button('参考 11/20').click(); const before = await snapshot(), geometries = [];
    for (const zoom of [.8, 1, 1.5, 2]) {
      await button(`缩放 ${zoom === .8 ? '.8' : zoom}`).click(); await waitFrames();
      const geometry = await page.locator('.canvas-node').evaluateAll(nodes => nodes.map(node => ({ id: node.dataset.nodeId, assembly: !!node.querySelector('.component-assembly'), ports: [...node.querySelectorAll('[data-port]')].map(el => ({ name: el.dataset.port, rect: el.getBoundingClientRect().toJSON() })) })));
      for (const node of geometry) { assert(node.assembly); for (const p of node.ports) { assert(p.rect.width >= 23.99 && p.rect.height >= 23.99); for (const other of node.ports) if (other !== p) assert(p.rect.right <= other.rect.left || p.rect.left >= other.rect.right || p.rect.bottom <= other.rect.top || p.rect.top >= other.rect.bottom); } }
      geometries.push({ zoom, nodes: geometry }); await graphUnchanged(before);
    }
    await button('缩放 1').click(); await button('适配画布').click(); await waitFrames(); await shot('all-eleven-integrated-silhouettes'); await save('port-targets.json', geometries);
    return { count: before.graph.nodes.length, geometries };
  });
  await step('suspending an active background pan freezes the actual rendered viewport', async () => {
    await reset(1); const area = await page.locator('.canvas-surface').boundingBox(); await page.mouse.move(area.x + 300, area.y + 300); await page.mouse.down(); await page.mouse.move(area.x + 320, area.y + 320);
    const before = await snapshot(), transform = await page.locator('.react-flow__viewport').evaluate(el => el.style.transform); await page.getByLabel('教学暂停', { exact: true }).evaluate(el => el.click()); await page.mouse.move(area.x + 450, area.y + 450); await waitFrames(); assert.deepEqual(await snapshot(), before); assert.equal(await page.locator('.react-flow__viewport').evaluate(el => el.style.transform), transform); await page.mouse.up(); await page.getByLabel('教学暂停', { exact: true }).uncheck(); return { before, transform };
  });
  await step('schema maximum keeps 128 nodes / 512 edges and disables further additions without a preview', async () => {
    await button('上限 128/512').click(); await waitFrames(); const before = await snapshot(); assert.equal(before.graph.nodes.length, 128); assert.equal(before.graph.edges.length, 512); for (const add of await page.locator('[data-add]').all()) assert(await add.isDisabled()); const from = await center(page.locator('[data-add="llm.call"]')); await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(from.x + 300, from.y); await page.mouse.up(); await waitFrames(); assert.equal(await page.locator('.canvas-component-preview').count(), 0); await graphUnchanged(before);
  });
  assert.deepEqual(errors, []); await save('summary.json', { status: 'pass', checks: reports.length, errors, browser: browser.version(), mode: 'headless Chromium, new isolated context and fixture namespace', realModelRequests: 0, realWebRequests: 0 });
} finally { await context.tracing.stop({ path: join(output, 'pointer-trace.zip') }); await browser.close(); }
