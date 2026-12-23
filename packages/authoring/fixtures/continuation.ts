import { z } from 'zod';
import { FlowSpecSchema, IdSchema, JsonObjectSchema } from '@agent-learning/contracts';
import type { CapabilityRegistration, SolutionSpec } from '@agent-learning/contracts';
import { builtinRegistrations, createCapabilityRegistry, StaticCapabilityRegistry } from '../../capabilities/src';
import { node, solution, toolLoopFixture } from './index';

export function continuationFixture(nested = false, compositeConsumer = false): SolutionSpec {
  const reward = node('reward', nested ? 'test.loop-wrapper' : 'test.loop', nested ? {} : JsonObjectSchema.parse({ flow: toolLoopFixture().agents[0]!.flow, resultNodeId: 'finish' }));
  const consumer = compositeConsumer ? node('consume', 'test.store-wrapper', {}, { value: { kind: 'output', nodeId: 'reward', port: 'result' } }) : node('consume', 'state.write', { key: 'consumed', operation: 'set' }, { value: { kind: 'output', nodeId: 'reward', port: 'result' } });
  const outer = node('outer-finish', 'finish', {}, { value: { kind: 'output', nodeId: 'consume', port: compositeConsumer ? 'result' : 'value' } });
  return solution({ entryNodeId: 'reward', nodes: [reward, consumer, outer], edges: [{ from: 'reward', exit: 'done', to: 'consume' }, { from: 'consume', exit: 'next', to: 'outer-finish' }] }, true);
}
/** 正式登记的，加上三个只给测试用的组合组件：装一整个循环的、再套一层的、收尾存一笔的。 */
export function continuationRegistry() {
  const base = createCapabilityRegistry();
  const original = base.getRegistration('session.control', '1.0.0')!, LoopConfig = z.strictObject({ flow: FlowSpecSchema, resultNodeId: IdSchema });
  const loop: CapabilityRegistration = { ...original, definition: { ...structuredClone(original.definition), id: 'test.loop' }, configValidator: { safeParse(value) { const parsed = LoopConfig.safeParse(value); return parsed.success ? JsonObjectSchema.safeParse(value) : parsed; } }, expand(raw) {
    const config = LoopConfig.parse(raw);
    return { flow: structuredClone(config.flow), inputTargets: {}, outputSources: { result: { nodeId: config.resultNodeId, port: 'result' } }, exitSources: { done: [{ nodeId: config.resultNodeId, exit: 'done' }] } };
  } };
  const inner = node('inner', 'test.loop', JsonObjectSchema.parse({ flow: toolLoopFixture().agents[0]!.flow, resultNodeId: 'finish' }));
  const finish = node('return', 'finish', {}, { value: { kind: 'output', nodeId: 'inner', port: 'result' } });
  const wrapper: CapabilityRegistration = { ...original, definition: { ...structuredClone(original.definition), id: 'test.loop-wrapper', version: '1.0.0' }, configValidator: z.strictObject({}), expand() {
    return { flow: { entryNodeId: 'inner', nodes: [inner, finish], edges: [{ from: 'inner', exit: 'done', to: 'return' }] }, inputTargets: {}, outputSources: { result: { nodeId: 'return', port: 'result' } }, exitSources: { done: [{ nodeId: 'return', exit: 'done' }] } };
  } };
  const terminal = base.getRegistration('finish', '1.0.0')!;
  const store: CapabilityRegistration = { ...terminal, definition: { ...structuredClone(terminal.definition), id: 'test.store-wrapper', kind: 'composite', inputs: terminal.definition.inputs.map(port => ({ ...port, required: true })), exits: ['next'] }, configValidator: z.strictObject({}), expand() {
    return { flow: { entryNodeId: 'write', nodes: [node('write', 'state.write', { key: 'consumed', operation: 'set' })], edges: [] }, inputTargets: { value: [{ nodeId: 'write', port: 'value' }] }, outputSources: { result: { nodeId: 'write', port: 'value' } }, exitSources: { next: [{ nodeId: 'write', exit: 'next' }] } };
  } };
  delete store.execute;
  return new StaticCapabilityRegistry([...builtinRegistrations(), loop, wrapper, store]);
}
