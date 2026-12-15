import { expect, it } from 'vitest';
import { RunReportSchema, SessionArchiveSchema, sessionControlLimits } from '@agent-learning/contracts';
import type { SessionArchive, SessionConfigurationSnapshot } from '@agent-learning/contracts';
import { fixtureProgram, fixtureRunReport, fixtureSolution, fixtureTime } from '../../../packages/contracts/fixtures';
import { compactSessionArchive, configurationFingerprint, expandArchiveEvidence } from '../../../packages/authoring/src';
import { stableJson } from '../../../packages/capabilities/src/schema';
import { asContent, createEvidenceRecorder } from '../src/local-backend/session-evidence';

/** 三次运行、同一份配置，信封由本地后端的记录器写。 */
async function recordedArchive() {
  const recorder = createEvidenceRecorder('test');
  const configuration: SessionConfigurationSnapshot = { schemaVersion: '1.0.0', levelId: 'session-control', levelVersion: '1.0.0', solution: fixtureSolution, program: fixtureProgram, limits: sessionControlLimits() };
  const fingerprint = await configurationFingerprint(configuration), scope = { workspaceId: 'workspace', agentSessionId: 'session', levelId: 'session-control', topic: 'arithmetic' as const };
  const reports = ['run-a', 'run-b', 'run-c'].map(runId => RunReportSchema.parse({ ...fixtureRunReport, runId }));
  const evidence = [];
  for (const [index, report] of reports.entries()) evidence.push(await recorder.issue({ workspaceId: 'workspace', agentSessionId: 'session', runChainId: 'chain', runId: report.runId, runLeaseFence: index + 1, configurationFingerprint: fingerprint }, configuration, 'report', asContent({ report, configuration, session: scope })));
  const archive: SessionArchive = SessionArchiveSchema.parse({ schemaVersion: '1.0.0', session: { schemaVersion: '1.0.0', ...scope, name: 'A', revision: 0, createdAt: fixtureTime, updatedAt: fixtureTime }, history: { workspaceId: 'workspace', agentSessionId: 'session', revision: 0, groups: [], messages: [], unverifiableGroupIds: [] }, inputs: [], consumptions: [], evidence, reports });
  return { recorder, archive, fingerprint };
}

it('verifies the compact form exactly like the full form and always restores compact', async () => {
  const { recorder, archive, fingerprint } = await recordedArchive(), compact = compactSessionArchive(archive);
  expect(compact.configurations?.map(entry => entry.configurationFingerprint)).toEqual([fingerprint]);
  expect(compact.evidence.every(item => item.envelope.payload.program === undefined && !('configuration' in item.content))).toBe(true);
  expect(JSON.stringify(compact).length * 2).toBeLessThan(JSON.stringify(archive).length);
  expect(stableJson(expandArchiveEvidence(compact))).toBe(stableJson(archive.evidence));
  const full = await recorder.verify(archive), small = await recorder.verify(SessionArchiveSchema.parse(compact));
  expect(full.verifiedEnvelopeIds).toHaveLength(3); expect(full.unverifiableEnvelopeIds).toEqual([]);
  expect(small.verifiedEnvelopeIds).toEqual(full.verifiedEnvelopeIds);
  // An archive written before the compact format restores to the same compact archive.
  expect(stableJson(small.archive)).toBe(stableJson(full.archive)); expect(full.archive.configurations).toHaveLength(1);
  // Mixed: one older full item next to compact ones.
  const mixed = SessionArchiveSchema.parse({ ...compact, evidence: [archive.evidence[0], ...compact.evidence.slice(1)] });
  expect((await recorder.verify(mixed)).verifiedEnvelopeIds).toHaveLength(3);
});

it('a changed shared configuration invalidates every item that names it', async () => {
  const { recorder, archive } = await recordedArchive(), tampered = structuredClone(compactSessionArchive(archive));
  tampered.configurations![0]!.configuration.limits.maxModelCalls += 1;
  const result = await recorder.verify(SessionArchiveSchema.parse(tampered));
  expect(result.verifiedEnvelopeIds).toEqual([]); expect(result.unverifiableEnvelopeIds).toHaveLength(3);
});
