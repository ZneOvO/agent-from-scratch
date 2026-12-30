// 页面里的本地后端：回答 /api/v1 的请求，不出网。
// 对外是 fetch 的形状（请求进来，Response 出去）。以后要把它搬进 Worker，只需要换掉传话的那一层。
// 现在实现了第 1–5 关用到的接口。第 6 关以后的关卡还没有接通。
import { z } from 'zod';
import { API_PREFIX, CancelRequestSchema, CanvasCompileRequestSchema, CanvasEvaluateRequestSchema, CanvasFault, CanvasLatestAttemptRequestSchema, CanvasStartRequestSchema, ConnectionScopeSchema, ConnectionTargetSchema, CreateSessionRequestSchema, IdSchema, NonSensitiveJsonSchema, PLATFORM_DEFAULTS, VERSIONS, utf8ByteLength } from '@agent-learning/contracts';
import type { ApiError, ConnectionTarget, CourseManifest, CredentialBindingStatus, Diagnostic, Result, SessionSubmissionService } from '@agent-learning/contracts';
import { stableJson } from '../../../../packages/capabilities/src';
import { createRealIntegrations } from '../../../../packages/integrations/src';
import type { IntegrationHost, TransportCredentials } from '../../../../packages/integrations/src';
import { createCourseRegistration } from '../../../../packages/levels/server';
import type { BackendLevelPackage } from '../../../../packages/levels/server';
import { CANVAS_LEVEL_IDS, getCanvasTaskSet } from '../../../../packages/levels/src/canvas-tasks';
import { getSessionLevel } from '../../../../packages/levels/src/session-levels';
import type { SessionLevelDefinition } from '../../../../packages/levels/src/session-level';
import { CanvasService } from './canvas-service';
import { endpointAllowed } from './endpoint-policy';
import { SavedConnectionSchema } from './connection-schema';
import type { LocalConnection } from './connection-schema';
import { ConnectionSelections } from './connection-selections';
import { createCredentialVault } from './credential-vault';
import { greet } from './greeting';
import { createSessionService } from './session-service';
import type { SessionHooks, SessionService } from './session-service';
import { CanvasStore } from './store';
import type { CanvasStoreOptions } from './store';

export interface LocalBackendOptions {
  /** 这个浏览器的工作区 ID。草稿、第五关存档和第 1–4 关的运行记录都用同一个。 */
  workspaceId: string | (() => Promise<string>);
  /** 课程网页库（read_webpage 的快照）所在的目录。不填时网页库是空的。 */
  webpageLibraryUrl?: string;
  /** 只给测试和体验模式用：换一个宿主。默认是真实宿主，来源是 real。 */
  host?: (credentials: TransportCredentials) => IntegrationHost;
  store?: Pick<CanvasStoreOptions, 'databaseName' | 'claim' | 'maxEvidenceBytes'>;
  now?: () => number;
  /** 只给体验模式用：第 1–4 关都打开，不用先通过前一关，也不用先做练习。 */
  everyLevelOpen?: boolean;
  /** 只给测试和体验模式用：换掉交付检查，或者在调度的节点上停一下。 */
  sessions?: { submissionService?: SessionSubmissionService; hooks?: SessionHooks; extraLevels?: readonly { definition: SessionLevelDefinition; package: BackendLevelPackage }[] };
}
export interface LocalBackend {
  /** 处理一个发往 /api/v1 的请求。 */
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
  /** 这个地址归不归本地后端管。 */
  handles(url: URL): boolean;
  /** 用保管库里没有的密钥给一个已经选好的连接授权。只给页面里的连接保存模块用，不走 fetch。 */
  restore(input: { target: ConnectionTarget; connection: LocalConnection; secret: string }): Promise<{ restored: true; binding: CredentialBindingStatus }>;
  /** 会话关卡。页面直接调用它，不走 /api/v1。 */
  readonly sessions: Pick<SessionService, 'open'>;
  workspaceId(): Promise<string>;
  /** 有没有正在进行的运行或评测。关页面前的提示用它判断。 */
  active(): boolean;
  drain(): Promise<void>;
  close(): Promise<void>;
}

const protocolVersion = VERSIONS.api;
// 页面开着，会话就一直有效；页面关掉或刷新，会话和内存里的 key 一起消失。
// 协议要求填到期时间，这里给一个很远的时间。
const PAGE_SESSION_MS = 365 * 24 * 60 * 60 * 1000;
const live = (status: string) => status === 'queued' || status === 'running' || status === 'preparing';
const issue = (code: string, message: string): Diagnostic => ({ code, message, source: 'configuration', severity: 'error', path: [], retryable: false });
const apiMessages: Record<ApiError['error']['code'], string> = {
  VALIDATION_FAILED: '请求或配置无效，请检查当前方案。', UNSUPPORTED_VERSION: '当前执行版本不受支持。',
  SESSION_EXPIRED: '会话已失效，请刷新页面并重新填写 key。', RUN_EXPIRED: '此运行不属于当前工作区或已经失效。',
  EVALUATION_EXPIRED: '此评测不属于当前工作区或已经失效。', NOT_FOUND: '请求的资源不存在。', FORBIDDEN: '当前页面无权执行此操作。',
  IDEMPOTENCY_CONFLICT: '同一个请求被用在了不同的内容上。请重新操作一次。', CAPACITY_EXCEEDED: '运行队列已满，请等待活动任务结束后再试。',
  RATE_LIMITED: '操作过于频繁，请稍后重试。', INTERNAL_ERROR: '页面内的本地后端未能完成操作，请保留草稿并刷新页面重试。',
};
class HttpFault extends Error {
  constructor(readonly status: number, readonly code: ApiError['error']['code'], readonly diagnostics: Diagnostic[] = [issue(code, apiMessages[code])]) { super(code); }
}
function unwrap<T>(result: Result<T>): T {
  if (result.ok) return result.value;
  throw new HttpFault(400, 'VALIDATION_FAILED', result.diagnostics);
}
function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new HttpFault(400, 'VALIDATION_FAILED', [issue('REQUEST_SCHEMA', '请求字段或版本无效，请检查当前配置。')]);
  return result.data;
}

interface Call { url: URL; method: string; params: Record<string, string>; body: unknown; signal: AbortSignal | undefined; headers: Headers }
type Handler = (call: Call) => unknown;
interface Route { method: 'GET' | 'POST'; pattern: RegExp; names: string[]; handler: Handler }

export function createLocalBackend(options: LocalBackendOptions): LocalBackend {
  const now = options.now ?? Date.now;
  const instance = crypto.randomUUID();
  const vault = createCredentialVault({ now });
  const host = options.host?.(vault.transport) ?? createRealIntegrations(vault.transport, { ...(options.webpageLibraryUrl === undefined ? {} : { webpageLibraryUrl: options.webpageLibraryUrl }), endpointAllowed });
  const extraLevels = options.sessions?.extraLevels ?? [], registration = createCourseRegistration({ extra: extraLevels.map(item => item.package) });
  // 接通了的关卡：画布关和登记过的会话关卡。
  const localLevel = (id: string) => CANVAS_LEVEL_IDS.some(value => value === id) || getSessionLevel(id) !== undefined || extraLevels.some(item => item.definition.level.id === id);
  const session = { id: crypto.randomUUID(), createdAt: now(), bindings: new Set<string>() };
  const expiresAt = new Date(session.createdAt + PAGE_SESSION_MS).toISOString();
  const selections = new ConnectionSelections({
    revoke: (sessionId, bindingId) => { vault.service.revoke(sessionId, bindingId); },
    describe: (sessionId, bindingId) => vault.service.describe(sessionId, bindingId),
    copy: (sessionId, from, to) => { const result = vault.copy(sessionId, from, to); return result.ok ? result.value : null; },
  });
  let closed = false;
  let canvasNow: CanvasService | undefined;
  let ready: Promise<{ workspaceId: string; canvas: CanvasService }> | undefined;
  // 第一次有请求进来时才打开存储：这时页面自己的存储已经建好，工作区 ID 读得到。
  const open = () => ready ??= (async () => {
    const workspaceId = typeof options.workspaceId === 'string' ? options.workspaceId : await options.workspaceId();
    const store = await CanvasStore.open({ ...options.store, workspaceId, origin: host.origin });
    return { workspaceId, canvas: canvasNow = new CanvasService({ store, host, vault, now, ...(options.everyLevelOpen ? { everyLevelOpen: true } : {}) }) };
  })();
  const services = async () => {
    try { return await open(); }
    catch (error) {
      if (error instanceof CanvasFault) throw error;
      throw new HttpFault(500, 'INTERNAL_ERROR', [issue('LOCAL_STORAGE_UNAVAILABLE', '浏览器存储打不开，学习记录没法保存。请检查是否禁用了站点数据，或换一个非隐私窗口再试。')]);
    }
  };

  const noSecret = (value: unknown) => {
    const content = parse(NonSensitiveJsonSchema, value);
    if (stableJson(vault.transport.redactor(session.id).redact(content)) !== stableJson(content)) throw new HttpFault(400, 'VALIDATION_FAILED', [issue('SENSITIVE_CONTENT', '画布或输入里出现了你填过的 API key。请把它删掉再试。')]);
  };
  const identifier = (call: Call, key: string) => parse(IdSchema, call.params[key]);
  const query = (call: Call) => Object.fromEntries(call.url.searchParams);
  const describeSession = () => ({
    protocolVersion, sessionId: session.id, createdAt: new Date(session.createdAt).toISOString(), idleExpiresAt: expiresAt, absoluteExpiresAt: expiresAt,
    activeRuns: [], activeEvaluations: [], credentials: [...session.bindings].map(id => vault.service.describe(session.id, id)),
  });
  const connectionUnlocked = () => { if (canvasNow?.active() || sessionService.active()) throw new CanvasFault('CONNECTION_BUSY', '有运行在进行，现在不能更换模型连接。请等这次运行结束。', 409); };
  const connectionScope = (target: { workspaceId: string; sessionId: string }, workspaceId: string) => {
    if (target.sessionId !== session.id || target.workspaceId !== workspaceId) throw new CanvasFault('CONNECTION_SCOPE', '这个连接操作和当前页面的状态对不上，请刷新页面再试。', 403);
  };
  const bind = (target: ConnectionTarget, connection: LocalConnection, secret: string) => {
    const binding = unwrap(vault.service.bind({ sessionId: session.id, bindingId: target.bindingId, endpoint: connection.endpoint, secret, expiresAt }));
    session.bindings.add(target.bindingId); selections.bound(target, binding); return binding;
  };
  function course(version: string): CourseManifest {
    const found = registration.catalog.getCourse(version);
    if (!found) throw new HttpFault(404, 'NOT_FOUND');
    // 没接通的关卡不放进目录，列在"还没开放"里，免得页面去调用不存在的接口。
    const pending = found.levels.filter(ref => !localLevel(ref.id));
    return {
      ...found, levels: found.levels.filter(ref => localLevel(ref.id)),
      futureRoute: [...pending.map(ref => ({ title: registration.catalog.getLevel(ref.id, ref.version)?.title ?? ref.id, description: '这一关还没做好' })), ...found.futureRoute],
    };
  }
  function level(id: string, version: string) {
    const found = localLevel(id) ? registration.catalog.getLevel(id, version) : undefined;
    if (!found) throw new HttpFault(404, 'NOT_FOUND');
    return found;
  }

  const routes: Route[] = [];
  const route = (method: Route['method'], path: string, handler: Handler) => {
    const names: string[] = [];
    const pattern = new RegExp(`^${path.replace(/:([a-zA-Z]+)/g, (_, name: string) => { names.push(name); return '([^/]+)'; })}$`);
    routes.push({ method, pattern, names, handler });
  };
  const sessionService = createSessionService({
    host, vault, registration, principal: session.id, level, noSecret, now,
    canvasActive: () => !!canvasNow?.active(), closed: () => closed,
    ...(options.sessions?.hooks ? { hooks: options.sessions.hooks } : {}),
    ...(options.sessions?.submissionService ? { submissionService: options.sessions.submissionService } : {}), extraLevels: extraLevels.map(item => item.definition),
  });
  route('GET', '/health', () => ({ status: 'ok', productVersion: VERSIONS.product, protocolVersion }));
  route('POST', '/sessions', call => { parse(CreateSessionRequestSchema, call.body); return describeSession(); });
  route('GET', '/session', () => describeSession());
  route('GET', '/courses/:version', call => ({ protocolVersion, course: course(identifier(call, 'version')) }));
  route('GET', '/levels/:levelId/:version', call => ({ protocolVersion, level: level(identifier(call, 'levelId'), identifier(call, 'version')) }));
  route('GET', '/canvas/workspace', async () => ({ canvasVersion: '2.0.0', workspaceId: (await services()).workspaceId, origin: host.origin }));
  route('GET', '/canvas/levels/:levelId/tasks', async call => {
    const { canvas, workspaceId } = await services();
    const levelId = identifier(call, 'levelId'), taskSet = getCanvasTaskSet(levelId);
    if (!taskSet) throw new CanvasFault('CANVAS_LEVEL', '这一关没有正式题。', 404);
    return { canvasVersion: '2.0.0', taskSet, ...await canvas.levelState(session.id, workspaceId, levelId) };
  });
  route('POST', '/canvas/levels/:levelId/restart', async call => { const { canvas, workspaceId } = await services(); return canvas.restartLevel(session.id, workspaceId, identifier(call, 'levelId')); });
  route('POST', '/canvas/compile', async call => { const body = parse(CanvasCompileRequestSchema, call.body); noSecret(body); return (await services()).canvas.compile(session.id, body); });
  route('POST', '/canvas/latest-run', async call => { const body = parse(CanvasCompileRequestSchema, call.body); noSecret(body); return (await services()).canvas.latest(session.id, body.workspaceId, body); });
  route('POST', '/canvas/latest-attempt', async call => (await services()).canvas.latestAttempt(session.id, parse(CanvasLatestAttemptRequestSchema, call.body)));
  route('GET', '/canvas/levels/:levelId/progress', async call => {
    const input = parse(z.strictObject({ workspaceId: z.uuid(), methodHash: z.string().regex(/^sha256:[a-f0-9]{64}$/) }), query(call));
    return (await services()).canvas.progress(session.id, input.workspaceId, identifier(call, 'levelId'), input.methodHash);
  });
  route('GET', '/canvas/levels/:levelId/last-passed', async call => { const { canvas, workspaceId } = await services(); return canvas.lastPassedExecution(session.id, workspaceId, identifier(call, 'levelId')); });
  route('POST', '/canvas/connection-scope', async call => {
    const input = parse(ConnectionScopeSchema.omit({ scopeId: true }), call.body); noSecret(input);
    connectionScope(input, (await services()).workspaceId); connectionUnlocked();
    return selections.activate(input);
  });
  route('POST', '/canvas/connection', async call => {
    const body = parse(z.strictObject({ target: ConnectionTargetSchema, connection: SavedConnectionSchema }), call.body); noSecret(body);
    connectionScope(body.target, (await services()).workspaceId); connectionUnlocked();
    // 上一关已经用同一个连接授权过的绑定，在这里直接沿用。
    const binding = selections.select(body.target, body.connection);
    if (binding) session.bindings.add(body.target.bindingId);
    return { selected: true, binding };
  });
  route('POST', '/canvas/connection-bind', async call => {
    const body = parse(z.strictObject({ target: ConnectionTargetSchema, connection: SavedConnectionSchema, secret: z.string().min(1).max(16384) }), call.body);
    connectionScope(body.target, (await services()).workspaceId); connectionUnlocked(); selections.require(body.target, body.connection);
    return { binding: bind(body.target, body.connection, body.secret) };
  });
  route('POST', '/canvas/connection-status', async call => {
    const target = parse(ConnectionTargetSchema, call.body); noSecret(target); connectionScope(target, (await services()).workspaceId);
    return { binding: selections.status(target, vault.service.describe(session.id, target.bindingId)) };
  });
  // 第一关任务 1 打招呼：真的调用一次模型。没打通也回 200，原因放在 diagnostics 里；授权照旧留着，充值、等一会儿以后不用重新填 key。
  route('POST', '/canvas/connection-greet', async call => {
    const target = parse(ConnectionTargetSchema, call.body); noSecret(target); connectionScope(target, (await services()).workspaceId); connectionUnlocked();
    const { connection } = selections.require(target);
    const authorization = unwrap(vault.service.authorize(session.id, target.bindingId, new URL(connection.endpoint).origin));
    const result = await greet({ host, sessionId: session.id, authorization, connection, signal: call.signal ?? new AbortController().signal });
    return result.ok ? { ...result, reply: vault.transport.redactor(session.id).redact(result.reply) } : { ...result, diagnostics: redacted(result.diagnostics) };
  });
  route('POST', '/canvas/connection-unbind', async call => {
    const target = parse(ConnectionTargetSchema, call.body); noSecret(target); connectionScope(target, (await services()).workspaceId); connectionUnlocked();
    selections.unbind(target); return { unbound: true };
  });
  route('POST', '/runs', async call => {
    if (!call.body || typeof call.body !== 'object' || Reflect.get(call.body, 'canvasVersion') !== '2.0.0') throw new HttpFault(400, 'VALIDATION_FAILED', [issue('REQUEST_SCHEMA', '网页版只支持画布运行。')]);
    const body = parse(CanvasStartRequestSchema, call.body); noSecret(body);
    // 会话关卡有运行在进行时，第 1–4 关不能启动：两边共用同一个模型连接。
    if (sessionService.active()) throw new CanvasFault('SESSION_WORKSPACE_ACTIVE', '会话关卡里有运行在进行。请等它结束，或者先停止它。', 409);
    return (await services()).canvas.start(session.id, body);
  });
  const ownRun = async (call: Call) => {
    const value = await services(), runId = identifier(call, 'runId');
    if (!await value.canvas.has(runId)) throw new HttpFault(404, 'RUN_EXPIRED');
    return { ...value, runId };
  };
  route('GET', '/runs/:runId', async call => {
    // 第五关的运行不进画布存储，从会话服务的运行时里读。
    const report = sessionService.runs.report(identifier(call, 'runId'));
    if (report) return { protocolVersion, report };
    const { canvas, workspaceId, runId } = await ownRun(call); const value = await canvas.getRun(session.id, workspaceId, runId); return { protocolVersion, ...value, canvas: value };
  });
  route('POST', '/runs/:runId/cancel', async call => {
    const { canvas, workspaceId, runId } = await ownRun(call); parse(CancelRequestSchema, call.body);
    const value = await canvas.cancel(session.id, workspaceId, runId); return { protocolVersion, ...value, canvas: value };
  });
  route('POST', '/runs/:runId/evaluate', async call => { const body = parse(CanvasEvaluateRequestSchema, call.body); noSecret(body); return (await services()).canvas.evaluate(session.id, identifier(call, 'runId'), body); });
  route('GET', '/runs/:runId/evidence', async call => { const { canvas, workspaceId } = await services(); return canvas.evidence(session.id, workspaceId, identifier(call, 'runId')); });
  route('GET', '/content/:contentId', async call => {
    const { runId } = parse(z.strictObject({ runId: IdSchema }), query(call));
    if (sessionService.runs.report(runId)) {
      const stored = sessionService.runs.content(runId, identifier(call, 'contentId'));
      if (!stored) throw new HttpFault(404, 'NOT_FOUND');
      return { protocolVersion, runId, contentRef: stored.ref, content: stored.value };
    }
    const { canvas, workspaceId } = await services();
    if (!await canvas.has(runId)) throw new HttpFault(404, 'RUN_EXPIRED');
    const stored = await canvas.content(session.id, workspaceId, runId, identifier(call, 'contentId'));
    if (!stored) throw new HttpFault(404, 'NOT_FOUND');
    return { protocolVersion, runId, contentRef: stored.ref, content: stored.value };
  });
  route('GET', '/runs/:runId/events', async call => {
    const input = parse(z.strictObject({ afterSeq: z.string().regex(/^\d+$/).optional() }), query(call)), afterSeq = Number(input.afterSeq ?? '0');
    if (!Number.isSafeInteger(afterSeq)) throw new HttpFault(400, 'VALIDATION_FAILED');
    const sessionRun = identifier(call, 'runId');
    if (sessionService.runs.report(sessionRun)) return eventStream(async seq => { const observation = sessionService.runs.observe(sessionRun, seq); if (!observation) throw new HttpFault(404, 'RUN_EXPIRED'); return observation; }, afterSeq, call.signal);
    const { canvas, workspaceId, runId } = await ownRun(call);
    await canvas.getRun(session.id, workspaceId, runId);
    return eventStream(seq => canvas.observe(session.id, workspaceId, runId, seq), afterSeq, call.signal);
  });

  const headers = (type: string) => ({ 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Agent-Learning-Service-Instance': instance });
  const respond = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: headers('application/json; charset=utf-8') });
  const redacted = (diagnostics: Diagnostic[]) => vault.transport.redactor(session.id).redact(NonSensitiveJsonSchema.parse(diagnostics));
  /** 运行事件用 SSE 的格式送出去，和原来服务端的事件流逐帧一致，前端的读取代码不用改。 */
  function eventStream(observe: (afterSeq: number) => Promise<{ nextSeq: number; events: unknown[]; gap: unknown; status: string }>, start: number, signal: AbortSignal | undefined): Response {
    const encoder = new TextEncoder();
    let timer: ReturnType<typeof setTimeout> | undefined, ended = false, ticks = 0, afterSeq = start;
    const stop = () => { ended = true; if (timer) clearTimeout(timer); };
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        const close = () => { if (ended) return; stop(); try { controller.close(); } catch { /* 读的一方已经先关了 */ } };
        const abort = () => { if (ended) return; stop(); try { controller.error(signal?.reason ?? new DOMException('The operation was aborted.', 'AbortError')); } catch { /* 同上 */ } };
        if (signal?.aborted) { abort(); return; }
        signal?.addEventListener('abort', abort, { once: true });
        const pump = async () => {
          if (ended) return;
          if (closed) { close(); return; }
          const observation = await observe(afterSeq);
          if (ended) return;
          if (observation.events.length || observation.gap || !live(observation.status) || ticks++ % 100 === 0) {
            controller.enqueue(encoder.encode(`id: ${observation.nextSeq}\ndata: ${JSON.stringify({ protocolVersion, observation })}\n\n`));
            afterSeq = observation.nextSeq;
            if (!live(observation.status)) { close(); return; }
          }
          timer = setTimeout(() => { void pump().catch(close); }, 100);
        };
        void pump().catch(close);
      },
      cancel() { stop(); },
    });
    return new Response(body, { status: 200, headers: headers('text/event-stream; charset=utf-8') });
  }

  async function handle(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    try {
      const request = typeof input === 'object' && 'url' in input ? input : undefined;
      const url = new URL(request ? request.url : String(input), typeof location === 'undefined' ? 'http://localhost' : location.href);
      const method = (init?.method ?? request?.method ?? 'GET').toUpperCase();
      const path = url.pathname.startsWith(`${API_PREFIX}/`) ? url.pathname.slice(API_PREFIX.length) : null;
      if (closed) throw new HttpFault(500, 'INTERNAL_ERROR');
      if (path === null) throw new HttpFault(404, 'NOT_FOUND');
      for (const item of routes) {
        if (item.method !== method) continue;
        const match = item.pattern.exec(path); if (!match) continue;
        let params: Record<string, string>;
        try { params = Object.fromEntries(item.names.map((name, index) => [name, decodeURIComponent(match[index + 1]!)])); } catch { throw new HttpFault(400, 'VALIDATION_FAILED'); }
        let body: unknown;
        if (method === 'POST') {
          const raw = init?.body ?? (request ? await request.text() : '');
          if (typeof raw !== 'string') throw new HttpFault(400, 'VALIDATION_FAILED');
          if (utf8ByteLength(raw) > PLATFORM_DEFAULTS.jsonBodyBytes) throw new HttpFault(413, 'VALIDATION_FAILED');
          try { body = raw === '' ? undefined : JSON.parse(raw); } catch { throw new HttpFault(400, 'VALIDATION_FAILED'); }
        }
        const value = await item.handler({ url, method, params, body, signal: init?.signal ?? request?.signal ?? undefined, headers: new Headers(init?.headers ?? request?.headers) });
        return value instanceof Response ? value : respond(200, value);
      }
      // 这个地址属于 /api/v1，但网页版还没有实现（比如第 6 关以后的接口）。
      throw new HttpFault(404, 'NOT_FOUND', [issue('LOCAL_ROUTE_MISSING', '网页版还没有提供这个功能。')]);
    } catch (error) {
      if (error instanceof CanvasFault) return respond(error.status, { protocolVersion, error: { code: error.code === 'IDEMPOTENCY_CONFLICT' ? 'IDEMPOTENCY_CONFLICT' : error.status === 403 ? 'FORBIDDEN' : error.status >= 500 ? 'INTERNAL_ERROR' : 'VALIDATION_FAILED', diagnostics: redacted(error.diagnostics), requestId: null } });
      const fault = error instanceof HttpFault ? error : new HttpFault(500, 'INTERNAL_ERROR');
      return respond(fault.status, { protocolVersion, error: { code: fault.code, diagnostics: redacted(fault.diagnostics), requestId: null } });
    }
  }

  return {
    fetch: handle, sessions: sessionService,
    handles: url => url.pathname === API_PREFIX || url.pathname.startsWith(`${API_PREFIX}/`),
    async restore({ target, connection, secret }) {
      if (!ConnectionTargetSchema.safeParse(target).success) throw new CanvasFault('CONNECTION_SCOPE', '连接恢复需要完整目标。', 403);
      const { workspaceId } = await services();
      if (target.sessionId !== session.id || target.workspaceId !== workspaceId) throw new CanvasFault('CONNECTION_SCOPE', '连接恢复必须与当前会话和精确选择的连接一致。', 403);
      connectionUnlocked(); selections.require(target, connection);
      return { restored: true as const, binding: bind(target, connection, secret) };
    },
    workspaceId: async () => (await services()).workspaceId,
    active: () => !!canvasNow?.active() || sessionService.active(),
    async drain() { await sessionService.drain(); if (ready) await (await ready).canvas.drain(); },
    async close() {
      if (closed) return; closed = true;
      sessionService.close();
      const value = await ready?.catch(() => undefined);
      await value?.canvas.close();
      vault.disposeSession(session.id); selections.dispose(session.id); host.evidence.disposeSession(session.id);
    },
  };
}
