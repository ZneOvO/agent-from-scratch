import { expect, it } from 'vitest';
import { SessionArchiveSchema, sessionControlLimits } from '@agent-learning/contracts';
import type { SessionArchive, SessionConfigurationSnapshot } from '@agent-learning/contracts';
import { fixtureProgram, fixtureSolution, fixtureTime } from '../../contracts/fixtures';
import { appendArchiveEvidence, compactSessionArchive, evidenceConfiguration, expandArchiveEvidence, sameEvidenceEnvelope } from '../src';
import { stableJson } from '../../capabilities/src/schema';

const fingerprint = 'c'.repeat(64), configuration: SessionConfigurationSnapshot = { schemaVersion: '1.0.0', levelId: 'session-control', levelVersion: '1.0.0', solution: fixtureSolution, program: fixtureProgram, limits: sessionControlLimits() };
const identity = { workspaceId: 'workspace', agentSessionId: 'session', runChainId: 'chain', runId: 'run', runLeaseFence: 1, configurationFingerprint: fingerprint };
const item = (index: number, config: SessionConfigurationSnapshot = configuration, signedLimits = config.limits) => ({
  envelope: { algorithm: 'HMAC-SHA256' as const, keyId: 'key', authenticationTag: String(index).repeat(64).slice(0, 64), payload: { ...identity, schemaVersion: '1.0.0' as const, envelopeId: `envelope-${index}`, kind: 'report' as const, origin: 'test' as const, messageGroupId: null, callId: null, contentDigest: 'd'.repeat(64), requestGroupIds: [], parentEnvelopeIds: [], program: config.program, bindings: config.solution.bindings, limits: signedLimits, issuedAt: fixtureTime } },
  content: { note: `item ${index}`, configuration: structuredClone(config) as never },
});
const archive = (evidence: unknown[]): SessionArchive => SessionArchiveSchema.parse({ schemaVersion: '1.0.0', session: { schemaVersion: '1.0.0', workspaceId: 'workspace', agentSessionId: 'session', levelId: 'session-control', name: 'A', topic: 'arithmetic', revision: 0, createdAt: fixtureTime, updatedAt: fixtureTime }, history: { workspaceId: 'workspace', agentSessionId: 'session', revision: 0, groups: [], messages: [], unverifiableGroupIds: [] }, inputs: [], consumptions: [], evidence, reports: [] });

it('lists each configuration once and expands back to the same signed items', () => {
  const full = archive([item(1), item(2), item(3)]), compact = compactSessionArchive(full);
  expect(compact.configurations).toEqual([{ configurationFingerprint: fingerprint, configuration }]);
  expect(SessionArchiveSchema.parse(compact)).toEqual(compact);
  expect(stableJson(expandArchiveEvidence(compact))).toBe(stableJson(full.evidence));
  expect(evidenceConfiguration(compact, compact.evidence[0]!)).toEqual(configuration);
  expect(sameEvidenceEnvelope(full.evidence[0]!.envelope, compact.evidence[0]!.envelope)).toBe(true);
  expect(sameEvidenceEnvelope(full.evidence[0]!.envelope, compact.evidence[1]!.envelope)).toBe(false);
});

it('keeps an item in full form when its copies disagree or its fingerprint already names another configuration', () => {
  const other = { ...configuration, levelVersion: '1.0.1' };
  const mismatched = item(2, configuration, { ...configuration.limits, maxModelCalls: configuration.limits.maxModelCalls + 1 });
  const compact = compactSessionArchive(archive([item(1), mismatched, item(3, other)]));
  expect(compact.evidence.map(entry => entry.envelope.payload.program === undefined)).toEqual([true, false, false]);
  expect(stableJson(expandArchiveEvidence(compact))).toBe(stableJson([item(1), mismatched, item(3, other)]));
});

it('appends in place and rejects compact items without exactly one archived configuration', () => {
  const live = compactSessionArchive(archive([item(1)])); appendArchiveEvidence(live, [item(2)]);
  expect(live.configurations).toHaveLength(1); expect(live.evidence[1]!.envelope.payload.program).toBeUndefined();
  const { configurations: _configurations, ...missing } = live;
  expect(SessionArchiveSchema.safeParse(missing).success).toBe(false);
  const partial = structuredClone(live); partial.evidence[0]!.envelope.payload.limits = configuration.limits;
  expect(SessionArchiveSchema.safeParse(partial).success).toBe(false);
  const leftover = structuredClone(live); leftover.evidence[0]!.content.configuration = {};
  expect(SessionArchiveSchema.safeParse(leftover).success).toBe(false);
});
