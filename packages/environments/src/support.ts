import { randomUUID } from 'node:crypto';
import type { Diagnostic } from '@agent-learning/contracts';

export const id = () => randomUUID();
export const now = () => new Date().toISOString();
export function diagnostic(code: string, message: string, source: Diagnostic['source'] = 'environment'): Diagnostic {
  return { code, message, source, severity: 'error', retryable: source === 'environment', path: [] };
}
/** Errors from resource providers may contain credentials. Keep only our fixed stage diagnostic. */
export class EnvironmentFault extends Error {
  constructor(readonly diagnostic: Diagnostic) { super(diagnostic.message); }
}
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(Reflect.get(value, key))}`).join(',')}}`;
  return JSON.stringify(value) ?? 'undefined';
}
export function frozenCopy<T>(value: T): T {
  const copy = structuredClone(value);
  function freeze(item: unknown) { if (item && typeof item === 'object') { Object.freeze(item); Object.values(item).forEach(freeze); } }
  freeze(copy); return copy;
}
