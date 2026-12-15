// 页面允许把请求发到哪些模型服务。
// 默认是验证过的和常用的服务（packages/integrations/src/model-presets.ts）。别的地址要学习者在连接面板里点一次“信任”才会连。
// 限制由浏览器执行：启动时往页面里加一条 CSP，名单以外的地址连不上。CSP 加上以后不能放宽，所以信任新地址以后要重新加载页面。
import { DEFAULT_MODEL_ORIGINS } from '../../../../packages/integrations/src/model-presets';

const STORAGE_KEY = 'agent-learning-allowed-endpoints-v1';
/** 这次打开页面时生效的名单。null 表示还没有加限制（测试里就是这样）。 */
let active: ReadonlySet<string> | null = null;

/** 地址的来源部分，例如 https://api.example.com。不是 https 地址就给 null。 */
export function endpointOrigin(endpoint: string): string | null {
  try { const url = new URL(endpoint); return url.protocol === 'https:' ? url.origin : null; } catch { return null; }
}
/** 学习者信任的地址。后来进了默认名单的不再算在内：它已经不由学习者决定。 */
export function approvedEndpoints(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(saved) ? [...new Set(saved.flatMap(item => typeof item === 'string' && endpointOrigin(item) === item && !DEFAULT_MODEL_ORIGINS.includes(item) ? [item] : []))] : [];
  } catch { return []; }
}
/** 记下来，下次加载页面时生效。浏览器不让存数据时返回 false。 */
export function approveEndpoint(endpoint: string): boolean {
  const origin = endpointOrigin(endpoint);
  if (!origin) return false;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...new Set([...approvedEndpoints(), origin])])); return true; } catch { return false; }
}
export function withdrawEndpoint(origin: string): void {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(approvedEndpoints().filter(item => item !== origin))); } catch { /* 没存上就是没有改动。 */ }
}
/** 现在能不能连这个地址。 */
export function endpointAllowed(endpoint: string): boolean {
  const origin = endpointOrigin(endpoint);
  return active === null || origin !== null && active.has(origin);
}
/** 启动时调用一次，要在发出任何请求之前。演示不连模型服务，所以默认名单也不许连。 */
export function applyConnectPolicy(options: { models: boolean }): void {
  const origins = options.models ? [...DEFAULT_MODEL_ORIGINS, ...approvedEndpoints()] : [];
  const meta = document.createElement('meta');
  meta.httpEquiv = 'Content-Security-Policy'; meta.content = `connect-src ${["'self'", ...origins].join(' ')}`;
  document.head.append(meta);
  active = new Set(origins);
}
