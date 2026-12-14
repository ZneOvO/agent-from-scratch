import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import type { CanvasEdge, CanvasGraph, CanvasNode, JsonObject, Message, ToolRequest } from '@agent-learning/contracts';
import { createCredentialVault } from '../../apps/server/credentials';
import { createTestIntegrations } from '../../packages/integrations/testing';
import type { Dispatcher, WireResponse } from '../../packages/integrations/testing';
import { READ_WEBPAGE_DECLARATION } from '../../packages/integrations/src';
import { getCanvasTaskSet, CANVAS_LEVEL_IDS } from '../../packages/levels/src/canvas-tasks';
import { BUILD_LOOP_PROMPTS } from '../../packages/levels/src/build-loop';
import { COMPOSE_INPUTS } from '../../packages/levels/src/compose-messages';
import { CanvasService } from '../../apps/server/src/canvas/service';
import { CanvasStore, type CanvasStoreOptions } from '../../apps/server/src/canvas/storage';
import type { CanvasStartRequest, CanvasTarget } from '../../apps/server/src/canvas/protocol';

export const FIXTURE_RECEIPT_KEY = 'fixture-canvas-receipt-key-private-000000000000000000000000';
export const FIXTURE_WORKSPACE = '53a1f0b4-bc9f-4392-b24f-b79d01ca1461';
export const fixtureEditor = { version: '2.0.0' as const, positions: {}, viewport: { x: 0, y: 0, zoom: 1 }, edgeCurves: {}, selectedNodeIds: [], selectedEdgeIds: [], displayNames: {} };
export const canvasNode = (id: string, kind: string, config: JsonObject = {}): CanvasNode => ({ id, kind, config, version: '2.0.0' });
export const canvasEdge = (id: string, from: string, out: string, to: string, port: string, kind: CanvasEdge['kind'] = 'data'): CanvasEdge => ({ id, kind, from: { nodeId: from, port: out }, to: { nodeId: to, port } });
const n = canvasNode, e = canvasEdge;
export const fixtureModel = { bindingId: 'model', kind: 'model' as const, endpoint: 'https://api.deepseek.com', model: 'deepseek-flash', options: { thinking: 'disabled' as const } };
const model = (tools = false) => ({ bindingId: 'model', maxOutputTokens: tools ? 2048 : 512, tools: [], requiredCapabilities: tools ? ['streaming', 'toolCalls'] : ['streaming'] });
const parameters = READ_WEBPAGE_DECLARATION.function.parameters;
const toolConfig = { bindings: [{ name: 'read_webpage', bindingId: 'web', parameters }], maxRequests: 2 };
const graph = (nodes: CanvasNode[], edges: CanvasEdge[], tools = false, entryNodeId: string | null = null): CanvasGraph => ({ version: '2.0.0', nodes, edges, entryNodeId, bindings: [fixtureModel, ...(tools ? [{ bindingId: 'web', kind: 'tool' as const, tool: 'read_webpage', version: '1.0.0', schema: parameters }] : [])] });
export function fixtureCanvas(levelId: string): CanvasGraph {
  if (levelId === 'connect-model') return graph([n('current', 'input.current'), n('call', 'llm.call', model()), n('output', 'output')], [e('input', 'current', 'text', 'call', 'text'), e('answer', 'call', 'text', 'output', 'text')]);
  const nodes = [n('current', 'input.current'), n('past', 'input.history'), n('system', 'system.prompt', { text: '根据历史与本轮要求给出纯 JSON 学习计划。字段 goal、sessionsPerWeek、minutesPerSession、activities（恰好三项），不加代码围栏。' }), n('compose', 'messages.build'), n('call', 'llm.call', model(levelId !== 'compose-messages')), n('output', 'output')];
  const edges = [e('current-compose', 'current', 'text', 'compose', 'currentInput'), e('history-compose', 'past', 'messages', 'compose', 'history'), e('system-compose', 'system', 'text', 'compose', 'system'), e('compose-call', 'compose', 'messages', 'call', 'messages'), e('call-output', 'call', 'text', 'output', 'text')];
  if (levelId === 'compose-messages') return graph(nodes, edges);
  nodes.find(node => node.id === 'call')!.config.maxOutputTokens = levelId === 'build-loop' ? 2048 : 512;
  nodes.find(node => node.id === 'system')!.config.text = '读取用户所给全部网页。基于真实结果按用户要求输出纯 JSON 知识卡片；无需重复读取。';
  nodes.push(n('definitions', 'tools.define', { tools: JSON.parse(JSON.stringify([READ_WEBPAGE_DECLARATION])) }), n('tool', 'tools.execute', JSON.parse(JSON.stringify(toolConfig))));
  edges.push(e('definitions-call', 'definitions', 'tools', 'call', 'tools'), e('call-tool', 'call', 'toolRequests', 'tool', 'toolRequests'));
  if (levelId === 'call-tools') { edges.pop(); edges.push(e('call-tool', 'call', 'toolRequests', 'tool', 'toolRequests')); return graph(nodes, [...edges.filter(edge => edge.id !== 'call-output'), e('tool-output', 'tool', 'results', 'output', 'toolResults')], true); }
  nodes.push(n('history', 'history.loop'), n('predicate', 'branch.tools'), n('append', 'messages.appendToolResults'));
  return graph(nodes, [...edges.filter(edge => edge.id !== 'compose-call'),
    e('initial', 'compose', 'messages', 'history', 'initial'), e('history-call', 'history', 'messages', 'call', 'messages'), e('call-predicate', 'call', 'toolRequests', 'predicate', 'toolRequests'), e('history-append', 'history', 'messages', 'append', 'messages'), e('response-append', 'call', 'response', 'append', 'response'), e('results-append', 'tool', 'results', 'append', 'results'), e('append-history', 'append', 'messages', 'history', 'update'),
    e('c1', 'current', 'next', 'past', 'enter', 'control'), e('c2', 'past', 'next', 'system', 'enter', 'control'), e('c3', 'system', 'next', 'compose', 'enter', 'control'), e('c4', 'compose', 'next', 'definitions', 'enter', 'control'), e('c5', 'definitions', 'next', 'history', 'enter', 'control'), e('c6', 'history', 'next', 'call', 'enter', 'control'), e('c7', 'call', 'next', 'predicate', 'enter', 'control'), e('yes', 'predicate', 'true', 'tool', 'enter', 'control'), e('no', 'predicate', 'false', 'output', 'enter', 'control'), e('c8', 'tool', 'next', 'append', 'enter', 'control'), e('repeat', 'append', 'next', 'history', 'repeat', 'control'),
  ], true, 'current');
}
export function fixtureReturnGraph() { const value = fixtureCanvas('call-tools'); value.nodes.push(n('append', 'messages.appendToolResults')); value.edges = value.edges.filter(edge => edge.id !== 'tool-output'); value.edges.push(e('messages-append', 'compose', 'messages', 'append', 'messages'), e('response-append', 'call', 'response', 'append', 'response'), e('results-append', 'tool', 'results', 'append', 'results'), e('append-output', 'append', 'messages', 'output', 'messages')); const order = ['current', 'past', 'system', 'compose', 'definitions', 'call', 'tool', 'append', 'output']; for (let i = 0; i < order.length - 1; i++) value.edges.push(e(`control-${i}`, order[i]!, 'next', order[i + 1]!, 'enter', 'control')); value.entryNodeId = 'current'; return value; }
export function fixtureContinuationGraph() { return fixtureCanvas('compose-messages'); }
export function fixtureUnrolledGraph(pageCount: 2 | 3) {
  const value = fixtureReturnGraph(); value.nodes.find(node => node.id === 'call')!.config.maxOutputTokens = 2048;
  value.edges = value.edges.filter(edge => edge.id !== 'append-output' && !(edge.kind === 'control' && edge.from.nodeId === 'append'));
  let history = 'append';
  if (pageCount === 3) {
    value.nodes.push(n('second', 'llm.call', model(true)), n('second-tool', 'tools.execute', JSON.parse(JSON.stringify(toolConfig))), n('second-append', 'messages.appendToolResults'));
    value.edges.push(e('a2', 'append', 'messages', 'second', 'messages'), e('d2', 'definitions', 'tools', 'second', 'tools'), e('t2', 'second', 'toolRequests', 'second-tool', 'toolRequests'), e('h2', 'append', 'messages', 'second-append', 'messages'), e('r2', 'second', 'response', 'second-append', 'response'), e('res2', 'second-tool', 'results', 'second-append', 'results'), e('c-second', 'append', 'next', 'second', 'enter', 'control'), e('c-tool2', 'second', 'next', 'second-tool', 'enter', 'control'), e('c-append2', 'second-tool', 'next', 'second-append', 'enter', 'control')); history = 'second-append';
  }
  value.nodes.push(n('final', 'llm.call', { ...model(), maxOutputTokens: 2048 }));
  value.edges.push(e('last-messages', history, 'messages', 'final', 'messages'), e('last-output', 'final', 'text', 'output', 'text'), e('c-final', history, 'next', 'final', 'enter', 'control'), e('c-out', 'final', 'next', 'output', 'enter', 'control'));
  return value;
}
export interface FixtureWireBody { messages: Message[]; tools?: unknown[] }
export interface FixtureBehavior { answer?: ((body: FixtureWireBody) => string | null) | undefined; hold?: Promise<void>; pageTextCharacters?: number; toolUrl?: string }
function sse(text: string | null, tools: ToolRequest[] = []): WireResponse {
  return { status: 200, headers: { 'content-type': 'text/event-stream' }, body: { async *[Symbol.asyncIterator]() { yield Buffer.from(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: text, ...(tools.length ? { tool_calls: tools.map((tool, index) => ({ ...tool, index })) } : {}) }, finish_reason: tools.length ? 'tool_calls' : 'stop' }] })}\n\ndata: [DONE]\n\n`); } }, close: async () => {} };
}
export function fixtureDispatcher(behavior: FixtureBehavior = {}) {
  const requests: { method: string; url: string; body?: FixtureWireBody }[] = []; let sequence = 0;
  const dispatch: Dispatcher = async request => {
    request.onSent();
    if (request.method === 'GET') { requests.push({ method: 'GET', url: request.url.href }); const html = `<html><head><title>Fixture Python ${request.url.pathname}</title></head><body><article><h1>Python reference</h1><p>${'Official static fixture body with complete source facts. '.repeat(Math.ceil((behavior.pageTextCharacters ?? 1200) / 54))}</p><pre>17 // 3 = 5\n17 % 3 = 2\nNone True False</pre></article></body></html>`; return { status: 200, headers: { 'content-type': 'text/html' }, body: { async *[Symbol.asyncIterator]() { yield Buffer.from(html); } }, close: async () => {} }; }
    const body: FixtureWireBody = JSON.parse(request.body!); requests.push({ method: 'POST', url: request.url.href, body });
    if (behavior.hold) await behavior.hold;
    const override = behavior.answer?.(body); if (override !== undefined && override !== null) return sse(override);
    const allUser = body.messages.filter(message => message.role === 'user').map(message => message.content).join('\n');
    const urls = [...new Set(allUser.match(/https:\/\/docs\.python\.org\/[a-zA-Z0-9/._-]+/g) ?? [])];
    if (body.tools?.length) {
      const visited = body.messages.filter(message => message.role === 'tool').map(message => message.content).join('\n');
      const pending = (behavior.toolUrl ? [behavior.toolUrl] : urls).filter(url => !visited.includes(url));
      if (pending.length) return sse(null, pending.slice(0, 2).map(url => ({ id: `fixture-tool-${++sequence}`, type: 'function', function: { name: 'read_webpage', arguments: JSON.stringify({ url }) } })));
    }
    if (urls.length > 1) {
      const task = getCanvasTaskSet('build-loop')!.cases.find(task => task.caseId === (urls.length === 3 ? 'loop-three-pages' : 'loop-two-pages'))!;
      const pages = task.expected.pages as JsonObject[];
      return sse(JSON.stringify({ cards: pages.map(page => ({ topic: page.topic, title: `Fixture ${String(page.topic)}`, sourceUrl: page.url, notes: 'Read the complete fixture page.', answers: page.answers })) }));
    }
    if (allUser.includes('统一 JSON') || allUser.includes('规定格式')) return sse(JSON.stringify({ goal: allUser.includes('SQL') ? '学习 SQL' : '学习 Python', sessionsPerWeek: allUser.includes('每周 5') ? 5 : allUser.includes('每周 4') ? 4 : 3, minutesPerSession: allUser.includes('20 分钟') ? 20 : allUser.includes('25 分钟') ? 25 : 30, activities: ['阅读', '练习', '复习'] }));
    return sse('Fixture complete answer.');
  };
  return { requests, dispatch, counts: () => ({ model: requests.filter(r => r.method === 'POST').length, tool: requests.filter(r => r.method === 'GET').length }) };
}
export async function fixtureCanvasService(options: { directory?: string; store?: Partial<CanvasStoreOptions>; behavior?: FixtureBehavior } = {}) {
  const directory = options.directory ?? await mkdtemp(join(tmpdir(), 'canvas-n03-'));
  const storeOptions: CanvasStoreOptions = { directory, workspaceId: FIXTURE_WORKSPACE, origin: 'test', receiptKey: FIXTURE_RECEIPT_KEY, ...options.store };
  const store = await CanvasStore.open(storeOptions), vault = createCredentialVault();
  const wire = fixtureDispatcher(options.behavior), host = createTestIntegrations(vault.transport, { dns: async () => [{ address: '93.184.216.34', family: 4 }], dispatch: wire.dispatch });
  const sessionId = randomUUID();
  const bound = vault.service.bind({ sessionId, bindingId: 'model', endpoint: fixtureModel.endpoint, secret: 'dummy-fixture-model-secret', expiresAt: new Date(Date.now() + 3600000).toISOString() });
  if (!bound.ok) throw Error('fixture binding');
  const bindingGeneration = bound.value.generation;
  const service = new CanvasService({ store, host, vault, validSession: id => id === sessionId, validateWorkspace: (_id, workspace) => { if (workspace !== storeOptions.workspaceId) throw Error('workspace'); } });
  function request(levelId: string, target: CanvasTarget, value = fixtureCanvas(levelId)): CanvasStartRequest { return { canvasVersion: '2.0.0', workspaceId: FIXTURE_WORKSPACE, levelId, graph: value, editorState: structuredClone(fixtureEditor), target, maxModelCalls: 4, requestId: randomUUID(), bindingRefs: value.bindings.map(binding => ({ bindingId: binding.bindingId, generation: binding.kind === 'model' ? bindingGeneration : null })) }; }
  async function run(body: CanvasStartRequest) { const checked = await service.compile(sessionId, body); if (!checked.ok) throw Error(`${body.levelId} ${JSON.stringify(body.target)}: ${JSON.stringify(checked.diagnostics)}`); const start = await service.start(sessionId, body); await service.drain(); return service.getRun(sessionId, body.workspaceId, start.handle.runId); }
  async function evaluate(runId: string, editorState = fixtureEditor) { const value = await service.getRun(sessionId, FIXTURE_WORKSPACE, runId); return service.evaluate(sessionId, runId, { canvasVersion: '2.0.0', workspaceId: FIXTURE_WORKSPACE, methodHash: value.method.methodHash, input: value.input, requestId: randomUUID(), editorState }); }
  return { directory, storeOptions, store, service, host, vault, sessionId, request, run, evaluate, ...wire, async close() { await service.close(); vault.disposeSession(sessionId); }, async remove() { const path = resolve(directory), base = resolve(tmpdir()); if (!path.startsWith(base + sep) || !path.split(sep).at(-1)?.startsWith('canvas-n03-')) throw Error('Unsafe fixture path'); await rm(path, { recursive: true, force: true }); } };
}
type CanvasFixture = Awaited<ReturnType<typeof fixtureCanvasService>>;
export async function unlockFixturePrerequisites(h: CanvasFixture, levelId: string): Promise<void> {
  const index = CANVAS_LEVEL_IDS.findIndex(id => id === levelId);
  if (index <= 0) return;
  const previous = CANVAS_LEVEL_IDS[index - 1]!;
  if (await h.store.lastPassed(previous)) return;
  await teachFixtureCanvas(h, previous);
  for (const task of getCanvasTaskSet(previous)!.cases) { const run = await h.run(h.request(previous, { kind: 'case', taskSetVersion: '2.0.0', caseId: task.caseId })); const result = await h.evaluate(run.runId); if (result.judgment.outcome !== 'success') throw Error(JSON.stringify(result.judgment)); }
}
export async function teachFixtureCanvas(h: CanvasFixture, levelId: string): Promise<string | undefined> {
  await unlockFixturePrerequisites(h, levelId);
  let sourceRunId: string | undefined; const history: Message[] = [];
  const progress = await h.service.teachingProgress(levelId);
  if (progress.readyForCases) return undefined;
  for (let round = 1; round <= getCanvasTaskSet(levelId)!.teachingRounds; round++) {
    const prompt = levelId === 'compose-messages' ? COMPOSE_INPUTS[round - 1]! : levelId === 'build-loop' ? BUILD_LOOP_PROMPTS[round as 1 | 2 | 3] : String(getCanvasTaskSet(levelId)!.cases[0]!.input.task.currentInput);
    const graph = levelId === 'build-loop' && round === 1 ? fixtureReturnGraph() : levelId === 'build-loop' && round === 2 ? fixtureContinuationGraph() : fixtureCanvas(levelId);
    const request = h.request(levelId, { kind: 'teaching', round, currentInput: prompt, history: levelId === 'compose-messages' ? structuredClone(history) : [], ...(sourceRunId && levelId === 'build-loop' && round === 2 ? { sourceRunId } : {}) }, graph);
    const run = await h.run(request), result = await h.evaluate(run.runId);
    if (result.judgment.outcome !== 'success' || !result.judgment.teachingPassed || result.judgment.levelCompleted) throw Error(JSON.stringify(result.judgment));
    if (round === 1) sourceRunId = run.runId;
    if (levelId === 'compose-messages') history.push({ role: 'user', content: prompt }, { role: 'assistant', content: String(run.report?.outputs.result) });
  }
  return sourceRunId;
}
