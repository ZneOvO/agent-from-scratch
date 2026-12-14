import { describe, expect, it } from 'vitest';
import type { CanvasGraph, FixedInput, Message, ModelRequest, PreparedRun, Program } from '@agent-learning/contracts';
import { TOOL_LOOP_FIXED_LIMITS, measureContextCodePoints } from '@agent-learning/contracts';
import { createCapabilityRegistry } from '../../capabilities/src';
import { compile, compileCanvasForExecution } from '../../authoring/src';
import { connectModelFixture, fixtureRules, modelConfig } from '../../authoring/fixtures';
import { createRuntimeService } from '../src';
import { dependencies, modelResponse, record } from './fixtures';

const registry = createCapabilityRegistry();
const rules = fixtureRules();
const bindings = connectModelFixture().bindings;
const bindingDescriptions = [{ bindingId: 'model', capabilities: { streaming: 'known', toolCalls: 'known', jsonOutput: 'known' }, diagnostics: [] }] satisfies Parameters<typeof compileCanvasForExecution>[3]['bindingDescriptions'];
const graph: CanvasGraph = {
  version: '2.0.0', entryNodeId: null, bindings,
  nodes: [
    { id: 'current', kind: 'input.current', version: '2.0.0', config: {} },
    { id: 'history', kind: 'input.history', version: '2.0.0', config: {} },
    { id: 'compose', kind: 'messages.build', version: '2.0.0', config: {} },
    { id: 'call', kind: 'llm.call', version: '2.0.0', config: modelConfig },
    { id: 'out', kind: 'output', version: '2.0.0', config: {} }
  ],
  edges: [
    { id: 'current', kind: 'data', from: { nodeId: 'current', port: 'text' }, to: { nodeId: 'compose', port: 'currentInput' } },
    { id: 'history', kind: 'data', from: { nodeId: 'history', port: 'messages' }, to: { nodeId: 'compose', port: 'history' } },
    { id: 'messages', kind: 'data', from: { nodeId: 'compose', port: 'messages' }, to: { nodeId: 'call', port: 'messages' } },
    { id: 'answer', kind: 'data', from: { nodeId: 'call', port: 'text' }, to: { nodeId: 'out', port: 'text' } }
  ]
};
const canvasRules = { ...rules, availableCapabilities: [...rules.availableCapabilities, { id: 'output', version: '2.0.0' }] };
function fixedInput(currentInput = 'Continue', history: Message[] = []): FixedInput {
  return { inputVersion: '1.0.0', task: { currentInput, history: JSON.parse(JSON.stringify(history)) }, messages: [], conversationRevisionId: null, conversationGeneration: null };
}
function canvasProgram(input: FixedInput, value = graph): Program {
  const compiled = compileCanvasForExecution(value, canvasRules, registry, { fixedInput: input, bindingDescriptions });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
  return compiled.program;
}
async function execute(input: FixedInput, program = canvasProgram(input)) {
  const runtime = createRuntimeService();
  const requests: ModelRequest[] = [];
  const prepared: PreparedRun = { preparedRunId: 'canvas-input-test', program, bindings, input, limits: { ...TOOL_LOOP_FIXED_LIMITS }, contextMeasurement: 'wireMessages', environmentId: 'test', evidenceOrigin: 'test' };
  const started = runtime.start(prepared, dependencies({}, { capabilities: registry, model: {
    origin: 'test', describeBinding: () => bindingDescriptions[0]!,
    callModel: async (_binding, request, context) => {
      requests.push(structuredClone(request));
      record(context, 'continuation-model', 'completed');
      return modelResponse('continuation-model');
    }
  } }));
  if (!started.ok) throw new Error(JSON.stringify(started.diagnostics));
  const report = await runtime.wait(started.value.runId);
  return { report, requests, evidence: runtime.getExecutionEvidence(started.value.runId)! };
}
function toolHistory(size: number): Message[] {
  return [
    { role: 'user', content: 'Read the page' },
    { role: 'assistant', content: null, tool_calls: [{ id: 'original-request', type: 'function', function: { name: 'read_webpage', arguments: '{"url":"https://example.com/"}' } }] },
    { role: 'tool', tool_call_id: 'original-request', content: `START${'x'.repeat(size - 8)}END` },
    { role: 'assistant', content: 'Page received' }
  ];
}

describe('Canvas v2 current input and complete history budgets', () => {
  it('sends the complete 45k tool history and 2000-code-point current input unchanged', async () => {
    const input = fixedInput('🌏'.repeat(2000), toolHistory(45_000));
    input.task.sourceRunId = 'trusted-source-metadata'.repeat(200);
    const result = await execute(input);
    expect(result.report.status, JSON.stringify(result.report.diagnostics)).toBe('completed');
    expect(result.requests).toHaveLength(1);
    expect(result.requests[0]!.messages).toEqual([...input.task.history as Message[], { role: 'user', content: input.task.currentInput }]);
    expect(result.requests[0]!.messages[2]!.content).toHaveLength(45_000);
    expect(result.evidence.modelCalls[0]!.request).toEqual(result.requests[0]);
  });

  it('allows accumulated valid L2 history above 2000 code points', async () => {
    const history: Message[] = Array.from({ length: 4 }, () => [{ role: 'user' as const, content: 'u'.repeat(1500) }, { role: 'assistant' as const, content: 'a'.repeat(1500) }]).flat();
    const result = await execute(fixedInput('Next', history));
    expect(result.report.status).toBe('completed');
    expect(result.requests[0]!.messages).toEqual([...history, { role: 'user', content: 'Next' }]);
  });

  it('runs a history-only v2 exploration graph without requiring correct current-input wiring', async () => {
    const input = fixedInput('Next', toolHistory(45_000));
    const value = structuredClone(graph);
    value.nodes = value.nodes.filter(n => !['current', 'compose'].includes(n.id));
    value.edges = value.edges.filter(e => e.id === 'answer');
    value.edges.push({ id: 'history-call', kind: 'data', from: { nodeId: 'history', port: 'messages' }, to: { nodeId: 'call', port: 'messages' } });
    const result = await execute(input, canvasProgram(input, value));
    expect(result.report.status, JSON.stringify(result.report.diagnostics)).toBe('completed');
    expect(result.requests[0]!.messages).toEqual(input.task.history);
    expect(result.evidence.activations.some(a => a.nodeId === 'current')).toBe(false);
  });

  it('rejects a current input above 2000 code points before any activation or model call', async () => {
    const result = await execute(fixedInput('🌏'.repeat(2001), toolHistory(45_000)));
    expect(result.report.diagnostics.map(d => d.code)).toContain('INPUT_LIMIT');
    expect(result.requests).toHaveLength(0);
    expect(result.evidence.activations).toHaveLength(0);
    expect(result.report.budget.modelCalls).toBe(0);
  });

  it('rejects complete wire context above 197632 without truncating the assembled history', async () => {
    const input = fixedInput('Next', toolHistory(197_500));
    const result = await execute(input);
    const assembled = [...input.task.history as Message[], { role: 'user' as const, content: 'Next' }];
    expect(measureContextCodePoints(assembled, 'content')).toBeLessThan(197_632);
    expect(measureContextCodePoints(assembled, 'wireMessages')).toBeGreaterThan(197_632);
    expect(result.report.diagnostics.map(d => d.code)).toContain('CONTEXT_LIMIT');
    expect(result.requests).toHaveLength(0);
    expect(result.evidence.activations.find(a => a.nodeId === 'compose')!.outputs?.messages).toEqual(assembled);
    expect(result.report.budget.modelCalls).toBe(0);
  });

  it('retains the existing history user-message boundary', async () => {
    const result = await execute(fixedInput('Next', [{ role: 'user', content: 'u'.repeat(2001) }]));
    expect(result.report.diagnostics.map(d => d.code)).toContain('USER_LIMIT');
    expect(result.requests).toHaveLength(0);
  });

  it('keeps recursive task accounting for a legacy Program despite v2-looking task fields', async () => {
    const input = fixedInput('Next', toolHistory(45_000));
    input.task.prompt = 'Legacy prompt'; input.task.canvasVersion = '2.0.0';
    const compiled = compile(connectModelFixture(), rules, registry, { fixedInput: input, bindingDescriptions });
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
    const result = await execute(input, compiled.program);
    expect(result.report.diagnostics.map(d => d.code)).toContain('INPUT_LIMIT');
    expect(result.requests).toHaveLength(0);
    expect(result.evidence.activations).toHaveLength(0);
  });

  it.each(['mixed-version', 'redirected-current', 'extra-input-path'] as const)('does not grant v2 accounting to %s Programs', async variant => {
    const input = fixedInput('Next', toolHistory(45_000));
    input.task.other = 'Other user input';
    const program = structuredClone(canvasProgram(input));
    const nodes = program.agents[0]!.flow.nodes;
    if (variant === 'mixed-version') nodes.find(n => n.id === 'call')!.version = '1.0.0';
    if (variant === 'redirected-current') nodes.find(n => n.id === 'current')!.inputs.text = { kind: 'input', path: ['task', 'other'] };
    if (variant === 'extra-input-path') nodes.find(n => n.id === 'out')!.inputs.value = { kind: 'input', path: ['task', 'other'] };
    const result = await execute(input, program);
    expect(result.report.diagnostics.map(d => d.code)).toContain('INPUT_LIMIT');
    expect(result.requests).toHaveLength(0);
    expect(result.evidence.activations).toHaveLength(0);
  });
});
