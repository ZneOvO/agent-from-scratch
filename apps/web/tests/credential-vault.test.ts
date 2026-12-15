import { describe, expect, it } from 'vitest';
import { createCredentialVault } from '../src/local-backend/credential-vault';

const input = () => ({ sessionId: 'session-a', bindingId: 'model', endpoint: 'https://api.deepseek.com', secret: 'fixture-secret-0123456789', expiresAt: new Date(Date.now() + 60_000).toISOString() });
describe('temporary credential vault', () => {
  it('separates the public service from constructor-only resolve and validates all authorization dimensions', () => {
    const vault = createCredentialVault(), value = input(); expect(vault.service.bind(value).ok).toBe(true);
    expect('resolve' in vault.service).toBe(false);
    const result = vault.service.authorize(value.sessionId, value.bindingId, value.endpoint); if (!result.ok) throw new Error('fixture missing');
    expect(vault.transport.resolve(result.value)).toEqual({ ok: true, value: value.secret });
    for (const difference of [{ sessionId: 'session-b' }, { bindingId: 'other' }, { origin: 'https://other.example' }, { generation: result.value.generation + 1 }, { expiresAt: new Date(Date.now() + 90_000).toISOString() }]) expect(vault.transport.resolve({ ...result.value, ...difference }).ok).toBe(false);
    const lease = vault.transport.acquire(result.value); if (!lease.ok) throw new Error('fixture missing');
    vault.service.bind({ ...value, secret: 'replacement-fixture' });
    expect(lease.value.signal.aborted).toBe(true); expect(vault.transport.resolve(result.value).ok).toBe(false);
    expect(vault.service.describe(value.sessionId, value.bindingId).generation).toBeGreaterThan(result.value.generation);
    vault.disposeSession(value.sessionId);
  });
  it('expires, revokes and stops existing leases without keeping secret in status', () => {
    let now = Date.now(); const vault = createCredentialVault({ now: () => now }); const value = input(); vault.service.bind(value);
    const auth = vault.service.authorize(value.sessionId, value.bindingId, value.endpoint); if (!auth.ok) throw new Error('fixture missing');
    const lease = vault.transport.acquire(auth.value); if (!lease.ok) throw new Error('fixture missing');
    now += 60_001;
    expect(vault.service.describe(value.sessionId, value.bindingId).state).toBe('expired'); expect(lease.value.signal.aborted).toBe(true); expect(vault.transport.resolve(auth.value).ok).toBe(false);
    expect(JSON.stringify(vault.service.describe(value.sessionId, value.bindingId))).not.toContain(value.secret);
    vault.disposeSession(value.sessionId);
  });
  it('copies an authorization to another binding inside the vault only, with the same origin and expiry', () => {
    const vault = createCredentialVault(), value = input(); vault.service.bind(value);
    const copied = vault.copy(value.sessionId, 'model', 'fresh'); if (!copied.ok) throw new Error('copy failed');
    const original = vault.service.describe(value.sessionId, 'model');
    expect(copied.value).toMatchObject({ bindingId: 'fresh', state: 'bound', origin: original.origin, expiresAt: original.expiresAt });
    expect(JSON.stringify(copied)).not.toContain(value.secret);
    const auth = vault.service.authorize(value.sessionId, 'fresh', value.endpoint); if (!auth.ok) throw new Error('fixture missing');
    expect(vault.transport.resolve(auth.value)).toEqual({ ok: true, value: value.secret });
    // The two bindings are independent afterwards; nothing copies from a revoked, missing or same binding.
    vault.service.revoke(value.sessionId, 'model'); expect(vault.service.describe(value.sessionId, 'fresh').state).toBe('bound');
    expect(vault.copy(value.sessionId, 'model', 'third').ok).toBe(false); expect(vault.copy(value.sessionId, 'absent', 'third').ok).toBe(false); expect(vault.copy(value.sessionId, 'fresh', 'fresh').ok).toBe(false);
    expect(vault.copy('session-b', 'fresh', 'third').ok).toBe(false);
    vault.disposeSession(value.sessionId);
  });
  it('rejects insecure endpoints and keeps revoked/session-disposed secrets out of late output', () => {
    const vault = createCredentialVault(), value = input();
    for (const endpoint of ['http://example.com', 'https://example.com?secret=hidden', 'https://example.com:8443', 'https://u:p@example.com']) expect(vault.service.bind({ ...value, endpoint }).ok).toBe(false);
    vault.service.bind(value); vault.protectSessionToken(value.sessionId, 'session-token-fixture'); const redactor = vault.transport.redactor(value.sessionId);
    vault.disposeSession(value.sessionId);
    expect(redactor.redact({ ordinary: value.secret + ' session-token-fixture', secret: value.secret })).toEqual({ ordinary: '[REDACTED] [REDACTED]' });
    expect(vault.service.describe(value.sessionId, value.bindingId).state).toBe('missing');
  });
});
