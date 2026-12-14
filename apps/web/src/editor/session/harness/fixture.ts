// TEST ONLY: n01 deterministic fixture, never a completion or real-call proof.
import { createCapabilityRegistry } from '../../../../../../packages/capabilities/src';
import { compile } from '../../../../../../packages/authoring/src';
import { fixtureRules } from '../../../../../../packages/authoring/fixtures';
import { sessionKernelFixture, sessionFixtureInput, sessionFixtureLimits } from '../../../../../../packages/authoring/fixtures/session';
import type { DraftSolution } from '@agent-learning/contracts';
import type { Port } from '../../loop/adapter';
import type { SessionEditScope } from '../adapter';
export const registry = createCapabilityRegistry();
export const fixture = sessionKernelFixture;
export function scopeFor(solution: DraftSolution, round: number): SessionEditScope {
  const available: Record<string, number> = { 'session.save': 2, 'session.load': 3, 'session.takeSupplements': 4, 'session.nextTask': 5 };
  const nodes = solution.agents[0]!.flow.nodes.filter(n => (available[n.kind] ?? 1) <= round);
  const ports: Port[] = nodes.flatMap(n => {
    const d = registry.getDefinition(n.kind, n.version)!;
    return [{ nodeId: n.id, kind: 'entry' as const, port: 'enter' }, ...d.exits.map(port => ({ nodeId: n.id, kind: 'exit' as const, port })), ...d.inputs.map(p => ({ nodeId: n.id, kind: 'input' as const, port: p.name })), ...d.outputs.map(p => ({ nodeId: n.id, kind: 'output' as const, port: p.name }))];
  });
  return { visibleNodeIds: nodes.map(n => n.id), editablePorts: ports, pendingPorts: ports.filter(p => p.kind === 'input' && registry.getDefinition(nodes.find(n => n.id === p.nodeId)!.kind, nodes.find(n => n.id === p.nodeId)!.version)!.inputs.some(input => input.name === p.port && input.required)) };
}
export function project(solution: DraftSolution) {
  const rules = fixtureRules(true);
  rules.availableCapabilities = registry.listDefinitions().map(d => ({ id: d.id, version: d.version }));
  rules.limits = sessionFixtureLimits;
  return compile(solution, rules, registry, { fixedInput: sessionFixtureInput });
}
