/* global requestAnimationFrame, document, indexedDB, localStorage, fetch, innerWidth, devicePixelRatio */
import { chromium, expect } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
const out = 'docs/work-products/canvas-visual-interaction-overhaul/n01';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const page = await context.newPage();
const errors = []; page.on('pageerror', e => errors.push(e.message));
await page.goto('http://127.0.0.1:3197/');
await expect(page.getByRole('heading', { name: '接通模型', exact: true })).toBeVisible();
await page.getByRole('button', { name: '打开目录', exact: true }).click();
await page.locator('.course-navigation>button').nth(3).click();
await expect(page.getByRole('heading', { name: '搭出循环', exact: true })).toBeVisible();
await expect(page.locator('.workbench-progress small')).toHaveText('已保存');
// Test fixture setup only: seed a method/layout into this disposable browser store.
// Prerequisites were earned through real fixture compiler/runtime/evaluation on the server.
const fixture = await page.evaluate(async () => {
  const workspace = await (await fetch('/api/v1/canvas/workspace')).json();
  const { graph, seedCounts } = await (await fetch('/fixture-visual-document')).json();
  const positions = { current: { x: 40, y: 30 }, past: { x: 40, y: 280 }, system: { x: 40, y: 530 }, compose: { x: 330, y: 280 }, definitions: { x: 620, y: 30 }, history: { x: 620, y: 530 }, call: { x: 910, y: 280 }, predicate: { x: 1200, y: 30 }, tool: { x: 1200, y: 280 }, append: { x: 1200, y: 530 }, output: { x: 1490, y: 30 } };
  const db = await new Promise((resolve, reject) => { const r = indexedDB.open('agent-learning-workbench-v2'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
  const key = `${workspace.workspaceId}/build-loop`;
  const draft = await new Promise((resolve, reject) => { const r = db.transaction('drafts').objectStore('drafts').get(key); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
  draft.graph = graph; draft.round = 3; draft.caseId = null; draft.currentInput = '读取三页知识卡'; draft.tool.confirmed = true;
  draft.editorState.positions = positions; draft.editorState.viewport = { x: 22, y: 20, zoom: 0.55 }; draft.editorState.selectedNodeIds = ['call']; draft.editorState.selectedEdgeIds = []; draft.editorState.displayNames = {}; draft.editorState.edgeCurves = {};
  await new Promise((resolve, reject) => { const tx = db.transaction('drafts', 'readwrite'); tx.objectStore('drafts').put(draft, key); tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
  db.close(); localStorage.setItem('agent-learning-selected-level', 'build-loop');
  return { seedCounts, nodes: graph.nodes.length, edges: graph.edges.length, data: graph.edges.filter(e => e.kind === 'data').length, control: graph.edges.filter(e => e.kind === 'control').length };
});
await page.reload();
await expect(page.locator('[data-node-id]')).toHaveCount(11);
await expect(page.locator('[data-node-id="call"] .component-graphic')).toBeVisible();
const layouts = [];
for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
  await page.setViewportSize(viewport);
  await expect.poll(() => page.evaluate(() => Math.round(document.querySelector('.canvas-workbench').getBoundingClientRect().height))).toBe(viewport.height - 76);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.getByRole('button', { name: '全图概览', exact: true }).click();
  await expect.poll(() => page.evaluate(() => { const board = document.querySelector('.canvas-surface').getBoundingClientRect(); return [...document.querySelectorAll('[data-node-id]')].every(n => { const r = n.getBoundingClientRect(); return r.top >= board.top && r.bottom <= board.bottom && r.left >= board.left && r.right <= board.right; }); })).toBe(true);
  await expect(page.locator('.canvas-overview')).toBeVisible();
  await page.screenshot({ path: `${out}/workbench-l4-overview-${viewport.width}x${viewport.height}.png` });
  const geometry = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, width: innerWidth, footerBottom: document.querySelector('.workbench-output').getBoundingClientRect().bottom, dpr: devicePixelRatio }));
  expect(geometry.scrollWidth).toBe(viewport.width); expect(geometry.footerBottom).toBeLessThanOrEqual(viewport.height);
  layouts.push({ viewport, ...geometry });
}
await page.getByRole('button', { name: '返回编辑视图' }).click();
await expect(page.locator('.canvas-overview')).toHaveCount(0);
await page.screenshot({ path: `${out}/workbench-l4-edit-1366x768.png` });
await page.getByRole('button', { name: '配置详情', exact: true }).click();
await expect(page.getByLabel('节点属性和本次 I/O')).toBeVisible();
await page.screenshot({ path: `${out}/workbench-l4-fallback-details.png` });
const counts = await page.evaluate(async () => (await fetch('/fixture-counts')).json());
expect(counts.model).toBe(0); expect(counts.tool).toBe(0); expect(errors).toEqual([]);
await writeFile(`${out}/l4-verification.json`, JSON.stringify({ surface: 'headless Chromium actual production WorkspaceApp with authored isolated fixture method; not a gesture/routing gate', fixture, layouts, counts, errors }, null, 2));
await browser.close();
console.log(JSON.stringify({ result: 'pass', fixture, layouts, counts }));
