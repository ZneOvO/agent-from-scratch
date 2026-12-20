import type { Diagnostic, EdgeSpec, FlowSpec, InputRef, NodeSpec } from '@agent-learning/contracts';
import { diagnostic } from './graph';

const compareText = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

export interface ArrangedFlow {
  flow: FlowSpec;
  /** 插进流程的每一份 → 方案里的原组件。只用一回的不改编号，用到两回以上的编号写成 `原编号:用它的组件`。 */
  copies: Record<string, string>;
  /** 没有做事的组件要用的只给数据组件：这次不跑，已经从流程里拿掉。 */
  unused: string[];
  /** 新加的执行线（串内和串尾到使用者）。原来的线顺序不变，只是指向可能改成了串头。 */
  inserted: EdgeSpec[];
  diagnostics: Diagnostic[];
}

/**
 * 排数据组件：方案里只给数据的组件不接执行线。对每个做事的组件，顺着它的数据输入往回找要用的只给数据组件，
 * 按依赖排好，插在它前面：原来指向它的执行线改指向这一串的头，串尾接到它。同一个组件被两处用到就各做一份，
 * 所以“谁要用就在谁动手前现做一份”，循环里每圈都重新做。
 *
 * 只排“没接任何执行线”的只给数据组件；已经在执行线上的（旧会话页方案）原样不动。返回的 edges 里，
 * 前 flow.edges.length 根与原来一一对应，调用方可以据此维护自己的来源表。
 */
export function arrangeDataComponents(flow: FlowSpec, dataOnly: (node: NodeSpec) => boolean): ArrangedFlow {
  const touched = new Set(flow.edges.flatMap(edge => [edge.from, edge.to]));
  const floating = new Map(flow.nodes.filter(node => dataOnly(node) && !touched.has(node.id) && node.id !== flow.entryNodeId).map(node => [node.id, node]));
  if (!floating.size) return { flow, copies: {}, unused: [], inserted: [], diagnostics: [] };
  const diagnostics: Diagnostic[] = [];
  const producers = (node: NodeSpec) => [...new Set(Object.values(node.inputs).flatMap(ref => ref.kind === 'output' && floating.has(ref.nodeId) ? [ref.nodeId] : []))];
  const acting = flow.nodes.filter(node => !floating.has(node.id));
  const chains = new Map<string, string[]>(), users = new Map<string, string[]>(), cyclic = new Set<string>();
  for (const consumer of acting) {
    const needed = new Set<string>();
    const visit = (id: string) => { if (needed.has(id)) return; needed.add(id); producers(floating.get(id)!).forEach(visit); };
    producers(consumer).forEach(visit);
    if (!needed.size) continue;
    // Same tie-breaking as the data-order canvas compile: everything ready at once, sorted by id.
    const order: string[] = [], done = new Set<string>();
    while (order.length < needed.size) {
      const ready = [...needed].filter(id => !done.has(id) && producers(floating.get(id)!).every(p => done.has(p))).sort(compareText);
      if (!ready.length) { for (const id of needed) if (!done.has(id)) cyclic.add(id); break; }
      for (const id of ready) { order.push(id); done.add(id); }
    }
    chains.set(consumer.id, order);
    for (const id of order) users.set(id, [...(users.get(id) ?? []), consumer.id]);
  }
  for (const id of [...cyclic].sort(compareText)) diagnostics.push({ ...diagnostic('DATA_CYCLE', ['nodes', id], 'Data-only components form a cycle'), nodeId: id });
  if (diagnostics.length) return { flow, copies: {}, unused: [], inserted: [], diagnostics };

  const name = (id: string, consumer: string) => (users.get(id)?.length ?? 0) > 1 ? `${id}:${consumer}` : id;
  const remap = (inputs: NodeSpec['inputs'], consumer: string): NodeSpec['inputs'] => Object.fromEntries(Object.entries(inputs).map(([port, ref]): [string, InputRef] => [port, ref.kind === 'output' && floating.has(ref.nodeId) ? { ...ref, nodeId: name(ref.nodeId, consumer) } : ref]));
  const nodes: NodeSpec[] = [], copies: Record<string, string> = {}, inserted: EdgeSpec[] = [], head = new Map<string, string>();
  for (const node of acting) {
    const chain = chains.get(node.id) ?? [];
    for (const id of chain) { const copy = { ...structuredClone(floating.get(id)!), id: name(id, node.id) }; copy.inputs = remap(copy.inputs, node.id); nodes.push(copy); copies[copy.id] = id; }
    nodes.push(chain.length ? { ...node, inputs: remap(node.inputs, node.id) } : node);
    if (!chain.length) continue;
    const ids = [...chain.map(id => name(id, node.id)), node.id];
    head.set(node.id, ids[0]!);
    for (let i = 0; i < ids.length - 1; i++) inserted.push({ from: ids[i]!, exit: 'next', to: ids[i + 1]! });
  }
  const edges = [...flow.edges.map(edge => head.has(edge.to) ? { ...edge, to: head.get(edge.to)! } : edge), ...inserted];
  const unused = [...floating.keys()].filter(id => !users.has(id)).sort(compareText);
  return { flow: { entryNodeId: head.get(flow.entryNodeId) ?? flow.entryNodeId, nodes, edges }, copies, unused, inserted, diagnostics };
}
