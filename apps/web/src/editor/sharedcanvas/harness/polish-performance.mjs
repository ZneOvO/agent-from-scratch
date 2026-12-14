/* global document, window, performance, requestAnimationFrame, getComputedStyle */
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const output = process.env.CANVAS_EVIDENCE;
if (!output) throw Error('CANVAS_EVIDENCE required');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const results = [];
try {
  await page.goto(`http://127.0.0.1:5293/src/editor/sharedcanvas/harness/interaction.html?profile=polish-perf-${Date.now()}`);
  for (const [label, count, edgeCount, id] of [['参考 11/20', 11, 20, 'llm'], ['扩展 30/60', 30, 60, 'memory-0'], ['上限 128/512', 128, 512, 'memory-0']]) {
    const started = performance.now();
    await page.getByRole('button', { name: label, exact: true }).click();
    await page.waitForFunction(n => document.querySelectorAll('.react-flow__node').length === n, count);
    const loadMs = performance.now() - started;
    await page.getByRole('button', { name: '缩放 .8', exact: true }).click();
    await page.getByLabel('近景组件').selectOption(id); await page.waitForTimeout(150);
    const before = JSON.parse(await page.getByTestId('snapshot').textContent());
    await page.evaluate(() => {
      window.polishPerf = { gaps: [], last: performance.now(), nodes: [...document.querySelectorAll('.react-flow__node')], active: true };
      const tick = now => { const p = window.polishPerf; p.gaps.push(now - p.last); p.last = now; if (p.active) requestAnimationFrame(tick); }; requestAnimationFrame(tick);
    });
    const header = page.locator(`[data-node-id="${id}"] .canvas-node-caption`);
    for (let turn = 0; turn < 6; turn++) {
      const p = await header.boundingBox();
      await page.mouse.move(p.x + p.width / 2, p.y + p.height / 2); await page.mouse.down();
      await page.mouse.move(p.x + p.width / 2 + (turn % 2 ? -24 : 24), p.y + p.height / 2 + (turn % 2 ? -16 : 16), { steps: 12 }); await page.mouse.up();
    }
    const frames = await page.evaluate(() => { window.polishPerf.active = false; return { gaps: window.polishPerf.gaps.slice(1), retained: window.polishPerf.nodes.every(n => n.isConnected && getComputedStyle(n).visibility !== 'hidden') }; });
    const sorted = [...frames.gaps].sort((a, b) => a - b), percentile = p => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
    const after = JSON.parse(await page.getByTestId('snapshot').textContent());
    assert.deepEqual(after.graph, before.graph); assert(frames.retained); assert.equal(await page.locator('.react-flow__edge').count(), edgeCount);
    results.push({ label, count, edgeCount, loadMs, frames: frames.gaps.length, median: percentile(.5), p95: percentile(.95), max: sorted.at(-1), over150: sorted.filter(n => n > 150).length, samples: frames.gaps, retained: frames.retained, graphUnchanged: true, note: 'End-to-end controlled pointer frames, including DOM, harness serialization and routing; not pure routing timing.' });
    await page.getByRole('button', { name: '适配画布', exact: true }).click(); await page.screenshot({ path: join(output, `scene-${count}-${edgeCount}.png`) });
  }
  await writeFile(join(output, 'performance.json'), JSON.stringify({ browser: browser.version(), viewport: page.viewportSize(), dpr: 1, mode: 'headless, six fixed alternating pointer drags, twelve steps each', results }, null, 2));
} finally { await browser.close(); }
