import { RunEventSchema } from '@agent-learning/contracts';
import type { RunStatus } from '@agent-learning/contracts';
import { missingEventRanges } from './observer';
import type { ObservationView } from './observer';

export type ModuleActivity = { label: string; running: boolean; nodeId?: string; activationId?: string };
export interface RunPresentation { phase: 'idle' | 'preparing' | 'model' | 'tool' | 'settling' | 'uncertain' | 'terminal' | 'history'; label: string; runId?: string; modules: Record<'llm' | 'messages' | 'tools', ModuleActivity> }
const terminal = (status: RunStatus | undefined) => status && !['queued', 'running'].includes(status) ? status : undefined;
const labels = { completed: '运行完成', failed: '运行失败', cancelled: '已停止', interrupted: '运行中断', queued: '正在排队', running: '准备执行' };

/** Only observed identities/kinds determine activity; the editable draft is not an input. */
export function projectRun(view?: ObservationView, preparing = false): RunPresentation {
  const modules: RunPresentation['modules'] = { llm: { label: '', running: false }, messages: { label: '', running: false }, tools: { label: '', running: false } };
  if (!view) return { phase: preparing ? 'preparing' : 'idle', label: preparing ? '准备运行' : '尚未运行', modules };
  const runId = view.trace.runId;
  const report = view.report?.runId === runId ? view.report : undefined;
  const summary = view.summary?.runId === runId ? view.summary : undefined;
  const active = new Map<string, { module: keyof typeof modules; nodeId: string; activationId: string }>();
  const seen = new Set<keyof typeof modules>();
  let ended: RunStatus | undefined;
  let unsupported = false;
  for (const raw of [...view.trace.events].filter(event => event.runId === runId).sort((a, b) => a.seq - b.seq)) {
    const parsed = RunEventSchema.safeParse(raw);
    if (!parsed.success) { unsupported = true; continue; }
    const event = parsed.data;
    if (event.type === 'run.completed' || event.type === 'run.status' && terminal(event.payload.status)) ended = event.payload.status;
    if (!event.nodeId || !event.activationId) continue;
    const key = `${event.nodeId}/${event.activationId}`;
    if (event.type === 'node.started' || event.type === 'model.delta') {
      const kind = event.type === 'model.delta' ? 'llm.call' : event.payload.kind;
      const module = kind === 'llm.call' ? 'llm' : kind === 'tools.execute' ? 'tools' : kind === 'messages.build' ? 'messages' : undefined;
      if (module) { seen.add(module); active.set(key, { module, nodeId: event.nodeId, activationId: event.activationId }); }
    }
    if (event.type === 'node.completed' || event.type === 'call.recorded' && event.payload.status !== 'sent' && event.payload.activationId === event.activationId) active.delete(key);
  }
  const done = ended ?? terminal(report?.status) ?? terminal(summary?.status);
  const history = view.source === 'history';
  const uncertain = view.connection === 'disconnected' || view.connection === 'stopping' || unsupported || view.trace.gaps.length > 0 || missingEventRanges(view.trace, report?.lastSeq).length > 0;
  if (history || done || uncertain) {
    const label = history ? `历史回放 · ${done ? labels[done] : '状态待确认'}` : done ? labels[done] : '状态待确认';
    for (const module of seen) modules[module] = { label, running: false };
    // A terminal summary can outlive locally trimmed node events.
    if (!seen.size) modules.llm = { label, running: false };
    return { phase: history ? 'history' : done ? 'terminal' : 'uncertain', label, runId, modules };
  }
  for (const entry of active.values()) modules[entry.module] = { label: entry.module === 'llm' ? '正在调用…' : entry.module === 'tools' ? '正在执行工具…' : '正在组织消息', running: true, nodeId: entry.nodeId, activationId: entry.activationId };
  for (const module of seen) if (!modules[module].running) modules[module] = { label: '本次已执行', running: false };
  const phase = modules.tools.running ? 'tool' : modules.llm.running ? 'model' : seen.size ? 'settling' : 'preparing';
  return { phase, label: phase === 'tool' ? '工具执行中' : phase === 'model' ? '模型调用中' : phase === 'settling' ? '等待运行结果' : '准备运行', runId, modules };
}

/** Session-only eligibility: re-reading or restoring an old evaluation cannot celebrate. */
export class CompletionNotifications {
  private started = new Set<string>();
  private shown = new Set<string>();
  startedHere(evaluationId: string) { this.started.add(evaluationId); }
  saved(evaluationId: string, snapshotId: string, existed: boolean): boolean {
    const key = `${evaluationId}/${snapshotId}`;
    if (existed || !this.started.has(evaluationId) || this.shown.has(key)) return false;
    this.shown.add(key); return true;
  }
}
