import type { DraftSolution, InputRef } from '@agent-learning/contracts';
import { connect, disconnect, setPredicate } from '../loop/adapter';
import type { LoopScope } from '../loop/adapter';

export type SessionEditScope = Omit<LoopScope, 'definitions'>;
export type SessionEditOperation =
  | { type: 'input'; nodeId: string; port: string; value: InputRef | null }
  | { type: 'exit'; nodeId: string; port: string; target: string | null }
  | { type: 'predicate'; nodeId: string; optionId: string };
/** Caller persists the returned command against this exact base, then supplies the new solution. */
export interface SessionEditorCommand { type: 'session.edit'; base: DraftSolution; operations: SessionEditOperation[] }
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function wiringCommand(base: DraftSolution, next: DraftSolution, scope: LoopScope): SessionEditorCommand {
  const operations: SessionEditOperation[] = [];
  const before = base.agents[0]!.flow, after = next.agents[0]!.flow;
  for (const node of before.nodes) {
    const changed = after.nodes.find(n => n.id === node.id);
    if (!changed) throw new Error('编辑器不能增删组件。');
    for (const port of new Set([...Object.keys(node.inputs), ...Object.keys(changed.inputs)])) {
      if (!equal(node.inputs[port], changed.inputs[port])) operations.push({ type: 'input', nodeId: node.id, port, value: changed.inputs[port] ?? null });
    }
    if (!equal(node.config, changed.config)) {
      const option = scope.predicates?.[node.id]?.find(p => equal(p.config, changed.config));
      if (!option) throw new Error('参数不在当前轮允许的配置中。');
      operations.push({ type: 'predicate', nodeId: node.id, optionId: option.id });
    }
    for (const port of new Set([...before.edges, ...after.edges].filter(e => e.from === node.id).map(e => e.exit))) {
      const oldTarget = before.edges.find(e => e.from === node.id && e.exit === port)?.to ?? null;
      const target = after.edges.find(e => e.from === node.id && e.exit === port)?.to ?? null;
      if (oldTarget !== target) operations.push({ type: 'exit', nodeId: node.id, port, target });
    }
  }
  const command: SessionEditorCommand = { type: 'session.edit', base, operations };
  if (!equal(applySessionEditorCommand(base, scope, command), next)) throw new Error('命令包含允许接线范围以外的更改。');
  return command;
}

/** Defense at the controller boundary, including stale commands and locks acquired after a click. */
export function applySessionEditorCommand(solution: DraftSolution, scope: LoopScope, command: SessionEditorCommand, readOnly = false): DraftSolution {
  if (readOnly) throw new Error('方案已锁定。');
  if (!equal(solution, command.base)) throw new Error('方案已更新，请重新选择端口。');
  return command.operations.reduce((next, op) => {
    if (op.type === 'predicate') return setPredicate(next, scope, op.nodeId, op.optionId);
    if (op.type === 'exit') return op.target === null
      ? disconnect(next, scope, { nodeId: op.nodeId, kind: 'exit', port: op.port })
      : connect(next, scope, { nodeId: op.nodeId, kind: 'exit', port: op.port }, { nodeId: op.target, kind: 'entry', port: 'enter' }, true);
    const target = { nodeId: op.nodeId, kind: 'input' as const, port: op.port };
    if (op.value === null) return disconnect(next, scope, target);
    if (op.value.kind === 'output') return connect(next, scope, { nodeId: op.value.nodeId, kind: 'output', port: op.value.port }, target, true);
    const reference = scope.references?.find(r => equal(r.ref, op.value));
    if (!reference) throw new Error('数据来源不在本轮范围。');
    return connect(next, scope, { referenceId: reference.id }, target, true);
  }, solution);
}
