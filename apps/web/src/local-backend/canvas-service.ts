// 第 1–4 关的画布服务：编译、启动运行、保存证据、评测、进度和解锁。
// 解锁和通关要求记录的来源等于当前后端的来源（正式模式是 real，演示是 test）。
import { CanvasEditorStateSchema, CanvasFault, PreparedRunSchema, PLATFORM_DEFAULTS, utf8ByteLength } from '@agent-learning/contracts';
import type { BuildRules, CanvasCompileRequest, CanvasCompletion, CanvasEditorState, CanvasEvaluateRequest, CanvasEvaluationResponse, CanvasLastPassedResponse, CanvasLatestAttemptRequest, CanvasProgress, CanvasRunView, CanvasStartRequest, CanvasTeachingProgress, Diagnostic, FixedInput, JsonValue, RuntimeDependencies } from '@agent-learning/contracts';
import { canvasInputDigest, compileCanvasForExecution, createMethodRevision } from '../../../../packages/authoring/src';
import { createCapabilityRegistry, stableJson as canonical, teachingComponentsForLevel, teachingQuantityDiagnostics } from '../../../../packages/capabilities/src';
import { createRuntimeService } from '../../../../packages/runtime/src';
import { trackIntegrationSessionSources, serializeModelRequestBody } from '../../../../packages/integrations/src';
import type { IntegrationHost } from '../../../../packages/integrations/src';
import { canvasFixedInput, canvasLevelNumber, getCanvasTask, getCanvasTaskSet, CANVAS_EVALUATOR_VERSION, CANVAS_TASKSET_VERSION, CANVAS_LEVEL_IDS } from '../../../../packages/levels/src/canvas-tasks';
import { publishedPackages, canvasBudgetLimits, canvasPolicyForLimits } from '../../../../packages/levels/src';
import { dependency } from '../../../../packages/levels/server';
import { gradeCanvasRun, canvasReturnedHistory } from '../../../../packages/evaluation/src/canvas';
import type { CredentialVault } from './credential-vault';
import { canvasDigest, type CanvasSnapshot, type CanvasStore, type CanvasStoredRun } from './store';

export interface CanvasServiceOptions {
  store: CanvasStore; host: IntegrationHost; vault: CredentialVault;
  now?: () => number;
  /** 演示用：每一关都打开，也不用先做练习。成绩照样只是 test。 */
  everyLevelOpen?: boolean;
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
  private owned(_sessionId: string, workspaceId: string) { if (workspaceId !== this.options.store.options.workspaceId) throw new CanvasFault('WORKSPACE_SCOPE', '这个请求不属于当前的学习进度，请刷新页面再试。', 403); }
  private time() { return new Date(this.now()).toISOString(); }
  private track<T>(promise: Promise<T>, sessionId: string): Promise<T> { this.work.add(promise); this.principals.set(sessionId, (this.principals.get(sessionId) ?? 0) + 1); void promise.finally(() => { this.work.delete(promise); this.principals.set(sessionId, (this.principals.get(sessionId) ?? 1) - 1); }).catch(() => undefined); return promise; }
  async teachingProgress(levelId: string): Promise<CanvasTeachingProgress> {
    const set = getCanvasTaskSet(levelId); if (!set) throw new CanvasFault('CANVAS_LEVEL', '画布课程里没有这一关。', 404);
    const completedRounds = await this.options.store.teaching(levelId);
    return { completedRounds, totalRounds: set.teachingRounds, currentRound: Math.min(completedRounds + 1, set.teachingRounds), readyForCases: Boolean(this.options.everyLevelOpen) || !set.teachingFirst || completedRounds >= set.teachingRounds };
  }
  async levelState(sessionId: string, workspaceId: string, levelId: string) {
    this.owned(sessionId, workspaceId); const index = CANVAS_LEVEL_IDS.findIndex(id => id === levelId);
    if (index < 0) throw new CanvasFault('CANVAS_LEVEL', '画布课程里没有这一关。', 404);
    const prerequisite = index > 0 ? CANVAS_LEVEL_IDS[index - 1]! : null, previous = prerequisite ? (await this.lastPassedExecution(sessionId, workspaceId, prerequisite)).completion : null;
    const set = prerequisite ? getCanvasTaskSet(prerequisite)! : null;
    const available = Boolean(this.options.everyLevelOpen) || !prerequisite || !!previous && previous.taskSetVersion === CANVAS_TASKSET_VERSION && previous.acceptedCases.length === set!.cases.length && set!.cases.every(task => previous.acceptedCases.some(c => c.case.caseId === task.caseId && c.evaluatorVersion === CANVAS_EVALUATOR_VERSION && c.origin === this.options.host.origin));
    const passed = (await this.lastPassedExecution(sessionId, workspaceId, levelId)).completion !== null;
    return { available, passed, prerequisite, lockedReason: available ? null : 'PREREQUISITE_N_OF_N_REQUIRED', teaching: await this.teachingProgress(levelId) };
  }
  private async resolveInput(body: CanvasCompileRequest): Promise<{ input: FixedInput; target: CanvasStartRequest['target'] }> {
    const set = getCanvasTaskSet(body.levelId); if (!set) throw new CanvasFault('CANVAS_LEVEL', '画布只支持前四关。', 404);
    if (body.target.kind === 'case') {
      const task = getCanvasTask(body.levelId, body.target.caseId);
      if (body.target.taskSetVersion !== set.taskSetVersion || !task) throw new CanvasFault('TASK_VERSION_MISMATCH', '题目已经更新，请重新选择正式题。', 409);
      return { input: task.input, target: body.target };
    }
    if (body.target.round > set.teachingRounds) throw new CanvasFault('TEACHING_ROUND', '这一关没有这一轮练习。');
    const target = structuredClone(body.target);
    if (body.levelId === 'build-loop' && target.round === 2) {
      if (!target.sourceRunId) throw new CanvasFault('TEACHING_SOURCE_REQUIRED', '第 2 轮练习要接着第 1 轮通过的那次运行来做。请先通过第 1 轮练习。');
      const source = await this.options.store.get(target.sourceRunId);
      if (!source?.payload || source.status !== 'completed' || source.snapshot.levelId !== body.levelId || source.snapshot.target.kind !== 'teaching' || source.snapshot.target.round !== 1) throw new CanvasFault('TEACHING_SOURCE_INVALID', '找不到第 1 轮练习的完整运行记录。请重新做第 1 轮练习。', 409);
      const result = await this.options.store.judgment(target.sourceRunId);
      if (!result?.teachingPassed || gradeCanvasRun(source.payload, null).outcome !== 'success') throw new CanvasFault('TEACHING_SOURCE_INVALID', '第 1 轮练习还没有通过，或者它的运行记录不完整。请先通过第 1 轮练习。', 409);
      const saved = canvasReturnedHistory(source.payload);
      if (!saved || (target.history.length > 0 && canonical(saved) !== canonical(target.history))) throw new CanvasFault('TEACHING_HISTORY_MISMATCH', '第 2 轮练习的历史消息要和第 1 轮实际得到的消息完全一样。', 409);
      target.history = saved;
    } else if (target.sourceRunId) throw new CanvasFault('TEACHING_SOURCE_SCOPE', '只有第四关的第 2 轮练习可以接着上一轮的运行。');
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
    if (!number || !manifest || !set) throw new CanvasFault('CANVAS_LEVEL', '画布课程里没有这一关。', 404);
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
    if (!(await this.levelState(sessionId, body.workspaceId, body.levelId)).available) throw new CanvasFault('PREREQUISITE_N_OF_N_REQUIRED', '通过上一关的全部正式题以后，这一关才会解锁。只通过练习或一部分正式题不算。', 409);
    const compiled = await this.compile(sessionId, body);
    if (!compiled.ok) throw new CanvasFault('CANVAS_COMPILE', '画布还不能运行，请先按提示把问题改好。', 400, compiled.diagnostics);
    const teaching = await this.teachingProgress(body.levelId);
    if (body.target.kind === 'case' && !teaching.readyForCases) throw new CanvasFault('TEACHING_REQUIRED', '请先做完这一关的练习，再做正式题。', 409);
    if (body.target.kind === 'teaching' && !this.options.everyLevelOpen && body.target.round > teaching.currentRound) throw new CanvasFault('TEACHING_ROUND_LOCKED', '请先通过当前这一轮练习。', 409);
    validateEditor(body.editorState, body.graph);
    const prepared = PreparedRunSchema.parse({ preparedRunId: crypto.randomUUID(), program: compiled.program, bindings: compiled.program.bindings, input: compiled.input, limits: compiled.method.limits, contextMeasurement: 'wireMessages', environmentId: crypto.randomUUID(), evidenceOrigin: this.options.host.origin });
    const snapshot: CanvasSnapshot = { version: '2.0.0', workspaceId: body.workspaceId, intentId: crypto.randomUUID(), levelId: body.levelId, origin: this.options.host.origin, createdAt: this.time(), method: compiled.method, input: compiled.input, inputIdentity: compiled.inputIdentity, target: compiled.target, editorState: body.editorState, prepared, sourceMap: compiled.sourceMap };
    const reserved = await this.options.store.reserve(body.requestId, canvasDigest({ methodHash: compiled.method.methodHash, input: compiled.inputIdentity, target: compiled.target.kind === 'teaching' ? { kind: 'teaching', round: compiled.target.round } : compiled.target }), snapshot);
    if (!reserved.created) return { handle: { runId: reserved.run.runId ?? reserved.run.snapshot.intentId, status: reserved.run.status }, method: reserved.run.snapshot.method, input: reserved.run.snapshot.inputIdentity };
    try {
      if (this.flights.size > 0) throw new CanvasFault('WORKSPACE_RUN_ACTIVE', '已经有一次运行在进行。请等它结束，或者先取消它。', 409);
      const refs = body.bindingRefs;
      if (refs.length !== body.graph.bindings.length || new Set(refs.map(r => r.bindingId)).size !== refs.length) throw new CanvasFault('BINDING_IDENTITY', '画布上的连接信息和这次运行请求对不上。请重新连接模型后再运行。');
      const authorizations = body.graph.bindings.flatMap(binding => {
        const ref = refs.find(r => r.bindingId === binding.bindingId); if (!ref) throw new CanvasFault('BINDING_IDENTITY', '这次运行请求缺少连接信息。请重新连接模型后再运行。');
        if (binding.kind === 'tool') { if (ref.generation !== null && ref.generation !== 0) throw new CanvasFault('BINDING_IDENTITY', '这次运行请求里的工具连接信息有误。'); return []; }
        const result = this.options.vault.service.authorize(sessionId, binding.bindingId, new URL(binding.endpoint).origin);
        if (!result.ok) throw new CanvasFault('CREDENTIAL_MISSING', '还没有连接模型。请双击 LLM Call，填上你的 API key。', 400, result.diagnostics);
        if (result.value.generation !== ref.generation) throw new CanvasFault('BINDING_CHANGED', '模型连接已经更换过。请重新连接模型后再运行。', 409);
        return [result.value];
      });
      const adapters = this.options.host.forRun(sessionId, authorizations), evidenceSource = this.options.host.evidence.forSession(sessionId);
      const raw = { sessionId, model: adapters.model, tools: adapters.tools, evidenceSource };
      let localFlights = 0;
      const localWaiters = new Set<() => void>();
      const tracked = trackIntegrationSessionSources(raw, () => { localFlights++; this.transports++; }, () => {
        localFlights--; this.transports--;
        if (!localFlights) { for (const resolve of localWaiters) resolve(); localWaiters.clear(); }
        if (!this.transports) { for (const resolve of this.transportWaiters) resolve(); this.transportWaiters.clear(); }
      });
      const dependencies: RuntimeDependencies = { sessionId, capabilities: this.capabilities, model: tracked.model, tools: tracked.tools, authorize: (id, kind) => adapters.authorize(id, kind), redact: value => this.options.vault.transport.redactor(sessionId).redact(value), validateModelContext: (binding, request) => utf8ByteLength(serializeModelRequestBody(binding, request)) <= PLATFORM_DEFAULTS.jsonBodyBytes ? { ok: true, value: null } : { ok: false, diagnostics: [errorDiagnostic('MODEL_REQUEST_BODY_LIMIT', '完整模型请求体超过 512 KiB；不会裁剪或外发。')] } };
      const result = this.runtime.start(prepared, dependencies);
      if (!result.ok) { throw new CanvasFault('CANVAS_START', '这次运行没能启动。', 400, result.diagnostics); }
      const runId = result.value.runId;
      const attached = this.options.store.attach(snapshot.intentId, runId);
      const settled = (async () => {
        try {
          await attached;
          const report = await this.runtime.wait(runId);
          if (localFlights) await new Promise<void>(resolve => localWaiters.add(resolve));
          const evidence = this.runtime.getExecutionEvidence(runId);
          if (!evidence) throw new CanvasFault('EVIDENCE_MISSING', '这次运行的记录不完整。', 500);
          const records = evidenceSource.getCallRecords(runId);
          const calls = records.map(record => {
            const request = evidenceSource.readContent(record.requestRef), response = record.resultRef ? evidenceSource.readContent(record.resultRef) : null;
            if (request === undefined || (record.resultRef && response === undefined)) throw new CanvasFault('CALL_CONTENT_MISSING', '这次运行的调用内容没有保存完整，不能算作完成。', 500);
            return { record, request, response: response ?? null };
          });
          const payload = { snapshot, report, evidence, calls };
          // 运行走完了，但调用不完整（比如有一次工具调用失败、回复被截断）：按现行规则这次运行算失败，不保存成可评测的结果。
          // 原因用判分器给的那句话，学习者能看懂是哪里没成。
          const precheck = report.status === 'completed' ? gradeCanvasRun(payload, snapshot.inputIdentity.kind === 'case' ? getCanvasTask(snapshot.levelId, snapshot.inputIdentity.case.caseId)! : null) : null;
          if (precheck?.outcome === 'inconclusive') throw new CanvasFault('CALL_EVIDENCE_INCOMPLETE', precheck.diagnostics[0]?.message ?? '这次运行的调用和保存下来的记录对不上，不能算作完成。', 500);
          await this.options.store.complete(snapshot.intentId, payload);
        } catch (error) {
          this.runtime.cancel(runId);
          const code = error instanceof CanvasFault ? error.code : 'STORAGE_WRITE_FAILED';
          this.failures.set(runId, errorDiagnostic(code, error instanceof CanvasFault ? error.message : '这次运行的记录没有保存成功，所以不能算作完成。请重新运行。'));
          try { await this.options.store.fail(snapshot.intentId, code); } catch { /* Keep the in-memory failure and pending recovery; never acknowledge success. */ }
        } finally { this.flights.delete(runId); }
      })();
      this.flights.set(runId, { sessionId, settled });
      await attached;
      return { handle: { runId, status: result.value.status }, method: snapshot.method, input: snapshot.inputIdentity };
    } catch (error) { await this.options.store.fail(snapshot.intentId, error instanceof CanvasFault ? error.code : 'START_FAILED'); throw error; }
  }
  private async stored(sessionId: string, workspaceId: string, runId: string): Promise<CanvasStoredRun> { this.owned(sessionId, workspaceId); const run = await this.options.store.get(runId); if (!run) throw new CanvasFault('RUN_EXPIRED', '找不到这次运行。', 404); return run; }
  async has(runId: string) { return !!(await this.options.store.get(runId)); }
  async getRun(sessionId: string, workspaceId: string, runId: string): Promise<CanvasRunView> {
    const run = await this.stored(sessionId, workspaceId, runId), s = run.snapshot;
    const report = run.payload?.report ?? (run.runId ? this.runtime.getReport(run.runId) ?? null : null);
    const failure = this.failures.get(runId);
    let status = failure ? 'failed' as const : run.status;
    if (!run.payload && this.flights.has(runId) && !failure) status = report && terminal(report.status) ? 'running' : report?.status ?? status;
    const eligibility = failure ? { eligible: false, code: failure.code, message: failure.message } : run.payload && status === 'completed' ? { eligible: true, code: 'READY', message: '这次运行已经完整保存，可以评测。' } : { eligible: false, code: run.error ?? (terminal(status) ? 'RUN_NOT_COMPLETED' : 'RUN_IN_PROGRESS'), message: terminal(status) ? '这次运行没有完整结束，或者记录没有保存下来，不能评测。' : '运行还在进行，或者记录还在保存。' };
    const displayed = report ? { ...report, status, endedAt: terminal(status) ? report.endedAt ?? this.time() : null, diagnostics: [...report.diagnostics, ...(failure ? [failure] : [])] } : null;
    return { editorState: s.editorState, report: displayed, runId, status, method: s.method, input: s.inputIdentity, target: s.target, workspaceId, levelId: s.levelId, origin: s.origin, createdAt: s.createdAt, sourceMap: s.sourceMap, eligibility, receipt: run.receipt, evaluation: run.runId ? await this.options.store.judgment(run.runId) : null, persistence: failure ? 'failed' : run.payload ? 'durable' : 'pending' };
  }
  async evidence(sessionId: string, workspaceId: string, runId: string) { const stored = await this.stored(sessionId, workspaceId, runId); return { run: await this.getRun(sessionId, workspaceId, runId), evidence: stored.payload?.evidence ?? this.runtime.getExecutionEvidence(runId) ?? null }; }
  async content(sessionId: string, workspaceId: string, runId: string, contentId: string) { const stored = await this.stored(sessionId, workspaceId, runId); const call = stored.payload?.calls.find(call => call.record.requestRef.contentId === contentId || call.record.resultRef?.contentId === contentId); if (call) return call.record.requestRef.contentId === contentId ? { ref: call.record.requestRef, value: call.request } : { ref: call.record.resultRef!, value: call.response as JsonValue }; return this.runtime.getContent(runId, contentId) ?? this.options.host.evidence.getContent(sessionId, runId, contentId); }
  async observe(sessionId: string, workspaceId: string, runId: string, afterSeq: number) {
    const view = await this.getRun(sessionId, workspaceId, runId), observation = this.runtime.observe(runId, afterSeq);
    if (observation) return { ...observation, status: view.status, events: observation.events.filter(event => terminal(view.status) || !(event.type === 'run.completed' || event.type === 'run.status' && terminal(String((event.payload as JsonObjectLike).status)))) };
    return { runId, afterSeq, nextSeq: Math.max(afterSeq, view.report?.lastSeq ?? 0), events: [], status: view.status, gap: afterSeq < (view.report?.lastSeq ?? 0) ? { fromSeq: afterSeq + 1, toSeq: view.report!.lastSeq, reason: 'retention' as const, summary: '页面重新打开过。这次运行的完整记录可以从已保存的运行里读取。' } : null };
  }
  async cancel(sessionId: string, workspaceId: string, runId: string) { await this.stored(sessionId, workspaceId, runId); this.runtime.cancel(runId); await this.flights.get(runId)?.settled; return this.getRun(sessionId, workspaceId, runId); }
  async progress(sessionId: string, workspaceId: string, levelId: string, methodHash: string): Promise<CanvasProgress> {
    this.owned(sessionId, workspaceId); const set = getCanvasTaskSet(levelId); if (!set) throw new CanvasFault('CANVAS_LEVEL', '画布课程里没有这一关。', 404);
    const accepted = await this.options.store.accepted(levelId, methodHash, set.taskSetVersion), last = (await this.lastPassedExecution(sessionId, workspaceId, levelId)).completion;
    const valid = accepted.filter(c => c.evaluatorVersion === CANVAS_EVALUATOR_VERSION && set.cases.some(task => task.caseId === c.case.caseId));
    return { workspaceId, levelId, methodHash, origin: this.options.host.origin, taskSetId: set.taskSetId, taskSetVersion: set.taskSetVersion, acceptedCases: valid, passed: valid.length, required: set.cases.length, methodCompleted: valid.length === set.cases.length, levelCompleted: !!last && this.options.host.origin === 'real' && last.taskSetVersion === set.taskSetVersion && last.acceptedCases.every(c => c.evaluatorVersion === CANVAS_EVALUATOR_VERSION), lastPassedMethodHash: last?.method.methodHash ?? null, teaching: await this.teachingProgress(levelId) };
  }
  async latest(sessionId: string, workspaceId: string, body: CanvasCompileRequest) { const compiled = await this.compile(sessionId, body); if (!compiled.ok) return { result: compiled, run: null }; const stored = await this.options.store.latest(body.levelId, compiled.method.methodHash, compiled.inputIdentity, compiled.target); return { result: { ok: true as const, method: compiled.method, input: compiled.inputIdentity }, run: stored ? await this.getRun(sessionId, workspaceId, stored.runId ?? stored.snapshot.intentId) : null }; }
  async latestAttempt(sessionId: string, body: CanvasLatestAttemptRequest): Promise<{ run: CanvasRunView | null }> {
    this.owned(sessionId, body.workspaceId);
    if (this.options.store.options.origin !== this.options.host.origin) throw new CanvasFault('WORKSPACE_SCOPE', '这些运行记录属于另一种模式（正式或体验），当前页面不能读取。', 403);
    const set = getCanvasTaskSet(body.levelId);
    if (!set) throw new CanvasFault('CANVAS_LEVEL', '画布课程里没有这一关。', 404);
    if (body.scope.kind === 'teaching') {
      if (body.scope.round > set.teachingRounds) throw new CanvasFault('TEACHING_ROUND', '这一关没有这一轮练习。');
    } else if (body.scope.taskSetVersion !== set.taskSetVersion || !getCanvasTask(body.levelId, body.scope.caseId)) {
      throw new CanvasFault('TASK_VERSION_MISMATCH', '这道正式题不属于当前这一关。', 409);
    }
    const stored = await this.options.store.latestAttempt(body.levelId, body.scope);
    return { run: stored?.runId ? await this.getRun(sessionId, body.workspaceId, stored.runId) : null };
  }
  /**
   * 上次通过的方案。组件、上限或题目改过以后，旧成绩对不上现在的课程，就当没有通过，不报错：
   * 页面启动时会来读它，报错的话整个课程都打不开。见 docs/architecture.md“以前的成绩可以作废”。
   */
  async lastPassedExecution(sessionId: string, workspaceId: string, levelId: string): Promise<CanvasLastPassedResponse> {
    this.owned(sessionId, workspaceId); const nothing = { completion: null, execution: null };
    try { const completion = await this.options.store.lastPassed(levelId); return completion ? await this.verifyCompletion(sessionId, completion) : nothing; }
    catch (error) { if (error instanceof CanvasFault && error.status === 409) return nothing; throw error; }
  }
  private async verifyCompletion(sessionId: string, completion: CanvasCompletion): Promise<CanvasLastPassedResponse> {
    let execution: CanvasLastPassedResponse['execution'] = null;
    for (const accepted of completion.acceptedCases) {
      const source = await this.options.store.get(accepted.runId);
      if (!source?.payload || source.status !== 'completed' || source.runId !== accepted.runId) throw new CanvasFault('EVIDENCE_MISSING', '上次通过的方案缺少完整的运行记录，不能恢复。', 409);
      const compiled = await this.compileAuthenticatedHistory(sessionId, source.snapshot);
      const s = source.snapshot;
      // 每次运行重新编译后都要和它自己存下的记录完全一样。几道正式题之间只比 methodHash：
      // 重建出来的连线编号可以不同，运行上限、依赖版本和执行含义不能不同。
      if (s.workspaceId !== accepted.workspaceId || s.levelId !== accepted.levelId || s.origin !== accepted.origin || compiled.method.methodHash !== completion.method.methodHash || s.inputIdentity.kind !== 'case' || canonical(s.inputIdentity.case) !== canonical(accepted.case)) throw new CanvasFault('EVIDENCE_INVALID', '上次通过的成绩和它的运行记录对不上，不能恢复。', 409);
      // 返回的来源对照表要属于真正恢复出来的那张图，不能是连线编号不同的等价旧图。每次运行仍然都要校验。
      if (canonical(compiled.method) === canonical(completion.method)) execution ??= { solution: compiled.solution, program: compiled.program, sourceMap: compiled.sourceMap };
    }
    if (!execution) throw new CanvasFault('EVIDENCE_MISSING', '上次通过的方案缺少和画布完全对应的运行记录，不能恢复。', 409);
    return { completion, execution };
  }
  /** 只用于存储里读出的快照：重新编译一遍，确认方法、输入和课程版本都还对得上。 */
  private async compileAuthenticatedHistory(sessionId: string, s: CanvasSnapshot) {
    let budgetPolicy;
    try {
      if (canonical(s.method.limits) !== canonical(s.prepared.limits)) throw new Error('limits');
      budgetPolicy = canvasPolicyForLimits(s.levelId, s.method.limits);
    } catch { throw new CanvasFault('DEPENDENCY_VERSION_MISMATCH', '这次运行用的运行上限不符合这一关现在的规则，旧结果不能再用。', 409); }
    const compiled = await this.compileCore(sessionId, { canvasVersion: '2.0.0', workspaceId: s.workspaceId, levelId: s.levelId, graph: s.method.canonicalSolution, target: s.target, maxModelCalls: s.method.limits.maxModelCalls, budgetPolicy });
    if (!compiled.ok || canonical(compiled.method) !== canonical(s.method) || canonical(compiled.program) !== canonical(s.prepared.program) || canonical(compiled.sourceMap) !== canonical(s.sourceMap) || canonical(compiled.inputIdentity) !== canonical(s.inputIdentity) || canonical(compiled.input) !== canonical(s.input) || canonical(compiled.input) !== canonical(s.prepared.input) || canonical(compiled.program.bindings) !== canonical(s.prepared.bindings)) throw new CanvasFault('DEPENDENCY_VERSION_MISMATCH', '方案、题目或课程版本已经变了，旧结果不能再用。请重新运行。', 409);
    return compiled;
  }
  evaluate(sessionId: string, runId: string, body: CanvasEvaluateRequest) { return this.track(this.evaluateRun(sessionId, runId, body), sessionId); }
  private async evaluateRun(sessionId: string, runId: string, body: CanvasEvaluateRequest): Promise<CanvasEvaluationResponse> {
    const stored = await this.stored(sessionId, body.workspaceId, runId), s = stored.snapshot;
    if (body.methodHash !== s.method.methodHash) throw new CanvasFault('METHOD_MISMATCH', '画布上的方案和这次运行用的不一样。请重新运行后再评测。', 409);
    if (canonical(body.input) !== canonical(s.inputIdentity)) throw new CanvasFault('INPUT_MISMATCH', '当前的题目或输入和这次运行用的不一样。请重新运行后再评测。', 409);
    if (!stored.payload || stored.status !== 'completed' || this.failures.has(runId)) throw new CanvasFault('RUN_NOT_EVALUABLE', '这次运行没有完整结束，不能评测。请重新运行。', 409);
    if (stored.receipt?.evaluatorVersion !== CANVAS_EVALUATOR_VERSION) throw new CanvasFault('EVALUATOR_VERSION_MISMATCH', '评测规则已经更新，这次旧的运行不能计入成绩。请重新运行。', 409);
    const expectedInput = await canvasInputDigest(s.input), actualInput = s.inputIdentity.kind === 'case' ? s.inputIdentity.case.inputDigest : s.inputIdentity.inputDigest;
    if (expectedInput !== actualInput) throw new CanvasFault('INPUT_MISMATCH', '这次运行保存的输入已经损坏，不能评测。请重新运行。', 409);
    await this.compileAuthenticatedHistory(sessionId, s);
    validateEditor(body.editorState, s.method.canonicalSolution);
    const set = getCanvasTaskSet(s.levelId)!;
    if (s.inputIdentity.kind === 'case' && (s.inputIdentity.case.taskSetVersion !== CANVAS_TASKSET_VERSION || s.inputIdentity.case.taskSetId !== set.taskSetId || !getCanvasTask(s.levelId, s.inputIdentity.case.caseId))) throw new CanvasFault('TASK_VERSION_MISMATCH', '这道正式题已经不在当前课程里。请重新选择正式题。', 409);
    const prior = await this.options.store.judgment(runId);
    if (prior) return { judgment: prior, progress: await this.progress(sessionId, body.workspaceId, s.levelId, s.method.methodHash), completion: prior.methodCompleted ? await this.options.store.completion(s.levelId, s.method.methodHash, CANVAS_TASKSET_VERSION) : null };
    const grade = gradeCanvasRun(stored.payload, s.inputIdentity.kind === 'case' ? getCanvasTask(s.levelId, s.inputIdentity.case.caseId)! : null), evaluationId = crypto.randomUUID(), evaluatedAt = this.time();
    const accepted = grade.outcome === 'success' && s.inputIdentity.kind === 'case' ? { workspaceId: body.workspaceId, levelId: s.levelId, methodHash: s.method.methodHash, case: s.inputIdentity.case, runId, evaluationId, evaluatorVersion: CANVAS_EVALUATOR_VERSION, origin: s.origin, acceptedAt: evaluatedAt } : null;
    const teachingPassed = grade.outcome === 'success' && s.target.kind === 'teaching';
    const result = await this.options.store.recordJudgment({ judgment: { evaluationId, runId, outcome: grade.outcome, summary: grade.summary, diagnostics: grade.diagnostics, evaluatedAt, externalCalls: { model: 0, tool: 0 }, teachingPassed, acceptedCase: accepted, methodCompleted: false, levelCompleted: false, firstCompletion: false }, snapshot: s, requiredCaseIds: set.cases.map(c => c.caseId), accepted, teachingRound: teachingPassed && s.target.kind === 'teaching' ? s.target.round : null, editorState: body.editorState });
    return { ...result, progress: await this.progress(sessionId, body.workspaceId, s.levelId, s.method.methodHash) };
  }
  active() { return this.flights.size > 0 || this.work.size > 0 || this.transports > 0; }
  sessionActive(sessionId: string) { return (this.principals.get(sessionId) ?? 0) > 0 || [...this.flights.values()].some(f => f.sessionId === sessionId); }
  cancelSession(sessionId: string) { for (const [runId, flight] of this.flights) if (flight.sessionId === sessionId) this.runtime.cancel(runId); }
  async cancelAll() { for (const runId of this.flights.keys()) this.runtime.cancel(runId); await Promise.all([...this.flights.values()].map(f => f.settled)); }
  async drain() { await Promise.all([...this.work, ...[...this.flights.values()].map(f => f.settled)]); if (this.transports) await new Promise<void>(resolve => this.transportWaiters.add(resolve)); await this.options.store.drain(); if (this.failures.size) throw new CanvasFault('STORAGE_WRITE_FAILED', '有运行记录没有保存成功。', 500); }
  async close() { await this.cancelAll(); await this.options.store.close(); }
}
type JsonObjectLike = Record<string, unknown>;
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
export function validateEditor(editorState: CanvasEditorState, graph: CanvasStartRequest['graph']) {
  CanvasEditorStateSchema.parse(editorState); const nodes = new Set(graph.nodes.map(n => n.id)), edges = new Set(graph.edges.map(e => e.id));
  if (Object.keys(editorState.positions).some(id => !nodes.has(id)) || Object.keys(editorState.displayNames).some(id => !nodes.has(id)) || editorState.selectedNodeIds.some(id => !nodes.has(id)) || Object.keys(editorState.edgeCurves).some(id => !edges.has(id)) || editorState.selectedEdgeIds.some(id => !edges.has(id))) throw new CanvasFault('EDITOR_STATE_SCOPE', '画布布局里有当前方案中不存在的组件或连线。');
}
