import { chromium, expect } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { uiSourceCommit } from './content-data.mjs';
const out = 'scripts/tutorials/source-captures/v4';
const evidence = process.env.TUTORIAL_EVIDENCE_DIR;
if (!evidence) throw Error('Set TUTORIAL_EVIDENCE_DIR before capturing final renderer cards.');
// The cards are styled by the editor sources and the design tokens; all of them must match the frozen commit.
if (execFileSync('git', ['diff', uiSourceCommit, '--', 'apps/web/src/editor', 'apps/web/src/style.css', 'apps/web/src/styles', 'apps/web/src/workshop-tokens.css'], { encoding: 'utf8' }).trim()) throw Error('Frozen renderer source differs.');
await mkdir(out, { recursive: true });
// Set TUTORIAL_BROWSER_CHANNEL (for example msedge) to use an installed browser instead of Playwright's own.
const browser = await chromium.launch({ headless: true, ...(process.env.TUTORIAL_BROWSER_CHANNEL ? { channel: process.env.TUTORIAL_BROWSER_CHANNEL } : {}) });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const external = [], errors = [], results = [];
await page.route('**/*', route => { if (new URL(route.request().url()).hostname !== '127.0.0.1') { external.push(route.request().url()); return route.abort(); } return route.continue(); });
page.on('pageerror', error => errors.push(error.message));
try {
  await page.goto(`${process.env.TUTORIAL_BASE_URL ?? 'http://127.0.0.1:5295'}/src/editor/session/harness/index.html`);
  await page.getByRole('checkbox', { name: '只读', exact: true }).check();
  const solution = JSON.parse(await page.getByTestId('solution').textContent());
  for (const kind of ['session.save', 'session.load', 'session.takeSupplements', 'session.nextTask']) {
    const node = solution.agents[0].flow.nodes.find(n => n.kind === kind);
    const card = page.locator(`.loop-node[data-node-id="${node.id}"]`);
    await expect(card).toBeVisible();
    await card.scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);
    const file = `${out}/${kind}.png`, geometry = await card.boundingBox();
    await card.screenshot({ path: file, animations: 'disabled' });
    results.push({ kind, nodeId: node.id, file, geometry, pixelScale: 2, sha256: createHash('sha256').update(await readFile(file)).digest('hex'), text: await card.innerText() });
  }
  expect(external).toEqual([]); expect(errors).toEqual([]);
  await writeFile(`${out}/manifest.json`, JSON.stringify({ uiSourceCommit, surface: 'Actual SessionKernelEditor / LoopEditor, existing isolated session harness, read-only complete cards; no DOM/style replacements.', script: 'scripts/tutorials/capture-session-cards.mjs', realModelRequests: 0, realWebToolRequests: 0, external, errors, results }, null, 2) + '\n');
  await writeFile(`${evidence}/session-card-capture.json`, await readFile(`${out}/manifest.json`));
  console.log(JSON.stringify(results.map(({ kind, geometry }) => ({ kind, geometry }))));
} finally { await browser.close(); }
