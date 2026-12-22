import { describe, expect, it, vi } from 'vitest';
import ts from 'typescript';
import { JsonObjectSchema, measureContextCodePoints, PreparedRunSchema, projectToolResult, type Diagnostic, type LimitSpec, type ModelRequest, type ModelResponse, type SolutionSpec, type ToolRequest, type ToolResult } from '@agent-learning/contracts';
import { compile, createProjectionHelpers } from '../../authoring/src';
import { fixtureInput, fixtureRules, toolLoopFixture } from '../../authoring/fixtures';
import { createCapabilityRegistry } from '../../capabilities/src';
import { fixturePreparedRun } from '../../contracts/fixtures';
import { createRuntimeService } from '../src';
import { deferred, dependencies, flush } from './fixtures';

const registry = createCapabilityRegistry();
const request = (id: string, args = '{"url":"https://example.com/"}'): ToolRequest => ({ id, type: 'function', function: { name: 'read_webpage', arguments: args } });
const response = (callId: string, calls?: ToolRequest[], content: string | null = calls ? null : 'done'): ModelResponse => ({ callId, completion: 'complete', finishReason: calls ? 'tool_calls' : 'stop', usage: null, message: { role: 'assistant', content, ...(calls ? { tool_calls: calls } : {}) } });
function error(code: string, source: Diagnostic['source']): Diagnostic { return { code, source, message: 'Safe fixture failure', severity: 'error', retryable: false, path: [] }; }
function loop(): SolutionSpec {
  const spec = toolLoopFixture();
  const nodes = spec.agents[0]!.flow.nodes;
  for (const node of nodes) if (['tools.requests', 'tools.execute', 'messages.appendToolResults'].includes(node.kind)) node.version = '1.1.0';
  nodes.find(node => node.id === 'execute')!.inputs.response = { kind: 'output', nodeId: 'call', port: 'response' };
  delete nodes.find(node => node.id === 'append')!.inputs.assistant;
  nodes.find(node => node.id === 'append')!.inputs.response = { kind: 'output', nodeId: 'call', port: 'response' };
  return spec;
}
function prepare(spec = loop(), maxModelCalls = 4, limits: Partial<LimitSpec> = {}) {
  const rules = fixtureRules(true);
  Object.assign(rules.limits, { maxModelCalls }, limits);
  const compiled = compile(spec, rules, registry, { fixedInput: fixtureInput });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
  return { compiled, prepared: PreparedRunSchema.parse({ ...fixturePreparedRun, program: compiled.program, bindings: spec.bindings, input: fixtureInput, limits: rules.limits, contextMeasurement: 'wireMessages' }) };
}
async function run(responses: ModelResponse[], options: { spec?: SolutionSpec; maxModelCalls?: number; limits?: Partial<LimitSpec>; tool?: (request: ToolRequest) => Promise<ToolResult>; projection?: boolean } = {}) {
  const runtime = createRuntimeService();
  const built = prepare(options.spec, options.maxModelCalls, options.limits);
  const models: ModelRequest[] = [], tools: ToolRequest[] = [], order: string[] = [];
  const projected = options.projection ? await import(/* @vite-ignore */ `data:text/javascript;base64,${Buffer.from(ts.transpileModule(built.compiled.code, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } }).outputText).toString('base64')}`) : undefined;
  const deps = dependencies({}, {
    capabilities: projected ? projected.projectedCapabilities(createProjectionHelpers(registry)) : registry,
    model: { origin: 'test', describeBinding: binding => ({ bindingId: binding.bindingId, capabilities: { streaming: 'known', toolCalls: 'known', jsonOutput: 'known' }, diagnostics: [] }), async callModel(_binding, request) { order.push('model'); models.push(request); return responses.shift()!; } },
    tools: { origin: 'test', async invokeTool(_binding, invocation) { tools.push(invocation.request); order.push(invocation.request.id); return options.tool ? options.tool(invocation.request) : { status: 'success', callId: `network-${invocation.request.id}`, tool_call_id: invocation.request.id, value: { text: invocation.request.id } }; } }
  });
  const handle = runtime.start(built.prepared, deps);
  if (!handle.ok) throw new Error(JSON.stringify(handle.diagnostics));
  const report = await runtime.wait(handle.value.runId);
  return { report, models, tools, order, runtime, runId: handle.value.runId };
}

describe('versioned controlled tool loop', () => {
  it('processes bad arguments + valid request, preserves assistant text/null and sends one ordered group', async () => {
    const first = response('m1', [request('bad', '{"url":7}'), request('good')], 'Reading both');
    const observed = await run([first, response('m2')]);
    expect(observed.report.status).toBe('completed');
    expect(observed.report.budget.toolCalls).toBe(2);
    expect(observed.tools.map(item => item.id)).toEqual(['good']);
    expect(observed.order).toEqual(['model', 'good', 'model']);
    expect(observed.models[1]!.messages.slice(1)).toEqual([first.message, { role: 'tool', tool_call_id: 'bad', content: expect.stringContaining('TOOL_ARGUMENTS') }, { role: 'tool', tool_call_id: 'good', content: '{"text":"good"}' }]);
    expect(observed.report.calls).toEqual([]); // This deterministic adapter emits no fake network records.
  });
  it('continues a 404 sibling and counts a model correction as a new request', async () => {
    const observed = await run([response('m1', [request('ok'), request('missing')]), response('m2', [request('fixed')]), response('m3')], { tool: async item => item.id === 'missing' ? { status: 'error', tool_call_id: item.id, callId: 'missing-call', error: { ...error('WEBPAGE_HTTP_ERROR', 'environment'), providerStatus: 404 } } : { status: 'success', callId: item.id, tool_call_id: item.id, value: 'page' } });
    expect(observed.report.status).toBe('completed');
    expect(observed.report.budget.toolCalls).toBe(3);
    expect(observed.order).toEqual(['model', 'ok', 'missing', 'model', 'fixed', 'model']);
    expect(observed.models[1]!.messages[1]!.content).toBeNull();
  });
  it.each([2, 4, 6])('allows success on model call %i and never adds a summary call', async max => {
    const responses = Array.from({ length: max }, (_, index) => response(`m${index}`, index < max - 1 ? [request(`r${index}`, '{"url":7}')] : undefined));
    // Six model calls can exceed the independent four-tool boundary first.
    const observed = await run(responses, { maxModelCalls: max });
    expect(observed.models.length).toBe(max === 6 ? 5 : max);
    expect(observed.report.status).toBe(max === 6 ? 'failed' : 'completed');
    if (max === 6) expect(observed.report.diagnostics.at(-1)?.code).toBe('TOOL_REQUEST_LIMIT');
  });
  it.each([2, 4, 6])('permits the last model response without tools at configured budget %i', async max => {
    const spec = loop();
    // Target last-call completion with existing exhausted budget is exercised through a
    // sequence of explicit model calls, so the separate four-tool ceiling does not mask six.
    const flow = spec.agents[0]!.flow;
    const original = flow.nodes.find(node => node.id === 'call')!;
    const sequence = Array.from({ length: max }, (_, index) => ({ ...structuredClone(original), id: `call${index}`, inputs: { messages: { kind: 'input' as const, path: ['messages'] } } }));
    const finish = flow.nodes.find(node => node.kind === 'finish')!;
    finish.inputs.value = { kind: 'output', nodeId: `call${max - 1}`, port: 'text' };
    spec.agents[0]!.flow = { entryNodeId: 'call0', nodes: [...sequence, finish], edges: sequence.map((node, index) => ({ from: node.id, exit: 'next', to: sequence[index + 1]?.id ?? 'finish' })) };
    const observed = await run(sequence.map((_node, index) => response(`m${index}`)), { spec, maxModelCalls: max });
    expect(observed.report.status).toBe('completed');
    expect(observed.models).toHaveLength(max);
  });
  it.each([2, 4, 6])('rejects the next required model call at budget %i without dispatch', async max => {
    const spec = loop();
    const flow = spec.agents[0]!.flow;
    const original = flow.nodes.find(node => node.id === 'call')!;
    const sequence = Array.from({ length: max + 1 }, (_, index) => ({ ...structuredClone(original), id: `call${index}`, inputs: { messages: { kind: 'input' as const, path: ['messages'] } } }));
    const finish = flow.nodes.find(node => node.kind === 'finish')!;
    finish.inputs.value = { kind: 'output', nodeId: `call${max}`, port: 'text' };
    spec.agents[0]!.flow = { entryNodeId: 'call0', nodes: [...sequence, finish], edges: sequence.map((node, index) => ({ from: node.id, exit: 'next', to: sequence[index + 1]?.id ?? 'finish' })) };
    const observed = await run(sequence.map((_node, index) => response(`m${index}`)), { spec, maxModelCalls: max });
    expect(observed.report.diagnostics.at(-1)?.code).toBe('MODEL_CALL_LIMIT');
    expect(observed.models).toHaveLength(max);
  });
  it('has no per-reply ceiling: one reply may ask for as many tools as the run still has left', async () => {
    const observed = await run([response('m1', [request('a'), request('b'), request('c')]), response('m2')]);
    expect(observed.report).toMatchObject({ status: 'completed', budget: { toolCalls: 3 } });
    expect(observed.tools).toHaveLength(3);
    // All four of the run total in one reply is fine too.
    const all = await run([response('m1', ['a', 'b', 'c', 'd'].map(id => request(id))), response('m2')]);
    expect(all.report).toMatchObject({ status: 'completed', budget: { toolCalls: 4 } });
  });
  it('rejects a reply that asks for more than the run has left, before dispatch or partial selection', async () => {
    const observed = await run([response('m1', ['a', 'b', 'c', 'd', 'e'].map(id => request(id)))]);
    expect(observed.report.status).toBe('failed');
    expect(observed.report.diagnostics.at(-1)?.code).toBe('TOOL_REQUEST_LIMIT');
    expect(observed.tools).toHaveLength(0);
    expect(observed.report.budget.toolCalls).toBe(0);
  });
  it('takes the run ceiling from the level: more than four calls in a run', async () => {
    const many = [1, 2, 3].map(n => response(`m${n}`, [request(`a${n}`), request(`b${n}`)]));
    const longer = await run([...many, response('m4')], { limits: { maxToolCalls: 6 } }); expect(longer.report).toMatchObject({ status: 'completed', budget: { toolCalls: 6 } });
    const over = await run([...many, response('m4', [request('seventh')])], { maxModelCalls: 6, limits: { maxToolCalls: 6 } }); expect(over.report.diagnostics.at(-1)?.code).toBe('TOOL_REQUEST_LIMIT'); expect(over.tools).toHaveLength(6);
  });
  it('rejects a fifth processed request after four bad parameters without network calls', async () => {
    const observed = await run([response('m1', [request('a', '{}'), request('b', '{}')]), response('m2', [request('c', '{}'), request('d', '{}')]), response('m3', [request('e')])]);
    expect(observed.report.diagnostics.at(-1)?.code).toBe('TOOL_REQUEST_LIMIT');
    expect(observed.report.budget.toolCalls).toBe(4);
    expect(observed.tools).toHaveLength(0);
  });
  it.each(['network', 'protocol', 'cancellation', 'limit'] as const)('aborts a %s error instead of returning it to the model', async source => {
    const observed = await run([response('m1', [request('a'), request('b')])], { tool: async item => ({ status: 'error', tool_call_id: item.id, error: error('BODY_INTERRUPTED', source) }) });
    expect(observed.report.status).toBe(source === 'cancellation' ? 'cancelled' : source === 'limit' ? 'failed' : 'interrupted');
    expect(observed.models).toHaveLength(1);
    expect(observed.tools).toHaveLength(1);
    expect(observed.report.diagnostics.at(-1)?.source).toBe(source);
  });
  it.each([
    { ...response('m1'), completion: 'incomplete', finishReason: null },
    { ...response('m1'), finishReason: 'length' },
    response('m1', [request('a'), request('a')]),
    response('m1', [{ ...request('a'), id: '' }])
  ])('rejects incomplete, length, duplicate and missing identities: %j', async first => {
    const observed = await run([first as ModelResponse]);
    expect(observed.report.status).not.toBe('completed');
    expect(observed.tools).toHaveLength(0);
    expect(observed.models).toHaveLength(1);
  });
  it('duplicate execution nodes cannot process the same response twice', async () => {
    const spec = loop();
    const flow = spec.agents[0]!.flow;
    flow.nodes.push({ ...structuredClone(flow.nodes.find(node => node.id === 'execute')!), id: 'repeat' });
    flow.edges.find(edge => edge.from === 'execute')!.to = 'repeat';
    flow.edges.push({ from: 'repeat', exit: 'next', to: 'append' });
    const observed = await run([response('m1', [request('a')])], { spec });
    expect(observed.report.diagnostics.at(-1)?.code).toBe('TOOL_BATCH_ALREADY_PROCESSED');
    expect(observed.tools).toHaveLength(1);
  });
  it('duplicate append nodes retain one group instead of doubling history', async () => {
    const spec = loop();
    const flow = spec.agents[0]!.flow;
    const repeat = { ...structuredClone(flow.nodes.find(node => node.id === 'append')!), id: 'repeat' };
    repeat.inputs.messages = { kind: 'output', nodeId: 'append', port: 'messages' };
    flow.nodes.push(repeat);
    flow.edges.find(edge => edge.from === 'append')!.to = 'repeat';
    flow.edges.push({ from: 'repeat', exit: 'next', to: 'write' });
    flow.nodes.find(node => node.id === 'write')!.inputs.value = { kind: 'output', nodeId: 'repeat', port: 'messages' };
    const observed = await run([response('m1', [request('a')]), response('m2')], { spec });
    expect(observed.report.status).toBe('completed');
    expect(observed.models[1]!.messages).toHaveLength(3);
  });
  it('associates reversed results and returns them in original request order', async () => {
    const spec = loop();
    spec.agents[0]!.flow.nodes.find(node => node.id === 'append')!.inputs.results = { kind: 'constant', value: ['b', 'a'].map(id => ({ status: 'success', callId: `network-${id}`, tool_call_id: id, value: { text: id } })) };
    const observed = await run([response('m1', [request('a'), request('b')]), response('m2')], { spec });
    expect(observed.report.status).toBe('completed');
    expect(observed.models[1]!.messages.filter(message => message.role === 'tool').map(message => message.tool_call_id)).toEqual(['a', 'b']);
  });
  it('waits for all sequential siblings before the continuation model request', async () => {
    const first = deferred<ToolResult>(), second = deferred<ToolResult>();
    const tools = vi.fn((item: ToolRequest) => item.id === 'a' ? first.promise : second.promise);
    const running = run([response('m1', [request('a'), request('b')]), response('m2')], { tool: tools });
    await flush();
    expect(tools).toHaveBeenCalledTimes(1);
    first.resolve({ status: 'success', tool_call_id: 'a', callId: 'a', value: 'A' });
    await flush();
    expect(tools).toHaveBeenCalledTimes(2);
    second.resolve({ status: 'success', tool_call_id: 'b', callId: 'b', value: 'B' });
    expect((await running).order).toEqual(['model', 'a', 'b', 'model']);
  });
  it('projects only final source, title, complete text and preserves full backend result', () => {
    const page = { requestedUrl: 'https://example.com/old', finalUrl: 'https://example.com/final', redirectChain: ['https://example.com/final'], title: 'Title', textContent: 'complete 🌏\n>>> 17 // 3', blocks: [{ kind: 'code', text: 'complete 🌏\n>>> 17 // 3' }], fetchedAt: new Date().toISOString(), contentDigest: 'digest', callId: 'call' };
    const original = structuredClone(page);
    expect(projectToolResult({ status: 'success', tool_call_id: 'request', callId: 'call', value: page })).toBe(JSON.stringify({ sourceUrl: page.finalUrl, title: page.title, textContent: page.textContent }));
    expect(page).toEqual(original);
  });
  it.each([-1, 0])('enforces the runtime wire capacity boundary with offset %i without clipping', async offset => {
    const built = prepare();
    const initial = [...fixtureInput.messages, response('m1', [request('a')]).message, { role: 'tool' as const, tool_call_id: 'a', content: JSON.stringify({ text: 'a' }) }];
    const capacity = measureContextCodePoints(initial, 'wireMessages');
    built.prepared.limits.maxContextCodePoints = capacity + offset;
    const models: ModelRequest[] = [];
    const runtime = createRuntimeService();
    const responses = [response('m1', [request('a')]), response('m2')];
    const deps = dependencies({}, { capabilities: registry, model: { origin: 'test', describeBinding: binding => ({ bindingId: binding.bindingId, capabilities: { streaming: 'known', toolCalls: 'known', jsonOutput: 'known' }, diagnostics: [] }), async callModel(_binding, request) { models.push(request); return responses.shift()!; } }, tools: { origin: 'test', async invokeTool(_binding, invocation) { return { status: 'success', callId: 'a', tool_call_id: invocation.request.id, value: { text: 'a' } }; } } });
    const started = runtime.start(built.prepared, deps);
    if (!started.ok) throw new Error(JSON.stringify(started.diagnostics));
    const report = await runtime.wait(started.value.runId);
    expect(report.status).toBe(offset === 0 ? 'completed' : 'failed');
    expect(models).toHaveLength(offset === 0 ? 2 : 1);
    if (offset === 0) expect(models[1]!.messages).toEqual(initial);
    else expect(report.diagnostics.at(-1)?.code).toBe('CONTEXT_LIMIT');
  });
  it('expands the actual loop topology with configuration, source map and equivalent execution', async () => {
    const spec = loop();
    const original = structuredClone(spec.agents[0]!.flow);
    spec.agents[0]!.flow = { entryNodeId: 'reward', nodes: [{ id: 'reward', kind: 'tool.loop', version: '1.1.0', config: JsonObjectSchema.parse({ flow: original, resultNodeId: 'finish' }), inputs: {} }], edges: [] };
    const observed = await run([response('m1', [request('a')]), response('m2')], { spec, projection: true });
    expect(observed.report.status).toBe('completed');
    const built = prepare(spec);
    expect(built.compiled.program.agents[0]!.flow.edges).toEqual(original.edges.map(edge => ({ ...edge, from: `reward/${edge.from}`, to: `reward/${edge.to}` })));
    expect(built.compiled.sourceMap.entries.every(entry => entry.userNodeId === 'reward')).toBe(true);
    expect(built.compiled.code).toContain('"tools.execute", "1.1.0"');
    const invalid = loop();
    invalid.agents[0]!.flow.edges = invalid.agents[0]!.flow.edges.filter(edge => edge.from !== 'append');
    expect(compile(invalid, fixtureRules(true), registry).ok).toBe(false);
  });
});
