import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const git = args => execFileSync('git', args, { encoding: 'utf8', windowsHide: true }).trim();
const comparisons = [
  { source: 'N07 full accepted product and production browser', sha: '75ba660f80a6794f6ec03eb79bf796012e94879f', paths: ['apps/web/src', 'apps/server/src', 'apps/server/credentials', 'packages', 'scripts', 'package.json', 'pnpm-lock.yaml', 'vite.config.ts', 'vitest.config.ts', 'tsconfig.json'] },
  { source: 'N03 runtime activation/output invalidation and nested loops', sha: '2a2b6175fd575a58cedd814686fb21916b28a64d', paths: ['packages/runtime'] },
  { source: 'N04 network/credential/source/disposal matrix', sha: 'fcd02dd89184210c726dfa196c6e164bff05407c', paths: ['packages/integrations', 'apps/server/credentials'] },
  { source: 'N05 lifecycle/evidence and retry receipts', sha: '9f69c08736d64527b7a02244bcc718f308eda870', paths: ['packages/environments', 'packages/evaluation'] },
  { source: 'N06 browser data/recovery/persistence algorithms', sha: '6d47179aa7c7aad84541bc05f6d03cd3ab3bbb17', paths: ['apps/web/src/workspace', 'apps/web/src/api', 'apps/web/src/credentials'] }
];
for (const comparison of comparisons) {
  comparison.changedPaths = git(['diff', '--name-only', comparison.sha, 'HEAD', '--', ...comparison.paths]).split('\n').filter(Boolean);
  assert.deepEqual(comparison.changedPaths, [], `${comparison.source} evidence needs targeted revalidation`);
}
const browserFiles = readdirSync('dist/web/assets').filter(file => file.endsWith('.js'));
const browserText = browserFiles.map(file => readFileSync(`dist/web/assets/${file}`, 'utf8')).join('\n');
const serverText = readFileSync('dist/server/index.js', 'utf8');
const testMarkers = ['G02_PRIVATE_JUDGE_SENTINEL', 'g02-architecture-only', 'g02.decorate', 'g02-independent-environment', 'createTestIntegrations', 'createTestEvaluationService', 'n05-explicit-fixture-secret', 'n07-explicit-fake'];
for (const marker of testMarkers) { assert.equal(browserText.includes(marker), false, `Browser contains ${marker}`); assert.equal(serverText.includes(marker), false, `Production server contains ${marker}`); }
assert.equal(browserText.includes('连接成功，收到真实完整非空回复。'), false, 'Private N07 judge code in browser');
const productChanges = git(['diff', '--name-only', '5fc8727460da4113f979ac3a94964a6b2df15d5e', 'HEAD', '--', 'apps', 'packages', 'scripts', 'package.json', 'pnpm-lock.yaml', '*config*']);
assert.equal(productChanges, '', 'G02 may not modify product or shared configuration');
const directory = 'docs/work-products/v0.1-local-first-three/G02'; mkdirSync(directory, { recursive: true });
const result = { candidate: git(['rev-parse', 'HEAD']), checkedAt: new Date().toISOString(), comparisons, productionBundle: { browserFiles, testMarkersChecked: testMarkers, privateJudgeInBrowser: false, testCodeInBrowserOrServer: false }, productChanges: [], caveat: 'N06 UI shell changed in N07; exact store/API/credentials algorithms are reused, latest shell behavior uses N07 accepted browser evidence. This does not verify native human permission prompts.' };
writeFileSync(`${directory}/boundaries.json`, `${JSON.stringify(result, null, 2)}\n`);
process.stdout.write('G02 boundaries and unchanged evidence inputs passed.\n');
