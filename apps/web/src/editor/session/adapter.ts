// 画布上改了一下，写成一条命令，存草稿的地方照同一个范围再核对一遍，才写进方案。
import type { DraftSolution, FlowSpec, InputRef, NodeSpec, PortDefinition } from '@agent-learning/contracts';
import { isDataOnlyKind, teachingComponent } from '../../../../../packages/capabilities/src';
import type { QuantityLimits } from '../../../../../packages/capabilities/src';
import { orderCards, restoredCard } from '../../../../../packages/levels/src/session-roles';
import { connect, disconnect, setPredicate } from '../session-canvas/connect';
import type { LoopScope, Port } from '../session-canvas/connect';

/** 能加、能删哪些组件。不给就一样都不能动。 */
export interface CardScope {
  /** 这一关能拿的几种，每种最多几张（画布上一共）。 */
  readonly limits: QuantityLimits;
  /** 前面的关带来的，不能删。 */
  readonly brought: readonly string[];
}
/** 接线的范围，加上能加、能删哪些组件。 */
export type WiringScope = LoopScope & { readonly cards?: CardScope };
export type SessionEditScope = Omit<WiringScope, 'definitions'>;
export type SessionEditOperation =
  | { type: 'add'; node: NodeSpec }
  | { type: 'remove'; nodeId: string }
  | { type: 'input'; nodeId: string; port: string; value: InputRef | null }
  | { type: 'exit'; nodeId: string; port: string; target: string | null }
  | { type: 'predicate'; nodeId: string; optionId: string };
/** Caller persists the returned command against this exact base, then supplies the new solution. */
export interface SessionEditorCommand { type: 'session.edit'; base: DraftSolution; operations: SessionEditOperation[] }
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const flowOf = (solution: DraftSolution) => solution.agents[0]!.flow;
/** 方案说的是不是同一回事：组件、线谁写在前面不算，别的一个字都不能差。 */
function sameSolution(a: DraftSolution, b: DraftSolution) {
  const plain = (solution: DraftSolution) => {
    const copy = structuredClone(solution), flow = flowOf(copy);
    flow.nodes = flow.nodes.map(node => ({ ...node, inputs: Object.fromEntries(Object.entries(node.inputs).sort(([left], [right]) => left < right ? -1 : 1)) })).sort((left, right) => left.id < right.id ? -1 : 1);
    flow.edges = flow.edges.map(({ from, exit, to }) => ({ from, exit, to })).sort((left, right) => `${left.from} ${left.exit}` < `${right.from} ${right.exit}` ? -1 : 1);
    return copy;
  };
  return equal(plain(a), plain(b));
}
/** 学习者拿出来的那张卡，口都能接。 */
function withCard(scope: WiringScope, node: NodeSpec): WiringScope {
  const definition = scope.definitions.find(item => item.id === node.kind && item.version === node.version);
  if (!definition) throw new Error(`找不到组件 ${node.kind}。`);
  const port = (kind: Port['kind']) => ({ name }: Pick<PortDefinition, 'name'>): Port => ({ nodeId: node.id, kind, port: name });
  const control = isDataOnlyKind(node.kind) ? [] : [port('entry')({ name: 'enter' }), ...definition.exits.map(name => port('exit')({ name }))];
  return { ...scope, visibleNodeIds: [...scope.visibleNodeIds, node.id], editablePorts: [...scope.editablePorts, ...control, ...definition.inputs.map(port('input')), ...definition.outputs.map(port('output'))] };
}
function addCard(solution: DraftSolution, scope: WiringScope, node: NodeSpec): DraftSolution {
  const flow = flowOf(solution), limit = scope.cards?.limits[node.kind] ?? 0, title = teachingComponent(node.kind, '2.0.0')?.title ?? node.kind;
  if (!limit) throw new Error(`这一关不能加“${title}”。`);
  if (flow.nodes.filter(item => item.kind === node.kind).length >= limit) throw new Error(`“${title}”最多放 ${limit} 张。`);
  // 斜杠和冒号留给系统自己拆出来的几块，学习者的卡用了会认错。
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(node.id) || flow.nodes.some(item => item.id === node.id)) throw new Error('这张卡的编号不能用。');
  if (!equal(node, restoredCard(flow as { nodes: NodeSpec[] }, node.kind, node.id, node.config))) throw new Error('刚拿出来的卡不能带着别的设置。');
  const next = structuredClone(solution); flowOf(next).nodes.push(structuredClone(node)); return next;
}
/** 删一张，连在它身上的线一起删。 */
function removeCard(solution: DraftSolution, scope: WiringScope, nodeId: string): DraftSolution {
  const node = flowOf(solution).nodes.find(item => item.id === nodeId);
  if (!node || !scope.cards || scope.cards.limits[node.kind] === undefined || scope.cards.brought.includes(nodeId)) throw new Error('这张卡这一关不用删。');
  const next = structuredClone(solution), flow = flowOf(next);
  flow.nodes = flow.nodes.filter(item => item.id !== nodeId); flow.edges = flow.edges.filter(edge => edge.from !== nodeId && edge.to !== nodeId);
  for (const item of flow.nodes) item.inputs = Object.fromEntries(Object.entries(item.inputs).filter(([, ref]) => ref.kind !== 'output' || ref.nodeId !== nodeId));
  return next;
}

export function wiringCommand(base: DraftSolution, next: DraftSolution, scope: WiringScope): SessionEditorCommand {
  const operations: SessionEditOperation[] = [], after = flowOf(next), known = new Set(flowOf(base).nodes.map(node => node.id)), left = new Set(after.nodes.map(node => node.id));
  // 先删、再加，剩下的才是改线：跟着卡一起没了的线，不用再说一遍。
  let settled = base, wider = scope;
  for (const node of flowOf(base).nodes) if (!left.has(node.id)) { if (!scope.cards) throw new Error('编辑器不能增删组件。'); settled = removeCard(settled, scope, node.id); operations.push({ type: 'remove', nodeId: node.id }); }
  for (const node of after.nodes) if (!known.has(node.id)) { if (!scope.cards) throw new Error('编辑器不能增删组件。'); const card = { ...structuredClone(node), inputs: {} } as NodeSpec; settled = addCard(settled, wider, card); wider = withCard(wider, card); operations.push({ type: 'add', node: card }); }
  const before = flowOf(settled);
  for (const node of before.nodes) {
    const changed = after.nodes.find(n => n.id === node.id)!;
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
  if (!sameSolution(applySessionEditorCommand(base, scope, command), next)) throw new Error('命令包含允许接线范围以外的更改。');
  return command;
}

/** Defense at the controller boundary, including stale commands and locks acquired after a click. */
export function applySessionEditorCommand(solution: DraftSolution, given: WiringScope, command: SessionEditorCommand, readOnly = false): DraftSolution {
  if (readOnly) throw new Error('方案已锁定。');
  if (!equal(solution, command.base)) throw new Error('方案已更新，请重新选择端口。');
  let scope = given;
  const applied = command.operations.reduce((next, op) => {
    if (op.type === 'add') { const added = addCard(next, scope, op.node); scope = withCard(scope, op.node); return added; }
    if (op.type === 'remove') return removeCard(next, scope, op.nodeId);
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
  // 学习者自己拿组件的关：排成固定的先后，见 orderCards。
  if (scope.cards && command.operations.length) orderCards(flowOf(applied) as FlowSpec);
  return applied;
}
