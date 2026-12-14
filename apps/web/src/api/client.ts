import { API_PREFIX, ApiErrorSchema, CompileResponseSchema, ContentResponseSchema, CourseResponseSchema, CredentialResponseSchema, EvaluationResponseSchema, LevelResponseSchema, ObservationResponseSchema, RunResponseSchema, SessionResponseSchema, StartEvaluationResponseSchema, StartRunResponseSchema, TeachingResponseSchema } from '@agent-learning/contracts';
import type { ApiClient, ApiError, BindCredentialRequest, CancelRequest, CompileRequest, CreateSessionRequest, Diagnostic, ObservationResponse, ResumeEvaluationRequest, StartEvaluationRequest, StartRunRequest } from '@agent-learning/contracts';
import type { z } from 'zod';
import { SecretGuard } from '../workspace/privacy';
import { workspaceHttpIdentity, WorkspaceHttpIdentity } from './workspace-identity';
export { HttpSessionApiClient, SessionApiFailure } from './session-client';

export class ApiFailure extends Error {
  constructor(readonly code: ApiError['error']['code'] | 'NETWORK_ERROR' | 'PROTOCOL_ERROR', message: string, readonly diagnostics: readonly Diagnostic[] = [], readonly sessionCondition?: 'missing' | 'expired' | 'restarted') { super(message); }
  get expired(): boolean { return ['SESSION_EXPIRED', 'RUN_EXPIRED', 'EVALUATION_EXPIRED'].includes(this.code); }
}
export interface PlatformSessionHistory { read(): { instance: string | null } | undefined; write(value: { instance: string | null }): void }
const sessionHistoryKey = 'agent-learning-platform-session-v1';
const browserSessionHistory: PlatformSessionHistory = {
  read() { try { const value: unknown = JSON.parse(localStorage.getItem(sessionHistoryKey) ?? 'null'); if (value && typeof value === 'object' && 'instance' in value && (typeof value.instance === 'string' || value.instance === null)) return { instance: value.instance }; } catch { /* Storage may be unavailable. */ } return undefined; },
  write(value) { try { localStorage.setItem(sessionHistoryKey, JSON.stringify(value)); } catch { /* Session remains usable without persistent diagnostics. */ } },
};
const path = (value: string) => encodeURIComponent(value);
/** Same-origin transport only. No model SDK, capability executors, retries of mutations, or fixture imports. */
export class HttpApiClient implements ApiClient {
  constructor(private readonly secrets = new SecretGuard(), private readonly transport: typeof fetch = fetch, private readonly identity: WorkspaceHttpIdentity = workspaceHttpIdentity, private readonly sessionHistory: PlatformSessionHistory = browserSessionHistory) {}
  /** Canvas and legacy Session identities coexist. Scope only this read stream;
   * never replace the shared identity used by Session commands or persistence. */
  observeWorkspace(workspaceId: string): Pick<ApiClient, 'observeRun'> {
    const identity = new WorkspaceHttpIdentity(); identity.set(workspaceId);
    const scoped = new HttpApiClient(this.secrets, this.transport, identity, this.sessionHistory);
    return { observeRun: scoped.observeRun.bind(scoped) };
  }
  private async response(url: string, init: RequestInit): Promise<Response> {
    if (url === '/runs' || url === '/evaluations') await this.identity.ready;
    let response: Response;
    try { response = await this.transport.call(globalThis, `${API_PREFIX}${url}`, { ...init, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...this.identity.headers(), ...init.headers } }); }
    catch (error) { if (init.signal?.aborted) throw error; throw new ApiFailure('NETWORK_ERROR', '连接中断。请检查会话状态后续接；不会自动重新发起模型请求。'); }
    if (!response.ok) {
      const parsed = ApiErrorSchema.safeParse(this.secrets.redact(await response.json().catch(() => null)));
      if (parsed.success) {
        const { code, diagnostics } = parsed.data.error;
        const previous = this.sessionHistory.read(), instance = response.headers.get('X-Agent-Learning-Service-Instance');
        const condition = url === '/session' && code === 'SESSION_EXPIRED' ? previous?.instance && instance && previous.instance !== instance ? 'restarted' : !previous && diagnostics.some(item => item.code === 'SESSION_MISSING') ? 'missing' : 'expired' : undefined;
        throw new ApiFailure(code, diagnostics.map(item => item.message).join('\n') || code, diagnostics, condition);
      }
      throw new ApiFailure('PROTOCOL_ERROR', `服务响应不可用（HTTP ${response.status}）。`);
    }
    return response;
  }
  private async request<T>(url: string, schema: z.ZodType<T>, body?: unknown): Promise<T> {
    const response = await this.response(url, body === undefined ? { method: 'GET' } : { method: 'POST', body: JSON.stringify(body) });
    const parsed = schema.safeParse(this.secrets.redact(await response.json().catch(() => null)));
    if (!parsed.success) throw new ApiFailure('PROTOCOL_ERROR', '服务返回格式与当前版本不兼容。');
    if (url === '/session' || url === '/sessions') this.sessionHistory.write({ instance: response.headers.get('X-Agent-Learning-Service-Instance') });
    return parsed.data;
  }
  createSession(request: CreateSessionRequest) { return this.request('/sessions', SessionResponseSchema, request); }
  getSession() { return this.request('/session', SessionResponseSchema); }
  getCourse(version: string) { return this.request(`/courses/${path(version)}`, CourseResponseSchema); }
  getLevel(levelId: string, version: string) { return this.request(`/levels/${path(levelId)}/${path(version)}`, LevelResponseSchema); }
  getTeaching(contentId: string, version: string) { return this.request(`/teaching/${path(contentId)}/${path(version)}`, TeachingResponseSchema); }
  getHint(contentId: string, version: string) { return this.request(`/hints/${path(contentId)}/${path(version)}`, TeachingResponseSchema); }
  compile(request: CompileRequest) { return this.request('/compile', CompileResponseSchema, request); }
  startRun(request: StartRunRequest) { return this.request('/runs', StartRunResponseSchema, request); }
  getRun(runId: string) { return this.request(`/runs/${path(runId)}`, RunResponseSchema); }
  async getContent(runId: string, contentId: string) {
    const response = await this.request(`/content/${path(contentId)}?runId=${path(runId)}`, ContentResponseSchema);
    if (response.runId !== runId || response.contentRef.contentId !== contentId) throw new ApiFailure('PROTOCOL_ERROR', '内容响应不属于所请求的运行或引用。');
    return response;
  }
  cancelRun(runId: string, request: CancelRequest) { return this.request(`/runs/${path(runId)}/cancel`, RunResponseSchema, request); }
  startEvaluation(request: StartEvaluationRequest) { return this.request('/evaluations', StartEvaluationResponseSchema, request); }
  getEvaluation(evaluationId: string) { return this.request(`/evaluations/${path(evaluationId)}`, EvaluationResponseSchema); }
  resumeEvaluation(evaluationId: string, request: ResumeEvaluationRequest) { return this.request(`/evaluations/${path(evaluationId)}/resume`, EvaluationResponseSchema, request); }
  cancelEvaluation(evaluationId: string, request: CancelRequest) { return this.request(`/evaluations/${path(evaluationId)}/cancel`, EvaluationResponseSchema, request); }
  /** Register renderer-entered credentials for local draft/output redaction without authorizing a target. */
  protectCredential(secret: string): void { this.secrets.remember(secret); }
  bindCredential(request: BindCredentialRequest) { this.protectCredential(request.secret); return this.request('/credentials', CredentialResponseSchema, request); }
  revokeCredential(bindingId: string, request: CancelRequest) { return this.request(`/credentials/${path(bindingId)}/revoke`, CredentialResponseSchema, request); }
  async *observeRun(runId: string, afterSeq: number, signal: AbortSignal): AsyncIterable<ObservationResponse> {
    const response = await this.response(`/runs/${path(runId)}/events?afterSeq=${afterSeq}`, { method: 'GET', signal, headers: { Accept: 'text/event-stream' } });
    if (!response.body || !response.headers.get('content-type')?.includes('text/event-stream')) throw new ApiFailure('PROTOCOL_ERROR', '服务没有返回事件流。');
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      for (;;) {
        const chunk = await reader.read();
        buffer += decoder.decode(chunk.value, { stream: !chunk.done });
        let match: RegExpExecArray | null;
        while ((match = /\r?\n\r?\n/.exec(buffer))) {
          const frame = buffer.slice(0, match.index); buffer = buffer.slice(match.index + match[0].length);
          const data = frame.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).replace(/^ /, '')).join('\n');
          if (!data) continue;
          let value: unknown;
          try { value = this.secrets.redact(JSON.parse(data)); } catch { throw new ApiFailure('PROTOCOL_ERROR', '事件流格式不完整，请续接。'); }
          const parsed = ObservationResponseSchema.safeParse(value);
          if (!parsed.success || parsed.data.observation.runId !== runId) throw new ApiFailure('PROTOCOL_ERROR', '事件流版本或运行身份不匹配。');
          yield parsed.data;
        }
        if (chunk.done) break;
      }
    } finally { await reader.cancel().catch(() => undefined); reader.releaseLock(); }
  }
}
