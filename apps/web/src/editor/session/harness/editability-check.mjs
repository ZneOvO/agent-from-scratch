/* global getComputedStyle */
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const output = process.env.N02_OUTPUT;
if (!output) throw Error('N02_OUTPUT required');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true }), page = await browser.newPage({ viewport: { width: 1440, height: 900 } }), errors = [], external = [], records = [];
await page.route('**/*', route => { if (new URL(route.request().url()).hostname === '127.0.0.1') return route.continue(); external.push(route.request().url()); return route.abort(); });
page.on('pageerror', e => errors.push(e.message));
const save = (name, data) => writeFile(join(output, name), JSON.stringify(data, null, 2));
const shot = name => page.screenshot({ path: join(output, `${name}.png`) });
const button = name => page.getByRole('button', { name, exact: true }), solution = async () => JSON.parse(await page.getByTestId('solution').textContent());
async function measure(source, size) {
  const data = await page.locator('.loop-node').evaluateAll(nodes => nodes.map(node => {
    const text = selector => [...node.querySelectorAll(selector)].map(el => ({ text: el.textContent, font: parseFloat(getComputedStyle(el).fontSize), scroll: el.scrollWidth, client: el.clientWidth }));
    return { id: node.dataset.nodeId, title: text('h3'), ports: text('.loop-port'), auxiliary: text('.loop-purpose,.loop-activity,.loop-port small'), width: node.getBoundingClientRect().width, height: node.getBoundingClientRect().height };
  }));
  for (const node of data) { for (const t of node.title) assert(t.font >= 18); for (const t of node.ports) assert(t.font >= 14); for (const t of node.auxiliary) assert(t.font >= 12); for (const t of [...node.title, ...node.ports, ...node.auxiliary]) assert(t.scroll <= t.client + 1, `${source} ${node.id} text overflow`); }
  const flow = (await solution()).agents[0].flow;
  const wiring = await page.locator('.loop-editor').first().evaluate((editor, flow) => {
    const canvas = editor.querySelector('.loop-canvas'), box = canvas.getBoundingClientRect(), port = (node, kind, name) => [...canvas.querySelectorAll('.loop-port')].find(el => el.getAttribute('aria-label') === `${node} ${kind} ${name}`);
    const expected = [];
    const add = (from, to) => { if (!from || !to) return; const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(); expected.push({ x1: a.right - box.left, y1: a.top + a.height / 2 - box.top, x2: b.left - box.left, y2: b.top + b.height / 2 - box.top }); };
    for (const edge of flow.edges) add(port(edge.from, 'exit', edge.exit), port(edge.to, 'entry', 'enter'));
    if (editor.querySelector('input[type=checkbox]').checked) for (const node of flow.nodes) for (const [name, ref] of Object.entries(node.inputs)) if (ref.kind === 'output') add(port(ref.nodeId, 'output', ref.port), port(node.id, 'input', name));
    const actual = [...canvas.querySelectorAll('.loop-wires > path')].map(p => { const a = p.getPointAtLength(0), b = p.getPointAtLength(p.getTotalLength()); return { x1: a.x, y1: a.y, x2: b.x, y2: b.y }; });
    return { actual, expected };
  }, flow);
  assert.equal(wiring.actual.length, wiring.expected.length);
  for (let i = 0; i < wiring.actual.length; i++) for (const key of ['x1', 'y1', 'x2', 'y2']) assert(Math.abs(wiring.actual[i][key] - wiring.expected[i][key]) < .6, `${source} ${size.width} wire ${i}.${key}`);
  records.push({ source, size, nodes: data, wiring });
}
try {
  await page.goto('http://127.0.0.1:5291/src/editor/session/harness/editability.html');
  for (const source of ['legacy', 'canvas']) {
    await button(source === 'legacy' ? 'legacy 内核' : 'Canvas 导入内核').click();
    for (const size of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }, { width: 1008, height: 661 }]) {
      await page.setViewportSize(size); await page.locator('.loop-node').first().scrollIntoViewIfNeeded(); await page.waitForTimeout(100); await measure(source, size);
      await shot(`${source}-${size.width}-top`);
      const nodes = await page.locator('.loop-node').all();
      for (const node of nodes) { await node.scrollIntoViewIfNeeded(); await node.screenshot({ path: join(output, `${source}-${size.width}-${await node.getAttribute('data-node-id')}.png`) }); }
    }
    await button('缺失保存响应').click();
    const nodes = (await solution()).agents[0].flow.nodes, target = nodes.find(n => n.kind === 'session.save'), from = nodes.find(n => n.kind === 'llm.call');
    await button(`${from.id} output response`).click(); await button(`${target.id} input response`).click();
    assert.deepEqual((await solution()).agents[0].flow.nodes.find(n => n.id === target.id).inputs.response, { kind: 'output', nodeId: from.id, port: 'response' });
    await shot(`${source}-clicked-source-target`);
    for (const lock of ['只读', '运行锁', '教学暂停']) { await page.getByLabel(lock, { exact: true }).check(); assert(await button(`${from.id} output response`).isDisabled()); const before = await solution(); await page.keyboard.press('Enter'); assert.deepEqual(await solution(), before); await page.getByLabel(lock, { exact: true }).uncheck(); }
    await page.getByLabel('教学轮次').selectOption('1'); assert.equal(await page.locator(`[data-node-id="${target.id}"]`).count(), 0); await page.getByLabel('教学轮次').selectOption('5');
  }
  await button('复合内核').click(); await button('展开实际组件 control').click();
  const expanded = page.getByRole('region', { name: '实际组件 control · 只读展开' });
  await expect(expanded).toBeVisible(); const ports = expanded.locator('.loop-port'); assert(await ports.count()); assert(await ports.evaluateAll(nodes => nodes.every(n => n.disabled)));
  assert.equal(await page.locator('.react-flow__controls').count(), 0);
  await expanded.locator('.loop-node').first().scrollIntoViewIfNeeded(); await shot('composite-readonly');
  const expandedFonts = await expanded.locator('.loop-node').evaluateAll(nodes => nodes.map(n => ({ id: n.dataset.nodeId, title: getComputedStyle(n.querySelector('h3')).fontSize, ports: [...n.querySelectorAll('.loop-port')].map(p => getComputedStyle(p).fontSize), auxiliary: [...n.querySelectorAll('.loop-purpose,.loop-activity,.loop-port small')].map(p => getComputedStyle(p).fontSize) })));
  for (const n of expandedFonts) { assert(parseFloat(n.title) >= 18); for (const font of n.ports) assert(parseFloat(font) >= 14); for (const font of n.auxiliary) assert(parseFloat(font) >= 12); }
  for (const node of await expanded.locator('.loop-node').all()) { await node.scrollIntoViewIfNeeded(); await node.screenshot({ path: join(output, `composite-${await node.getAttribute('data-node-id')}.png`) }); }
  assert.deepEqual(errors, []); assert.deepEqual(external, []); await save('summary.json', { status: 'passed', records, expandedFonts, errors, external, actualConnectionCommands: await page.getByTestId('commands').textContent(), surface: 'headless browser, original production grid and measured wire endpoints', realModelRequests: 0, realWebpageRequests: 0 }); console.log('PASS legacy/Canvas import, all measured nodes, original wire measurements at three sizes, click wiring, locks, readonly expansion');
} catch (e) { await shot('failure'); await save('failure.json', { error: String(e), stack: e.stack, records, errors, external }); throw e; }
finally { await browser.close(); }
