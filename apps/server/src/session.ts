import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { PLATFORM_DEFAULTS } from '@agent-learning/contracts';

export interface Session {
  id: string; createdAt: number; lastUsedAt: number; absoluteExpiresAt: number;
  runs: Set<string>; evaluations: Set<string>; bindings: Set<string>;
  controllers: Set<AbortController>; streams: Set<() => void>;
  requests: Map<string, { digest: string; result: Promise<unknown> }>;
  rate: Map<string, { start: number; count: number }>;
  pending: number;
}
export const hash = (value: string) => createHash('sha256').update(value).digest('hex');
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(Reflect.get(value, key))}`).join(',')}}`;
  return JSON.stringify(value);
}
export function createSessions(now: () => number, active: (session: Session) => boolean, dispose: (session: Session) => void) {
  const tokens = new Map<string, Session>(), sessions = new Map<string, Session>();
  function expire(session: Session) {
    sessions.delete(session.id);
    for (const [token, value] of tokens) if (value === session) tokens.delete(token);
    for (const controller of session.controllers) controller.abort();
    for (const close of session.streams) close();
    session.requests.clear();
    dispose(session);
  }
  function valid(session: Session) {
    const current = now();
    if (current >= session.absoluteExpiresAt || (current - session.lastUsedAt >= PLATFORM_DEFAULTS.sessionIdleMs && !active(session))) { expire(session); return false; }
    if (active(session)) session.lastUsedAt = current;
    return true;
  }
  return {
    create() {
      const current = now(), token = randomBytes(32).toString('base64url');
      const session: Session = { id: randomUUID(), createdAt: current, lastUsedAt: current, absoluteExpiresAt: current + PLATFORM_DEFAULTS.sessionAbsoluteMs, runs: new Set(), evaluations: new Set(), bindings: new Set(), controllers: new Set(), streams: new Set(), requests: new Map(), rate: new Map(), pending: 0 };
      tokens.set(hash(token), session); sessions.set(session.id, session); return { session, token };
    },
    lookup(token: string | undefined) { const session = token ? tokens.get(hash(token)) : undefined; if (!session || !valid(session)) return undefined; session.lastUsedAt = now(); return session; },
    get(id: string) { const session = sessions.get(id); return session && valid(session) ? session : undefined; },
    sweep() { for (const session of sessions.values()) valid(session); },
    close() { for (const session of sessions.values()) expire(session); },
  };
}
export function rateAllowed(session: Pick<Session, 'rate'>, key: string, limit: number, now: number): boolean {
  let window = session.rate.get(key);
  if (!window || now - window.start >= 60_000) { window = { start: now, count: 0 }; session.rate.set(key, window); }
  return ++window.count <= limit;
}
