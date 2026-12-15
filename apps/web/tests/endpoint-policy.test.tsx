// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { createRealIntegrations } from '../../../packages/integrations/src';
import { COMMON_MODEL_SERVICES, DEFAULT_MODEL_ORIGINS } from '../../../packages/integrations/src/model-presets';
import { CanvasCredentialPanel } from '../src/components/CanvasCredentialPanel';
import { officialConnection } from '../src/credentials/connection-controller';
import { connectionFixture } from './connection-fixture';

// 名单是模块里的状态，每个用例都从"刚打开页面"开始。
type Policy = typeof import('../src/local-backend/endpoint-policy');
let policy: Policy, realIntegrations: typeof createRealIntegrations;
beforeEach(async () => { vi.resetModules(); localStorage.clear(); document.head.innerHTML = ''; policy = await import('../src/local-backend/endpoint-policy'); ({ createRealIntegrations: realIntegrations } = await import('../../../packages/integrations/src')); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const directive = () => document.head.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content');

it('allows only this site and the listed services by default, and nothing but this site in the demo', () => {
  policy.applyConnectPolicy({ models: true });
  expect(directive()).toBe(`connect-src 'self' ${DEFAULT_MODEL_ORIGINS.join(' ')}`);
  expect(directive()).toContain(" https://api.deepseek.com https://api.commandcode.ai https://api.moonshot.cn ");
  expect(policy.endpointAllowed('https://api.deepseek.com/v1')).toBe(true);
  for (const { endpoint } of COMMON_MODEL_SERVICES) expect(policy.endpointAllowed(endpoint)).toBe(true);
  expect(policy.endpointAllowed('https://models.example/v1')).toBe(false);
  document.head.innerHTML = ''; policy.applyConnectPolicy({ models: false });
  expect(directive()).toBe("connect-src 'self'"); expect(policy.endpointAllowed('https://api.deepseek.com')).toBe(false);
});

it('an approved address takes effect on the next page load, and can be withdrawn', async () => {
  policy.applyConnectPolicy({ models: true });
  expect(policy.approveEndpoint('https://models.example/v1/chat')).toBe(true);
  expect(policy.endpointAllowed('https://models.example/v1')).toBe(false);
  vi.resetModules(); document.head.innerHTML = '';
  const reloaded: Policy = await import('../src/local-backend/endpoint-policy'); reloaded.applyConnectPolicy({ models: true });
  expect(directive()).toContain(' https://models.example'); expect(reloaded.endpointAllowed('https://models.example/v1')).toBe(true);
  reloaded.withdrawEndpoint('https://models.example'); expect(reloaded.approvedEndpoints()).toEqual([]);
});

it('an address that later joined the default list no longer counts as a choice of the learner', () => {
  localStorage.setItem('agent-learning-allowed-endpoints-v1', JSON.stringify(['https://api.moonshot.cn', 'https://models.example']));
  expect(policy.approvedEndpoints()).toEqual(['https://models.example']);
  policy.applyConnectPolicy({ models: true });
  expect(directive()!.split('https://api.moonshot.cn')).toHaveLength(2);
});

it('never puts anything but a plain https origin into the policy', () => {
  for (const bad of ['http://models.example', 'javascript:alert(1)', 'not a url', '']) expect(policy.approveEndpoint(bad)).toBe(false);
  localStorage.setItem('agent-learning-allowed-endpoints-v1', JSON.stringify(["https://ok.example", "https://x.example; script-src *", '*', 5, 'http://plain.example']));
  expect(policy.approvedEndpoints()).toEqual(['https://ok.example']);
});

it('refuses to send a model request to an address that was not approved, before the request leaves the page', async () => {
  const sent = vi.fn(async () => new Response('')); vi.stubGlobal('fetch', sent);
  const { createCredentialVault } = await import('../src/local-backend/credential-vault');
  const { INITIAL_LEVEL_LIMITS } = await import('@agent-learning/contracts');
  const vault = createCredentialVault(), endpoint = 'https://models.example/v1', binding = { bindingId: 'model', kind: 'model' as const, endpoint, model: 'custom', options: {} };
  vault.service.bind({ sessionId: 'page', bindingId: 'model', endpoint, secret: 'dummy-policy-key', expiresAt: new Date(Date.now() + 60_000).toISOString() });
  const authorized = vault.service.authorize('page', 'model', 'https://models.example'); if (!authorized.ok) throw Error('authorize');
  policy.applyConnectPolicy({ models: true });
  const adapters = realIntegrations(vault.transport, { endpointAllowed: policy.endpointAllowed }).forRun('page', [authorized.value]);
  const call = adapters.model.callModel(binding, { bindingId: 'model', messages: [{ messageId: 'm', role: 'user', content: 'hi' }], maxOutputTokens: 64, tools: [], requiredCapabilities: ['streaming'] }, { sessionId: 'page', runId: 'run', agentId: 'agent', activationId: 'a', signal: new AbortController().signal, limits: { ...INITIAL_LEVEL_LIMITS['connect-model'] }, emitDelta: () => undefined, recordCall: () => undefined });
  await expect(call).rejects.toMatchObject({ diagnostic: { code: 'ENDPOINT_NOT_ALLOWED', path: ['endpoint'] } });
  expect(sent).not.toHaveBeenCalled();
});

it('the connection panel explains a blocked address and reloads only after the learner approves it', async () => {
  const { applyConnectPolicy, approvedEndpoints } = await import('../src/local-backend/endpoint-policy');
  const panel = await import('../src/components/CanvasCredentialPanel'); applyConnectPolicy({ models: true });
  const h = connectionFixture({ ...officialConnection(), endpoint: 'https://models.example/v1', model: 'custom', options: {} }), reload = vi.fn();
  const Panel: typeof CanvasCredentialPanel = panel.CanvasCredentialPanel;
  const commit = async () => ({ ok: false as const, message: 'unused' });
  render(<Panel controller={h.controller} registry={h.registry} commit={commit} prepareImport={async () => h.controller} releaseImport={async () => undefined} reload={reload} />);
  expect(screen.getByRole('region', { name: '信任服务地址' }).textContent).toContain('https://models.example');
  expect(approvedEndpoints()).toEqual([]);
  fireEvent.click(screen.getByRole('button', { name: '信任这个地址并重新加载' }));
  expect(approvedEndpoints()).toEqual(['https://models.example']); expect(reload).toHaveBeenCalledOnce();
});

it('shows no approval step for a verified service', async () => {
  policy.applyConnectPolicy({ models: true });
  const panel = await import('../src/components/CanvasCredentialPanel'), h = connectionFixture();
  render(<panel.CanvasCredentialPanel controller={h.controller} registry={h.registry} commit={async () => ({ ok: false, message: 'unused' })} prepareImport={async () => h.controller} releaseImport={async () => undefined} />);
  expect(screen.queryByRole('region', { name: '信任服务地址' })).toBeNull();
  expect(screen.queryByText(/只能用在第一、二关/)).toBeNull();
});

it('a common service needs no approval, but the panel says it only works in the first two levels', async () => {
  policy.applyConnectPolicy({ models: true });
  const panel = await import('../src/components/CanvasCredentialPanel'), h = connectionFixture({ ...officialConnection(), endpoint: 'https://api.moonshot.cn/v1', model: 'custom', options: {} });
  render(<panel.CanvasCredentialPanel controller={h.controller} registry={h.registry} commit={async () => ({ ok: false, message: 'unused' })} prepareImport={async () => h.controller} releaseImport={async () => undefined} />);
  expect(screen.queryByRole('region', { name: '信任服务地址' })).toBeNull();
  expect(screen.getByText(/这个服务目前只能用在第一、二关/)).toBeTruthy();
});
