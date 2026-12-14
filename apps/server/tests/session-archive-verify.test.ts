import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { RunReportSchema, SessionArchiveSchema, sessionControlLimits } from '@agent-learning/contracts';
import type { SessionArchive, SessionConfigurationSnapshot } from '@agent-learning/contracts';
import { fixtureProgram, fixtureRunReport, fixtureSolution, fixtureTime } from '../../../packages/contracts/fixtures';
import { compactSessionArchive, configurationFingerprint, expandArchiveEvidence } from '../../../packages/authoring/src';
import { stableJson } from '../../../packages/capabilities/src/schema';
import { asContent, createArchiveAuthenticator } from '../src/agent-sessions/authentication';

const directories: string[] = [];
afterEach(async () => { for (const directory of directories.splice(0)) await rm(directory, { recursive: true, force: true }); });

/** Three runs signed with one real local key and one configuration, as the server issues them. */
async function signedArchive() {
  const directory = await mkdtemp(join(tmpdir(), 'archive-verify-')); directories.push(directory);
  const authenticator = await createArchiveAuthenticator(directory, 'test');
  const configuration: SessionConfigurationSnapshot = { schemaVersion: '1.0.0', levelId: 'session-control', levelVersion: '1.0.0', solution: fixtureSolution, program: fixtureProgram, limits: sessionControlLimits() };
  const fingerprint = await configurationFingerprint(configuration), scope = { workspaceId: 'workspace', agentSessionId: 'session', levelId: 'session-control', topic: 'arithmetic' as const };
  const reports = ['run-a', 'run-b', 'run-c'].map(runId => RunReportSchema.parse({ ...fixtureRunReport, runId }));
  const evidence = [];
  for (const [index, report] of reports.entries()) evidence.push(await authenticator.issue({ workspaceId: 'workspace', agentSessionId: 'session', runChainId: 'chain', runId: report.runId, runLeaseFence: index + 1, configurationFingerprint: fingerprint }, configuration, 'report', asContent({ report, configuration, session: scope })));
  const archive: SessionArchive = SessionArchiveSchema.parse({ schemaVersion: '1.0.0', session: { schemaVersion: '1.0.0', ...scope, name: 'A', revision: 0, createdAt: fixtureTime, updatedAt: fixtureTime }, history: { workspaceId: 'workspace', agentSessionId: 'session', revision: 0, groups: [], messages: [], unverifiableGroupIds: [] }, inputs: [], consumptions: [], evidence, reports });
  return { authenticator, archive, fingerprint };
}

it('verifies the compact form exactly like the full signed form and always restores compact', async () => {
  const { authenticator, archive, fingerprint } = await signedArchive(), compact = compactSessionArchive(archive);
  expect(compact.configurations?.map(entry => entry.configurationFingerprint)).toEqual([fingerprint]);
  expect(compact.evidence.every(item => item.envelope.payload.program === undefined && !('configuration' in item.content))).toBe(true);
  expect(JSON.stringify(compact).length * 2).toBeLessThan(JSON.stringify(archive).length);
  expect(stableJson(expandArchiveEvidence(compact))).toBe(stableJson(archive.evidence));
  const full = await authenticator.verify(archive), small = await authenticator.verify(SessionArchiveSchema.parse(compact));
  expect(full.verifiedEnvelopeIds).toHaveLength(3); expect(full.unverifiableEnvelopeIds).toEqual([]);
  expect(small.verifiedEnvelopeIds).toEqual(full.verifiedEnvelopeIds);
  // An archive written before the compact format restores to the same compact archive.
  expect(stableJson(small.archive)).toBe(stableJson(full.archive)); expect(full.archive.configurations).toHaveLength(1);
  // Mixed: one older full item next to compact ones.
  const mixed = SessionArchiveSchema.parse({ ...compact, evidence: [archive.evidence[0], ...compact.evidence.slice(1)] });
  expect((await authenticator.verify(mixed)).verifiedEnvelopeIds).toHaveLength(3);
});

it('a changed shared configuration invalidates every item that names it', async () => {
  const { authenticator, archive } = await signedArchive(), tampered = structuredClone(compactSessionArchive(archive));
  tampered.configurations![0]!.configuration.limits.maxModelCalls += 1;
  const result = await authenticator.verify(SessionArchiveSchema.parse(tampered));
  expect(result.verifiedEnvelopeIds).toEqual([]); expect(result.unverifiableEnvelopeIds).toHaveLength(3);
});
