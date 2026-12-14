import { resolve } from 'node:path';
import { CompletionSnapshotSchema } from '@agent-learning/contracts';
import { callToolsInput, callToolsLevel, BUILD_LOOP_URLS, BUILD_LOOP_PROMPTS } from '../../../../packages/levels/src';
import { level04Fixture } from '../../../fixtures/level04/application';
let releaseModel: (() => void) | undefined, releaseTool: (() => void) | undefined;
let modelGate = Promise.resolve(), toolGate = Promise.resolve();
const f = await level04Fixture(undefined, { webRoot: resolve('dist/web'), chooseStep: messages => {
  if (messages.at(-1)?.role === 'tool') return {};
  if (messages.at(-1)?.content === BUILD_LOOP_PROMPTS[2]) return { text: '整除得到商5，余数2。' };
  return { urls: messages.some(m => m.content?.includes(BUILD_LOOP_URLS.conditionals)) ? Object.values(BUILD_LOOP_URLS) : [BUILD_LOOP_URLS.arithmetic] };
}, beforeModel: () => modelGate, beforeTool: () => toolGate, configure: app => {
  app.post('/__level04/hold', async () => { modelGate = new Promise(resolve => { releaseModel = resolve; }); toolGate = new Promise(resolve => { releaseTool = resolve; }); return {}; });
  app.post('/__level04/release-model', async () => { releaseModel?.(); return {}; });
  app.post('/__level04/release-tool', async () => { releaseTool?.(); return {}; });
  app.get('/__level04/state', () => ({ modelRequests: f.modelRequests, toolRequests: f.toolRequests })); app.get('/__level04/seed', async () => {
  const solution = structuredClone(callToolsLevel.starter.template), model = solution.bindings[0]!;
  if (model.kind === 'model') { model.endpoint = 'https://api.deepseek.com'; model.model = 'deepseek-v4-flash'; model.options = {}; }
  const response = await f.send('/api/v1/evaluations', { ...f.request(callToolsInput(), solution), levelId: 'call-tools', purpose: 'evaluation' });
  if (response.statusCode !== 200) throw new Error(response.body);
  const report = await f.waitEvaluation(response.json().handle.evaluationId);
  if (report.conclusion !== 'passed') throw new Error(JSON.stringify(report));
  return CompletionSnapshotSchema.parse({ snapshotId: `completion-${report.evaluationId}`, evaluationId: report.evaluationId, evaluationSnapshot: report.snapshot, levelId: 'call-tools', levelVersion: '1.0.0', passedEvidenceSummary: 'TEST ONLY: deterministic third-level source', rewards: callToolsLevel.rewards, createdAt: new Date().toISOString() });
}); } });
await f.app.listen({ host: '127.0.0.1', port: 30884 });
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => { void f.app.close(); });
