// 连接选择：记住每个文档里每个绑定选了哪个连接、有没有授权。
// 从 apps/server/src/connection-selections.ts 搬来，规则不变。
import { CanvasFault } from '@agent-learning/contracts';
import type { ConnectionScope, ConnectionTarget, CredentialBindingStatus } from '@agent-learning/contracts';
import { stableJson as canonical } from '../../../../packages/capabilities/src';
import type { LocalConnection as DesktopConnection } from './connection-schema';

interface Selection { target: ConnectionTarget; connection: DesktopConnection; generation: number | undefined }
interface Carried { connection: DesktopConnection; generation: number; taken: boolean }
export interface CredentialAccess {
  revoke(sessionId: string, bindingId: string): void;
  describe(sessionId: string, bindingId: string): CredentialBindingStatus;
  /** Authorizes `to` with the secret `from` holds, inside the vault. Null when that is not possible. */
  copy(sessionId: string, from: string, to: string): CredentialBindingStatus | null;
}
/** A connection's account identity: a fresh "new connection" is named after its own binding, so two
 * fresh connections with the same settings are the same account; a saved connection keeps its id. */
const account = (connection: DesktopConnection, bindingId: string) => canonical({ ...connection, id: connection.id === bindingId ? null : connection.id });

/** One active document per session, independent selections within that document.
 *
 * Moving to another document (the next level) carries the previous document's bound authorizations for
 * one step (docs/plans/learner-experience/standards.md, section 8). The first selection of a binding in
 * the new document is authorized at once when it names the same account with identical settings: the same
 * binding takes its authorization over; another binding gets a copy made inside the vault, but only when
 * exactly one carried authorization matches. No secret leaves the vault. Anything else starts unbound as
 * before, and carried authorizations the new document did not take are revoked at the next change. */
export class ConnectionSelections {
  private readonly sessions = new Map<string, { scope: ConnectionScope; selections: Map<string, Selection>; carried: Map<string, Carried> }>();
  private readonly credentials: CredentialAccess;
  constructor(credentials: CredentialAccess | ((sessionId: string, bindingId: string) => void)) {
    // A bare revoke callback keeps the original behaviour: nothing is described, so nothing is carried.
    this.credentials = typeof credentials === 'function' ? { revoke: credentials, describe: (_, bindingId) => ({ bindingId, state: 'missing', generation: 0, origin: 'https://unbound.invalid', expiresAt: null }), copy: () => null } : credentials;
  }
  activate(input: Omit<ConnectionScope, 'scopeId'>): ConnectionScope {
    const previous = this.sessions.get(input.sessionId), carried = new Map<string, Carried>();
    if (previous) {
      // Only one step is carried: what the previous document did not take ends here.
      for (const [id, entry] of previous.carried) if (!entry.taken) this.credentials.revoke(input.sessionId, id);
      for (const [id, selection] of previous.selections) {
        if (selection.generation === undefined) this.credentials.revoke(input.sessionId, id);
        else carried.set(id, { connection: structuredClone(selection.connection), generation: selection.generation, taken: false });
      }
    }
    const scope = { ...input, scopeId: crypto.randomUUID() };
    this.sessions.set(input.sessionId, { scope, selections: new Map(), carried });
    return scope;
  }
  private scope(target: ConnectionTarget) {
    const entry = this.sessions.get(target.sessionId);
    if (!entry || canonical(entry.scope) !== canonical({ workspaceId: target.workspaceId, sessionId: target.sessionId, documentKey: target.documentKey, scopeId: target.scopeId })) this.reject();
    return entry!;
  }
  private reject(): never { throw new CanvasFault('CONNECTION_SCOPE', '这个连接操作和当前页面的状态对不上，请刷新页面再试。', 403); }
  /** The carried authorization this first selection may use, if exactly one fits. */
  private carriedFor(entry: { carried: Map<string, Carried> }, target: ConnectionTarget, connection: DesktopConnection): CredentialBindingStatus | null {
    const wanted = account(connection, target.bindingId);
    const fits = [...entry.carried].filter(([id, carried]) => account(carried.connection, id) === wanted).filter(([id, carried]) => {
      const current = this.credentials.describe(target.sessionId, id);
      return current.state === 'bound' && current.generation === carried.generation;
    });
    const own = fits.find(([id]) => id === target.bindingId);
    if (own) { own[1].taken = true; return this.credentials.describe(target.sessionId, target.bindingId); }
    if (fits.length !== 1) return null;
    return this.credentials.copy(target.sessionId, fits[0]![0], target.bindingId);
  }
  /** Returns the authorization carried over from the previous document, or null when the binding starts unbound. */
  select(target: ConnectionTarget, connection: DesktopConnection): CredentialBindingStatus | null {
    const entry = this.scope(target), previous = entry.selections.get(target.bindingId);
    if (previous && previous.target.selectionVersion >= target.selectionVersion) this.reject();
    const carried = previous ? null : this.carriedFor(entry, target, connection);
    if (carried?.state === 'bound') {
      entry.selections.set(target.bindingId, { target: structuredClone(target), connection: structuredClone(connection), generation: carried.generation });
      return carried;
    }
    this.credentials.revoke(target.sessionId, target.bindingId);
    entry.carried.delete(target.bindingId);
    entry.selections.set(target.bindingId, { target: structuredClone(target), connection: structuredClone(connection), generation: undefined });
    return null;
  }
  require(target: ConnectionTarget, connection?: DesktopConnection): Selection {
    const selected = this.scope(target).selections.get(target.bindingId);
    if (!selected || selected.target.selectionVersion !== target.selectionVersion || connection && canonical(connection) !== canonical(selected.connection)) this.reject();
    return selected!;
  }
  bound(target: ConnectionTarget, binding: CredentialBindingStatus): void { this.require(target).generation = binding.generation; }
  status(target: ConnectionTarget, binding: CredentialBindingStatus): CredentialBindingStatus | null {
    const selected = this.require(target);
    return selected.generation === binding.generation && binding.state === 'bound' ? binding : null;
  }
  unbind(target: ConnectionTarget): void { const selected = this.require(target); this.credentials.revoke(target.sessionId, target.bindingId); selected.generation = undefined; }
  dispose(sessionId: string): void { this.sessions.delete(sessionId); }
}
