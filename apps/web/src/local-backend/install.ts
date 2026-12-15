// 把本地后端装到页面上：之后页面里发往 /api/v1 的请求不再出网，而是交给页面里的本地后端。
// 其他请求（模型接口、课程网页库、静态资源）原样放行。
import { createLocalBackend } from './backend';
import type { LocalBackend, LocalBackendOptions } from './backend';
import { createBrowserBridge } from './browser-bridge';
import type { BrowserBridgeOptions } from './browser-bridge';
import type { PageBridge } from '../workspace/page-bridge';

export interface InstalledLocalBackend { backend: LocalBackend; bridge: PageBridge; uninstall(): void }
export interface InstallOptions extends Omit<LocalBackendOptions, 'webpageLibraryUrl'> {
  webpageLibraryUrl?: string;
  bridge?: Omit<BrowserBridgeOptions, 'backend'>;
}

/** 请求要去的地址。相对地址按当前页面解析。 */
function requestUrl(input: RequestInfo | URL): URL | null {
  try { return new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, location.href); } catch { return null; }
}

export function installLocalBackend(options: InstallOptions): InstalledLocalBackend {
  const { bridge: bridgeOptions, ...backendOptions } = options;
  const backend = createLocalBackend({
    ...backendOptions,
    // 课程网页库和页面放在一起：页面在哪个目录，就读哪个目录下的 webpage-library/。
    webpageLibraryUrl: options.webpageLibraryUrl ?? new URL('webpage-library/', document.baseURI).href,
  });
  const bridge = createBrowserBridge({ ...bridgeOptions, backend });
  const original = globalThis.fetch;
  const patched: typeof fetch = (input, init) => {
    const url = requestUrl(input);
    return url && url.origin === location.origin && backend.handles(url) ? backend.fetch(input, init) : original.call(globalThis, input, init);
  };
  globalThis.fetch = patched;
  // 有运行还在进行时关页面，模型调用会被打断，所以让浏览器先问一句。
  const warn = (event: BeforeUnloadEvent) => { if (backend.active()) { event.preventDefault(); event.returnValue = ''; } };
  window.addEventListener('beforeunload', warn);
  return {
    backend, bridge,
    uninstall() { if (globalThis.fetch === patched) globalThis.fetch = original; window.removeEventListener('beforeunload', warn); },
  };
}
