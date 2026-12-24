// 旧存档：以前有哪些帮手写在单独一个“帮手名册”组件（agents.roster）里，接在系统提示和 Tool Use 中间。
// 现在帮手卡存在 Tool Use 2.2.0 自己的设置里。打开旧方案时把名册里的卡搬过去，系统提示接回原来那一段，名册拿掉。
import { EMPTY_ROSTER, TOOL_USE_DELEGATE_VERSION } from '@agent-learning/contracts';
import type { FlowSpec, InputRef, NodeSpec } from '@agent-learning/contracts';

const OLD_ROSTER = 'agents.roster', OLD_PORT = 'helpers';
const isDelegating = (node: NodeSpec) => node.kind === 'tools.execute' && node.version === TOOL_USE_DELEGATE_VERSION;
export function withoutOldRoster(flow: FlowSpec): FlowSpec {
  const old = flow.nodes.filter(node => node.kind === OLD_ROSTER), stale = flow.nodes.some(node => isDelegating(node) && (!('helpers' in node.config) || OLD_PORT in node.inputs));
  if (!old.length && !stale) return flow;
  const next = structuredClone(flow), rosters = new Map(old.map(node => [node.id, node]));
  const wired = next.nodes.filter(isDelegating).map(node => node.inputs[OLD_PORT]).find(ref => ref?.kind === 'output' && rosters.has(ref.nodeId));
  const cards = (wired?.kind === 'output' ? rosters.get(wired.nodeId) : old[0])?.config ?? {};
  /** 名册只是把系统提示往后传：谁接着它，改接它前面那一段。 */
  const before = (ref: InputRef | undefined, seen = new Set<string>()): InputRef | undefined => {
    if (ref?.kind !== 'output' || !rosters.has(ref.nodeId)) return ref;
    if (ref.port !== 'system' || seen.has(ref.nodeId)) return undefined;
    return before(rosters.get(ref.nodeId)!.inputs.system, seen.add(ref.nodeId));
  };
  next.nodes = next.nodes.filter(node => !rosters.has(node.id));
  for (const node of next.nodes) {
    node.inputs = Object.fromEntries(Object.entries(node.inputs).flatMap(([port, ref]) => { const kept = isDelegating(node) && port === OLD_PORT ? undefined : before(ref); return kept ? [[port, kept]] : []; }));
    if (isDelegating(node)) node.config = { ...structuredClone(EMPTY_ROSTER), ...structuredClone(cards), ...node.config } as NodeSpec['config'];
  }
  // 更早的方案里名册还排在执行线上：前后两根接成一根。
  for (const id of rosters.keys()) {
    const after = next.edges.find(edge => edge.from === id)?.to;
    next.edges = next.edges.flatMap(edge => edge.from === id ? [] : edge.to !== id ? [edge] : after ? [{ ...edge, to: after }] : []);
    if (next.entryNodeId === id && after) next.entryNodeId = after;
  }
  return next;
}
