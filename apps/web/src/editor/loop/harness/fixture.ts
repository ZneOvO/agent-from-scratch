// TEST ONLY: synthetic graph. This is not a production level or completion proof.
import { createCapabilityRegistry } from '../../../../../../packages/capabilities/src';
import { compile } from '../../../../../../packages/authoring/src';
import { fixtureRules, toolLoopFixture } from '../../../../../../packages/authoring/fixtures';
import type { DraftSolution } from '@agent-learning/contracts';
import type { LoopScope, Port } from '../adapter';
export const registry = createCapabilityRegistry();
export function testSolution(): DraftSolution {
  const solution = toolLoopFixture();
  for (const n of solution.agents[0]!.flow.nodes) {
    if (['tools.requests', 'tools.execute', 'messages.appendToolResults'].includes(n.kind)) n.version = '1.1.0';
    if (n.kind === 'tools.execute' || n.kind === 'messages.appendToolResults') n.inputs.response = { kind: 'output', nodeId: 'call', port: 'response' };
    if (n.kind === 'messages.appendToolResults') delete n.inputs.assistant;
  }
  return solution;
}
export function testScope(solution: DraftSolution): LoopScope {
  const definitions = registry.listDefinitions();
  const editablePorts: Port[] = [];
  for (const n of solution.agents[0]!.flow.nodes) {
    const d = definitions.find(d => d.id === n.kind && d.version === n.version)!;
    editablePorts.push({ nodeId: n.id, kind: 'entry', port: 'enter' }, ...d.exits.map(port => ({ nodeId: n.id, kind: 'exit' as const, port })), ...d.inputs.map(p => ({ nodeId: n.id, kind: 'input' as const, port: p.name })), ...d.outputs.map(p => ({ nodeId: n.id, kind: 'output' as const, port: p.name })));
  }
  return { definitions, visibleNodeIds: solution.agents[0]!.flow.nodes.map(n => n.id), editablePorts,
    pendingPorts: [{ nodeId: 'append', kind: 'input', port: 'results' }, { nodeId: 'write', kind: 'exit', port: 'next' }],
    references: [{ id: 'history', label: '历史消息状态', dataType: 'messages', ref: { kind: 'state', key: 'messages' } }],
    predicates: { branch: [{ id: 'has-tools', label: '模型响应是否包含工具请求', config: { predicate: { kind: 'hasToolRequests', input: 'value' } } }] },
    labels: { append: '组装原始助手工具请求消息与每一条完整工具结果（保留关联标识）' }
  };
}
export const compileTest = (solution: DraftSolution) => compile(solution, fixtureRules(true), registry);
