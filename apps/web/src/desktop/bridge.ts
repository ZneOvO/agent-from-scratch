import type { ConnectionTarget, CredentialBindingStatus } from '@agent-learning/contracts';
/** Version 1 native WebView2 bridge. Browser development returns undefined. */
export interface DesktopConnection {
  id: string; provider: string; endpoint: string; model: string;
  options: Record<string, string | number | boolean | null | Record<string, unknown>>;
}
interface NativeWebView {
  postMessage(message: unknown): void;
  addEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
  removeEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
}
export interface DesktopIdentity { version: 1; workspaceId: string; dataRoot: string; profileRoot: string; origin: string; test: boolean }
/** Opaque, memory-only native reference. Never store in a draft or local storage. */
export interface DesktopCredentialReference { token: string; connection: DesktopConnection; target: ConnectionTarget }
export type DesktopImportResult = { cancelled: true } | { importToken: string; connection: DesktopConnection; bindingId: string | null; format: 'native' | 'credential-v1' };
export type DesktopExportSource = { id: string } | { connection: DesktopConnection; secret: string } | DesktopCredentialReference;
export const desktopErrorCodes = ['DESKTOP_OPERATION_FAILED', 'IMPORT_SINGLE_CONNECTION_REQUIRED', 'IMPORT_VERSION_UNSUPPORTED', 'IMPORT_FILE_INVALID', 'CREDENTIAL_REFERENCE_INVALID', 'CREDENTIAL_METADATA_MISMATCH'] as const;
export class DesktopBridgeError extends Error {
  constructor(readonly code: typeof desktopErrorCodes[number]) { super(code); this.name = 'DesktopBridgeError'; }
}
export function createDesktopBridge(scope: Window = window) {
  const native = (scope as Window & { chrome?: { webview?: NativeWebView } }).chrome?.webview;
  if (!native) return undefined;
  let flush: (() => Promise<void>) | undefined;
  // Native media stays inactive until the actual host state is known. Browser-only
  // callers have no bridge and continue to use document.visibilityState.
  let tutorialVisible = false;
  let receivedVisibilityNotification = false;
  const visibilityListeners = new Set<() => void>();
  const updateTutorialVisibility = (value: unknown) => {
    if (typeof value !== 'boolean' || value === tutorialVisible) return;
    tutorialVisible = value; for (const listener of visibilityListeners) listener();
  };
  const pending = new Map<string, { resolve: (value: unknown) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> | undefined }>();
  function request<T>(method: string, payload: unknown = {}): Promise<T> {
    const id = crypto.randomUUID().replaceAll('-', '');
    return new Promise<T>((resolve, reject) => {
      // Native file dialogs remain pending while the user chooses or cancels.
      const timer = ['connections.import', 'connections.export'].includes(method) ? undefined : setTimeout(() => { pending.delete(id); reject(new Error('Desktop operation timed out')); }, 20_000);
      pending.set(id, { resolve: value => resolve(value as T), reject, timer });
      native!.postMessage({ v: 1, id, method, payload });
    });
  }
  const listener = (event: MessageEvent) => {
    const message: unknown = event.data;
    if (!message || typeof message !== 'object' || !('v' in message) || message.v !== 1 || !('type' in message) || !('id' in message) || typeof message.id !== 'string') return;
    if (message.type === 'tutorial.visibility' && 'visible' in message && typeof message.visible === 'boolean') {
      receivedVisibilityNotification = true; updateTutorialVisibility(message.visible);
    }
    if (message.type === 'result') {
      const waiter = pending.get(message.id); if (!waiter) return;
      clearTimeout(waiter.timer); pending.delete(message.id);
      if ('ok' in message && message.ok === true) waiter.resolve('value' in message ? message.value : undefined);
      else {
        const value = 'value' in message ? message.value : undefined;
        const code = value && typeof value === 'object' && 'error' in value ? value.error : undefined;
        waiter.reject(new DesktopBridgeError(desktopErrorCodes.find(item => item === code) ?? 'DESKTOP_OPERATION_FAILED'));
      }
    }
    if (message.type === 'flush') {
      const id = message.id;
      void (async () => {
        let ok = false;
        try { if (flush) { await flush(); ok = true; } } catch { /* Native host keeps the window open. */ }
        await request('flush.ack', { requestId: id, ok });
      })().catch(() => { /* Host owns the visible timeout/error state. */ });
    }
  };
  native.addEventListener('message', listener);
  void request<{ visible: boolean }>('tutorial.visibility').then(value => { if (!receivedVisibilityNotification) updateTutorialVisibility(value?.visible); }).catch(() => { /* Keep media inactive if host visibility is unavailable. */ });
  return {
    /** Host visibility affects teaching media only, never the business controller. */
    getTutorialVisibility: () => tutorialVisible,
    subscribeTutorialVisibility: (listener: () => void) => { visibilityListeners.add(listener); return () => { visibilityListeners.delete(listener); }; },
    hello: () => request<DesktopIdentity>('hello'),
    listConnections: () => request<DesktopConnection[]>('connections.list'),
    saveConnection: (connection: DesktopConnection, secret: string) => request('connections.save', { connection, secret }),
    restoreConnection: (connection: DesktopConnection, target: ConnectionTarget) => request<{ restored: true; binding: CredentialBindingStatus }>('connections.restore', { connection, target }),
    removeConnection: (id: string) => request('connections.remove', { id }),
    /** Select file only. Show metadata, POST canvas/connection, then confirmImport. */
    importConnection: (target: ConnectionTarget) => request<DesktopImportResult>('connections.import', { target }),
    confirmImport: (importToken: string, connection: DesktopConnection, target: ConnectionTarget) => request<{ restored: true; binding: CredentialBindingStatus; credential: DesktopCredentialReference }>('connections.import-confirm', { importToken, connection, target }),
    cancelImport: (importToken: string) => request('connections.import-cancel', { importToken }),
    /** Only after an explicit remember checkbox; keeps imported secret out of renderer. */
    rememberImportedConnection: (credential: DesktopCredentialReference, savedConnection: DesktopConnection = credential.connection) => request('connections.remember-imported', { ...credential, savedConnection }),
    releaseImportedConnection: (token: string) => request('connections.release-imported', { token }),
    exportConnection: (source: DesktopExportSource | string) => request<{ exported: true } | { cancelled: true }>('connections.export', typeof source === 'string' ? { id: source } : source),
    openExternal: (url: string) => request('external.open', { url }),
    writeClipboard: (text: string) => request('clipboard.write', { text }),
    /** Must await all draft/layout/IDB transaction completions, and reject on failure. */
    registerFlush: (callback: () => Promise<void>) => { flush = callback; return () => { if (flush === callback) flush = undefined; }; },
    dispose() { native.removeEventListener('message', listener); visibilityListeners.clear(); for (const waiter of pending.values()) { clearTimeout(waiter.timer); waiter.reject(new Error('Desktop bridge disposed')); } pending.clear(); },
  };
}
/** storage 是 'browser' 时，这是网页版的实现：记住的 key 明文存在浏览器里，没有系统级加密。 */
export type DesktopBridge = NonNullable<ReturnType<typeof createDesktopBridge>> & { readonly storage?: 'browser' };
