import { DiagnosticSchema } from '@agent-learning/contracts';
import type { Diagnostic, ErrorSource } from '@agent-learning/contracts';

/** Structured failures survive adapters and capability boundaries without guessing provider state. */
export class RuntimeFault extends Error {
  constructor(readonly diagnostic: Diagnostic) {
    super(diagnostic.message);
    this.name = 'RuntimeFault';
  }
}

export function diagnostic(code: string, message: string, source: ErrorSource = 'solution', retryable = false): Diagnostic {
  return { code, message, source, retryable, severity: 'error', path: [] };
}

export function fault(code: string, message: string, source: ErrorSource = 'solution'): RuntimeFault {
  return new RuntimeFault(diagnostic(code, message, source));
}

export function failureDiagnostic(error: unknown): Diagnostic {
  if (error instanceof RuntimeFault) return error.diagnostic;
  if (error && typeof error === 'object' && 'diagnostic' in error) {
    const parsed = DiagnosticSchema.safeParse(error.diagnostic);
    if (parsed.success) return parsed.data;
  }
  // Raw Error messages can contain URLs, request bodies or secrets; the injected redactor
  // is still applied before this diagnostic is retained anywhere.
  return diagnostic('EXECUTION_ERROR', error instanceof Error ? error.message : 'Capability execution failed', 'platform');
}

/** Stops waiting even when an injected adapter fails to honour its AbortSignal. */
export function abortable<T>(pending: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => { cleanup(); reject(signal.reason ?? fault('RUN_CANCELLED', 'Run was cancelled', 'cancellation')); };
    const cleanup = () => signal.removeEventListener('abort', onAbort);
    pending.then(value => { cleanup(); resolve(value); }, error => { cleanup(); reject(error); });
    if (signal.aborted) onAbort();
    else signal.addEventListener('abort', onAbort, { once: true });
  });
}
