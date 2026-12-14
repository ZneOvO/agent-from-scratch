import { gzipSync } from 'node:zlib';
import { createApplicationCore } from '../../../apps/server/src/application';
import { createCredentialVault } from '../../../apps/server/credentials';
import { createTestIntegrations } from '../../../packages/integrations/testing';
import { createTestEvaluationService } from '../../../packages/evaluation/testing';
import { createCallToolsPackage, createComposeMessagesPackage, createConnectModelPackage, createCourseRegistration } from '../../../packages/levels/server';
import { TOOL_TASK_URL } from '../../../packages/levels/src';
import type { ToolDeclaration } from '@agent-learning/contracts';
export { toolSolution } from './solution';
export const N09_KEY = 'n09-explicit-fake-key-never-real-99821';
export const HTML = '<html><head><title>A changing tutorial title</title></head><body><article><h1>Numbers and strings</h1><p>' + 'Python expressions evaluate to values. Read the examples carefully. '.repeat(8) + '</p><pre><code>if 2 + 2 == 4:\n    print("four")\n</code></pre><ul><li>Numbers</li><li>Strings</li></ul></article></body></html>';
export async function toolsTestApplication(origin: string, webRoot?: string, acceleratedTimeoutMs?: number, acceleratedDurationMs?: number) {
  const entries = [createConnectModelPackage(), createComposeMessagesPackage(), createCallToolsPackage()]; entries.forEach(entry => { entry.profile.origin = 'test'; entry.profile.requiredEvidenceOrigin = 'test'; });
  if (acceleratedTimeoutMs) { const entry = entries[2]!; for (const limits of [entry.profile.limits, entry.public.level.authoring.rules.limits, entry.public.level.challenge.limits]) { limits.modelTimeoutMs = acceleratedTimeoutMs; limits.toolTimeoutMs = acceleratedTimeoutMs; } }
  if (acceleratedDurationMs) { const entry = entries[2]!; for (const limits of [entry.profile.limits, entry.public.level.authoring.rules.limits, entry.public.level.challenge.limits]) limits.maxDurationMs = acceleratedDurationMs; }
  const requests: { messages: { role: string; content: string }[]; model: string; max_tokens: number; tools: ToolDeclaration[]; thinking?: unknown }[] = [];
  const webpages: { url: string; modelCount: number }[] = []; const closed: string[] = [];
  let mode = 'normal';
  const vault = createCredentialVault();
  const host = createTestIntegrations(vault.transport, { dns: async () => [{ address: '93.184.216.34', family: 4 }], dispatch: async request => {
    request.onSent();
    if (request.method === 'POST') {
      const body = JSON.parse(request.body!) as typeof requests[number]; requests.push(body);
      const toolMode = Boolean(body.tools?.length); const currentMode = mode;
      const text = toolMode ? '准备请求工具。' : body.messages.some(message => message.content.includes('JSON')) ? '{"goal":"Python","sessionsPerWeek":3,"minutesPerSession":30,"activities":["变量","循环","练习"]}' : 'Python 学习从基础语法开始。';
      const args = currentMode === 'missing' ? '{}' : currentMode === 'type' ? '{"url":42}' : ['incomplete', 'malformed'].includes(currentMode) ? '{"url":"https://' : JSON.stringify({ url: currentMode === 'wrong' ? 'https://docs.python.org/3/tutorial/controlflow.html' : currentMode === 'invalid-url' ? 'not-a-url' : currentMode === 'normalized' ? 'https://DOCS.PYTHON.ORG:443/3/tutorial/introduction.html#numbers' : TOOL_TASK_URL, ...(currentMode === 'extra-argument' ? { other: 'not allowed' } : {}) });
      return { status: 200, headers: { 'content-type': 'text/event-stream' }, body: { async *[Symbol.asyncIterator]() {
        const frame = (delta: object, finish_reason: string | null) => Buffer.from(`data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason }] })}\n\n`);
        yield frame({ content: text }, null);
        if (['slow-model', 'timeout-model', 'reload-model'].includes(currentMode)) await new Promise(resolve => setTimeout(resolve, currentMode === 'reload-model' ? 3000 : currentMode === 'slow-model' ? 1400 : 400));
        if (currentMode === 'disconnect-model') return;
        if (toolMode && currentMode !== 'none') {
          yield frame({ tool_calls: [{ index: 0, id: 'request-1', type: 'function', function: { name: currentMode === 'unknown' ? 'search_web' : 'read_webpage', arguments: args.slice(0, 12) } }] }, null);
          if (currentMode === 'partial-stream') return;
          yield frame({ tool_calls: [{ index: 0, function: { arguments: args.slice(12) } }, ...(currentMode === 'multiple' ? [{ index: 1, id: 'request-2', type: 'function', function: { name: 'read_webpage', arguments: args } }] : [])] }, null);
        }
        yield frame({}, ['length-complete', 'incomplete'].includes(currentMode) ? 'length' : toolMode ? 'tool_calls' : 'stop');
        yield Buffer.from(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 120, completion_tokens: 40, total_tokens: 160 } })}\n\n`); yield Buffer.from('data: [DONE]\n\n');
      } }, close: async () => { closed.push('model'); } };
    }
    webpages.push({ url: request.url.href, modelCount: requests.length }); const currentMode = mode;
    if (currentMode === 'redirect' && request.url.href === TOOL_TASK_URL) return { status: 302, headers: { location: 'https://docs.python.org/3.14/tutorial/introduction.html' }, body: { async *[Symbol.asyncIterator]() {} }, close: async () => { closed.push('redirect'); } };
    if (currentMode === 'private-redirect') return { status: 302, headers: { location: 'http://127.0.0.1/private' }, body: { async *[Symbol.asyncIterator]() {} }, close: async () => {} };
    const bytes = currentMode === 'oversize-decoded' ? gzipSync(Buffer.from('a'.repeat(2 * 1024 * 1024 + 1))) : Buffer.from(currentMode === 'empty' ? '<html><head><title>Empty</title></head><body></body></html>' : currentMode === 'no-title' ? HTML.replace('<title>A changing tutorial title</title>', '').replace('<h1>Numbers and strings</h1>', '') : HTML);
    return { status: currentMode === 'http-error' ? 404 : 200, headers: { 'content-type': currentMode === 'not-html' ? 'application/json' : 'text/html; charset=utf-8', ...(currentMode === 'oversize-network' ? { 'content-length': String(2 * 1024 * 1024 + 1) } : {}), ...(['oversize-decoded', 'bad-compression'].includes(currentMode) ? { 'content-encoding': 'gzip' } : {}) }, body: { async *[Symbol.asyncIterator]() { if (['slow-tool', 'timeout-tool'].includes(currentMode)) await new Promise(resolve => setTimeout(resolve, currentMode === 'slow-tool' ? 1400 : 400)); if (currentMode === 'disconnect-tool') throw new Error('isolated network disconnected'); yield bytes; } }, close: async () => { closed.push('webpage'); } };
  } });
  const application = await createApplicationCore({ origins: [origin], ...(webRoot ? { webRoot } : {}), registration: createCourseRegistration({ packages: entries }), vault, host, mode: 'test', evaluationFactory: createTestEvaluationService });
  return { ...application, requests, webpages, closed, setMode: (value: string) => { mode = value; } };
}
