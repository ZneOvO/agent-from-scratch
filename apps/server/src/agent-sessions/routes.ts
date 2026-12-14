import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import * as c from '@agent-learning/contracts';
import type { Session } from '../session';
import { archiveConfigurations, expandEvidence } from '../../../../packages/authoring/src/session-archive';
import { AgentSessionCoordinator, digest, SessionFault } from './coordinator';
import type { SessionSubmissionService } from './submission';
import { SessionSubmissions } from './submission';
import type { ArchiveAuthenticator } from './authentication';

interface RouteOptions {
  app: FastifyInstance; coordinator: AgentSessionCoordinator; sessionOf(request: FastifyRequest): Session;
  noSecret(session: Session, content: unknown): void; authenticate(): Promise<ArchiveAuthenticator>;
  mutation(session: Session): void; submissionService?: SessionSubmissionService;
  compileSession(principal: string, body: c.SessionCompilationRequest): Promise<c.SessionCompilationResponse>;
}
const query = z.strictObject({ workspaceId: c.IdSchema });
export function registerAgentSessionRoutes(options: RouteOptions) {
  const { app, coordinator, sessionOf } = options;
  const submissions = new SessionSubmissions(coordinator, options.authenticate, options.submissionService);
  const uploads = new Map<string, { principal: string; body: z.infer<typeof c.BeginSessionArchiveUploadRequestSchema>; chunks: Map<number, string>; bytes: number; deadline: number }>();
  const path = (key: keyof typeof c.API_ROUTES) => `${c.API_PREFIX}${c.API_ROUTES[key]}`;
  const parse = <T>(schema: z.ZodType<T>, value: unknown): T => { const parsed = schema.safeParse(value); if (!parsed.success) throw new SessionFault('SESSION_SCOPE', 400, null, 'Request schema or version is invalid.'); return parsed.data; };
  const params = (request: FastifyRequest) => parse(z.record(z.string(), c.IdSchema), request.params);
  const match = (request: FastifyRequest, body: unknown) => {
    const data = body as Record<string, unknown>;
    for (const [key, value] of Object.entries(params(request))) {
      if (Object.hasOwn(data, key) && (key === 'index' ? String(data[key]) !== value : data[key] !== value)) throw new SessionFault('SESSION_SCOPE');
      const connection = data.connection ?? data.acknowledgement;
      if (connection && typeof connection === 'object' && Object.hasOwn(connection, key) && Reflect.get(connection, key) !== value) throw new SessionFault('SESSION_SCOPE');
    }
  };
  const post = <T>(key: keyof typeof c.API_ROUTES, schema: z.ZodType<T>, action: (principal: string, body: T, request: FastifyRequest) => unknown) => {
    app.post(path(key), { bodyLimit: c.SESSION_CONTROL_CAPACITY.maxApiBodyBytes }, async (request, reply) => {
      const session = sessionOf(request); options.mutation(session);
      const body = parse(schema, request.body); match(request, body); options.noSecret(session, body);
      const result = await action(session.id, body, request);
      if (result === undefined) { void reply.code(204).send(); return reply; } return result;
    });
  };
  post('compileSession', c.SessionCompilationRequestSchema, (principal, body, request) => {
    const header = request.headers[c.WORKSPACE_ID_HEADER];
    if (header !== undefined && parse(c.WorkspaceIdentityHeaderSchema, header) !== body.workspaceId) throw new SessionFault('SESSION_SCOPE', 400, null, 'Workspace header does not match the preflight body.');
    return options.compileSession(principal, body);
  });
  app.get(path('agentSessions'), request => { const q = parse(c.AgentSessionListQuerySchema, request.query); return coordinator.list(sessionOf(request).id, q.workspaceId, q.levelId); });
  app.get(path('agentSession'), request => { const q = parse(query, request.query); return coordinator.read(sessionOf(request).id, q.workspaceId, params(request).agentSessionId!); });
  post('agentSessions', c.CreateAgentSessionRequestSchema, (principal, body) => coordinator.create(principal, body));
  post('renameAgentSession', c.RenameAgentSessionRequestSchema, (principal, body) => coordinator.rename(principal, body));
  post('deleteAgentSession', c.DeleteAgentSessionRequestSchema, (principal, body) => coordinator.delete(principal, body));
  post('sessionInputs', c.SubmitSessionInputRequestSchema, (principal, body) => coordinator.submit(principal, body));
  post('confirmSessionInput', c.ConfirmSessionInputRequestSchema, (principal, body) => coordinator.confirmInput(principal, body));
  post('editSessionInput', c.EditSessionInputRequestSchema, (principal, body) => coordinator.edit(principal, body, false));
  post('withdrawSessionInput', c.WithdrawSessionInputRequestSchema, (principal, body) => coordinator.edit(principal, body, true));
  app.get(path('sessionCommand'), request => { const q = parse(query.extend({ schemaVersion: z.literal('1.0.0') }), request.query), p = params(request); return coordinator.queryCommand(sessionOf(request).id, q.workspaceId, p.agentSessionId!, p.commandId!); });
  post('sessionRuns', c.StartSessionRunRequestSchema, (principal, body) => coordinator.start(principal, body));
  post('cancelSessionStart', c.CancelSessionStartRequestSchema, (principal, body) => coordinator.cancelStart(principal, body));
  app.get(path('sessionRun'), request => { const q = parse(query, request.query), p = params(request); return coordinator.status(sessionOf(request).id, q.workspaceId, p.agentSessionId!, p.runId!); });
  app.get(path('workspaceSessionRun'), request => { const q = parse(z.strictObject({ workspaceId: c.IdSchema.optional() }), request.query); const p = params(request); if (q.workspaceId && q.workspaceId !== p.workspaceId) throw new SessionFault('SESSION_SCOPE'); return coordinator.workspaceStatus(sessionOf(request).id, p.workspaceId!); });
  post('stopSessionRun', c.StopSessionRunRequestSchema, (principal, body, request) => { const record = coordinator.own(principal, body.workspaceId, body.agentSessionId); return coordinator.command(record, body.commandId, body, () => { if (params(request).runId !== body.connection.runId) throw new SessionFault('SESSION_SCOPE'); return coordinator.stop(principal, body.connection); }); });
  post('reconnectSessionRun', c.ReconnectSessionRunRequestSchema, (principal, body) => coordinator.reconnect(principal, body));
  post('sessionHeartbeat', c.SessionHeartbeatRequestSchema, (principal, body) => coordinator.heartbeat(principal, body.connection));
  const checkpointQuery = z.strictObject({ workspaceId: c.IdSchema, runLeaseFence: z.coerce.number().int().positive(), connectionGeneration: z.coerce.number().int().positive() });
  app.get(path('sessionCheckpoint'), request => {
    const q = parse(checkpointQuery, request.query), p = params(request), principal = sessionOf(request).id;
    const state = coordinator.status(principal, q.workspaceId, p.agentSessionId!, p.runId!).state;
    return coordinator.checkpoint(principal, { ...state.connection, runLeaseFence: q.runLeaseFence, connectionGeneration: q.connectionGeneration }, p.checkpointId!);
  });
  post('confirmSessionSave', c.ConfirmSessionSaveRequestSchema, (principal, body) => coordinator.confirmSave(principal, body));
  post('confirmSessionConsumption', c.ConfirmConsumptionRequestSchema, (principal, body) => coordinator.confirmConsumption(principal, body));
  post('rejectSessionPersistence', c.RejectSessionPersistenceRequestSchema, (principal, body) => coordinator.rejectPersistence(principal, body.connection));
  app.get(path('sessionArchiveContent'), request => { const q = parse(query, request.query), p = params(request), archive = coordinator.read(sessionOf(request).id, q.workspaceId, p.agentSessionId!).archive; const evidence = archive.evidence.find(item => item.envelope.payload.envelopeId === p.envelopeId); if (!evidence) throw new SessionFault('SESSION_SCOPE', 404); return { schemaVersion: '1.0.0', workspaceId: q.workspaceId, agentSessionId: p.agentSessionId!, evidence: expandEvidence(evidence, archiveConfigurations(archive)) }; });
  post('restoreSessionArchive', c.RestoreSessionArchiveRequestSchema, async (principal, body) => coordinator.restore(principal, body.workspaceId, body.agentSessionId, body.archive, body.commandId));
  app.get(path('sessionEvents'), async (request, reply) => {
    const q = parse(c.SessionEventsQuerySchema.extend({ afterSequence: z.coerce.number().int().nonnegative() }), request.query), p = params(request), session = sessionOf(request);
    coordinator.own(session.id, q.workspaceId, p.agentSessionId!);
    if (session.streams.size >= 4) throw new SessionFault('SESSION_QUEUE_FULL', 429);
    reply.hijack(); reply.raw.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    let after = q.afterSequence, closed = false, timer: ReturnType<typeof setTimeout> | undefined;
    const close = () => { if (closed) return; closed = true; if (timer) clearTimeout(timer); session.streams.delete(close); reply.raw.end(); };
    session.streams.add(close); reply.raw.once('close', close);
    const pump = () => {
      if (closed) return;
      try {
        const frame = coordinator.events(sessionOf(request).id, q.workspaceId, p.agentSessionId!, after);
        const writable = reply.raw.write(`id: ${frame.nextSequence}\ndata: ${JSON.stringify(frame)}\n\n`); after = frame.nextSequence;
        if (frame.state && ['completed', 'failed', 'cancelled', 'interrupted'].includes(frame.state.status)) { close(); return; }
        if (!writable) { reply.raw.once('drain', pump); return; }
        timer = setTimeout(pump, 500); timer.unref();
      } catch { close(); }
    }; pump();
  });
  post('submissions', c.SubmitSessionWorksRequestSchema, (principal, body) => submissions.submit(principal, body));
  app.get(path('submission'), request => { const q = parse(query, request.query); return submissions.read(sessionOf(request).id, q.workspaceId, params(request).submissionId!); });
  const getUpload = (principal: string, body: { uploadId: string; workspaceId: string; agentSessionId: string }) => {
    const upload = uploads.get(body.uploadId);
    if (!upload || upload.principal !== principal || upload.body.workspaceId !== body.workspaceId || upload.body.agentSessionId !== body.agentSessionId || upload.deadline < Date.now()) throw new SessionFault('SESSION_SCOPE', 404);
    return upload;
  };
  post('beginSessionArchiveUpload', c.BeginSessionArchiveUploadRequestSchema, (principal, body) => {
    for (const [id, upload] of uploads) if (upload.deadline < Date.now()) uploads.delete(id);
    const previous = uploads.get(body.uploadId);
    if (previous && (previous.principal !== principal || digest(previous.body) !== digest(body))) throw new SessionFault('SESSION_COMMAND_CONFLICT');
    if (!previous && [...uploads.values()].filter(upload => upload.principal === principal).length >= 2) throw new SessionFault('SESSION_QUEUE_FULL', 429);
    if (!previous) uploads.set(body.uploadId, { principal, body, chunks: new Map(), bytes: 0, deadline: Date.now() + 5 * 60_000 });
    return { schemaVersion: '1.0.0', uploadId: body.uploadId, receivedIndices: [...uploads.get(body.uploadId)!.chunks.keys()], complete: false };
  });
  // A chunk can contain escaped Unicode; wire body is independently bounded to 6 MiB.
  app.post(path('sessionArchiveChunk'), { bodyLimit: 6 * c.SESSION_CONTROL_CAPACITY.maxArchiveChunkBytes + 4096 }, request => {
    const session = sessionOf(request); options.mutation(session); const body = parse(c.SessionArchiveChunkRequestSchema, request.body); match(request, body); options.noSecret(session, body);
    const upload = getUpload(session.id, body);
    if (Number(params(request).index) !== body.index || body.index >= upload.body.chunkCount || digest(body.text) !== body.digest) throw new SessionFault('SESSION_EVIDENCE_INVALID');
    const prior = upload.chunks.get(body.index);
    if (prior !== undefined && prior !== body.text) throw new SessionFault('SESSION_COMMAND_CONFLICT');
    const bytes = Buffer.byteLength(body.text);
    if (prior === undefined) { if (upload.bytes + bytes > upload.body.totalBytes) throw new SessionFault('SESSION_INPUT_LIMIT', 413); upload.chunks.set(body.index, body.text); upload.bytes += bytes; }
    return { schemaVersion: '1.0.0', uploadId: body.uploadId, receivedIndices: [...upload.chunks.keys()], complete: false };
  });
  post('completeSessionArchiveUpload', c.CompleteSessionArchiveUploadRequestSchema, async (principal, body, request) => {
    const upload = getUpload(principal, body);
    if (upload.chunks.size !== upload.body.chunkCount || upload.bytes !== upload.body.totalBytes) throw new SessionFault('SESSION_EVIDENCE_INVALID');
    let archive: c.SessionArchive;
    try { archive = c.SessionArchiveSchema.parse(JSON.parse(Array.from({ length: upload.body.chunkCount }, (_, index) => upload.chunks.get(index)!).join(''))); } catch { throw new SessionFault('SESSION_EVIDENCE_INVALID', 400); }
    if (digest(archive) !== upload.body.digest) throw new SessionFault('SESSION_EVIDENCE_INVALID');
    // Chunk boundaries cannot be used to split a known credential past the whole-content gate.
    options.noSecret(sessionOf(request), archive);
    return coordinator.restore(principal, body.workspaceId, body.agentSessionId, archive, body.commandId);
  });
}
