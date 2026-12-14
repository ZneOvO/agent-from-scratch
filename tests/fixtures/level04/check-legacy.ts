import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { openDB, deleteDB } from 'idb';
import { CompletionSnapshotSchema } from '@agent-learning/contracts';
import { IndexedWorkspace, STORAGE_TABLES } from '../../../apps/web/src/workspace/store';
import { createCapabilityRegistry } from '../../../packages/capabilities/src';
import { buildLoopLevel } from '../../../packages/levels/src';

const path = 'docs/work-products/v0.1-local-first-three/R01/corrected-real-path.json';
const state: Record<string, Record<string, unknown>[]> = JSON.parse(readFileSync(path, 'utf8')).finalState;
const name = 'level04-g01-actual-legacy';
await deleteDB(name);
const keys: Record<string, string> = { drafts: 'draftId', draftConflicts: 'conflictId', legacyDrafts: 'draftId', completionSnapshots: 'snapshotId', progress: 'levelId', conversationRevisions: 'revisionId', conversationHeads: 'draftId', teachingVisits: 'visitId', runs: 'runId', events: 'runId', reportSummaries: 'runId', evaluationViews: 'evaluationId', credentialFileHandles: 'id' };
const db = await openDB(name, 1, { upgrade(db) {
  for (const table of STORAGE_TABLES.filter(t => t !== 'loopAttempts')) {
    const store = db.createObjectStore(table, { keyPath: keys[table]! });
    if (table === 'drafts') store.createIndex('level', ['levelId', 'levelVersion']);
    if (table === 'completionSnapshots') store.createIndex('evaluation', 'evaluationId', { unique: true });
  }
} });
for (const [table, rows] of Object.entries(state)) for (const row of rows) await db.put(table, row);
db.close();
const workspace = new IndexedWorkspace(name);
const upgraded = await workspace.db;
assert.equal(upgraded.version, 2);
const preserved = [];
for (const [table, rows] of Object.entries(state)) {
  // The raw read verifies every historical row, not merely the schema-selected subset.
  const current = await upgraded.getAll(table as typeof STORAGE_TABLES[number]);
  const sort = (values: unknown[]) => values.map(v => JSON.stringify(v)).sort();
  assert.deepEqual(sort(current), sort(rows));
  preserved.push({ table, rows: rows.length, sha256: createHash('sha256').update(JSON.stringify(sort(rows))).digest('hex') });
}
const snapshots = (await workspace.snapshots()).map(s => CompletionSnapshotSchema.parse(s));
assert.equal(snapshots.length, 3);
const registry = createCapabilityRegistry(), capabilities = new Set<string>();
for (const snapshot of snapshots) for (const dependency of snapshot.evaluationSnapshot.dependencies.filter(d => d.kind === 'capability')) {
  assert.deepEqual(registry.getDefinition(dependency.id, dependency.version), dependency.content);
  capabilities.add(`${dependency.id}@${dependency.version}`);
}
const fourth = await workspace.openDraft(buildLoopLevel, snapshots);
const source = snapshots.find(s => s.levelId === 'call-tools')!;
assert.equal(fourth.baseSnapshotId, source.snapshotId);
assert.deepEqual(fourth.solution.bindings, source.evaluationSnapshot.solution.bindings);
const conversation = await workspace.conversation(fourth.draftId);
assert.equal(conversation?.history.length ?? 0, 0);
assert.deepEqual(await workspace.snapshots(), snapshots);
writeFileSync('docs/work-products/level-04-build-loop/g01/legacy-regression.json', JSON.stringify({ source: path, databaseVersionBefore: 1, databaseVersionAfter: 2, preserved, historicalSnapshotIds: snapshots.map(s => s.snapshotId), historicalCapabilitiesByteEquivalent: [...capabilities], fourthBaseSnapshotId: fourth.baseSnapshotId, inheritedBindingsExact: true, fourthHistoryEmpty: true, historicalSnapshotsUnchanged: true, modelCalls: 0 }, null, 2));
await workspace.close(); await deleteDB(name);
console.log('All actual historical rows and dependency definitions preserved through v1 to v2 migration.');
