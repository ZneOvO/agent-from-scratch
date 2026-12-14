import { randomUUID } from 'node:crypto';
import { ModelRequestSchema, ModelResponseSchema, SessionSubmissionResponseSchema, SubmissionSnapshotSchema } from '@agent-learning/contracts';
import type { EvaluationReport, SessionArchive, SessionSubmissionResponse, SubmissionReport, SubmissionSnapshot, SubmitSessionWorksRequest } from '@agent-learning/contracts';
import { configurationFingerprint, deepFreeze, expandArchiveEvidence } from '../../../../packages/authoring/src';
import { ArchivedCallSchema, ArchivedReportSchema, ArchivedRequestSchema } from './authentication';
import type { ArchiveAuthenticator } from './authentication';
import { AgentSessionCoordinator, SessionFault, digest } from './coordinator';

/** n04 injects a pure check over fixed, server-authenticated works. No runtime/evaluation handle. */
export interface SessionSubmissionCheck { report: SubmissionReport; evaluationReport: EvaluationReport | null }
export interface SessionSubmissionService { check(snapshot: Readonly<SubmissionSnapshot>): SessionSubmissionCheck | Promise<SessionSubmissionCheck> }
export class SessionSubmissions {
  private readonly snapshots = new Map<string, { principal: string; response: SessionSubmissionResponse }>();
  private readonly commands = new Map<string, { digest: string; result: Promise<SessionSubmissionResponse> }>();
  constructor(private readonly coordinator: AgentSessionCoordinator, private readonly authenticate: () => Promise<ArchiveAuthenticator>, private readonly service: SessionSubmissionService | undefined) {}
  submit(principal: string, body: SubmitSessionWorksRequest): Promise<SessionSubmissionResponse> {
    const key = `${principal}/${body.commandId}`, fingerprint = digest(body), prior = this.commands.get(key);
    if (prior) { if (prior.digest !== fingerprint) throw new SessionFault('SESSION_COMMAND_CONFLICT'); return prior.result; }
    if (!this.service) throw new SessionFault('SESSION_NOT_SAVED', 503, null, 'The course submission service has not been registered.');
    if (this.coordinator.workspaceStatus(principal, body.workspaceId).active) throw new SessionFault('SESSION_WORKSPACE_ACTIVE');
    const archives = ['arithmetic', 'conditionals'].map(topic => { const ref = body[topic as 'arithmetic' | 'conditionals']; return this.coordinator.read(principal, body.workspaceId, ref.agentSessionId).archive; });
    const result = this.build(body, archives).then(async snapshot => {
      const checked = await this.service!.check(deepFreeze(structuredClone(snapshot)));
      const response = SessionSubmissionResponseSchema.parse({ schemaVersion: '1.0.0', snapshot, ...checked });
      this.snapshots.set(snapshot.submissionId, { principal, response: structuredClone(response) }); return structuredClone(response);
    });
    void result.catch(() => {}); this.commands.set(key, { digest: fingerprint, result }); return result;
  }
  private async build(body: SubmitSessionWorksRequest, archives: SessionArchive[]): Promise<SubmissionSnapshot> {
    const authentication = await this.authenticate();
    const works = await Promise.all((['arithmetic', 'conditionals'] as const).map(async (topic, index) => {
      const reference = body[topic], archive = archives[index]!;
      if (archive.session.topic !== topic) throw new SessionFault('SESSION_SCOPE');
      const verified = await authentication.verify(archive), ids = new Set(verified.verifiedEnvelopeIds);
      // The snapshot keeps every selected item in full signed form, as the course evaluator reads it.
      const evidence = expandArchiveEvidence(archive).filter(item => ids.has(item.envelope.payload.envelopeId));
      const report = (runId: string) => {
        const item = evidence.find(item => item.envelope.payload.kind === 'report' && item.envelope.payload.runId === runId);
        if (!item) {
          const claimed = archive.evidence.some(candidate => candidate.envelope.payload.kind === 'report' && candidate.envelope.payload.runId === runId);
          throw new SessionFault(claimed ? 'SESSION_EVIDENCE_INVALID' : 'SESSION_NOT_SAVED', 409, null, claimed ? 'The selected report failed archive verification.' : 'The selected Run has no complete saved terminal report; delivery is not ready.');
        }
        const data = ArchivedReportSchema.parse(item.content); if (data.report.status !== 'completed') throw new SessionFault('SESSION_NOT_SAVED'); return data;
      };
      const final = report(reference.finalRunId), exercise = report(reference.exerciseRunId);
      const response = (runId: string) => {
        const groups = archive.history.groups.filter(group => group.runId === runId && group.kind === 'answer' && !verified.archive.history.unverifiableGroupIds.includes(group.messageGroupId));
        const group = groups.at(-1); if (!group) throw new SessionFault(archive.history.groups.some(candidate => candidate.runId === runId && candidate.kind === 'answer') ? 'SESSION_EVIDENCE_INVALID' : 'SESSION_NOT_SAVED');
        const call = evidence.find(item => item.envelope.payload.kind === 'call' && item.envelope.payload.runId === runId && item.envelope.payload.callId === group.callId);
        const proof = evidence.find(item => item.envelope.payload.kind === 'request' && item.envelope.payload.runId === runId && item.envelope.payload.callId === group.callId);
        if (!call || !proof) {
          const unverified = ['call', 'request'].some(kind => !evidence.some(item => item.envelope.payload.kind === kind && item.envelope.payload.runId === runId && item.envelope.payload.callId === group.callId) && archive.evidence.some(item => item.envelope.payload.kind === kind && item.envelope.payload.runId === runId && item.envelope.payload.callId === group.callId));
          throw new SessionFault(unverified ? 'SESSION_EVIDENCE_INVALID' : 'SESSION_NOT_SAVED', 409, null, unverified ? 'The selected model record failed verification.' : 'The selected output has not saved its complete model record and request; delivery is not ready.');
        }
        const data = ArchivedCallSchema.parse(call.content), request = ArchivedRequestSchema.parse(proof.content);
        const output = ModelResponseSchema.parse(data.response);
        if (output.callId !== group.callId || output.message.tool_calls?.length || !output.message.content) throw new SessionFault('SESSION_NOT_SAVED');
        return { response: output, request: ModelRequestSchema.parse(request.request), callId: group.callId };
      };
      const finalOutput = response(reference.finalRunId), exerciseOutput = response(reference.exerciseRunId);
      if (await configurationFingerprint(final.configuration) !== body.configurationFingerprint || await configurationFingerprint(exercise.configuration) !== body.configurationFingerprint) throw new SessionFault('SESSION_EVIDENCE_INVALID');
      for (const selected of [reference.finalRunId, reference.exerciseRunId]) if (evidence.filter(item => item.envelope.payload.runId === selected).some(item => item.envelope.payload.configurationFingerprint !== body.configurationFingerprint)) throw new SessionFault('SESSION_EVIDENCE_INVALID');
      return { configuration: final.configuration, work: { topic, agentSessionId: archive.session.agentSessionId, finalRunId: reference.finalRunId, exerciseRunId: reference.exerciseRunId, finalCallId: finalOutput.callId, exerciseCallId: exerciseOutput.callId, finalOutput: finalOutput.response.message.content!, exerciseOutput: exerciseOutput.response.message.content!, configurationFingerprint: body.configurationFingerprint, finalReport: final.report, exerciseReport: exercise.report, finalRequest: finalOutput.request, finalResponse: finalOutput.response, exerciseResponse: exerciseOutput.response, history: verified.archive.history, evidence } };
    }));
    if (await configurationFingerprint(works[0]!.configuration) !== await configurationFingerprint(works[1]!.configuration)) throw new SessionFault('SESSION_EVIDENCE_INVALID');
    const configuration = works[0]!.configuration;
    return SubmissionSnapshotSchema.parse({ schemaVersion: '1.0.0', submissionId: randomUUID(), commandId: body.commandId, workspaceId: body.workspaceId, levelId: configuration.levelId, configurationFingerprint: body.configurationFingerprint, solution: configuration.solution, program: configuration.program, bindings: configuration.solution.bindings, limits: configuration.limits, createdAt: new Date().toISOString(), arithmetic: works[0]!.work, conditionals: works[1]!.work });
  }
  read(principal: string, workspaceId: string, id: string) { const saved = this.snapshots.get(id); if (!saved || saved.principal !== principal || saved.response.snapshot.workspaceId !== workspaceId) throw new SessionFault('SESSION_SCOPE', 404); return structuredClone(saved.response); }
}
