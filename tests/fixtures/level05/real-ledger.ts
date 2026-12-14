import { closeSync, existsSync, fsyncSync, openSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import type { ModelBinding, ModelRequest, RuntimeDependencies } from '@agent-learning/contracts';
import { serializeChatRequestBody } from '../../../packages/integrations/src/model';

export const REAL_LEDGER_PATH = 'C:/Users/23985/Documents/ChatGPT/.agent-learning-worktrees/.level05-manager/level05-real-ledger.jsonl';
type Event = { sequence: number; previous: string; at: string; kind: string; data: Record<string, unknown>; hash: string };
type Chain = { chainId: string; topic: string; round: number; phase: string; runIds: string[] };
type ActualReport = { runId: string; status: string; calls: { kind: string; callId: string; status: string }[] };
export type ReviewedRecovery = { approvedBy: 'user'; additionalRound4AApproved: true; ledgerSha256: string; unresolvedChainId: string; evidenceSha256: string; oldOwnerPid: number; oldOwnerExited: true; knownRequests: number; unknownRequests: number };
export type ReviewedPreDispatchRecovery = { approvedBy: 'manager-within-existing-user-authorization'; ledgerSha256: string; chainId: string; terminalEvidenceSha256: string; traceEvidenceSha256: string; oldOwnerPid: number; oldOwnerExited: true; report: ActualReport; trace: { runId: string; cursor: number; gaps: unknown[]; events: { seq: number; type: string; payload: Record<string, unknown> }[] } };
export type ReviewedProviderContinuation = { approvedBy: 'user'; ledgerSha256: string; browserStateSha256: string; endpoint: 'https://api.commandcode.ai/provider/v1'; model: 'deepseek/deepseek-v4.1-flash'; maxOutputTokens: 4096; expectedPermits: 11 };
export type ReviewedTopicRepair = { approvedBy: 'manager-within-approved-plan'; topic: 'arithmetic'; ledgerSha256: string; browserStateSha256: string; configurationFingerprint: string; expectedPermits: 20; maximumRuns: 2; maximumPermits: 12 };
export type ReviewedAdditionalTopicRepair = { approvedBy: 'user'; additionalFailedTopicRepairApproved: true; topic: 'conditionals'; ledgerSha256: string; browserStateSha256: string; configurationFingerprint: string; expectedPermits: 22; maximumRuns: 2; maximumPermits: 12 };
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
/** One physical append-only ledger. A crash retains its lock; no automatic unlock/reset. */
export function openRealLedger(path: string, authorization: { sourceApproved: boolean; candidate: string }, testOnly = false, recovery?: ReviewedRecovery, preDispatchRecovery?: ReviewedPreDispatchRecovery, providerContinuation?: ReviewedProviderContinuation, topicRepair?: ReviewedTopicRepair, additionalTopicRepair?: ReviewedAdditionalTopicRepair) {
  if (!authorization.sourceApproved) throw Error('Credential-source authorization is pending.');
  if (!testOnly && path !== REAL_LEDGER_PATH) throw Error('Real budget cannot move to a new path.');
  const lockPath = path + '.lock', lock = openSync(lockPath, 'wx');
  writeFileSync(lock, JSON.stringify({ pid: process.pid, candidate: authorization.candidate })); fsyncSync(lock); closeSync(lock);
  let closed = false;
  const rows: Event[] = [];
  const text = existsSync(path) ? readFileSync(path, 'utf8') : '';
  if (text && !text.endsWith('\n')) throw Error('Incomplete ledger tail: fail closed.');
  for (const line of text.split('\n').filter(Boolean)) {
    const row: Event = JSON.parse(line), { hash, ...payload } = row;
    if (row.sequence !== rows.length + 1 || row.previous !== (rows.at(-1)?.hash ?? 'GENESIS') || hash !== digest(payload)) throw Error('Ledger integrity failed.');
    rows.push(row);
  }
  const append = (kind: string, data: Record<string, unknown>) => {
    if (closed) throw Error('Ledger closed.');
    const payload = { sequence: rows.length + 1, previous: rows.at(-1)?.hash ?? 'GENESIS', at: new Date().toISOString(), kind, data };
    const row = { ...payload, hash: digest(payload) }, file = openSync(path, 'a', 0o600);
    try { writeFileSync(file, JSON.stringify(row) + '\n'); fsyncSync(file); } finally { closeSync(file); }
    rows.push(row); return row;
  };
  if (!rows.length) append('authorization', { maximum: 72, maxOutputTokens: 4096, candidate: authorization.candidate, sourceApproved: true, testOnly });
  if (rows[0]?.data.maximum !== 72 || rows[0]?.data.testOnly !== testOnly) throw Error('Ledger policy mismatch.');
  const finished = new Set(rows.filter(row => ['reconciliation', 'conservativeClosure'].includes(row.kind)).map(row => row.data.chainId));
  if (recovery) {
    const unresolved = rows.filter(row => row.kind === 'begin' && !finished.has(row.data.chainId));
    if (recovery.approvedBy !== 'user' || recovery.additionalRound4AApproved !== true || recovery.ledgerSha256 !== createHash('sha256').update(text).digest('hex') || !/^[a-f0-9]{64}$/.test(recovery.evidenceSha256) || recovery.oldOwnerExited !== true || !Number.isInteger(recovery.oldOwnerPid) || recovery.oldOwnerPid <= 0 || !Number.isInteger(recovery.knownRequests) || recovery.knownRequests < 0 || !Number.isInteger(recovery.unknownRequests) || recovery.unknownRequests < 1 || recovery.knownRequests + recovery.unknownRequests !== rows.filter(row => row.kind === 'permit').length || unresolved.length !== 1 || unresolved[0]?.data.chainId !== recovery.unresolvedChainId || unresolved[0]?.data.round !== 4 || unresolved[0]?.data.topic !== 'arithmetic' || rows.some(row => row.kind === 'recoveryAuthorization')) throw Error('Recovery exception does not match the reviewed unresolved Round 4 A ledger.');
    append('conservativeClosure', { chainId: recovery.unresolvedChainId, terminalReportAvailable: false, permitsPermanentlyConsumed: rows.filter(row => row.kind === 'permit' && row.data.chainId === recovery.unresolvedChainId).length, knownRequests: recovery.knownRequests, unknownRequestsPermanentlyConsumed: recovery.unknownRequests, oldOwnerPid: recovery.oldOwnerPid, oldOwnerExited: recovery.oldOwnerExited, reason: 'Reviewed shutdown with incomplete terminal capture; no terminal report invented.', evidenceSha256: recovery.evidenceSha256 });
    append('recoveryAuthorization', { ...recovery, candidate: authorization.candidate, maximumAdditionalRuns: 1, maximumAdditionalPermits: 6, cumulativeMaximum: 72 }); finished.add(recovery.unresolvedChainId);
  }
  if (rows.some(row => row.kind === 'begin' && !finished.has(row.data.chainId))) throw Error('Unreconciled previous chain: manual diagnosis required, unknown permits remain consumed.');
  if (preDispatchRecovery) {
    const p = preDispatchRecovery, chains = rows.filter(row => row.kind === 'begin' && row.data.phase === 'exception'), runRows = rows.filter(row => row.kind === 'run' && row.data.chainId === p.chainId), reconciliation = rows.find(row => row.kind === 'reconciliation' && row.data.chainId === p.chainId);
    const recorded = p.trace.events.filter(event => event.type === 'call.recorded');
    if (recovery || p.approvedBy !== 'manager-within-existing-user-authorization' || p.ledgerSha256 !== createHash('sha256').update(text).digest('hex') || !/^[a-f0-9]{64}$/.test(p.terminalEvidenceSha256) || !/^[a-f0-9]{64}$/.test(p.traceEvidenceSha256) || p.oldOwnerExited !== true || !Number.isInteger(p.oldOwnerPid) || p.oldOwnerPid <= 0 || rows.some(row => row.kind === 'preDispatchRecovery') || chains.length !== 1 || chains[0]?.data.chainId !== p.chainId || runRows.length !== 1 || runRows[0]?.data.runId !== p.report.runId || p.report.status !== 'failed' || p.report.calls.length !== 1 || p.report.calls.some(call => call.kind !== 'model' || call.status !== 'rejected') || !reconciliation || JSON.stringify(reconciliation.data.actualCalls) !== '[]' || JSON.stringify(reconciliation.data.actualRunIds) !== JSON.stringify([p.report.runId]) || rows.filter(row => row.kind === 'permit' && row.data.phase === 'exception').length !== 1 || p.trace.runId !== p.report.runId || p.trace.gaps.length || p.trace.cursor !== p.trace.events.length || !p.trace.events.length || p.trace.events.some((event, index) => event.seq !== index + 1) || p.trace.events.at(-1)?.type !== 'run.completed' || p.trace.events.at(-1)?.payload.status !== 'failed' || recorded.length !== 1 || recorded[0]?.payload.status !== 'rejected' || recorded[0]?.payload.callId !== p.report.calls[0]?.callId) throw Error('Pre-dispatch recovery requires the exact reconciled rejected Run and complete zero-sent trace.');
    append('preDispatchRecovery', { approvedBy: p.approvedBy, chainId: p.chainId, actualRunId: p.report.runId, ledgerSha256: p.ledgerSha256, terminalEvidenceSha256: p.terminalEvidenceSha256, traceEvidenceSha256: p.traceEvidenceSha256, oldOwnerPid: p.oldOwnerPid, oldOwnerExited: p.oldOwnerExited, providerHttpRequests: 0, sharedExceptionMaximumPermits: 6, alreadyConsumed: 1, maximumRemainingPermits: 5, maximumAdditionalRuns: 1, candidate: authorization.candidate });
  }
  if (providerContinuation) {
    const p = providerContinuation;
    if (recovery || preDispatchRecovery || p.approvedBy !== 'user' || p.ledgerSha256 !== createHash('sha256').update(text).digest('hex') || !/^[a-f0-9]{64}$/.test(p.browserStateSha256) || p.endpoint !== 'https://api.commandcode.ai/provider/v1' || p.model !== 'deepseek/deepseek-v4.1-flash' || p.maxOutputTokens !== 4096 || p.expectedPermits !== 11 || rows.filter(row => row.kind === 'permit').length !== 11 || rows.some(row => ['providerContinuation', 'success'].includes(row.kind)) || rows.filter(row => row.kind === 'begin' && row.data.phase === 'exception').length !== 2 || rows.filter(row => row.kind === 'permit' && row.data.phase === 'exception').length !== 2) throw Error('Provider continuation does not match explicit user authorization and pinned eleven-permit ledger.');
    append('providerContinuation', { ...p, candidate: authorization.candidate, maximumAdditionalExceptionRuns: 1, sharedExceptionMaximumPermits: 6, remainingExceptionPermits: 4, cumulativeMaximum: 72, courseHistoryPreserved: true });
  }
  if (topicRepair) {
    const p = topicRepair;
    if (recovery || preDispatchRecovery || providerContinuation || p.approvedBy !== 'manager-within-approved-plan' || p.topic !== 'arithmetic' || p.ledgerSha256 !== createHash('sha256').update(text).digest('hex') || !/^[a-f0-9]{64}$/.test(p.browserStateSha256) || !/^[a-f0-9]{64}$/.test(p.configurationFingerprint) || p.expectedPermits !== 20 || rows.filter(row => row.kind === 'permit').length !== 20 || p.maximumRuns !== 2 || p.maximumPermits !== 12 || !rows.some(row => row.kind === 'providerContinuation') || rows.some(row => ['topicRepairAuthorization', 'success'].includes(row.kind)) || rows.some(row => row.kind === 'begin' && row.data.phase === 'repair')) throw Error('Topic repair requires the pinned twenty-permit ledger and original arithmetic-only repair authorization.');
    append('topicRepairAuthorization', { ...p, candidate: authorization.candidate, cumulativeMaximum: 72, additionalTopicRepairAuthorized: false });
  }
  if (additionalTopicRepair) {
    const p = additionalTopicRepair, priorRepair = rows.filter(row => row.kind === 'begin' && row.data.phase === 'repair');
    if (recovery || preDispatchRecovery || providerContinuation || topicRepair || p.approvedBy !== 'user' || p.additionalFailedTopicRepairApproved !== true || p.topic !== 'conditionals' || p.ledgerSha256 !== createHash('sha256').update(text).digest('hex') || !/^[a-f0-9]{64}$/.test(p.browserStateSha256) || p.configurationFingerprint !== rows.find(row => row.kind === 'topicRepairAuthorization')?.data.configurationFingerprint || p.expectedPermits !== 22 || rows.filter(row => row.kind === 'permit').length !== 22 || p.maximumRuns !== 2 || p.maximumPermits !== 12 || priorRepair.length !== 1 || priorRepair[0]?.data.topic !== 'arithmetic' || !finished.has(priorRepair[0]?.data.chainId) || rows.filter(row => row.kind === 'run' && row.data.phase === 'repair').length !== 2 || rows.some(row => ['additionalTopicRepairAuthorization', 'success'].includes(row.kind))) throw Error('Additional topic repair requires explicit user approval, unchanged A configuration and the pinned twenty-two-permit ledger.');
    append('additionalTopicRepairAuthorization', { ...p, candidate: authorization.candidate, cumulativeMaximum: 72, originalRepairPreserved: true });
  }
  const provider = rows.find(row => row.kind === 'providerContinuation');
  let active: Chain | null = null;
  const validator: RuntimeDependencies['validateModelContext'] = (binding: ModelBinding, request: ModelRequest) => {
    if (!active || rows.some(row => row.kind === 'success')) throw Error('No active authorized run, or acceptance already succeeded.');
    const runId = active.runIds.at(-1); if (!runId) throw Error('Actual Run must be registered before its consumption acknowledgement.');
    if (binding.endpoint !== (provider?.data.endpoint ?? 'https://api.deepseek.com') || binding.model !== (provider?.data.model ?? 'deepseek-v4-flash') || JSON.stringify(binding.options) !== '{}' || request.maxOutputTokens !== 4096) throw Error('Actual authorized binding/output policy changed.');
    if (rows.filter(row => row.kind === 'permit').length >= 72) throw Error('72-request cumulative hard budget exhausted.');
    if (active.phase === 'exception' && rows.filter(row => row.kind === 'permit' && row.data.phase === 'exception').length >= 6) throw Error('Shared Round 4 exception six-permit budget exhausted.');
    const chainPermits = rows.slice(rows.findLastIndex(row => row.kind === 'begin')).filter(row => row.kind === 'permit');
    if (chainPermits.length >= (active.round === 5 || active.phase === 'repair' ? 12 : 6)) throw Error('Authorized round/chain permit limit exhausted.');
    if (active.phase === 'main' && rows.filter(row => row.kind === 'permit' && row.data.phase === 'main').length >= 60) throw Error('60-request main workflow budget exhausted.');
    if (rows.filter(row => row.kind === 'permit' && row.data.runId === runId).length >= 6) throw Error('Actual Run six-request limit exhausted.');
    const providerBody = serializeChatRequestBody(binding, request);
    append('permit', { ...active, runId, candidate: authorization.candidate, requestDigest: digest(request), messagesJsonCodePoints: [...JSON.stringify(request.messages)].length, contractRequestBytes: Buffer.byteLength(JSON.stringify(request)), providerBodyBytes: Buffer.byteLength(providerBody), providerBodyCodePoints: [...providerBody].length, providerBodySha256: createHash('sha256').update(providerBody).digest('hex'), providerBodyMeasurement: 'same production serializer before dispatch; actual sent reconciled separately', inputTokens: 'unknown', conservative: true });
    return { ok: true, value: null };
  };
  return {
    validator,
    begin(chainId: string, topic: 'arithmetic' | 'conditionals', round: 2 | 3 | 4 | 5, phase: 'main' | 'repair' | 'exception' | 'repair-exception') {
      if (active) throw Error('Only one active session chain is authorized.');
      if (!chainId || rows.some(row => row.kind === 'begin' && row.data.chainId === chainId)) throw Error('Stable chain identity cannot be reused.');
      if (phase === 'repair' && round !== 5) throw Error('Repair is an exercise plus final pair only.');
      if (phase === 'repair' && provider && (!topicRepair || topic !== topicRepair.topic)) throw Error('Additional topic repair is not authorized.');
      if (phase === 'repair' && rows.some(row => row.kind === 'begin' && row.data.phase === 'repair')) throw Error('One repair chain only.');
      if (phase === 'repair-exception' && (!additionalTopicRepair || topic !== 'conditionals' || round !== 5 || rows.some(row => row.kind === 'begin' && row.data.phase === 'repair-exception'))) throw Error('One explicitly user-approved conditionals repair pair only.');
      if (phase === 'exception' && (round !== 4 || topic !== 'arithmetic' || !rows.some(row => row.kind === 'recoveryAuthorization') || rows.filter(row => row.kind === 'begin' && row.data.phase === 'exception').length >= (provider ? 3 : rows.some(row => row.kind === 'preDispatchRecovery') ? 2 : 1))) throw Error('Only the explicitly approved additional Round 4 A Run is allowed.');
      if (phase === 'main' && rows.some(row => row.kind === 'begin' && row.data.phase === phase && row.data.topic === topic && row.data.round === round)) throw Error('Teaching round cannot be replayed.');
      active = { chainId, topic, round, phase, runIds: [] }; append('begin', active);
    },
    registerRun(chainId: string, runId: string) {
      if (!active || active.chainId !== chainId || !runId) throw Error('Run does not belong to active chain.');
      if (active.runIds.includes(runId)) return;
      if (active.runIds.length >= (active.round === 5 ? 2 : 1)) throw Error('Actual Run count exceeds authorized chain.');
      if (rows.some(row => row.kind === 'run' && row.data.runId === runId)) throw Error('Run identity reused across chains.');
      if (rows.filter(row => row.kind === 'run' && row.data.phase === active!.phase).length >= (active.phase === 'main' ? 10 : active.phase === 'exception' ? (provider ? 3 : rows.some(row => row.kind === 'preDispatchRecovery') ? 2 : 1) : 2)) throw Error('Actual Run count exceeds workflow.');
      active.runIds.push(runId); append('run', { chainId, runId, phase: active.phase });
    },
    reconcile(chainId: string, reports: ActualReport[]) {
      if (!active || active.chainId !== chainId) throw Error('No matching active chain to reconcile.');
      if (reports.length !== active.runIds.length || new Set(reports.map(report => report.runId)).size !== reports.length || reports.some(report => !active!.runIds.includes(report.runId) || !['completed', 'failed', 'cancelled', 'interrupted'].includes(report.status))) throw Error('Reconciliation requires all actual terminal Run reports.');
      const actual = reports.flatMap(report => report.calls.filter(call => call.kind === 'model' && call.status !== 'rejected').map(call => ({ runId: report.runId, callId: call.callId, status: call.status })));
      const permits = rows.filter(row => row.kind === 'permit' && row.data.chainId === chainId).length;
      if (actual.length > permits) throw Error('Actual calls exceed durable permits.');
      append('reconciliation', { chainId, actualRunIds: active.runIds, actualCalls: actual, permits, unknownOrUnusedPermanentlyConsumed: permits - actual.length }); active = null;
    },
    success(data: Record<string, unknown>) { if (active) throw Error('Cannot succeed during active execution.'); append('success', data); },
    count() { return rows.filter(row => row.kind === 'permit').length; },
    close() { if (active) throw Error('Cannot release an unresolved active chain.'); closed = true; unlinkSync(lockPath); },
  };
}
