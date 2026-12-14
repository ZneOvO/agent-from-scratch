import type { TransportCredentials } from '../src/credential-access';
import { createHost } from '../src/host';
import { createPublicTransport, type Dispatcher, type DnsResolver } from '../node/network';
import { createLiveWebpageSource } from '../node/webpage';

/** Separate import path; every injected transfer is permanently marked test. */
export function createTestIntegrations(credentials: TransportCredentials, dependencies: { dns: DnsResolver; dispatch: Dispatcher }) {
  const transport = createPublicTransport(dependencies);
  return createHost('test', credentials, transport, createLiveWebpageSource(transport));
}
export { createPublicTransport, publicAddress, normalizePublicUrl } from '../node/network';
export type { Address, WireRequest, WireResponse, Dispatcher, DnsResolver } from '../node/network';
