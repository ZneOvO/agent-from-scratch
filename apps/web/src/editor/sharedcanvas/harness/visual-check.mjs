/* global requestAnimationFrame, window, document, getComputedStyle, innerWidth, devicePixelRatio, fetch */
import { chromium, expect } from '@playwright/test';
import { writeFile, mkdir } from 'node:fs/promises';
const out = 'docs/work-products/canvas-visual-interaction-overhaul/n01';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await page.goto('http://127.0.0.1:5173/src/editor/sharedcanvas/harness/visual.html');
await expect(page.locator('[data-node-id]')).toHaveCount(11);
await expect(page.locator('[data-node-id="visual-4"]')).toHaveAttribute('data-state', 'running');
await expect(page.locator('[data-node-id="visual-6"]')).toHaveAttribute('data-state', 'failed');
await expect(page.locator('[data-node-id="visual-0"]')).toHaveAttribute('data-state', 'completed');
await expect(page.locator('[data-node-id="visual-4"] .component-graphic')).toBeVisible();
await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
await page.screenshot({ path: `${out}/components-1440x900.png` });
const anchorSnapshot = async zoom => page.locator('.canvas-port .react-flow__handle').evaluateAll((handles, zoom) => handles.map(h => { const r = h.getBoundingClientRect(), n = h.closest('[data-node-id]').getBoundingClientRect(); return { id: h.dataset.port, x: (r.x + r.width / 2 - n.x) / zoom, y: (r.y + r.height / 2 - n.y) / zoom }; }), zoom);
const initialAnchors = await anchorSnapshot(0.9);
await page.getByRole('button', { name: '编辑下限 80%' }).click();
await expect(page.locator('.react-flow__viewport')).toHaveAttribute('style', /scale\(0.8\)/);
const scaledAnchors = await anchorSnapshot(0.8);
for (let i = 0; i < initialAnchors.length; i++) { expect(scaledAnchors[i].x).toBeCloseTo(initialAnchors[i].x, 1); expect(scaledAnchors[i].y).toBeCloseTo(initialAnchors[i].y, 1); }
const titleSize = await page.locator('[data-node-id="visual-4"] strong').evaluate(e => parseFloat(getComputedStyle(e).fontSize) * 0.8);
expect(titleSize).toBeGreaterThanOrEqual(16);
const hitAreas = await page.locator('.canvas-port .react-flow__handle').evaluateAll(handles => handles.map(h => { const r = h.getBoundingClientRect(); return { id: h.dataset.port, x: r.x, y: r.y, width: r.width, height: r.height }; }));
for (const h of hitAreas) { expect(h.width).toBeGreaterThanOrEqual(23.99); expect(h.height).toBeGreaterThanOrEqual(23.99); }
for (const a of hitAreas) for (const b of hitAreas) if (a !== b && a.id.split(':')[0] === b.id.split(':')[0]) expect(a.x + a.width <= b.x + 0.01 || b.x + b.width <= a.x + 0.01 || a.y + a.height <= b.y + 0.01 || b.y + b.height <= a.y + 0.01).toBe(true);
await page.getByRole('button', { name: '配置 LLM Call', exact: true }).click();
await expect(page.getByTestId('inspection')).toHaveText('visual-4:configuration');
const focused = page.getByRole('button', { name: 'visual-4 输出 text', exact: true });
await focused.focus();
await page.evaluate(() => { window.__visualNode = document.querySelector('[data-node-id="visual-4"]'); window.__visualFocus = document.activeElement; });
await page.waitForTimeout(2400);
const stability = await page.evaluate(() => ({ nodeRetained: window.__visualNode === document.querySelector('[data-node-id="visual-4"]'), focusRetained: document.activeElement === window.__visualFocus, visibility: getComputedStyle(window.__visualNode.closest('.react-flow__node')).visibility, poll: document.querySelector('[data-testid="poll"]').textContent }));
expect(stability.nodeRetained && stability.focusRetained).toBe(true); expect(stability.visibility).toBe('visible');
await page.getByRole('button', { name: '历史 50% 视角' }).click();
await expect(page.locator('.react-flow__viewport')).toHaveAttribute('style', /scale\(0.8\)/);
await expect(page.getByRole('button', { name: 'visual-4 输出 text', exact: true })).toBeEnabled();
await page.screenshot({ path: `${out}/legacy-view-normalized.png` });
await page.getByRole('button', { name: '适配画布' }).click();
await expect(page.getByRole('button', { name: 'visual-4 输出 text', exact: true })).toBeEnabled();
await page.setViewportSize({ width: 1366, height: 768 });
await page.getByRole('button', { name: '编辑下限 80%' }).click();
await page.screenshot({ path: `${out}/components-1366x768.png` });
await page.goto('http://127.0.0.1:3196/');
await expect(page.getByRole('heading', { name: '接通模型', exact: true })).toBeVisible();
const workbench = [];
for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
  await page.setViewportSize(viewport);
  await expect.poll(() => page.evaluate(() => Math.round(document.querySelector('.canvas-workbench').getBoundingClientRect().height))).toBe(viewport.height - 76);
  const layout = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth, canvas: document.querySelector('.teaching-canvas').getBoundingClientRect().toJSON(), footer: document.querySelector('.workbench-output').getBoundingClientRect().toJSON(), dpr: devicePixelRatio }));
  expect(layout.scrollWidth).toBeLessThanOrEqual(viewport.width); expect(layout.canvas.bottom).toBeLessThanOrEqual(layout.footer.y); expect(layout.footer.bottom).toBeLessThanOrEqual(viewport.height);
  await page.screenshot({ path: `${out}/workbench-empty-${viewport.width}x${viewport.height}.png` });
  workbench.push({ viewport, ...layout });
}
// Exercise the actual first-level workbench, compiler/runtime and output with a local test gateway.
await page.setViewportSize({ width: 1440, height: 900 });
await page.getByText('连接与共同设置 · 待绑定', { exact: true }).click();
await page.getByLabel('API key', { exact: true }).fill('dummy-n01-isolated-fixture');
await page.getByRole('button', { name: '绑定当前会话', exact: true }).click();
await expect(page.getByText('连接与共同设置 · 已绑定', { exact: true })).toBeVisible();
await page.getByText('连接与共同设置 · 已绑定', { exact: true }).click();
const ids = [];
for (const kind of ['input.current', 'llm.call', 'output']) {
  await page.locator(`[data-add="${kind}"]`).click();
  ids.push(await page.locator(`[data-node-id^="${kind.replaceAll('.', '-')}-"]`).last().getAttribute('data-node-id'));
}
await page.getByRole('button', { name: '适配画布', exact: true }).click();
for (const [from, to] of [[ids[0], ids[1]], [ids[1], ids[2]]]) {
  await page.getByRole('button', { name: `${from} 输出 text`, exact: true }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: `${to} 输入 text`, exact: true }).focus();
  await page.keyboard.press('Enter');
}
await expect(page.locator('.react-flow__edge')).toHaveCount(2);
const countsBeforeRun = await page.evaluate(async () => (await fetch('/fixture-counts')).json());
await page.getByRole('button', { name: '运行', exact: true }).click();
await expect(page.locator('.workbench-output summary').first()).toContainText('完整证据已保存');
await expect(page.getByRole('button', { name: '评测本次结果', exact: true })).toBeEnabled();
const countsBeforeDetails = await page.evaluate(async () => (await fetch('/fixture-counts')).json());
await page.locator('.workbench-output summary').first().click();
await expect(page.locator('.workbench-output pre').first()).not.toBeEmpty();
await page.screenshot({ path: `${out}/workbench-l1-output.png` });
await page.locator('.workbench-output summary').first().click();
await page.locator(`[data-node-id="${ids[1]}"] header`).dblclick();
await expect(page.getByLabel('节点属性和本次 I/O')).toBeVisible();
await page.getByLabel('显示名称', { exact: true }).fill('我的模型');
await expect(page.locator('.workbench-progress small')).toHaveText('已保存');
await expect(page.getByLabel('显示名称', { exact: true })).toBeFocused();
await page.screenshot({ path: `${out}/workbench-fallback-details.png` });
await page.getByRole('button', { name: '关闭详情', exact: true }).click();
await page.setViewportSize({ width: 1366, height: 768 });
await expect.poll(() => page.evaluate(() => document.querySelector('.workbench-output').getBoundingClientRect().bottom)).toBeLessThanOrEqual(768);
await page.screenshot({ path: `${out}/workbench-l1-1366x768.png` });
const counts = await page.evaluate(async () => (await fetch('/fixture-counts')).json());
expect(counts).toEqual(countsBeforeDetails); expect(counts.model - countsBeforeRun.model).toBe(1); expect(counts.tool - countsBeforeRun.tool).toBe(0);
await writeFile(`${out}/visual-verification.json`, JSON.stringify({ surface: 'headless Chromium real React, browser viewport CSS px; no native DPI claim', hitAreas, anchorChecks: { initialAnchors, scaledAnchors }, titleSizeAtEditMinimum: titleSize, stability, workbench, countsBeforeRun, countsBeforeDetails, counts, errors }, null, 2));
expect(errors).toEqual([]);
await browser.close();
console.log(JSON.stringify({ result: 'pass', hitAreas: hitAreas.length, workbench, counts, stability }));
