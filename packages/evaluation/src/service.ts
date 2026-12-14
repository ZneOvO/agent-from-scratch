import { EvaluationReportSchema, JudgementSchema, NonSensitiveJsonSchema } from '@agent-learning/contracts';
import type { AttemptRecord, CasePlan, Diagnostic, EnvironmentRegistry, EvaluationHandle, EvaluationReport, EvaluationService, EvaluationSlot, EvaluationStartRequest, EvidenceSource, Judge, JudgeRegistry, Judgement, ModelAdapter, Result, TaskAttemptResult, TaskEnvironment, ToolAdapter } from '@agent-learning/contracts';
import type { ManagedTaskAttemptRunner } from '../../environments/src/runner';
import { getAttemptReceipt } from '../../environments/src/runner';
import { verifyEvidence } from '../../environments/src/evidence';
import { canonical, diagnostic, frozenCopy, id, now } from '../../environments/src/support';
import { getPreparation } from './preparation';

export interface SessionSources { sessionId: string; model: ModelAdapter; tools: ToolAdapter; evidenceSource: EvidenceSource }
export interface EvaluationServiceOptions {
  runner: ManagedTaskAttemptRunner; environments: EnvironmentRegistry; judges: JudgeRegistry;
  /** Bind the production integration factory's identity verifier, never a client flag. */
  verifyRealSessionSources(input: SessionSources): boolean;
}
interface Round {
  request: EvaluationStartRequest; report: EvaluationReport; environment: TaskEnvironment; judge: Judge;
  active: boolean; controller: AbortController; work: Promise<void>;
  resumeRequests: Map<string, string>;
}
const failure = (code: string, message: string, source: Diagnostic['source'] = 'configuration'): Result<never> => ({ ok: false, diagnostics: [diagnostic(code, message, source)] });
const inconclusive = (items: Diagnostic[], summary = 'This attempt has no accepted result.'): Judgement => ({ outcome: 'inconclusive', summary, diagnostics: items, evidenceRefs: [] });
function handle(round: Round): EvaluationHandle { return { evaluationId: round.report.evaluationId, status: round.report.status }; }
function fingerprint(request: EvaluationStartRequest): string {
  const { snapshotId: _snapshotId, createdAt: _createdAt, ...snapshot } = request.snapshot;
  return canonical({ snapshot, profile: request.profile, sessionId: request.dependencies.sessionId });
}

/** In-memory server session state. This constructor is internal; production exports the strict factory. */
export class MemoryEvaluationService implements EvaluationService {
  private readonly rounds = new Map<string, Round>();
  private readonly starts = new Map<string, { fingerprint: string; evaluationId: string }>();
  private readonly existingRuns = new Map<string, string>();
  constructor(private readonly options: EvaluationServiceOptions, private readonly testOnly = false) {}

  private origin(request: EvaluationStartRequest): Result<null> {
    const { profile, preparedRun, dependencies, evidenceSource } = request;
    if (this.testOnly) {
      if (profile.origin !== 'test' || profile.requiredEvidenceOrigin !== 'test' || preparedRun.evidenceOrigin !== 'test' || dependencies.model.origin !== 'test' || dependencies.tools.origin !== 'test') return failure('TEST_ORIGIN_REQUIRED', 'The isolated test service accepts only explicitly test sources.');
    } else {
      if (profile.origin !== 'production' || profile.requiredEvidenceOrigin !== 'real' || preparedRun.evidenceOrigin !== 'real' || dependencies.model.origin !== 'real' || dependencies.tools.origin !== 'real') return failure('REAL_EVIDENCE_REQUIRED', 'Formal evaluation requires production registrations and real sources.');
      let verified = false;
      try { verified = this.options.verifyRealSessionSources({ sessionId: dependencies.sessionId, model: dependencies.model, tools: dependencies.tools, evidenceSource }); } catch { /* Fail closed without provider exception text. */ }
      if (!verified) return failure('UNTRUSTED_EVIDENCE_SOURCE', 'Adapters and evidence source are not authenticated to this production session.');
    }
    return { ok: true, value: null };
  }
  private validate(request: EvaluationStartRequest): Result<{ environment: TaskEnvironment; judge: Judge }> {
    const prepared = getPreparation(request.snapshot);
    if (!prepared || canonical(prepared.profile) !== canonical(request.profile) || canonical(prepared.preparedRun) !== canonical(request.preparedRun)) return failure('UNISSUED_EVALUATION_SNAPSHOT', 'Use the same server-issued preparation for solution, program, profile and input.');
    try {
      if (canonical(request.dependencies.redact(NonSensitiveJsonSchema.parse(request.snapshot))) !== canonical(request.snapshot)) return failure('SENSITIVE_EVALUATION_CONTENT', 'Known session secrets cannot be retained in the evaluation snapshot.');
    } catch { return failure('EVALUATION_REDACTION', 'Snapshot privacy could not be verified.'); }
    if (!request.profile.allowedPurposes.includes('evaluation')) return failure('EVALUATION_PURPOSE', 'This registered profile does not allow grading.');
    const origin = this.origin(request); if (!origin.ok) return origin;
    const environment = this.options.environments.get(request.profile.scenario.id, request.profile.scenario.version);
    const judge = this.options.judges.get(request.profile.evaluator.id, request.profile.evaluator.version);
    if (!environment || !judge) return failure('EVALUATION_REGISTRATION', 'The fixed environment or judge version is not registered.');
    return { ok: true, value: { environment, judge } };
  }
  private initialize(request: EvaluationStartRequest, mode: string): Result<{ round: Round; existing: boolean }> {
    const validated = this.validate(request); if (!validated.ok) return validated;
    const requestKey = canonical([request.dependencies.sessionId, request.requestId]);
    const content = `${mode}:${fingerprint(request)}`, prior = this.starts.get(requestKey);
    if (prior) {
      if (prior.fingerprint !== content) return failure('IDEMPOTENCY_CONFLICT', 'The request ID already names different evaluation content.');
      return { ok: true, value: { round: this.rounds.get(prior.evaluationId)!, existing: true } };
    }
    const evaluationId = id(), timestamp = now();
    const report: EvaluationReport = { evaluationId, snapshot: request.snapshot, status: 'preparing', conclusion: null, slots: request.snapshot.cases.map(scenario => ({ slotId: scenario.slotId, caseId: scenario.caseId, input: frozenCopy(scenario.input), seed: scenario.seed, attempts: [], acceptedResult: null })), diagnostics: [], createdAt: timestamp, updatedAt: timestamp };
    const round: Round = { request: { ...request, profile: frozenCopy(request.profile), preparedRun: frozenCopy(request.preparedRun), dependencies: Object.freeze({ ...request.dependencies }) }, report, ...validated.value, active: false, controller: new AbortController(), work: Promise.resolve(), resumeRequests: new Map() };
    this.rounds.set(evaluationId, round); this.starts.set(requestKey, { fingerprint: content, evaluationId });
    return { ok: true, value: { round, existing: false } };
  }
  startEvaluation(request: EvaluationStartRequest): Result<EvaluationHandle> {
    const initialized = this.initialize(request, 'start'); if (!initialized.ok) return initialized;
    const { round, existing } = initialized.value;
    if (!existing) this.schedule(round, round.report.slots);
    return { ok: true, value: handle(round) };
  }
  getEvaluation(evaluationId: string): EvaluationReport | undefined {
    const round = this.rounds.get(evaluationId);
    return round ? frozenCopy(EvaluationReportSchema.parse(round.report)) : undefined;
  }
  /** Useful to HTTP/SSE assembly and tests; no polling or external replay. */
  async waitEvaluation(evaluationId: string): Promise<EvaluationReport | undefined> {
    const round = this.rounds.get(evaluationId); if (!round) return undefined;
    await round.work; return this.getEvaluation(evaluationId);
  }
  /** Session expiry forgets server handles; active attempts still finish their own finally cleanup. */
  disposeSession(sessionId: string): void {
    const expired = new Set<string>();
    for (const [evaluationId, round] of this.rounds) if (round.request.dependencies.sessionId === sessionId) {
      round.controller.abort(); expired.add(evaluationId); this.rounds.delete(evaluationId);
    }
    for (const [key, item] of this.starts) if (expired.has(item.evaluationId)) this.starts.delete(key);
    for (const [key, evaluationId] of this.existingRuns) if (expired.has(evaluationId)) this.existingRuns.delete(key);
  }
  resumeEvaluation(evaluationId: string, requestId: string, slotIds: string[]): Result<EvaluationHandle> {
    const round = this.rounds.get(evaluationId); if (!round) return failure('EVALUATION_EXPIRED', 'The server no longer owns this evaluation. Start a complete new round.');
    const unique = [...new Set(slotIds)].sort(), content = canonical(unique), prior = round.resumeRequests.get(requestId);
    if (prior) return prior === content ? { ok: true, value: handle(round) } : failure('IDEMPOTENCY_CONFLICT', 'This resume request ID already names different slots.');
    if (round.active) return failure('EVALUATION_BUSY', 'The current attempt is still running or cleaning up.');
    if (round.report.status !== 'incomplete') return failure('EVALUATION_NOT_INCOMPLETE', 'Only an incomplete round can resume.');
    if (!unique.length || unique.length !== slotIds.length) return failure('EVALUATION_RESUME_SLOTS', 'Provide distinct incomplete slot IDs.');
    const slots = unique.map(slotId => round.report.slots.find(slot => slot.slotId === slotId));
    if (slots.some(slot => !slot || slot.acceptedResult || slot.attempts.length >= 3)) return failure('EVALUATION_RETRY_NOT_ALLOWED', 'An accepted result cannot be replaced; an inconclusive slot allows at most two extra attempts.');
    const origin = this.origin(round.request); if (!origin.ok) return origin;
    for (const binding of round.request.preparedRun.bindings) {
      const authorized = round.request.dependencies.authorize(binding.bindingId, binding.kind);
      if (!authorized.ok) return { ok: false, diagnostics: [diagnostic('EVALUATION_BINDING_CHANGED', 'Fixed authorization is no longer valid. Start a new complete round.'), ...authorized.diagnostics] };
    }
    round.resumeRequests.set(requestId, content);
    // Keep declared case order, irrespective of the resume request's ordering.
    this.schedule(round, round.report.slots.filter(slot => unique.includes(slot.slotId)));
    return { ok: true, value: handle(round) };
  }
  cancelEvaluation(evaluationId: string): EvaluationHandle | undefined {
    const round = this.rounds.get(evaluationId); if (!round) return undefined;
    if (round.report.status === 'completed') return handle(round);
    round.controller.abort();
    round.report = { ...round.report, status: 'incomplete', conclusion: null, updatedAt: now() };
    return handle(round);
  }
  acceptExistingAttempt(request: EvaluationStartRequest, attemptId: string, result: TaskAttemptResult): Result<EvaluationHandle> {
    const receipt = getAttemptReceipt(result);
    if (!receipt || receipt.request.attemptId !== attemptId || receipt.request.dependencies.sessionId !== request.dependencies.sessionId || receipt.request.dependencies.model !== request.dependencies.model || receipt.request.dependencies.tools !== request.dependencies.tools || receipt.request.evidenceSource !== request.evidenceSource || canonical(receipt.request.preparedRun) !== canonical(request.preparedRun) || !result.report || result.report.status !== 'completed' || !result.evidence || request.profile.evaluation.trials !== 1 || canonical(receipt.request.scenario) !== canonical(request.profile.cases[0])) return failure('EXISTING_ATTEMPT_UNTRUSTED', 'Use the original server runner receipt for this single fixed completed teaching attempt.');
    const mode = `existing:${attemptId}:${result.report.runId}`;
    const validated = this.validate(request); if (!validated.ok) return validated;
    const runKey = canonical([request.dependencies.sessionId, result.report.runId]), prior = this.existingRuns.get(runKey);
    if (prior) {
      const previous = this.rounds.get(prior)!;
      if (previous.request.requestId === request.requestId && fingerprint(previous.request) === fingerprint(request)) return { ok: true, value: handle(previous) };
      return failure('ATTEMPT_ALREADY_GRADED', 'This completed run is already assigned to an evaluation.');
    }
    const initialized = this.initialize(request, mode); if (!initialized.ok) return initialized;
    const { round, existing } = initialized.value;
    if (!existing) {
      this.existingRuns.set(runKey, round.report.evaluationId);
      this.schedule(round, round.report.slots, { attemptId, result });
    }
    return { ok: true, value: handle(round) };
  }
  private schedule(round: Round, slots: EvaluationSlot[], existing?: { attemptId: string; result: TaskAttemptResult }) {
    round.active = true; round.controller = new AbortController();
    round.report = { ...round.report, status: 'running', conclusion: null, updatedAt: now() };
    round.work = Promise.resolve().then(async () => {
      for (const slot of slots) {
        if (round.controller.signal.aborted) break;
        const scenario = round.request.profile.cases.find(item => item.slotId === slot.slotId)!;
        const attempt: AttemptRecord = { attemptId: existing?.attemptId ?? id(), runId: null, startedAt: now(), endedAt: null, judgement: null, evidence: null, cleanup: null, diagnostics: [] };
        slot.attempts.push(attempt);
        const unsubscribe = this.options.runner.subscribeRunStarted((attemptId, run) => { if (attemptId === attempt.attemptId) { attempt.runId = run.runId; round.report.updatedAt = now(); } });
        try {
          const result = existing?.result ?? await this.options.runner.executeAttempt({ attemptId: attempt.attemptId, preparedRun: { ...round.request.preparedRun, preparedRunId: id(), input: frozenCopy(scenario.input) }, scenario: frozenCopy(scenario), environment: round.environment, dependencies: round.request.dependencies, evidenceSource: round.request.evidenceSource, signal: round.controller.signal });
          await this.accept(round, slot, attempt, scenario, result);
        } catch {
          attempt.diagnostics.push(diagnostic('EVALUATION_ATTEMPT_FAILED', 'The task coordinator could not complete this attempt.'));
          attempt.judgement = inconclusive(attempt.diagnostics);
        } finally {
          unsubscribe(); attempt.endedAt = now(); round.report.updatedAt = now();
        }
      }
    }).catch(() => { round.report.diagnostics.push(diagnostic('EVALUATION_COORDINATOR_FAILED', 'The evaluation coordinator stopped before all slots completed.')); }).finally(() => {
      round.active = false;
      if (round.report.slots.every(slot => slot.acceptedResult !== null)) {
        const successes = round.report.slots.filter(slot => slot.acceptedResult?.outcome === 'success').length;
        round.report = { ...round.report, status: 'completed', conclusion: successes >= round.request.snapshot.rule.requiredSuccesses ? 'passed' : 'not_passed', updatedAt: now() };
      } else round.report = { ...round.report, status: 'incomplete', conclusion: null, updatedAt: now() };
    });
  }
  private async accept(round: Round, slot: EvaluationSlot, attempt: AttemptRecord, scenario: CasePlan, result: TaskAttemptResult) {
    attempt.runId = result.report?.runId ?? null;
    attempt.evidence = result.evidence; attempt.cleanup = result.cleanup; attempt.diagnostics.push(...result.diagnostics);
    let judgement = inconclusive(result.diagnostics);
    if (result.report && result.evidence && result.preparedRun && result.diagnostics.length === 0) {
      try {
        const receipt = getAttemptReceipt(result);
        if (!receipt || receipt.request.attemptId !== attempt.attemptId || receipt.request.environment !== round.environment || receipt.request.dependencies.sessionId !== round.request.dependencies.sessionId || receipt.request.evidenceSource !== round.request.evidenceSource || canonical(receipt.request.scenario) !== canonical(scenario)) throw new Error('Missing matching server attempt receipt.');
        for (const field of ['program', 'bindings', 'limits', 'evidenceOrigin', 'contextMeasurement'] as const) if (canonical(result.preparedRun[field]) !== canonical(round.request.preparedRun[field])) throw new Error('Attempt changed the fixed execution content.');
        if (canonical(result.preparedRun.input) !== canonical(scenario.input)) throw new Error('Attempt changed the fixed case input.');
        verifyEvidence(result.evidence, result.report, result.preparedRun, round.request.evidenceSource);
        const origin = this.origin(round.request);
        if (!origin.ok) { attempt.diagnostics.push(...origin.diagnostics); judgement = inconclusive(origin.diagnostics); }
        else {
          judgement = JudgementSchema.parse(await round.judge.judge(frozenCopy(result.report), frozenCopy(result.evidence), frozenCopy(scenario), frozenCopy(round.request.profile.evaluatorConfig)));
          if (judgement.evidenceRefs.some(ref => !result.evidence!.artifacts.some(artifact => canonical(ref) === canonical(artifact)))) throw new Error('Judge referenced unknown evidence.');
          if (!this.testOnly && judgement.outcome === 'success' && !result.evidence.calls.some(call => call.origin === 'real' && call.status === 'completed')) judgement = inconclusive([diagnostic('REAL_COMPLETED_CALL_REQUIRED', 'Formal success needs at least one authoritative completed real call.')]);
        }
      } catch {
        const issue = diagnostic('EVALUATION_EVIDENCE_OR_JUDGE', 'Authoritative evidence or the versioned judge could not be verified.');
        attempt.diagnostics.push(issue); judgement = inconclusive([issue]);
      }
    }
    if (round.controller.signal.aborted || result.report?.status === 'cancelled') judgement = inconclusive([diagnostic('EVALUATION_CANCELLED', 'Cancelled attempts cannot accept a result.', 'cancellation')]);
    attempt.judgement = judgement;
    // Atomic synchronous acceptance after all awaits. No result-replacement path exists.
    if (!slot.acceptedResult && judgement.outcome !== 'inconclusive' && attempt.runId && result.evidence) slot.acceptedResult = { evaluationId: round.report.evaluationId, slotId: slot.slotId, attemptId: attempt.attemptId, runId: attempt.runId, outcome: judgement.outcome, summary: judgement.summary, evidenceId: result.evidence.evidenceId, acceptedAt: now() };
  }
}

export function createEvaluationService(options: EvaluationServiceOptions): MemoryEvaluationService {
  if (typeof options.verifyRealSessionSources !== 'function') throw new Error('Production evaluation requires the real integration source verifier.');
  return new MemoryEvaluationService(options);
}
