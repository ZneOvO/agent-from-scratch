/* global document, getComputedStyle, DOMMatrix, requestAnimationFrame, innerWidth, innerHeight, devicePixelRatio */
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const output = process.env.N02_OUTPUT;
if (!output) throw Error('N02_OUTPUT must identify a new isolated evidence directory');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const external = [], errors = [], records = [], fonts = [];
await context.route('**/*', route => { const url = new URL(route.request().url()); if (url.hostname === '127.0.0.1' || url.protocol === 'data:') return route.continue(); external.push(url.href); return route.abort(); });
const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
const save = (name, data) => writeFile(join(output, name), JSON.stringify(data, null, 2));
const shot = name => page.screenshot({ path: join(output, `${name}.png`) });
const button = name => page.getByRole('button', { name, exact: true });
const frame = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const snapshot = async () => JSON.parse(await page.getByTestId('snapshot').textContent());
const port = (id, direction, name) => page.locator(`[data-port="${id}:${direction}:${name}"]`);
const node = id => page.locator(`[data-node-id="${id}"]`);
const center = async locator => { await frame(); const b = await locator.boundingBox(); assert(b); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const drag = async (locator, target) => { const a = await center(locator), b = typeof target.boundingBox === 'function' ? await center(target) : target; await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 12 }); await page.mouse.up(); await frame(); };
const step = async (name, fn) => { await frame(); await fn(); records.push({ name, snapshot: await snapshot() }); await save('steps.json', records); console.log('PASS', name); };
const actualView = () => page.locator('.react-flow__viewport').evaluate(el => { const m = new DOMMatrix(getComputedStyle(el).transform); return { x: m.e, y: m.f, zoom: m.a }; });
const viewMatches = async expected => { await expect.poll(async () => (await actualView()).zoom).toBeCloseTo(expected, 5); const doc = await snapshot(), view = await actualView(); assert(Math.abs(view.x - doc.editorState.viewport.x) < 0.1); assert(Math.abs(view.y - doc.editorState.viewport.y) < 0.1); assert.equal(await page.getByLabel('画布缩放', {exact:true}).innerText(), `${Math.round(expected * 100)}%`); };
const selectEdge = async id => { const e = page.locator(`.react-flow__edge[data-id="${id}"]`); await e.focus(); await page.keyboard.press('Enter'); await frame(); assert((await snapshot()).editorState.selectedEdgeIds.includes(id)); };
try {
  await page.goto(`${process.env.CANVAS_HARNESS_ORIGIN ?? "http://127.0.0.1:5291"}/src/editor/sharedcanvas/harness/editability.html?profile=n02-${Date.now()}`);
  await expect(page.locator('.canvas-node')).toHaveCount(3);
  if (process.env.N02_SKIP_FONTS !== '1') {
  await step('all eleven kinds at four zooms: true transform, fonts, clear labels, stable sockets', async () => {
    await button('原11类图').click();
    for (const zoom of [0.8, 1, 1.25, 1.5]) {
      await button(`倍率 ${zoom}`).click(); await viewMatches(zoom);
      const ids = (await snapshot()).graph.nodes.map(n => n.id);
      for (const id of ids) {
        await page.getByLabel('近景组件', { exact: true }).selectOption(id); await frame();
        const measurement = await node(id).evaluate(el => {
          const zoom = new DOMMatrix(getComputedStyle(el.closest('.react-flow__viewport')).transform).a;
          const rect = e => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, right: b.right, bottom: b.bottom, width: b.width, height: b.height }; };
          const text = selector => [...el.querySelectorAll(selector)].map(e => ({ text: e.textContent, font: parseFloat(getComputedStyle(e).fontSize), screenFont: parseFloat(getComputedStyle(e).fontSize) * zoom, scroll: e.scrollWidth, client: e.clientWidth, box: rect(e) }));
          return { id: el.dataset.nodeId, kind: el.querySelector('[data-component-kind]').dataset.componentKind, zoom, box: rect(el), titles: text('.component-heading strong'), ports: text('.canvas-port-label'), auxiliary: text('.component-caption,.component-status,.component-status small'), hits: [...el.querySelectorAll('[data-port]')].map(e => ({ name: e.dataset.port, ...rect(e) })) };
        });
        for (const t of measurement.titles) { assert(t.screenFont >= 16); assert(t.scroll <= t.client + 1, `${id} title overflow`); }
        for (const t of measurement.ports) { assert(t.screenFont >= 14); assert(t.scroll <= t.client + 1, `${id} port overflow`); }
        for (const t of measurement.auxiliary) assert(t.screenFont >= 12);
        for (const hit of measurement.hits) { assert(hit.width >= 23.99); assert(hit.height >= 23.99); }
        for (const a of measurement.hits) for (const b of measurement.hits) if (a !== b) assert(a.right <= b.x + .1 || b.right <= a.x + .1 || a.bottom <= b.y + .1 || b.bottom <= a.y + .1, `${id} overlapping port targets`);
        const title = measurement.titles[0], status = measurement.auxiliary[0];
        for (const p of measurement.ports) { assert(title.box.bottom <= p.box.y + .1); assert(p.box.bottom <= status.box.y + .1); }
        fonts.push(measurement);
        await shot(`component-${id}-${zoom}`);
      }
    }
    await save('font-and-target-measurements.json', fonts);
  });
  await step('runtime states, original compact preference, long title and layer controls preserve geometry', async () => {
    await button('倍率 0.8').click(); await page.getByLabel('近景组件', { exact: true }).selectOption('llm');
    const geometry = async () => node('llm').evaluate(el => ({ width: el.offsetWidth, height: el.offsetHeight, ports: [...el.querySelectorAll('.canvas-port')].map(p => ({ left: p.style.left, top: p.style.top })) }));
    const before = await geometry();
    for (const state of ['running', 'completed', 'failed', 'idle']) { await page.getByLabel('视觉状态夹具').selectOption(state); await frame(); assert.deepEqual(await geometry(), before); await shot(`state-${state}-80`); }
    await page.getByLabel('紧凑端口', { exact: true }).uncheck(); assert.deepEqual(await geometry(), before);
    assert.equal(await node('llm').locator('.canvas-port-label').first().evaluate(e => getComputedStyle(e).fontSize), '18px');
    await page.getByLabel('紧凑端口', { exact: true }).check();
    for (const layer of ['数据', '执行', '全部']) { await button(layer).click(); assert.equal(await page.locator('.react-flow__edge').count(), 20); await shot(`layer-${layer}-80`); }
    await node('llm').locator('.component-heading').click(); await button('长名称').click(); await frame();
    assert((await geometry()).width > before.width); assert.match(await node('llm').locator('strong').getAttribute('title'), /完整详情/); await shot('long-name-80');
  });
  }
  if (process.env.N02_FONTS_ONLY !== '1') {
    for (const zoom of [0.5, 0.65, 0.8, 1, 1.25, 1.5]) {
      await button('三节点').click(); await button(`倍率 ${zoom}`).click(); await viewMatches(zoom);
      await step(`${zoom}: real shelf first-frame preview, exact drop and delete/undo`, async () => {
        const source = page.locator('[data-add="output"]'), p = await center(source), bounds = await page.locator('.canvas-surface').boundingBox(), target = { x: bounds.x + Math.min(600, bounds.width / 2), y: bounds.y + bounds.height - 170 };
        await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x + 8, p.y);
        await expect(page.locator('.canvas-component-preview')).toBeVisible(); await shot(`first-preview-${zoom}`);
        await page.mouse.move(target.x, target.y, { steps: 12 }); await frame();
        const preview = await page.locator('.canvas-component-preview').boundingBox(); await page.mouse.up(); await frame();
        const doc = await snapshot(), added = doc.graph.nodes.find(n => n.kind === 'output'); await expect(node(added.id)).toBeVisible(); const rect = await node(added.id).boundingBox();
        await save(`drop-${zoom}.json`, { preview, rect, target, document: doc, actualView: await actualView() });
        assert(Math.abs(preview.x - rect.x) < .2 && Math.abs(preview.y - rect.y) < .2, 'drop follows first preview geometry');
        await button('删除所选').click(); assert(!(await snapshot()).graph.nodes.some(n => n.id === added.id));
        await button('撤销').click(); assert((await snapshot()).graph.nodes.some(n => n.id === added.id));
        await button('重做').click();
      });
      await step(`${zoom}: pointer movement and keyboard movement remain world-coordinate accurate`, async () => {
        const h = node('user').locator('.component-heading'), p = await center(h);
        await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x + 8, p.y + 8); await frame();
        const before = (await snapshot()).editorState.positions.user;
        await page.mouse.move(p.x + 32, p.y + 38, { steps: 12 }); await page.mouse.up(); await frame();
        const after = (await snapshot()).editorState.positions.user;
        assert(Math.abs(after.x - before.x - 24 / zoom) < 1); assert(Math.abs(after.y - before.y - 30 / zoom) < 1);
        const wrapper = page.locator('.react-flow__node[data-id="user"]'); await wrapper.focus(); await page.keyboard.press('ArrowRight');
        assert.equal((await snapshot()).editorState.positions.user.x, after.x + 10);
        await page.keyboard.press('Control+z'); await frame(); await page.keyboard.press('Control+z'); await frame(); await viewMatches(zoom);
      });
      await step(`${zoom}: compatible drag snap and mismatched direct hit refusal`, async () => {
        const start = await center(port('user', 'output', 'text')), end = await center(port('a', 'input', 'text'));
        await page.mouse.move(start.x, start.y); await page.mouse.down(); await page.mouse.move(end.x - 19, end.y, { steps: 12 }); await frame();
        assert(await port('a', 'input', 'text').evaluate(el => el.parentElement.dataset.snapped === 'true')); await shot(`snap-${zoom}`); await page.mouse.up();
        assert((await snapshot()).graph.edges.some(e => e.from.nodeId === 'user' && e.to.nodeId === 'a'));
        const before = (await snapshot()).graph; await drag(port('user', 'output', 'text'), port('b', 'input', 'messages')); assert.deepEqual((await snapshot()).graph, before);
      });
      await step(`${zoom}: both endpoint reconnects, curve drag, double-click line and keyboard point editing`, async () => {
        const id = (await snapshot()).graph.edges[0].id;
        await selectEdge(id); await drag(page.locator(`[data-reconnect="${id}:input"]`), port('b', 'input', 'text'));
        assert.equal((await snapshot()).graph.edges[0].to.nodeId, 'b');
        await selectEdge(id); await drag(page.locator(`[data-reconnect="${id}:output"]`), port('a', 'output', 'text'));
        assert.equal((await snapshot()).graph.edges[0].from.nodeId, 'a');
        await selectEdge(id); const grip = page.locator(`[data-curve="${id}"]`).first(), p = await center(grip);
        await drag(grip, { x: p.x, y: p.y + 60 });
        let points = (await snapshot()).editorState.edgeCurves[id]; assert(points.length === 1);
        await page.locator(`[data-curve="${id}"]`).first().focus(); await page.keyboard.press('ArrowDown');
        assert.equal((await snapshot()).editorState.edgeCurves[id][0].y, points[0].y + 10);
        const path = page.locator(`.react-flow__edge[data-id="${id}"] .react-flow__edge-path`);
        const hit = await path.evaluate(el => { const length = el.getTotalLength(), m = el.getScreenCTM(); for (let n = 10; n < length - 10; n += 4) { const p = el.getPointAtLength(n), x = p.x * m.a + m.e, y = p.y * m.d + m.f; if (document.elementFromPoint(x, y)?.closest('.react-flow__edge') === el.closest('.react-flow__edge')) return { x, y }; } throw Error('No directly hit-testable line point'); });
        await page.mouse.dblclick(hit.x, hit.y); await frame(); await viewMatches(zoom);
        points = (await snapshot()).editorState.edgeCurves[id]; assert.equal(points.length, 2);
        await page.locator(`[data-curve="${id}"]`).last().focus(); await page.keyboard.press('Delete'); assert.equal((await snapshot()).editorState.edgeCurves[id].length, 1);
        await shot(`reconnect-and-curve-${zoom}`);
      });
      await step(`${zoom}: double-click configuration and keyboard ports/deletion/undo`, async () => {
        await node('a').locator('.component-heading').dblclick(); await expect(page.getByTestId('inspected')).toHaveText('a'); await viewMatches(zoom);
        await page.getByRole('button', { name: 'user 输出 text', exact: true }).focus(); await page.keyboard.press('Enter');
        await page.getByRole('button', { name: 'a 输入 text', exact: true }).focus(); await page.keyboard.press('Enter'); assert.equal((await snapshot()).graph.edges.length, 2);
        await node('a').locator('.component-heading').click(); await page.locator('.react-flow__node[data-id="a"]').focus(); await page.keyboard.press('Delete'); assert.equal((await snapshot()).graph.nodes.length, 2);
        await button('撤销').click(); assert.equal((await snapshot()).graph.nodes.length, 3); assert.equal((await snapshot()).graph.edges.length, 2);
      });
    }
  }
  assert.deepEqual(errors, []); assert.deepEqual(external, []);
  await save('summary.json', { status: 'passed', surface: 'headless Chromium, true browser renderer; CSS pixels at DPR 1, no native DPI claim', viewport: await page.evaluate(() => ({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio })), steps: records.map(r => r.name), fonts: fonts.length, errors, external, realModelRequests: 0, realWebpageRequests: 0 });
} catch (error) { await shot('failure'); await save('failure.json', { error: String(error), stack: error.stack, snapshot: await snapshot().catch(() => null), errors, external }); throw error; }
finally { await browser.close(); }
