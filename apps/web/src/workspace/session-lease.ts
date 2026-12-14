import type { SessionConnection, SessionRunState, StartSessionRunRequest } from '@agent-learning/contracts';
import type { IndexedSessionStore } from './session-store';
import { sameConnection } from './session-store';
import type { LeaseRow } from './session-db';

export const isTerminalSessionRun = (state: SessionRunState) => ['completed', 'failed', 'cancelled', 'interrupted'].includes(state.status);
/** Expiry is informational only. Only authoritative terminal/idle responses release execution. */
export class SessionLease {
  private readonly channel: BroadcastChannel | undefined;
  private readonly listeners = new Set<() => void>();
  constructor(readonly store: IndexedSessionStore, readonly workspaceId: string, readonly ownerId: string) {
    this.channel = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel(`${store.workspace.name}:session-lease`);
    if (this.channel) this.channel.onmessage = () => { for (const listener of this.listeners) listener(); };
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  private changed(): void { this.channel?.postMessage({ workspaceId: this.workspaceId }); for (const listener of this.listeners) listener(); }
  async read(): Promise<LeaseRow | undefined> { return (await this.store.workspace.db).get('workspaceLeases', this.workspaceId); }
  async reserve(agentSessionId: string, commandId: string): Promise<number> {
    const tx = (await this.store.workspace.db).transaction('workspaceLeases', 'readwrite'); void tx.done.catch(() => undefined);
    const prior = await tx.store.get(this.workspaceId);
    if (prior?.ownerId) { await tx.done; throw new Error('SESSION_WORKSPACE_ACTIVE'); }
    const fence = (prior?.fence ?? 0) + 1;
    await tx.store.put({ workspaceId: this.workspaceId, fence, ownerId: this.ownerId, agentSessionId, commandId, lease: null }); await tx.done; this.changed(); return fence;
  }
  async accept(state: SessionRunState, expected?: SessionConnection): Promise<void> {
    const lease = state.lease;
    if (lease.workspaceId !== this.workspaceId || !sameConnection(lease, state.connection)) throw new Error('SESSION_SCOPE');
    const tx = (await this.store.workspace.db).transaction('workspaceLeases', 'readwrite'); void tx.done.catch(() => undefined);
    const prior = await tx.store.get(this.workspaceId);
    if (prior && (prior.fence > lease.runLeaseFence || (!prior.ownerId && prior.fence === lease.runLeaseFence && !isTerminalSessionRun(state)) || (prior.lease && prior.fence === lease.runLeaseFence && (prior.lease.connectionGeneration > lease.connectionGeneration || (prior.lease.runId !== lease.runId && !expected))) || (expected && prior.lease && !sameConnection(prior.lease, expected)))) { await tx.done; throw new Error('SESSION_CONNECTION_STALE'); }
    await tx.store.put({ ...prior, workspaceId: this.workspaceId, fence: lease.runLeaseFence, ownerId: lease.ownerId, agentSessionId: lease.agentSessionId, commandId: prior?.commandId ?? null, lease }); await tx.done; this.changed();
  }
  async saveStart(request: StartSessionRunRequest): Promise<void> {
    this.store.workspace.secrets.assertSafe(request);
    const tx = (await this.store.workspace.db).transaction('workspaceLeases', 'readwrite');
    const row = await tx.store.get(this.workspaceId);
    if (!row || row.ownerId !== this.ownerId || row.commandId !== request.commandId || row.lease) { await tx.done; throw new Error('SESSION_LEASE_STALE'); }
    await tx.store.put({ ...row, startRequest: request }); await tx.done;
  }
  async releaseConfirmed(state: SessionRunState): Promise<void> {
    if (!isTerminalSessionRun(state)) throw new Error('SESSION_WORKSPACE_ACTIVE');
    const tx = (await this.store.workspace.db).transaction('workspaceLeases', 'readwrite'); void tx.done.catch(() => undefined);
    const row = await tx.store.get(this.workspaceId);
    if (row?.lease && sameConnection(row.lease, state.connection)) await tx.store.put({ workspaceId: row.workspaceId, fence: row.fence, ownerId: null, agentSessionId: null, commandId: null, lease: null });
    await tx.done; this.changed();
  }
  /** Caller must first obtain an idle workspaceStatus after the particular start command settled. */
  async releaseReservation(commandId: string): Promise<void> {
    const tx = (await this.store.workspace.db).transaction('workspaceLeases', 'readwrite');
    const row = await tx.store.get(this.workspaceId);
    if (row?.commandId === commandId && !row.lease) await tx.store.put({ workspaceId: row.workspaceId, fence: row.fence, ownerId: null, agentSessionId: null, commandId: null, lease: null });
    await tx.done; this.changed();
  }
  /** Requires both workspaceStatus.active=null and status(oldRun)=SESSION_RUN_ENDED. */
  async releaseMissingRun(connection: SessionConnection): Promise<void> {
    const tx = (await this.store.workspace.db).transaction('workspaceLeases', 'readwrite');
    const row = await tx.store.get(this.workspaceId);
    if (row?.lease && sameConnection(row.lease, connection)) await tx.store.put({ workspaceId: row.workspaceId, fence: row.fence, ownerId: null, agentSessionId: null, commandId: null, lease: null });
    await tx.done; this.changed();
  }
  /** Upgrade old released rows without changing any active owner's fence or reservation. */
  async clearReleasedReferences(): Promise<void> {
    const tx = (await this.store.workspace.db).transaction('workspaceLeases', 'readwrite');
    const row = await tx.store.get(this.workspaceId);
    if (row && !row.ownerId) await tx.store.put({ workspaceId: row.workspaceId, fence: row.fence, ownerId: null, agentSessionId: null, commandId: null, lease: null });
    await tx.done; this.changed();
  }
  close(): void { this.channel?.close(); this.listeners.clear(); }
}
