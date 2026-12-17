// 页面桥接（../workspace/page-bridge.ts）的实现：记住连接、导入导出凭据文件、离开页面前保存。
// - "记住连接"把 key 明文存进这个浏览器的 IndexedDB，没有加密。
// - 导出是让浏览器下载一个文件，页面不知道用户有没有真的保存。
// - 浏览器不等页面把数据写完，只能在页面被切走或关闭时尽量写。
import { openDB } from 'idb';
import type { DBSchema, IDBPDatabase } from 'idb';
import { CanvasFault, ConnectionTargetSchema, ReasoningEffortSchema } from '@agent-learning/contracts';
import type { ConnectionTarget } from '@agent-learning/contracts';
import { stableJson } from '../../../../packages/capabilities/src';
import { PageBridgeError } from '../workspace/page-bridge';
import type { PageBridge, SavedConnection, CredentialReference, ExportSource, ImportResult } from '../workspace/page-bridge';
import type { LocalBackend } from './backend';
import { SavedConnectionSchema } from './connection-schema';

export const SAVED_CONNECTIONS_DATABASE = 'agent-learning-connections-v1';
const MAX_FILE_BYTES = 65_536, MAX_SECRET = 16_384, MAX_REFERENCES = 64;
const PENDING_MS = 5 * 60_000, IMPORTED_MS = 30 * 60_000;

interface SavedRow { id: string; connection: SavedConnection; secret: string }
interface ConnectionsDB extends DBSchema { connections: { key: string; value: SavedRow } }
interface Reference { token: string; connection: SavedConnection; target: ConnectionTarget | undefined; secret: string; bindingId: string | null; format: 'native' | 'credential-v1'; expires: number }
/** 用户选中的文件。只用到大小和文本，测试可以直接给一个假的。 */
export interface PickedFile { size: number; text(): Promise<string> }
export interface BrowserBridgeOptions {
  backend: Pick<LocalBackend, 'restore' | 'workspaceId'>;
  databaseName?: string;
  /** 让用户选一个凭据文件；用户取消时给 null。 */
  pickFile?: () => Promise<PickedFile | null>;
  /** 把一段文本作为文件交给用户保存。 */
  download?: (name: string, text: string) => void;
  now?: () => number;
}

const fail = (code: ConstructorParameters<typeof PageBridgeError>[0] = 'CONNECTION_OPERATION_FAILED'): never => { throw new PageBridgeError(code); };
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : fail();
const exactKeys = (value: Record<string, unknown>, ...names: string[]) => { const keys = Object.keys(value); if (keys.length !== names.length || names.some(name => !keys.includes(name))) fail(); };
const text = (value: unknown, max: number): string => typeof value === 'string' && value.length > 0 && value.length <= max ? value : fail();
function validOptions(options: Record<string, unknown>) {
  for (const [key, value] of Object.entries(options)) {
    // 选项里不该出现像密钥的字段：key 只能放在 secret 里。
    if (/key|secret|token|password|authorization/i.test(key)) fail();
    if (value && typeof value === 'object' && !Array.isArray(value)) validOptions(value as Record<string, unknown>);
    else if (value !== null && typeof value !== 'string' && typeof value !== 'boolean' && !(typeof value === 'number' && Number.isFinite(value))) fail();
  }
}
function connectionOf(value: unknown): SavedConnection {
  const parsed = SavedConnectionSchema.safeParse(value);
  if (!parsed.success || !('options' in record(value))) return fail();
  const endpoint = new URL(parsed.data.endpoint);
  if (endpoint.protocol !== 'https:' && endpoint.protocol !== 'http:' || endpoint.username || endpoint.password || endpoint.hash) fail();
  validOptions(parsed.data.options);
  return parsed.data as SavedConnection;
}
/** 读凭据文件。两种格式都认：本应用导出的 { connection, secret }，和 configVersion 1.0.0 的单连接文件。 */
export function parseCredentialFile(file: unknown): Pick<Reference, 'connection' | 'secret' | 'bindingId' | 'format'> {
  const root = record(file);
  if (!('configVersion' in root)) {
    exactKeys(root, 'connection', 'secret');
    return { connection: connectionOf(root.connection), secret: text(root.secret, MAX_SECRET), bindingId: null, format: 'native' };
  }
  exactKeys(root, 'configVersion', 'connections');
  if (root.configVersion !== '1.0.0') fail('IMPORT_VERSION_UNSUPPORTED');
  if (!Array.isArray(root.connections)) fail();
  const connections = root.connections as unknown[];
  if (connections.length !== 1) fail('IMPORT_SINGLE_CONNECTION_REQUIRED');
  const item = record(connections[0]); exactKeys(item, 'bindingId', 'endpoint', 'model', 'options', 'secret');
  const bindingId = text(item.bindingId, 160);
  if (!/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/.test(bindingId)) fail();
  const options = record(item.options);
  for (const [key, value] of Object.entries(options)) {
    if (key === 'thinking') { if (value !== 'enabled' && value !== 'disabled') fail(); }
    else if (key === 'reasoningEffort') { if (!ReasoningEffortSchema.safeParse(value).success) fail(); }
    else if (key === 'temperature' || key === 'topP') { if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > (key === 'topP' ? 1 : 2)) fail(); }
    else fail();
  }
  const connection = connectionOf({ id: `import-${crypto.randomUUID().replaceAll('-', '')}`, provider: 'openai-compatible', endpoint: item.endpoint, model: item.model, options });
  const endpoint = new URL(connection.endpoint);
  if (endpoint.protocol !== 'https:' || endpoint.search || endpoint.port !== '') fail();
  return { connection, secret: text(item.secret, MAX_SECRET), bindingId, format: 'credential-v1' };
}

function pickJsonFile(): Promise<PickedFile | null> {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'application/json,.json'; input.style.display = 'none';
    const done = (file: PickedFile | null) => { input.remove(); resolve(file); };
    input.addEventListener('change', () => done(input.files?.[0] ?? null), { once: true });
    input.addEventListener('cancel', () => done(null), { once: true });
    document.body.append(input); input.click();
  });
}
function downloadText(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url; link.download = name; link.style.display = 'none';
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function createBrowserBridge(options: BrowserBridgeOptions): PageBridge {
  const now = options.now ?? Date.now;
  const pickFile = options.pickFile ?? pickJsonFile, download = options.download ?? downloadText;
  let database: Promise<IDBPDatabase<ConnectionsDB>> | undefined;
  const db = () => database ??= openDB<ConnectionsDB>(options.databaseName ?? SAVED_CONNECTIONS_DATABASE, 1, { upgrade(value) { value.createObjectStore('connections', { keyPath: 'id' }); } });
  const pending = new Map<string, Reference>(), imported = new Map<string, Reference>();
  const sweep = () => { for (const entries of [pending, imported]) for (const [token, value] of entries) if (value.expires <= now()) { entries.delete(token); value.secret = ''; } };
  const add = (entries: Map<string, Reference>, value: Reference, life: number) => {
    sweep(); if (entries.size >= MAX_REFERENCES) fail();
    value.token = crypto.randomUUID().replaceAll('-', ''); value.expires = now() + life; entries.set(value.token, value);
  };
  const targetOf = async (value: unknown): Promise<ConnectionTarget> => {
    const parsed = ConnectionTargetSchema.safeParse(value);
    if (!parsed.success) return fail();
    if (parsed.data.workspaceId !== await options.backend.workspaceId()) fail('CREDENTIAL_REFERENCE_INVALID');
    return parsed.data;
  };
  const match = (reference: Reference | undefined, token: string, connection: SavedConnection, target: ConnectionTarget): Reference => {
    if (!reference || reference.expires <= now() || reference.token !== token || stableJson(reference.target) !== stableJson(target)) return fail('CREDENTIAL_REFERENCE_INVALID');
    if (stableJson(reference.connection) !== stableJson(connection)) fail('CREDENTIAL_METADATA_MISMATCH');
    return reference;
  };
  const importedReference = async (credential: CredentialReference) => { sweep(); return match(imported.get(text(credential.token, 64)), credential.token, connectionOf(credential.connection), await targetOf(credential.target)); };
  const read = async (id: string): Promise<SavedRow> => {
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id)) fail();
    const stored = await (await db()).get('connections', id);
    if (!stored) throw new CanvasFault('CONNECTION_MISSING', '找不到这个保存的连接。', 404);
    return stored;
  };
  const store = async (connection: SavedConnection, secret: string) => {
    // 用 add 而不是 put：同一个编号已经存过就失败，不覆盖别的连接的 key。
    await (await db()).add('connections', { id: connection.id, connection, secret });
    return { saved: true as const };
  };

  let flush: (() => Promise<void>) | undefined;
  const visibilityListeners = new Set<() => void>();
  const hasDocument = typeof document !== 'undefined';
  const onVisibility = () => {
    for (const listener of visibilityListeners) listener();
    // 页面被切走时尽量把还没写完的数据写掉；浏览器不保证等它写完。
    if (document.visibilityState === 'hidden') void flush?.().catch(() => undefined);
  };
  const onPageHide = () => { void flush?.().catch(() => undefined); };
  if (hasDocument) { document.addEventListener('visibilitychange', onVisibility); window.addEventListener('pagehide', onPageHide); }

  return {
    getTutorialVisibility: () => !hasDocument || document.visibilityState !== 'hidden',
    subscribeTutorialVisibility: (listener: () => void) => { visibilityListeners.add(listener); return () => { visibilityListeners.delete(listener); }; },
    workspaceId: () => options.backend.workspaceId(),
    listConnections: async () => (await (await db()).getAll('connections')).map(item => item.connection),
    saveConnection: (connection: SavedConnection, secret: string) => store(connectionOf(connection), text(secret, MAX_SECRET)),
    async restoreConnection(connection: SavedConnection, target: ConnectionTarget) {
      const checked = await targetOf(target), expected = connectionOf(connection), stored = await read(expected.id);
      // 连接的地址、模型、参数只要改过一点，就不能再用原来保存的 key。
      if (stableJson(expected) !== stableJson(connectionOf(stored.connection))) fail();
      return options.backend.restore({ target: checked, connection: stored.connection, secret: stored.secret });
    },
    async removeConnection(id: string) { if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id)) fail(); await (await db()).delete('connections', id); return { removed: true as const }; },
    async importConnection(target: ConnectionTarget): Promise<ImportResult> {
      const checked = await targetOf(target), file = await pickFile();
      if (!file) return { cancelled: true };
      let parsed: ReturnType<typeof parseCredentialFile>;
      try {
        if (file.size > MAX_FILE_BYTES) fail();
        parsed = parseCredentialFile(JSON.parse(await file.text()));
      } catch (error) { throw error instanceof PageBridgeError && error.code !== 'CONNECTION_OPERATION_FAILED' ? error : new PageBridgeError('IMPORT_FILE_INVALID'); }
      const reference: Reference = { ...parsed, token: '', target: checked, expires: 0 };
      add(pending, reference, PENDING_MS);
      return { importToken: reference.token, connection: reference.connection, bindingId: reference.bindingId, format: reference.format };
    },
    async confirmImport(importToken: string, connection: SavedConnection, target: ConnectionTarget) {
      // 不管后面成不成功，这个凭证都只能用这一次。
      sweep(); const token = text(importToken, 64), reference = pending.get(token); pending.delete(token);
      try {
        const matched = match(reference, token, connectionOf(connection), await targetOf(target));
        const restored = await options.backend.restore({ target: matched.target!, connection: matched.connection, secret: matched.secret });
        add(imported, matched, IMPORTED_MS);
        return { restored: true as const, binding: restored.binding, credential: { token: matched.token, connection: matched.connection, target: matched.target! } };
      } catch (error) { if (reference && !imported.has(reference.token)) reference.secret = ''; throw error; }
    },
    cancelImport: async (importToken: string) => { sweep(); const reference = pending.get(importToken); pending.delete(importToken); if (reference) reference.secret = ''; return { cancelled: true as const }; },
    async rememberImportedConnection(credential: CredentialReference, savedConnection: SavedConnection = credential.connection) {
      const reference = await importedReference(credential), saved = connectionOf(savedConnection);
      if (stableJson({ ...saved, id: reference.connection.id }) !== stableJson(reference.connection)) fail('CREDENTIAL_METADATA_MISMATCH');
      return store(saved, reference.secret);
    },
    releaseImportedConnection: async (token: string) => { sweep(); const reference = imported.get(token); imported.delete(token); if (reference) reference.secret = ''; return { released: true as const }; },
    async exportConnection(source: ExportSource | string) {
      const value = typeof source === 'string' ? { id: source } : source;
      let stored: { connection: SavedConnection; secret: string };
      if ('token' in value) { const reference = await importedReference(value); stored = { connection: reference.connection, secret: reference.secret }; }
      else if ('secret' in value) stored = { connection: connectionOf(value.connection), secret: text(value.secret, MAX_SECRET) };
      else { const saved = await read(value.id); stored = { connection: saved.connection, secret: saved.secret }; }
      // 浏览器把文件交给下载管理器之后，页面不知道用户有没有保存，所以这里只能报"已导出"。
      download('connection.json', JSON.stringify(stored));
      return { exported: true as const };
    },
    registerFlush: (callback: () => Promise<void>) => { flush = callback; return () => { if (flush === callback) flush = undefined; }; },
    dispose() {
      if (hasDocument) { document.removeEventListener('visibilitychange', onVisibility); window.removeEventListener('pagehide', onPageHide); }
      visibilityListeners.clear();
      for (const value of [...pending.values(), ...imported.values()]) value.secret = '';
      pending.clear(); imported.clear();
      void database?.then(value => value.close()).catch(() => undefined); database = undefined;
    },
  };
}
