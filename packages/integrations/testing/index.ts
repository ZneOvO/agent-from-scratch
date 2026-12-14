import type { TransportCredentials } from '../src/credential-access';
import { createHost } from '../src/host';
import { createPublicTransport, type Dispatcher, type DnsResolver } from '../src/network';

/** Separate import path; every injected transfer is permanently marked test. */
export function createTestIntegrations(credentials: TransportCredentials, dependencies: { dns: DnsResolver; dispatch: Dispatcher }) {
  return createHost('test', credentials, createPublicTransport(dependencies));
}
export { createPublicTransport, publicAddress, normalizePublicUrl } from '../src/network';
export type { Address, WireRequest, WireResponse, Dispatcher, DnsResolver } from '../src/network';
