/* global document, requestAnimationFrame, getComputedStyle */
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
const out = resolve('docs/work-products/canvas-onboarding-refinement/n01/geometry'); await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const errors = [], measurements = []; page.on('pageerror', e => errors.push(String(e)));
const button = name => page.getByRole('button', { name, exact: true });
const frames = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const shot = name => page.screenshot({ path: join(out, `${name}.png`) });
try {
  await page.goto('http://127.0.0.1:5181/src/editor/sharedcanvas/harness/visual.html'); await page.locator('[data-node-id="visual-10"]').waitFor(); await button('编辑下限 80%').click(); await frames();
  await shot('eleven-component-contact-1440x900');
  await page.getByLabel('紧凑端口', { exact: true }).uncheck(); await frames(); await shot('eleven-component-expanded-1440x900');
  const labelClearance = await page.locator('.canvas-node').evaluateAll(nodes => nodes.map(node => {
    const icon = node.querySelector('.component-graphic svg').getBoundingClientRect().toJSON();
    const labels = [...node.querySelectorAll('.canvas-port-label')].map(el => el.getBoundingClientRect().toJSON());
    const sockets = [...node.querySelectorAll('[data-port]')].map(el => el.getBoundingClientRect().toJSON());
    return { id: node.dataset.nodeId, icon, labels, sockets };
  }));
  const overlaps = (a, b) => a.left < b.right - .01 && a.right > b.left + .01 && a.top < b.bottom - .01 && a.bottom > b.top + .01;
  for (const node of labelClearance) for (const label of node.labels) { assert(!overlaps(label, node.icon), `label covers ${node.id} icon`); for (const socket of node.sockets) assert(!overlaps(label, socket), `label covers ${node.id} socket target`); }
  await writeFile(join(out, 'label-clearance.json'), JSON.stringify(labelClearance, null, 2));
  await page.getByLabel('紧凑端口', { exact: true }).check();
  const silhouettes = await page.locator('.component-assembly').evaluateAll(nodes => nodes.map(n => ({ rect: n.getBoundingClientRect().toJSON(), tongues: [...n.querySelectorAll('.component-socket-housing rect')].map(r => r.getBoundingClientRect().toJSON()), shape: n.querySelector('.component-graphic').className })));
  assert.equal(silhouettes.length, 11); await writeFile(join(out, 'silhouettes.json'), JSON.stringify(silhouettes, null, 2));
  await page.goto(`http://127.0.0.1:5181/src/editor/sharedcanvas/harness/interaction.html?profile=n01-geometry-${Date.now()}`); await button('参考 11/20').click();
  for (const zoom of [.8, 1, 1.5, 2]) {
    await button(`缩放 ${zoom === .8 ? '.8' : zoom}`).click(); await page.getByLabel('近景组件').selectOption('llm'); await frames();
    const collect = async state => {
      const values = await page.evaluate(({ zoom, state }) => {
        const graph = JSON.parse(document.querySelector('[data-testid="snapshot"]').textContent).graph;
        return graph.edges.filter(e => e.to.nodeId === 'llm').map(e => {
          const path = document.querySelector(`.react-flow__edge[data-id="${e.id}"] .react-flow__edge-path`), end = path.getPointAtLength(path.getTotalLength()), m = path.getScreenCTM();
          const target = document.querySelector(`[data-port="llm:input:${e.to.port}"]`), rect = target.getBoundingClientRect(), x = end.x * m.a + end.y * m.c + m.e, y = end.x * m.b + end.y * m.d + m.f;
          const socket = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }, width = Number(getComputedStyle(path).strokeWidth.replace('px', ''));
          return { id: e.id, kind: e.kind, zoom, state, tip: { x, y }, socket, minimumGapBeyondMaximumHalo: (socket.x - x) - 13 * zoom - width * zoom / 2, marker: path.getAttribute('marker-end'), selected: path.closest('.react-flow__edge').classList.contains('selected'), reconnect: document.querySelector(`[data-reconnect="${e.id}:input"]`)?.getBoundingClientRect().toJSON() };
        });
      }, { zoom, state });
      for (const v of values) { assert(v.minimumGapBeyondMaximumHalo >= 1.99, JSON.stringify(v)); assert(Math.abs(v.tip.y - v.socket.y) < .1); assert(v.marker); if (v.reconnect) { assert(Math.abs(v.reconnect.x + v.reconnect.width / 2 - v.socket.x) < .1); assert(Math.abs(v.reconnect.y + v.reconnect.height / 2 - v.socket.y) < .1); } }
      const labelBounds = await page.locator('.canvas-port-label').evaluateAll(labels => labels.filter(el => getComputedStyle(el).opacity !== '0' && getComputedStyle(el).visibility !== 'hidden').map(el => el.getBoundingClientRect().toJSON()));
      for (const tip of values.map(v => v.tip)) for (const label of labelBounds) assert(!(tip.x >= label.left && tip.x <= label.right && tip.y >= label.top && tip.y <= label.bottom), 'port label must not cover arrow tip');
      measurements.push(...values); await shot(`arrows-${zoom}-${state}`);
    };
    await collect('normal');
    for (const id of ['data-5', 'control-1']) { await page.locator(`.react-flow__edge[data-id="${id}"]`).focus(); await page.keyboard.press('Enter'); await frames(); await collect(id.startsWith('control') ? 'selected-control' : 'selected-data'); }
    await page.getByLabel('诊断态', { exact: true }).check(); await frames(); await collect('error'); await page.getByLabel('诊断态', { exact: true }).uncheck();
    // Real keyboard connection mode lights every compatible socket, including the visible target.
    await page.getByRole('button', { name: 'memory 输出 messages', exact: true }).focus(); await page.keyboard.press('Enter'); await frames(); await collect('compatible'); await page.keyboard.press('Escape');
    await page.locator('[data-port="llm:input:messages"]').hover(); await frames(); await collect('hover-label');
    await page.getByLabel('紧凑端口', { exact: true }).uncheck(); await frames(); await collect('expanded-labels'); await page.getByLabel('紧凑端口', { exact: true }).check();
  }
  await writeFile(join(out, 'arrow-measurements.json'), JSON.stringify({ measurements, errors, surface: 'headless Chromium DPR1; path/marker tip + selected stroke vs maximum 13-unit socket halo', realModelRequests: 0, realWebRequests: 0 }, null, 2));
  assert.deepEqual(errors, []); console.log(`PASS 11 silhouettes, ${measurements.length} live arrow/anchor measurements and 28 near-view captures`);
} finally { await browser.close(); }
