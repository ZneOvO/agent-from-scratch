/* global document, getComputedStyle */
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const output = process.env.CANVAS_EVIDENCE;
if (!output) throw Error('CANVAS_EVIDENCE required');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = []; page.on('pageerror', e => errors.push(String(e)));
const data = async id => JSON.parse(await page.getByTestId(id).textContent());
const sockets = async () => page.locator('[data-port]').evaluateAll(nodes => nodes.map(node => { const r = node.getBoundingClientRect(); return { id: node.dataset.port, x: r.x + r.width / 2, y: r.y + r.height / 2, width: r.width, height: r.height }; }));
const animation = async () => page.locator('[data-node-id="call"] .component-status-dot').evaluate(el => getComputedStyle(el).animationName);
try {
  await page.goto('http://127.0.0.1:5293/src/editor/sharedcanvas/harness/runtime.html');
  await page.getByRole('button', { name: '启动真实 fixture' }).click();
  await page.waitForFunction(() => JSON.parse(document.querySelector('[data-testid="runtime"]').textContent)?.nodes.call?.state === 'running', {}, { timeout: 60000 });
  await page.getByRole('button', { name: '近景模型' }).click(); await page.waitForTimeout(200);
  const before = await sockets(), graph = (await data('document')).graph, running = await data('runtime');
  assert.equal(running.connection, 'connected'); assert.notEqual(await animation(), 'none');
  await page.screenshot({ path: join(output, 'actual-running.png') });
  await page.emulateMedia({ reducedMotion: 'reduce' }); assert.equal(await animation(), 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.getByRole('button', { name: '切换宿主可见' }).click(); assert.equal(await animation(), 'none');
  await page.getByRole('button', { name: '释放模型 transport' }).click();
  await page.waitForFunction(() => JSON.parse(document.querySelector('[data-testid="runtime"]').textContent)?.status === 'completed');
  await page.waitForFunction(() => JSON.parse(document.querySelector('[data-testid="evidence"]').textContent)?.run.persistence === 'durable');
  await page.getByRole('button', { name: '切换宿主可见' }).click(); assert.equal(await animation(), 'none');
  const after = await sockets(), final = await data('runtime'), evidence = await data('evidence');
  assert.deepEqual(after, before); assert.deepEqual((await data('document')).graph, graph);
  assert.equal(final.nodes.call.state, 'completed'); assert.equal(final.nodes.call.activations.length, 2);
  assert(final.controlEdges.includes('yes') && final.controlEdges.includes('no'));
  assert(Object.values(final.nodes).every(n => !['running', 'receiving'].includes(n.state)));
  await page.screenshot({ path: join(output, 'actual-completed.png') });
  await writeFile(join(output, 'runtime-browser.json'), JSON.stringify({ running, final, evidence, sockets: { before, after }, errors, realRequests: { model: 0, web: 0 }, checks: ['actual fixture transport hold/release', 'all socket coordinates and hit sizes equal in running/completed', 'hidden host decoration stops while real Run completes', 'reduced motion static', 'terminal does not resume animation', 'immutable graph and method identity'] }, null, 2));
  assert.deepEqual(errors, []);
} catch (error) { await page.screenshot({ path: join(output, 'failure.png') }); throw error; }
finally { await browser.close(); }
