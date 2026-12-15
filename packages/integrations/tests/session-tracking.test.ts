import { expect, it } from 'vitest';
import { INITIAL_LEVEL_LIMITS } from '@agent-learning/contracts';
import { createCredentialVault } from '../../../apps/web/src/local-backend/credential-vault';
import { createRealIntegrations, trackIntegrationSessionSources, verifyRealSessionSources } from '../src';

it('retains factory authority through lifecycle tracking and rejects mutation of underlying sources without transmission', async () => {
  const vault = createCredentialVault(), host = createRealIntegrations(vault.transport), adapters = host.forRun('principal', []);
  const source = { sessionId: 'principal', model: adapters.model, tools: adapters.tools, evidenceSource: host.evidence.forSession('principal') };
  let began = 0;
  const tracked = trackIntegrationSessionSources(source, () => { began++; }, () => {});
  expect(verifyRealSessionSources(tracked)).toBe(true);
  source.model.callModel = async () => { throw new Error('forged function must never run'); };
  expect(verifyRealSessionSources(tracked)).toBe(false);
  await expect(tracked.model.callModel({ bindingId: 'model', kind: 'model', endpoint: 'https://api.deepseek.com', model: 'deepseek-flash', options: {} }, { bindingId: 'model', messages: [{ role: 'user', content: 'hello' }], maxOutputTokens: 512, tools: [], requiredCapabilities: [] }, { sessionId: 'principal', runId: 'run', agentId: 'agent', activationId: 'activation', signal: new AbortController().signal, limits: INITIAL_LEVEL_LIMITS['connect-model'], emitDelta: () => {}, recordCall: () => {} })).rejects.toThrow('authority changed');
  expect(began).toBe(0);
});
