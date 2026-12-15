// 从 apps/server/src/agent-sessions/authentication.ts 搬来，去掉了签名：
// - 不再有本机密钥文件，也不再算 HMAC。信封的结构原样保留，交付检查要读它。
// - algorithm 写 'none'，keyId 写 'unsigned'，authenticationTag 写信封内容的 SHA-256 摘要。它只是摘要，不是签名，阶段 6 合并协议时再去掉这三个字段。
// - 恢复时直接接受本地存档：不看密钥和标签，旧的带签名的条目也接受。
//   存档自身对不上（内容摘要、归属、来源标记、调用和消息组前后不一致）时，仍按原规则标成不可用于交付。
// - "已取消的开始命令"只记在内存里。页面一刷新，后端重新开始，没发出去的开始命令也跟着没了。
import { z } from 'zod';
import { ArchivedCallSchema, ArchivedGroupSchema, ArchivedReportSchema, ArchivedRequestSchema, AuthenticatedArchiveContentSchema, ModelRequestSchema, ModelResponseSchema, SessionConfigurationSnapshotSchema, ToolResultSchema, projectToolResult, sha256Hex } from '@agent-learning/contracts';
import type { AuthenticatedEvidenceEnvelope, Diagnostic, EvidenceSource, JsonObject, JsonValue, SessionArchive, SessionConfigurationSnapshot, SessionExecutionIdentity } from '@agent-learning/contracts';
import { archiveConfigurations, compactSessionArchive, configurationFingerprint, expandEvidence, sessionContentDigest } from '../../../../packages/authoring/src';
import { stableJson } from '../../../../packages/capabilities/src/schema';

const configuration = SessionConfigurationSnapshotSchema;
// The same contents without their configuration, which verify() checks once per distinct configuration.
const ArchivedCallBodySchema = ArchivedCallSchema.omit({ configuration: true }), ArchivedGroupBodySchema = ArchivedGroupSchema.omit({ configuration: true });
const ArchivedRequestBodySchema = ArchivedRequestSchema.omit({ configuration: true }), ArchivedReportBodySchema = ArchivedReportSchema.omit({ configuration: true });
type ArchivedCallBody = z.infer<typeof ArchivedCallBodySchema>; type ArchivedGroupBody = z.infer<typeof ArchivedGroupBodySchema>; type ArchivedRequestBody = z.infer<typeof ArchivedRequestBodySchema>;
type ArchivedBody = ArchivedCallBody | ArchivedGroupBody | ArchivedRequestBody | z.infer<typeof ArchivedReportBodySchema>;
export type ArchiveContent = z.infer<typeof AuthenticatedArchiveContentSchema>;
const diagnostic = (message: string): Diagnostic => ({ code: 'SESSION_EVIDENCE_INVALID', message, source: 'protocol', severity: 'warning', retryable: false, path: [] });
const bytesDigest = (value: unknown) => sha256Hex(JSON.stringify(value));
export function asContent(value: unknown): JsonObject { return AuthenticatedArchiveContentSchema.shape.content.parse(value); }

export const UNSIGNED_KEY_ID = 'unsigned';
/** 不签名的证据记录器。origin 是这台后端的来源标记：真实模型是 real，测试替身是 test。 */
export function createEvidenceRecorder(origin: 'real' | 'test') {
  const cancellations = new Set<string>();
  async function rememberCancelledStart(identity: string) { cancellations.add(identity); }
  const tag = (payload: AuthenticatedEvidenceEnvelope['payload']) => sha256Hex(stableJson(payload));
  async function issue(identity: SessionExecutionIdentity, snapshot: SessionConfigurationSnapshot, kind: AuthenticatedEvidenceEnvelope['payload']['kind'], content: JsonObject, association: { groupId?: string; callId?: string; groupIds?: string[]; parents?: string[] } = {}): Promise<ArchiveContent> {
    const payload: AuthenticatedEvidenceEnvelope['payload'] = { ...identity, schemaVersion: '1.0.0', envelopeId: crypto.randomUUID(), kind, origin, messageGroupId: association.groupId ?? null, callId: association.callId ?? null,
      contentDigest: await sessionContentDigest(content), requestGroupIds: association.groupIds ?? [], parentEnvelopeIds: association.parents ?? [], program: snapshot.program, bindings: snapshot.solution.bindings, limits: snapshot.limits, issuedAt: new Date().toISOString() };
    return AuthenticatedArchiveContentSchema.parse({ envelope: { payload, algorithm: 'none', keyId: UNSIGNED_KEY_ID, authenticationTag: tag(payload) }, content });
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
            const tools = group.messages.filter(message => message.role === 'tool');
            if (tools.length !== group.sourceCallIds.length) throw Error('Tool group is incomplete');
            group.sourceCallIds.forEach((callId, index) => { const result = ToolResultSchema.parse(findCall(callId).response); if (tools[index]!.tool_call_id !== result.tool_call_id || tools[index]!.content !== projectToolResult(result)) throw Error('Tool message differs from its actual result'); });
          }
        } catch { sources = false; }
        if (!parents || !groups || !sources) { verified.delete(id); invalid.add(id); changed = true; }
      }
    }
    const trustedGroups = new Set([...verified.values()].filter(item => item.payload.kind === 'group').map(item => item.payload.messageGroupId));
    // The restored archive is always returned compact, also when older full-form items were uploaded.
    const restored = compactSessionArchive(structuredClone(archive));
    restored.history.unverifiableGroupIds = restored.history.groups.filter(group => !trustedGroups.has(group.messageGroupId)).map(group => group.messageGroupId);
    restored.inputs = restored.inputs.map(input => ['pending', 'pendingSubmit'].includes(input.state) ? { ...input, state: 'paused' as const } : input);
    const records = [...verified.values()].filter(item => item.payload.kind === 'call').map(item => item.body as ArchivedCallBody);
    const source: EvidenceSource = { getCallRecords: runId => structuredClone(records.filter(item => item.record.runId === runId).map(item => item.record)), readContent: ref => {
      for (const item of records) {
        if (stableJson(item.record.requestRef) === stableJson(ref)) return structuredClone(item.request) as JsonValue;
        if (stableJson(item.record.resultRef) === stableJson(ref)) return structuredClone(item.response) as JsonValue;
      }
      return undefined;
    } };
    return { archive: restored, verifiedEnvelopeIds: [...verified.keys()], unverifiableEnvelopeIds: [...invalid], diagnostics: invalid.size || restored.history.unverifiableGroupIds.length ? [diagnostic('Some saved content is inconsistent with itself; readable history was retained.')] : [], source };
  }
  return { issue, verify, keyId: UNSIGNED_KEY_ID, rememberCancelledStart, isCancelledStart: (identity: string) => cancellations.has(identity) };
}
export type EvidenceRecorder = ReturnType<typeof createEvidenceRecorder>;
