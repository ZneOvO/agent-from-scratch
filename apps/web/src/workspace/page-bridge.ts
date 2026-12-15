import type { ConnectionTarget, CredentialBindingStatus } from '@agent-learning/contracts';

// 页面要用、但不属于后端接口的那组能力：记住连接、导入导出凭据文件、离开页面前保存、教学媒体该不该播放。
// 实现在 ../local-backend/browser-bridge.ts。这里只有接口，测试可以换成假的。

/** 一个模型连接的元数据，不含 key。 */
export interface SavedConnection {
  id: string; provider: string; endpoint: string; model: string;
  options: Record<string, string | number | boolean | null | Record<string, unknown>>;
}
/** 导入的凭据在内存里的编号。页面只拿到编号，拿不到 key；不能存进草稿或浏览器存储。 */
export interface CredentialReference { token: string; connection: SavedConnection; target: ConnectionTarget }
export type ImportResult = { cancelled: true } | { importToken: string; connection: SavedConnection; bindingId: string | null; format: 'native' | 'credential-v1' };
export type ExportSource = { id: string } | { connection: SavedConnection; secret: string } | CredentialReference;
export type PageBridgeErrorCode = 'CONNECTION_OPERATION_FAILED' | 'IMPORT_SINGLE_CONNECTION_REQUIRED' | 'IMPORT_VERSION_UNSUPPORTED' | 'IMPORT_FILE_INVALID' | 'CREDENTIAL_REFERENCE_INVALID' | 'CREDENTIAL_METADATA_MISMATCH';
export class PageBridgeError extends Error {
  constructor(readonly code: PageBridgeErrorCode) { super(code); this.name = 'PageBridgeError'; }
}
export interface PageBridge {
  /** 页面切到后台时教学媒体停下来。只影响播放，不影响运行。 */
  getTutorialVisibility(): boolean;
  subscribeTutorialVisibility(listener: () => void): () => void;
  /** 这个浏览器的工作区。连接控制器用它确认没有串到别的工作区。 */
  workspaceId(): Promise<string>;
  listConnections(): Promise<SavedConnection[]>;
  saveConnection(connection: SavedConnection, secret: string): Promise<unknown>;
  restoreConnection(connection: SavedConnection, target: ConnectionTarget): Promise<{ restored: true; binding: CredentialBindingStatus }>;
  removeConnection(id: string): Promise<unknown>;
  /** 只选文件、给出元数据。学习者核对以后再 confirmImport。 */
  importConnection(target: ConnectionTarget): Promise<ImportResult>;
  confirmImport(importToken: string, connection: SavedConnection, target: ConnectionTarget): Promise<{ restored: true; binding: CredentialBindingStatus; credential: CredentialReference }>;
  cancelImport(importToken: string): Promise<unknown>;
  /** 学习者勾了"记住"才调用。 */
  rememberImportedConnection(credential: CredentialReference, savedConnection?: SavedConnection): Promise<unknown>;
  releaseImportedConnection(token: string): Promise<unknown>;
  exportConnection(source: ExportSource | string): Promise<{ exported: true } | { cancelled: true }>;
  /** 离开页面前把草稿、会话存档和阅读进度写完。 */
  registerFlush(callback: () => Promise<void>): () => void;
  dispose(): void;
}
