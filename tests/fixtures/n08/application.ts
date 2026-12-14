import { createApplicationCore } from '../../../apps/server/src/application';
import { createCredentialVault } from '../../../apps/server/credentials';
import { createTestIntegrations } from '../../../packages/integrations/testing';
import { createTestEvaluationService } from '../../../packages/evaluation/testing';
import { createComposeMessagesPackage, createConnectModelPackage, createCourseRegistration } from '../../../packages/levels/server';
export const N08_KEY = 'n08-explicit-fake-key-never-real-88920';
export const VALID_PLAN = JSON.stringify({ goal: ' Python ', sessionsPerWeek: 3, minutesPerSession: 30, activities: ['认识变量', '练习循环', '做一个小游戏'], extra: 'extra fields are not scored' });
export async function composeTestApplication(origin: string, webRoot?: string) {
  const entries = [createConnectModelPackage(), createComposeMessagesPackage()]; entries.forEach(entry => { entry.profile.origin = 'test'; entry.profile.requiredEvidenceOrigin = 'test'; });
  const requests: { messages: { role: string; content: string }[]; model: string; max_tokens: number; thinking?: unknown }[] = [];
  const vault = createCredentialVault();
  const host = createTestIntegrations(vault.transport, { dns: async () => [{ address: '93.184.216.34', family: 4 }], dispatch: async request => {
    request.onSent(); const body = JSON.parse(request.body!) as typeof requests[number]; requests.push(body);
    const prompt = body.messages.at(-1)?.content ?? '';
    const plan = body.messages.some(message => message.role === 'system' && message.content.includes('JSON'));
    const goal = prompt === 'goal-python-agent' ? '有编程基础，学习 Python 并最终用于开发 Agent' : 'Python入门';
    const output = prompt === 'wrong-json' ? '{"goal":"Python","sessionsPerWeek":"3"}' : prompt === 'fence' ? '```json\n' + VALID_PLAN + '\n```' : plan ? JSON.stringify({ ...JSON.parse(VALID_PLAN), goal }) : `真实测试传输回复：${prompt}。Python 可以从基础语法开始。`;
    return { status: 200, headers: { 'content-type': 'text/event-stream' }, body: { async *[Symbol.asyncIterator]() {
      const frame = (text: string, reason: string | null) => Buffer.from(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: text }, finish_reason: reason }] })}\n\n`);
      yield frame(output.slice(0, 4), null);
      if (prompt === 'slow-late') await new Promise(resolve => setTimeout(resolve, 1800));
      if (prompt === 'disconnect') return;
      yield frame(output.slice(4), 'stop'); yield Buffer.from('data: [DONE]\n\n');
    } }, close: async () => {} };
  } });
  const application = await createApplicationCore({ origins: [origin], ...(webRoot ? { webRoot } : {}), registration: createCourseRegistration({ packages: entries }), vault, host, mode: 'test', evaluationFactory: createTestEvaluationService });
  return { ...application, requests };
}
