import { describe, expect, it } from 'vitest';
import { JsonObjectSchema } from '@agent-learning/contracts';
import { compile, expandFlow } from '../src';
import { createCapabilityRegistry } from '../../capabilities/src';
import { chain, fixtureRules, node, solution } from '../fixtures';
import { continuationFixture, continuationRegistry, versionedLoopFixture } from '../fixtures/continuation';
const base = createCapabilityRegistry();
const compiled = (spec = continuationFixture(), registry = base) => {
  const rules = fixtureRules(true); rules.availableCapabilities = registry.listDefinitions().map(({ id, version }) => ({ id, version }));
  return compile(spec, rules, registry);
};
describe('composite finish continuation authority', () => {
  it('continues exactly the mapped done/result edge and preserves sourceMap and expanded ports', () => {
    const result = compiled(); expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true); if (!result.ok) return;
    expect(result.program.agents[0]!.flow.edges).toContainEqual({ from: 'reward/finish', exit: 'done', to: 'consume' });
    expect(result.program.agents[0]!.flow.nodes.find(current => current.id === 'consume')!.inputs.value).toEqual({ kind: 'output', nodeId: 'reward/finish', port: 'result' });
    expect(result.sourceMap.entries.find(entry => entry.nodeId === 'reward/finish')).toMatchObject({ userNodeId: 'reward', componentPath: ['reward', 'reward/finish'] });
    expect(result.program.inputAvailability).toContainEqual(expect.objectContaining({ nodeId: 'consume', producerNodeId: 'reward/finish', producerPort: 'result' }));
    expect(result.sourceMap.entries.every(entry => entry.code)).toBe(true);
  });
  it.each([[true, false], [false, true], [true, true]])('supports nested=%s and composite successor=%s without losing continuation proof', (nested, consumer) => {
    const registry = continuationRegistry(); const result = compiled(continuationFixture(nested, consumer), registry);
    expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true); if (!result.ok) return;
    expect(result.program.agents[0]!.flow.nodes.every(current => registry.getDefinition(current.kind, current.version)?.kind === 'primitive')).toBe(true);
    if (nested) expect(result.sourceMap.entries.find(entry => entry.nodeId === 'reward/inner/finish')).toMatchObject({ userNodeId: 'reward', componentPath: ['reward', 'reward/inner', 'reward/inner/finish'] });
    if (consumer) expect(result.program.agents[0]!.flow.edges).toContainEqual({ from: nested ? 'reward/return' : 'reward/finish', exit: 'done', to: 'consume/write' });
  });
  it.each(['finish', 'reward/finish'])('still rejects a standalone finish named %s with a done successor', id => {
    const first = node(id, 'finish', {}, { value: { kind: 'constant', value: 'old' } });
    const outer = node('outer', 'finish', {}, { value: { kind: 'output', nodeId: id, port: 'result' } });
    const result = compiled(solution({ entryNodeId: id, nodes: [first, outer], edges: [{ from: id, exit: 'done', to: 'outer' }] }));
    expect(result.ok).toBe(false); expect(result.diagnostics.some(issue => issue.code === 'EXIT_COVERAGE')).toBe(true);
  });
  it('preserves standalone terminal finish without a successor', () => {
    const spec = solution(chain([node('finish', 'finish', {}, { value: { kind: 'constant', value: 'done' } })]));
    expect(compiled(spec).ok).toBe(true);
  });
  it.each([false, true])('rejects an illegal internal finish edge even with outer continuation=%s', external => {
    const inner = versionedLoopFixture().agents[0]!.flow;
    inner.nodes.push(node('illegal', 'finish')); inner.edges.push({ from: 'finish', exit: 'done', to: 'illegal' });
    const spec = continuationFixture(); spec.agents[0]!.flow.nodes[0]!.config = JsonObjectSchema.parse({ flow: inner, resultNodeId: 'finish' });
    if (!external) spec.agents[0]!.flow = { entryNodeId: 'reward', nodes: [spec.agents[0]!.flow.nodes[0]!], edges: [] };
    const result = compiled(spec); expect(result.ok).toBe(false);
    expect(result.diagnostics.some(issue => ['EXIT_COVERAGE', 'COMPOSITE_EXPANSION'].includes(issue.code))).toBe(true);
  });
  it('rejects duplicate component exit destinations', () => {
    const spec = continuationFixture(); spec.agents[0]!.flow.edges.push({ from: 'reward', exit: 'done', to: 'outer-finish' });
    const result = compiled(spec); expect(result.ok).toBe(false); expect(result.diagnostics.some(issue => issue.code === 'EXIT_COVERAGE')).toBe(true);
  });
  it('exposes no public shape field that lets authoring nominate a finish continuation', () => {
    const spec = continuationFixture(); const expanded = expandFlow(spec.agents[0]!.flow, 'main', base);
    expect(expanded.flow.nodes.some(current => Object.keys(current).some(key => /continuation/i.test(key)))).toBe(false);
    expect(Object.keys(spec.agents[0]!.flow.nodes[0]!.config)).toEqual(['flow', 'resultNodeId']);
  });
});
