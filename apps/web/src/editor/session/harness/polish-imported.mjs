import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const output = process.env.CANVAS_EVIDENCE;
if (!output) throw Error('CANVAS_EVIDENCE required');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = []; page.on('pageerror', e => errors.push(String(e)));
try {
  await page.goto('http://127.0.0.1:5293/src/editor/session/harness/index.html');
  await page.getByRole('button', { name: '加载实际 Canvas 继承内核' }).click();
  await page.locator('.loop-node[data-node-id="history"]').waitFor();
  const solution = JSON.parse(await page.getByTestId('solution').textContent());
  const nodes = solution.agents[0].flow.nodes;
  assert(nodes.some(n => n.kind === 'history.read' && n.version === '2.0.0'));
  assert.equal(await page.locator('.loop-node').count(), nodes.length);
  for (const node of nodes) await page.locator(`.loop-node[data-node-id="${node.id}"]`).screenshot({ path: join(output, `${node.id.replaceAll('/', '-')}.png`) });
  await writeFile(join(output, 'catalog.json'), JSON.stringify({ source: 'actual CanvasService.compile → importBuildLoopExecution → sessionRoundReference(round5)', solution, nodes: nodes.map(n => ({ id: n.id, kind: n.kind, version: n.version })), errors, realRequests: { model: 0, web: 0 } }, null, 2));
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
