import { ContentRefSchema, ModelBindingSchema, RunEventSchema, VERSIONS } from '@agent-learning/contracts';
import type { ApiClient, DisplayEvent, RunReport } from '@agent-learning/contracts';
import { ApiFailure } from '../api/client';
import type { IndexedWorkspace, LocalTrace, RequestedModel, RunSummary } from './store';

export function describeEvent(event: DisplayEvent): { text: string; delta: string; reasoning?: string; contentId?: string } {
  if (event.payload && typeof event.payload === 'object' && !Array.isArray(event.payload) && 'contentRef' in event.payload) {
    const ref = ContentRefSchema.safeParse(event.payload['contentRef']);
    if (ref.success) return { text: String(event.payload['summary'] ?? '大内容已单独保存'), delta: '', contentId: ref.data.contentId };
  }
  const parsed = RunEventSchema.safeParse(event);
  if (!parsed.success) return { text: `暂不支持的展示事件 ${event.type} / ${event.schemaVersion}\n${JSON.stringify(event.payload, null, 2)}`, delta: '' };
  if (parsed.data.type === 'model.delta' && parsed.data.payload.delta.kind === 'text') return { text: parsed.data.payload.delta.text, delta: parsed.data.payload.delta.text };
  if (parsed.data.type === 'model.delta' && parsed.data.payload.delta.kind === 'reasoning') return { text: parsed.data.payload.delta.text, delta: '', reasoning: parsed.data.payload.delta.text };
  return { text: JSON.stringify(parsed.data.payload, null, 2), delta: '' };
}
export interface ObservationView { source?: 'live' | 'history'; connection?: 'connecting' | 'connected' | 'disconnected' | 'stopping'; trace: LocalTrace; report?: RunReport; summary?: RunSummary; models?: RequestedModel[]; message: string; active: boolean }
export function missingEventRanges(trace: LocalTrace, lastSeq = trace.events.at(-1)?.seq ?? trace.cursor): { fromSeq: number; toSeq: number }[] {
  const intervals = [...trace.events.map(event => ({ fromSeq: event.seq, toSeq: event.seq })), ...trace.gaps].sort((a, b) => a.fromSeq - b.fromSeq);
  const missing: { fromSeq: number; toSeq: number }[] = []; let next = 1;
  for (const interval of intervals) { if (interval.fromSeq > next) missing.push({ fromSeq: next, toSeq: interval.fromSeq - 1 }); next = Math.max(next, interval.toSeq + 1); }
  if (next <= lastSeq) missing.push({ fromSeq: next, toSeq: lastSeq });
  return missing;
}
export class RunObserver {
  private controller: AbortController | undefined;
  private generation = 0;
  constructor(private readonly api: ApiClient, private readonly store: IndexedWorkspace, private readonly update: (view: ObservationView) => void) {}
  private async requestedModels(report: RunReport): Promise<RequestedModel[]> {
    const models: RequestedModel[] = [];
    for (const call of report.calls.filter(call => call.kind === 'model' && call.status !== 'rejected')) {
      try {
        const response = await this.api.getContent(report.runId, call.requestRef.contentId);
        if (response.contentRef.digest !== call.requestRef.digest) continue;
        const content = response.content;
        const binding = ModelBindingSchema.safeParse(content && typeof content === 'object' && !Array.isArray(content) ? content['binding'] : undefined);
        if (binding.success && binding.data.bindingId === call.bindingId) models.push({ bindingId: binding.data.bindingId, model: binding.data.model, endpoint: binding.data.endpoint });
      } catch { /* A content-retention failure does not rewrite an already finalized run. */ }
    }
    return models;
  }
  async watch(runId: string, levelId: string, reconnects = 0): Promise<void> {
    this.detach(); const generation = this.generation; const controller = new AbortController(); this.controller = controller;
    let trace = await this.store.trace(runId);
    if (generation !== this.generation) return;
    const retry = async () => {
      if (!reconnects || generation !== this.generation) return;
      await new Promise<void>(resolve => {
        const done = () => { clearTimeout(timer); controller.signal.removeEventListener('abort', done); resolve(); };
        const timer = setTimeout(done, 1000); controller.signal.addEventListener('abort', done, { once: true });
      });
      if (generation === this.generation && !controller.signal.aborted) await this.watch(runId, levelId, reconnects - 1);
    };
    this.update({ source: 'live', connection: 'connecting', trace, active: true, message: '正在观察运行…' });
    try {
      const initial = (await this.api.getRun(runId)).report;
      if (generation !== this.generation) return;
      await this.store.saveRun(initial, levelId);
      if (generation !== this.generation) return;
      // A terminal report may still have a tail of events. Always drain from the durable cursor.
      this.update({ source: 'live', connection: 'connected', trace, report: initial, active: ['queued', 'running'].includes(initial.status), message: '事件连接已建立' });
      let observedTerminal = !['queued', 'running'].includes(initial.status);
      for await (const response of this.api.observeRun(runId, trace.cursor, controller.signal)) {
        if (generation !== this.generation) return;
        const observation = response.observation;
        if (observation.runId !== runId) throw new Error('RUN_IDENTITY');
        observedTerminal ||= !['queued', 'running'].includes(observation.status) || observation.events.some(event => { const parsed = RunEventSchema.safeParse(event); return parsed.success && (parsed.data.type === 'run.completed' || parsed.data.type === 'run.status' && !['queued', 'running'].includes(parsed.data.payload.status)); });
        const saved = await this.store.appendEvents(runId, observation.events, observation.gap ?? undefined);
        if (!saved.ok) throw new Error('LOCAL_STORAGE');
        trace = await this.store.trace(runId);
        if (generation !== this.generation) return;
        this.update({ source: 'live', connection: 'connected', trace, report: initial, active: !observedTerminal, message: trace.cursor < observation.nextSeq ? '事件序列存在缺口；续接将从最后连续保存位置读取。' : '运行轨迹已保存' });
        if (!['queued', 'running'].includes(observation.status)) break;
      }
      if (generation !== this.generation) return;
      if (!observedTerminal) this.update({ source: 'live', connection: 'disconnected', trace, report: initial, active: true, message: '事件连接已断开，状态待确认；可以停止或查询续接。' });
      const report = (await this.api.getRun(runId)).report;
      if (generation !== this.generation) return;
      const models = await this.requestedModels(report);
      if (generation !== this.generation) return;
      await this.store.saveRun(report, levelId, models);
      if (generation !== this.generation) return;
      this.update({ source: 'live', connection: !observedTerminal && ['queued', 'running'].includes(report.status) ? 'disconnected' : 'connected', trace, report, models, active: !observedTerminal && ['queued', 'running'].includes(report.status), message: ['queued', 'running'].includes(report.status) ? '事件连接已断开，运行可能仍在继续；点击续接。' : report.status === 'completed' ? '运行结束。通关状态以正式评测报告为准。' : '回复未完成，已保留部分文字。' });
      if (!observedTerminal && ['queued', 'running'].includes(report.status)) await retry();
    } catch (error) {
      if (generation !== this.generation || controller.signal.aborted) return;
      const expired = error instanceof ApiFailure && error.expired;
      this.update({ source: 'live', connection: 'disconnected', trace, active: !expired, message: expired ? '会话或运行已失效，本次视图标为未完成。已保存作品保留，请重新建立会话并绑定凭据。' : error instanceof ApiFailure ? error.message : '观察或本地保存失败，请保留页面并重试续接。' });
      if (!expired) await retry();
    }
  }
  async stop(runId: string, levelId: string): Promise<void> {
    this.detach();
    const generation = this.generation;
    const trace = await this.store.trace(runId);
    this.update({ source: 'live', connection: 'stopping', trace, active: false, message: '已结束等待，正在请求停止。部分回复保留。' });
    try {
      const report = (await this.api.cancelRun(runId, { protocolVersion: VERSIONS.api, requestId: crypto.randomUUID() })).report;
      await this.store.saveRun(report, levelId);
      if (generation !== this.generation) return;
      this.update({ source: 'live', connection: 'connected', trace, report, active: false, message: '已请求停止。已有成绩保留。' });
    } catch { if (generation === this.generation) this.update({ source: 'live', connection: 'disconnected', trace, active: false, message: '停止请求未确认。请查询服务状态；不会重新发出模型请求。' }); }
  }
  async replay(runId: string): Promise<void> {
    this.detach(); const generation = this.generation; const trace = await this.store.trace(runId);
    if (generation !== this.generation) return;
    const summary = (await this.store.summaries()).find(item => item.runId === runId);
    if (generation !== this.generation) return;
    this.update({ source: 'history', connection: 'connected', trace, ...(summary ? { summary, models: summary.models } : {}), active: false, message: '本地回看 · 不调用模型或工具' });
  }
  detach(): void { this.generation++; this.controller?.abort(); this.controller = undefined; }
}
