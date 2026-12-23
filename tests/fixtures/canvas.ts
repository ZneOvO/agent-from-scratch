// 第 1–4 关的测试夹具：参考画布、回答模型和网页请求的假线路，以及接着这条假线路的画布服务。
// 画布服务和存储就是页面里的本地后端那一份（apps/web/src/local-backend），数据存在 fake-indexeddb 里。
import 'fake-indexeddb/auto';
import type { CanvasEdge, CanvasGraph, CanvasNode, CanvasStartRequest, CanvasTarget, JsonObject, Message, ToolRequest } from '@agent-learning/contracts';
import { createCredentialVault } from '../../apps/web/src/local-backend/credential-vault';
import { CanvasService } from '../../apps/web/src/local-backend/canvas-service';
import { CanvasStore, type CanvasStoreOptions } from '../../apps/web/src/local-backend/store';
import { createTestIntegrations } from '../../packages/integrations/testing';
import type { Dispatcher, WireResponse } from '../../packages/integrations/testing';
import { READ_WEBPAGE_DECLARATION } from '../../packages/integrations/src';
import { getCanvasTaskSet, CANVAS_LEVEL_IDS, CANVAS_TASKSET_VERSION, TOOL_LETTERS } from '../../packages/levels/src/canvas-tasks';
import { FORWARDING_CHAIN } from '../../packages/levels/src/forwarding-chain';
import { BUILD_LOOP_PROMPTS } from '../../packages/levels/src/build-loop';
import { COMPOSE_INPUTS } from '../../packages/levels/src/compose-messages';

export const FIXTURE_WORKSPACE = '53a1f0b4-bc9f-4392-b24f-b79d01ca1461';
export const fixtureEditor = { version: '2.0.0' as const, positions: {}, viewport: { x: 0, y: 0, zoom: 1 }, edgeCurves: {}, selectedNodeIds: [], selectedEdgeIds: [], displayNames: {} };
export const canvasNode = (id: string, kind: string, config: JsonObject = {}): CanvasNode => ({ id, kind, config, version: '2.0.0' });
export const canvasEdge = (id: string, from: string, out: string, to: string, port: string, kind: CanvasEdge['kind'] = 'data'): CanvasEdge => ({ id, kind, from: { nodeId: from, port: out }, to: { nodeId: to, port } });
const n = canvasNode, e = canvasEdge;
export const fixtureModel = { bindingId: 'model', kind: 'model' as const, endpoint: 'https://api.deepseek.com', model: 'deepseek-flash', options: { thinking: 'disabled' as const } };
const model = (tools = false) => ({ bindingId: 'model', maxOutputTokens: tools ? 2048 : 512, tools: [], requiredCapabilities: tools ? ['streaming', 'toolCalls'] : ['streaming'] });
const parameters = READ_WEBPAGE_DECLARATION.function.parameters;
const toolConfig = { bindings: [{ name: 'read_webpage', bindingId: 'web', parameters }] };
const graph = (nodes: CanvasNode[], edges: CanvasEdge[], tools = false, entryNodeId: string | null = null): CanvasGraph => ({ version: '2.0.0', nodes, edges, entryNodeId, bindings: [fixtureModel, ...(tools ? [{ bindingId: 'web', kind: 'tool' as const, tool: 'read_webpage', version: '1.0.0', schema: parameters }] : [])] });
export function fixtureCanvas(levelId: string): CanvasGraph {
  if (levelId === 'connect-model') return graph([n('current', 'input.current'), n('call', 'llm.call', model()), n('output', 'output')], [e('input', 'current', 'text', 'call', 'text'), e('answer', 'call', 'text', 'output', 'text')]);
  const nodes = [n('current', 'input.current'), n('past', 'input.history'), n('system', 'system.prompt', { text: '根据历史与本轮要求给出纯 JSON 寄信登记单。字段 destination、timesPerWeek、lettersPerTime、reminders（恰好三条），不加代码围栏。' }), n('compose', 'messages.build'), n('call', 'llm.call', model(levelId !== 'compose-messages')), n('output', 'output')];
  const edges = [e('current-compose', 'current', 'text', 'compose', 'currentInput'), e('history-compose', 'past', 'messages', 'compose', 'history'), e('system-compose', 'system', 'text', 'compose', 'system'), e('compose-call', 'compose', 'messages', 'call', 'messages'), e('call-output', 'call', 'text', 'output', 'text')];
  if (levelId === 'compose-messages') return graph(nodes, edges);
  nodes.find(node => node.id === 'call')!.config.maxOutputTokens = levelId === 'build-loop' ? 2048 : 512;
  nodes.find(node => node.id === 'system')!.config.text = '读取用户所给全部网页。基于真实结果按用户要求输出纯 JSON 知识卡片；无需重复读取。';
  nodes.push(n('definitions', 'tools.define', { tools: JSON.parse(JSON.stringify([READ_WEBPAGE_DECLARATION])) }), n('tool', 'tools.execute', JSON.parse(JSON.stringify(toolConfig))));
  edges.push(e('definitions-call', 'definitions', 'tools', 'call', 'tools'), e('call-tool', 'call', 'toolRequests', 'tool', 'toolRequests'));
  if (levelId === 'call-tools') { edges.pop(); edges.push(e('call-tool', 'call', 'toolRequests', 'tool', 'toolRequests')); return graph(nodes, [...edges.filter(edge => edge.id !== 'call-output'), e('tool-output', 'tool', 'results', 'output', 'toolResults')], true); }
  nodes.push(n('history', 'history.loop'), n('predicate', 'branch.tools'), n('round', 'round.context'), n('said', 'round.append'), n('got', 'round.append'));
  return graph(nodes, [...edges.filter(edge => edge.id !== 'compose-call'),
    e('initial', 'compose', 'messages', 'history', 'initial'), e('history-call', 'history', 'messages', 'call', 'messages'), e('call-predicate', 'call', 'toolRequests', 'predicate', 'toolRequests'), e('response-append', 'call', 'response', 'said', 'content'), e('results-append', 'tool', 'results', 'got', 'content'), e('append-history', 'round', 'messages', 'history', 'update'),
    // 执行线只接做事的组件：循环历史没人接进来，它就是起点。
    e('c6', 'history', 'next', 'call', 'enter', 'control'), e('c7', 'call', 'next', 'said', 'enter', 'control'), e('c8', 'said', 'next', 'predicate', 'enter', 'control'), e('yes', 'predicate', 'true', 'tool', 'enter', 'control'), e('no', 'predicate', 'false', 'output', 'enter', 'control'), e('c9', 'tool', 'next', 'got', 'enter', 'control'), e('repeat', 'got', 'next', 'history', 'repeat', 'control'),
  ], true);
}
/**
 * 不绕圈的接法：每叫一次模型就再摆一个 LLM Call。新添的照样加进本轮新增上下文，可是没有绕回循环历史去收，
 * 而是当“历史消息”叠进下一次的消息里。绕回去的那根线接了，这次运行没有走到。核对时要说它没有绕回去。
 */
export function fixtureUnrolledGraph() {
  const value = fixtureCanvas('call-tools'); value.nodes.find(node => node.id === 'call')!.config.maxOutputTokens = 2048;
  value.edges = value.edges.filter(edge => !['tool-output', 'compose-call'].includes(edge.id));
  value.nodes.push(n('history', 'history.loop'), n('round', 'round.context'), ...['said', 'got', 'second-said', 'second-got'].map(id => n(id, 'round.append')), n('second-compose', 'messages.build'), n('second', 'llm.call', model(true)), n('second-tool', 'tools.execute', JSON.parse(JSON.stringify(toolConfig))), n('final-compose', 'messages.build'), n('final', 'llm.call', { ...model(), maxOutputTokens: 2048 }), n('predicate', 'branch.tools'));
  value.edges.push(e('initial', 'compose', 'messages', 'history', 'initial'), e('append-history', 'round', 'messages', 'history', 'update'), e('history-call', 'history', 'messages', 'call', 'messages'),
    e('response-append', 'call', 'response', 'said', 'content'), e('results-append', 'tool', 'results', 'got', 'content'),
    e('h2', 'round', 'messages', 'second-compose', 'history'), e('u2', 'current', 'text', 'second-compose', 'currentInput'), e('a2', 'second-compose', 'messages', 'second', 'messages'), e('d2', 'definitions', 'tools', 'second', 'tools'), e('t2', 'second', 'toolRequests', 'second-tool', 'toolRequests'), e('r2', 'second', 'response', 'second-said', 'content'), e('res2', 'second-tool', 'results', 'second-got', 'content'),
    e('h3', 'round', 'messages', 'final-compose', 'history'), e('u3', 'current', 'text', 'final-compose', 'currentInput'), e('last-messages', 'final-compose', 'messages', 'final', 'messages'), e('last-output', 'final', 'text', 'output', 'text'), e('final-predicate', 'final', 'toolRequests', 'predicate', 'toolRequests'), e('repeat', 'predicate', 'true', 'history', 'repeat', 'control'), e('no', 'predicate', 'false', 'output', 'enter', 'control'));
  // 加进去的先后要自己定，所以做事的组件排成一串。
  const line = ['history', 'call', 'said', 'tool', 'got', 'second', 'second-said', 'second-tool', 'second-got', 'final', 'predicate'];
  value.edges.push(...line.slice(1).map((to, index) => e(`line-${index}`, line[index]!, 'next', to, 'enter', 'control')));
  return value;
}
export interface FixtureWireBody { messages: Message[]; tools?: unknown[] }
/** toolRepeat：一次回复把同一个网址要几遍，用来碰“一次运行的工具总次数”。
 * toolPlan：这一次回复要哪几个网址，由测试说了算；返回 null 就照默认的来（一次要一个还没要过的），返回空数组就不再要了。 */
export interface FixtureBehavior { answer?: ((body: FixtureWireBody) => string | null) | undefined; hold?: Promise<void>; pageTextCharacters?: number; toolUrl?: string; toolRepeat?: number; toolPlan?: ((body: FixtureWireBody) => string[] | null) | undefined }
function sse(text: string | null, tools: ToolRequest[] = []): WireResponse {
  return { status: 200, headers: { 'content-type': 'text/event-stream' }, body: { async *[Symbol.asyncIterator]() { yield Buffer.from(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: text, ...(tools.length ? { tool_calls: tools.map((tool, index) => ({ ...tool, index })) } : {}) }, finish_reason: tools.length ? 'tool_calls' : 'stop' }] })}\n\ndata: [DONE]\n\n`); } }, close: async () => {} };
}
const FIXTURE_URL = /https:\/\/yizhan\.example\/[a-zA-Z0-9/_-]+/g;
/** 这次请求之前，模型已经要过的网址。 */
export const fixtureAskedUrls = (body: FixtureWireBody) => body.messages.flatMap(message => message.role === 'assistant' ? (message.tool_calls ?? []).map(call => { try { return String((JSON.parse(call.function.arguments) as { url?: unknown }).url); } catch { return ''; } }) : []);
/** 假的资料卡：要过的每份转寄资料一张，答案照题库的写。 */
export const fixtureCards = (asked: readonly string[]) => FORWARDING_CHAIN.filter(material => asked.includes(material.url)).map(material => ({ title: material.name, sourceUrl: material.url, notes: 'Read the complete fixture page.', answers: Object.fromEntries(material.facts.map(fact => [fact.field, fact.answer])) }));
export function fixtureDispatcher(behavior: FixtureBehavior = {}) {
  const requests: { method: string; url: string; body?: FixtureWireBody }[] = []; let sequence = 0;
  const dispatch: Dispatcher = async request => {
    request.onSent();
    if (request.method === 'GET') {
      requests.push({ method: 'GET', url: request.url.href });
      // 转寄资料的假网页带着真的“见另一份”那一段，下一份的网址只有读了才看得到；不在题库里的 /notice/ 网址读不到。
      const chained = FORWARDING_CHAIN.find(material => material.url === request.url.href);
      if (!chained && request.url.pathname.startsWith('/notice/')) return { status: 404, headers: { 'content-type': 'text/html' }, body: { async *[Symbol.asyncIterator]() { yield Buffer.from('<html><body>Not found</body></html>'); } }, close: async () => {} };
      const html = `<html><head><title>Fixture page ${request.url.pathname}</title></head><body><article><h1>Station reference</h1>${chained?.reference ? `<p>${chained.reference}</p>` : ''}<p>${'Official static fixture body with complete source facts. '.repeat(Math.ceil((behavior.pageTextCharacters ?? 1200) / 54))}</p><pre>17 // 3 = 5\n17 % 3 = 2\nNone True False</pre></article></body></html>`;
      return { status: 200, headers: { 'content-type': 'text/html' }, body: { async *[Symbol.asyncIterator]() { yield Buffer.from(html); } }, close: async () => {} };
    }
    const body: FixtureWireBody = JSON.parse(request.body!); requests.push({ method: 'POST', url: request.url.href, body });
    if (behavior.hold) await behavior.hold;
    const override = behavior.answer?.(body); if (override !== undefined && override !== null) return sse(override);
    const allUser = body.messages.filter(message => message.role === 'user').map(message => message.content).join('\n');
    const asked = fixtureAskedUrls(body);
    if (body.tools?.length) {
      // 信里的网址，加上取回的资料里写着的网址：一次要一个还没要过的。
      const returned = body.messages.filter(message => message.role === 'tool').map(message => message.content).join('\n');
      const known = [...new Set([...(allUser.match(FIXTURE_URL) ?? []), ...(returned.match(FIXTURE_URL) ?? [])])];
      const pending = (behavior.toolUrl ? [behavior.toolUrl] : known).filter(url => !asked.includes(url));
      const wanted = behavior.toolPlan?.(body) ?? (behavior.toolRepeat && pending.length ? Array.from({ length: behavior.toolRepeat }, () => pending[0]!) : pending.slice(0, 1));
      if (wanted.length) return sse(null, wanted.map(url => ({ id: `fixture-tool-${++sequence}`, type: 'function', function: { name: 'read_webpage', arguments: JSON.stringify({ url }) } })));
    }
    if (allUser.includes('"cards"')) return sse(JSON.stringify({ cards: fixtureCards(asked) }));
    if (allUser.includes('登记单格式') || allUser.includes('规定格式')) return sse(JSON.stringify({ destination: allUser.includes('山脚村') ? '寄往山脚村' : '寄往码头镇', timesPerWeek: allUser.includes('每周 5') ? 5 : allUser.includes('每周 4') ? 4 : 3, lettersPerTime: allUser.includes('每次 1 封') ? 1 : allUser.includes('每次 3 封') ? 3 : 2, reminders: ['写清收信人', '不要超重', '五点前交信'] }));
    return sse('Fixture complete answer.');
  };
  return { requests, dispatch, counts: () => ({ model: requests.filter(r => r.method === 'POST').length, tool: requests.filter(r => r.method === 'GET').length }) };
}
export async function fixtureCanvasService(options: { databaseName?: string; store?: Partial<CanvasStoreOptions>; behavior?: FixtureBehavior } = {}) {
  const databaseName = options.databaseName ?? `canvas-fixture-${crypto.randomUUID()}`;
  const storeOptions: CanvasStoreOptions = { databaseName, workspaceId: FIXTURE_WORKSPACE, origin: 'test', claim: async () => true, ...options.store };
  const store = await CanvasStore.open(storeOptions), vault = createCredentialVault();
  const wire = fixtureDispatcher(options.behavior), host = createTestIntegrations(vault.transport, { dispatch: wire.dispatch });
  const sessionId = crypto.randomUUID();
  const bound = vault.service.bind({ sessionId, bindingId: 'model', endpoint: fixtureModel.endpoint, secret: 'dummy-fixture-model-secret', expiresAt: new Date(Date.now() + 3600000).toISOString() });
  if (!bound.ok) throw Error('fixture binding');
  const bindingGeneration = bound.value.generation;
  const service = new CanvasService({ store, host, vault });
  function request(levelId: string, target: CanvasTarget, value = fixtureCanvas(levelId)): CanvasStartRequest { return { canvasVersion: '2.0.0', workspaceId: FIXTURE_WORKSPACE, levelId, graph: value, editorState: structuredClone(fixtureEditor), target, maxModelCalls: 4, requestId: crypto.randomUUID(), bindingRefs: value.bindings.map(binding => ({ bindingId: binding.bindingId, generation: binding.kind === 'model' ? bindingGeneration : null })) }; }
  async function run(body: CanvasStartRequest) { const checked = await service.compile(sessionId, body); if (!checked.ok) throw Error(`${body.levelId} ${JSON.stringify(body.target)}: ${JSON.stringify(checked.diagnostics)}`); const start = await service.start(sessionId, body); await service.drain(); return service.getRun(sessionId, body.workspaceId, start.handle.runId); }
  async function evaluate(runId: string, editorState = fixtureEditor) { const value = await service.getRun(sessionId, FIXTURE_WORKSPACE, runId); return service.evaluate(sessionId, runId, { canvasVersion: '2.0.0', workspaceId: FIXTURE_WORKSPACE, methodHash: value.method.methodHash, input: value.input, requestId: crypto.randomUUID(), editorState }); }
  return { databaseName, storeOptions, store, service, host, vault, sessionId, request, run, evaluate, ...wire, async close() { await service.close(); vault.disposeSession(sessionId); }, async remove() { await new Promise<void>((resolve, reject) => { const request = indexedDB.deleteDatabase(databaseName); request.onsuccess = () => resolve(); request.onerror = () => reject(request.error); }); } };
}
type CanvasFixture = Awaited<ReturnType<typeof fixtureCanvasService>>;
export async function unlockFixturePrerequisites(h: CanvasFixture, levelId: string): Promise<void> {
  const index = CANVAS_LEVEL_IDS.findIndex(id => id === levelId);
  if (index <= 0) return;
  const previous = CANVAS_LEVEL_IDS[index - 1]!;
  if (await h.store.lastPassed(previous)) return;
  await teachFixtureCanvas(h, previous);
  for (const task of getCanvasTaskSet(previous)!.cases) { const run = await h.run(h.request(previous, { kind: 'case', taskSetVersion: CANVAS_TASKSET_VERSION, caseId: task.caseId })); const result = await h.evaluate(run.runId); if (result.judgment.outcome !== 'success') throw Error(JSON.stringify(result.judgment)); }
}
export async function teachFixtureCanvas(h: CanvasFixture, levelId: string): Promise<void> {
  await unlockFixturePrerequisites(h, levelId);
  const history: Message[] = [];
  const progress = await h.service.teachingProgress(levelId);
  // 第四关不先练习也能做正式题，但两轮练习还是一轮一轮解锁：要用练习的测试照样把两轮走完。
  if (progress.readyForCases && (levelId !== 'build-loop' || progress.completedRounds >= progress.totalRounds)) return;
  for (let round = 1; round <= getCanvasTaskSet(levelId)!.teachingRounds; round++) {
    const prompt = levelId === 'compose-messages' ? COMPOSE_INPUTS[round - 1]! : levelId === 'build-loop' ? BUILD_LOOP_PROMPTS[round as 1 | 2] : levelId === 'call-tools' ? TOOL_LETTERS.mailing.text : String(getCanvasTaskSet(levelId)!.cases[0]!.input.task.currentInput);
    const request = h.request(levelId, { kind: 'teaching', round, currentInput: prompt, history: levelId === 'compose-messages' ? structuredClone(history) : [] });
    const run = await h.run(request), result = await h.evaluate(run.runId);
    if (result.judgment.outcome !== 'success' || !result.judgment.teachingPassed || result.judgment.levelCompleted) throw Error(JSON.stringify(result.judgment));
    if (levelId === 'compose-messages') history.push({ role: 'user', content: prompt }, { role: 'assistant', content: String(run.report?.outputs.result) });
  }
}
