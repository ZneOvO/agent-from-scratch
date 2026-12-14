import { createApplicationCore } from '../../../apps/server/src/application';
import { createCredentialVault } from '../../../apps/server/credentials';
import { createTestIntegrations } from '../../../packages/integrations/testing';
import type { Dispatcher, WireResponse } from '../../../packages/integrations/testing';
import { createTestEvaluationService } from '../../../packages/evaluation/testing';
import { FAKE_KEY, mechanismRegistration } from './mechanism';

export function streamResponse(text: string, hold = 0): WireResponse {
  return { status: 200, headers: { 'content-type': 'text/event-stream' },
    body: { async *[Symbol.asyncIterator]() {
      yield Buffer.from(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: text.slice(0, 3) }, finish_reason: null }] })}\n\n`);
      if (hold) await new Promise(resolve => setTimeout(resolve, hold));
      yield Buffer.from(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: text.slice(3) }, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`);
    } }, close: async () => {},
  };
}
export async function testApplication(options: { origin: string; webRoot?: string; dispatch?: Dispatcher; now?: () => number }) {
  const vault = createCredentialVault(options.now ? { now: options.now } : {});
  const requests: unknown[] = [];
  const dispatch: Dispatcher = async request => {
    request.onSent();
    const body: { messages: { content: string }[] } = JSON.parse(request.body!);
    requests.push(body);
    if (options.dispatch) return options.dispatch(request);
    const prompt = body.messages.at(-1)?.content ?? '';
    return streamResponse(prompt === 'reflect-key' ? FAKE_KEY : prompt === 'large' ? '正文'.repeat(40_000) : `收到：${prompt}`, prompt === 'hold queue' ? 5000 : prompt.startsWith('hold') ? 800 : 0);
  };
  const host = createTestIntegrations(vault.transport, { dns: async () => [{ address: '93.184.216.34', family: 4 }], dispatch });
  const result = await createApplicationCore({ origins: [options.origin], ...(options.webRoot ? { webRoot: options.webRoot } : {}), ...(options.now ? { now: options.now } : {}), registration: mechanismRegistration(), vault, host, mode: 'test', evaluationFactory: createTestEvaluationService });
  return { ...result, requests, vault, host };
}
