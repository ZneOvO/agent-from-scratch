import { createApplicationCore } from '../../../apps/server/src/application';
import { createCredentialVault } from '../../../apps/server/credentials';
import { createTestIntegrations } from '../../../packages/integrations/testing';
import { createTestEvaluationService } from '../../../packages/evaluation/testing';
import { createConnectModelPackage, createCourseRegistration } from '../../../packages/levels/server';
export const N07_KEY = 'n07-explicit-fake-key-never-real-44772';
export async function courseTestApplication(origin: string, webRoot?: string, now?: () => number) {
  const entry = createConnectModelPackage(); entry.profile.origin = 'test'; entry.profile.requiredEvidenceOrigin = 'test';
  const requests: { messages: { role: string; content: string }[]; model: string; max_tokens: number }[] = [];
  const vault = createCredentialVault();
  const host = createTestIntegrations(vault.transport, { dns: async () => [{ address: '93.184.216.34', family: 4 }], dispatch: async request => {
    request.onSent(); const body = JSON.parse(request.body!) as typeof requests[number]; requests.push(body);
    const prompt = body.messages[0]?.content;
    if (prompt === 'bad-key') return { status: 401, headers: {}, body: { async *[Symbol.asyncIterator]() { yield Buffer.from('{"error":{"message":"fixture invalid key"}}'); } }, close: async () => {} };
    if (prompt === 'bad-model') return { status: 400, headers: {}, body: { async *[Symbol.asyncIterator]() { yield Buffer.from('{"error":{"code":"model_not_found"}}'); } }, close: async () => {} };
    if (prompt === 'bad-address' || prompt === 'bad-service') return { status: prompt === 'bad-address' ? 404 : 503, headers: {}, body: { async *[Symbol.asyncIterator]() { yield Buffer.from('{"error":{"message":"controlled test provider failure"}}'); } }, close: async () => {} };
    return { status: 200, headers: { 'content-type': 'text/event-stream' }, body: { async *[Symbol.asyncIterator]() {
      const frame = (text: string, reason: string | null) => Buffer.from(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: text }, finish_reason: reason }] })}\n\n`);
      yield frame(prompt === 'empty' ? '' : '这是', null);
      if (prompt === 'stop') await new Promise(resolve => setTimeout(resolve, 3000));
      if (prompt === 'disconnect') return;
      yield frame(prompt === 'empty' ? '  ' : `完整回复：${prompt}`, prompt === 'length' ? 'length' : 'stop');
      yield Buffer.from('data: [DONE]\n\n');
    } }, close: async () => {} };
  } });
  const application = await createApplicationCore({ origins: [origin], ...(webRoot ? { webRoot } : {}), ...(now ? { now } : {}), registration: createCourseRegistration({ packages: [entry] }), vault, host, mode: 'test', evaluationFactory: createTestEvaluationService });
  return { ...application, requests };
}
