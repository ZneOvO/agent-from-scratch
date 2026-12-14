import { SolutionSpecSchema, VERSIONS } from '@agent-learning/contracts';
import type { CompletionSnapshot, ConversationRevision, Draft, EvaluationReport, LevelManifest, RunReport } from '@agent-learning/contracts';
import { advanceBuildLoopSolution, BUILD_LOOP_PROMPTS, BUILD_LOOP_SYSTEM, buildLoopTeachingResult } from '../../../../packages/levels/src';
import type { WorkspaceServices } from '../WorkspaceApp';
import { newConversation } from '../workspace/conversation';
import { RunObserver } from '../workspace/observer';
import type { ObservationView } from '../workspace/observer';
import { connectionProblem } from './modules';
import { compileLoop, loopInput, loopRound } from './loop-state';
import type { LoopAttempt } from './loop-state';
import { readLoopEvidence } from './loop-evidence';

export interface LoopView {
  draft: Draft; conversation: ConversationRevision; attempts: LoopAttempt[]; busy: boolean;
  activities: Record<string, string[]>;
  runningBefore: LoopAttempt['before'] | null;
  message: string; observation?: ObservationView; completion?: CompletionSnapshot; fresh: boolean;
}
const terminal = (report: RunReport) => !['queued', 'running'].includes(report.status);
const delay = () => new Promise<void>(resolve => setTimeout(resolve, 150));
export function loopActivities(view: ObservationView, runId: string): Record<string, string[]> {
  if (view.trace.runId !== runId || !view.active || view.source !== 'live') return {};
  const pending = new Map<string, string>();
  for (const event of [...view.trace.events].sort((a, b) => a.seq - b.seq)) {
    if (event.runId !== runId || !event.nodeId || !event.activationId) continue;
    if (event.type === 'node.started') pending.set(event.activationId, event.nodeId);
    if (event.type === 'node.completed') pending.delete(event.activationId);
  }
  const result: Record<string, string[]> = {};
  for (const [id, node] of pending) (result[node] ??= []).push(id);
  return result;
}
/** One lifetime per opened level. UI tabs never own requests or content reads. */
export class LoopController {
  state: LoopView;
  private queue: Promise<unknown> = Promise.resolve();
  private epoch = 0;
  private initialized = false;
  private disposed = false;
  private pending: Promise<void> | undefined;
  private preparing: Promise<void> | undefined;
  private restoring = false;
  private stopping: Promise<void> | undefined;
  private viewEpoch = 0;
  private active: { attemptId: string; runId?: string; evaluationId?: string } | undefined;
  private listeners = new Set<() => void>();
  private observer: RunObserver;
  constructor(readonly services: WorkspaceServices, readonly level: LevelManifest, draft: Draft) {
    this.state = { draft, conversation: { ...newConversation(draft.draftId), system: BUILD_LOOP_SYSTEM, currentInput: BUILD_LOOP_PROMPTS[1] }, attempts: [], activities: {}, runningBefore: null, busy: false, message: '正在恢复第四关工作区…', fresh: false };
    this.observer = new RunObserver(services.api, services.store, observation => {
      if (!this.disposed && this.active?.runId === observation.trace.runId) this.publish({ observation, activities: loopActivities(observation, this.active.runId) });
    });
  }
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  snapshot = () => this.state;
  private publish(patch: Partial<LoopView>) { if (this.disposed) return; this.state = { ...this.state, ...patch }; for (const l of this.listeners) l(); }
  private enqueue<T>(fn: () => Promise<T>): Promise<T> { const next = this.queue.then(fn); this.queue = next.catch(() => undefined); return next; }
  async init() {
    if (this.initialized) return; this.initialized = true;
    try {
      const { store } = this.services;
      const conversation = await store.conversation(this.state.draft.draftId);
      if (!conversation) {
        const saved = await store.saveLoopHead(this.state.draft, this.state.conversation, this.state.draft.revision, null);
        this.publish(saved);
      } else this.publish({ conversation });
      const attempts = await store.loopAttempts(this.state.draft.draftId), completion = (await store.snapshots()).filter(s => s.levelId === this.level.id).at(-1);
      this.publish({ attempts, ...(completion ? { completion } : {}), message: '作品与完整尝试已恢复。刷新不会发起模型请求；需要时重新绑定当前会话。' });
    } catch (error) { this.error(error); }
  }
  error(error: unknown) { this.publish({ message: error instanceof Error ? error.message : '操作失败，旧图与记录保持不变。' }); }
  async edit(change: (draft: Draft) => Draft) {
    if (this.state.busy || this.restoring) return;
    const epoch = this.epoch;
    return this.enqueue(async () => {
      if (epoch !== this.epoch || this.disposed) return;
      const { draft, conversation } = this.state;
      const next = change(structuredClone(draft));
      const saved = await this.services.store.saveLoopHead(next, conversation, draft.revision, conversation.revisionId);
      this.publish(saved); // restore waits for this queue before its CAS.
      if (epoch === this.epoch) this.publish({ message: '图、配置与呈现状态已保存。' });
    }).catch(error => { if (epoch === this.epoch) this.error(error); });
  }
  private async attempts(epoch: number) { const attempts = await this.services.store.loopAttempts(this.state.draft.draftId); if (epoch === this.epoch) this.publish({ attempts }); }
  async start() {
    if (this.state.busy || this.restoring) return;
    let release!: () => void;
    const barrier = new Promise<void>(resolve => { release = resolve; });
    this.preparing = barrier;
    let launching: Promise<void> | undefined, attemptId: string | undefined;
    const { observation: _old, ...rest } = this.state; this.state = rest;
    this.publish({ busy: true, activities: {}, fresh: false, message: '检查当前图并保存运行前快照…' });
    const epoch = this.epoch;
    try {
      await this.queue;
      const problem = connectionProblem(this.state.draft, this.services.credentials); if (problem) throw new Error(problem.message);
      let { draft, conversation } = this.state;
      const round = loopRound(conversation);
      const preview = compileLoop(draft, conversation); if (!preview.ok) throw new Error(preview.diagnostics.map(d => `${d.nodeId ?? ''}.${d.path.at(-1) ?? ''} ${d.code}: ${d.message}`).join('\n'));
      if (round !== 2) conversation = { ...newConversation(draft.draftId), generation: conversation.generation + 1, teachingRound: round, system: BUILD_LOOP_SYSTEM, currentInput: BUILD_LOOP_PROMPTS[round] };
      const attempt: LoopAttempt = { attemptId: crypto.randomUUID(), draftId: draft.draftId, createdAt: new Date().toISOString(), before: { draft: structuredClone(draft), conversation: structuredClone(conversation) } };
      const saved = await this.services.store.saveLoopHead(draft, conversation, draft.revision, this.state.conversation.revisionId, attempt);
      // stop/restore waits on preparing, so adopt a committed head even when start was cancelled.
      this.publish(saved);
      if (epoch !== this.epoch) return;
      ({ draft, conversation } = saved);
      this.active = { attemptId: attempt.attemptId };
      this.publish({ runningBefore: attempt.before });
      attemptId = attempt.attemptId;
      await this.attempts(epoch);
      if (epoch !== this.epoch) return;
      const solution = SolutionSpecSchema.parse(draft.solution);
      const request = { protocolVersion: VERSIONS.api, requestId: crypto.randomUUID(), levelId: this.level.id, levelVersion: this.level.version, solution, input: loopInput(draft, conversation), bindingRefs: solution.bindings.map(b => ({ bindingId: b.bindingId, generation: this.services.credentials.status(b.bindingId)?.generation ?? null })) };
      const active = this.active;
      launching = (async () => {
        if (round === 3) { const response = await this.services.api.startEvaluation({ ...request, purpose: 'evaluation' }); active.evaluationId = response.handle.evaluationId; }
        else { const response = await this.services.api.startRun({ ...request, purpose: 'teaching' }); active.runId = response.handle.runId; }
        await this.services.store.updateLoopAttempt(attempt.attemptId, { ...(active.runId ? { runId: active.runId } : {}), ...(active.evaluationId ? { evaluationId: active.evaluationId } : {}) });
      })();
      this.pending = launching;
      await launching; if (this.pending === launching) this.pending = undefined;
      release(); if (this.preparing === barrier) this.preparing = undefined;
      if (epoch !== this.epoch) return;
      await this.observe(active, epoch);
    } catch (error) { if (attemptId) await this.services.store.updateLoopAttempt(attemptId, { error: error instanceof Error ? error.message : '启动或读取失败' }).catch(() => undefined); if (epoch === this.epoch) { await this.attempts(epoch); if (epoch === this.epoch) this.error(error); } }
    finally { release(); if (this.preparing === barrier) this.preparing = undefined; if (this.pending === launching) this.pending = undefined; if (epoch === this.epoch) { this.active = undefined; this.publish({ busy: false, activities: {}, runningBefore: null }); } }
  }
  private async observe(active: { attemptId: string; runId?: string; evaluationId?: string }, epoch: number) {
    let evaluation: EvaluationReport | undefined;
    if (active.evaluationId) {
      for (;;) {
        evaluation = (await this.services.api.getEvaluation(active.evaluationId)).report;
        if (epoch !== this.epoch || this.disposed) return;
        if (evaluation.snapshot.levelId !== this.level.id) throw new Error('EVALUATION_IDENTITY');
        const observedRunId = evaluation.slots.flatMap(s => s.attempts).at(-1)?.runId; if (observedRunId) active.runId = observedRunId;
        if (active.runId || ['completed', 'incomplete'].includes(evaluation.status)) break;
        await delay();
      }
    }
    if (!active.runId) throw new Error('本次没有运行记录；不会发起额外模型请求。');
    await this.services.store.updateLoopAttempt(active.attemptId, { runId: active.runId });
    await this.attempts(epoch);
    if (epoch !== this.epoch || this.disposed) return;
    await this.observer.watch(active.runId, this.level.id);
    if (epoch !== this.epoch || this.disposed) return;
    let report = (await this.services.api.getRun(active.runId)).report;
    while (!terminal(report)) { await delay(); if (epoch !== this.epoch || this.disposed) return; report = (await this.services.api.getRun(active.runId)).report; }
    await this.services.store.updateLoopAttempt(active.attemptId, { report });
    try {
      const evidence = await readLoopEvidence(this.services.api, report, (await this.services.store.trace(report.runId)).events);
      await this.services.store.updateLoopAttempt(active.attemptId, { evidence, error: '' });
    } catch (error) { await this.services.store.updateLoopAttempt(active.attemptId, { error: error instanceof Error ? error.message : '实际内容读取失败' }); }
    if (epoch !== this.epoch || this.disposed) return;
    await this.attempts(epoch);
    if (active.evaluationId) {
      do { evaluation = (await this.services.api.getEvaluation(active.evaluationId)).report; if (epoch !== this.epoch || this.disposed) return; if (['completed', 'incomplete'].includes(evaluation.status)) break; await delay(); } while (evaluation.status !== 'completed' && evaluation.status !== 'incomplete');
      await this.saveCompletion(evaluation, epoch);
    } else this.publish({ message: report.status === 'completed' ? '本轮真实运行已保存。检查消息后可保存并进入下一轮。' : '本次未完成，旧尝试保留；可以恢复或手动重试。' });
  }
  private async saveCompletion(report: EvaluationReport, epoch: number) {
    if (epoch !== this.epoch || this.disposed) return;
    if (report.snapshot.levelId !== this.level.id) throw new Error('EVALUATION_IDENTITY');
    if (report.status !== 'completed' || report.conclusion !== 'passed') { this.publish({ message: '本次未通关。重试会保留接线并启动全新两页任务。' }); return; }
    const existed = (await this.services.store.snapshots()).some(s => s.evaluationId === report.evaluationId);
    const completion = await this.services.store.applyCompletion(report, this.level.rewards);
    if (!completion.ok) throw new Error('通过报告尚未保存：请重新读取该尝试的评测结果。');
    if (epoch === this.epoch) this.publish({ completion: completion.value, fresh: !existed, message: '本次通过方案与进度已成功保存。工具循环已解锁。' });
  }
  async retryCompletion(attempt: LoopAttempt) { if (!attempt.evaluationId) return; const epoch = this.epoch; try { await this.saveCompletion((await this.services.api.getEvaluation(attempt.evaluationId)).report, epoch); } catch (e) { if (epoch === this.epoch) this.error(e); } }
  async advance(attemptId: string) {
    if (this.state.busy) return;
    const epoch = this.epoch;
    return this.enqueue(async () => {
      if (epoch !== this.epoch || this.restoring || this.disposed) return;
      const attempt = (await this.services.store.loopAttempts(this.state.draft.draftId)).find(a => a.attemptId === attemptId);
      if (epoch !== this.epoch || this.restoring || this.disposed) return;
      const round = loopRound(this.state.conversation);
      if (!attempt?.report || !attempt.evidence || attempt.error || round === 3 || loopRound(attempt.before.conversation) !== round || attempt.before.conversation.generation !== this.state.conversation.generation) throw new Error('选择本轮完整、已保存且身份一致的真实尝试后再推进。');
      const result = buildLoopTeachingResult(round, attempt.report); if (!result.ok) throw new Error(result.message);
      const conversation: ConversationRevision = { ...newConversation(this.state.draft.draftId), generation: this.state.conversation.generation + 1, teachingRound: round + 1, system: BUILD_LOOP_SYSTEM, currentInput: BUILD_LOOP_PROMPTS[round + 1 as 2 | 3], history: 'history' in result ? result.history : [], sourceRunIds: round === 1 ? [attempt.report.runId] : [] };
      const draft = structuredClone(this.state.draft); draft.solution = advanceBuildLoopSolution(SolutionSpecSchema.parse(attempt.before.draft.solution), round + 1 as 2 | 3);
      delete draft.editorState.fieldValues.loopWiring;
      const saved = await this.services.store.saveLoopHead(draft, conversation, this.state.draft.revision, this.state.conversation.revisionId);
      this.publish(saved);
      if (epoch !== this.epoch) return;
      this.epoch++; this.publish({ ...saved, message: '新一轮骨架与会话已原子保存；请亲手连接新增端口。' });
    }).catch(e => { if (epoch === this.epoch) this.error(e); });
  }
  stop(): Promise<void> {
    if (this.stopping) return this.stopping;
    const task = this.performStop();
    this.stopping = task;
    void task.finally(() => { if (this.stopping === task) this.stopping = undefined; }).catch(() => undefined);
    return task;
  }
  private async performStop() {
    const epoch = ++this.epoch;
    ++this.viewEpoch;
    this.publish({ busy: true, activities: {}, message: '等待已发出的启动响应并停止活动运行…' });
    let settled = false;
    try {
      await this.preparing;
      await this.pending;
      const active = this.active;
      this.observer.detach();
      if (active?.evaluationId) {
        let report = (await this.services.api.cancelEvaluation(active.evaluationId, { protocolVersion: VERSIONS.api, requestId: crypto.randomUUID() })).report;
        while (!['completed', 'incomplete'].includes(report.status)) { await delay(); report = (await this.services.api.getEvaluation(active.evaluationId)).report; }
        const cancelledRunId = report.slots.flatMap(s => s.attempts).at(-1)?.runId; if (cancelledRunId) active.runId = cancelledRunId;
      }
      if (active?.runId) {
        let report = (await this.services.api.cancelRun(active.runId, { protocolVersion: VERSIONS.api, requestId: crypto.randomUUID() })).report;
        while (!terminal(report)) { await delay(); report = (await this.services.api.getRun(active.runId)).report; }
        if (report.runId !== active.runId) throw new Error('RUN_IDENTITY');
        await this.services.store.updateLoopAttempt(active.attemptId, { runId: active.runId, report });
        // Cancellation responses confirm cleanup. Drain the saved run's terminal tail,
        // then project that same authoritative report to every reading surface.
        await this.observer.watch(active.runId, this.level.id);
        await this.services.store.saveRun(report, this.level.id);
        const trace = await this.services.store.trace(active.runId);
        if (epoch !== this.epoch || this.disposed) return;
        const message = report.status === 'cancelled' ? '已停止。部分回复和本次尝试已保存，可以手动重试。' : '运行已结束。已有记录保留，可以查看本次结果或手动重试。';
        const previous = this.state.observation?.trace.runId === active.runId ? this.state.observation : undefined;
        this.publish({ observation: { ...previous, source: 'live', connection: 'connected', trace, report, active: false, message }, activities: {}, message });
      } else {
        this.publish({ message: '启动已取消，没有活动运行；可以手动重试。' });
      }
      this.active = undefined; this.pending = undefined;
      await this.attempts(epoch);
      settled = true;
    } catch (error) {
      throw new Error(`停止尚未确认，当前图保持锁定。请再次点击停止以确认清理状态。${error instanceof Error ? `（${error.message}）` : ''}`, { cause: error });
    } finally { if (settled && epoch === this.epoch && !this.restoring) this.publish({ busy: false, activities: {}, runningBefore: null }); }
  }
  async restore(attempt: LoopAttempt) {
    if (this.restoring) return;
    this.restoring = true;
    let stopped = false;
    this.publish({ busy: true });
    try {
      await this.stop(); stopped = true; await this.queue;
      this.publish({ busy: true });
      const current = this.state;
      const conversation = { ...structuredClone(attempt.before.conversation), revisionId: crypto.randomUUID(), generation: current.conversation.generation + 1, createdAt: new Date().toISOString() };
      const saved = await this.services.store.saveLoopHead(structuredClone(attempt.before.draft), conversation, current.draft.revision, current.conversation.revisionId);
      const { observation: _old, ...rest } = this.state; this.state = rest;
      this.publish({ ...saved, message: '已原子恢复图、绑定、配置、呈现与会话；旧尝试保持原样。', fresh: false });
    } catch (error) { this.error(error); }
    finally { this.restoring = false; if (stopped) this.publish({ busy: false, activities: {}, runningBefore: null }); }
  }
  async replay(attempt: LoopAttempt) { if (this.state.busy || !attempt.runId) return; const epoch = this.epoch, viewEpoch = ++this.viewEpoch, draftId = this.state.draft.draftId; await this.observer.replay(attempt.runId); const trace = await this.services.store.trace(attempt.runId); if (epoch !== this.epoch || viewEpoch !== this.viewEpoch || draftId !== this.state.draft.draftId || this.disposed) return; this.publish({ observation: { trace, ...(attempt.report ? { report: attempt.report } : {}), active: false, source: 'history', message: '保存的旧尝试，不重新调用模型。' } }); }
  async resume(attempt: LoopAttempt) {
    if (this.state.busy || this.restoring || (!attempt.runId && !attempt.evaluationId)) return;
    const epoch = this.epoch;
    this.active = { attemptId: attempt.attemptId, ...(attempt.runId ? { runId: attempt.runId } : {}), ...(attempt.evaluationId ? { evaluationId: attempt.evaluationId } : {}) };
    this.publish({ runningBefore: attempt.before });
    this.publish({ busy: true, message: '读取已保存运行，不重新发起模型请求…' });
    try { await this.observe(this.active, epoch); } catch (e) { if (epoch === this.epoch) this.error(e); }
    finally { if (epoch === this.epoch) { this.active = undefined; this.publish({ busy: false, activities: {}, runningBefore: null }); } }
  }
  dispose() { this.disposed = true; this.epoch++; this.observer.detach(); this.listeners.clear(); }
}
