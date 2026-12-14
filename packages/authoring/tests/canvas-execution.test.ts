import { describe, expect, it } from 'vitest';
import type { CanvasEdge, CanvasGraph, CanvasNode, FixedInput, JsonObject, ModelRequest, ModelResponse, PreparedRun } from '@agent-learning/contracts';
import { CanvasDraftSchema, ExecutionEvidenceSchema, JsonObjectSchema } from '@agent-learning/contracts';
import { createCapabilityRegistry, canvasConnectionError, connectCanvasEdge } from '../../capabilities/src';
import { createRuntimeService } from '../../runtime/src';
import { dependencies, modelResponse, record } from '../../runtime/tests/fixtures';
import { fixtureRules, modelConfig, solution, toolExecuteConfig, toolModelConfig } from '../fixtures';
import { canvasExplorationLimits, canvasInputDigest, compile, compileCanvasForExecution, createMethodRevision, createProjectionHelpers } from '../src';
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
  const value = graph([node('user', 'input.current'), node('compose', 'messages.build'), node('defs', 'tools.define', { tools: toolModelConfig.tools! }), node('history', 'history.loop'), node('call', 'llm.call', { ...toolModelConfig, tools: [] }), node('branch', 'branch.tools'), node('tool', 'tools.execute', toolExecuteConfig), node('append', 'messages.appendToolResults'), node('out', 'output')], [
    edge('u-c', 'user', 'text', 'compose', 'currentInput'), edge('c-h', 'compose', 'messages', 'history', 'initial'), edge('h-c', 'history', 'messages', 'call', 'messages'), edge('d-c', 'defs', 'tools', 'call', 'tools'), edge('c-b', 'call', 'toolRequests', 'branch', 'toolRequests'), edge('c-t', 'call', 'toolRequests', 'tool', 'toolRequests'), edge('h-a', 'history', 'messages', 'append', 'messages'), edge('c-a', 'call', 'response', 'append', 'response'), edge('t-a', 'tool', 'results', 'append', 'results'), edge('a-h', 'append', 'messages', 'history', 'update'), edge('c-o', 'call', 'text', 'out', 'text'),
    edge('start', 'user', 'next', 'compose', 'enter', 'control'), edge('define', 'compose', 'next', 'defs', 'enter', 'control'), edge('initialize', 'defs', 'next', 'history', 'enter', 'control'), edge('invoke', 'history', 'next', 'call', 'enter', 'control'), edge('judge', 'call', 'next', 'branch', 'enter', 'control'), edge('yes', 'branch', 'true', 'tool', 'enter', 'control'), edge('no', 'branch', 'false', 'out', 'enter', 'control'), edge('return', 'tool', 'next', 'append', 'enter', 'control'), edge('repeat', 'append', 'next', 'history', 'repeat', 'control')
  ], 'user');
  return value;
}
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
    expect(result.compiled.sourceMap.edges.find(edge => edge.userEdgeId === 'repeat')).toMatchObject({ runtimeTo: 'history/update' });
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
  it('distinguishes source-valid requests from incorrect history return wiring', async () => {
    const value = loopGraph();
    value.nodes.push(node('past', 'input.history'));
    value.edges = value.edges.filter(edge => edge.id !== 'h-a');
    value.edges.push(edge('wrong-history', 'past', 'messages', 'append', 'messages'));
    // The history source is visibly executed before loop initialization.
    value.edges = value.edges.filter(edge => edge.id !== 'initialize');
    value.edges.push(edge('past-enter', 'defs', 'next', 'past', 'enter', 'control'), edge('initialize', 'past', 'next', 'history', 'enter', 'control'));
    const result = await runGraph(value, (_request, index) => ({ ...modelResponse(`m${index}`), finishReason: 'tool_calls', message: { role: 'assistant', content: null, tool_calls: [{ id: 'r1', type: 'function', function: { name: 'read_webpage', arguments: '{"url":"https://example.com/"}' } }] } }));
    expect(result.report.diagnostics.map(item => item.code)).toContain('TOOL_GROUP_HISTORY');
    expect(result.requests).toHaveLength(1);
    expect(result.evidence.controlEdges.some(edge => edge.backEdge)).toBe(false);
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
