import { NonSensitiveJsonSchema, BindingSpecSchema, CallRecordSchema, EvidenceBundleSchema, ModelRequestSchema, ModelResponseSchema, ToolInvocationSchema, ToolResultSchema } from '@agent-learning/contracts';
import { createHash } from 'node:crypto';
import type { CallRecord, EvidenceBundle, EvidenceSource, JsonValue, PreparedRun, RunReport } from '@agent-learning/contracts';
import { canonical, diagnostic, EnvironmentFault, id, now } from './support';

function requireFact(fact: boolean, message: string): asserts fact {
  if (!fact) throw new EnvironmentFault(diagnostic('EVIDENCE_INTEGRITY', message));
}

/** N03 closes only still-sent calls this way. Adapter-finalized/normal completed calls never qualify. */
function isRuntimeCutoff(call: CallRecord, report: RunReport): boolean {
  if (report.status === 'completed' || report.status === 'queued' || report.status === 'running' || !report.endedAt || call.status !== 'incomplete' || call.resultRef !== null || call.finishReason !== null || !call.error || call.completedAt !== report.endedAt) return false;
  const status = call.error.source === 'cancellation' ? 'cancelled' : ['network', 'protocol', 'provider', 'platform', 'environment'].includes(call.error.source) ? 'interrupted' : 'failed';
  return report.status === status && canonical(call.error) === canonical(report.diagnostics.at(-1)) && Date.parse(call.requestedAt) <= Date.parse(report.endedAt);
}

function verifyCutoffEvolution(fixed: CallRecord, observed: CallRecord): void {
  for (const field of ['callId', 'runId', 'agentId', 'activationId', 'bindingId', 'kind', 'origin', 'requestedAt', 'requestRef'] as const) requireFact(canonical(fixed[field]) === canonical(observed[field]), `Cutoff call ${field} differs from its authoritative anchor.`);
  if (observed.status === 'sent') {
    requireFact(observed.completedAt === null && observed.resultRef === null && observed.finishReason === null && observed.error === null, 'An in-flight authoritative call has inconsistent terminal fields.');
  } else {
    // The call's abort/close precedes final report construction. A responsive adapter can
    // record its terminal timestamp before report.endedAt; a held body can do so later.
    requireFact((observed.status === 'completed' || observed.status === 'incomplete') && observed.completedAt !== null && Date.parse(observed.completedAt) >= Date.parse(fixed.requestedAt), 'The authoritative call did not follow a sent-to-terminal transition after its request.');
    requireFact(observed.status === 'completed' ? observed.error === null && observed.resultRef !== null && (observed.kind !== 'model' || !!observed.finishReason) : observed.error !== null, 'The late authoritative terminal state is inconsistent.');
  }
}

/** Cutoff anchors use the existing N04 v1 JSON byte representation, not a new shared digest format. */
function verifyCutoffRequestContent(call: CallRecord, value: JsonValue): void {
  const bytes = Buffer.from(JSON.stringify(value));
  requireFact(call.requestRef.mediaType === 'application/json' && call.requestRef.byteLength === bytes.byteLength && call.requestRef.digest === createHash('sha256').update(bytes).digest('hex'), 'Cutoff request content differs from its fixed N04 JSON reference.');
}

/** Read authoritative content, never model text or browser event caches as proof of a call. */
export function collectCallEvidence(environmentId: string, report: RunReport, source: EvidenceSource, includeRequests = false): EvidenceBundle {
  requireFact(report.endedAt !== null && !['queued', 'running'].includes(report.status), 'Evidence collection requires a terminal runtime report.');
  const observed = source.getCallRecords(report.runId).map(record => CallRecordSchema.parse(record));
  const calls = report.calls.map(record => CallRecordSchema.parse(record));
  requireFact(new Set(observed.map(call => call.callId)).size === observed.length && new Set(calls.map(call => call.callId)).size === calls.length, 'Duplicate authoritative or runtime call identity.');
  requireFact(observed.length === calls.length, 'Report and authoritative call counts differ.');
  const modelResponses: EvidenceBundle['modelResponses'] = [], toolResults: EvidenceBundle['toolResults'] = [];
  const callRequests: JsonValue[] = [];
  for (const call of calls) {
    requireFact(call.runId === report.runId, 'Call belongs to another run.');
    const authoritative = observed.find(record => record.callId === call.callId);
    requireFact(!!authoritative, 'Call has no authoritative record.');
    const cutoff = isRuntimeCutoff(call, report);
    if (cutoff) verifyCutoffEvolution(call, authoritative);
    else requireFact(canonical(call) === canonical(authoritative), 'Call is not the finalized runtime record.');
    const content = source.readContent(call.requestRef);
    requireFact(!!content && typeof content === 'object' && !Array.isArray(content), 'Request content is unavailable.');
    if (cutoff) verifyCutoffRequestContent(call, content);
    const binding = BindingSpecSchema.parse(content.binding);
    requireFact(binding.bindingId === call.bindingId && binding.kind === call.kind, 'Call binding differs from request content.');
    const request = call.kind === 'model' ? ModelRequestSchema.parse(content.request) : ToolInvocationSchema.parse(content.request);
    requireFact(request.bindingId === call.bindingId, 'Request binding differs from call identity.');
    callRequests.push(NonSensitiveJsonSchema.parse({ callId: call.callId, binding, request }));
    if (call.resultRef) {
      const value = source.readContent(call.resultRef);
      requireFact(value !== undefined, 'Result content is unavailable.');
      if (call.kind === 'model') {
        const response = ModelResponseSchema.parse(value);
        requireFact(response.callId === call.callId, 'Model response belongs to another call.');
        requireFact((response.completion === 'complete') === (call.status === 'completed') && response.finishReason === call.finishReason, 'Model completion differs from the authoritative record.');
        modelResponses.push(response);
      } else {
        const result = ToolResultSchema.parse(value);
        requireFact(result.callId === call.callId && 'request' in request && result.tool_call_id === request.request.id, 'Tool result belongs to another invocation.');
        toolResults.push(result);
      }
    } else requireFact(call.status !== 'completed', 'A completed call requires stored result content.');
    requireFact(call.status === 'sent' ? call.completedAt === null : call.completedAt !== null, 'Call completion timestamp is inconsistent.');
  }
  const origins = new Set(calls.map(call => call.origin));
  requireFact(origins.size <= 1, 'An evidence bundle cannot mix test and real calls.');
  return EvidenceBundleSchema.parse({ evidenceId: id(), runId: report.runId, environmentId, origin: calls[0]?.origin ?? 'test', collectedAt: now(), calls, modelResponses, toolResults, artifacts: calls.flatMap(call => call.resultRef ? [call.requestRef, call.resultRef] : [call.requestRef]), observations: includeRequests ? { callRequests } : {} });
}

/** Called before judging, again against the source rather than trusting a supplied bundle. */
export function verifyEvidence(evidence: EvidenceBundle, report: RunReport, prepared: PreparedRun, source: EvidenceSource): void {
  requireFact(evidence.runId === report.runId && evidence.environmentId === prepared.environmentId && report.preparedRunId === prepared.preparedRunId, 'Attempt identities differ.');
  const trusted = collectCallEvidence(prepared.environmentId, report, source, prepared.contextMeasurement === 'wireMessages');
  for (const field of ['calls', 'modelResponses', 'toolResults', 'artifacts'] as const) requireFact(canonical(evidence[field]) === canonical(trusted[field]), `Evidence ${field} differs from authoritative content.`);
  if (prepared.contextMeasurement === 'wireMessages') requireFact(canonical(evidence.observations.callRequests) === canonical(trusted.observations.callRequests), 'Authenticated request observations differ from authoritative content.');
  requireFact(evidence.origin === prepared.evidenceOrigin && (trusted.calls.length === 0 || trusted.origin === prepared.evidenceOrigin), 'Evidence origin differs from the fixed run origin.');
  for (const call of trusted.calls) {
    const request = source.readContent(call.requestRef);
    requireFact(!!request && typeof request === 'object' && !Array.isArray(request), 'Missing request.');
    requireFact(prepared.bindings.some(binding => canonical(binding) === canonical(request.binding)), 'Call used a binding outside the frozen attempt.');
  }
}
