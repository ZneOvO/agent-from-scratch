// 从 apps/server/src/agent-sessions/routes.ts 搬来：第五关的接口，地址、请求和回答的形状都没有变，
// 前端的调用代码不用改。和原文件不一样的地方：
// - 不经过 Fastify，直接登记到本地后端的路由表里。
// - 没有按会话限速：本地后端只有这一个页面在用。
// - 事件流用 ReadableStream 送出去，格式和原来逐帧一致。
import { z } from 'zod';
import * as c from '@agent-learning/contracts';
import { archiveConfigurations, expandEvidence } from '../../../../packages/authoring/src/session-archive';
import { digest, SessionFault } from './session-coordinator';
import type { AgentSessionCoordinator } from './session-coordinator';
import type { SessionSubmissions } from './session-submissions';

export interface SessionCall { url: URL; params: Record<string, string>; body: unknown; signal: AbortSignal | undefined; headers: Headers }
export interface SessionRouteOptions {
  /** bodyBytes：这个接口允许的请求体大小。不填时用本地后端的默认值。 */
  route(method: 'GET' | 'POST', path: string, handler: (call: SessionCall) => unknown, limits?: { bodyBytes: number }): void;
  coordinator: AgentSessionCoordinator; submissions: SessionSubmissions;
  /** 页面会话的 ID。本地后端只有这一个使用者。 */
  principal: string;
  noSecret(content: unknown): void;
  compileSession(body: c.SessionCompilationRequest): Promise<c.SessionCompilationResponse>;
  /** 把一条事件流包成回答。 */
  eventResponse(body: ReadableStream<Uint8Array>): Response;
  /** 没有内容的回答（204）。 */
  empty(): Response;
  closed(): boolean;
}
const query = z.strictObject({ workspaceId: c.IdSchema });
const terminal = ['completed', 'failed', 'cancelled', 'interrupted'];
export function registerSessionRoutes(options: SessionRouteOptions) {
  const { coordinator, submissions, principal } = options;
  const uploads = new Map<string, { body: z.infer<typeof c.BeginSessionArchiveUploadRequestSchema>; chunks: Map<number, string>; bytes: number; deadline: number }>();
  const path = (key: keyof typeof c.API_ROUTES) => c.API_ROUTES[key];
  const parse = <T>(schema: z.ZodType<T>, value: unknown): T => { const parsed = schema.safeParse(value); if (!parsed.success) throw new SessionFault('SESSION_SCOPE', 400, null, 'Request schema or version is invalid.'); return parsed.data; };
  const params = (call: SessionCall) => parse(z.record(z.string(), c.IdSchema), call.params);
  const search = (call: SessionCall) => Object.fromEntries(call.url.searchParams);
  const match = (call: SessionCall, body: unknown) => {
    const data = body as Record<string, unknown>;
    for (const [key, value] of Object.entries(params(call))) {
      if (Object.hasOwn(data, key) && (key === 'index' ? String(data[key]) !== value : data[key] !== value)) throw new SessionFault('SESSION_SCOPE');
      const connection = data.connection ?? data.acknowledgement;
      if (connection && typeof connection === 'object' && Object.hasOwn(connection, key) && Reflect.get(connection, key) !== value) throw new SessionFault('SESSION_SCOPE');
    }
  };
  const limits = { bodyBytes: c.SESSION_CONTROL_CAPACITY.maxApiBodyBytes };
  const get = (key: keyof typeof c.API_ROUTES, action: (call: SessionCall) => unknown) => options.route('GET', path(key), action);
  const post = <T>(key: keyof typeof c.API_ROUTES, schema: z.ZodType<T>, action: (body: T, call: SessionCall) => unknown) => {
    options.route('POST', path(key), async call => {
      const body = parse(schema, call.body); match(call, body); options.noSecret(body);
      const result = await action(body, call);
      return result === undefined ? options.empty() : result;
    }, limits);
  };
  post('compileSession', c.SessionCompilationRequestSchema, (body, call) => {
    const header = call.headers.get(c.WORKSPACE_ID_HEADER);
    if (header !== null && parse(c.WorkspaceIdentityHeaderSchema, header) !== body.workspaceId) throw new SessionFault('SESSION_SCOPE', 400, null, 'Workspace header does not match the preflight body.');
    return options.compileSession(body);
  });
  get('agentSessions', call => { const q = parse(c.AgentSessionListQuerySchema, search(call)); return coordinator.list(principal, q.workspaceId, q.levelId); });
  get('agentSession', call => { const q = parse(query, search(call)); return coordinator.read(principal, q.workspaceId, params(call).agentSessionId!); });
  post('agentSessions', c.CreateAgentSessionRequestSchema, body => coordinator.create(principal, body));
  post('renameAgentSession', c.RenameAgentSessionRequestSchema, body => coordinator.rename(principal, body));
  post('deleteAgentSession', c.DeleteAgentSessionRequestSchema, body => coordinator.delete(principal, body));
  post('sessionInputs', c.SubmitSessionInputRequestSchema, body => coordinator.submit(principal, body));
  post('confirmSessionInput', c.ConfirmSessionInputRequestSchema, body => coordinator.confirmInput(principal, body));
  post('editSessionInput', c.EditSessionInputRequestSchema, body => coordinator.edit(principal, body, false));
  post('withdrawSessionInput', c.WithdrawSessionInputRequestSchema, body => coordinator.edit(principal, body, true));
  get('sessionCommand', call => { const q = parse(query.extend({ schemaVersion: z.literal('1.0.0') }), search(call)), p = params(call); return coordinator.queryCommand(principal, q.workspaceId, p.agentSessionId!, p.commandId!); });
  post('sessionRuns', c.StartSessionRunRequestSchema, body => coordinator.start(principal, body));
  post('cancelSessionStart', c.CancelSessionStartRequestSchema, body => coordinator.cancelStart(principal, body));
  get('sessionRun', call => { const q = parse(query, search(call)), p = params(call); return coordinator.status(principal, q.workspaceId, p.agentSessionId!, p.runId!); });
  get('workspaceSessionRun', call => { const q = parse(z.strictObject({ workspaceId: c.IdSchema.optional() }), search(call)), p = params(call); if (q.workspaceId && q.workspaceId !== p.workspaceId) throw new SessionFault('SESSION_SCOPE'); return coordinator.workspaceStatus(principal, p.workspaceId!); });
  post('stopSessionRun', c.StopSessionRunRequestSchema, (body, call) => { const record = coordinator.own(principal, body.workspaceId, body.agentSessionId); return coordinator.command(record, body.commandId, body, () => { if (params(call).runId !== body.connection.runId) throw new SessionFault('SESSION_SCOPE'); return coordinator.stop(principal, body.connection); }); });
  post('reconnectSessionRun', c.ReconnectSessionRunRequestSchema, body => coordinator.reconnect(principal, body));
  post('sessionHeartbeat', c.SessionHeartbeatRequestSchema, body => coordinator.heartbeat(principal, body.connection));
  const checkpointQuery = z.strictObject({ workspaceId: c.IdSchema, runLeaseFence: z.coerce.number().int().positive(), connectionGeneration: z.coerce.number().int().positive() });
  get('sessionCheckpoint', call => {
    const q = parse(checkpointQuery, search(call)), p = params(call);
    const state = coordinator.status(principal, q.workspaceId, p.agentSessionId!, p.runId!).state;
    return coordinator.checkpoint(principal, { ...state.connection, runLeaseFence: q.runLeaseFence, connectionGeneration: q.connectionGeneration }, p.checkpointId!);
  });
  post('confirmSessionSave', c.ConfirmSessionSaveRequestSchema, body => coordinator.confirmSave(principal, body));
  post('confirmSessionConsumption', c.ConfirmConsumptionRequestSchema, body => coordinator.confirmConsumption(principal, body));
  post('rejectSessionPersistence', c.RejectSessionPersistenceRequestSchema, body => coordinator.rejectPersistence(principal, body.connection));
  get('sessionArchiveContent', call => { const q = parse(query, search(call)), p = params(call), archive = coordinator.read(principal, q.workspaceId, p.agentSessionId!).archive; const evidence = archive.evidence.find(item => item.envelope.payload.envelopeId === p.envelopeId); if (!evidence) throw new SessionFault('SESSION_SCOPE', 404); return { schemaVersion: '1.0.0', workspaceId: q.workspaceId, agentSessionId: p.agentSessionId!, evidence: expandEvidence(evidence, archiveConfigurations(archive)) }; });
  post('restoreSessionArchive', c.RestoreSessionArchiveRequestSchema, body => coordinator.restore(principal, body.workspaceId, body.agentSessionId, body.archive, body.commandId));
  let streams = 0;
  get('sessionEvents', call => {
    const q = parse(c.SessionEventsQuerySchema.extend({ afterSequence: z.coerce.number().int().nonnegative() }), search(call)), p = params(call);
    coordinator.own(principal, q.workspaceId, p.agentSessionId!);
    if (streams >= 4) throw new SessionFault('SESSION_QUEUE_FULL', 429);
    streams++;
    const encoder = new TextEncoder();
    let after = q.afterSequence, ended = false, timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => { if (ended) return; ended = true; streams--; if (timer) clearTimeout(timer); };
    return options.eventResponse(new ReadableStream<Uint8Array>({
      start(controller) {
        const close = () => { if (ended) return; stop(); try { controller.close(); } catch { /* 读的一方已经先关了 */ } };
        const abort = () => { if (ended) return; stop(); try { controller.error(call.signal?.reason ?? new DOMException('The operation was aborted.', 'AbortError')); } catch { /* 同上 */ } };
        if (call.signal?.aborted) { abort(); return; }
        call.signal?.addEventListener('abort', abort, { once: true });
        const pump = () => {
          if (ended) return;
          if (options.closed()) { close(); return; }
          try {
            const frame = coordinator.events(principal, q.workspaceId, p.agentSessionId!, after);
            controller.enqueue(encoder.encode(`id: ${frame.nextSequence}\ndata: ${JSON.stringify(frame)}\n\n`)); after = frame.nextSequence;
            if (frame.state && terminal.includes(frame.state.status)) { close(); return; }
            timer = setTimeout(pump, 500);
          } catch { close(); }
        };
        pump();
      },
      cancel() { stop(); },
    }));
  });
  post('submissions', c.SubmitSessionWorksRequestSchema, body => submissions.submit(principal, body));
  get('submission', call => { const q = parse(query, search(call)); return submissions.read(principal, q.workspaceId, params(call).submissionId!); });
  // 存档太大时分块送回来。页面和后端在同一个进程里，这条路很少用到；阶段 6 合并协议时去掉。
  const getUpload = (body: { uploadId: string; workspaceId: string; agentSessionId: string }) => {
    const upload = uploads.get(body.uploadId);
    if (!upload || upload.body.workspaceId !== body.workspaceId || upload.body.agentSessionId !== body.agentSessionId || upload.deadline < Date.now()) throw new SessionFault('SESSION_SCOPE', 404);
    return upload;
  };
  post('beginSessionArchiveUpload', c.BeginSessionArchiveUploadRequestSchema, body => {
    for (const [id, upload] of uploads) if (upload.deadline < Date.now()) uploads.delete(id);
    const previous = uploads.get(body.uploadId);
    if (previous && digest(previous.body) !== digest(body)) throw new SessionFault('SESSION_COMMAND_CONFLICT');
    if (!previous && uploads.size >= 2) throw new SessionFault('SESSION_QUEUE_FULL', 429);
    if (!previous) uploads.set(body.uploadId, { body, chunks: new Map(), bytes: 0, deadline: Date.now() + 5 * 60_000 });
    return { schemaVersion: '1.0.0', uploadId: body.uploadId, receivedIndices: [...uploads.get(body.uploadId)!.chunks.keys()], complete: false };
  });
  // A chunk can contain escaped Unicode; wire body is independently bounded to 6 MiB.
  options.route('POST', path('sessionArchiveChunk'), call => {
    const body = parse(c.SessionArchiveChunkRequestSchema, call.body); match(call, body); options.noSecret(body);
    const upload = getUpload(body);
    if (Number(params(call).index) !== body.index || body.index >= upload.body.chunkCount || digest(body.text) !== body.digest) throw new SessionFault('SESSION_EVIDENCE_INVALID');
    const prior = upload.chunks.get(body.index);
    if (prior !== undefined && prior !== body.text) throw new SessionFault('SESSION_COMMAND_CONFLICT');
    const bytes = c.utf8ByteLength(body.text);
    if (prior === undefined) { if (upload.bytes + bytes > upload.body.totalBytes) throw new SessionFault('SESSION_INPUT_LIMIT', 413); upload.chunks.set(body.index, body.text); upload.bytes += bytes; }
    return { schemaVersion: '1.0.0', uploadId: body.uploadId, receivedIndices: [...upload.chunks.keys()], complete: false };
  }, { bodyBytes: 6 * c.SESSION_CONTROL_CAPACITY.maxArchiveChunkBytes + 4096 });
  post('completeSessionArchiveUpload', c.CompleteSessionArchiveUploadRequestSchema, body => {
    const upload = getUpload(body);
    if (upload.chunks.size !== upload.body.chunkCount || upload.bytes !== upload.body.totalBytes) throw new SessionFault('SESSION_EVIDENCE_INVALID');
    let archive: c.SessionArchive;
    try { archive = c.SessionArchiveSchema.parse(JSON.parse(Array.from({ length: upload.body.chunkCount }, (_, index) => upload.chunks.get(index)!).join(''))); } catch { throw new SessionFault('SESSION_EVIDENCE_INVALID', 400); }
    if (digest(archive) !== upload.body.digest) throw new SessionFault('SESSION_EVIDENCE_INVALID');
    // Chunk boundaries cannot be used to split a known credential past the whole-content gate.
    options.noSecret(archive);
    return coordinator.restore(principal, body.workspaceId, body.agentSessionId, archive, body.commandId);
  });
}
