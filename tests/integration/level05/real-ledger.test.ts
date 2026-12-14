import { mkdtempSync, readFileSync, writeFileSync, existsSync, unlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { describe, it, expect } from 'vitest';
import { ModelBindingSchema, ModelRequestSchema } from '@agent-learning/contracts';
import { openRealLedger } from '../../fixtures/level05/real-ledger';
import type { ReviewedPreDispatchRecovery } from '../../fixtures/level05/real-ledger';

const path = () => join(mkdtempSync(join(tmpdir(), 'level05-budget-test-')), 'ledger.jsonl');
const authorization = { sourceApproved: true, candidate: 'deterministic-ledger-unit-only' };
const binding = ModelBindingSchema.parse({ bindingId: 'model', kind: 'model', endpoint: 'https://api.deepseek.com', model: 'deepseek-v4-flash', options: {} });
const request = ModelRequestSchema.parse({ bindingId: 'model', messages: [{ role: 'user', content: 'deterministic budget check' }], maxOutputTokens: 4096, tools: [], requiredCapabilities: [] });
describe('physical real acceptance budget guard (no transport or credentials)', () => {
  it('allows one proven zero-HTTP preparation recovery with only five remaining shared exception permits', () => {
    const file = path(); let ledger = openRealLedger(file, authorization, true);
    ledger.begin('old-main-r4', 'arithmetic', 4, 'main'); ledger.registerRun('old-main-r4', 'old-main-run'); ledger.validator(binding, request); ledger.validator(binding, request); unlinkSync(file + '.lock');
    ledger = openRealLedger(file, authorization, true, { approvedBy: 'user', additionalRound4AApproved: true, ledgerSha256: createHash('sha256').update(readFileSync(file)).digest('hex'), unresolvedChainId: 'old-main-r4', evidenceSha256: 'a'.repeat(64), oldOwnerPid: 123, oldOwnerExited: true, knownRequests: 1, unknownRequests: 1 });
    ledger.begin('exception-preflight', 'arithmetic', 4, 'exception'); ledger.registerRun('exception-preflight', 'rejected-run'); ledger.validator(binding, request);
    const report = { runId: 'rejected-run', status: 'failed', calls: [{ kind: 'model', callId: 'rejected-call', status: 'rejected' }] }; ledger.reconcile('exception-preflight', [report]); ledger.close();
    const hash = createHash('sha256').update(readFileSync(file)).digest('hex');
    const review: ReviewedPreDispatchRecovery = { approvedBy: 'manager-within-existing-user-authorization', ledgerSha256: hash, chainId: 'exception-preflight', terminalEvidenceSha256: 'b'.repeat(64), traceEvidenceSha256: 'c'.repeat(64), oldOwnerPid: 456, oldOwnerExited: true, report, trace: { runId: 'rejected-run', cursor: 3, gaps: [], events: [{ seq: 1, type: 'run.status', payload: { status: 'queued' } }, { seq: 2, type: 'call.recorded', payload: { callId: 'rejected-call', status: 'rejected' } }, { seq: 3, type: 'run.completed', payload: { status: 'failed' } }] } };
    for (const mutate of [(p: ReviewedPreDispatchRecovery) => { p.ledgerSha256 = '0'.repeat(64); }, (p: ReviewedPreDispatchRecovery) => { p.trace.events[1]!.payload.status = 'sent'; }, (p: ReviewedPreDispatchRecovery) => { p.trace.gaps = [{}]; }]) {
      const bad = structuredClone(review); mutate(bad); expect(() => openRealLedger(file, authorization, true, undefined, bad)).toThrow(/Pre-dispatch/); expect(createHash('sha256').update(readFileSync(file)).digest('hex')).toBe(hash); unlinkSync(file + '.lock');
    }
    ledger = openRealLedger(file, authorization, true, undefined, review); expect(ledger.count()).toBe(3); ledger.begin('exception-continuation', 'arithmetic', 4, 'exception'); ledger.registerRun('exception-continuation', 'continuation-run');
    for (let i = 0; i < 5; i++) ledger.validator(binding, request);
    expect(() => ledger.validator(binding, request)).toThrow(/Shared/); expect(() => ledger.registerRun('exception-continuation', 'third-exception-run')).toThrow(/Run count/);
    ledger.reconcile('exception-continuation', [{ runId: 'continuation-run', status: 'completed', calls: [] }]); expect(() => ledger.begin('another-preflight', 'arithmetic', 4, 'exception')).toThrow(/Only/); ledger.close();
    expect(readFileSync(file, 'utf8').split('\n').filter(line => line.includes('"kind":"permit"') && line.includes('"phase":"exception"'))).toHaveLength(6);
  });
  it('requires an explicit hash-bound exception for one extra R4 A Run and preserves unresolved permits', () => {
    const file = path(); let ledger = openRealLedger(file, authorization, true);
    ledger.begin('failed-r4-a', 'arithmetic', 4, 'main'); ledger.registerRun('failed-r4-a', 'original-run'); ledger.validator(binding, request); ledger.validator(binding, request);
    // Test-only simulation of a separately reviewed stale-lock removal. The writer
    // API itself never unlocks a crashed owner automatically.
    unlinkSync(file + '.lock'); const hash = createHash('sha256').update(readFileSync(file)).digest('hex');
    expect(() => openRealLedger(file, authorization, true, { approvedBy: 'user', additionalRound4AApproved: true, ledgerSha256: '0'.repeat(64), unresolvedChainId: 'failed-r4-a', evidenceSha256: 'a'.repeat(64), oldOwnerPid: 123, oldOwnerExited: true, knownRequests: 1, unknownRequests: 1 })).toThrow(/does not match/);
    expect(createHash('sha256').update(readFileSync(file)).digest('hex')).toBe(hash); unlinkSync(file + '.lock');
    const unapproved = { approvedBy: 'user' as const, additionalRound4AApproved: true as const, ledgerSha256: hash, unresolvedChainId: 'failed-r4-a', evidenceSha256: 'a'.repeat(64), oldOwnerPid: 123, oldOwnerExited: true as const, knownRequests: 1, unknownRequests: 1 }; Reflect.set(unapproved, 'additionalRound4AApproved', false);
    expect(() => openRealLedger(file, authorization, true, unapproved)).toThrow(/does not match/); expect(createHash('sha256').update(readFileSync(file)).digest('hex')).toBe(hash); unlinkSync(file + '.lock');
    ledger = openRealLedger(file, authorization, true, { approvedBy: 'user', additionalRound4AApproved: true, ledgerSha256: hash, unresolvedChainId: 'failed-r4-a', evidenceSha256: 'a'.repeat(64), oldOwnerPid: 123, oldOwnerExited: true, knownRequests: 1, unknownRequests: 1 });
    expect(ledger.count()).toBe(2); expect(() => ledger.begin('replay-main', 'arithmetic', 4, 'main')).toThrow(/replayed/);
    ledger.begin('authorized-extra', 'arithmetic', 4, 'exception'); ledger.registerRun('authorized-extra', 'new-run'); for (let i = 0; i < 6; i++) ledger.validator(binding, request);
    expect(() => ledger.validator(binding, request)).toThrow(/Shared/); expect(() => ledger.registerRun('authorized-extra', 'second-extra-run')).toThrow(/Run count/);
    ledger.reconcile('authorized-extra', [{ runId: 'new-run', status: 'completed', calls: [] }]); expect(ledger.count()).toBe(8); expect(() => ledger.begin('extra-again', 'arithmetic', 4, 'exception')).toThrow(/Only/); ledger.close();
    expect(readFileSync(file, 'utf8')).toContain('"terminalReportAvailable":false');
  });
  it('does not create a ledger without source permission and excludes concurrent writers', () => {
    const file = path(); expect(() => openRealLedger(file, { ...authorization, sourceApproved: false }, true)).toThrow(/pending/); expect(existsSync(file)).toBe(false);
    const ledger = openRealLedger(file, authorization, true); expect(() => openRealLedger(file, authorization, true)).toThrow(); ledger.close();
  });
  it('persists 60 main and 12 repair permits and rejects the 73rd across restarts', () => {
    const file = path(); let ledger = openRealLedger(file, authorization, true);
    for (const topic of ['arithmetic', 'conditionals'] as const) for (const round of [2, 3, 4, 5] as const) {
      const chain = `${topic}-${round}`, runs = Array.from({ length: round === 5 ? 2 : 1 }, (_, index) => `${chain}-run-${index}`);
      ledger.begin(chain, topic, round, 'main'); for (const runId of runs) { ledger.registerRun(chain, runId); for (let i = 0; i < 6; i++) expect(ledger.validator(binding, request).ok).toBe(true); }
      expect(() => ledger.validator(binding, request)).toThrow(/limit|budget/); ledger.reconcile(chain, runs.map(runId => ({ runId, status: 'completed', calls: [] }))); ledger.close(); ledger = openRealLedger(file, authorization, true);
    }
    expect(ledger.count()).toBe(60); ledger.begin('repair', 'arithmetic', 5, 'repair'); for (const runId of ['repair-1', 'repair-2']) { ledger.registerRun('repair', runId); for (let i = 0; i < 6; i++) ledger.validator(binding, request); }
    expect(ledger.count()).toBe(72); expect(() => ledger.validator(binding, request)).toThrow(/72-request/); ledger.reconcile('repair', ['repair-1', 'repair-2'].map(runId => ({ runId, status: 'completed', calls: [] }))); ledger.close();
    ledger = openRealLedger(file, authorization, true); expect(ledger.count()).toBe(72); expect(() => ledger.begin('second-repair', 'conditionals', 5, 'repair')).toThrow(/One repair/); ledger.close();
    expect(readFileSync(file, 'utf8').split('\n').filter(line => line.includes('"kind":"permit"'))).toHaveLength(72);
  });
  it('blocks mismatched configuration, repeated rounds and every dispatch after success', () => {
    const ledger = openRealLedger(path(), authorization, true); ledger.begin('a2', 'arithmetic', 2, 'main'); ledger.registerRun('a2', 'run-a2');
    expect(() => ledger.validator(binding, { ...request, maxOutputTokens: 2048 })).toThrow(/policy/); expect(ledger.count()).toBe(0);
    ledger.validator(binding, request); ledger.reconcile('a2', [{ runId: 'run-a2', status: 'completed', calls: [{ kind: 'model', callId: 'actual-call', status: 'completed' }] }]); expect(() => ledger.begin('a2-new', 'arithmetic', 2, 'main')).toThrow(/replayed/);
    ledger.success({ formalBothPassed: true }); expect(() => ledger.validator(binding, request)).toThrow(/succeeded/); ledger.close();
  });
  it('requires actual chain and terminal reports, and rejects a third Run even below 12 requests', () => {
    const ledger = openRealLedger(path(), authorization, true); expect(() => ledger.reconcile('none', [])).toThrow(/matching active/);
    ledger.begin('a5', 'arithmetic', 5, 'main'); expect(() => ledger.validator(binding, request)).toThrow(/registered/);
    ledger.registerRun('a5', 'one'); ledger.validator(binding, request); ledger.registerRun('a5', 'two'); ledger.validator(binding, request);
    expect(() => ledger.registerRun('a5', 'three')).toThrow(/Run count/); expect(ledger.count()).toBe(2);
    expect(() => ledger.reconcile('wrong', [])).toThrow(/matching active/); expect(() => ledger.reconcile('a5', [{ runId: 'one', status: 'running', calls: [] }])).toThrow(/terminal/);
    ledger.reconcile('a5', ['one', 'two'].map(runId => ({ runId, status: 'completed', calls: [] }))); ledger.close();
  });
  it('rejects truncated/tampered append-only ledger instead of resetting budget', () => {
    const file = path(), ledger = openRealLedger(file, authorization, true); ledger.close(); writeFileSync(file, readFileSync(file, 'utf8').replace('72', '73'));
    expect(() => openRealLedger(file, authorization, true)).toThrow(/integrity/);
    const partial = path(); writeFileSync(partial, '{'); expect(() => openRealLedger(partial, authorization, true)).toThrow(/Incomplete/);
  });
});
