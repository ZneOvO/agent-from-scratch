import type { SessionExecutionIdentity, SessionRunState } from '@agent-learning/contracts';
import type { IndexedSessionStore } from './session-store';
import type { LeaseRow, StoredRun } from './session-db';

export const isTerminalSessionRun = (state: Pick<SessionRunState, 'status'>) => ['completed', 'failed', 'cancelled', 'interrupted'].includes(state.status);
const released = (row: LeaseRow): LeaseRow => ({ workspaceId: row.workspaceId, fence: row.fence, ownerId: null, agentSessionId: null, commandId: null, lease: null });
/**
 * 工作区的占用标记。存在浏览器里，所以两个标签页不会同时开始运行，运行期间也不能改方案。
 * 它不会过期：运行结束时放开；占着它的页面关掉了，由下一个页面收尾后放开。
 */
export class SessionLease {
  private readonly channel: BroadcastChannel | undefined;
  private readonly listeners = new Set<() => void>();
  /** 这个页面替已经关掉的页面收尾的那次运行。几个会话关卡共用这个标记，不一定是运行所在的那一关来收尾。 */
  interrupted: StoredRun | null = null;
  constructor(readonly store: IndexedSessionStore, readonly workspaceId: string, readonly ownerId: string) {
    this.channel = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel(`${store.workspace.name}:session-lease`);
    if (this.channel) this.channel.onmessage = () => { for (const listener of this.listeners) listener(); };
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  /** 告诉同一个页面和别的标签页：占用情况或会话内容变了。 */
  changed(): void { this.channel?.postMessage({ workspaceId: this.workspaceId }); for (const listener of this.listeners) listener(); }
  async read(): Promise<LeaseRow | undefined> { return (await this.store.workspace.db).get('workspaceLeases', this.workspaceId); }
  private async update(change: (row: LeaseRow | undefined) => LeaseRow | undefined): Promise<void> {
    const tx = (await this.store.workspace.db).transaction('workspaceLeases', 'readwrite'); void tx.done.catch(() => undefined);
    try { const next = change(await tx.store.get(this.workspaceId)); if (next) await tx.store.put(next); await tx.done; }
    catch (error) { try { tx.abort(); } catch { /* finished */ } throw error; }
    this.changed();
  }
  /** 占下工作区，返回这次占用的序号。序号只增不减。 */
  async reserve(agentSessionId: string): Promise<number> {
    let fence = 1;
    await this.update(row => {
      if (row?.ownerId) throw new Error('SESSION_WORKSPACE_ACTIVE');
      fence = (row?.fence ?? 0) + 1;
      return { workspaceId: this.workspaceId, fence, ownerId: this.ownerId, agentSessionId, commandId: null, lease: null };
    });
    return fence;
  }
  /** 记下正在进行的是哪一次运行。自动接着做下一任务时，换成新的那次。 */
  async hold(identity: SessionExecutionIdentity): Promise<void> {
    await this.update(row => {
      if (row?.ownerId !== this.ownerId || row.fence !== identity.runLeaseFence) throw new Error('SESSION_WORKSPACE_ACTIVE');
      return { ...row, agentSessionId: identity.agentSessionId, lease: identity };
    });
  }
  async release(): Promise<void> { await this.update(row => row?.ownerId === this.ownerId ? released(row) : undefined); }
  /** 占着它的页面已经没了。只放开读到的那一次占用，免得误放别人刚占下的。 */
  async releaseLost(lost: LeaseRow): Promise<void> { await this.update(row => row && row.ownerId === lost.ownerId && row.fence === lost.fence ? released(row) : undefined); }
  close(): void { this.channel?.close(); this.listeners.clear(); }
}
