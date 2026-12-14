import 'fake-indexeddb/auto';
import { afterEach, expect, it } from 'vitest';
import * as C from '@agent-learning/contracts';
import { expandArchiveEvidence, sessionContentDigest } from '../../../packages/authoring/src';
import { stableJson } from '../../../packages/capabilities/src/schema';
import { fixtureProgram, fixtureSolution } from '../../../packages/contracts/fixtures';
import { IndexedWorkspace } from '../src/workspace/store';
import { configurationBlobKey, IndexedSessionStore } from '../src/workspace/session-store';
import { bundleFor, consumptionFor, fingerprint, makeConnection, makeInput, makeSession } from './session-protocol-fixture';

const workspaces: IndexedWorkspace[] = [];
afterEach(async () => { await Promise.all(workspaces.splice(0).map(w => w.close())); });
const configuration: C.SessionConfigurationSnapshot = { schemaVersion: '1.0.0', levelId: 'session-control', levelVersion: '1.0.0', solution: fixtureSolution, program: fixtureProgram, limits: C.sessionControlLimits() };

/** Two evidence items signed over the same configuration, the way the server issues them. */
async function setup() {
  const w = new IndexedWorkspace(crypto.randomUUID()); workspaces.push(w);
  const store = new IndexedSessionStore(w), session = makeSession(), connection = makeConnection(session), input = makeInput(session);
  const base = await bundleFor(connection, await consumptionFor(connection, input));
  const evidence = await Promise.all([0, 1].map(async index => {
    const item = base.evidence[0]!, content = C.NonSensitiveObjectSchema.parse({ ...item.content, fullText: `source ${index}`, configuration });
    return { content, envelope: { ...item.envelope, payload: { ...item.envelope.payload, envelopeId: `envelope-${index}`, contentDigest: await sessionContentDigest(content), program: configuration.program, bindings: configuration.solution.bindings, limits: configuration.limits } } };
  }));
  const bundle = { ...base, evidence, archiveDigest: await sessionContentDigest({ checkpoint: base.checkpoint, evidence }) };
  await store.create(session); await store.persistInput(input);
  return { w, store, bundle };
}

it('stores each configuration once and reads back a compact archive that expands to the signed items', async () => {
  const { w, store, bundle } = await setup(); await store.persistBundle(bundle);
  const db = await w.db;
  for (const item of bundle.evidence) {
    expect((await db.get('sessionEvidence', item.envelope.payload.envelopeId))!.payload.program).toBeUndefined();
    expect((await db.get('sessionBlobs', item.envelope.payload.contentDigest))!.content).not.toHaveProperty('configuration');
  }
  expect((await db.get('sessionBlobs', configurationBlobKey(fingerprint)))!.content).toEqual(configuration);
  const archive = await store.read('workspace-a', 'session-a');
  expect(archive.configurations).toEqual([{ configurationFingerprint: fingerprint, configuration }]);
  expect(stableJson(expandArchiveEvidence(archive))).toBe(stableJson(bundle.evidence));
});

it('reads rows written before the compact format and rewrites them compact on recovery', async () => {
  const { w, store, bundle } = await setup(); await store.persistBundle(bundle);
  const db = await w.db;
  for (const item of bundle.evidence) { await db.put('sessionEvidence', item.envelope); await db.put('sessionBlobs', { digest: item.envelope.payload.contentDigest, content: item.content }); }
  await db.delete('sessionBlobs', configurationBlobKey(fingerprint));
  const archive = await store.read('workspace-a', 'session-a');
  expect(archive.configurations).toHaveLength(1); expect(archive.evidence.every(item => item.envelope.payload.program === undefined)).toBe(true);
  // A recovered compact archive meets older full rows: same envelopes, no conflict.
  await store.reconcileRecovery(archive);
  expect((await db.get('sessionEvidence', 'envelope-0'))!.payload.program).toBeUndefined();
  expect(await db.get('sessionBlobs', configurationBlobKey(fingerprint))).toBeTruthy();
  expect(stableJson(expandArchiveEvidence(await store.read('workspace-a', 'session-a')))).toBe(stableJson(bundle.evidence));
});

it('never re-points stored items: a different configuration under a stored fingerprint stays in full form', async () => {
  const { w, store, bundle } = await setup(), db = await w.db;
  const other = { ...configuration, limits: { ...configuration.limits, maxModelCalls: configuration.limits.maxModelCalls + 1 } };
  await db.put('sessionBlobs', { digest: configurationBlobKey(fingerprint), content: other });
  await store.persistBundle(bundle);
  expect((await db.get('sessionEvidence', 'envelope-0'))!.payload.program).toBeDefined();
  expect((await db.get('sessionBlobs', configurationBlobKey(fingerprint)))!.content).toEqual(other);
  expect(stableJson(expandArchiveEvidence(await store.read('workspace-a', 'session-a')))).toBe(stableJson(bundle.evidence));
});

it('reclaims a configuration blob with the last session that uses it', async () => {
  const { w, store, bundle } = await setup(); await store.persistBundle(bundle);
  const session = await store.read('workspace-a', 'session-a');
  await store.delete('workspace-a', 'session-a', session.session.revision);
  expect(await (await w.db).get('sessionBlobs', configurationBlobKey(fingerprint))).toBeUndefined();
});
