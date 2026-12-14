import { CleanupResultSchema, EvidenceBundleSchema, NonSensitiveJsonSchema, PreparedRunSchema } from '@agent-learning/contracts';
import type { AttemptRequest, AttemptRunnerDependencies, Diagnostic, EnvironmentContext, PreparedEnvironment, PreparedRun, RunHandle, TaskAttemptResult, TaskAttemptRunner, TaskEnvironment } from '@agent-learning/contracts';
import { canonical, diagnostic, EnvironmentFault, frozenCopy } from './support';

// Server-only receipts reject copied/browser-fabricated completed attempts and cross-session reuse.
const receipts = new WeakMap<TaskAttemptResult, { request: AttemptRequest }>();
export const getAttemptReceipt = (result: TaskAttemptResult) => receipts.get(result);

export interface ManagedTaskAttemptRunner extends TaskAttemptRunner {
  subscribeRunStarted(listener: (attemptId: string, handle: RunHandle, prepared: PreparedRun) => void): () => void;
}
export function createTaskAttemptRunner({ runtime, onCleanupDiagnostic }: AttemptRunnerDependencies): ManagedTaskAttemptRunner {
  const listeners = new Set<(attemptId: string, handle: RunHandle, prepared: PreparedRun) => void>();
  return { subscribeRunStarted(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; }, async executeAttempt(request) {
    const cleanups: (() => Promise<void> | void)[] = [];
    const context: EnvironmentContext = { attemptId: request.attemptId, signal: request.signal, evidenceSource: request.evidenceSource, registerCleanup(cleanup) {
      let disposed = false;
      cleanups.push(async () => { if (!disposed) { disposed = true; await cleanup(); } });
    } };
    let environment: PreparedEnvironment | undefined, runId: string | undefined;
    let reason: Parameters<TaskEnvironment['dispose']>[1] = 'prepare_failed';
    const result: TaskAttemptResult = { preparedRun: null, report: null, evidence: null, cleanup: { disposed: true, diagnostics: [] }, diagnostics: [] };
    const cancel = () => { if (runId) runtime.cancel(runId); };
    request.signal.addEventListener('abort', cancel);
    try {
      request.signal.throwIfAborted();
      const fixed = PreparedRunSchema.parse(request.preparedRun);
      if (canonical(request.dependencies.redact(NonSensitiveJsonSchema.parse(fixed))) !== canonical(fixed)) throw new EnvironmentFault(diagnostic('SENSITIVE_ATTEMPT_CONTENT', 'Known session secrets cannot be included in fixed task content.', 'configuration'));
      environment = await request.environment.prepare(frozenCopy(request.scenario), context);
      request.signal.throwIfAborted();
      if (canonical(environment.input) !== canonical(request.scenario.input) || canonical(fixed.input) !== canonical(environment.input)) throw new EnvironmentFault(diagnostic('ENVIRONMENT_INPUT_CHANGED', 'Prepared environment must preserve the exact fixed scenario input.'));
      result.preparedRun = frozenCopy({ ...fixed, environmentId: environment.environmentId });
      const started = runtime.start(result.preparedRun, request.dependencies);
      if (!started.ok) result.diagnostics.push(...started.diagnostics);
      else {
        runId = started.value.runId;
        for (const listener of listeners) try { listener(request.attemptId, frozenCopy(started.value), result.preparedRun); } catch { /* Observation cannot control execution. */ }
        if (request.signal.aborted) runtime.cancel(runId);
        result.report = await runtime.wait(runId);
        reason = 'collect_failed';
        result.evidence = EvidenceBundleSchema.parse(await request.environment.collectEvidence(environment, frozenCopy(result.report), context));
        // No-call runs still have an explicit, fixed origin; origin never upgrades existing calls.
        if (result.evidence.calls.length === 0) result.evidence.origin = fixed.evidenceOrigin;
        if (result.report.status === 'queued' || result.report.status === 'running') throw new EnvironmentFault(diagnostic('ATTEMPT_NONTERMINAL', 'Runtime wait did not return a terminal report.'));
        reason = result.report.status;
      }
    } catch (error) {
      if (runId) runtime.cancel(runId);
      result.diagnostics.push(request.signal.aborted ? diagnostic('ATTEMPT_CANCELLED', 'Task attempt was cancelled.', 'cancellation') : error instanceof EnvironmentFault ? error.diagnostic : diagnostic(reason === 'collect_failed' ? 'EVIDENCE_COLLECTION_FAILED' : 'ENVIRONMENT_PREPARATION_FAILED', reason === 'collect_failed' ? 'Authoritative evidence could not be collected.' : 'Task environment could not be prepared.'));
    } finally {
      request.signal.removeEventListener('abort', cancel);
      const cleanupDiagnostics: Diagnostic[] = [];
      try { result.cleanup = CleanupResultSchema.parse(await request.environment.dispose(environment, reason, context)); }
      catch { result.cleanup = { disposed: false, diagnostics: [diagnostic('ENVIRONMENT_DISPOSE_FAILED', 'Environment disposal failed.')] }; }
      for (const cleanup of cleanups.reverse()) try { await cleanup(); } catch { cleanupDiagnostics.push(diagnostic('RESOURCE_CLEANUP_FAILED', 'A registered resource cleanup failed.')); }
      result.cleanup.diagnostics.push(...cleanupDiagnostics);
      if (cleanupDiagnostics.length) result.cleanup.disposed = false;
      for (const item of result.cleanup.diagnostics) try { onCleanupDiagnostic?.(item); } catch { /* Reporting must not discard an established task result. */ }
    }
    const final = frozenCopy(result);
    receipts.set(final, { request: { ...request, preparedRun: frozenCopy(request.preparedRun), scenario: frozenCopy(request.scenario) } });
    return final;
  } };
}
