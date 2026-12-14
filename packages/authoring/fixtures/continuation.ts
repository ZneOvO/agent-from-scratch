import { z } from 'zod';
import { JsonObjectSchema } from '@agent-learning/contracts';
import type { CapabilityRegistration, SolutionSpec } from '@agent-learning/contracts';
import { builtinRegistrations, createCapabilityRegistry, StaticCapabilityRegistry } from '../../capabilities/src';
import { node, solution, toolLoopFixture } from './index';

/** Test-only actual loop: no replacement topology or implicit runtime continuation. */
export function versionedLoopFixture(): SolutionSpec {
  const spec = toolLoopFixture();
  const nodes = spec.agents[0]!.flow.nodes;
  for (const current of nodes) if (['tools.requests', 'tools.execute', 'messages.appendToolResults'].includes(current.kind)) current.version = '1.1.0';
  const execute = nodes.find(current => current.id === 'execute')!;
  execute.config.maxRequests = 2; execute.inputs.response = { kind: 'output', nodeId: 'call', port: 'response' };
  const append = nodes.find(current => current.id === 'append')!;
  delete append.inputs.assistant; append.inputs.response = { kind: 'output', nodeId: 'call', port: 'response' };
  return spec;
}
export function continuationFixture(nested = false, compositeConsumer = false): SolutionSpec {
  const spec = versionedLoopFixture();
  const reward = { id: 'reward', kind: nested ? 'test.loop-wrapper' : 'tool.loop', version: nested ? '1.0.0' : '1.1.0', config: nested ? {} : JsonObjectSchema.parse({ flow: spec.agents[0]!.flow, resultNodeId: 'finish' }), inputs: {} };
  const consumer = compositeConsumer ? node('consume', 'test.store-wrapper', {}, { value: { kind: 'output', nodeId: 'reward', port: 'result' } }) : node('consume', 'state.write', { key: 'consumed', operation: 'set' }, { value: { kind: 'output', nodeId: 'reward', port: 'result' } });
  const outer = node('outer-finish', 'finish', {}, { value: { kind: 'output', nodeId: 'consume', port: compositeConsumer ? 'result' : 'value' } });
  return solution({ entryNodeId: 'reward', nodes: [reward, consumer, outer], edges: [{ from: 'reward', exit: 'done', to: 'consume' }, { from: 'consume', exit: 'next', to: 'outer-finish' }] }, true);
}
export function continuationRegistry() {
  const base = createCapabilityRegistry();
  const original = base.getRegistration('tool.loop', '1.1.0')!;
  const loop = versionedLoopFixture();
  const inner = { id: 'inner', kind: 'tool.loop', version: '1.1.0', config: JsonObjectSchema.parse({ flow: loop.agents[0]!.flow, resultNodeId: 'finish' }), inputs: {} };
  const finish = node('return', 'finish', {}, { value: { kind: 'output', nodeId: 'inner', port: 'result' } });
  const wrapper: CapabilityRegistration = { ...original, definition: { ...structuredClone(original.definition), id: 'test.loop-wrapper', version: '1.0.0' }, configValidator: z.strictObject({}), expand() {
    return { flow: { entryNodeId: 'inner', nodes: [inner, finish], edges: [{ from: 'inner', exit: 'done', to: 'return' }] }, inputTargets: {}, outputSources: { result: { nodeId: 'return', port: 'result' } }, exitSources: { done: [{ nodeId: 'return', exit: 'done' }] } };
  } };
  const terminal = base.getRegistration('finish', '1.0.0')!;
  const store: CapabilityRegistration = { ...terminal, definition: { ...structuredClone(terminal.definition), id: 'test.store-wrapper', kind: 'composite', inputs: terminal.definition.inputs.map(port => ({ ...port, required: true })), exits: ['next'] }, configValidator: z.strictObject({}), expand() {
    return { flow: { entryNodeId: 'write', nodes: [node('write', 'state.write', { key: 'consumed', operation: 'set' })], edges: [] }, inputTargets: { value: [{ nodeId: 'write', port: 'value' }] }, outputSources: { result: { nodeId: 'write', port: 'value' } }, exitSources: { next: [{ nodeId: 'write', exit: 'next' }] } };
  } };
  delete store.execute;
  return new StaticCapabilityRegistry([...builtinRegistrations(), wrapper, store]);
}
