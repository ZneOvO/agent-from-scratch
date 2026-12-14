/* global getComputedStyle, DOMMatrix, requestAnimationFrame */
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const output = process.env.N02_OUTPUT;
if (!output) throw Error('N02_OUTPUT required');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true }), context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const page = await context.newPage(), errors = [], external = [], results = [];
await context.route('**/*', route => { if (new URL(route.request().url()).hostname === '127.0.0.1') return route.continue(); external.push(route.request().url()); return route.abort(); });
page.on('pageerror', e => errors.push(e.message));
const snapshot = async () => JSON.parse(await page.getByTestId('snapshot').textContent()), button = name => page.getByRole('button', { name, exact: true });
const frame = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const shot = name => page.screenshot({ path: join(output, `${name}.png`) });
const save = (name, value) => writeFile(join(output, name), JSON.stringify(value, null, 2));
const measure = () => page.locator('.react-flow__viewport').evaluate(el => { const m = new DOMMatrix(getComputedStyle(el).transform), surface = el.closest('.canvas-surface').getBoundingClientRect(); return { x: m.e, y: m.f, zoom: m.a, surface: { x: surface.x, y: surface.y, width: surface.width, height: surface.height, clientWidth: el.closest('.canvas-surface').clientWidth, clientHeight: el.closest('.canvas-surface').clientHeight } }; });
const bounded = async () => { await frame(); await expect.poll(async () => { const v = await measure(), d = await snapshot(); return Math.max(Math.abs(v.x - d.editorState.viewport.x), Math.abs(v.y - d.editorState.viewport.y), Math.abs(v.zoom - d.editorState.viewport.zoom)); }).toBeLessThan(.1); const view = await measure(), doc = await snapshot(); assert(view.zoom >= .5 - .00001 && view.zoom <= 1.5 + .00001); assert(Math.abs(view.zoom - doc.editorState.viewport.zoom) < .00001); assert(Math.abs(view.x - doc.editorState.viewport.x) < .1); assert(Math.abs(view.y - doc.editorState.viewport.y) < .1); return view; };
const center = async locator => { const r = await locator.boundingBox(); assert(r); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
try {
  for (const old of [.2, .5, .75, 2, 8]) {
    await page.goto(`${process.env.CANVAS_HARNESS_ORIGIN ?? "http://127.0.0.1:5291"}/src/editor/sharedcanvas/harness/editability.html?profile=legacy-${old}-${Date.now()}&legacy=${old}`);
    await expect(page.locator('.canvas-node')).toHaveCount(3); await frame();
    const original = JSON.parse(await page.getByTestId('original').textContent()), view = await bounded(), doc = await snapshot(), z = Math.max(.5, Math.min(1.5, old));
    assert.equal(original.editorState.viewport.zoom, old); assert.equal(view.zoom, z);
    assert(Math.abs(view.x - (view.surface.clientWidth / 2 - (view.surface.clientWidth / 2 - 10) * z / old)) < .2, `center x at old ${old}`);
    assert(Math.abs(view.y - (view.surface.clientHeight / 2 - (view.surface.clientHeight / 2 - 10) * z / old)) < .2, `center y at old ${old}`);
    assert.deepEqual(doc.graph, original.graph); assert.deepEqual(doc.editorState.positions, original.editorState.positions); assert.deepEqual(doc.editorState.edgeCurves, original.editorState.edgeCurves);
    assert(await button('撤销').isDisabled(), 'normalization has no undo step');
    await button('等待保存').click(); await expect(page.getByTestId('status')).toHaveText('保存完成');
    await page.reload(); await bounded(); assert.deepEqual((await snapshot()).graph, original.graph); assert.equal((await snapshot()).editorState.viewport.zoom, z);
    await page.getByLabel('定位组件', { exact: true }).selectOption('a'); await bounded();
    await page.getByRole('button', { name: 'user 输出 text', exact: true }).focus(); await page.keyboard.press('Enter'); await page.getByRole('button', { name: 'a 输入 text', exact: true }).focus(); await page.keyboard.press('Enter');
    assert.equal((await snapshot()).graph.edges.length, 1); await button('撤销').click(); assert.equal((await snapshot()).graph.edges.length, 0); await button('重做').click(); assert.equal((await snapshot()).graph.edges.length, 1); await bounded();
    await shot(`legacy-${old}-editable`); results.push({ test: 'legacy persist/reopen/locate/connect/undo/redo', old, normalized: view, positionsRetained: true, originalGraph: original.graph });
  }
  await button('三节点').click(); await button('倍率 1').click();
  const beforeViewOperations = await snapshot();
  for (const name of ['zoomout', 'zoomin']) {
    for (let i = 0; i < 8; i++) { const control = page.locator(`.react-flow__controls-${name}`); if (await control.isDisabled()) { const p = await center(control); await page.mouse.click(p.x, p.y); } else await control.click(); await bounded(); }
    assert.equal((await measure()).zoom, name === 'zoomout' ? .5 : 1.5);
  }
  const surface = await page.locator('.canvas-surface').boundingBox();
  await page.mouse.move(surface.x + surface.width / 2, surface.y + surface.height / 2);
  for (const delta of [1800, -1800, 180, -160, 2000, -2000]) { await page.mouse.wheel(0, delta); await page.waitForTimeout(160); await bounded(); }
  const cdp = await context.newCDPSession(page);
  for (const scaleFactor of [.2, 5]) { await cdp.send('Input.synthesizePinchGesture', { x: surface.x + surface.width / 2, y: surface.y + surface.height / 2, scaleFactor, relativeSpeed: 800, gestureSourceType: 'touch' }); await page.waitForTimeout(180); await bounded(); }
  await page.keyboard.down('Control'); await page.mouse.wheel(0, 1400); await page.keyboard.up('Control'); await page.waitForTimeout(180); await bounded();
  await page.locator('.react-flow__controls-fitview').click(); await bounded(); await button('适配画布').click(); await bounded();
  await page.getByLabel('定位组件', { exact: true }).selectOption('b'); await bounded();
  assert.deepEqual((await snapshot()).graph, beforeViewOperations.graph); assert.deepEqual((await snapshot()).editorState.positions, beforeViewOperations.editorState.positions); assert(await button('撤销').isDisabled());
  results.push({ test: 'controls/wheel/touch pinch/control-wheel/fit/locate continuous boundaries', view: await measure(), semanticsAndPositionsUnchanged: true });
  for (const size of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }, { width: 1008, height: 661 }]) {
    await page.setViewportSize(size);
    for (const zoom of [.8, 1.5]) {
      await button(`倍率 ${zoom}`).click(); await bounded(); await page.getByLabel('近景组件', { exact: true }).selectOption('a'); await bounded();
      await page.locator('[data-node-id="a"] .component-heading').dblclick(); await expect(page.getByTestId('inspected')).toHaveText('a');
      await page.locator('.react-flow__node[data-id="a"]').focus(); const before = (await snapshot()).editorState.positions.a; await page.keyboard.press('ArrowRight'); assert.equal((await snapshot()).editorState.positions.a.x, before.x + 10); await button('撤销').click();
      await shot(`surface-${size.width}-${size.height}-${zoom}`); results.push({ test: 'resize/edit reachable', size, zoom, view: await measure() });
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 }); await button('旧重叠布局').click(); await button('倍率 0.8').click();
  const dense = await snapshot(); await expect(page.locator('.canvas-route-warning')).toContainText('端口可能重叠'); await shot('dense-280-before');
  await button('整理布局').click(); const arranged = await snapshot(); assert.notDeepEqual(arranged.editorState.positions, dense.editorState.positions); assert.deepEqual(arranged.graph, dense.graph); assert.deepEqual(arranged.editorState.edgeCurves, dense.editorState.edgeCurves);
  await page.getByLabel('近景组件', { exact: true }).selectOption('a'); await shot('dense-280-arranged'); await button('撤销').click(); assert.deepEqual((await snapshot()).editorState.positions, dense.editorState.positions); assert.deepEqual((await snapshot()).editorState.edgeCurves, dense.editorState.edgeCurves);
  // An overlapping port is recoverable by selecting/moving its owning node.
  await page.locator('.react-flow__node[data-id="a"]').focus(); for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
  await page.getByRole('button', { name: 'user 输出 text', exact: true }).focus(); await page.keyboard.press('Enter'); await page.getByRole('button', { name: 'a 输入 text', exact: true }).focus(); await page.keyboard.press('Enter'); assert.equal((await snapshot()).graph.edges.length, 1);
  results.push({ test: 'legacy touching envelopes: warned, selectable, movable, arrange undo retains all manual points', dense, arranged });
  for (const level of [1, 2, 3, 4]) {
    await button('三节点').click(); await page.getByLabel('关卡', { exact: true }).selectOption(String(level)); await button('倍率 0.8').click();
    await page.getByLabel('运行锁', { exact: true }).check(); assert(await page.locator('[data-add="input.current"]').isDisabled());
    const locked = await snapshot(); await page.locator('.react-flow__node[data-id="user"]').focus(); await page.keyboard.press('ArrowRight'); assert.equal((await snapshot()).editorState.positions.user.x, locked.editorState.positions.user.x + 10); assert.deepEqual((await snapshot()).graph, locked.graph);
    await page.getByLabel('运行锁', { exact: true }).uncheck(); await page.getByLabel('教学暂停', { exact: true }).check();
    const frozen = await snapshot(); assert(await page.locator('.teaching-canvas').evaluate(el => el.inert));
    await page.mouse.click(surface.x + 120, surface.y + 120); await page.mouse.wheel(0, 1200); await frame(); assert.deepEqual(await snapshot(), frozen);
    await page.getByLabel('教学暂停', { exact: true }).uncheck(); results.push({ test: 'original runtime layout permission and complete tutorial suspension', level });
  }
  await button('三节点').click(); await button('倍率 0.8').click();
  const dragStart = await snapshot(), header = page.locator('[data-node-id="user"] .component-heading'), p = await center(header), box = await page.locator('.canvas-surface').boundingBox();
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(box.x + box.width - 8, box.y + box.height / 2, { steps: 20 }); await page.waitForTimeout(100);
  const inside = await snapshot(); assert.notDeepEqual(inside.editorState.viewport, dragStart.editorState.viewport);
  await page.mouse.move(box.x + box.width + 4, box.y + box.height / 2); await page.waitForTimeout(30); const outside = await snapshot(); await page.waitForTimeout(180); assert.deepEqual((await snapshot()).editorState.viewport, outside.editorState.viewport);
  await page.mouse.move(80, box.y + 150); await page.mouse.up(); await frame(); assert.deepEqual((await snapshot()).graph, dragStart.graph); assert.deepEqual((await snapshot()).editorState.positions, dragStart.editorState.positions);
  results.push({ test: 'real edge autopan stops outside, drag back to shelf never deletes', before: dragStart, inside, outside, after: await snapshot() });
  await shot('outside-pan-cancelled');
  assert.deepEqual(errors, []); assert.deepEqual(external, []);
  await save('summary.json', { status: 'passed', results, errors, external, realModelRequests: 0, realWebpageRequests: 0, surface: 'headless renderer CSS pixels; no native DPI claim' }); console.log('PASS', results.length, 'view and permission journeys');
} catch (e) { await shot('failure'); await save('failure.json', { error: String(e), stack: e.stack, results, snapshot: await snapshot().catch(() => null), view: await measure().catch(() => null), errors, external }); throw e; }
finally { await browser.close(); }
