// 会话关卡的交付检查入口：按选中的作品从存档里取材料，核对记录自身对得上。检查规则在 packages/evaluation。
import { ModelRequestSchema, ModelResponseSchema, SessionSubmissionResponseSchema, SubmissionSnapshotSchema } from '@agent-learning/contracts';
import type { SessionArchive, SessionDeliverySelection, SessionSubmissionResponse, SessionSubmissionService, SubmissionSnapshot } from '@agent-learning/contracts';
import { configurationFingerprint, deepFreeze, expandArchiveEvidence } from '../../../../packages/authoring/src';
import { ArchivedCallSchema, ArchivedReportSchema, ArchivedRequestSchema } from '@agent-learning/contracts';
import type { EvidenceRecorder } from './session-evidence';
import { SessionFault } from './session-control';

/** 把选中的作品固定成一份快照，交给检查规则。不调用模型。 */
export function createSessionDelivery(recorder: EvidenceRecorder, service: SessionSubmissionService) {
  async function build(body: SessionDeliverySelection, archives: SessionArchive[], workspaceId: string): Promise<SubmissionSnapshot> {
    const works = await Promise.all((['arithmetic', 'conditionals'] as const).map(async (topic, index) => {
      const reference = body[topic], archive = archives[index]!;
      if (archive.session.topic !== topic) throw new SessionFault('SESSION_SCOPE');
      const verified = await recorder.verify(archive), ids = new Set(verified.verifiedEnvelopeIds);
      // The snapshot keeps every selected item in full form, as the course evaluator reads it.
      const evidence = expandArchiveEvidence(archive).filter(item => ids.has(item.envelope.payload.envelopeId));
      const report = (runId: string) => {
        const item = evidence.find(item => item.envelope.payload.kind === 'report' && item.envelope.payload.runId === runId);
        if (!item) {
          const claimed = archive.evidence.some(candidate => candidate.envelope.payload.kind === 'report' && candidate.envelope.payload.runId === runId);
          throw new SessionFault(claimed ? 'SESSION_EVIDENCE_INVALID' : 'SESSION_NOT_SAVED', 409, claimed ? 'The selected report failed archive verification.' : 'The selected Run has no complete saved terminal report; delivery is not ready.');
        }
        const data = ArchivedReportSchema.parse(item.content); if (data.report.status !== 'completed') throw new SessionFault('SESSION_NOT_SAVED'); return data;
      };
      const final = report(reference.finalRunId), exercise = report(reference.exerciseRunId);
      const response = (runId: string) => {
        const groups = archive.history.groups.filter(group => group.runId === runId && group.kind === 'answer' && !verified.unverifiableGroupIds.includes(group.messageGroupId));
        const group = groups.at(-1); if (!group) throw new SessionFault(archive.history.groups.some(candidate => candidate.runId === runId && candidate.kind === 'answer') ? 'SESSION_EVIDENCE_INVALID' : 'SESSION_NOT_SAVED');
        const call = evidence.find(item => item.envelope.payload.kind === 'call' && item.envelope.payload.runId === runId && item.envelope.payload.callId === group.callId);
        const proof = evidence.find(item => item.envelope.payload.kind === 'request' && item.envelope.payload.runId === runId && item.envelope.payload.callId === group.callId);
        if (!call || !proof) {
          const unverified = ['call', 'request'].some(kind => !evidence.some(item => item.envelope.payload.kind === kind && item.envelope.payload.runId === runId && item.envelope.payload.callId === group.callId) && archive.evidence.some(item => item.envelope.payload.kind === kind && item.envelope.payload.runId === runId && item.envelope.payload.callId === group.callId));
          throw new SessionFault(unverified ? 'SESSION_EVIDENCE_INVALID' : 'SESSION_NOT_SAVED', 409, unverified ? 'The selected model record failed verification.' : 'The selected output has not saved its complete model record and request; delivery is not ready.');
        }
        const data = ArchivedCallSchema.parse(call.content), request = ArchivedRequestSchema.parse(proof.content);
        const output = ModelResponseSchema.parse(data.response);
        if (output.callId !== group.callId || output.message.tool_calls?.length || !output.message.content) throw new SessionFault('SESSION_NOT_SAVED');
        return { response: output, request: ModelRequestSchema.parse(request.request), callId: group.callId };
      };
      const finalOutput = response(reference.finalRunId), exerciseOutput = response(reference.exerciseRunId);
      if (await configurationFingerprint(final.configuration) !== body.configurationFingerprint || await configurationFingerprint(exercise.configuration) !== body.configurationFingerprint) throw new SessionFault('SESSION_EVIDENCE_INVALID');
      for (const selected of [reference.finalRunId, reference.exerciseRunId]) if (evidence.filter(item => item.envelope.payload.runId === selected).some(item => item.envelope.payload.configurationFingerprint !== body.configurationFingerprint)) throw new SessionFault('SESSION_EVIDENCE_INVALID');
      return { configuration: final.configuration, work: { topic, agentSessionId: archive.session.agentSessionId, finalRunId: reference.finalRunId, exerciseRunId: reference.exerciseRunId, finalCallId: finalOutput.callId, exerciseCallId: exerciseOutput.callId, finalOutput: finalOutput.response.message.content!, exerciseOutput: exerciseOutput.response.message.content!, configurationFingerprint: body.configurationFingerprint, finalReport: final.report, exerciseReport: exercise.report, finalRequest: finalOutput.request, finalResponse: finalOutput.response, exerciseResponse: exerciseOutput.response, history: { ...archive.history, unverifiableGroupIds: verified.unverifiableGroupIds }, evidence } };
    }));
    if (await configurationFingerprint(works[0]!.configuration) !== await configurationFingerprint(works[1]!.configuration)) throw new SessionFault('SESSION_EVIDENCE_INVALID');
    const configuration = works[0]!.configuration;
    return SubmissionSnapshotSchema.parse({ schemaVersion: '1.0.0', submissionId: crypto.randomUUID(), workspaceId, levelId: configuration.levelId, configurationFingerprint: body.configurationFingerprint, solution: configuration.solution, program: configuration.program, bindings: configuration.solution.bindings, limits: configuration.limits, createdAt: new Date().toISOString(), arithmetic: works[0]!.work, conditionals: works[1]!.work });
  }
  return async (selection: SessionDeliverySelection, archives: readonly SessionArchive[], workspaceId: string): Promise<SessionSubmissionResponse> => {
    const chosen = (['arithmetic', 'conditionals'] as const).map(topic => { const archive = archives.find(item => item.session.agentSessionId === selection[topic].agentSessionId); if (!archive) throw new SessionFault('SESSION_SCOPE', 404); return archive; });
    const snapshot = await build(selection, chosen, workspaceId);
    return SessionSubmissionResponseSchema.parse({ schemaVersion: '1.0.0', snapshot, ...await service.check(deepFreeze(structuredClone(snapshot))) });
  };
}
