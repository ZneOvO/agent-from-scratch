// 只能在 Node 里跑的入口：桌面版后端的正式宿主。阶段 5 随桌面版一起删。
import type { TransportCredentials } from '../src/credential-access';
import { createHost, type IntegrationHost } from '../src/host';
import { registerRealHost } from '../src/real-host';
import type { BeforeDispatch } from '../src/transport';
import { createPublicTransport } from './network';
import { createLiveWebpageSource } from './webpage';

/** Production factory accepts no injected network, origin override or deterministic model. */
export function createNodeRealIntegrations(credentials: TransportCredentials, options: { beforeDispatch?: BeforeDispatch } = {}): IntegrationHost {
  const transport = createPublicTransport(options);
  return registerRealHost(createHost('real', credentials, transport, createLiveWebpageSource(transport)));
}
