import * as C from '@agent-learning/contracts';
import type { z } from 'zod';
import { SecretGuard } from '../workspace/privacy';
import { workspaceHttpIdentity } from './workspace-identity';
import type { WorkspaceHttpIdentity } from './workspace-identity';
const REQUEST_TIMEOUT_MS = 15_000;
// Formal submissions include both works and their evidence; observed valid
// responses exceed the control deadline. This is not a UI performance target.
const SUBMISSION_TIMEOUT_MS = 60_000;
export class SessionApiFailure extends Error {
  constructor(readonly detail: z.infer<typeof C.SessionApiErrorSchema>['error'], readonly status = 409) { super(detail.diagnostics.map(d => d.message).join('\n') || detail.code); }
}
/** Uses the existing credential cookie. No credential files or provider SDKs here. */
export class HttpSessionApiClient implements C.SessionApiClient, C.SessionCompilationClient {
  constructor(private readonly secrets = new SecretGuard(), private readonly transport: typeof fetch = fetch, private readonly identity: WorkspaceHttpIdentity = workspaceHttpIdentity, private readonly requestTimeoutMs?: number) {}
  private async bounded<T>(operation: (signal: AbortSignal) => Promise<T>, timeoutMs = this.requestTimeoutMs ?? REQUEST_TIMEOUT_MS): Promise<T> {
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_resolve, reject) => { timer = setTimeout(() => {
      const error = new Error('SESSION_REQUEST_TIMEOUT：等待服务端响应超时，远端操作可能已完成。请再次恢复连接以查询原操作；不会重新执行任务。');
      abort.abort(error); reject(error);
    }, timeoutMs); });
    try { return await Promise.race([operation(abort.signal), timeout]); }
    finally { if (timer) clearTimeout(timer); }
  }
  private url(route: string, scope: object, query = false): string {
    let url = route;
    const remaining = new URLSearchParams();
    for (const [key, value] of Object.entries(scope)) {
      if (url.includes(':' + key)) url = url.replace(':' + key, encodeURIComponent(String(value)));
      else if (query && typeof value !== 'object') remaining.set(key, String(value));
    }
    return C.API_PREFIX + url + (remaining.size ? '?' + remaining : '');
  }
  private async response(route: string, scope: object, body?: unknown, signal?: AbortSignal): Promise<Response> {
    await this.identity.ready;
    const response = await this.transport.call(globalThis, this.url(route, scope, body === undefined), { method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...this.identity.headers() }, ...(body === undefined ? {} : {body: JSON.stringify(body)}), ...(signal ? {signal} : {}) });
    if (!response.ok) { const parsed = C.SessionApiErrorSchema.safeParse(this.secrets.redact(await response.json().catch(() => null))); if (parsed.success) throw new SessionApiFailure(parsed.data.error, response.status); throw new Error('SESSION_HTTP_' + response.status); }
    return response;
  }
  private request<T>(route: string, scope: object, schema: z.ZodType<T>, body?: unknown): Promise<T> {
    const timeoutMs = this.requestTimeoutMs ?? (route === C.API_ROUTES.submissions || route === C.API_ROUTES.submission ? SUBMISSION_TIMEOUT_MS : REQUEST_TIMEOUT_MS);
    return this.bounded(async signal => schema.parse(this.secrets.redact(await (await this.response(route, scope, body, signal)).json())), timeoutMs);
  }
  compileSession(request: C.SessionCompilationRequest): Promise<C.SessionCompilationResponse> { return this.request(C.API_ROUTES.compileSession, request, C.SessionCompilationResponseSchema, request); }
  list(...[request]: Parameters<C.SessionApiClient['list']>): ReturnType<C.SessionApiClient['list']> { return this.request(C.API_ROUTES.agentSessions, request, C.AgentSessionListResponseSchema); }
  read(...[workspaceId, agentSessionId]: Parameters<C.SessionApiClient['read']>): ReturnType<C.SessionApiClient['read']> { return this.request(C.API_ROUTES.agentSession, {workspaceId,agentSessionId}, C.AgentSessionReadResponseSchema); }
  create(...[request]: Parameters<C.SessionApiClient['create']>): ReturnType<C.SessionApiClient['create']> { return this.request(C.API_ROUTES.agentSessions, request, C.AgentSessionSchema, request); }
  rename(...[request]: Parameters<C.SessionApiClient['rename']>): ReturnType<C.SessionApiClient['rename']> { return this.request(C.API_ROUTES.renameAgentSession, request, C.AgentSessionSchema, request); }
  delete(...[request]: Parameters<C.SessionApiClient['delete']>): ReturnType<C.SessionApiClient['delete']> { return this.bounded(signal => this.response(C.API_ROUTES.deleteAgentSession, request, request, signal).then(() => undefined)); }
  submitInput(...[request]: Parameters<C.SessionApiClient['submitInput']>): ReturnType<C.SessionApiClient['submitInput']> { return this.request(C.API_ROUTES.sessionInputs, request, C.SessionCommandResultSchema, request); }
  confirmInput(...[request]: Parameters<C.SessionApiClient['confirmInput']>): ReturnType<C.SessionApiClient['confirmInput']> { return this.request(C.API_ROUTES.confirmSessionInput, request, C.SessionCommandResultSchema, request); }
  editInput(...[request]: Parameters<C.SessionApiClient['editInput']>): ReturnType<C.SessionApiClient['editInput']> { return this.request(C.API_ROUTES.editSessionInput, request, C.SessionCommandResultSchema, request); }
  withdrawInput(...[request]: Parameters<C.SessionApiClient['withdrawInput']>): ReturnType<C.SessionApiClient['withdrawInput']> { return this.request(C.API_ROUTES.withdrawSessionInput, request, C.SessionCommandResultSchema, request); }
  command(...[request]: Parameters<C.SessionApiClient['command']>): ReturnType<C.SessionApiClient['command']> { return this.request(C.API_ROUTES.sessionCommand, request, C.SessionCommandResultSchema); }
  start(...[request]: Parameters<C.SessionApiClient['start']>): ReturnType<C.SessionApiClient['start']> { return this.request(C.API_ROUTES.sessionRuns, request, C.SessionRunResponseSchema, request); }
  cancelStart(...[request]: Parameters<C.SessionApiClient['cancelStart']>): ReturnType<C.SessionApiClient['cancelStart']> { return this.request(C.API_ROUTES.cancelSessionStart, request, C.CancelSessionStartResponseSchema, request); }
  status(...[workspaceId, agentSessionId, runId]: Parameters<C.SessionApiClient['status']>): ReturnType<C.SessionApiClient['status']> { return this.request(C.API_ROUTES.sessionRun, {workspaceId,agentSessionId,runId}, C.SessionRunResponseSchema); }
  workspaceStatus(...[workspaceId]: Parameters<C.SessionApiClient['workspaceStatus']>): ReturnType<C.SessionApiClient['workspaceStatus']> { return this.request(C.API_ROUTES.workspaceSessionRun, {workspaceId}, C.WorkspaceSessionRunResponseSchema); }
  stop(...[request]: Parameters<C.SessionApiClient['stop']>): ReturnType<C.SessionApiClient['stop']> { return this.request(C.API_ROUTES.stopSessionRun, request.connection, C.SessionRunResponseSchema, request); }
  reconnect(...[request]: Parameters<C.SessionApiClient['reconnect']>): ReturnType<C.SessionApiClient['reconnect']> { return this.request(C.API_ROUTES.reconnectSessionRun, request, C.SessionRunResponseSchema, request); }
  heartbeat(...[request]: Parameters<C.SessionApiClient['heartbeat']>): ReturnType<C.SessionApiClient['heartbeat']> { return this.request(C.API_ROUTES.sessionHeartbeat, request.connection, C.SessionRunResponseSchema, request); }
  checkpoint(...[connection, checkpointId]: Parameters<C.SessionApiClient['checkpoint']>): ReturnType<C.SessionApiClient['checkpoint']> { return this.request(C.API_ROUTES.sessionCheckpoint, {workspaceId: connection.workspaceId, agentSessionId: connection.agentSessionId, runId: connection.runId, runLeaseFence: connection.runLeaseFence, connectionGeneration: connection.connectionGeneration, checkpointId}, C.SessionCheckpointResponseSchema); }
  confirmSave(...[request]: Parameters<C.SessionApiClient['confirmSave']>): ReturnType<C.SessionApiClient['confirmSave']> { return this.request(C.API_ROUTES.confirmSessionSave, request.acknowledgement, C.SaveAcknowledgementSchema, request); }
  confirmConsumption(...[request]: Parameters<C.SessionApiClient['confirmConsumption']>): ReturnType<C.SessionApiClient['confirmConsumption']> { return this.request(C.API_ROUTES.confirmSessionConsumption, {...request.connection,consumptionId:request.consumptionId}, C.InputConsumptionSchema, request); }
  rejectPersistence(...[request]: Parameters<C.SessionApiClient['rejectPersistence']>): ReturnType<C.SessionApiClient['rejectPersistence']> { return this.request(C.API_ROUTES.rejectSessionPersistence, request.connection, C.SessionRunResponseSchema, request); }
  archiveContent(...[workspaceId, agentSessionId, envelopeId]: Parameters<C.SessionApiClient['archiveContent']>): ReturnType<C.SessionApiClient['archiveContent']> { return this.request(C.API_ROUTES.sessionArchiveContent, {workspaceId,agentSessionId,envelopeId}, C.SessionArchiveContentResponseSchema); }
  restore(...[request]: Parameters<C.SessionApiClient['restore']>): ReturnType<C.SessionApiClient['restore']> { return this.request(C.API_ROUTES.restoreSessionArchive, request, C.RestoreSessionArchiveResultSchema, request); }
  submitWorks(...[request]: Parameters<C.SessionApiClient['submitWorks']>): ReturnType<C.SessionApiClient['submitWorks']> { return this.request(C.API_ROUTES.submissions, request, C.SessionSubmissionResponseSchema, request); }
  submission(...[workspaceId, submissionId]: Parameters<C.SessionApiClient['submission']>): ReturnType<C.SessionApiClient['submission']> { return this.request(C.API_ROUTES.submission, {workspaceId,submissionId}, C.SessionSubmissionResponseSchema); }
  beginArchiveUpload(...[request]: Parameters<C.SessionApiClient['beginArchiveUpload']>): ReturnType<C.SessionApiClient['beginArchiveUpload']> { return this.request(C.API_ROUTES.beginSessionArchiveUpload, request, C.SessionArchiveUploadResponseSchema, request); }
  uploadArchiveChunk(...[request]: Parameters<C.SessionApiClient['uploadArchiveChunk']>): ReturnType<C.SessionApiClient['uploadArchiveChunk']> { return this.request(C.API_ROUTES.sessionArchiveChunk, request, C.SessionArchiveUploadResponseSchema, request); }
  completeArchiveUpload(...[request]: Parameters<C.SessionApiClient['completeArchiveUpload']>): ReturnType<C.SessionApiClient['completeArchiveUpload']> { return this.request(C.API_ROUTES.completeSessionArchiveUpload, request, C.RestoreSessionArchiveResultSchema, request); }
  async *events(workspaceId: string, agentSessionId: string, afterSequence: number, signal: AbortSignal): AsyncIterable<C.SessionEventsResponse> {
    const response = await this.response(C.API_ROUTES.sessionEvents, {workspaceId, agentSessionId, afterSequence}, undefined, signal);
    if (!response.headers.get('content-type')?.includes('text/event-stream')) { yield C.SessionEventsResponseSchema.parse(await response.json()); return; }
    if (!response.body) throw new Error('SESSION_EVENT_STREAM');
    const reader = response.body.getReader(), decoder = new TextDecoder(); let buffer = '';
    try { for (;;) {
      const chunk = await reader.read(); buffer += decoder.decode(chunk.value, {stream: !chunk.done});
      let match: RegExpExecArray | null;
      while ((match = /\r?\n\r?\n/.exec(buffer))) {
        const frame = buffer.slice(0, match.index); buffer = buffer.slice(match.index + match[0].length);
        const data = frame.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n');
        if (data) { const parsed = C.SessionEventsResponseSchema.parse(this.secrets.redact(JSON.parse(data))); if (parsed.events.some(e => e.identity.workspaceId !== workspaceId || e.identity.agentSessionId !== agentSessionId)) throw new Error('SESSION_SCOPE'); yield parsed; }
      }
      if (chunk.done) break;
    } } finally { await reader.cancel().catch(() => undefined); reader.releaseLock(); }
  }
}
