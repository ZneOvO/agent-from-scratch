/* global indexedDB, document */
import { createNative, assert, expect, workspaceId } from './common.mjs';
import { readTutorial } from '../canvas-onboarding-gate/read-tutorial.mjs';

const s = await createNative(process.argv[2], 'persistence');
const lastPassed = level => s.get(`/api/v1/canvas/levels/${level}/last-passed`);
const evidence = runId => s.get(`/api/v1/runs/${encodeURIComponent(runId)}/evidence`);
const reading = () => s.readStore('agent-learning-tutorial-progress-v1', 'progress');

try {
  await s.launch();
  await s.trackFixtureCounts();
  assert.deepEqual(s.fixtureGeneration.baseline, { fixture: { model: 0, tool: 0 }, external: { model: 0, webpage: 0 } });
  const baseline = await s.get('/fixture-baseline'), old = {}, oldRuns = {};
  assert.equal(baseline.origin, 'test');
  assert.equal(baseline.workspaceId, workspaceId);
  assert.equal(baseline.snapshots.length, 9, 'original nine evaluated cases are the fixture precondition');
  for (const level of Object.keys(baseline.drafts)) {
    old[level] = await lastPassed(level);
    assert(old[level].completion?.method?.methodHash);
    assert(old[level].execution?.solution);
  }
  // LastPassed.execution is compiled solution/program/sourceMap, never a Run.
  // Freeze the actual evidence route, including grade, receipt and complete I/O.
  for (const snapshot of baseline.snapshots) {
    const runId = snapshot.run.run.runId;
    assert(runId && !oldRuns[runId], 'fixture Run IDs must be nonempty and unique');
    const actual = await evidence(runId);
    assert.deepEqual(actual, snapshot.run);
    assert.equal(actual.run.origin, 'test');
    assert.equal(actual.run.persistence, 'durable');
    assert.equal(actual.run.evaluation?.outcome, 'success');
    assert.deepEqual(actual.run.evaluation, snapshot.result.judgment);
    assert(actual.run.report && actual.run.receipt && actual.evidence);
    oldRuns[runId] = actual;
  }
  await s.json('baseline-old-run-evidence.json', { completions: old, runs: oldRuns });
  async function unchanged(phase) {
    for (const [level, completion] of Object.entries(old)) assert.deepEqual(await lastPassed(level), completion, `${phase}: completion ${level}`);
    for (const [runId, snapshot] of Object.entries(oldRuns)) assert.deepEqual(await evidence(runId), snapshot, `${phase}: immutable Run/grade/receipt/evidence ${runId}`);
    await s.assertFixtureCounts(phase);
  }

  // Explicit legacy-draft input only. Reading completion is produced by the UI.
  await s.page.evaluate(({ baseline, workspaceId }) => new Promise((resolve, reject) => {
    const request = indexedDB.open('agent-learning-workbench-v2');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result, tx = db.transaction('drafts', 'readwrite');
      for (const [id, draft] of Object.entries(baseline.drafts)) tx.objectStore('drafts').put(draft, `${workspaceId}/${id}`);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  }), { baseline, workspaceId });
  await s.page.reload();
  await s.step('nine original graded Runs and legacy drafts survive actual current-revision reading', async () => {
    for (const level of Object.keys(baseline.drafts)) {
      await s.selectLevel(level);
      await expect(s.page.locator('.tutorial-entry')).toHaveAttribute('data-required', 'true');
      await expect(s.page.locator('.tutorial-player')).toBeVisible();
      assert.deepEqual((await s.draft(level)).graph, baseline.drafts[level].graph);
      await readTutorial(s.page, level);
      assert.deepEqual((await s.draft(level)).graph, baseline.drafts[level].graph);
      await unchanged(`after-reading-${level}`);
    }
    await s.capture('old-draft-and-run-after-reading');
    return { cases: baseline.snapshots.length, runIds: Object.keys(oldRuns), levels: Object.keys(old), draftAndCompletionUnchanged: true };
  });
  await s.step('explicit clear/restore and native restart preserve reading and all old Run snapshots', async () => {
    await s.selectLevel('connect-model');
    const prior = old['connect-model'], priorReading = await reading();
    await s.button('重新搭建 · 清空图').click();
    await expect(s.page.locator('[data-node-id]')).toHaveCount(0);
    await expect(s.page.locator('.tutorial-player')).not.toBeVisible();
    await unchanged('after-clear');
    await s.button('恢复最后通过版').click();
    await expect(s.page.locator('[data-node-id]')).toHaveCount(baseline.drafts['connect-model'].graph.nodes.length);
    await expect(s.page.locator('.workbench-progress small')).toHaveText('已保存');
    assert.deepEqual((await s.draft('connect-model')).graph, prior.completion.method.canonicalSolution, 'explicit restore uses the frozen passed canonical graph');
    assert.deepEqual(await reading(), priorReading);
    await unchanged('after-restore');
    await s.close();
    await s.launch(); // common freezes a fresh zero-call baseline for this service generation.
    assert.deepEqual(s.fixtureGeneration.baseline, { fixture: { model: 0, tool: 0 }, external: { model: 0, webpage: 0 } });
    await expect(s.page.locator('.tutorial-player')).not.toBeVisible();
    await expect(s.page.locator('.tutorial-entry')).toHaveAttribute('data-required', 'false');
    assert.deepEqual(await reading(), priorReading);
    assert.deepEqual((await s.draft('connect-model')).graph, prior.completion.method.canonicalSolution, 'explicit restore uses the frozen passed canonical graph');
    await unchanged('after-native-restart');
    await s.capture('restart-reading-and-old-runs-preserved');
    return { methodHash: prior.completion.method.methodHash, runIds: Object.keys(oldRuns), readingUnchanged: true };
  });
  await unchanged('final');
  const finalCounts = await s.get('/fixture-counts');
  assert.deepEqual(s.errors, []);
  assert.deepEqual(s.external, []);
  await s.close();
  assert.deepEqual(s.errors, []);
  assert.deepEqual(s.external, []);
  await s.json('result.json', {
    status: 'pass', actualNative: true, steps: s.actions, before: old, oldRunIds: Object.keys(oldRuns), finalCounts,
    fixtureGenerations: s.fixtureGenerations, errors: s.errors, external: s.external,
    revisionBoundary: 'Fresh unread revision-2 UI with genuine legacy business fixtures; revision-1 migration semantics reuse accepted n04 tests. No reading rows fabricated.',
  });
} catch (error) {
  await s.capture('failure').catch(() => {});
  await s.json('fatal.json', { error: String(error), stack: error.stack, body: await s.evaluate(() => document.body?.innerText).catch(() => null) });
  throw error;
} finally { await s.cleanup(); }
