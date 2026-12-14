import { describe, expect, it, vi } from 'vitest';
import type { EvidenceSource, ModelAdapter, ToolAdapter } from '@agent-learning/contracts';
import { createCredentialVault } from '../../../apps/server/credentials';
import { createRealIntegrations, verifyRealSessionSources, type IntegrationHost, type RealSessionSources } from '../src';
import { createTestIntegrations } from '../testing';
import { createHost } from '../src/host';
import type { PublicTransport } from '../src/transport';

function sources(host: IntegrationHost, sessionId = 'session-a'): RealSessionSources {
  const { model, tools } = host.forRun(sessionId, []);
  return { sessionId, model, tools, evidenceSource: host.evidence.forSession(sessionId) };
}

describe('real session source authentication', () => {
  it('accepts original real-factory objects of one host/session without resolving a key or probing a model', () => {
    const vault = createCredentialVault();
    const acquire = vi.spyOn(vault.transport, 'acquire');
    const resolve = vi.spyOn(vault.transport, 'resolve');
    const host = createRealIntegrations(vault.transport);
    const original = sources(host);
    expect(verifyRealSessionSources(original)).toBe(true);
    expect(verifyRealSessionSources({ ...original, evidenceSource: host.evidence.forSession('session-a') })).toBe(true);
    expect(original.evidenceSource.getCallRecords('no-run')).toEqual([]);
    expect(acquire).not.toHaveBeenCalled(); expect(resolve).not.toHaveBeenCalled();
  });

  it('rejects every shallow source copy and a proxy around an authentic source', () => {
    const original = sources(createRealIntegrations(createCredentialVault().transport));
    expect(verifyRealSessionSources({ ...original, model: { ...original.model } })).toBe(false);
    expect(verifyRealSessionSources({ ...original, tools: { ...original.tools } })).toBe(false);
    expect(verifyRealSessionSources({ ...original, evidenceSource: { ...original.evidenceSource } })).toBe(false);
    expect(verifyRealSessionSources({ ...original, model: new Proxy(original.model, { getOwnPropertyDescriptor() { throw new Error('must not inspect a proxy'); } }) })).toBe(false);
  });

  it('rejects test-factory objects and hand-built adapters which merely claim real', () => {
    const vault = createCredentialVault();
    const dispatch = vi.fn(async () => { throw new Error('no network during source authentication'); });
    const dns = vi.fn(async () => []);
    const test = sources(createTestIntegrations(vault.transport, { dns, dispatch }));
    expect(verifyRealSessionSources(test)).toBe(false);
    const model: ModelAdapter = { origin: 'real', describeBinding: vi.fn(), callModel: vi.fn() };
    const tools: ToolAdapter = { origin: 'real', invokeTool: vi.fn() };
    const evidenceSource: EvidenceSource = { getCallRecords: vi.fn(() => []), readContent: vi.fn() };
    expect(verifyRealSessionSources({ sessionId: 'session-a', model, tools, evidenceSource })).toBe(false);
    const transport: PublicTransport = { open: vi.fn() };
    expect(verifyRealSessionSources(sources(createHost('real', vault.transport, transport, vi.fn())))).toBe(false);
    expect(dispatch).not.toHaveBeenCalled(); expect(dns).not.toHaveBeenCalled();
    expect(model.callModel).not.toHaveBeenCalled(); expect(tools.invokeTool).not.toHaveBeenCalled(); expect(evidenceSource.getCallRecords).not.toHaveBeenCalled(); expect(transport.open).not.toHaveBeenCalled();
  });

  it('rejects cross-host and cross-session combinations', () => {
    const vault = createCredentialVault();
    const host = createRealIntegrations(vault.transport);
    const first = sources(host), anotherSession = sources(host, 'session-b');
    const anotherHost = sources(createRealIntegrations(vault.transport));
    expect(verifyRealSessionSources({ ...first, sessionId: 'session-b' })).toBe(false);
    for (const other of [anotherSession, anotherHost]) {
      expect(verifyRealSessionSources({ ...first, model: other.model })).toBe(false);
      expect(verifyRealSessionSources({ ...first, tools: other.tools })).toBe(false);
      expect(verifyRealSessionSources({ ...first, evidenceSource: other.evidenceSource })).toBe(false);
    }
  });

  it('rejects changed model, tool and evidence implementations', () => {
    const host = createRealIntegrations(createCredentialVault().transport);
    const changedModel = sources(host); changedModel.model.callModel = vi.fn();
    const changedTools = sources(host); changedTools.tools.invokeTool = vi.fn();
    const changedSource = sources(host); changedSource.evidenceSource.getCallRecords = vi.fn(() => []);
    const changedRead = sources(host); changedRead.evidenceSource.readContent = vi.fn();
    expect(verifyRealSessionSources(changedModel)).toBe(false);
    expect(verifyRealSessionSources(changedTools)).toBe(false);
    expect(verifyRealSessionSources(changedSource)).toBe(false);
    expect(verifyRealSessionSources(changedRead)).toBe(false);
  });

  it('rejects origin/accessor/prototype/extra-property tampering without invoking replacement getters', () => {
    const host = createRealIntegrations(createCredentialVault().transport);
    const changedOrigin = sources(host); Object.defineProperty(changedOrigin.model, 'origin', { value: 'test' });
    const accessor = sources(host); const get = vi.fn(() => accessor.model.callModel); Object.defineProperty(accessor.model, 'callModel', { get });
    const prototype = sources(host); Object.setPrototypeOf(prototype.evidenceSource, {});
    const extended = sources(host); Object.defineProperty(extended.tools, 'extra', { value: true });
    expect(verifyRealSessionSources(changedOrigin)).toBe(false);
    expect(verifyRealSessionSources(accessor)).toBe(false);
    expect(verifyRealSessionSources(prototype)).toBe(false);
    expect(verifyRealSessionSources(extended)).toBe(false); expect(get).not.toHaveBeenCalled();
  });
});
