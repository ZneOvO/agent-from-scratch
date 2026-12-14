import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdir, open, readFile, link, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { AuthenticatedArchiveContentSchema, CallRecordSchema, ModelRequestSchema, ModelResponseSchema, RunReportSchema, SessionConfigurationSnapshotSchema, SessionMessageGroupSchema, ToolResultSchema, projectToolResult } from '@agent-learning/contracts';
import type { AuthenticatedEvidenceEnvelope, Diagnostic, EvidenceSource, JsonObject, JsonValue, SessionArchive, SessionConfigurationSnapshot, SessionExecutionIdentity } from '@agent-learning/contracts';
import { archiveConfigurations, compactSessionArchive, configurationFingerprint, expandEvidence, sessionContentDigest } from '../../../../packages/authoring/src';
import { stableJson } from '../../../../packages/capabilities/src/schema';

const KeySchema = z.strictObject({ version: z.literal(1), keyId: z.string().uuid(), key: z.string().regex(/^[a-f0-9]{64}$/) });
const configuration = SessionConfigurationSnapshotSchema;
export const AuthenticatedSessionScopeSchema = z.strictObject({ workspaceId: z.string(), agentSessionId: z.string(), levelId: z.string(), topic: z.enum(['arithmetic', 'conditionals']) });
const session = AuthenticatedSessionScopeSchema;
/** Signed contents are server-owned, and include original authoring configuration for restart. */
export const ArchivedCallSchema = z.strictObject({ record: CallRecordSchema, request: z.unknown(), response: z.unknown().nullable(), configuration, session });
export const ArchivedGroupSchema = z.strictObject({ group: SessionMessageGroupSchema, configuration, session });
export const ArchivedRequestSchema = z.strictObject({ record: CallRecordSchema, request: ModelRequestSchema, inputIds: z.array(z.string()), groupIds: z.array(z.string()), configuration, session });
export const ArchivedReportSchema = z.strictObject({ report: RunReportSchema, configuration, session });
// The same contents without their configuration, which verify() checks once per distinct configuration.
const ArchivedCallBodySchema = ArchivedCallSchema.omit({ configuration: true }), ArchivedGroupBodySchema = ArchivedGroupSchema.omit({ configuration: true });
const ArchivedRequestBodySchema = ArchivedRequestSchema.omit({ configuration: true }), ArchivedReportBodySchema = ArchivedReportSchema.omit({ configuration: true });
type ArchivedCallBody = z.infer<typeof ArchivedCallBodySchema>; type ArchivedGroupBody = z.infer<typeof ArchivedGroupBodySchema>; type ArchivedRequestBody = z.infer<typeof ArchivedRequestBodySchema>;
type ArchivedBody = ArchivedCallBody | ArchivedGroupBody | ArchivedRequestBody | z.infer<typeof ArchivedReportBodySchema>;
export type ArchiveContent = z.infer<typeof AuthenticatedArchiveContentSchema>;
const diagnostic = (message: string): Diagnostic => ({ code: 'SESSION_EVIDENCE_INVALID', message, source: 'protocol', severity: 'warning', retryable: false, path: [] });
const bytesDigest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function asContent(value: unknown): JsonObject { return AuthenticatedArchiveContentSchema.shape.content.parse(value); }

/** Hard-link publication is exclusive and atomic: another process never reads a partial key. */
async function localKey(directory: string) {
  await mkdir(directory, { recursive: true });
  const destination = join(directory, 'session-authentication-v1.json');
  try { return KeySchema.parse(JSON.parse(await readFile(destination, 'utf8'))); }
  catch (error) { if (!(error && typeof error === 'object' && Reflect.get(error, 'code') === 'ENOENT')) throw error; }
  const candidate = { version: 1 as const, keyId: randomUUID(), key: randomBytes(32).toString('hex') };
  const temporary = join(directory, `.session-key-${randomUUID()}.tmp`);
  const file = await open(temporary, 'wx', 0o600);
  try { await file.writeFile(JSON.stringify(candidate)); await file.sync(); } finally { await file.close(); }
  try { await link(temporary, destination); }
  catch (error) { if (!(error && typeof error === 'object' && Reflect.get(error, 'code') === 'EEXIST')) throw error; }
  finally { await unlink(temporary); }
  return KeySchema.parse(JSON.parse(await readFile(destination, 'utf8')));
}

export async function createArchiveAuthenticator(directory: string, origin: 'real' | 'test') {
  const key = await localKey(directory);
  const cancellationsPath = join(directory, 'session-start-cancellations-v1.jsonl');
  const cancellations = new Set<string>();
  const cancellationWrites = new Map<string, Promise<void>>();
  try { for (const line of (await readFile(cancellationsPath, 'utf8')).split('\n').filter(Boolean)) cancellations.add(z.string().max(500).parse(JSON.parse(line))); }
  catch (error) { if (!(error && typeof error === 'object' && Reflect.get(error, 'code') === 'ENOENT')) throw error; }
  async function rememberCancelledStart(identity: string) {
    const pending = cancellationWrites.get(identity);
    if (pending) return pending;
    if (cancellations.has(identity)) return;
    cancellations.add(identity);
    const write = (async () => {
      try {
        const file = await open(cancellationsPath, 'a', 0o600);
        try { await file.writeFile(`${JSON.stringify(identity)}\n`); await file.sync(); }
        finally { await file.close(); }
      } catch (error) { cancellations.delete(identity); throw error; }
    })();
    cancellationWrites.set(identity, write);
    try { await write; } finally { cancellationWrites.delete(identity); }
  }
  const tag = (payload: AuthenticatedEvidenceEnvelope['payload']) => createHmac('sha256', Buffer.from(key.key, 'hex')).update(stableJson(payload)).digest('hex');
  async function issue(identity: SessionExecutionIdentity, snapshot: SessionConfigurationSnapshot, kind: AuthenticatedEvidenceEnvelope['payload']['kind'], content: JsonObject, association: { groupId?: string; callId?: string; groupIds?: string[]; parents?: string[] } = {}): Promise<ArchiveContent> {
    const payload: AuthenticatedEvidenceEnvelope['payload'] = { ...identity, schemaVersion: '1.0.0', envelopeId: randomUUID(), kind, origin, messageGroupId: association.groupId ?? null, callId: association.callId ?? null,
      contentDigest: await sessionContentDigest(content), requestGroupIds: association.groupIds ?? [], parentEnvelopeIds: association.parents ?? [], program: snapshot.program, bindings: snapshot.solution.bindings, limits: snapshot.limits, issuedAt: new Date().toISOString() };
    return AuthenticatedArchiveContentSchema.parse({ envelope: { payload, algorithm: 'HMAC-SHA256', keyId: key.keyId, authenticationTag: tag(payload) }, content });
  }
  async function verify(archive: SessionArchive) {
    // Items may be compact: their configuration is restored from the archive before the tag and digest are
    // checked, so the same signed bytes are verified. Each distinct configuration is parsed and fingerprinted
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
        if (envelope.keyId !== key.keyId || !timingSafeEqual(Buffer.from(envelope.authenticationTag, 'hex'), Buffer.from(tag(p), 'hex'))) throw Error('Local authentication key or tag does not match.');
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
    return { archive: restored, verifiedEnvelopeIds: [...verified.keys()], unverifiableEnvelopeIds: [...invalid], diagnostics: invalid.size || restored.history.unverifiableGroupIds.length ? [diagnostic('Some content cannot be authenticated with this local installation; readable history was retained.')] : [], source };
  }
  // Authority stays behind this local module; route handlers can only verify uploaded material.
  return { issue, verify, keyId: key.keyId, rememberCancelledStart, isCancelledStart: (identity: string) => cancellations.has(identity) };
}
export type ArchiveAuthenticator = Awaited<ReturnType<typeof createArchiveAuthenticator>>;
