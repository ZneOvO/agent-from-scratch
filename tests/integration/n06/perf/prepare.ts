import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { SubmissionSnapshotSchema, SessionSubmissionResponseSchema } from '../../../../packages/contracts/src';
const root = resolve('docs/work-products/real-player-remediation-2026-10-11');
const out = resolve(process.env.N06_PERF_ROOT ?? resolve(root, 'n06/perf')); mkdirSync(out, { recursive: true });
const read = (path: string) => JSON.parse(gunzipSync(readFileSync(resolve(root, path))).toString());
const profile = read('n01/browser/baseline-ab-passed-storage.json.gz');
const representative = profile.origins[0].indexedDB.find((db: { name: string }) => db.name === 'agent-learning-workspace').stores.find((s: { name: string }) => s.name === 'sessionSubmissions').records[0].value;
const largerProfile = read('n02/browser/repair-02-suffix/final-storage.json.gz');
const larger = largerProfile.origins[0].indexedDB.find((db: { name: string }) => db.name === 'agent-learning-workspace').stores.find((s: { name: string }) => s.name === 'sessionSubmissions').records.map((row: { value: unknown }) => row.value).sort((a: unknown, b: unknown) => JSON.stringify(a).length - JSON.stringify(b).length)[0];
const small = structuredClone(representative);
for (const topic of ['arithmetic', 'conditionals']) { small.snapshot[topic].evidence = []; small.snapshot[topic].history.groups = []; small.snapshot[topic].history.messages = []; }
small.evaluationReport.snapshot.sessionSubmission = small.snapshot;
const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const results = [];
for (const [name, value, source] of [['small', small, 'Synthetic reduced view only; evidence and history arrays removed, never a valid authenticated pass'], ['representative', representative, 'n01/browser/baseline-ab-passed-storage.json.gz sessionSubmissions[0]; full response retained'], ['larger', larger, 'n02/browser/repair-02-suffix/final-storage.json.gz first (smallest) complete sessionSubmissions record; full response retained']] as const) {
  SubmissionSnapshotSchema.parse(value.snapshot); SessionSubmissionResponseSchema.parse(value);
  const raw = JSON.stringify(value), snapshotRaw = JSON.stringify(value.snapshot);
  const runs = new Set<string>(), envelopes = new Set<string>();
  const visit = (item: unknown): void => { if (!item || typeof item !== 'object') return; for (const [key, child] of Object.entries(item)) { if (key === 'runId' && typeof child === 'string') runs.add(child); if (key === 'envelopeId' && typeof child === 'string') envelopes.add(child); if (typeof child === 'object') visit(child); } }; visit(value.snapshot);
  writeFileSync(resolve(out, `${name}.json.gz`), gzipSync(raw));
  results.push({ name, source, schemaValid: true, sourceOrigin: 'test', bytes: Buffer.byteLength(raw), snapshotBytes: Buffer.byteLength(snapshotRaw), sha256: hash(raw), snapshotSha256: hash(snapshotRaw), fingerprint: value.snapshot.configurationFingerprint, actualRunIds: [...runs], distinctRuns: runs.size, distinctEnvelopes: envelopes.size, historyGroups: ['arithmetic', 'conditionals'].map(topic => value.snapshot[topic].history.groups.length) });
}
const a = results[1]!, b = results[2]!; if (b.bytes < 2 * a.bytes || b.distinctRuns <= a.distinctRuns || b.distinctEnvelopes <= a.distinctEnvelopes) throw Error('Larger sample insufficient');
writeFileSync(resolve(out, 'samples.json'), JSON.stringify({ createdAt: new Date().toISOString(), ratio: b.bytes / a.bytes, samplePreparationOutsideInteractionTiming: true, originalsUnmodified: true, samples: results }, null, 2)); console.log(JSON.stringify(results));
