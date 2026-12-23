import { describe, expect, it } from 'vitest';
import type { CanvasEdge, CanvasGraph, CanvasNode, FixedInput, JsonObject, ModelRequest, ModelResponse, PreparedRun } from '@agent-learning/contracts';
import { CanvasDraftSchema, ExecutionEvidenceSchema, JsonObjectSchema } from '@agent-learning/contracts';
import { createCapabilityRegistry, canvasConnectionError, connectCanvasEdge, dropStaleControl } from '../../capabilities/src';
import { createRuntimeService } from '../../runtime/src';
import { dependencies, modelResponse, record } from '../../runtime/tests/fixtures';
import { fixtureRules, modelConfig, solution, toolExecuteConfig, toolModelConfig } from '../fixtures';
import { arrangeDataComponents, canvasExplorationLimits, canvasInputDigest, compile, compileCanvasForExecution, createMethodRevision, createProjectionHelpers } from '../src';
import ts from 'typescript';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

let witness = 0;
function capture(name: string, value: unknown): void {
  if (!process.env.CANVAS_EVIDENCE_DIR) return;
  const directory = resolve(process.env.CANVAS_EVIDENCE_DIR);
  mkdirSync(directory, { recursive: true });
  writeFileSync(resolve(directory, `${name}.json`), `${JSON.stringify(value, null, 2)}\n`);
}

const registry = createCapabilityRegistry();
const limits = canvasExplorationLimits(fixtureRules().limits);
const rules = { ...fixtureRules(), limits, availableCapabilities: [...registry.listDefinitions().map(item => ({ id: item.id, version: item.version })), { id: 'history.loop', version: '2.0.0' }, { id: 'output', version: '2.0.0' }] };
const input: FixedInput = { inputVersion: '1.0.0', task: { currentInput: 'new question', history: [{ role: 'user', content: 'old question' }, { role: 'assistant', content: 'old answer' }] }, messages: [], conversationRevisionId: null, conversationGeneration: null };
const bindingDescriptions = [{ bindingId: 'model', capabilities: { streaming: 'known', toolCalls: 'known', jsonOutput: 'known' }, diagnostics: [] }] satisfies Parameters<typeof compileCanvasForExecution>[3]['bindingDescriptions'];
const node = (id: string, kind: string, config: JsonObject = {}): CanvasNode => ({ id, kind, config, version: '2.0.0' });
const edge = (id: string, from: string, out: string, to: string, port: string, kind: CanvasEdge['kind'] = 'data'): CanvasEdge => ({ id, kind, from: { nodeId: from, port: out }, to: { nodeId: to, port } });
function graph(nodes: CanvasNode[], edges: CanvasEdge[], entryNodeId: string | null = null): CanvasGraph { return { version: '2.0.0', nodes, edges, entryNodeId, bindings: solution({ nodes: [], edges: [], entryNodeId: '' }, true).bindings }; }
const compileGraph = (value: CanvasGraph) => compileCanvasForExecution(value, rules, registry, { fixedInput: input, bindingDescriptions });
function chainGraph(): CanvasGraph { return graph([node('user', 'input.current'), node('a', 'llm.call', modelConfig), node('b', 'llm.call', modelConfig), node('out', 'output')], [edge('ua', 'user', 'text', 'a', 'text'), edge('ab', 'a', 'text', 'b', 'text'), edge('bo', 'b', 'text', 'out', 'text')]); }
function loopGraph(): CanvasGraph {
  const value = graph([node('user', 'input.current'), node('compose', 'messages.build'), node('defs', 'tools.define', { tools: toolModelConfig.tools! }), node('history', 'history.loop'), node('call', 'llm.call', { ...toolModelConfig, tools: [] }), node('branch', 'branch.tools'), node('tool', 'tools.execute', toolExecuteConfig), node('said', 'round.append'), node('got', 'round.append'), node('round', 'round.context'), node('out', 'output')], [
    edge('u-c', 'user', 'text', 'compose', 'currentInput'), edge('c-h', 'compose', 'messages', 'history', 'initial'), edge('h-c', 'history', 'messages', 'call', 'messages'), edge('d-c', 'defs', 'tools', 'call', 'tools'), edge('c-b', 'call', 'toolRequests', 'branch', 'toolRequests'), edge('c-t', 'call', 'toolRequests', 'tool', 'toolRequests'), edge('c-a', 'call', 'response', 'said', 'content'), edge('t-a', 'tool', 'results', 'got', 'content'), edge('a-h', 'round', 'messages', 'history', 'update'), edge('c-o', 'call', 'text', 'out', 'text'),
    // Only acting components take control edges; the data-only ones are made right before whoever uses them.
    edge('invoke', 'history', 'next', 'call', 'enter', 'control'), edge('add-said', 'call', 'next', 'said', 'enter', 'control'), edge('judge', 'said', 'next', 'branch', 'enter', 'control'), edge('yes', 'branch', 'true', 'tool', 'enter', 'control'), edge('no', 'branch', 'false', 'out', 'enter', 'control'), edge('add-got', 'tool', 'next', 'got', 'enter', 'control'), edge('repeat', 'got', 'next', 'history', 'repeat', 'control')
  ]);
  return value;
}
const asks = (index: number): ModelResponse => ({ ...modelResponse(`m${index}`), finishReason: 'tool_calls', message: { role: 'assistant', content: null, tool_calls: [{ id: `request-${index}`, type: 'function', function: { name: 'read_webpage', arguments: '{"url":"https://example.com/"}' } }] } });
async function runGraph(value: CanvasGraph, respond: (request: ModelRequest, index: number) => ModelResponse = (_request, index) => ({ ...modelResponse(`m${index}`), message: { role: 'assistant', content: `answer-${index}` } }), projected = false) {
  const compiled = compileGraph(value);
  expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
  if (!compiled.ok) throw new Error('compile');
  const runtime = createRuntimeService({ eventBufferBytes: 1024, largeContentBytes: 100 });
  const requests: ModelRequest[] = [];
  let caps = registry;
  if (projected) {
    const code = ts.transpile(compiled.code, { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.CommonJS });
    const exports: Record<string, unknown> = {};
    new Function('exports', code)(exports);
    const helpers = createProjectionHelpers(registry);
    const projectedCapabilities = Reflect.get(exports, 'projectedCapabilities');
    if (typeof projectedCapabilities !== 'function') throw new Error('Missing generated capability factory');
    caps = projectedCapabilities(helpers);
  }
  const prepared: PreparedRun = { preparedRunId: 'canvas-prepared', program: compiled.program, bindings: value.bindings, input, limits, environmentId: 'test', evidenceOrigin: 'test' };
  const deps = dependencies({}, { capabilities: caps, model: { origin: 'test', describeBinding: () => bindingDescriptions[0]!, callModel: async (_binding, request, ctx) => { requests.push(structuredClone(request)); const response = respond(request, requests.length); record(ctx, response.callId, 'completed'); return response; } }, tools: { origin: 'test', invokeTool: async (_binding, invocation, ctx) => { record(ctx, `t-${invocation.request.id}`, 'completed', 'tool'); return { status: 'success', tool_call_id: invocation.request.id, callId: `t-${invocation.request.id}`, value: { text: 'complete body', url: 'https://example.com/' } }; } } });
  const started = runtime.start(prepared, deps);
  expect(started.ok, !started.ok ? JSON.stringify(started.diagnostics) : undefined).toBe(true);
  if (!started.ok) throw new Error('start');
  const report = await runtime.wait(started.value.runId);
  const evidence = runtime.getExecutionEvidence(report.runId)!;
  expect(ExecutionEvidenceSchema.safeParse(evidence).success).toBe(true);
  capture(`execution-${++witness}`, { graph: value, sourceMap: compiled.sourceMap, projected, requests, report, evidence });
  return { compiled, runtime, requests, report, evidence };
}

describe('free canvas executes learner wiring', () => {
  it.each([false, true])('executes duplicate LLMs with identical config, including code projection=%s', async projected => {
    const result = await runGraph(chainGraph(), undefined, projected);
    expect(result.report.status).toBe('completed');
    expect(result.requests.map(request => request.messages)).toEqual([[{ role: 'user', content: 'new question' }], [{ role: 'user', content: 'answer-1' }]]);
    expect(result.report.outputs).toEqual({ result: 'answer-2' });
    expect(result.evidence.controlEdges.some(edge => edge.backEdge)).toBe(false);
    const rewired = chainGraph(); rewired.edges[1] = edge('ub', 'user', 'text', 'b', 'text');
    const changed = await runGraph(rewired);
    expect(changed.requests).toHaveLength(1); // disconnected LLM a is decoration, not proof
    expect(changed.requests[0]!.messages[0]!.content).toBe('new question');
  });
  it('validates type/direction and atomically reconnects a single input', () => {
    const value = chainGraph();
    expect(canvasConnectionError(value, edge('bad', 'a', 'text', 'b', 'messages'))).toBe('PORT_TYPE');
    expect(canvasConnectionError(value, edge('bad', 'a', 'messages', 'b', 'text'))).toBe('PORT_DIRECTION');
    const next = connectCanvasEdge(value, edge('ub', 'user', 'text', 'b', 'text'));
    expect(next.edges.some(item => item.id === 'ab')).toBe(false);
    expect(value.edges.some(item => item.id === 'ab')).toBe(true);
    value.nodes.push(node('past', 'input.history'));
    const exclusive = connectCanvasEdge(value, edge('messages', 'past', 'messages', 'a', 'messages'));
    expect(compileGraph(exclusive).diagnostics.map(item => item.code)).toContain('LLM_INPUT_EXCLUSIVE');
  });
  it('assembles real system/history/current in order and does not supply a disconnected history', async () => {
    const value = graph([node('user', 'input.current'), node('past', 'input.history'), node('system', 'system.prompt', { text: 'be helpful' }), node('compose', 'messages.build'), node('call', 'llm.call', modelConfig), node('out', 'output')], [edge('uc', 'user', 'text', 'compose', 'currentInput'), edge('hc', 'past', 'messages', 'compose', 'history'), edge('sc', 'system', 'text', 'compose', 'system'), edge('cc', 'compose', 'messages', 'call', 'messages'), edge('co', 'call', 'text', 'out', 'text')]);
    const result = await runGraph(value);
    expect(result.requests[0]!.messages).toEqual([{ role: 'system', content: 'be helpful' }, ...input.task.history as unknown[], { role: 'user', content: 'new question' }]);
    expect(result.compiled.sourceMap.dataEdges.find(edge => edge.userEdgeId === 'hc')).toMatchObject({ consumerNodeId: 'compose', consumerPort: 'history' });
    expect(result.evidence.activations.find(item => item.nodeId === 'compose')!.sources.history!.producerActivationId).toBeTruthy();
    value.edges = value.edges.filter(edge => edge.id !== 'hc');
    expect((await runGraph(value)).requests[0]!.messages).toHaveLength(2);
    value.edges = value.edges.filter(edge => edge.id !== 'uc');
    expect(compileGraph(value).diagnostics.map(item => item.code)).toContain('MISSING_INPUT');
  });
  it.each([false, true])('executes visible branch/tool/history/user back edge until no-tool exit; projection=%s', async projected => {
    const result = await runGraph(loopGraph(), (_request, index) => index < 3 ? { ...modelResponse(`m${index}`), finishReason: 'tool_calls', message: { role: 'assistant', content: null, tool_calls: [{ id: `request-${index}`, type: 'function', function: { name: 'read_webpage', arguments: '{"url":"https://example.com/"}' } }] } } : { ...modelResponse(`m${index}`), message: { role: 'assistant', content: 'done' } }, projected);
    expect(result.report.status, JSON.stringify(result.report.diagnostics)).toBe('completed');
    expect(result.report.outputs).toEqual({ result: 'done' });
    expect(result.requests).toHaveLength(3);
    expect(result.requests[2]!.messages.map(message => message.role)).toEqual(['user', 'assistant', 'tool', 'assistant', 'tool']);
    expect(result.requests[2]!.messages[2]).toMatchObject({ tool_call_id: 'request-1' });
    expect(result.evidence.toolCalls.map(call => call.invocation.request.id)).toEqual(['request-1', 'request-2']);
    expect(result.evidence.controlEdges.filter(edge => edge.backEdge)).toHaveLength(2);
    expect(result.evidence.controlEdges.at(-1)).toMatchObject({ from: 'branch', exit: 'false', to: 'out' });
    expect(result.compiled.sourceMap.edges.find(edge => edge.userEdgeId === 'repeat')).toMatchObject({ runtimeTo: 'round' }); // what this turn added is read right before the update
    expect(result.runtime.observe(result.report.runId, 0)!.gap).not.toBeNull(); // full evidence survives display retention
  });
  it('rejects malformed loops and stops an actual runaway back edge at exploration budget', async () => {
    const value = loopGraph();
    value.edges = value.edges.filter(edge => edge.id !== 'c-h');
    expect(compileGraph(value).diagnostics.map(item => item.code)).toContain('MISSING_INPUT');
    const forever = await runGraph(loopGraph(), (_request, index) => ({ ...modelResponse(`m${index}`), finishReason: 'tool_calls', message: { role: 'assistant', content: null, tool_calls: [{ id: `req-${index}`, type: 'function', function: { name: 'read_webpage', arguments: '{"url":"https://example.com/"}' } }] } }));
    expect(forever.report.status).toBe('failed');
    expect(forever.report.diagnostics.map(item => item.code)).toContain('MODEL_CALL_LIMIT');
    expect(forever.evidence.controlEdges.filter(edge => edge.backEdge)).toHaveLength(4);
  });
  it('cannot turn a fabricated response/call ID into a real tool invocation', async () => {
    const forged: ModelResponse = { ...modelResponse('forged'), finishReason: 'tool_calls', message: { role: 'assistant', content: null, tool_calls: [{ id: 'invented-id', type: 'function', function: { name: 'read_webpage', arguments: '{"url":"https://example.com/"}' } }] } };
    const spec = solution({ entryNodeId: 'tool', nodes: [{ id: 'tool', kind: 'tools.execute', version: '2.0.0', config: toolExecuteConfig, inputs: { toolRequests: { kind: 'constant', value: JsonObjectSchema.parse(forged) } } }, { id: 'out', kind: 'finish', version: '1.0.0', config: {}, inputs: { value: { kind: 'output', nodeId: 'tool', port: 'results' } } }], edges: [{ from: 'tool', exit: 'next', to: 'out' }] }, true);
    const compiled = compile(spec, rules, registry, { fixedInput: input, bindingDescriptions });
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;
    let toolCalls = 0;
    const runtime = createRuntimeService();
    const started = runtime.start({ preparedRunId: 'forgery-test', program: compiled.program, bindings: spec.bindings, input, limits, environmentId: 'test', evidenceOrigin: 'test' }, dependencies({}, { capabilities: registry, tools: { origin: 'test', invokeTool: async () => { toolCalls++; throw new Error('forgery escaped'); } } }));
    if (!started.ok) throw new Error('start');
    const report = await runtime.wait(started.value.runId);
    expect(report.status).toBe('interrupted');
    expect(report.diagnostics.map(item => item.code)).toContain('TOOL_BATCH_RESPONSE');
    expect(toolCalls).toBe(0);
    capture('rejected-forgery', { response: forged, report, evidence: runtime.getExecutionEvidence(report.runId), toolCalls });
  });
  it('refuses to join results to a reply that never asked for them', async () => {
    const value = loopGraph();
    value.nodes.push(node('other', 'llm.call', modelConfig));
    value.edges = value.edges.filter(edge => edge.id !== 'c-a');
    value.edges.push(edge('u-other', 'user', 'text', 'other', 'text'), edge('wrong-response', 'other', 'response', 'said', 'content'), edge('first', 'other', 'next', 'history', 'enter', 'control'));
    const result = await runGraph(value, (_request, index) => index === 1 ? { ...modelResponse('m1'), message: { role: 'assistant', content: 'hello' } } : asks(index));
    expect(result.report.diagnostics.map(item => item.code)).toContain('ROUND_ORDER');
    expect(result.requests).toHaveLength(2);
    expect(result.evidence.controlEdges.some(edge => edge.backEdge)).toBe(false);
  });
  it('hands over only what this turn added, and loop history keeps every earlier message in front', async () => {
    const result = await runGraph(loopGraph(), (_request, index) => index < 4 ? asks(index) : { ...modelResponse(`m${index}`), message: { role: 'assistant', content: 'done' } });
    expect(result.report.status, JSON.stringify(result.report.diagnostics)).toBe('completed');
    const added = result.evidence.activations.filter(item => item.nodeId === 'round').map(item => item.outputs!.messages as { role: string; tool_calls?: { id: string }[]; tool_call_id?: string }[]);
    expect(added.map(list => list.map(message => message.role))).toEqual([1, 2, 3].map(() => ['assistant', 'tool']));
    expect(added.map(list => [list[0]!.tool_calls![0]!.id, list[1]!.tool_call_id])).toEqual([1, 2, 3].map(index => [`request-${index}`, `request-${index}`]));
    const seen = result.requests.map(request => request.messages);
    expect(seen[0]).toEqual([{ role: 'user', content: 'new question' }]);
    // 每一圈看到的，都是上一圈那一叠，后面正好接上这一圈新增的几条。
    for (let turn = 1; turn < seen.length; turn++) expect(seen[turn]).toEqual([...seen[turn - 1]!, ...added[turn - 1]!]);
  });
  it('cannot append to loop history that was never stored', () => {
    const constant = { kind: 'constant' as const, value: [{ role: 'user', content: 'x' }] };
    const flow = (first: 'set' | 'append' | 'delete', value = true) => solution({ entryNodeId: 'first', nodes: [
      { id: 'first', kind: 'state.write', version: '1.0.0', config: { key: 'history', operation: first }, inputs: first === 'delete' ? {} : { value: constant } },
      { id: 'more', kind: 'state.write', version: '1.0.0', config: { key: 'history', operation: 'append' }, inputs: value ? { value: constant } : {} },
      { id: 'out', kind: 'finish', version: '1.0.0', config: {}, inputs: { value: { kind: 'state', key: 'history' } } }
    ], edges: [{ from: 'first', exit: 'next', to: 'more' }, { from: 'more', exit: 'next', to: 'out' }] }, true);
    const codes = (spec: ReturnType<typeof flow>) => { const result = compile(spec, rules, registry, { fixedInput: input, bindingDescriptions }); return result.ok ? [] : result.diagnostics.map(item => item.code); };
    expect(codes(flow('set'))).toEqual([]);
    expect(codes(flow('append'))).toContain('STATE_NOT_AVAILABLE');
    expect(codes(flow('delete'))).toContain('STATE_NOT_AVAILABLE');
    expect(codes(flow('set', false))).toContain('MISSING_INPUT');
  });
  it('hashes semantic method separately from preset input and stable editor metadata', async () => {
    const value = chainGraph();
    const revision = await createMethodRevision('connect-model', value, [], {}, limits);
    const restored = structuredClone(value); restored.nodes.reverse(); restored.edges.reverse();
    expect((await createMethodRevision('connect-model', restored, [], {}, limits)).methodHash).toBe(revision.methodHash);
    const moved = CanvasDraftSchema.parse({ version: '2.0.0', workspaceId: 'w', levelId: 'connect-model', graph: value, editorState: { version: '2.0.0', positions: { a: { x: 999, y: 42 } }, viewport: { x: 0, y: 0, zoom: 1 }, edgeCurves: {}, selectedNodeIds: [], selectedEdgeIds: [], displayNames: {} }, teachingInput: input, revision: 1, updatedAt: new Date().toISOString() });
    moved.teachingInput.task.currentInput = 'another preset';
    expect((await createMethodRevision(moved.levelId, moved.graph, [], {}, limits)).methodHash).toBe(revision.methodHash);
    expect(await canvasInputDigest(moved.teachingInput)).not.toBe(await canvasInputDigest(input));
    moved.graph.nodes.find(node => node.id === 'b')!.config.maxOutputTokens = 256;
    expect((await createMethodRevision(moved.levelId, moved.graph, [], {}, limits)).methodHash).not.toBe(revision.methodHash);
    const modelChanged = structuredClone(value); const binding = modelChanged.bindings.find(binding => binding.kind === 'model')!;
    if (binding.kind === 'model') binding.model = 'another-model';
    expect((await createMethodRevision('connect-model', modelChanged, [], {}, limits)).methodHash).not.toBe(revision.methodHash);
    const topologyChanged = connectCanvasEdge(value, edge('rewire', 'user', 'text', 'b', 'text'));
    expect((await createMethodRevision('connect-model', topologyChanged, [], {}, limits)).methodHash).not.toBe(revision.methodHash);
    const loop = loopGraph();
    const originalLoop = await createMethodRevision('build-loop', loop, [], {}, limits);
    const defs = loop.nodes.find(node => node.kind === 'tools.define')!;
    defs.config.tools = [{ type: 'function', function: { name: 'read_webpage', description: 'changed usage', parameters: { type: 'object', required: ['url', 'extra'] } } }];
    expect((await createMethodRevision('build-loop', loop, [], {}, limits)).methodHash).not.toBe(originalLoop.methodHash);
    expect(() => canvasExplorationLimits(limits, 1)).toThrow();
    capture('method-hashes', { graph: value, original: revision.methodHash, restored: (await createMethodRevision('connect-model', restored, [], {}, limits)).methodHash, modelChanged: (await createMethodRevision('connect-model', modelChanged, [], {}, limits)).methodHash, topologyChanged: (await createMethodRevision('connect-model', topologyChanged, [], {}, limits)).methodHash, input: await canvasInputDigest(input), otherInput: await canvasInputDigest(moved.teachingInput), originalLoop: originalLoop.methodHash, toolSchemaAndPurposeChanged: (await createMethodRevision('build-loop', loop, [], {}, limits)).methodHash });
  });
});

describe('data-only components and the automatic start', () => {
  it('makes data-only components right before the acting component that uses them, inside the loop each round', () => {
    const compiled = compileGraph(loopGraph());
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok) return;
    const flow = compiled.solution.agents[0]!.flow, next = (id: string, exit = 'next') => flow.edges.find(item => item.from === id && item.exit === exit)?.to;
    // The loop history is the start; what its initial messages need is made first.
    expect(flow.entryNodeId).toBe('user');
    expect([next('user'), next('compose')]).toEqual(['compose', 'history/init']);
    // Tool definitions are re-made in front of the model call; what this turn added is read in front of the update.
    expect([next('history'), next('defs')]).toEqual(['defs', 'call']);
    expect([next('tool'), next('got'), next('round')]).toEqual(['got', 'round', 'history/update']);
    expect(compiled.sourceMap.edges.find(item => item.userEdgeId === 'invoke')).toMatchObject({ runtimeTo: 'defs' });
    expect(compiled.sourceMap.edges.find(item => item.userEdgeId === 'repeat')).toMatchObject({ runtimeTo: 'round' });
  });
  it('names one start, or says which two components nobody reaches, or that the line is a circle', () => {
    const two = loopGraph(); two.edges = two.edges.filter(item => item.id !== 'no');
    const multiple = compileGraph(two);
    expect(multiple.diagnostics.map(item => [item.code, item.nodeId, item.path.at(-1)])).toContainEqual(['CANVAS_ENTRY_MULTIPLE', 'history', 'out']);
    const circle = loopGraph(); circle.edges.push(edge('back', 'out', 'enter', 'history', 'enter', 'control'));
    circle.edges = circle.edges.filter(item => item.id !== 'back');
    circle.edges.push(edge('closing', 'got', 'next', 'history', 'enter', 'control'));
    circle.edges = circle.edges.filter(item => item.id !== 'repeat');
    expect(compileGraph(circle).diagnostics.map(item => item.code)).toContain('CANVAS_ENTRY_CYCLE');
    expect(compileGraph(graph(loopGraph().nodes, loopGraph().edges.filter(item => item.kind === 'data'))).diagnostics.map(item => item.code)).toEqual(['EXPLICIT_CONTROL_REQUIRED']);
  });
  it('makes a second copy when two acting components use the same data-only component, and skips unused ones', async () => {
    const value = graph([node('user', 'input.current'), node('system', 'system.prompt', { text: 'be brief' }), node('first', 'messages.build'), node('a', 'llm.call', modelConfig), node('b', 'llm.call', modelConfig), node('spare', 'system.prompt', { text: 'never used' }), node('out', 'output')], [
      edge('u-f', 'user', 'text', 'first', 'currentInput'), edge('s-f', 'system', 'text', 'first', 'system'), edge('f-a', 'first', 'messages', 'a', 'messages'), edge('f-b', 'first', 'messages', 'b', 'messages'), edge('b-o', 'b', 'text', 'out', 'text'),
      edge('ab', 'a', 'next', 'b', 'enter', 'control'), edge('bo', 'b', 'next', 'out', 'enter', 'control')
    ]);
    const result = await runGraph(value);
    const ids = result.compiled.solution.agents[0]!.flow.nodes.map(item => item.id);
    expect(ids).toEqual(expect.arrayContaining(['first:a', 'first:b', 'user:a', 'user:b', 'system:a', 'system:b']));
    expect(ids).not.toContain('spare');
    expect(result.requests).toHaveLength(2);
    expect(result.compiled.sourceMap.nodes.filter(item => item.userNodeId === 'first').map(item => item.runtimeNodeId).sort()).toEqual(['first:a', 'first:b']);
    expect(result.compiled.sourceMap.dataEdges.filter(item => item.userEdgeId === 'u-f').map(item => [item.producerNodeId, item.consumerNodeId])).toEqual([['user:a', 'first:a'], ['user:b', 'first:b']]);
  });
  it('reports a cycle among data-only components and leaves already wired session flows alone', () => {
    const flow = { entryNodeId: 'call', nodes: [
      { id: 'x', kind: 'messages.build', version: '2.0.0', config: {}, inputs: { currentInput: { kind: 'output' as const, nodeId: 'y', port: 'messages' } } },
      { id: 'y', kind: 'messages.build', version: '2.0.0', config: {}, inputs: { currentInput: { kind: 'output' as const, nodeId: 'x', port: 'messages' } } },
      { id: 'call', kind: 'llm.call', version: '2.0.0', config: {}, inputs: { messages: { kind: 'output' as const, nodeId: 'x', port: 'messages' } } }
    ], edges: [] };
    expect(arrangeDataComponents(flow, item => item.kind === 'messages.build').diagnostics.map(item => item.code)).toEqual(['DATA_CYCLE', 'DATA_CYCLE']);
    const wired = { ...flow, entryNodeId: 'x', edges: [{ from: 'x', exit: 'next', to: 'y' }, { from: 'y', exit: 'next', to: 'call' }] };
    expect(arrangeDataComponents(wired, item => item.kind === 'messages.build').flow).toBe(wired);
  });
  it('opens an old canvas by dropping control lines on data-only components and the old start marker', () => {
    const old = loopGraph();
    old.entryNodeId = 'user';
    old.edges.push(edge('start', 'user', 'next', 'compose', 'enter', 'control'), edge('initialize', 'compose', 'next', 'history', 'enter', 'control'));
    const opened = dropStaleControl(old);
    expect(opened.entryNodeId).toBeNull();
    expect(opened.edges.map(item => item.id)).toEqual(loopGraph().edges.map(item => item.id));
    expect(dropStaleControl(loopGraph())).toEqual(loopGraph());
  });
});
