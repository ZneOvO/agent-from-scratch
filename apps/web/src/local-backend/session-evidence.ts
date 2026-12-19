// 会话关卡的运行记录：每条记录是一个信封加内容，不签名。
// 打开会话时核对存档自身对不对得上（内容摘要、归属、来源标记、调用和消息组前后是否一致），对不上的标成不能用来交付，对话照样能看。
import { z } from 'zod';
import { ArchivedCallSchema, ArchivedGroupSchema, ArchivedReportSchema, ArchivedRequestSchema, AuthenticatedArchiveContentSchema, ModelRequestSchema, ModelResponseSchema, SessionConfigurationSnapshotSchema, ToolResultSchema, projectToolResult, sha256Hex } from '@agent-learning/contracts';
import type { AuthenticatedEvidenceEnvelope, JsonObject, SessionArchive, SessionConfigurationSnapshot, SessionExecutionIdentity } from '@agent-learning/contracts';
import { archiveConfigurations, configurationFingerprint, expandEvidence, sessionContentDigest } from '../../../../packages/authoring/src';
import { stableJson } from '../../../../packages/capabilities/src/schema';

const configuration = SessionConfigurationSnapshotSchema;
// The same contents without their configuration, which verify() checks once per distinct configuration.
const ArchivedCallBodySchema = ArchivedCallSchema.omit({ configuration: true }), ArchivedGroupBodySchema = ArchivedGroupSchema.omit({ configuration: true });
const ArchivedRequestBodySchema = ArchivedRequestSchema.omit({ configuration: true }), ArchivedReportBodySchema = ArchivedReportSchema.omit({ configuration: true });
type ArchivedCallBody = z.infer<typeof ArchivedCallBodySchema>; type ArchivedGroupBody = z.infer<typeof ArchivedGroupBodySchema>; type ArchivedRequestBody = z.infer<typeof ArchivedRequestBodySchema>;
type ArchivedBody = ArchivedCallBody | ArchivedGroupBody | ArchivedRequestBody | z.infer<typeof ArchivedReportBodySchema>;
export type ArchiveContent = z.infer<typeof AuthenticatedArchiveContentSchema>;
const bytesDigest = (value: unknown) => sha256Hex(JSON.stringify(value));
export function asContent(value: unknown): JsonObject { return AuthenticatedArchiveContentSchema.shape.content.parse(value); }
/** 没调用就被挡下的请求交回给模型的那条消息：只有一个错误，带错误码。 */
function refusedWithoutCall(content: unknown): boolean {
  if (typeof content !== 'string') return false;
  try { const value: unknown = JSON.parse(content); return !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 1 && typeof (Reflect.get(value, 'error') as { code?: unknown } | undefined)?.code === 'string'; } catch { return false; }
}

/** 记录器。origin 是这台后端的来源标记：真实模型是 real，演示和测试替身是 test。 */
export function createEvidenceRecorder(origin: 'real' | 'test') {
  async function issue(identity: SessionExecutionIdentity, snapshot: SessionConfigurationSnapshot, kind: AuthenticatedEvidenceEnvelope['payload']['kind'], content: JsonObject, association: { groupId?: string; callId?: string; groupIds?: string[]; parents?: string[] } = {}): Promise<ArchiveContent> {
    const payload: AuthenticatedEvidenceEnvelope['payload'] = { ...identity, schemaVersion: '1.0.0', envelopeId: crypto.randomUUID(), kind, origin, messageGroupId: association.groupId ?? null, callId: association.callId ?? null,
      contentDigest: await sessionContentDigest(content), requestGroupIds: association.groupIds ?? [], parentEnvelopeIds: association.parents ?? [], program: snapshot.program, bindings: snapshot.solution.bindings, limits: snapshot.limits, issuedAt: new Date().toISOString() };
    return AuthenticatedArchiveContentSchema.parse({ envelope: { payload }, content });
  }
  async function verify(archive: SessionArchive) {
    // Items may be compact: their configuration is restored from the archive before the digest is
    // checked. Each distinct configuration is parsed and fingerprinted
    // once instead of once per item, and canonical text of shared program/bindings/limits objects is reused.
    const configurations = archiveConfigurations(archive), scope = stableJson({ workspaceId: archive.session.workspaceId, agentSessionId: archive.session.agentSessionId, levelId: archive.session.levelId, topic: archive.session.topic });
    const checkedConfigurations = new WeakMap<object, Promise<{ configuration: SessionConfigurationSnapshot; fingerprint: string }>>(), canonicalText = new WeakMap<object, string>();
    const checkConfiguration = (value: unknown) => {
      if (!value || typeof value !== 'object') return Promise.reject(Error('Original configuration is missing.'));
      let pending = checkedConfigurations.get(value);
      if (!pending) { pending = (async () => { const parsed = configuration.parse(value); return { configuration: parsed, fingerprint: await configurationFingerprint(parsed) }; })(); checkedConfigurations.set(value, pending); }
      return pending;
    };
    const canonical = (value: unknown) => { if (!value || typeof value !== 'object') return stableJson(value); let text = canonicalText.get(value); if (text === undefined) { text = stableJson(value); canonicalText.set(value, text); } return text; };
    const verified = new Map<string, { payload: AuthenticatedEvidenceEnvelope['payload']; body: ArchivedBody }>(), invalid = new Set<string>();
    for (const item of archive.evidence) {
      try {
        const { envelope, content } = expandEvidence(item, configurations), p = envelope.payload;
        if (p.workspaceId !== archive.session.workspaceId || p.agentSessionId !== archive.session.agentSessionId || p.origin !== origin || await sessionContentDigest(content) !== p.contentDigest) throw Error('Archive ownership, origin or digest does not match.');
        const { configuration: original, ...rest } = content;
        const body: ArchivedBody = p.kind === 'call' ? ArchivedCallBodySchema.parse(rest) : p.kind === 'group' ? ArchivedGroupBodySchema.parse(rest) : p.kind === 'request' ? ArchivedRequestBodySchema.parse(rest) : ArchivedReportBodySchema.parse(rest);
        const checked = await checkConfiguration(original);
        if (stableJson(body.session) !== scope) throw Error('Authenticated topic or session scope does not match.');
        if (checked.fingerprint !== p.configurationFingerprint || canonical(checked.configuration.program) !== canonical(p.program) || canonical(checked.configuration.solution.bindings) !== canonical(p.bindings) || canonical(checked.configuration.limits) !== canonical(p.limits)) throw Error('Original configuration does not match.');
        if ('record' in body && (body.record.origin !== origin || body.record.runId !== p.runId || body.record.callId !== p.callId)) throw Error('Call association does not match.');
        if ('group' in body && (stableJson(body.group) !== stableJson(archive.history.groups.find(group => group.messageGroupId === p.messageGroupId)) || await sessionContentDigest(body.group.messages) !== body.group.contentDigest)) throw Error('Group content does not match.');
        if ('report' in body && stableJson(body.report) !== stableJson(archive.reports.find(report => report.runId === p.runId))) throw Error('Report content does not match.');
        if (p.kind === 'call') {
          const call = body as ArchivedCallBody;
          if (call.record.requestRef && bytesDigest(call.request) !== call.record.requestRef.digest) throw Error('Original request reference does not match.');
          if (call.record.resultRef && bytesDigest(call.response) !== call.record.resultRef.digest) throw Error('Original response reference does not match.');
        }
        verified.set(p.envelopeId, { payload: p, body });
      } catch { invalid.add(item.envelope.payload.envelopeId); }
    }
    // Authentication covers the chain, but completeness must also be checked after all contents exist.
    // Removing an item can only make others fail, so indexing each pass reaches the same result.
    let changed = true;
    while (changed) {
      changed = false;
      const groupIds = new Set<string | null>(), calls = new Map<string, ArchivedCallBody>();
      for (const { payload, body } of verified.values()) {
        if (payload.kind === 'group') groupIds.add(payload.messageGroupId);
        const callKey = `${payload.runId}/${payload.callId}`;
        if (payload.kind === 'call' && !calls.has(callKey)) calls.set(callKey, body as ArchivedCallBody);
      }
      for (const [id, item] of verified) {
        const p = item.payload;
        const parents = p.parentEnvelopeIds.every(parent => verified.has(parent));
        const groups = p.requestGroupIds.every(groupId => groupIds.has(groupId));
        let sources = true;
        try {
          const findCall = (callId: string) => { const candidate = calls.get(`${p.runId}/${callId}`); if (!candidate) throw Error('Missing actual call'); return candidate; };
          if (p.kind === 'request') {
            const proof = item.body as ArchivedRequestBody, actual = findCall(p.callId!);
            const request = ModelRequestSchema.parse(asContent(actual.request).request);
            if (stableJson(request) !== stableJson(proof.request) || stableJson(proof.groupIds) !== stableJson(p.requestGroupIds) || stableJson(proof.record) !== stableJson(actual.record)) throw Error('Actual request differs from its signed association');
            for (const groupId of p.requestGroupIds) {
              const group = archive.history.groups.find(group => group.messageGroupId === groupId);
              if (!group || !request.messages.some((_message, index) => stableJson(request.messages.slice(index, index + group.messages.length)) === stableJson(group.messages))) throw Error('Listed historical group was not in the actual request');
            }
          }
          if (p.kind === 'group') {
            const group = (item.body as ArchivedGroupBody).group, actual = findCall(group.callId);
            const response = ModelResponseSchema.parse(actual.response);
            const assistant = group.messages.find(message => message.role === 'assistant');
            if (actual.record.status !== 'completed' || stableJson(response.message) !== stableJson(assistant)) throw Error('Group assistant differs from the actual response');
            // 每条真调用了的结果按顺序对上一条工具消息。没调用就被挡下的请求（第九关的门禁拒绝、超出上限之类）没有调用记录，
            // 它的工具消息只能是一条错误：说“没做”不会让哪件事看起来做过了，判分看做了什么都只认调用记录。
            const tools = group.messages.filter(message => message.role === 'tool'), sourced = group.sourceCallIds.map(callId => ToolResultSchema.parse(findCall(callId).response));
            let next = 0;
            for (const message of tools) {
              const result = sourced[next];
              if (result && message.tool_call_id === result.tool_call_id) { if (message.content !== projectToolResult(result)) throw Error('Tool message differs from its actual result'); next++; }
              else if (!refusedWithoutCall(message.content)) throw Error('Tool message has no actual call');
            }
            if (next !== sourced.length) throw Error('Tool group is incomplete');
          }
        } catch { sources = false; }
        if (!parents || !groups || !sources) { verified.delete(id); invalid.add(id); changed = true; }
      }
    }
    const trustedGroups = new Set([...verified.values()].filter(item => item.payload.kind === 'group').map(item => item.payload.messageGroupId));
    const unverifiableGroupIds = archive.history.groups.filter(group => !trustedGroups.has(group.messageGroupId)).map(group => group.messageGroupId);
    return { verifiedEnvelopeIds: [...verified.keys()], unverifiableEnvelopeIds: [...invalid], unverifiableGroupIds };
  }
  return { issue, verify };
}
export type EvidenceRecorder = ReturnType<typeof createEvidenceRecorder>;
