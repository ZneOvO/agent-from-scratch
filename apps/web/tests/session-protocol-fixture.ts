/** Deterministic HTTP protocol double. No model/provider/network access; counts dispatch barriers. */
import * as C from '@agent-learning/contracts';
import { sessionContentDigest } from "../../../packages/authoring/src";
import { fixtureIncompleteEvaluation, fixtureModelResponse, fixtureProgram, fixtureRunReport, fixtureSolution, fixtureTime } from '../../../packages/contracts/fixtures';
export const version = C.SESSION_CONTROL_VERSION;
export const fingerprint = 'a'.repeat(64);
export const configuration = { levelId: 'session-control', levelVersion: '1.0.0', solution: fixtureSolution, bindingRefs: [], configurationFingerprint: fingerprint, maxModelCalls: 6 };
export const makeSession = (agentSessionId = 'session-a', workspaceId = 'workspace-a'): C.AgentSession => ({ schemaVersion: version, workspaceId, agentSessionId, levelId: 'session-control', name: agentSessionId, topic: 'arithmetic', revision: 0, createdAt: fixtureTime, updatedAt: fixtureTime });
export const makeInput = (session: C.AgentSession): C.SessionInput => ({ workspaceId: session.workspaceId, agentSessionId: session.agentSessionId, inputId: 'input-a', commandId: 'command-a', kind: 'initial', source: 'manual', text: 'learn', state: 'pending', revision: 0, sequence: 1, acceptedAt: fixtureTime, runId: null, consumedByRunId: null, effectiveCallId: null });
export const makeConnection = (session: C.AgentSession): C.SessionConnection => ({ workspaceId: session.workspaceId, agentSessionId: session.agentSessionId, runId: 'run-a', runChainId: 'chain-a', runLeaseFence: 1, configurationFingerprint: fingerprint, connectionGeneration: 1 });
export async function consumptionFor(connection: C.SessionConnection, input: C.SessionInput): Promise<C.InputConsumption> {
  const { connectionGeneration: _generation, ...identity } = connection; void _generation;
  const material = { ...identity, consumptionId: 'consume-' + connection.runId, boundaryId: 'initial', inputs: [{ ...input, state: 'consumed' as const, consumedByRunId: connection.runId }], savedRevision: 0, persisted: true as const };
  return { ...material, digest: await sessionContentDigest(material) };
}
export async function bundleFor(connection: C.SessionConnection, consumption: C.InputConsumption): Promise<C.SessionCheckpointBundle> {
  const { connectionGeneration: _generation, ...identity } = connection; void _generation;
  const messages: C.Message[] = [{ messageId: 'user-a', role: 'user', content: consumption.inputs[0]!.text }, { messageId: 'answer-a', role: 'assistant', content: 'complete answer' }];
  const group: C.SessionMessageGroup = { ...identity, messageGroupId: 'group-' + connection.runId, callId: 'call-a', kind: 'answer', messages, inputIds: consumption.inputs.map(i => i.inputId), sourceCallIds: ['call-a'], parentGroupIds: [], contentDigest: await sessionContentDigest(messages) };
  const material = { ...identity, checkpointId: 'checkpoint-' + connection.runId, expectedRevision: 0, nextRevision: 1, group, consumptions: [consumption] };
  const checkpoint = { ...material, digest: await sessionContentDigest(material) };
  const content = C.NonSensitiveObjectSchema.parse({ request: { messages }, fullText: 'complete source text' });
  const evidence: C.SessionCheckpointBundle['evidence'] = [{ content, envelope: { algorithm: 'HMAC-SHA256', keyId: 'fixture-key', authenticationTag: 'b'.repeat(64), payload: { ...identity, schemaVersion: version, envelopeId: 'envelope-' + connection.runId, kind: 'request', origin: 'test', messageGroupId: group.messageGroupId, callId: 'call-a', contentDigest: await sessionContentDigest(content), requestGroupIds: [], parentEnvelopeIds: [], program: fixtureProgram, bindings: fixtureSolution.bindings, limits: C.sessionControlLimits(), issuedAt: fixtureTime } } }];
  return { checkpoint, evidence, archiveDigest: await sessionContentDigest({ checkpoint, evidence }) };
}
export function submissionFor(arithmetic: C.SessionArchive, conditionals: C.SessionArchive): C.SessionSubmissionResponse {
  const work = (archive: C.SessionArchive) => {
    const runId = archive.history.groups[0]!.runId, callId = archive.history.groups[0]!.callId;
    const report = C.RunReportSchema.parse({ ...fixtureRunReport, runId, calls: [{ callId, runId, agentId: 'agent', activationId: 'activation', bindingId: 'model-main', kind: 'model', origin: 'test', requestedAt: fixtureTime, completedAt: fixtureTime, requestRef: { contentId: 'request-' + runId, digest: 'a'.repeat(64), mediaType: 'application/json', byteLength: 2 }, resultRef: { contentId: 'response-' + runId, digest: 'b'.repeat(64), mediaType: 'application/json', byteLength: 2 }, status: 'completed', finishReason: 'stop', error: null }] });
    const response = { ...fixtureModelResponse, callId };
    return { topic: archive.session.topic, agentSessionId: archive.session.agentSessionId, finalRunId: runId, exerciseRunId: runId, finalCallId: callId, exerciseCallId: callId, finalOutput: 'answer', exerciseOutput: 'practice', configurationFingerprint: fingerprint, finalReport: report, exerciseReport: report, finalRequest: { bindingId: 'model-main', messages: archive.history.messages, maxOutputTokens: 4096, tools: [], requiredCapabilities: [] }, finalResponse: response, exerciseResponse: response, history: archive.history, evidence: archive.evidence };
  };
  const snapshot = C.SubmissionSnapshotSchema.parse({ schemaVersion: version, submissionId: 'grade-a', commandId: 'deliver-a', workspaceId: arithmetic.session.workspaceId, levelId: 'session-control', configurationFingerprint: fingerprint, solution: fixtureSolution, program: fixtureProgram, bindings: fixtureSolution.bindings, limits: C.sessionControlLimits(), createdAt: fixtureTime, arithmetic: work(arithmetic), conditionals: work(conditionals) });
  const evaluation = structuredClone(fixtureIncompleteEvaluation);
  evaluation.evaluationId = snapshot.submissionId; evaluation.snapshot.levelId = snapshot.levelId; evaluation.snapshot.sessionSubmission = snapshot;
  const attempt = { attemptId: 'combined-check', runId: snapshot.arithmetic.finalRunId, startedAt: fixtureTime, endedAt: fixtureTime, judgement: null, evidence: null, cleanup: null, diagnostics: [] };
  evaluation.slots[0]!.attempts = [attempt]; evaluation.slots[0]!.acceptedResult = { evaluationId: snapshot.submissionId, slotId: evaluation.slots[0]!.slotId, attemptId: attempt.attemptId, runId: attempt.runId, outcome: 'success', summary: 'Both fixed works passed.', evidenceId: 'combined-evidence', acceptedAt: fixtureTime };
  const evaluationReport = C.EvaluationReportSchema.parse({ ...evaluation, status: 'completed', conclusion: 'passed' });
  const result = (topic: 'arithmetic' | 'conditionals') => ({ topic, agentSessionId: snapshot[topic].agentSessionId, runId: snapshot[topic].finalRunId, status: 'passed', diagnostics: [], freeTextSemanticsVerified: false });
  return C.SessionSubmissionResponseSchema.parse({ schemaVersion: version, snapshot, report: { schemaVersion: version, submissionId: snapshot.submissionId, reportId: 'grade-report', configurationFingerprint: fingerprint, status: 'passed', arithmetic: result('arithmetic'), conditionals: result('conditionals'), createdAt: fixtureTime }, evaluationReport });
}
export class ProtocolService {
  sessions = new Map<string, C.AgentSession>(); inputs = new Map<string, C.SessionInput>(); commands = new Map<string, C.SessionCommandResult>();
  state: C.SessionRunState | null = null; bundle: C.SessionCheckpointBundle | null = null;
  modelCalls = 0; toolCalls = 0; starts = 0; confirms = 0; log: string[] = []; lost = new Set<string>(); restarted = false; holdDispatch = false;
  private sent = new Set<string>();
  private bodies = new Map<string, string>();
  private results = new Map<string, unknown>();
  private lastConsumption: C.InputConsumption | null = null;
  private restored: C.SessionArchive | null = null;
  releaseHeldDispatch(): void {
    this.holdDispatch = false;
    const consumption = this.lastConsumption;
    if (consumption && !this.sent.has(consumption.consumptionId)) { this.sent.add(consumption.consumptionId); this.modelCalls++; for (const input of consumption.inputs) this.inputs.set(input.inputId, { ...input, effectiveCallId: 'call-a' }); }
  }
  private cancelledStarts = new Set<string>();
  response(): C.SessionRunResponse { if (!this.state) throw new Error('missing run'); return { schemaVersion: version, state: structuredClone(this.state), report: null }; }
  private error(code: C.SessionErrorCode, input: C.SessionInput | null = null): Response { return Response.json({ schemaVersion: version, error: { code, commandId: null, diagnostics: [], currentInput: input } }, { status: 409 }); }
  async finishAnswer(): Promise<void> { if (!this.state || !this.lastConsumption) throw new Error('no consumption'); this.bundle = await bundleFor(this.state.connection, this.lastConsumption); this.state.checkpoint = this.bundle.checkpoint; }
  fetch: typeof fetch = async (raw, init) => {
    const url = new URL(String(raw), 'http://local'), body: unknown = init?.body ? JSON.parse(String(init.body)) : undefined;
    const pathname = url.pathname.replace(C.API_PREFIX, ''), parts = pathname.split('/');
    const operation = parts.at(-1)!; this.log.push(`${init?.method} ${pathname}`);
    let result: unknown;
    const commandId = body && typeof body === 'object' && 'commandId' in body ? String(body.commandId) : null;
    if (commandId) {
      const digest = await sessionContentDigest(body);
      if (this.bodies.has(commandId) && this.bodies.get(commandId) !== digest) return this.error('SESSION_COMMAND_CONFLICT');
      this.bodies.set(commandId, digest);
      if (this.results.has(commandId) && !this.holdDispatch) return Response.json(this.results.get(commandId));
    }
    if (pathname.endsWith('/session-run')) result = { schemaVersion: version, workspaceId: parts[2], active: this.restarted || !this.state || ['cancelled', 'completed', 'interrupted', 'failed'].includes(this.state.status) ? null : this.state };
    else if (parts.length === 3 && parts[1] === 'agent-sessions' && init?.method === 'GET') {
      if (this.restarted && !this.restored) return new Response(JSON.stringify({ schemaVersion: version, error: { code: 'SESSION_SCOPE', commandId: null, diagnostics: [], currentInput: null } }), { status: 404 });
      const session = this.sessions.get(parts[2]!)!, groups = this.confirms && this.bundle ? [this.bundle.checkpoint.group] : [];
      result = { schemaVersion: version, archive: { schemaVersion: version, session, history: { workspaceId: session.workspaceId, agentSessionId: session.agentSessionId, revision: session.revision, groups, messages: groups.flatMap(g => g.messages), unverifiableGroupIds: [] }, inputs: [...this.inputs.values()].filter(i => i.agentSessionId === session.agentSessionId), consumptions: this.lastConsumption ? [this.lastConsumption] : [], evidence: this.confirms && this.bundle ? this.bundle.evidence : [], reports: [] } };
      if (this.restored?.session.agentSessionId === session.agentSessionId) result = { schemaVersion: version, archive: { ...this.restored, inputs: [...this.inputs.values()].filter(i => i.agentSessionId === session.agentSessionId) } };
    }
    else if (pathname === '/agent-sessions' && init?.method === 'POST') { const r = C.CreateAgentSessionRequestSchema.parse(body); const s = { ...makeSession(r.agentSessionId, r.workspaceId), name: r.name, topic: r.topic }; this.sessions.set(s.agentSessionId, s); result = s; }
    else if (operation === 'inputs') {
      const r = C.SubmitSessionInputRequestSchema.parse(body); const previous = this.commands.get(r.commandId);
      if (r.connection && this.state && ['completed', 'cancelled', 'interrupted', 'failed'].includes(this.state.status)) return this.error('SESSION_RUN_ENDED');
      if (previous) result = previous;
      else { const input: C.SessionInput = { ...makeInput(this.sessions.get(r.agentSessionId)!), inputId: r.inputId, commandId: r.commandId, text: r.text, kind: r.kind, source: r.source, state: 'pendingSubmit', acceptedAt: null, runId: r.kind === 'supplement' ? r.connection!.runId : null, sequence: this.inputs.size + 1 }; this.inputs.set(input.inputId, input); result = { commandId: r.commandId, state: 'awaitingPersistence', input, diagnostics: [] }; this.commands.set(r.commandId, C.SessionCommandResultSchema.parse(result)); }
    } else if (parts.includes('inputs') && operation === 'confirm') {
      const r = C.ConfirmSessionInputRequestSchema.parse(body), input = this.inputs.get(r.inputId)!;
      if (input.revision !== r.revision || input.sequence !== r.sequence) return this.error('SESSION_REVISION_CONFLICT', input);
      input.state = 'pending'; input.acceptedAt = fixtureTime;
      result = { commandId: r.commandId, state: 'accepted', input, diagnostics: [] }; this.commands.set(r.commandId, C.SessionCommandResultSchema.parse(result));
    } else if (parts.includes('commands')) {
      const prior = this.commands.get(operation), input = prior?.input ? this.inputs.get(prior.input.inputId)! : null;
      result = prior ? { ...prior, input, state: input?.state === 'pendingSubmit' ? 'awaitingPersistence' : 'accepted' } : { commandId: operation, state: 'unknown', input: null, diagnostics: [] };
    }
    else if (operation === 'edit' || operation === 'withdraw') {
      const r = operation === 'edit' ? C.EditSessionInputRequestSchema.parse(body) : C.WithdrawSessionInputRequestSchema.parse(body), input = this.inputs.get(r.inputId)!;
      if (r.connection && this.state && ['completed', 'cancelled', 'interrupted', 'failed'].includes(this.state.status)) return this.error('SESSION_RUN_ENDED');
      if (input.state === 'consumed') return this.error('SESSION_INPUT_CONSUMED', input);
      const next = { ...input, revision: input.revision + 1, ...('text' in r ? { text: String(r.text), state: 'pendingSubmit' as const, acceptedAt: null } : { state: 'withdrawn' as const }) }; this.inputs.set(input.inputId, next); result = { commandId: r.commandId, state: operation === 'edit' ? 'awaitingPersistence' : 'accepted', input: next, diagnostics: [] }; this.commands.set(r.commandId, C.SessionCommandResultSchema.parse(result));
    } else if (operation === 'cancel' && parts.includes('start-commands')) {
      const r = C.CancelSessionStartRequestSchema.parse(body); this.cancelledStarts.add(r.startCommandId);
      if (this.state && !this.restarted) { this.state.status = 'cancelled'; this.state.queuePaused = true; }
      result = { schemaVersion: version, commandId: r.commandId, state: this.restarted ? null : this.state, settled: true };
    } else if (operation === 'runs') {
      const r = C.StartSessionRunRequestSchema.parse(body); if (this.cancelledStarts.has(r.commandId)) return this.error('SESSION_RUN_ENDED'); this.starts++;
      const connection: C.SessionConnection = { workspaceId: r.workspaceId, agentSessionId: r.agentSessionId, runId: 'run-' + this.starts, runChainId: r.runChainId, runLeaseFence: r.runLeaseFence, configurationFingerprint: r.configurationFingerprint, connectionGeneration: r.connectionGeneration };
      const consumption = await consumptionFor(connection, this.inputs.get(r.inputId)!);
      this.lastConsumption = consumption; this.inputs.set(r.inputId, consumption.inputs[0]!);
      this.state = { connection, lease: { ...connection, ownerId: r.ownerId, phase: 'running', expiresAt: fixtureTime }, status: 'running', checkpoint: null, consumption, queuePaused: false }; result = this.response();
      this.commands.set(r.commandId, { commandId: r.commandId, state: 'accepted', input: { ...consumption.inputs[0]!, runId: connection.runId }, diagnostics: [] });
    } else if (operation === 'reconnect') {
      const r = C.ReconnectSessionRunRequestSchema.parse(body); this.state!.connection.connectionGeneration++; this.state!.lease = { ...this.state!.lease, ...this.state!.connection, ownerId: r.ownerId }; this.state!.queuePaused = true;
      for (const input of this.inputs.values()) if (input.kind === 'followUp' && input.state === 'pending') input.state = 'paused'; result = this.response();
    } else if (operation === 'stop' || operation === 'persistence-failure') { const r = operation === 'stop' ? C.StopSessionRunRequestSchema.parse(body) : C.RejectSessionPersistenceRequestSchema.parse(body); if (r.connection.connectionGeneration !== this.state!.connection.connectionGeneration) return this.error('SESSION_CONNECTION_STALE'); this.state!.status = operation === 'stop' ? 'cancelled' : 'interrupted'; this.state!.queuePaused = true; result = this.response(); }
    else if (parts.includes('consumptions') && operation === 'confirm') {
      const r = C.ConfirmConsumptionRequestSchema.parse(body); if (r.connection.connectionGeneration !== this.state!.connection.connectionGeneration) return this.error('SESSION_CONNECTION_STALE');
      if (!this.holdDispatch && !this.sent.has(r.consumptionId)) { this.sent.add(r.consumptionId); this.modelCalls++; for (const input of this.state!.consumption!.inputs) this.inputs.set(input.inputId, { ...input, effectiveCallId: 'call-a' }); } result = this.lastConsumption; this.state!.consumption = null;
    } else if (parts.includes('checkpoints') && operation === 'confirm') {
      const r = C.ConfirmSessionSaveRequestSchema.parse(body); if (r.acknowledgement.connectionGeneration !== this.state!.connection.connectionGeneration) return this.error('SESSION_CONNECTION_STALE');
      if (r.archiveDigest !== this.bundle!.archiveDigest) return this.error('SESSION_SAVE_ACK'); this.confirms++; this.sessions.get(r.acknowledgement.agentSessionId)!.revision = this.bundle!.checkpoint.nextRevision; result = r.acknowledgement; this.state!.checkpoint = null;
    } else if (parts.includes('checkpoints')) result = { schemaVersion: version, connection: this.state!.connection, bundle: this.bundle };
    else if (operation === 'restore') { const r = C.RestoreSessionArchiveRequestSchema.parse(body); const archive = structuredClone(r.archive); archive.inputs = archive.inputs.map(i => ['pending', 'pendingSubmit'].includes(i.state) ? { ...i, state: 'paused' } : i); this.restored = archive; this.sessions.set(archive.session.agentSessionId, archive.session); for (const input of archive.inputs) this.inputs.set(input.inputId, input); this.restarted = true; result = { archive, verifiedEnvelopeIds: archive.evidence.map(e => e.envelope.payload.envelopeId), unverifiableEnvelopeIds: [], diagnostics: [] }; }
    else if (parts.includes('runs')) { if (this.restarted) return this.error('SESSION_RUN_ENDED'); result = this.response(); }
    else throw new Error('fixture unsupported ' + pathname);
    if (commandId) this.results.set(commandId, structuredClone(result));
    const preciseOperation = operation === 'confirm' ? parts.includes('checkpoints') ? 'confirmSave' : parts.includes('consumptions') ? 'confirmConsumption' : 'confirmInput' : operation;
    if (this.lost.delete(preciseOperation) || this.lost.delete(operation)) throw new TypeError('response lost after commit');
    return Response.json(result);
  };
}
