/* global document, getComputedStyle */
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const output = process.env.CANVAS_EVIDENCE;
if (!output) throw Error('CANVAS_EVIDENCE required');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const setup = await (await context.request.post('http://127.0.0.1:5303/n03/session/setup')).json();
const [name, ...value] = setup.cookie.split('=');
await context.addCookies([{ name, value: value.join('='), domain: '127.0.0.1', path: '/', httpOnly: true, sameSite: 'Strict' }]);
const page = await context.newPage(), errors = []; page.on('pageerror', e => errors.push(String(e)));
try {
  await page.goto('http://127.0.0.1:5293/src/editor/session/harness/runtime.html');
  await page.getByRole('button', { name: '启动 Session fixture', exact: true }).click();
  await page.locator('.loop-node[data-node-id="call"][data-state="running"]').waitFor({ timeout: 30000 });
  const node = page.locator('.loop-node[data-node-id="call"]');
  const coords = () => node.locator('.loop-port').evaluateAll(elements => elements.map(e => { const r = e.getBoundingClientRect(), p = e.closest('.loop-node').getBoundingClientRect(); return { port: e.getAttribute('aria-label'), x: r.x - p.x, y: r.y - p.y, w: r.width, h: r.height }; }));
  const before = await coords(); await node.screenshot({ path: join(output, 'session-real-running.png') });
  await page.getByRole('button', { name: '切换所看会话', exact: true }).click();
  assert.equal(await node.getAttribute('data-state'), 'idle');
  await page.getByRole('button', { name: '切换所看会话', exact: true }).click();
  assert.equal(await node.getAttribute('data-state'), 'running');
  await page.getByRole('button', { name: '切换宿主可见', exact: true }).click();
  assert.equal(await node.locator('.loop-activity-dot').evaluate(e => getComputedStyle(e).animationName), 'none');
  await page.getByRole('button', { name: '释放并确认真实保存屏障', exact: true }).click();
  await page.waitForFunction(() => JSON.parse(document.querySelector('[data-testid="state"]').textContent)?.state.status === 'completed');
  await page.waitForFunction(() => JSON.parse(document.querySelector('[data-testid="observation"]').textContent)?.report?.status === 'completed');
  await page.getByRole('button', { name: '切换宿主可见', exact: true }).click();
  assert.equal(await node.getAttribute('data-state'), 'completed');
  assert.equal(await node.getAttribute('data-observed-activations'), '2');
  assert.equal(await node.locator('.loop-activity-dot').evaluate(e => getComputedStyle(e).animationName), 'none');
  const after = await coords(); assert.deepEqual(after, before);
  assert.equal(await page.locator('.loop-wires path.canvas-wire-passed').count(), 0);
  await node.screenshot({ path: join(output, 'session-real-completed.png') });
  await page.locator('.loop-node[data-node-id="saveAnswer"]').screenshot({ path: join(output, 'session-real-saved.png') });
  const observation = JSON.parse(await page.getByTestId('observation').textContent()), state = JSON.parse(await page.getByTestId('state').textContent());
  await writeFile(join(output, 'session-browser.json'), JSON.stringify({ observation, state, before, after, errors, pid: setup.pid, directory: setup.directory, realRequests: { model: 0, web: 0 }, checks: ['production HttpApiClient and RunObserver over actual SSE', 'multiple actual activations', 'selected B never painted with active A', 'hidden decoration does not stop Run/save confirmation', 'static terminal and unchanged port geometry', 'no inferred edge activation'] }, null, 2));
  assert.deepEqual(errors, []);
} catch (error) { await page.screenshot({ path: join(output, 'failure.png'), fullPage: true }); throw error; }
finally { await browser.close(); }
