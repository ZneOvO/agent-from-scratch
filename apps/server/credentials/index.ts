import { CredentialConnectionSchema, IdSchema, type CredentialAuthorization, type CredentialBindingStatus, type CredentialService, type Result } from '@agent-learning/contracts';
import type { TransportCredentials } from '../../../packages/integrations/src/credential-access';
import { createRedactor } from '../../../packages/integrations/src/redaction';
import { diagnostic, fault } from '../../../packages/integrations/src/errors';

interface Entry { status: CredentialBindingStatus; secret: string | null; controller: AbortController; timer?: ReturnType<typeof setTimeout> }

/** Memory only. Public service has no resolver; transport is given only to adapters. */
export function createCredentialVault(options: { now?: () => number } = {}): {
  service: CredentialService; transport: TransportCredentials;
  protectSessionToken(sessionId: string, token: string): void;
  disposeSession(sessionId: string): void;
  /** Server-side only: authorizes `to` with the secret, origin and expiry `from` holds. The secret never leaves the vault. */
  copy(sessionId: string, from: string, to: string): Result<CredentialBindingStatus>;
} {
  const now = options.now ?? Date.now;
  const sessions = new Map<string, Map<string, Entry>>();
  const secrets = new Map<string, Set<string>>();
  const protectSessionToken = (sessionId: string, token: string) => {
    let values = secrets.get(sessionId); if (!values) { values = new Set(); secrets.set(sessionId, values); } values.add(token);
  };
  function invalidate(entry: Entry, state: 'expired' | 'revoked'): void {
    if (entry.timer) clearTimeout(entry.timer);
    entry.secret = null; entry.status = { ...entry.status, state, generation: entry.status.generation + 1 };
    entry.controller.abort(fault(state === 'expired' ? 'CREDENTIAL_EXPIRED' : 'CREDENTIAL_REVOKED', 'cancellation', '凭据已失效，活动请求已停止。', ['secret']));
  }
  function get(sessionId: string, bindingId: string): Entry | undefined {
    const entry = sessions.get(sessionId)?.get(bindingId);
    if (entry?.status.state === 'bound' && Date.parse(entry.status.expiresAt!) <= now()) invalidate(entry, 'expired');
    return entry;
  }
  const missing = (bindingId: string): CredentialBindingStatus => ({ bindingId, state: 'missing', generation: 0, origin: 'https://unbound.invalid', expiresAt: null });
  function validate(authorization: CredentialAuthorization): Result<null> {
    const entry = get(authorization.sessionId, authorization.bindingId);
    if (!entry || entry.secret === null || entry.status.state !== 'bound' || entry.status.generation !== authorization.generation || entry.status.origin !== authorization.origin || entry.status.expiresAt !== authorization.expiresAt) {
      return { ok: false, diagnostics: [diagnostic('CREDENTIAL_AUTHORIZATION_INVALID', 'configuration', '凭据缺失、已替换、已撤销或不属于本次绑定。', ['secret'])] };
    }
    return { ok: true, value: null };
  }
  const service: CredentialService = {
    bind(input) {
      const valid = CredentialConnectionSchema.safeParse({ bindingId: input.bindingId, endpoint: input.endpoint, model: 'validation-only', options: {}, secret: input.secret });
      if (!valid.success || !IdSchema.safeParse(input.sessionId).success || /[\r\n]/.test(input.secret) || !Number.isFinite(Date.parse(input.expiresAt)) || Date.parse(input.expiresAt) <= now()) {
        return { ok: false, diagnostics: [diagnostic('CREDENTIAL_BINDING_INVALID', 'configuration', '请提供有效的 HTTPS 连接、密钥及未来到期时间。', ['secret'])] };
      }
      protectSessionToken(input.sessionId, input.secret);
      let bindings = sessions.get(input.sessionId); if (!bindings) { bindings = new Map(); sessions.set(input.sessionId, bindings); }
      const prior = get(input.sessionId, input.bindingId);
      if (prior?.status.state === 'bound') invalidate(prior, 'revoked');
      const status: CredentialBindingStatus = { bindingId: input.bindingId, state: 'bound', generation: (prior?.status.generation ?? 0) + 1, origin: new URL(input.endpoint).origin, expiresAt: new Date(input.expiresAt).toISOString() };
      const entry: Entry = { status, secret: input.secret, controller: new AbortController() };
      const expire = () => {
        const remaining = Date.parse(status.expiresAt!) - now();
        if (remaining <= 0) invalidate(entry, 'expired');
        else { entry.timer = setTimeout(expire, Math.min(remaining, 2_147_483_647)); entry.timer.unref(); }
      };
      bindings.set(input.bindingId, entry); expire();
      return { ok: true, value: structuredClone(status) };
    },
    describe(sessionId, bindingId) { return structuredClone(get(sessionId, bindingId)?.status ?? missing(bindingId)); },
    authorize(sessionId, bindingId, origin) {
      const entry = get(sessionId, bindingId);
      if (!entry || entry.status.state !== 'bound' || entry.status.origin !== origin) return { ok: false, diagnostics: [diagnostic('CREDENTIAL_MISSING', 'configuration', '请为当前连接重新绑定凭据。', ['secret'])] };
      return { ok: true, value: { sessionId, bindingId, origin, generation: entry.status.generation, expiresAt: entry.status.expiresAt! } };
    },
    revoke(sessionId, bindingId) {
      const bindings = sessions.get(sessionId);
      const entries = bindingId ? [get(sessionId, bindingId)].filter((entry): entry is Entry => !!entry) : [...(bindings?.values() ?? [])];
      for (const entry of entries) if (entry.status.state === 'bound') invalidate(entry, 'revoked');
      return entries.map(entry => structuredClone(entry.status));
    }
  };
  const transport: TransportCredentials = {
    validate,
    resolve(authorization) { const check = validate(authorization); return check.ok ? { ok: true, value: get(authorization.sessionId, authorization.bindingId)!.secret! } : check; },
    acquire(authorization) { const check = validate(authorization); const entry = get(authorization.sessionId, authorization.bindingId); return check.ok ? { ok: true, value: { secret: entry!.secret!, signal: entry!.controller.signal } } : check; },
    redactor(sessionId) { protectSessionToken(sessionId, ''); const retained = secrets.get(sessionId)!; return createRedactor(() => [...retained]); }
  };
  function copy(sessionId: string, from: string, to: string): Result<CredentialBindingStatus> {
    const source = get(sessionId, from);
    if (from === to || !source || source.secret === null || source.status.state !== 'bound') return { ok: false, diagnostics: [diagnostic('CREDENTIAL_MISSING', 'configuration', '请为当前连接重新绑定凭据。', ['secret'])] };
    return service.bind({ sessionId, bindingId: to, endpoint: source.status.origin, secret: source.secret, expiresAt: source.status.expiresAt! });
  }
  return { service, transport, protectSessionToken, copy, disposeSession(sessionId) { service.revoke(sessionId); sessions.delete(sessionId); secrets.delete(sessionId); } };
}
