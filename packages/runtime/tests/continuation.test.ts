import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { JsonObjectSchema, PreparedRunSchema, SolutionSpecSchema, toolLoopLimits } from '@agent-learning/contracts';
import type { CapabilityRegistry, ModelRequest, ModelResponse, SolutionSpec, ToolRequest } from '@agent-learning/contracts';
import { compile, createProjectionHelpers } from '../../authoring/src';
import { fixtureInput, fixtureRules } from '../../authoring/fixtures';
import { continuationFixture, continuationRegistry } from '../../authoring/fixtures/continuation';
import { createCapabilityRegistry } from '../../capabilities/src';
import { fixturePreparedRun } from '../../contracts/fixtures';
import { createRuntimeService } from '../src';
import { dependencies } from './fixtures';

const first: ModelResponse = { callId: 'model-1', completion: 'complete', finishReason: 'tool_calls', usage: null, message: { role: 'assistant', content: '读取完整工具结果🌏', tool_calls: [{ id: 'original-tool-id', type: 'function', function: { name: 'read_webpage', arguments: '{"url":"https://example.com/"}' } }] } };
const final: ModelResponse = { callId: 'model-2', completion: 'complete', finishReason: 'stop', usage: null, message: { role: 'assistant', content: '最终结果🌏' } };
async function execute(spec: SolutionSpec, registry: CapabilityRegistry, projection = false) {
  const rules = { ...fixtureRules(true), limits: toolLoopLimits(), availableCapabilities: registry.listDefinitions().map(({ id, version }) => ({ id, version })) };
  const compiled = compile(spec, rules, registry, { fixedInput: fixtureInput });
  expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true); if (!compiled.ok) throw new Error('compile failed');
  const models: ModelRequest[] = [], tools: ToolRequest[] = [];
  const responses = [structuredClone(first), structuredClone(final)];
  const emitted = projection ? ts.transpileModule(compiled.code, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext }, reportDiagnostics: true }) : undefined;
  if (emitted) expect(emitted.diagnostics).toEqual([]);
  const projected = emitted ? await import(/* @vite-ignore */ `data:text/javascript;base64,${Buffer.from(emitted.outputText).toString('base64')}`) : undefined;
  if (projected) expect(projected.program).toEqual(compiled.program);
  const runtime = createRuntimeService();
  const prepared = PreparedRunSchema.parse({ ...fixturePreparedRun, program: compiled.program, bindings: spec.bindings, input: fixtureInput, limits: rules.limits, contextMeasurement: 'wireMessages' });
  const deps = dependencies({}, { capabilities: projected ? projected.projectedCapabilities(createProjectionHelpers(registry)) : registry,
    model: { origin: 'test', describeBinding: binding => ({ bindingId: binding.bindingId, capabilities: { streaming: 'known', toolCalls: 'known', jsonOutput: 'known' }, diagnostics: [] }), async callModel(_binding, request) { models.push(structuredClone(request)); return responses.shift()!; } },
    tools: { origin: 'test', async invokeTool(_binding, invocation) { tools.push(structuredClone(invocation.request)); return { status: 'success', callId: 'tool-network-1', tool_call_id: invocation.request.id, value: { text: '完整正文\n    preserve indentation' } }; } }
  });
  const started = runtime.start(prepared, deps); expect(started.ok).toBe(true); if (!started.ok) throw new Error('start failed');
  const report = await runtime.wait(started.value.runId);
  const events = runtime.observe(started.value.runId, 0)!.events;
  return { report, models, tools, events, program: compiled.program, state: Object.values(report.agentStates), budget: { ...report.budget, elapsedMs: 0 } };
}
describe('component done/result execution and projection', () => {
  it.each([[false, false], [true, false], [false, true], [true, true]])('consumes the actual result after nested=%s / composite successor=%s with equivalent projected execution', async (nested, consumer) => {
    const registry = continuationRegistry(); const spec = continuationFixture(nested, consumer);
    const direct = await execute(spec, registry), projected = await execute(spec, registry, true);
    expect(direct.report.status).toBe('completed'); expect(projected.report.status).toBe('completed');
    expect(direct.report.outputs).toEqual({ result: final.message.content }); expect(projected.report.outputs).toEqual(direct.report.outputs);
    expect(projected.state).toEqual(direct.state); expect(direct.state[0]).toMatchObject({ consumed: final.message.content });
    expect(projected.models).toEqual(direct.models); expect(projected.tools).toEqual(direct.tools); expect(projected.budget).toEqual(direct.budget);
    expect(direct.models).toHaveLength(2); expect(direct.tools).toHaveLength(1);
    expect(direct.models[1]!.messages).toEqual([...fixtureInput.messages, first.message, { role: 'tool', tool_call_id: 'original-tool-id', content: '{"text":"完整正文\\n    preserve indentation"}' }]);
    const finished = direct.events.filter(event => event.type === 'node.completed').map(event => event.nodeId);
    expect(finished.slice(-2)).toEqual([consumer ? 'consume/write' : 'consume', 'outer-finish']);
    expect(finished).toContain(nested ? 'reward/inner/finish' : 'reward/finish');
    const inner = direct.program.sourceMap.entries.find(entry => entry.nodeId === (nested ? 'reward/inner/finish' : 'reward/finish'))!;
    expect(inner.userNodeId).toBe('reward'); expect(inner.code).toBeDefined();
    expect(projected.program.sourceMap).toEqual(direct.program.sourceMap);
  });
  it('replays the saved actual n02 three-round topology and consumes its original final ModelResponse outside the loop', async () => {
    const input = JSON.parse(readFileSync(new URL('../../../docs/work-products/level-04-build-loop/n01/composite-continuation-input.json', import.meta.url), 'utf8'));
    const spec = SolutionSpecSchema.parse(input.solution); const registry = createCapabilityRegistry();
    const direct = await execute(spec, registry), projected = await execute(spec, registry, true);
    expect(direct.report.status).toBe('completed'); expect(projected.report.status).toBe('completed');
    expect(direct.report.outputs).toEqual({ result: final }); expect(projected.report.outputs).toEqual(direct.report.outputs);
    expect(projected.models).toEqual(direct.models); expect(projected.state).toEqual(direct.state); expect(projected.budget).toEqual(direct.budget);
    expect(direct.events.filter(event => event.type === 'node.completed').map(event => event.nodeId).slice(-2)).toEqual(['loop/finish', 'finish']);
    expect(direct.program.agents[0]!.flow.edges).toContainEqual({ from: 'loop/finish', exit: 'done', to: 'finish' });
    expect(direct.models).toHaveLength(2); expect(direct.tools).toHaveLength(1);
    // Compare with the same unwrapped actual flow; packaging adds only its explicit consumer finish.
    const config = JsonObjectSchema.parse(spec.agents[0]!.flow.nodes[0]!.config);
    const manual = structuredClone(spec); manual.agents[0]!.flow = SolutionSpecSchema.parse({ ...spec, agents: [{ id: 'main', role: 'main', flow: config.flow }] }).agents[0]!.flow;
    const unwrapped = await execute(manual, registry);
    expect(unwrapped.report.outputs).toEqual(direct.report.outputs); expect(unwrapped.models).toEqual(direct.models); expect(unwrapped.tools).toEqual(direct.tools);
    expect(direct.report.budget.steps).toBe(unwrapped.report.budget.steps + 1);
  });
});
