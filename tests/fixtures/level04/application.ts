import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { EvidenceSource, FixedInput, Message, RunReport, SolutionSpec } from '@agent-learning/contracts';
import { VERSIONS } from '@agent-learning/contracts';
import { createApplicationCore } from '../../../apps/server/src/application';
import { createCredentialVault } from '../../../apps/server/credentials';
import { createTestIntegrations } from '../../../packages/integrations/testing';
import type { Dispatcher, WireResponse } from '../../../packages/integrations/testing';
import { createTestEvaluationService } from '../../../packages/evaluation/testing';
import { createCourseRegistration, createConnectModelPackage, createComposeMessagesPackage, createCallToolsPackage, createBuildLoopPackage } from '../../../packages/levels/server';
import { BUILD_LOOP_URLS, buildLoopSkeleton } from '../../../packages/levels/src';
import type { BuildLoopRound } from '../../../packages/levels/src';

export const LEVEL04_FAKE_KEY = 'level04-only-deterministic-fixture-493827';
export function correctCards(reverse = false) {
  const cards = [ { topic: 'arithmetic', title: 'untrusted displayed title', sourceUrl: BUILD_LOOP_URLS.arithmetic, notes: '整数运算。', answers: { floorDivision: 5, remainder: 2 } }, { topic: 'conditionals', title: '', sourceUrl: BUILD_LOOP_URLS.conditionals, notes: '条件分支。', answers: { multipleElif: true, elseOptional: true } } ];
  return { cards: reverse ? cards.reverse() : cards };
}
/** An explicit learner solution builder; production helpers never secretly connect these slots. */
export function solvedBuildLoop(round: BuildLoopRound, previous?: SolutionSpec): SolutionSpec {
  const solution = buildLoopSkeleton(round);
  if (previous) solution.bindings = structuredClone(previous.bindings);
  const model = solution.bindings[0]!;
  if (model.kind === 'model') { model.endpoint = 'https://api.deepseek.com'; model.model = 'deepseek-flash'; model.options = { thinking: 'disabled' }; }
  const flow = solution.agents[0]!.flow;
  const append = flow.nodes.find(node => node.id === 'append')!;
  if (round < 3) append.inputs = { messages: { kind: 'output', nodeId: 'messages', port: 'messages' }, response: { kind: 'output', nodeId: 'call', port: 'response' }, results: { kind: 'output', nodeId: 'execute', port: 'results' } };
  if (round === 2) flow.nodes.find(node => node.id === 'continue')!.inputs.messages = { kind: 'output', nodeId: 'messages.resume', port: 'messages' };
  if (round === 3) {
    const branch = flow.nodes.find(node => node.id === 'has-requests')!;
    branch.config.predicate = { kind: 'hasToolRequests', input: 'value' };
    branch.inputs.value = { kind: 'output', nodeId: 'requests', port: 'requests' };
    flow.nodes.find(node => node.id === 'save-history')!.inputs.value = { kind: 'output', nodeId: 'append', port: 'messages' };
    flow.nodes.find(node => node.id === 'continue')!.inputs.messages = { kind: 'state', key: 'loop.messages' };
    flow.edges.push({ from: 'requests', exit: 'next', to: 'has-requests' }, { from: 'has-requests', exit: 'true', to: 'execute' }, { from: 'has-requests', exit: 'false', to: 'finish' }, { from: 'append', exit: 'next', to: 'save-history' }, { from: 'save-history', exit: 'next', to: 'continue' });
  }
  return solution;
}
export type ScriptStep = { urls?: string[]; text?: string; finish?: string; ids?: string[] };
function sse(step: ScriptStep, index: number): WireResponse {
  const tool_calls = step.urls?.map((url, i) => ({ index: i, id: step.ids?.[i] ?? `request-${index}-${i}`, type: 'function', function: { name: 'read_webpage', arguments: JSON.stringify({ url }) } }));
  const delta = tool_calls ? { tool_calls } : { content: step.text ?? JSON.stringify(correctCards()) };
  return { status: 200, headers: { 'content-type': 'text/event-stream' }, body: { async *[Symbol.asyncIterator]() { yield Buffer.from(`data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason: null }] })}\n\ndata: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: step.finish ?? (tool_calls ? 'tool_calls' : 'stop') }] })}\n\ndata: [DONE]\n\n`); } }, close: async () => {} };
}
export async function level04Fixture(script: ScriptStep[] = [{ urls: Object.values(BUILD_LOOP_URLS) }, {}], options: { webRoot?: string; chooseStep?: (messages: Message[]) => ScriptStep; configure?: (app: FastifyInstance) => void; beforeTool?: () => Promise<void>; beforeModel?: () => Promise<void> } = {}) {
  const origin = 'http://127.0.0.1:30884';
  const vault = createCredentialVault();
  const modelRequests: { messages: Message[]; max_tokens: number }[] = [];
  const toolRequests: string[] = [];
  let index = 0;
  const dispatch: Dispatcher = async request => {
    request.onSent();
    if (request.method === 'POST') {
      modelRequests.push(JSON.parse(request.body!)); await options.beforeModel?.();
      return sse(options.chooseStep?.(modelRequests.at(-1)!.messages) ?? script[index] ?? {}, index++);
    }
    toolRequests.push(request.url.href);
    await options.beforeTool?.();
    if (request.url.href.includes('missing')) return { status: 404, headers: { 'content-type': 'text/html' }, body: { async *[Symbol.asyncIterator]() { yield Buffer.from('missing'); } }, close: async () => {} };
    const title = request.url.href.includes('controlflow') ? 'Actual if Statements' : 'Actual Numbers';
    const html = `<html><head><title>${title}</title></head><body><article><h1>${title}</h1><p>${'This public Python tutorial explains integer arithmetic, floor division, remainder and conditional statements. '.repeat(15)}</p><pre>17 // 3\n17 % 3\nif n:\n    pass</pre></article></body></html>`;
    return { status: 200, headers: { 'content-type': 'text/html' }, body: { async *[Symbol.asyncIterator]() { yield Buffer.from(html); } }, close: async () => {} };
  };
  const host = createTestIntegrations(vault.transport, { dns: async () => [{ address: '93.184.216.34', family: 4 }], dispatch });
  const entries = [createConnectModelPackage(), createComposeMessagesPackage(), createCallToolsPackage(), createBuildLoopPackage()].map(entry => ({ ...entry, profile: { ...entry.profile, origin: 'test' as const, requiredEvidenceOrigin: 'test' as const } }));
  const registration = createCourseRegistration({ packages: entries });
  const application = await createApplicationCore({ origins: [origin], ...(options.webRoot ? { webRoot: options.webRoot } : {}), vault, host, mode: 'test', registration, evaluationFactory: createTestEvaluationService });
  options.configure?.(application.app);
  const session = await application.app.inject({ method: 'POST', url: '/api/v1/sessions', headers: { origin, host: '127.0.0.1:30884' }, payload: { protocolVersion: '1.0.0' } });
  const sessionId: string = session.json().sessionId;
  const cookie = session.headers['set-cookie']!.toString().split(';')[0]!;
  const headers = { origin, host: '127.0.0.1:30884', cookie };
  const bound = await application.app.inject({ method: 'POST', url: '/api/v1/credentials', headers, payload: { protocolVersion: VERSIONS.api, requestId: randomUUID(), bindingId: 'model', endpoint: 'https://api.deepseek.com', secret: LEVEL04_FAKE_KEY } });
  if (bound.statusCode !== 200) throw new Error(bound.body);
  const generation: number = bound.json().binding.generation;
  const request = (input: FixedInput, solution: SolutionSpec = solvedBuildLoop(Number(input.task.round) as BuildLoopRound)) => ({ protocolVersion: VERSIONS.api, requestId: randomUUID(), levelId: 'build-loop', levelVersion: '1.0.0', purpose: input.task.round === 3 ? 'evaluation' : 'teaching', input, solution, bindingRefs: [{ bindingId: 'model', generation }, { bindingId: 'webpage', generation: 0 }] });
  const send = (url: string, payload?: unknown) => application.app.inject({ method: payload ? 'POST' : 'GET', url, headers: { ...headers, ...(payload ? { 'content-type': 'application/json' } : {}) }, ...(payload ? { payload: JSON.stringify(payload) } : {}) });
  const waitRun = async (runId: string): Promise<RunReport> => {
    for (let n = 0; n < 500; n++) {
      const res = await send(`/api/v1/runs/${runId}`); const report: RunReport = res.json().report;
      if (!['queued', 'running'].includes(report.status)) { await new Promise(resolve => setTimeout(resolve, 2)); return report; }
      await new Promise(resolve => setTimeout(resolve, 2));
    }
    throw new Error('fixture run did not finish');
  };
  const waitEvaluation = async (evaluationId: string) => {
    for (let n = 0; n < 500; n++) {
      const res = await send(`/api/v1/evaluations/${evaluationId}`); const report = res.json().report;
      if (['completed', 'incomplete'].includes(report.status)) return report;
      await new Promise(resolve => setTimeout(resolve, 2));
    }
    throw new Error('fixture evaluation did not finish');
  };
  const source: EvidenceSource = host.evidence.forSession(sessionId);
  return { ...application, registration, sessionId, headers, modelRequests, toolRequests, source, send, request, waitRun, waitEvaluation };
}
