import { randomUUID } from 'node:crypto';
import { CanvasEditorStateSchema, PreparedRunSchema, PLATFORM_DEFAULTS } from '@agent-learning/contracts';
import type { BuildRules, CanvasEditorState, Diagnostic, FixedInput, JsonValue, RuntimeDependencies } from '@agent-learning/contracts';
import { canvasInputDigest, compileCanvasForExecution, createMethodRevision } from '../../../../packages/authoring/src';
import { createCapabilityRegistry, teachingComponentsForLevel, teachingQuantityDiagnostics } from '../../../../packages/capabilities/src';
import { createRuntimeService } from '../../../../packages/runtime/src';
import { trackIntegrationSessionSources, verifyRealSessionSources, serializeChatRequestBody } from '../../../../packages/integrations/src';
import type { IntegrationHost } from '../../../../packages/integrations/src';
import { canvasFixedInput, canvasLevelNumber, getCanvasTask, getCanvasTaskSet, CANVAS_EVALUATOR_VERSION, CANVAS_TASKSET_VERSION, CANVAS_LEVEL_IDS } from '../../../../packages/levels/src/canvas-tasks';
import { publishedPackages, canvasBudgetLimits, canvasPolicyForLimits } from '../../../../packages/levels/src';
import { dependency } from '../../../../packages/levels/server';
import { gradeCanvasRun, canvasReturnedHistory } from '../../../../packages/evaluation/src/canvas';
import type { createCredentialVault } from '../../credentials';
import { canonical } from '../session';
import { CanvasFault, type CanvasCompileRequest, type CanvasEvaluateRequest, type CanvasEvaluationResponse, type CanvasLastPassedResponse, type CanvasLatestAttemptRequest, type CanvasProgress, type CanvasRunView, type CanvasStartRequest, type CanvasTeachingProgress } from './protocol';
import { CanvasStore, canvasDigest, type CanvasSnapshot, type CanvasStoredRun, type CanvasStoreOptions } from './storage';

export interface CanvasServiceOptions {
  store: CanvasStore; host: IntegrationHost; vault: ReturnType<typeof createCredentialVault>;
  validSession(sessionId: string): boolean; validateWorkspace(sessionId: string, workspaceId: string): void;
  enterWorkspace?(sessionId: string, workspaceId: string): () => void;
  now?: () => number;
}
const terminal = (status: string) => !['running', 'queued'].includes(status);
const errorDiagnostic = (code: string, message: string): Diagnostic => ({ code, message, severity: 'error', source: 'platform', path: [], retryable: false });

export class CanvasService {
  private readonly runtime = createRuntimeService();
  private readonly capabilities = createCapabilityRegistry();
  private readonly flights = new Map<string, { sessionId: string; settled: Promise<void> }>();
  private readonly failures = new Map<string, Diagnostic>();
  private readonly work = new Set<Promise<unknown>>();
  private readonly starts = new Map<string, Promise<unknown>>();
  private readonly principals = new Map<string, number>();
  private transports = 0;
  private readonly transportWaiters = new Set<() => void>();
  private readonly now: () => number;
  constructor(private readonly options: CanvasServiceOptions) { this.now = options.now ?? Date.now; }
  private owned(sessionId: string, workspaceId: string) { if (!this.options.validSession(sessionId)) throw new CanvasFault('SESSION_EXPIRED', '会话已失效。', 401); this.options.validateWorkspace(sessionId, workspaceId); if (workspaceId !== this.options.store.options.workspaceId) throw new CanvasFault('WORKSPACE_SCOPE', '当前会话不属于此 workspace。', 403); }
  private time() { return new Date(this.now()).toISOString(); }
  private track<T>(promise: Promise<T>, sessionId: string): Promise<T> { this.work.add(promise); this.principals.set(sessionId, (this.principals.get(sessionId) ?? 0) + 1); void promise.finally(() => { this.work.delete(promise); this.principals.set(sessionId, (this.principals.get(sessionId) ?? 1) - 1); }).catch(() => undefined); return promise; }
  async teachingProgress(levelId: string): Promise<CanvasTeachingProgress> {
    const set = getCanvasTaskSet(levelId); if (!set) throw new CanvasFault('CANVAS_LEVEL', '该关卡没有新版题组。', 404);
    const completedRounds = await this.options.store.teaching(levelId);
    return { completedRounds, totalRounds: set.teachingRounds, currentRound: Math.min(completedRounds + 1, set.teachingRounds), readyForCases: completedRounds >= set.teachingRounds };
  }
  async levelState(sessionId: string, workspaceId: string, levelId: string) {
    this.owned(sessionId, workspaceId); const index = CANVAS_LEVEL_IDS.findIndex(id => id === levelId);
    if (index < 0) throw new CanvasFault('CANVAS_LEVEL', '该关卡没有新版题组。', 404);
    const prerequisite = index > 0 ? CANVAS_LEVEL_IDS[index - 1]! : null, previous = prerequisite ? await this.options.store.lastPassed(prerequisite) : null;
    const set = prerequisite ? getCanvasTaskSet(prerequisite)! : null;
    const available = !prerequisite || !!previous && previous.taskSetVersion === CANVAS_TASKSET_VERSION && previous.acceptedCases.length === set!.cases.length && set!.cases.every(task => previous.acceptedCases.some(c => c.case.caseId === task.caseId && c.evaluatorVersion === CANVAS_EVALUATOR_VERSION && c.origin === this.options.host.origin));
    return { available, prerequisite, lockedReason: available ? null : 'PREREQUISITE_N_OF_N_REQUIRED', teaching: await this.teachingProgress(levelId) };
  }
  private async resolveInput(body: CanvasCompileRequest): Promise<{ input: FixedInput; target: CanvasStartRequest['target'] }> {
    const set = getCanvasTaskSet(body.levelId); if (!set) throw new CanvasFault('CANVAS_LEVEL', '只支持前四关画布。', 404);
    if (body.target.kind === 'case') {
      const task = getCanvasTask(body.levelId, body.target.caseId);
      if (body.target.taskSetVersion !== set.taskSetVersion || !task) throw new CanvasFault('TASK_VERSION_MISMATCH', '题目或题组版本已变更，请重新选择公开题目。', 409);
      return { input: task.input, target: body.target };
    }
    if (body.target.round > set.teachingRounds) throw new CanvasFault('TEACHING_ROUND', '教学轮次不存在。');
    const target = structuredClone(body.target);
    if (body.levelId === 'build-loop' && target.round === 2) {
      if (!target.sourceRunId) throw new CanvasFault('TEACHING_SOURCE_REQUIRED', '第二轮需要第一轮已完成且通过的持久运行。');
      const source = await this.options.store.get(target.sourceRunId);
      if (!source?.payload || source.status !== 'completed' || source.snapshot.levelId !== body.levelId || source.snapshot.target.kind !== 'teaching' || source.snapshot.target.round !== 1) throw new CanvasFault('TEACHING_SOURCE_INVALID', '缺少可信第一轮完整消息组。', 409);
      const result = await this.options.store.judgment(target.sourceRunId);
      if (!result?.teachingPassed || gradeCanvasRun(source.payload, null).outcome !== 'success') throw new CanvasFault('TEACHING_SOURCE_INVALID', '第一轮尚未通过，或持久来源不完整。', 409);
      const saved = canvasReturnedHistory(source.payload);
      if (!saved || (target.history.length > 0 && canonical(saved) !== canonical(target.history))) throw new CanvasFault('TEACHING_HISTORY_MISMATCH', '第二轮历史必须与第一轮真实消息组完全一致。', 409);
      target.history = saved;
    } else if (target.sourceRunId) throw new CanvasFault('TEACHING_SOURCE_SCOPE', '只有第四关第二轮允许来源运行。');
    const input = canvasFixedInput(target.currentInput, target.history);
    if (target.sourceRunId) input.task.sourceRunId = target.sourceRunId;
    return { input, target };
  }
  async compile(sessionId: string, body: CanvasCompileRequest) {
    this.owned(sessionId, body.workspaceId);
    const diagnostics = teachingQuantityDiagnostics(body.graph);
    if (diagnostics.length) return { ok: false as const, diagnostics };
    return this.compileCore(sessionId, body);
  }
  /** Original compiler. Private history callers must authenticate the snapshot first. */
  private async compileCore(sessionId: string, body: CanvasCompileRequest) {
    this.owned(sessionId, body.workspaceId);
    const number = canvasLevelNumber(body.levelId), manifest = publishedPackages.find(p => p.level.id === body.levelId)?.level;
    const set = getCanvasTaskSet(body.levelId);
    if (!number || !manifest || !set) throw new CanvasFault('CANVAS_LEVEL', '没有此画布关卡。', 404);
    const { input, target } = await this.resolveInput(body), limits = canvasBudgetLimits(body.levelId, body.maxModelCalls, body.budgetPolicy);
    const rules: BuildRules = { availableCapabilities: teachingComponentsForLevel(number).map(c => ({ id: c.kind, version: c.version })), editableSlots: [], limits, allowedBindingKinds: number >= 3 ? ['model', 'tool'] : ['model'], allowedTools: number >= 3 ? [{ id: 'read_webpage', version: '1.0.0' }] : [], maxAgents: 1 };
    const dependencies = [dependency('course', { id: 'canvas-first-four', version: '2.0.0' }, { levels: ['connect-model', 'compose-messages', 'call-tools', 'build-loop'] }), dependency('level', { id: body.levelId, version: '2.0.0' }, { levelId: body.levelId, components: rules.availableCapabilities }), dependency('scenario', { id: set.taskSetId, version: set.taskSetVersion }, set), dependency('evaluator', { id: 'canvas-mechanism', version: CANVAS_EVALUATOR_VERSION }, { version: CANVAS_EVALUATOR_VERSION, requiredCaseIds: set.cases.map(c => c.caseId) })];
    // describeBinding is a local capability lookup; neither credentials nor a probe are needed.
    const local = this.options.host.forRun(sessionId, []);
    const orderedGraph = { ...body.graph, nodes: [...body.graph.nodes].sort((a, b) => compare(a.id, b.id)), edges: [...body.graph.edges].sort((a, b) => compare(canonical([a.kind, a.from, a.to]), canonical([b.kind, b.from, b.to]))), bindings: [...body.graph.bindings].sort((a, b) => compare(a.bindingId, b.bindingId)) };
    const compiled = compileCanvasForExecution(orderedGraph, rules, this.capabilities, { fixedInput: input, bindingDescriptions: body.graph.bindings.flatMap(b => b.kind === 'model' ? [local.model.describeBinding(b)] : []), dependencies });
    if (!compiled.ok) return compiled;
    const method = await createMethodRevision(body.levelId, compiled.graph, compiled.program.dependencies, {}, limits);
    const digest = await canvasInputDigest(input);
    const inputIdentity: CanvasSnapshot['inputIdentity'] = target.kind === 'case' ? { kind: 'case', case: { taskSetId: set.taskSetId, taskSetVersion: set.taskSetVersion, caseId: target.caseId, inputDigest: digest } } : { kind: 'teaching', inputDigest: digest };
    return { ...compiled, method, input, inputIdentity, target };
  }
  start(sessionId: string, body: CanvasStartRequest): ReturnType<CanvasService['startRun']> {
    const previous = this.starts.get(body.requestId);
    const pending = previous ? previous.then(() => this.startRun(sessionId, body)) : this.startRun(sessionId, body);
    this.starts.set(body.requestId, pending);
    void pending.finally(() => { if (this.starts.get(body.requestId) === pending) this.starts.delete(body.requestId); }).catch(() => undefined);
    return this.track(pending, sessionId);
  }
  private async startRun(sessionId: string, body: CanvasStartRequest) {
    if (!(await this.levelState(sessionId, body.workspaceId, body.levelId)).available) throw new CanvasFault('PREREQUISITE_N_OF_N_REQUIRED', '上一关完整公开题组 N/N 后才解锁本关；教学通过和部分题目不解锁。', 409);
    const compiled = await this.compile(sessionId, body);
    if (!compiled.ok) throw new CanvasFault('CANVAS_COMPILE', '画布尚不能运行。', 400, compiled.diagnostics);
    const teaching = await this.teachingProgress(body.levelId);
    if (body.target.kind === 'case' && !teaching.readyForCases) throw new CanvasFault('TEACHING_REQUIRED', '请先完成本关教学轮次，再进入最终公开题组。', 409);
    if (body.target.kind === 'teaching' && body.target.round > teaching.currentRound) throw new CanvasFault('TEACHING_ROUND_LOCKED', '请先通过当前教学轮。', 409);
    validateEditor(body.editorState, body.graph);
    const prepared = PreparedRunSchema.parse({ preparedRunId: randomUUID(), program: compiled.program, bindings: compiled.program.bindings, input: compiled.input, limits: compiled.method.limits, contextMeasurement: 'wireMessages', environmentId: randomUUID(), evidenceOrigin: this.options.host.origin });
    const snapshot: CanvasSnapshot = { version: '2.0.0', workspaceId: body.workspaceId, intentId: randomUUID(), levelId: body.levelId, origin: this.options.host.origin, createdAt: this.time(), method: compiled.method, input: compiled.input, inputIdentity: compiled.inputIdentity, target: compiled.target, editorState: body.editorState, prepared, sourceMap: compiled.sourceMap };
    const reserved = await this.options.store.reserve(body.requestId, canvasDigest({ methodHash: compiled.method.methodHash, input: compiled.inputIdentity, target: compiled.target.kind === 'teaching' ? { kind: 'teaching', round: compiled.target.round } : compiled.target }), snapshot);
    if (!reserved.created) return { handle: { runId: reserved.run.runId ?? reserved.run.snapshot.intentId, status: reserved.run.status }, method: reserved.run.snapshot.method, input: reserved.run.snapshot.inputIdentity };
    try {
      if (this.flights.size > 0) throw new CanvasFault('WORKSPACE_RUN_ACTIVE', '当前 workspace 已有运行，请等待或取消后再切换运行。', 409);
      const refs = body.bindingRefs;
      if (refs.length !== body.graph.bindings.length || new Set(refs.map(r => r.bindingId)).size !== refs.length) throw new CanvasFault('BINDING_IDENTITY', '凭据引用与图绑定不一致。');
      const authorizations = body.graph.bindings.flatMap(binding => {
        const ref = refs.find(r => r.bindingId === binding.bindingId); if (!ref) throw new CanvasFault('BINDING_IDENTITY', '缺少绑定引用。');
        if (binding.kind === 'tool') { if (ref.generation !== null && ref.generation !== 0) throw new CanvasFault('BINDING_IDENTITY', '公共工具没有凭据代次。'); return []; }
        const result = this.options.vault.service.authorize(sessionId, binding.bindingId, new URL(binding.endpoint).origin);
        if (!result.ok) throw new CanvasFault('CREDENTIAL_MISSING', '请绑定本方法所用模型连接。', 400, result.diagnostics);
        if (result.value.generation !== ref.generation) throw new CanvasFault('BINDING_CHANGED', '模型凭据已变更，请刷新绑定。', 409);
        return [result.value];
      });
      const adapters = this.options.host.forRun(sessionId, authorizations), evidenceSource = this.options.host.evidence.forSession(sessionId);
      const raw = { sessionId, model: adapters.model, tools: adapters.tools, evidenceSource };
      if (this.options.host.origin === 'real' && !verifyRealSessionSources(raw)) throw new CanvasFault('REAL_SOURCE_REQUIRED', '真实来源认证失败，不能启动。', 403);
      let localFlights = 0;
      const localWaiters = new Set<() => void>();
      const tracked = trackIntegrationSessionSources(raw, () => { localFlights++; this.transports++; }, () => {
        localFlights--; this.transports--;
        if (!localFlights) { for (const resolve of localWaiters) resolve(); localWaiters.clear(); }
        if (!this.transports) { for (const resolve of this.transportWaiters) resolve(); this.transportWaiters.clear(); }
      });
      const dependencies: RuntimeDependencies = { sessionId, capabilities: this.capabilities, model: tracked.model, tools: tracked.tools, authorize: (id, kind) => this.options.validSession(sessionId) ? adapters.authorize(id, kind) : { ok: false, diagnostics: [errorDiagnostic('SESSION_EXPIRED', '会话已失效。')] }, redact: value => this.options.vault.transport.redactor(sessionId).redact(value), validateModelContext: (binding, request) => Buffer.byteLength(serializeChatRequestBody(binding, request)) <= PLATFORM_DEFAULTS.jsonBodyBytes ? { ok: true, value: null } : { ok: false, diagnostics: [errorDiagnostic('MODEL_REQUEST_BODY_LIMIT', '完整模型请求体超过 512 KiB；不会裁剪或外发。')] } };
      const release = this.options.enterWorkspace?.(sessionId, body.workspaceId) ?? (() => {});
      const result = this.runtime.start(prepared, dependencies);
      if (!result.ok) { release(); throw new CanvasFault('CANVAS_START', '运行未能启动。', 400, result.diagnostics); }
      const runId = result.value.runId;
      const attached = this.options.store.attach(snapshot.intentId, runId);
      const settled = (async () => {
        try {
          await attached;
          const report = await this.runtime.wait(runId);
          if (localFlights) await new Promise<void>(resolve => localWaiters.add(resolve));
          const evidence = this.runtime.getExecutionEvidence(runId);
          if (!evidence) throw new CanvasFault('EVIDENCE_MISSING', '运行缺少完整执行证据。', 500);
          if (this.options.host.origin === 'real' && !verifyRealSessionSources(raw)) throw new CanvasFault('REAL_SOURCE_REQUIRED', '运行期间真实来源认证失效。', 403);
          const records = evidenceSource.getCallRecords(runId);
          const calls = records.map(record => {
            const request = evidenceSource.readContent(record.requestRef), response = record.resultRef ? evidenceSource.readContent(record.resultRef) : null;
            if (request === undefined || (record.resultRef && response === undefined)) throw new CanvasFault('CALL_CONTENT_MISSING', '完整传输内容缺失，不能持久确认完成。', 500);
            return { record, request, response: response ?? null };
          });
          const payload = { snapshot, report, evidence, calls };
          if (report.status === 'completed' && gradeCanvasRun(payload, snapshot.inputIdentity.kind === 'case' ? getCanvasTask(snapshot.levelId, snapshot.inputIdentity.case.caseId)! : null).outcome === 'inconclusive') throw new CanvasFault('CALL_EVIDENCE_INCOMPLETE', '实际调用与完整传输证据不一致，不能确认可信完成。', 500);
          await this.options.store.complete(snapshot.intentId, payload);
          this.options.store.options.boundary?.('before-ack');
          this.options.store.options.boundary?.('after-ack');
        } catch (error) {
          this.runtime.cancel(runId);
          const code = error instanceof CanvasFault ? error.code : 'STORAGE_WRITE_FAILED';
          this.failures.set(runId, errorDiagnostic(code, '完整证据尚未确认保存；本次不能报告可信完成。'));
          try { await this.options.store.fail(snapshot.intentId, code); } catch { /* Keep the in-memory failure and pending recovery; never acknowledge success. */ }
        } finally { this.flights.delete(runId); release(); }
      })();
      this.flights.set(runId, { sessionId, settled });
      await attached;
      return { handle: { runId, status: result.value.status }, method: snapshot.method, input: snapshot.inputIdentity };
    } catch (error) { await this.options.store.fail(snapshot.intentId, error instanceof CanvasFault ? error.code : 'START_FAILED'); throw error; }
  }
  private async stored(sessionId: string, workspaceId: string, runId: string): Promise<CanvasStoredRun> { this.owned(sessionId, workspaceId); const run = await this.options.store.get(runId); if (!run) throw new CanvasFault('RUN_EXPIRED', '此 workspace 没有该运行。', 404); return run; }
  async has(runId: string) { return !!(await this.options.store.get(runId)); }
  async getRun(sessionId: string, workspaceId: string, runId: string): Promise<CanvasRunView> {
    const run = await this.stored(sessionId, workspaceId, runId), s = run.snapshot;
    const report = run.payload?.report ?? (run.runId ? this.runtime.getReport(run.runId) ?? null : null);
    const failure = this.failures.get(runId);
    let status = failure ? 'failed' as const : run.status;
    if (!run.payload && this.flights.has(runId) && !failure) status = report && terminal(report.status) ? 'running' : report?.status ?? status;
    const eligibility = failure ? { eligible: false, code: failure.code, message: failure.message } : run.payload && status === 'completed' ? { eligible: true, code: 'READY', message: '完整可信运行已持久保存，可以评测同次结果。' } : { eligible: false, code: run.error ?? (terminal(status) ? 'RUN_NOT_COMPLETED' : 'RUN_IN_PROGRESS'), message: terminal(status) ? '本次运行未完整结束或证据未保存，不能评测。' : '运行或完整证据保存中。' };
    const displayed = report ? { ...report, status, endedAt: terminal(status) ? report.endedAt ?? this.time() : null, diagnostics: [...report.diagnostics, ...(failure ? [failure] : [])] } : null;
    return { editorState: s.editorState, report: displayed, runId, status, method: s.method, input: s.inputIdentity, target: s.target, workspaceId, levelId: s.levelId, origin: s.origin, createdAt: s.createdAt, sourceMap: s.sourceMap, eligibility, receipt: run.receipt, evaluation: run.runId ? await this.options.store.judgment(run.runId) : null, persistence: failure ? 'failed' : run.payload ? 'durable' : 'pending' };
  }
  async evidence(sessionId: string, workspaceId: string, runId: string) { const stored = await this.stored(sessionId, workspaceId, runId); return { run: await this.getRun(sessionId, workspaceId, runId), evidence: stored.payload?.evidence ?? this.runtime.getExecutionEvidence(runId) ?? null }; }
  async content(sessionId: string, workspaceId: string, runId: string, contentId: string) { const stored = await this.stored(sessionId, workspaceId, runId); const call = stored.payload?.calls.find(call => call.record.requestRef.contentId === contentId || call.record.resultRef?.contentId === contentId); if (call) return call.record.requestRef.contentId === contentId ? { ref: call.record.requestRef, value: call.request } : { ref: call.record.resultRef!, value: call.response as JsonValue }; return this.runtime.getContent(runId, contentId) ?? this.options.host.evidence.getContent(sessionId, runId, contentId); }
  async observe(sessionId: string, workspaceId: string, runId: string, afterSeq: number) {
    const view = await this.getRun(sessionId, workspaceId, runId), observation = this.runtime.observe(runId, afterSeq);
    if (observation) return { ...observation, status: view.status, events: observation.events.filter(event => terminal(view.status) || !(event.type === 'run.completed' || event.type === 'run.status' && terminal(String((event.payload as JsonObjectLike).status)))) };
    return { runId, afterSeq, nextSeq: Math.max(afterSeq, view.report?.lastSeq ?? 0), events: [], status: view.status, gap: afterSeq < (view.report?.lastSeq ?? 0) ? { fromSeq: afterSeq + 1, toSeq: view.report!.lastSeq, reason: 'retention' as const, summary: '服务已重启；完整证据与实际 I/O 可从持久运行读取。' } : null };
  }
  async cancel(sessionId: string, workspaceId: string, runId: string) { await this.stored(sessionId, workspaceId, runId); this.runtime.cancel(runId); await this.flights.get(runId)?.settled; return this.getRun(sessionId, workspaceId, runId); }
  async progress(sessionId: string, workspaceId: string, levelId: string, methodHash: string): Promise<CanvasProgress> {
    this.owned(sessionId, workspaceId); const set = getCanvasTaskSet(levelId); if (!set) throw new CanvasFault('CANVAS_LEVEL', '该关卡没有新版题组。', 404);
    const accepted = await this.options.store.accepted(levelId, methodHash, set.taskSetVersion), last = await this.options.store.lastPassed(levelId);
    const valid = accepted.filter(c => c.evaluatorVersion === CANVAS_EVALUATOR_VERSION && set.cases.some(task => task.caseId === c.case.caseId));
    return { workspaceId, levelId, methodHash, origin: this.options.host.origin, taskSetId: set.taskSetId, taskSetVersion: set.taskSetVersion, acceptedCases: valid, passed: valid.length, required: set.cases.length, methodCompleted: valid.length === set.cases.length, levelCompleted: !!last && this.options.host.origin === 'real' && last.taskSetVersion === set.taskSetVersion && last.acceptedCases.every(c => c.evaluatorVersion === CANVAS_EVALUATOR_VERSION), lastPassedMethodHash: last?.method.methodHash ?? null, teaching: await this.teachingProgress(levelId) };
  }
  async latest(sessionId: string, workspaceId: string, body: CanvasCompileRequest) { const compiled = await this.compile(sessionId, body); if (!compiled.ok) return { result: compiled, run: null }; const stored = await this.options.store.latest(body.levelId, compiled.method.methodHash, compiled.inputIdentity, compiled.target); return { result: { ok: true as const, method: compiled.method, input: compiled.inputIdentity }, run: stored ? await this.getRun(sessionId, workspaceId, stored.runId ?? stored.snapshot.intentId) : null }; }
  async latestAttempt(sessionId: string, body: CanvasLatestAttemptRequest): Promise<{ run: CanvasRunView | null }> {
    this.owned(sessionId, body.workspaceId);
    if (this.options.store.options.origin !== this.options.host.origin) throw new CanvasFault('WORKSPACE_SCOPE', '运行来源与当前 workspace 不符。', 403);
    const set = getCanvasTaskSet(body.levelId);
    if (!set) throw new CanvasFault('CANVAS_LEVEL', '该关卡没有新版题组。', 404);
    if (body.scope.kind === 'teaching') {
      if (body.scope.round > set.teachingRounds) throw new CanvasFault('TEACHING_ROUND', '教学轮次不存在。');
    } else if (body.scope.taskSetVersion !== set.taskSetVersion || !getCanvasTask(body.levelId, body.scope.caseId)) {
      throw new CanvasFault('TASK_VERSION_MISMATCH', '题目或题组版本不属于当前关卡。', 409);
    }
    const stored = await this.options.store.latestAttempt(body.levelId, body.scope);
    return { run: stored?.runId ? await this.getRun(sessionId, body.workspaceId, stored.runId) : null };
  }
  async lastPassed(sessionId: string, workspaceId: string, levelId: string) { this.owned(sessionId, workspaceId); return this.options.store.lastPassed(levelId); }
  async lastPassedExecution(sessionId: string, workspaceId: string, levelId: string): Promise<CanvasLastPassedResponse> {
    const completion = await this.lastPassed(sessionId, workspaceId, levelId);
    if (!completion) return { completion: null, execution: null };
    let execution: CanvasLastPassedResponse['execution'] = null;
    for (const accepted of completion.acceptedCases) {
      const source = await this.options.store.get(accepted.runId);
      if (!source?.payload || source.status !== 'completed' || source.runId !== accepted.runId) throw new CanvasFault('EVIDENCE_MISSING', '最后通过版缺少同方法的完整执行快照。', 409);
      const compiled = await this.compileAuthenticatedHistory(sessionId, source.snapshot);
      const s = source.snapshot;
      // Each Run must reproduce its own exact signed snapshot. Across accepted
      // cases the existing methodHash is the semantic identity: rebuilt edge IDs
      // may differ, while limits, dependencies and execution semantics may not.
      if (s.workspaceId !== accepted.workspaceId || s.levelId !== accepted.levelId || s.origin !== accepted.origin || compiled.method.methodHash !== completion.method.methodHash || s.inputIdentity.kind !== 'case' || canonical(s.inputIdentity.case) !== canonical(accepted.case)) throw new CanvasFault('EVIDENCE_INVALID', '通过成绩与执行快照的方法、输入或归属不符。', 409);
      // Return the source map for the actual restored graph, never an earlier
      // equivalent graph with different user edge IDs. Still validate every Run.
      if (canonical(compiled.method) === canonical(completion.method)) execution ??= { solution: compiled.solution, program: compiled.program, sourceMap: compiled.sourceMap };
    }
    if (!execution) throw new CanvasFault('EVIDENCE_MISSING', '最后通过版缺少与恢复图完全对应的完整执行快照。', 409);
    return { completion, execution };
  }
  /** Called only with snapshots returned by CanvasStore, after signature and scope checks. */
  private async compileAuthenticatedHistory(sessionId: string, s: CanvasSnapshot) {
    let budgetPolicy;
    try {
      if (canonical(s.method.limits) !== canonical(s.prepared.limits)) throw new Error('limits');
      budgetPolicy = canvasPolicyForLimits(s.levelId, s.method.limits);
    } catch { throw new CanvasFault('DEPENDENCY_VERSION_MISMATCH', '历史预算不是该关卡的完整合法策略。', 409); }
    const compiled = await this.compileCore(sessionId, { canvasVersion: '2.0.0', workspaceId: s.workspaceId, levelId: s.levelId, graph: s.method.canonicalSolution, target: s.target, maxModelCalls: s.method.limits.maxModelCalls, budgetPolicy });
    if (!compiled.ok || canonical(compiled.method) !== canonical(s.method) || canonical(compiled.program) !== canonical(s.prepared.program) || canonical(compiled.sourceMap) !== canonical(s.sourceMap) || canonical(compiled.inputIdentity) !== canonical(s.inputIdentity) || canonical(compiled.input) !== canonical(s.input) || canonical(compiled.input) !== canonical(s.prepared.input) || canonical(compiled.program.bindings) !== canonical(s.prepared.bindings)) throw new CanvasFault('DEPENDENCY_VERSION_MISMATCH', '方法、输入、编译依赖或课程版本不符，不能接受旧结果。', 409);
    return compiled;
  }
  evaluate(sessionId: string, runId: string, body: CanvasEvaluateRequest) { return this.track(this.evaluateRun(sessionId, runId, body), sessionId); }
  private async evaluateRun(sessionId: string, runId: string, body: CanvasEvaluateRequest): Promise<CanvasEvaluationResponse> {
    const stored = await this.stored(sessionId, body.workspaceId, runId), s = stored.snapshot;
    if (body.methodHash !== s.method.methodHash) throw new CanvasFault('METHOD_MISMATCH', '当前方法与本次运行不同，请重新运行当前方法。', 409);
    if (canonical(body.input) !== canonical(s.inputIdentity)) throw new CanvasFault('INPUT_MISMATCH', '当前任务或输入与本次运行不同。', 409);
    if (!stored.payload || stored.status !== 'completed' || this.failures.has(runId)) throw new CanvasFault('RUN_NOT_EVALUABLE', '运行未完整保存，不能评测部分输出。', 409);
    if (stored.receipt?.evaluatorVersion !== CANVAS_EVALUATOR_VERSION) throw new CanvasFault('EVALUATOR_VERSION_MISMATCH', '判分版本已改变，旧证据不能计入当前成绩。', 409);
    const expectedInput = await canvasInputDigest(s.input), actualInput = s.inputIdentity.kind === 'case' ? s.inputIdentity.case.inputDigest : s.inputIdentity.inputDigest;
    if (expectedInput !== actualInput) throw new CanvasFault('INPUT_MISMATCH', '冻结输入摘要不符。', 409);
    await this.compileAuthenticatedHistory(sessionId, s);
    validateEditor(body.editorState, s.method.canonicalSolution);
    const set = getCanvasTaskSet(s.levelId)!;
    if (s.inputIdentity.kind === 'case' && (s.inputIdentity.case.taskSetVersion !== CANVAS_TASKSET_VERSION || s.inputIdentity.case.taskSetId !== set.taskSetId || !getCanvasTask(s.levelId, s.inputIdentity.case.caseId))) throw new CanvasFault('TASK_VERSION_MISMATCH', '题组或题目不属于当前目录。', 409);
    const prior = await this.options.store.judgment(runId);
    if (prior) return { judgment: prior, progress: await this.progress(sessionId, body.workspaceId, s.levelId, s.method.methodHash), completion: prior.methodCompleted ? await this.options.store.completion(s.levelId, s.method.methodHash, CANVAS_TASKSET_VERSION) : null };
    const grade = gradeCanvasRun(stored.payload, s.inputIdentity.kind === 'case' ? getCanvasTask(s.levelId, s.inputIdentity.case.caseId)! : null), evaluationId = randomUUID(), evaluatedAt = this.time();
    const accepted = grade.outcome === 'success' && s.inputIdentity.kind === 'case' ? { workspaceId: body.workspaceId, levelId: s.levelId, methodHash: s.method.methodHash, case: s.inputIdentity.case, runId, evaluationId, evaluatorVersion: CANVAS_EVALUATOR_VERSION, origin: s.origin, acceptedAt: evaluatedAt } : null;
    const teachingPassed = grade.outcome === 'success' && s.target.kind === 'teaching';
    const result = await this.options.store.recordJudgment({ judgment: { evaluationId, runId, outcome: grade.outcome, summary: grade.summary, diagnostics: grade.diagnostics, evaluatedAt, externalCalls: { model: 0, tool: 0 }, teachingPassed, acceptedCase: accepted, methodCompleted: false, levelCompleted: false, firstCompletion: false }, snapshot: s, requiredCaseIds: set.cases.map(c => c.caseId), accepted, teachingRound: teachingPassed && s.target.kind === 'teaching' ? s.target.round : null, editorState: body.editorState });
    return { ...result, progress: await this.progress(sessionId, body.workspaceId, s.levelId, s.method.methodHash) };
  }
  active() { return this.flights.size > 0 || this.work.size > 0 || this.transports > 0; }
  sessionActive(sessionId: string) { return (this.principals.get(sessionId) ?? 0) > 0 || [...this.flights.values()].some(f => f.sessionId === sessionId); }
  cancelSession(sessionId: string) { for (const [runId, flight] of this.flights) if (flight.sessionId === sessionId) this.runtime.cancel(runId); }
  async cancelAll() { for (const runId of this.flights.keys()) this.runtime.cancel(runId); await Promise.all([...this.flights.values()].map(f => f.settled)); }
  async drain() { await Promise.all([...this.work, ...[...this.flights.values()].map(f => f.settled)]); if (this.transports) await new Promise<void>(resolve => this.transportWaiters.add(resolve)); await this.options.store.drain(); if (this.failures.size) throw new CanvasFault('STORAGE_WRITE_FAILED', '存在未确认持久保存的运行，不能确认已安全退出。', 500); }
  async close() { await this.cancelAll(); await this.options.store.close(); }
}
type JsonObjectLike = Record<string, unknown>;
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
export function validateEditor(editorState: CanvasEditorState, graph: CanvasStartRequest['graph']) {
  CanvasEditorStateSchema.parse(editorState); const nodes = new Set(graph.nodes.map(n => n.id)), edges = new Set(graph.edges.map(e => e.id));
  if (Object.keys(editorState.positions).some(id => !nodes.has(id)) || Object.keys(editorState.displayNames).some(id => !nodes.has(id)) || editorState.selectedNodeIds.some(id => !nodes.has(id)) || Object.keys(editorState.edgeCurves).some(id => !edges.has(id)) || editorState.selectedEdgeIds.some(id => !edges.has(id))) throw new CanvasFault('EDITOR_STATE_SCOPE', '布局引用了当前方法不存在的节点或连线。');
}
export type { CanvasStoreOptions };
