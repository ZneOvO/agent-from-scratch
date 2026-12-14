import { CredentialFileSchema, VERSIONS } from '@agent-learning/contracts';
import type { ApiClient, CredentialBindingStatus, CredentialFile, CredentialFileResult } from '@agent-learning/contracts';
import type { IndexedWorkspace } from '../workspace/store';
import { SecretGuard } from '../workspace/privacy';

export interface AuthorizedFileHandle {
  queryPermission(options: { mode: 'read' | 'readwrite' }): Promise<PermissionState>;
  requestPermission(options: { mode: 'read' | 'readwrite' }): Promise<PermissionState>;
  getFile(): Promise<File>;
  createWritable(): Promise<{ write(data: string): Promise<void>; close(): Promise<void>; abort(): Promise<void> }>;
}
export interface CredentialFileAccess {
  supported: boolean;
  pickOpen(): Promise<AuthorizedFileHandle>;
  pickSave(): Promise<AuthorizedFileHandle>;
}
interface PickerWindow extends Window {
  showOpenFilePicker?: (options: unknown) => Promise<AuthorizedFileHandle[]>;
  showSaveFilePicker?: (options: unknown) => Promise<AuthorizedFileHandle>;
}
export const browserFileAccess = (): CredentialFileAccess => {
  const target = window as PickerWindow;
  const types = [{ description: '模型凭据配置 JSON', accept: { 'application/json': ['.json'] } }];
  return { supported: Boolean(target.showOpenFilePicker && target.showSaveFilePicker),
    async pickOpen() { const handles = await target.showOpenFilePicker!({ multiple: false, types }); if (!handles[0]) throw new DOMException('Cancelled', 'AbortError'); return handles[0]; },
    pickSave: () => target.showSaveFilePicker!({ suggestedName: 'agent-learning-credentials.json', types }) };
};
function fileError(error: unknown): CredentialFileResult {
  const name = error && typeof error === 'object' && 'name' in error ? error.name : '';
  if (name === 'AbortError') return { status: 'cancelled' };
  if (name === 'NotAllowedError' || name === 'SecurityError') return { status: 'permission_required' };
  if (name === 'NotFoundError') return { status: 'file_missing' };
  return { status: 'failed', message: '凭据文件操作失败。请检查文件格式、访问权限或重新选择文件。' };
}
export class CredentialFiles {
  private handle: AuthorizedFileHandle | undefined;
  constructor(private readonly access: CredentialFileAccess, private readonly store: IndexedWorkspace, private readonly secrets: SecretGuard) {}
  get supported(): boolean { return this.access.supported; }
  /** Restores only a handle, without reading a secret or requesting a permission. */
  async restoreHandle(): Promise<boolean> {
    const saved = await (await this.store.db).get('credentialFileHandles', 'current');
    this.handle = saved?.handle as unknown as AuthorizedFileHandle | undefined;
    return Boolean(this.handle);
  }
  private async rememberHandle(handle: AuthorizedFileHandle): Promise<void> {
    this.handle = handle;
    await (await this.store.db).put('credentialFileHandles', { id: 'current', handle: handle as unknown as FileSystemFileHandle });
  }
  private config(value: unknown): CredentialFile {
    const config = CredentialFileSchema.parse(value);
    for (const connection of config.connections) this.secrets.remember(connection.secret);
    return config;
  }
  /** Call directly from a click so browser transient user activation is preserved. */
  async saveConfig(value: CredentialFile, reselect = false): Promise<CredentialFileResult> {
    if (!this.supported) return { status: 'unsupported' };
    let writer: Awaited<ReturnType<AuthorizedFileHandle['createWritable']>> | undefined;
    try {
      const config = this.config(value);
      const handle = reselect || !this.handle ? await this.access.pickSave() : this.handle;
      if (await handle.queryPermission({ mode: 'readwrite' }) !== 'granted' && await handle.requestPermission({ mode: 'readwrite' }) !== 'granted') return { status: 'permission_required' };
      writer = await handle.createWritable(); await writer.write(JSON.stringify(config, null, 2)); await writer.close(); writer = undefined;
      try { await this.rememberHandle(handle); } catch { return { status: 'failed', message: '文件已保存，但浏览器未保存文件句柄；下次请重新选择。' }; }
      return { status: 'saved', config };
    } catch (error) { await writer?.abort().catch(() => undefined); return fileError(error); }
  }
  async readConfig(options: { reselect?: boolean; authorize?: boolean } = {}): Promise<CredentialFileResult> {
    if (!this.supported) return { status: 'unsupported' };
    try {
      const handle = options.reselect || !this.handle ? await this.access.pickOpen() : this.handle;
      if (await handle.queryPermission({ mode: 'read' }) !== 'granted') {
        if (!options.authorize || await handle.requestPermission({ mode: 'read' }) !== 'granted') return { status: 'permission_required' };
      }
      const file = await handle.getFile();
      const config = this.config(JSON.parse(await file.text()));
      await this.rememberHandle(handle);
      return { status: 'read', config };
    } catch (error) { return fileError(error); }
  }
  async importConfig(file: Pick<File, 'text'>): Promise<CredentialFileResult> {
    try { return { status: 'read', config: this.config(JSON.parse(await file.text())) }; }
    catch (error) { return fileError(error); }
  }
  exportConfig(value: CredentialFile): Blob { return new Blob([JSON.stringify(this.config(value), null, 2)], { type: 'application/json' }); }
}

/** Editable secrets remain outside React's Draft and all WorkspaceStore writes. */
export class CredentialSession {
  private readonly values = new Map<string, string>();
  private readonly bindings = new Map<string, CredentialBindingStatus>();
  private readonly revisions = new Map<string, number>();
  private readonly listeners = new Set<() => void>();
  subscribe = (listener: () => void): (() => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private changed(): void { for (const listener of this.listeners) listener(); }
  private invalidate(bindingId: string): number { const revision = (this.revisions.get(bindingId) ?? 0) + 1; this.revisions.set(bindingId, revision); this.bindings.delete(bindingId); return revision; }
  constructor(private readonly api: ApiClient, private readonly secrets: SecretGuard) {}
  set(bindingId: string, value: string): void { this.secrets.setCurrent(bindingId, value); this.values.set(bindingId, value); this.invalidate(bindingId); this.changed(); }
  get(bindingId: string): string { return this.values.get(bindingId) ?? ''; }
  status(bindingId: string): CredentialBindingStatus | undefined { return this.bindings.get(bindingId); }
  forgetBindings(): void { for (const id of new Set([...this.bindings.keys(), ...this.values.keys(), ...this.revisions.keys()])) this.invalidate(id); this.changed(); }
  /** Synchronize exact server generations, including bindings restored by the desktop bridge. */
  synchronize(bindings: readonly CredentialBindingStatus[]): void { this.forgetBindings(); for (const binding of bindings) this.bindings.set(binding.bindingId, binding); this.changed(); }
  async bind(bindingId: string, endpoint: string): Promise<CredentialBindingStatus> {
    const revision = this.invalidate(bindingId); this.changed();
    this.secrets.remember(this.get(bindingId));
    const result = await this.api.bindCredential({ protocolVersion: VERSIONS.api, requestId: crypto.randomUUID(), bindingId, endpoint, secret: this.get(bindingId) });
    if (this.revisions.get(bindingId) === revision) { this.bindings.set(bindingId, result.binding); this.changed(); } return result.binding;
  }
  async loadAndBind(config: CredentialFile): Promise<void> {
    for (const connection of config.connections) this.set(connection.bindingId, connection.secret);
    for (const connection of config.connections) await this.bind(connection.bindingId, connection.endpoint);
  }
  async revoke(bindingId: string): Promise<void> {
    const revision = this.invalidate(bindingId); this.values.delete(bindingId); this.secrets.setCurrent(bindingId, ''); this.changed();
    const response = await this.api.revokeCredential(bindingId, { protocolVersion: VERSIONS.api, requestId: crypto.randomUUID() });
    if (this.revisions.get(bindingId) === revision) { this.bindings.set(bindingId, response.binding); this.changed(); }
  }
}

export const credentialStatusText = (result: CredentialFileResult): string => ({
  saved: '凭据配置文件已保存。', read: '文件已读取，正在重新绑定后端会话。', cancelled: '已取消文件选择，草稿保持不变。', permission_required: '需要文件授权，请点击“重新授权读取”。', file_missing: '文件已移动或删除，请重新选择。', unsupported: '此浏览器不支持授权文件句柄，请使用凭据文件导入/导出。', failed: result.status === 'failed' ? result.message : ''
})[result.status];
