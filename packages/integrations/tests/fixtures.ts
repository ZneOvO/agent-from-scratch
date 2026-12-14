import { vi } from 'vitest';
import { INITIAL_LEVEL_LIMITS, type CallRecord, type ExternalCallContext, type ModelBinding, type ModelDelta, type ModelRequest, type ToolBinding, type ToolInvocation } from '@agent-learning/contracts';
import { createCredentialVault } from '../../../apps/server/credentials';
import { createTestIntegrations, type WireResponse, type Dispatcher, type WireRequest } from '../testing';
import { DEEPSEEK_SAMPLE, READ_WEBPAGE_DECLARATION } from '../src';

export const FAKE_SECRET = 'fixture-only-do-not-use-credential-123456';
export const binding: ModelBinding = { bindingId: 'model-main', kind: 'model', ...DEEPSEEK_SAMPLE };
export const modelRequest: ModelRequest = { bindingId: binding.bindingId, messages: [{ messageId: 'message-1', role: 'user', content: 'Explain an agent.' }], maxOutputTokens: 512, tools: [], requiredCapabilities: ['streaming'] };
export const toolBinding: ToolBinding = { bindingId: 'webpage', kind: 'tool', tool: 'read_webpage', version: '1.0.0', schema: READ_WEBPAGE_DECLARATION.function.parameters };
export const toolInvocation = (url = 'https://example.com/article'): ToolInvocation => ({ bindingId: 'webpage', request: { id: 'tool-1', type: 'function', function: { name: 'read_webpage', arguments: JSON.stringify({ url }) } } });
export function sse(...events: unknown[]): string { return events.map(event => `data: ${typeof event === 'string' ? event : JSON.stringify(event)}\r\n\r\n`).join(''); }
export const textChunk = (content: string, finish: string | null = null) => ({ choices: [{ index: 0, delta: { content }, finish_reason: finish }] });
/** 一条和 DeepSeek 实际返回差不多大的分片：一个 token 约 287 字节，绝大部分是固定的外壳，不是正文。 */
export const vendorChunk = (content: string, finish: string | null = null) => ({ id: '5b1f1c0e-7a35-4c0b-9d4e-6f0f3e7a9b21', object: 'chat.completion.chunk', created: 1_797_265_311, model: 'deepseek-flash', system_fingerprint: 'fp_0000000000_prod0820_fp8_kvcache', ...textChunk(content, finish), usage: null });
export function wire(value: string | Uint8Array, options: { status?: number; headers?: WireResponse['headers']; chunkSize?: number } = {}): WireResponse {
  const bytes = typeof value === 'string' ? Buffer.from(value) : value;
  return { status: options.status ?? 200, headers: { 'content-type': 'text/event-stream', ...options.headers }, body: { async *[Symbol.asyncIterator]() { for (let at = 0; at < bytes.length; at += options.chunkSize ?? bytes.length) yield bytes.slice(at, at + (options.chunkSize ?? bytes.length)); } }, close: vi.fn(async () => {}) };
}
export function harness(handler: (input: WireRequest) => WireResponse | Promise<WireResponse>, options: { dns?: () => Promise<{ address: string; family: 4 | 6 }[]>; modelBinding?: ModelBinding } = {}) {
  const vault = createCredentialVault();
  const modelBinding = options.modelBinding ?? binding;
  const bound = vault.service.bind({ sessionId: 'session-1', bindingId: modelBinding.bindingId, endpoint: modelBinding.endpoint, secret: FAKE_SECRET, expiresAt: new Date(Date.now() + 120_000).toISOString() });
  if (!bound.ok) throw new Error('fixture bind failed');
  const authorization = vault.service.authorize('session-1', modelBinding.bindingId, new URL(modelBinding.endpoint).origin); if (!authorization.ok) throw new Error('fixture authorize failed');
  const dispatch = vi.fn<Dispatcher>(async input => { input.onSent(); return handler(input); });
  const dns = vi.fn(options.dns ?? (async () => [{ address: '93.184.216.34', family: 4 as const }]));
  const host = createTestIntegrations(vault.transport, { dns, dispatch });
  const adapters = host.forRun('session-1', [authorization.value]);
  const controller = new AbortController(); const deltas: ModelDelta[] = [], records: CallRecord[] = [];
  const context: ExternalCallContext = { sessionId: 'session-1', runId: 'run-1', agentId: 'agent-1', activationId: 'activation-1', signal: controller.signal, limits: { ...INITIAL_LEVEL_LIMITS['call-tools'] }, emitDelta: (_callId, delta) => deltas.push(delta), recordCall: record => records.push(record) };
  return { vault, host, ...adapters, authorization: authorization.value, controller, context, deltas, records, dispatch, dns };
}
export const ARTICLE_HTML = '<!doctype html><html><head><title>Fixture Python Guide</title></head><body><nav>Home navigation</nav><article><h1>Python arithmetic</h1><p>' + 'Python offers convenient arithmetic and readable source code. This official-looking fixture contains static article prose for Readability. '.repeat(12) + '</p><h2>Run an example</h2><pre><code class="language-python">x = 2 + 3\nprint(x)</code></pre><ul><li>Read the example</li><li>Try Python</li></ul></article><script>globalThis.fixtureScriptExecuted = true; fetch("http://127.0.0.1/secret")</script></body></html>';
