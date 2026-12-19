import type { TransportCredentials } from './credential-access';
import { createFetchTransport } from './fetch-transport';
import { createHost, type IntegrationHost } from './host';
import { registerRealHost } from './real-host';
import { createHttpWebpageLibrary, createSnapshotWebpageSource, emptyWebpageLibrary } from './webpage-library';

/** 浏览器里的正式宿主：模型请求走 fetch，read_webpage 读课程网页库的快照。
 * 不接受注入的网络实现、来源标记或确定性模型。webpageLibraryUrl 是快照文件所在的目录，不填时网页库是空的。
 * endpointAllowed 只能让更多地址连不上，不能放宽别的规则。 */
export function createRealIntegrations(credentials: TransportCredentials, options: { webpageLibraryUrl?: string; endpointAllowed?: (url: string) => boolean } = {}): IntegrationHost {
  const library = options.webpageLibraryUrl === undefined ? emptyWebpageLibrary : createHttpWebpageLibrary(options.webpageLibraryUrl);
  return registerRealHost(createHost('real', credentials, createFetchTransport(undefined, options.endpointAllowed), createSnapshotWebpageSource(library)));
}
export { trackIntegrationSessionSources, verifyRealSessionSources } from './real-host';
export type { RealSessionSources } from './real-host';
export { describeChatBinding, DEEPSEEK_SAMPLE, serializeModelRequestBody } from './model';
export { READ_WEBPAGE_DECLARATION, READ_WEBPAGE_VERSION } from './webpage';
export { READ_SKILL_DECLARATION, READ_SKILL_VERSION, skillDigest } from './skill';
export { createMemoryAdapter, MEMORY_TOOL_DECLARATIONS, MEMORY_TOOL_VERSION } from './memory';
export { createProjectAdapter, PROJECT_TOOL_DECLARATIONS, PROJECT_TOOL_VERSION } from './project';
export { createDelegateAdapter } from './delegate';
export { changedLines, copyChanges, createWorkingCopies, planMerge } from './working-copies';
export type { WorkingCopies } from './working-copies';
export { lineCount, mergeText, splitLines } from './merge-text';
export type { TextConflict, TextMergeResult } from './merge-text';
export { IntegrationFault } from './errors';
export type { IntegrationHost, RunResources } from './host';
export type { TransportCredentials } from './credential-access';
export type { EvidenceReader } from './evidence';
export type { PublicRequest, PublicResponse, PublicTransport } from './transport';
export { WebpageSnapshotSchema, WebpageLibraryIndexSchema, snapshotKey } from './webpage-library';
export type { WebpageLibrary, WebpageLibraryIndex, WebpageSnapshot } from './webpage-library';
export type { WebpageSource } from './webpage';
