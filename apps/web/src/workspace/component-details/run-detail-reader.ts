import type { ContentRef } from '@agent-learning/contracts';
import { canvasApi } from '../canvas-api';
import { runMatchesScope, sameRunSnapshot, scopeKey } from './run-detail-model';
import type { DetailContentResponse, DetailReadApi, DetailReadState, DetailScope } from './run-detail-model';

/** Read-only, scoped asynchronous boundary. It never compiles, starts, evaluates or persists.
 * Workbench calls select on scope/new-attempt changes and refresh for polling; subscribers
 * keep their own focus, configuration drafts and selected activation by identity. */
export class RunDetailReader {
  private epoch = 0;
  private serial = 0;
  private expectedRunId: string | undefined;
  /** 最近发出去的那次读取。 */
  private latest: Promise<void> = Promise.resolve();
  private listeners = new Set<() => void>();
  private state: DetailReadState = { scope: null, phase: 'idle', run: null, evidence: null, evidenceState: 'missing', message: null };
  constructor(private readonly api: DetailReadApi = canvasApi) {}
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private update(state: DetailReadState) { this.state = state; for (const listener of this.listeners) listener(); }
  async select(scope: DetailScope, expectedRunId?: string) {
    if (this.state.scope && scopeKey(this.state.scope) === scopeKey(scope) && this.expectedRunId === expectedRunId) return this.refresh();
    this.epoch++; this.expectedRunId = expectedRunId;
    this.update({ scope: structuredClone(scope), phase: 'loading', run: null, evidence: null, evidenceState: 'loading', message: null });
    await this.refresh();
  }
  clear() { this.epoch++; this.serial++; this.expectedRunId = undefined; this.update({ scope: null, phase: 'idle', run: null, evidence: null, evidenceState: 'missing', message: null }); }
  /**
   * 读一遍最新的，读到了才回来。中途又有人读，这一次就被顶掉，手上还是旧的，所以一直等到最后发出去的那次：
   * 不然跑完时拿到的是“已跑完”加一份中途的记录，画布上后半截的线就不绿了。
   */
  async refresh() {
    let waiting: Promise<void> = this.latest = this.read(); await waiting;
    while (waiting !== this.latest) { waiting = this.latest; await waiting; }
  }
  private async read() {
    const scope = this.state.scope;
    if (!scope) return;
    const serial = ++this.serial, epoch = this.epoch;
    const fresh = () => serial === this.serial && epoch === this.epoch;
    const { origin: _origin, ...request } = scope;
    try {
      const latest = await this.api.latestAttempt(request);
      if (!fresh()) return;
      if (latest.run && (!runMatchesScope(latest.run, scope) || this.expectedRunId && latest.run.runId !== this.expectedRunId)) throw new Error('identity');
      if (!latest.run) {
        if (this.expectedRunId) throw new Error('identity');
        this.update({ scope, phase: 'ready', run: null, evidence: null, evidenceState: 'missing', message: null }); return;
      }
      const run = latest.run;
      // A new attempt invalidates content requests immediately, including same-scope races.
      if (this.state.run?.runId !== run.runId) this.epoch++;
      const evidenceEpoch = this.epoch;
      // 同一次运行也会从进行中变成已完成。此时旧记录可能还没有最后一批工具结果。
      const previous = this.state.run;
      const same = previous && previous.status === run.status && previous.persistence === run.persistence && sameRunSnapshot(previous, run);
      this.update({ scope, phase: 'ready', run, evidence: same ? this.state.evidence : null, evidenceState: same && this.state.evidence ? 'available' : 'loading', message: null });
      try {
        const value = await this.api.evidence(run.runId);
        if (serial !== this.serial || evidenceEpoch !== this.epoch) return;
        if (!sameRunSnapshot(run, value.run) || !runMatchesScope(value.run, scope) || value.evidence && value.evidence.runId !== run.runId) {
          this.update({ ...this.state, evidence: null, evidenceState: 'mismatch', message: '证据身份不符，拒绝显示。' }); return;
        }
        this.update({ scope, phase: 'ready', run: value.run, evidence: value.evidence, evidenceState: value.evidence ? 'available' : 'missing', message: null });
      } catch {
        if (serial === this.serial && evidenceEpoch === this.epoch) this.update({ ...this.state, evidence: null, evidenceState: 'error', message: '此 Run 的执行证据读取失败。' });
      }
    } catch {
      if (fresh()) this.update({ scope, phase: 'error', run: null, evidence: null, evidenceState: 'error', message: '最近尝试读取失败或身份不符。未回退到旧运行。' });
    }
  }
  async readContent(runId: string, ref: ContentRef): Promise<DetailContentResponse | null> {
    const epoch = this.epoch;
    if (this.state.run?.runId !== runId) return null;
    const owned = this.state.run.report?.calls.some(call => call.runId === runId && [call.requestRef, call.resultRef].some(item => item?.contentId === ref.contentId && item.digest === ref.digest));
    if (!owned) throw new Error('内容引用不属于本次 Run。');
    const value = await this.api.content(runId, ref.contentId);
    if (epoch !== this.epoch || this.state.run?.runId !== runId) return null;
    if (value.runId !== runId || value.contentRef.contentId !== ref.contentId || value.contentRef.digest !== ref.digest) throw new Error('内容响应身份不符。');
    return value;
  }
}
