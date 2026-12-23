// TEST ONLY: synthetic graph. This is not a production level or completion proof.
import { createCapabilityRegistry } from '../../../../../../packages/capabilities/src';
import { compile } from '../../../../../../packages/authoring/src';
import { fixtureRules, toolLoopFixture } from '../../../../../../packages/authoring/fixtures';
import type { DraftSolution } from '@agent-learning/contracts';
import type { LoopScope, Port } from '../adapter';
export const registry = createCapabilityRegistry();
export const testSolution = (): DraftSolution => toolLoopFixture();
export function testScope(solution: DraftSolution): LoopScope {
  const definitions = registry.listDefinitions();
  const editablePorts: Port[] = [];
  for (const n of solution.agents[0]!.flow.nodes) {
    const d = definitions.find(d => d.id === n.kind && d.version === n.version)!;
    editablePorts.push({ nodeId: n.id, kind: 'entry', port: 'enter' }, ...d.exits.map(port => ({ nodeId: n.id, kind: 'exit' as const, port })), ...d.inputs.map(p => ({ nodeId: n.id, kind: 'input' as const, port: p.name })), ...d.outputs.map(p => ({ nodeId: n.id, kind: 'output' as const, port: p.name })));
  }
  return { definitions, visibleNodeIds: solution.agents[0]!.flow.nodes.map(n => n.id), editablePorts,
    pendingPorts: [{ nodeId: 'got', kind: 'input', port: 'content' }, { nodeId: 'write', kind: 'exit', port: 'next' }],
    references: [{ id: 'history', label: '历史消息状态', dataType: 'messages', ref: { kind: 'state', key: 'messages' } }],
    predicates: { choice: [{ id: 'has-tools', label: '模型响应是否包含工具请求', config: { predicate: { kind: 'hasToolRequests', input: 'value' } } }] },
    labels: { got: '更新本轮上下文 · 工具结果' }
  };
}
export const compileTest = (solution: DraftSolution) => compile(solution, fixtureRules(true), registry);
