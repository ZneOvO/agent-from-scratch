import { z } from 'zod';
import { ConnectionScopeSchema, CredentialBindingStatusSchema, DiagnosticSchema, ModelBindingSchema, SecureEndpointSchema } from '@agent-learning/contracts';
import type { ApiClient, ConnectionScope, ConnectionTarget, CredentialBindingStatus } from '@agent-learning/contracts';
import type { GreetingResult } from './greeting';
import type { PageBridge, SavedConnection, CredentialReference, ImportResult } from '../workspace/page-bridge';
import { DEEPSEEK_SAMPLE } from '../../../../packages/integrations/src/model-presets';

export const officialConnection = (id = 'model'): SavedConnection => ({ id, provider: 'deepseek', ...DEEPSEEK_SAMPLE, options: { ...DEEPSEEK_SAMPLE.options } });
/** 还没选模型服务。方案里的连接必须有地址和型号，不能真的留空，所以用一个连不上的地址当记号（.invalid 是保留域名）。界面看到它就显示空白。 */
export const UNSET_ENDPOINT = 'https://unset.invalid';
export const unsetConnection = (id = 'model'): SavedConnection => ({ id, provider: 'unset', endpoint: UNSET_ENDPOINT, model: 'unset', options: {} });
export const isUnset = ({ endpoint }: { endpoint: string }): boolean => endpoint === UNSET_ENDPOINT;
const connectionSchema = z.strictObject({ id: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/), provider: z.string().min(1).max(80), endpoint: SecureEndpointSchema, model: z.string().trim().min(1).max(256), options: ModelBindingSchema.shape.options });
function checked(value: SavedConnection): SavedConnection { connectionSchema.parse(value); return structuredClone(value); }
function canonical(value: unknown): string { return value && typeof value === 'object' && !Array.isArray(value) ? JSON.stringify(Object.keys(value).sort().map(key => [key, canonical((value as Record<string, unknown>)[key])])) : JSON.stringify(value); }
export function sameConnection(a: SavedConnection, b: SavedConnection): boolean { return canonical(a) === canonical(b); }
/** The only connection state suitable for drafts. No scope, token or generation. */
export interface ConnectionPreference { savedConnectionId: string | null; autoRestore: boolean }
export type ConnectionResult = { ok: true } | { ok: false; code: string };
export type ConnectionEvent = { type: 'configChanged'; connection: SavedConnection } | { type: 'preferenceChanged'; preference: ConnectionPreference } | { type: 'status'; status: ConnectionSnapshot } | { type: 'ready'; connection: SavedConnection; binding: CredentialBindingStatus };
export interface ConnectionSnapshot {
  connection: SavedConnection; ready: boolean; busy: boolean; remembered: boolean;
  phase: 'unconfigured' | 'pending' | 'working' | 'bound' | 'failed';
  preference: ConnectionPreference; binding: CredentialBindingStatus | undefined; message: string; errorCode: string | undefined;
  pendingImport: Omit<Exclude<ImportResult, { cancelled: true }>, 'importToken'> | undefined;
}
export interface CanvasConnectionApi {
  workspace(): Promise<{ workspaceId: string }>;
  activate(input: Omit<ConnectionScope, 'scopeId'>): Promise<ConnectionScope>;
  /** Resolves to the authorization the server carried over from the previous level, if any. */
  select(target: ConnectionTarget, connection: SavedConnection): Promise<CredentialBindingStatus | null>;
  bind(target: ConnectionTarget, connection: SavedConnection, secret: string): Promise<CredentialBindingStatus>;
  status(target: ConnectionTarget): Promise<CredentialBindingStatus | null>;
  unbind(target: ConnectionTarget): Promise<void>;
  /** 第一关任务 1：用这个连接真的发一条很短的消息。没打通也算正常回答，原因在 diagnostics 里。 */
  greet(target: ConnectionTarget): Promise<GreetingResult>;
}
const greetingSchema = z.discriminatedUnion('ok', [z.object({ ok: z.literal(true), reply: z.string().min(1), model: z.string().min(1) }), z.object({ ok: z.literal(false), diagnostics: z.array(DiagnosticSchema).min(1) })]);
class ConnectionFault extends Error { constructor(readonly code: string) { super(code); } }
export function canvasConnectionApi(transport: typeof fetch = fetch): CanvasConnectionApi {
  async function request(path: string, body?: unknown): Promise<unknown> {
    const response = await transport(`/api/v1/canvas/${path}`, { method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    if (!response.ok) {
      // Never display backend exception text or response payloads.
      const value: unknown = await response.json().catch(() => null);
      const parsed = z.object({ error: z.object({ code: z.string(), diagnostics: z.array(z.object({ code: z.string() })).optional() }) }).safeParse(value);
      const code = parsed.success ? parsed.data.error.diagnostics?.find(item => Object.hasOwn(messages, item.code))?.code ?? parsed.data.error.code : 'CONNECTION_OPERATION_FAILED';
      throw new ConnectionFault(code);
    }
    return response.json();
  }
  return {
    async workspace() { return z.object({ workspaceId: z.uuid() }).parse(await request('workspace')); },
    async activate(input) { return ConnectionScopeSchema.parse(await request('connection-scope', input)); },
    async select(target, connection) { return z.object({ binding: CredentialBindingStatusSchema.nullable().optional() }).parse(await request('connection', { target, connection })).binding ?? null; },
    async bind(target, connection, secret) { return z.object({ binding: CredentialBindingStatusSchema }).parse(await request('connection-bind', { target, connection, secret })).binding; },
    async status(target) { return z.object({ binding: CredentialBindingStatusSchema.nullable() }).parse(await request('connection-status', target)).binding; },
    async unbind(target) { await request('connection-unbind', target); },
    async greet(target) { return greetingSchema.parse(await request('connection-greet', target)); },
  };
}
const messages: Record<string, string> = {
  IMPORT_SINGLE_CONNECTION_REQUIRED: '文件里有好几个连接，请换一个只有一个连接的文件。',
  IMPORT_VERSION_UNSUPPORTED: '这个凭据文件的版本不支持，请换一个文件。',
  IMPORT_FILE_INVALID: '凭据文件格式不对，请重新选择。',
  CREDENTIAL_REFERENCE_INVALID: '导入已过期，请重新选择文件。',
  CREDENTIAL_METADATA_MISMATCH: '保存的连接和现在的设置不一样，请重新选，或者重新填 key。',
  CONNECTION_MISSING: '这个保存的连接已经不在了。请选别的，或者重新填 key。',
  CONNECTION_BUSY: '运行中不能改连接，等运行结束再改。',
  CONNECTION_SCOPE: '设置刚刚变了，请再试一次。',
  PERSISTENCE_FAILED: '已连接，但“记住连接”没保存成功。可以点“重试记住连接”。',
};
const safeCode = (error: unknown): string => error && typeof error === 'object' && 'code' in error && typeof error.code === 'string' && Object.hasOwn(messages, error.code) ? error.code : 'CONNECTION_OPERATION_FAILED';
export type ConnectionCredentialApi = Pick<ApiClient, 'getSession'> & { protectCredential?(secret: string): void };
type Pending = { value: Exclude<ImportResult, { cancelled: true }>; target: ConnectionTarget };
interface ControllerContext { scope: ConnectionScope; preference?: ConnectionPreference; changed?: () => Promise<void>; nextVersion?: () => number }
/** Stable handle for one active document/binding. Old constructor is a compatibility facade. */
export class CanvasConnectionController {
  private state: ConnectionSnapshot;
  private readonly listeners = new Set<() => void>();
  private readonly events = new Set<(event: ConnectionEvent) => void>();
  private scope: ConnectionScope | undefined;
  private target: ConnectionTarget | undefined;
  private secret = '';
  private reference: CredentialReference | undefined;
  private pending: Pending | undefined;
  private importOperation: { epoch: number; confirming: boolean } | undefined;
  private initialized = false;
  private version = 0;
  private epoch = 0;
  private disposed = false;
  constructor(private readonly api: ConnectionCredentialApi, private readonly canvas: CanvasConnectionApi, readonly bridge: PageBridge | undefined, readonly bindingId = 'model', initial?: SavedConnection, private readonly context?: ControllerContext) {
    this.scope = context?.scope;
    const connection = checked(initial ?? officialConnection(bindingId));
    this.state = { connection, preference: structuredClone(context?.preference ?? { savedConnectionId: connection.id, autoRestore: true }), ready: false, busy: false, remembered: false, phase: 'pending', binding: undefined, pendingImport: undefined, errorCode: undefined, message: isUnset(connection) ? '先选一家模型服务，再填 key。' : '填好 key，点“保存并连接”。' };
  }
  snapshot = (): Readonly<ConnectionSnapshot> => this.state;
  subscribe = (listener: () => void): (() => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  onEvent(listener: (event: ConnectionEvent) => void): () => void { this.events.add(listener); return () => { this.events.delete(listener); }; }
  private emit(event: ConnectionEvent) { if (!this.disposed) for (const listener of this.events) listener(event); }
  private patch(patch: Partial<ConnectionSnapshot>) { if (this.disposed) return; this.state = { ...this.state, ...patch }; for (const listener of this.listeners) listener(); this.emit({ type: 'status', status: this.state }); }
  private preference(value: ConnectionPreference) { this.patch({ preference: value }); this.emit({ type: 'preferenceChanged', preference: structuredClone(value) }); }
  private current(epoch: number) { if (this.disposed || this.epoch !== epoch) throw new ConnectionFault('CONNECTION_SCOPE'); }
  private nextTarget(): ConnectionTarget { if (!this.scope) throw new ConnectionFault('CONNECTION_SCOPE'); return { ...this.scope, bindingId: this.bindingId, selectionVersion: this.context?.nextVersion?.() ?? ++this.version }; }
  private async run(action: (epoch: number) => Promise<void>, supersede = false): Promise<ConnectionResult> {
    if (this.disposed || this.state.busy && !supersede) return { ok: false, code: 'CONNECTION_BUSY' };
    const epoch = ++this.epoch;
    this.patch({ busy: true, phase: 'working', errorCode: undefined });
    try { await action(epoch); this.current(epoch); return { ok: true }; }
    catch (error) { const code = safeCode(error); if (!this.disposed && epoch === this.epoch) this.patch({ phase: 'failed', errorCode: code, message: messages[code] ?? '没有连上，请再试一次。设置还在。' }); return { ok: false, code }; }
    finally { if (!this.disposed && epoch === this.epoch) this.patch({ busy: false, ...(this.state.phase === 'working' ? { phase: this.state.ready ? 'bound' : 'pending' } : {}) }); }
  }
  private async select(connection: SavedConnection, epoch: number, target = this.nextTarget()) {
    this.target = target; this.patch({ ready: false, binding: undefined });
    const carried = await this.canvas.select(target, connection); this.current(epoch);
    if (carried) this.bound(carried, epoch, '已沿用上一关的连接，可以直接运行。');
    return target;
  }
  private bound(binding: CredentialBindingStatus, epoch: number, message = '已连接。运行一次，就知道 key 和模型能不能用。') {
    this.current(epoch);
    if (binding.bindingId !== this.bindingId || binding.state !== 'bound' || binding.origin !== new URL(this.state.connection.endpoint).origin) throw new ConnectionFault('CONNECTION_SCOPE');
    this.patch({ ready: true, binding, phase: 'bound', message });
    this.emit({ type: 'ready', connection: this.state.connection, binding });
  }
  /** GET-like status only adopts the generation bound by this exact selection, never by origin. */
  async refreshBinding(): Promise<void> {
    if (!this.target || this.state.busy || this.disposed) return;
    const epoch = ++this.epoch, target = this.target;
    try { const binding = await this.canvas.status(target); this.current(epoch); if (binding) this.bound(binding, epoch); else this.patch({ ready: false, binding: undefined, phase: 'pending' }); }
    catch { if (!this.disposed && epoch === this.epoch) this.patch({ ready: false, binding: undefined, phase: 'failed' }); }
  }
  async initialize(sessionId: string): Promise<void> {
    if (this.initialized) return; this.initialized = true;
    const result = await this.run(async epoch => {
      if (!this.scope) {
        const { workspaceId } = await this.canvas.workspace(); this.current(epoch);
        this.scope = await this.canvas.activate({ workspaceId, sessionId, documentKey: 'legacy-connection-facade' }); this.current(epoch);
      }
      if (this.scope.sessionId !== sessionId) throw new ConnectionFault('CONNECTION_SCOPE');
      if (this.bridge) { const workspaceId = await this.bridge.workspaceId(); this.current(epoch); if (workspaceId !== this.scope.workspaceId) throw new ConnectionFault('CONNECTION_SCOPE'); }
      await this.select(this.state.connection, epoch);
      if (!this.bridge || !this.state.preference.autoRestore || !this.state.preference.savedConnectionId) return;
      const saved = (await this.listSaved()).find(item => item.id === this.state.preference.savedConnectionId); this.current(epoch);
      if (!saved) { if (this.context?.preference?.savedConnectionId) throw new ConnectionFault('CONNECTION_MISSING'); return; }
      this.patch({ remembered: true });
      if (!sameConnection(saved, this.state.connection)) throw new ConnectionFault('CREDENTIAL_METADATA_MISMATCH');
      const result = await this.bridge.restoreConnection(saved, this.target!); this.bound(result.binding, epoch);
    });
    if (!result.ok && !this.scope) this.initialized = false;
  }
  async listSaved(): Promise<SavedConnection[]> { return this.bridge ? (await this.bridge.listConnections()).map(checked) : []; }
  private async releaseReference() { const reference = this.reference; this.reference = undefined; if (reference) await this.bridge?.releaseImportedConnection(reference.token); }
  private async cancelPending() { const pending = this.pending; this.pending = undefined; this.patch({ pendingImport: undefined }); if (pending) await this.bridge?.cancelImport(pending.value.importToken); }
  /** Caller commits graph/config/preference atomically before invoking this authorization side effect. */
  async configure(connection: SavedConnection, preference: ConnectionPreference = { savedConnectionId: null, autoRestore: false }): Promise<ConnectionResult> {
    return this.run(async epoch => {
      const value = checked(connection); this.secret = '';
      this.patch({ connection: value, ready: false, binding: undefined, remembered: false, message: '设置改了，请重新填 key 再保存。' });
      this.preference(structuredClone(preference)); this.emit({ type: 'configChanged', connection: value });
      // Send the new version before releasing older local references.
      const selected = this.select(value, epoch);
      await Promise.all([selected, this.cancelPending(), this.releaseReference()]); this.current(epoch);
    }, true);
  }
  async selectSaved(id: string): Promise<ConnectionResult> {
    return this.run(async epoch => {
      const saved = (await this.listSaved()).find(item => item.id === id); this.current(epoch);
      if (!saved || !this.bridge) throw new ConnectionFault('CONNECTION_MISSING');
      this.secret = ''; this.patch({ connection: saved, remembered: true, ready: false, binding: undefined });
      this.preference({ savedConnectionId: id, autoRestore: true }); this.emit({ type: 'configChanged', connection: saved });
      const target = await this.select(saved, epoch);
      await Promise.all([this.cancelPending(), this.releaseReference()]); this.current(epoch);
      const result = await this.bridge.restoreConnection(saved, target); this.bound(result.binding, epoch);
    }, true);
  }
  async restore(): Promise<ConnectionResult> {
    return this.run(async epoch => {
      if (!this.bridge || !this.state.preference.savedConnectionId) throw new ConnectionFault('CONNECTION_MISSING');
      const saved = (await this.listSaved()).find(item => item.id === this.state.preference.savedConnectionId); this.current(epoch);
      if (!saved) { this.patch({ remembered: false }); throw new ConnectionFault('CONNECTION_MISSING'); }
      if (!sameConnection(saved, this.state.connection)) throw new ConnectionFault('CREDENTIAL_METADATA_MISMATCH');
      this.secret = ''; await Promise.all([this.cancelPending(), this.releaseReference()]); this.current(epoch);
      const target = await this.select(saved, epoch); this.preference({ savedConnectionId: saved.id, autoRestore: true });
      const result = await this.bridge.restoreConnection(saved, target); this.bound(result.binding, epoch); this.patch({ remembered: true });
    });
  }
  async bind(secret: string, remember: boolean): Promise<ConnectionResult> {
    return this.run(async epoch => {
      const connection = checked(this.state.connection); if (!secret.trim()) throw new ConnectionFault('CONNECTION_OPERATION_FAILED');
      this.api.protectCredential?.(secret); this.secret = secret; await Promise.all([this.cancelPending(), this.releaseReference()]); this.current(epoch);
      const target = await this.select(connection, epoch);
      this.bound(await this.canvas.bind(target, connection, secret), epoch);
      if (remember) await this.saveNew(epoch);
      else { this.preference({ savedConnectionId: this.state.preference.savedConnectionId, autoRestore: false }); }
    });
  }
  /** 第一关任务 1：用刚接好的连接打一次招呼。等回复的时候一直算忙，不能改连接，也不能运行。
   * 没打通时授权照旧留着：充值、等一会儿、网络好了以后再打一次，不用重新填 key。半路换了连接或者离开了，回 null。 */
  async greet(): Promise<GreetingResult | null> {
    let answer: GreetingResult | undefined;
    const result = await this.run(async epoch => {
      if (!this.target || !this.state.ready) throw new ConnectionFault('CONNECTION_OPERATION_FAILED');
      const said = await this.canvas.greet(this.target); this.current(epoch); answer = said;
    });
    if (answer) return answer;
    return !result.ok && this.state.errorCode === result.code && !this.disposed ? { ok: false, diagnostics: [{ code: 'GREETING_FAILED', message: messages[result.code] ?? '这次没有打通，请再试一次。', source: 'configuration', severity: 'error', path: [], retryable: true }] } : null;
  }
  private async saveNew(epoch: number) {
    if (!this.bridge || !this.state.ready) throw new ConnectionFault('CONNECTION_OPERATION_FAILED');
    // A key rotation or changed configuration always creates a new file identity.
    const connection = { ...this.state.connection, id: `saved-${crypto.randomUUID().replaceAll('-', '')}` };
    try {
      if (this.reference) await this.bridge.rememberImportedConnection(this.reference, connection);
      else if (this.secret) await this.bridge.saveConnection(connection, this.secret);
      else if (this.state.remembered) { this.preference({ ...this.state.preference, autoRestore: true }); return; }
      else throw new ConnectionFault('CONNECTION_OPERATION_FAILED');
    } catch { throw new ConnectionFault('PERSISTENCE_FAILED'); }
    if (!this.disposed && epoch === this.epoch) {
      // Changing only the saved id does not change current authorization metadata.
      this.patch({ connection, remembered: true }); this.preference({ savedConnectionId: connection.id, autoRestore: true });
      this.emit({ type: 'configChanged', connection });
    }
    // Persistence notifications survive document changes; stale operations cannot patch a handle.
    await this.context?.changed?.(); this.current(epoch);
  }
  async remember(enabled: boolean): Promise<ConnectionResult> {
    return this.run(async epoch => {
      if (!enabled) { this.preference({ ...this.state.preference, autoRestore: false }); this.patch({ message: '已关闭“记住连接”。这次仍然连着。' }); return; }
      await this.saveNew(epoch);
      this.current(epoch);
      this.patch({ message: '已记住连接，下次打开不用再填。' });
    });
  }
  async unbind(): Promise<ConnectionResult> {
    return this.run(async epoch => {
      this.secret = ''; this.preference({ ...this.state.preference, autoRestore: false }); this.patch({ ready: false, binding: undefined });
      // A new selection version invalidates in-flight restore/import-confirm operations too.
      const target = await this.select(this.state.connection, epoch);
      await this.canvas.unbind(target); this.current(epoch); await Promise.all([this.cancelPending(), this.releaseReference()]); this.current(epoch);
      this.patch({ message: '已断开这个组件。保存的连接还在。' });
    }, true);
  }
  revoke(): Promise<ConnectionResult> { return this.unbind(); }
  /** Explicit persistence deletion. Does not revoke any active authorization. */
  async forget(id = this.state.preference.savedConnectionId): Promise<ConnectionResult> {
    return this.run(async epoch => {
      if (!id || !this.bridge) throw new ConnectionFault('CONNECTION_MISSING');
      await this.bridge.removeConnection(id); if (!this.disposed && epoch === this.epoch) this.markForgotten(id); await this.context?.changed?.(); this.current(epoch);
    });
  }
  /** `announce` is for a connection this component really had remembered. A default or old choice whose saved
   * entry never existed is cleared quietly: telling a beginner "deleted" when they saved nothing only confuses. */
  markForgotten(id: string, announce = true) { if (this.state.preference.savedConnectionId === id) { this.patch({ remembered: false, ...(announce ? { message: '已删掉保存的连接。这次还能用，下次打开要重新填 key。' } : {}) }); this.preference({ savedConnectionId: id, autoRestore: false }); } }
  async importFile(): Promise<ConnectionResult> {
    return this.run(async epoch => {
      if (!this.bridge) throw new ConnectionFault('CONNECTION_OPERATION_FAILED');
      const operation = { epoch, confirming: false }; this.importOperation = operation;
      try {
        await this.cancelPending(); this.current(epoch); const target = this.nextTarget();
        const result = await this.bridge.importConnection(target);
        if ('cancelled' in result) { this.current(epoch); this.patch({ message: '已取消文件选择，连接保持不变。' }); return; }
        if (this.disposed || epoch !== this.epoch) { await this.bridge.cancelImport(result.importToken); this.current(epoch); }
        this.pending = { value: result, target }; const { importToken: _token, ...metadata } = result;
        this.patch({ pendingImport: metadata, message: '请核对要导入的连接，确认后才会连接。' });
      } finally { if (this.importOperation === operation) this.importOperation = undefined; }
    });
  }
  async cancelImport(): Promise<ConnectionResult> {
    // A borrowed panel may close during an unrelated bind/save. No import means
    // no epoch, status or selection change, including after a settled failure.
    const operation = this.importOperation?.epoch === this.epoch ? this.importOperation : undefined;
    if (!this.pending && !operation) return { ok: true };
    return this.run(async epoch => {
      if (this.importOperation === operation) this.importOperation = undefined;
      if (operation?.confirming) await this.select(this.state.connection, epoch);
      await this.cancelPending(); this.current(epoch); this.patch({ message: '已取消导入，连接保持不变。' });
    }, true);
  }
  async confirmImport(): Promise<ConnectionResult> {
    return this.run(async epoch => {
      const pending = this.pending; if (!pending || !this.bridge) throw new ConnectionFault('CREDENTIAL_REFERENCE_INVALID');
      const operation = { epoch, confirming: true }; this.importOperation = operation;
      try {
        const connection = checked(pending.value.connection); this.secret = '';
        this.patch({ connection, remembered: false, ready: false, binding: undefined }); this.preference({ savedConnectionId: null, autoRestore: false }); this.emit({ type: 'configChanged', connection });
        await this.releaseReference(); this.current(epoch); const target = await this.select(connection, epoch, pending.target);
        // Keep the private token cancellable while native confirmation is in flight.
        this.patch({ pendingImport: undefined });
        const result = await this.bridge.confirmImport(pending.value.importToken, connection, target);
        if (this.disposed || epoch !== this.epoch) { await this.bridge.releaseImportedConnection(result.credential.token); this.current(epoch); }
        this.pending = undefined; this.reference = result.credential; this.bound(result.binding, epoch);
      } catch (error) {
        if (this.pending === pending) await this.cancelPending();
        throw error;
      } finally { if (this.importOperation === operation) this.importOperation = undefined; }
    });
  }
  async exportFile(): Promise<ConnectionResult> {
    return this.run(async epoch => {
      if (!this.bridge) throw new ConnectionFault('CONNECTION_OPERATION_FAILED');
      if (this.reference) await this.bridge.exportConnection(this.reference);
      else if (this.secret) await this.bridge.exportConnection({ connection: this.state.connection, secret: this.secret });
      else if (this.state.remembered) await this.bridge.exportConnection({ id: this.state.connection.id });
      else throw new ConnectionFault('CREDENTIAL_REFERENCE_INVALID');
      // 导出是交给浏览器下载，页面不知道用户有没有取消保存。
      this.current(epoch); this.patch({ message: '已把凭据文件交给浏览器下载。文件里的 key 是明文，请保管好。' });
    });
  }
  /** Disposing normally cuts the authorization off by selecting a newer version. A handle that only leaves
   * the screen with nothing in flight may keep it instead, so the next level can take it over; the server
   * revokes it at the next document change if nothing does. Work in flight is always cut off. */
  async dispose(options: { keepAuthorization?: boolean } = {}): Promise<void> {
    if (this.disposed) return;
    const cutOff = !options.keepAuthorization || this.state.busy || Boolean(this.pending);
    this.disposed = true; this.epoch++; this.secret = ''; this.state = { ...this.state, ready: false, busy: false, binding: undefined };
    await Promise.allSettled([this.cancelPending(), this.releaseReference(), ...(this.scope && cutOff ? [this.canvas.select(this.nextTarget(), this.state.connection)] : [])]); this.listeners.clear(); this.events.clear();
  }
}

/** Keep one registry per mounted workspace/session. Detail panels borrow, never dispose, handles. */
export class CanvasConnectionRegistry {
  private scope: ConnectionScope | undefined;
  private readonly handles = new Map<string, CanvasConnectionController>();
  private readonly versions = new Map<string, number>();
  private activation = Promise.resolve();
  private disposed = false;
  private revision = 0;
  private saved: SavedConnection[] = [];
  private readonly listeners = new Set<() => void>();
  constructor(private readonly api: ConnectionCredentialApi, private readonly canvas: CanvasConnectionApi, readonly bridge: PageBridge | undefined) {}
  snapshot = (): readonly SavedConnection[] => this.saved;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  async list(): Promise<readonly SavedConnection[]> {
    const values = this.bridge ? (await this.bridge.listConnections()).map(checked) : [];
    if (!this.disposed) { this.saved = values; for (const handle of this.handles.values()) { const id = handle.snapshot().preference.savedConnectionId; if (id && !values.some(item => item.id === id)) handle.markForgotten(id, handle.snapshot().remembered); } for (const listener of this.listeners) listener(); }
    return values;
  }
  /** Serializes document activation only. A/B binding operations remain independent. */
  activate(input: Omit<ConnectionScope, 'scopeId'>): Promise<void> {
    const revision = ++this.revision;
    const action = this.activation.catch(() => {}).then(async () => {
      if (this.disposed || revision !== this.revision) return;
      const scope = await this.canvas.activate(input);
      // A failed activation (e.g. active Run) keeps the existing handles/authorization alive.
      const previous = [...this.handles.values()]; this.handles.clear(); this.scope = scope;
      await Promise.all(previous.map(handle => handle.dispose())); this.versions.clear();
    });
    this.activation = action; return action;
  }
  get(bindingId: string, connection: SavedConnection, preference?: ConnectionPreference): CanvasConnectionController {
    if (!this.scope || this.disposed) throw new ConnectionFault('CONNECTION_SCOPE');
    let handle = this.handles.get(bindingId);
    if (!handle) { handle = new CanvasConnectionController(this.api, this.canvas, this.bridge, bindingId, connection, { scope: this.scope, ...(preference ? { preference } : {}), changed: async () => { await this.list(); }, nextVersion: () => { const version = (this.versions.get(bindingId) ?? 0) + 1; this.versions.set(bindingId, version); return version; } }); this.handles.set(bindingId, handle); }
    return handle;
  }
  consumers(savedConnectionId: string): string[] { return [...this.handles].filter(([, handle]) => handle.snapshot().preference.savedConnectionId === savedConnectionId).map(([id]) => id); }
  async remove(bindingId: string): Promise<ConnectionResult> { const handle = this.handles.get(bindingId); if (!handle) return { ok: true }; const result = await handle.unbind(); if (result.ok) { await handle.dispose(); this.handles.delete(bindingId); } return result; }
  async dispose(options: { keepAuthorization?: boolean } = {}): Promise<void> { this.disposed = true; this.revision++; await this.activation.catch(() => {}); await Promise.all([...this.handles.values()].map(handle => handle.dispose(options))); this.handles.clear(); this.listeners.clear(); }
}
