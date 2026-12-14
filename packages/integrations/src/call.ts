import { randomUUID } from 'node:crypto';
import { DiagnosticSchema, type CallRecord, type Diagnostic, type ExternalCallContext, type ModelDelta } from '@agent-learning/contracts';
import type { EvidenceWriter } from './evidence';
import type { Redactor } from './redaction';
import { jsonData } from './redaction';
import { fault } from './errors';

export function createCall(context: ExternalCallContext, bindingId: string, kind: 'model' | 'tool', origin: 'real' | 'test', request: unknown, writer: EvidenceWriter, redactor: Redactor) {
  const callId = randomUUID();
  const record: CallRecord = { callId, runId: context.runId, agentId: context.agentId, activationId: context.activationId, bindingId, kind, origin,
    requestedAt: new Date().toISOString(), completedAt: null, requestRef: writer.put(context, jsonData(request), redactor), resultRef: null, status: 'rejected', finishReason: null, error: null };
  let sent = false;
  return {
    callId,
    sent() { if (sent) return; sent = true; writer.record(context, { ...record, status: 'sent' }); },
    emit(delta: ModelDelta) { context.emitDelta(callId, delta); },
    finish(result: unknown, finishReason: string | null, error: Diagnostic | null = null) {
      writer.record(context, { ...record, completedAt: new Date().toISOString(), resultRef: result === null ? null : writer.put(context, jsonData(result), redactor), status: !sent ? 'rejected' : error ? 'incomplete' : 'completed', finishReason: finishReason === null ? null : redactor.text(finishReason), error: error ? DiagnosticSchema.parse(redactor.redact(jsonData({ ...error, callId }))) : null });
    }
  };
}

export function timedSignal(parent: AbortSignal, timeoutMs: number, credential?: AbortSignal, publicBoundary = false): { signal: AbortSignal; close(): void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(fault('EXTERNAL_TIMEOUT', publicBoundary ? 'limit' : 'network', '外部请求超过公开等待时间，本次未完成。', [], !publicBoundary)), timeoutMs);
  timer.unref();
  return { signal: AbortSignal.any([parent, controller.signal, ...(credential ? [credential] : [])]), close: () => clearTimeout(timer) };
}
