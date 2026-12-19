// 会话关卡的交付检查入口：按选中的运行从存档里取材料，核对记录自身对得上，固定成一份快照，再交给这一关的检查规则。
// 选哪几次运行由关卡定义说明（packages/levels/src/session-level.ts），规则在 packages/evaluation。不调用模型。
import { ArchivedCallSchema, ArchivedReportSchema, ArchivedRequestSchema, ModelRequestSchema, ModelResponseSchema, SessionSubmissionResponseSchema, SubmissionSnapshotSchema } from '@agent-learning/contracts';
import type { SessionArchive, SessionDeliverySelection, SessionSubmissionResponse, SessionSubmissionService, SubmissionSnapshot } from '@agent-learning/contracts';
import { configurationFingerprint, deepFreeze, expandArchiveEvidence } from '../../../../packages/authoring/src';
import type { SessionLevelDefinition } from '../../../../packages/levels/src/session-level';
import type { EvidenceRecorder } from './session-evidence';
import { SessionFault } from './session-control';
import type { SessionDeliveryExtras } from './session-control';

export function createSessionDelivery(recorder: EvidenceRecorder, service: SessionSubmissionService) {
  /** 一份作品：一个会话，加上选出来的几次运行。 */
  async function work(selection: SessionDeliverySelection, picked: SessionDeliverySelection['works'][number], archive: SessionArchive, roles: readonly string[]) {
    if (archive.session.topic !== picked.topic) throw new SessionFault('SESSION_SCOPE');
    const verified = await recorder.verify(archive), ids = new Set(verified.verifiedEnvelopeIds), fingerprint = selection.configurationFingerprint;
    // 快照里的记录都写全，检查规则直接读。
    const evidence = expandArchiveEvidence(archive).filter(item => ids.has(item.envelope.payload.envelopeId));
    type Kind = typeof evidence[number]['envelope']['payload']['kind'];
    const find = (items: readonly { envelope: { payload: { kind: Kind; runId: string; callId: string | null } } }[], kind: Kind, runId: string, callId?: string) => items.find(item => item.envelope.payload.kind === kind && item.envelope.payload.runId === runId && (callId === undefined || item.envelope.payload.callId === callId));
    /** 存档里有、但核对没通过，和根本没有，是两种说法。 */
    const missing = (claimed: boolean, what: string) => new SessionFault(claimed ? 'SESSION_EVIDENCE_INVALID' : 'SESSION_NOT_SAVED', 409, claimed ? `The selected ${what} failed archive verification.` : `The selected ${what} is not completely saved; delivery is not ready.`);
    const configurations = [];
    const runs = [];
    for (const role of roles) {
      const runId = picked.runs[role]; if (!runId) throw new SessionFault('SESSION_NOT_SAVED', 409, `No run is selected for ${role}.`);
      const reportItem = find(evidence, 'report', runId); if (!reportItem) throw missing(!!find(archive.evidence, 'report', runId), 'report');
      const { report, configuration } = ArchivedReportSchema.parse((reportItem as typeof evidence[number]).content); if (report.status !== 'completed') throw new SessionFault('SESSION_NOT_SAVED');
      const answers = archive.history.groups.filter(group => group.runId === runId && group.kind === 'answer'), group = answers.filter(item => !verified.unverifiableGroupIds.includes(item.messageGroupId)).at(-1);
      if (!group) throw missing(answers.length > 0, 'answer');
      const call = find(evidence, 'call', runId, group.callId), proof = find(evidence, 'request', runId, group.callId);
      if (!call || !proof) throw missing((['call', 'request'] as const).some(kind => !find(evidence, kind, runId, group.callId) && !!find(archive.evidence, kind, runId, group.callId)), 'model record');
      const response = ModelResponseSchema.parse(ArchivedCallSchema.parse((call as typeof evidence[number]).content).response), request = ModelRequestSchema.parse(ArchivedRequestSchema.parse((proof as typeof evidence[number]).content).request);
      if (response.callId !== group.callId || response.message.tool_calls?.length || !response.message.content) throw new SessionFault('SESSION_NOT_SAVED');
      // 作品只能用一个方案做：这次运行的每条记录都要是它。
      if (await configurationFingerprint(configuration) !== fingerprint || evidence.some(item => item.envelope.payload.runId === runId && item.envelope.payload.configurationFingerprint !== fingerprint)) throw new SessionFault('SESSION_EVIDENCE_INVALID');
      configurations.push(configuration); runs.push({ role, runId, callId: group.callId, output: response.message.content, report, request, response });
    }
    return { configuration: configurations[0]!, work: { topic: picked.topic, agentSessionId: archive.session.agentSessionId, configurationFingerprint: fingerprint, runs, history: { ...archive.history, unverifiableGroupIds: verified.unverifiableGroupIds }, evidence } };
  }
  return async (definition: SessionLevelDefinition, selection: SessionDeliverySelection, archives: readonly SessionArchive[], workspaceId: string, extras: SessionDeliveryExtras = {}): Promise<SessionSubmissionResponse> => {
    const roles = definition.delivery.runs.map(run => run.role);
    const works = await Promise.all(definition.topics.map(topic => {
      const picked = selection.works.find(item => item.topic === topic.id), archive = archives.find(item => item.session.agentSessionId === picked?.agentSessionId);
      if (!picked || !archive) throw new SessionFault('SESSION_SCOPE', 404); return work(selection, picked, archive, roles);
    }));
    const { configuration } = works[0]!;
    const snapshot: SubmissionSnapshot = SubmissionSnapshotSchema.parse({ schemaVersion: '1.0.0', submissionId: crypto.randomUUID(), workspaceId, levelId: configuration.levelId, configurationFingerprint: selection.configurationFingerprint, solution: configuration.solution, program: configuration.program, bindings: configuration.solution.bindings, limits: configuration.limits, createdAt: new Date().toISOString(), works: works.map(item => item.work), ...(extras.memory ? { memory: extras.memory } : {}), ...(extras.project ? { project: extras.project } : {}) });
    return SessionSubmissionResponseSchema.parse({ schemaVersion: '1.0.0', snapshot, ...await service.check(deepFreeze(structuredClone(snapshot))) });
  };
}
