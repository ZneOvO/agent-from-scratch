import ipaddr from 'ipaddr.js';
import { fault } from './errors';

export interface Address { address: string; family: 4 | 6 }

export function publicAddress(raw: string): Address {
  const literal = raw.replace(/^\[|\]$/g, '');
  if (literal.includes('%') || !ipaddr.isValid(literal)) throw fault('DNS_ADDRESS_INVALID', 'configuration', '目标解析包含无效地址。', ['endpoint']);
  const address = ipaddr.parse(literal);
  // Reject mapped/translation/tunnelling ranges, not merely RFC1918 addresses.
  if (address.range() !== 'unicast') throw fault('OUTBOUND_ADDRESS_BLOCKED', 'configuration', '只允许直接访问公网地址，目标解析包含受限地址。', ['endpoint']);
  return { address: address.toNormalizedString(), family: address.kind() === 'ipv4' ? 4 : 6 };
}

/** This range is only a signal to resolve again, never permission to connect to it. */
export function isProxyFakeAddress(item: Address): boolean {
  return item.family === 4 && /^198\.(18|19)\.\d{1,3}\.\d{1,3}$/.test(item.address) && ipaddr.isValid(item.address);
}
