import type { CanvasGraph, CanvasEditorState, TeachingComponent } from '@agent-learning/contracts';
import { canvasBounds } from './routing';
import type { NodeBounds, RoutingResult } from './routing';
import { nodeGeometry, projectNodes } from './geometry';
import type { CanvasPoint, GeometryMap } from './geometry';
import { settleColumn } from './module-layout';
import { clearOf } from './curves';
import type { Box } from './curves';

/** FLOW_GAP：左右挨着、中间要走线的两张卡之间留多宽。 */
const COLUMN_GAP = 54, ROW_GAP = 42;
export const FLOW_GAP = 72;
/** 新拿的卡离别的卡至少这么远。 */
export const ROOM = 16;
/** 地方不够时，列和列之间最窄收到多少；至少留几列，再挤也不往下叠。 */
const TIGHT_GAP = 48, FEWEST_COLUMNS = 5;
/** 会话关二十来张卡：固定最多六列，列和列之间还能再收一点。 */
const SESSION_COLUMNS = 6, SESSION_GAP = 34;
/** 多给一列的时候，列和列之间最少留这么宽：再窄，线绕不过去，会从卡片底下斜穿。 */
const SPREAD_GAP = 46;
/** 会话关整理以后大约缩到多少：照它算横着能放多宽，空隙别留太大。 */
export const SESSION_ZOOM = 0.67;
/** 1920×1080 的屏幕上，组件箱和引导都开着，横着用得上的有多宽。还不知道画布多大的时候照它排。 */
export const SESSION_WIDTH = 1268;
/** 模块收好以后卡少了一半多，能画大一点：照这个大小算横着能放多宽。 */
export const MODULE_ZOOM = 0.71;

/** 卡的上面、下面、两边，还有不属于卡片的东西占着多少。 */
export interface CardSkirt { readonly top: number; readonly bottom: number; readonly side: number }
/**
 * 选中的卡上面有小工具条，能收进模块的下面还有按钮（canvas.css 的 .canvas-node-actions、.canvas-join）。它们不跟着画布缩小，照缩放换算；
 * 按钮照引导叫他点的那种大的算，名字最长的宽 178。
 */
export const cardSkirt = (width: number, zoom: number, button: boolean): CardSkirt => ({ top: 8 + 36 / zoom, bottom: button ? 18 + 34 / zoom : 0, side: Math.max(0, ((button ? 178 : 112) / zoom - width) / 2) });
export const NO_SKIRT: CardSkirt = { top: 0, bottom: 0, side: 0 };
/** Clicking adds near the current view; existing entities never move as a side effect. */
export function availablePosition(graph: CanvasGraph, positions: CanvasEditorState['positions'], component: TeachingComponent, origin: CanvasPoint, projection = projectNodes(graph), size = nodeGeometry(component.ports, component.title), visibleWidth = Infinity): CanvasPoint {
  const bounds = canvasBounds(graph, positions, projection);
  const columns = Math.max(1, Math.min(5, Math.floor((visibleWidth + COLUMN_GAP) / (size.width + COLUMN_GAP))));
  for (let row = 0; row <= bounds.length; row++) for (let column = 0; column < columns; column++) {
    const point = { x: origin.x + column * (size.width + COLUMN_GAP), y: origin.y + row * (size.height + ROW_GAP) };
    if (bounds.every(r => point.x + size.width + 26 <= r.x || point.x >= r.x + r.width + 26 || point.y + size.height + 26 <= r.y || point.y >= r.y + r.height + 26)) return point;
  }
  return { x: origin.x, y: Math.max(origin.y, ...bounds.map(r => r.y + r.height)) + ROW_GAP };
}
/**
 * 在看得见的地方（seen）给几张卡找一排空位，挑离 near 最近、压着的线最少的；返回最左边那张的左上角。sizes 头一个是现在要放的，后面是接着可能要拿的，
 * 一起算进去，后拿的才挨得着。preferred 是第一张单独放得下的预定位置，整排放得下就沿用。挪了也放不下一排时仍保留它。
 */
export function rowSpot(bounds: readonly Box[], wires: readonly (readonly CanvasPoint[])[], sizes: readonly { width: number; height: number }[], seen: Box, near: CanvasPoint, preferred?: CanvasPoint): CanvasPoint | undefined {
  for (let count = sizes.length; count > 0; count--) {
    if (preferred && count < sizes.length) return preferred;
    const row = sizes.slice(0, count), width = row.reduce((sum, size) => sum + size.width, 0) + (count - 1) * FLOW_GAP, height = Math.max(...row.map(size => size.height));
    const right = seen.x + seen.width - width, bottom = seen.y + seen.height - height; if (right < seen.x || bottom < seen.y) continue;
    const inside = (value: number, low: number, high: number) => value >= low && value <= high;
    const xs = [seen.x, right, ...bounds.flatMap(b => [b.x, b.x + b.width + FLOW_GAP, b.x - width - FLOW_GAP])].filter(x => inside(x, seen.x, right)), ys = [seen.y, bottom, ...bounds.flatMap(b => [b.y, b.y + b.height + ROOM, b.y - height - ROOM])].filter(y => inside(y, seen.y, bottom));
    // 左右挨着的，中间要留出走线的地方。
    const free = (p: CanvasPoint) => bounds.every(b => p.x + width + SESSION_GAP <= b.x || p.x >= b.x + b.width + SESSION_GAP || p.y + height + ROOM <= b.y || p.y >= b.y + b.height + ROOM);
    if (preferred && inside(preferred.x, seen.x, right) && inside(preferred.y, seen.y, bottom) && free(preferred)) return preferred;
    const cost = (p: CanvasPoint) => Math.hypot(p.x - near.x, p.y - near.y) + 80 * wires.filter(line => !clearOf(line, [{ ...p, width, height }])).length;
    const best = xs.flatMap(x => ys.map(y => ({ x, y }))).filter(free).map(point => ({ point, cost: cost(point) })).sort((a, b) => a.cost - b.cost)[0];
    if (best) return best.point;
  }
  return preferred;
}
/** 在 anchor 左边腾出放一张卡的位置：anchor 和它右边的一起往右挪同样远，左边的不动。本来就放得下就谁也不挪。
 * moved 是要挪的几张卡的新位置，shift 是挪了多远。 */
export function roomOnLeft(bounds: readonly NodeBounds[], anchor: NodeBounds, size: { width: number; height: number }): { point: CanvasPoint; moved: CanvasEditorState['positions']; shift: number } {
  const beside = bounds.filter(b => b.x < anchor.x && b.y < anchor.y + size.height + 16 && b.y + b.height + 16 > anchor.y);
  const x = Math.max(anchor.x - size.width - FLOW_GAP, ...beside.map(b => b.x + b.width + FLOW_GAP)), shift = Math.max(0, x + size.width + FLOW_GAP - anchor.x);
  return { point: { x, y: anchor.y }, moved: shift ? Object.fromEntries(bounds.filter(b => b.x >= anchor.x).map(b => [b.id, { x: b.x + shift, y: b.y }])) : {}, shift };
}
/** 会话关一列里谁在上面，数字小的在上；没写的算 4。 */
const SESSION_LANES: Readonly<Record<string, number>> = { 'branch.tools': 0, 'llm.call': 0, 'history.loop': 0, 'module.context': -1, 'module.answer': 0, 'module.compaction': 0, 'session.readSupplements': 1, 'session.nextTask': 2, output: 3, 'session.load': 4, 'tools.define': 4, 'tools.execute': 5, 'module.tools': 5 };
interface FlowLink { from: string; to: string; out?: string; in?: string; control?: boolean }
/** 线还没接全时谁先谁后：和接好以后的先后一样。 */
const FLOW_RANK: Readonly<Record<string, number>> = { 'input.current': 0, 'input.history': 0, 'system.prompt': 0, 'tools.define': 1, 'messages.build': 1, 'history.loop': 2, 'llm.call': 3, 'branch.tools': 4, 'tools.execute': 4, 'round.context': 5, 'round.append': 5, 'session.load': 0, 'session.save': 5, 'session.readSupplements': 6, 'session.nextTask': 7, output: 8, 'tools.permissions': 3, 'module.context': 1, 'module.compaction': 2, 'module.tools': 5, 'module.answer': 5 };
/** 自己就是源头，不等谁给数据。 */
const SOURCES: readonly string[] = ['input.current', 'input.history', 'system.prompt', 'tools.define', 'session.load', 'tools.permissions'];
/** 收好的模块是一张模块卡（module-display.ts），会话的几样都在里面：和它们一样看执行线。 */
const isModule = (kind: string) => kind.startsWith('module.');
const isSession = (kind: string) => kind.startsWith('session.') || isModule(kind) && kind !== 'module.context';
/** 只往提示词里接一段的两样：第七关的“Skill 清单”、第八关的“长期记忆”。 */
const PLUGS: readonly string[] = ['skills.list', 'memory.notes'];
/** 会话关的画布：放着会话组件的。第 1–4 关的组件箱里没有它们，排法不变。 */
const inSession = (graph: CanvasGraph) => graph.nodes.some(n => isSession(n.kind));
/**
 * 跟着别的卡放、自己不占一列的：“更新本轮上下文”叠在给它东西的那张下面，“本轮新增上下文”放在循环历史下面。
 * 取资料那条路上的“读取补充”叠在它前面那张“保存会话”下面：它后面就转回左边了，不用再占一列。
 * 第六关自己拿的几张也跟着放，排在最下面：检查用量、划分历史在循环历史下面，写摘要的 LLM Call 在主流程那张下面，应用摘要在 Tool Use 下面。
 * 返回“谁下面跟着哪几张”。还没接线的、画布上没有循环历史的，不跟，和别的卡一样排。
 */
function followers(graph: CanvasGraph): Map<string, string[]> {
  const home = graph.nodes.find(n => n.kind === 'history.loop')?.id, under = new Map<string, string[]>();
  const kinds = new Map(graph.nodes.map(n => [n.id, n.kind])), afterTools = new Set(graph.nodes.filter(n => n.kind === 'tools.execute').map(n => n.id));
  for (let grown = true; grown;) { grown = false; for (const e of graph.edges) if (e.kind === 'control' && e.to.port === 'enter' && afterTools.has(e.from.nodeId) && !afterTools.has(e.to.nodeId)) { afterTools.add(e.to.nodeId); grown = true; } }
  for (const n of graph.nodes) {
    const host = n.kind === 'round.context' ? home : n.kind === 'round.append' ? graph.edges.find(e => e.kind === 'data' && e.to.nodeId === n.id)?.from.nodeId
      : n.kind === 'session.readSupplements' && afterTools.has(n.id) ? graph.edges.find(e => e.kind === 'control' && e.to.nodeId === n.id && afterTools.has(e.from.nodeId) && kinds.get(e.from.nodeId) === 'session.save')?.from.nodeId : undefined;
    if (host && graph.nodes.some(item => item.id === host)) under.set(host, [...(under.get(host) ?? []), n.id]);
  }
  const execute = graph.nodes.find(n => n.kind === 'tools.execute')?.id, main = graph.edges.find(e => e.kind === 'data' && e.to.nodeId === execute && kinds.get(e.from.nodeId) === 'llm.call')?.from.nodeId;
  const hosts: Readonly<Record<string, string | undefined>> = { 'context.check': home, 'context.split': home, 'llm.call': main, 'context.update': execute };
  if (home) for (const kind of Object.keys(hosts)) for (const n of graph.nodes) if (n.kind === kind && hosts[kind] && n.id !== main) under.set(hosts[kind], [...(under.get(hosts[kind]) ?? []), n.id]);
  return under;
}
/**
 * “上下文组装”没收着的时候，“系统提示 → Skill 清单 → 长期记忆 → 消息组装”一张一列就占了四列，后面的全挤成一长条。
 * 中间这几张和“消息组装”放同一列，照先后叠在它上面。返回叠在哪张上面、从上往下是哪几张；一张都没有是 null。
 */
function plugsOver(graph: CanvasGraph): { readonly on: string; readonly ids: readonly string[] } | null {
  const on = graph.nodes.find(n => n.kind === 'messages.build')?.id, kinds = new Map(graph.nodes.map(n => [n.id, n.kind])), ids: string[] = [];
  for (let id = on; id;) { const from = graph.edges.find(e => e.kind === 'data' && e.to.nodeId === id && e.to.port === 'system')?.from.nodeId; id = from && !ids.includes(from) && PLUGS.includes(kinds.get(from)!) ? from : undefined; if (id) ids.unshift(id); }
  return on && ids.length ? { on, ids } : null;
}
/** 收好的“上下文压缩”叠在循环历史上面：它前面后面都挨着循环历史，自己占一列的话，一屏就放不下了。 */
function compactionOver(graph: CanvasGraph): { readonly on: string; readonly ids: readonly string[] } | null {
  const on = graph.nodes.find(n => n.kind === 'history.loop')?.id, ids = graph.nodes.filter(n => n.kind === 'module.compaction').map(n => n.id);
  return on && ids.length ? { on, ids } : null;
}
/** 排列只看数据线。接回循环历史“新增上下文”的那根属于下一圈，不算。
 * 会话关的组件靠执行线排先后：一头是它们的，执行线也算。lead 说一张跟着别人放的卡，算在谁身上。
 * 接到一半的画布，照 FLOW_RANK 补上前后关系：没人给它数据的，排在前一级后面；还没递出去的，排在后一级前面。 */
function flowLinks(graph: CanvasGraph, whole: CanvasGraph, lead: (id: string) => string): FlowLink[] {
  const ids = new Set(graph.nodes.map(n => n.id));
  const data = graph.edges.filter(e => e.kind === 'data' && ids.has(e.from.nodeId) && ids.has(e.to.nodeId));
  const links: FlowLink[] = data.filter(e => e.to.port !== 'update').map(e => ({ from: e.from.nodeId, to: e.to.nodeId, out: e.from.port, in: e.to.port }));
  // 叠在“消息组装”上面的那几张，前面接着谁，就算谁接着“消息组装”。
  for (const e of graph.edges) if (e.kind === 'data' && ids.has(e.from.nodeId) && e.to.port === 'system' && ![e.to.nodeId, e.from.nodeId].includes(lead(e.to.nodeId))) links.push({ from: e.from.nodeId, to: lead(e.to.nodeId), out: e.from.port, in: 'system' });
  if (inSession(whole)) {
    const byRoute = new Set(whole.nodes.filter(n => isSession(n.kind) || n.kind === 'round.append').map(n => n.id)), own = (id: string) => lead(id) === id;
    for (const e of whole.edges) if (e.kind === 'control' && e.to.port === 'enter' && (byRoute.has(e.from.nodeId) || byRoute.has(e.to.nodeId)) && lead(e.from.nodeId) !== lead(e.to.nodeId))
      links.push({ from: lead(e.from.nodeId), to: lead(e.to.nodeId), ...(own(e.from.nodeId) ? { out: e.from.port } : {}), ...(own(e.to.nodeId) ? { in: e.to.port } : {}) });
  }
  // 接了线的会话组件，先后看线；一根都没接的才照 FLOW_RANK 摆。
  const wired = new Set(graph.edges.flatMap(e => [e.from.nodeId, e.to.nodeId]));
  const given = new Set(links.map(link => link.to)), giving = new Set([...data.map(e => e.from.nodeId), ...links.map(link => link.from)]), ranked = graph.nodes.flatMap(n => { const rank = FLOW_RANK[n.kind]; return rank === undefined || isSession(n.kind) && wired.has(n.id) ? [] : [{ id: n.id, rank, source: SOURCES.includes(n.kind) }]; });
  for (const { id, rank, source } of ranked) {
    const before = Math.max(...ranked.map(n => n.rank).filter(value => value < rank)), after = Math.min(...ranked.map(n => n.rank).filter(value => value > rank));
    for (const other of ranked) if (other.rank === before && !source && !given.has(id)) links.push({ from: other.id, to: id }); else if (other.rank === after && !giving.has(id)) links.push({ from: id, to: other.id });
  }
  return links;
}
/** Stable data-flow order. A cycle is entered at its first node in document order. */
function flowOrder(graph: CanvasGraph, links: readonly FlowLink[]) {
  const outgoing = new Map(graph.nodes.map(n => [n.id, [] as string[]]));
  const incoming = new Map(graph.nodes.map(n => [n.id, 0]));
  for (const { from, to } of links) { outgoing.get(from)!.push(to); incoming.set(to, incoming.get(to)! + 1); }
  const ready = graph.nodes.filter(n => !incoming.get(n.id)).map(n => n.id), seen = new Set<string>();
  while (seen.size < graph.nodes.length) {
    const id = ready.shift() ?? graph.nodes.find(n => !seen.has(n.id))!.id;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const target of outgoing.get(id)!) {
      incoming.set(target, incoming.get(target)! - 1);
      if (!incoming.get(target)) ready.push(target);
    }
  }
  return [...seen];
}
const groupLinks = (links: readonly FlowLink[], end: 'from' | 'to') => { const groups = new Map<string, FlowLink[]>(); for (const link of links) groups.set(link[end], [...(groups.get(link[end]) ?? []), link]); return groups; };
/** 先按依赖分层。接到一半的图里也可能有环，回边不参与决定先后。 */
function layers(graph: CanvasGraph, all: FlowLink[]) {
  const order = flowOrder(graph, all), rank = new Map(order.map((id, i) => [id, i]));
  const links = all.filter(link => rank.get(link.from)! < rank.get(link.to)!), into = groupLinks(links, 'to'), outOf = groupLinks(links, 'from');
  const depth = new Map<string, number>();
  for (const id of order) depth.set(id, Math.max(0, ...(into.get(id) ?? []).map(link => depth.get(link.from)! + 1)));
  return { order, links, into, outOf, depth };
}

/** 改接执行线的间隙，用同一份数据的去向保留相邻位置。只影响排序，两端只要有一端已经接线就按原线走。 */
function keepNeighbors(links: FlowLink[], kind: ReadonlyMap<string, string>) {
  const beside = (from: string | undefined, out: string, to: string | undefined) => {
    if (!from || !to || links.some(l => l.control && (l.to === to || l.from === from && l.out === out))) return;
    links.push({ from, out, to, in: 'enter', control: true });
  };
  const data = links.filter(l => !l.control);
  const free = [...kind.keys()].filter(id => !data.some(l => l.from === id) && ['messages.build', 'module.context'].includes(kind.get(id)!));
  const history = [...kind.keys()].filter(id => kind.get(id) === 'history.loop' && !data.some(l => l.to === id && l.in === 'initial'));
  if (free.length === 1 && history.length === 1) links.push({ from: free[0]!, out: 'messages', to: history[0]!, in: 'initial' });
  // 消息直接给模型，执行线中间可能还要经过一次压缩检查。
  const checks = [...kind.keys()].filter(id => kind.get(id) === 'module.compaction' || kind.get(id) === 'context.check');
  const check = checks.length === 1 ? checks[0] : undefined;
  for (const { from, to } of data) {
    if (kind.get(to) === 'round.append') beside(from, 'next', to);
    if (kind.get(from) === 'history.loop' && kind.get(to) === 'llm.call') {
      beside(from, 'next', check ?? to);
      if (check) beside(check, 'under', to);
    }
  }
  for (const { from, to, out } of data) if (kind.get(to) === 'branch.tools') {
    const peers = data.filter(l => l.from === from);
    beside(peers.find(l => kind.get(l.to) === 'round.append')?.to, 'next', to);
    beside(to, 'true', peers.find(l => l.out === out && l.to !== to && kind.get(l.to) !== 'branch.tools')?.to);
    const answer = peers.find(l => kind.get(l.to) === 'module.answer')?.to;
    const output = peers.find(l => kind.get(l.to) === 'output')?.to;
    beside(to, 'false', answer ?? output);
    if (answer) beside(answer, 'done', output);
  }
}
/** 执行线决定读图的方向。回到“再次执行”的线属于下一圈，不把它算作起点的前置步骤。
 * 圆口仍参与排序，比如收件夹和已组装的消息都要放在循环历史左边。 */
function arrangeFlow(graph: CanvasGraph, projection: GeometryMap) {
  const kind = new Map(graph.nodes.map(node => [node.id, node.kind]));
  const forward = graph.edges.filter(edge => kind.has(edge.from.nodeId) && kind.has(edge.to.nodeId) && edge.to.port !== 'repeat');
  // 把紫线全拆掉再接的间隙，仍然按现有数据线排。前三关的纯数据图保留原有的分步提示。
  const loop = graph.nodes.some(n => n.kind === 'history.loop' || n.kind === 'round.append' || n.kind === 'branch.tools');
  if (!forward.length || !loop && !forward.some(edge => edge.kind === 'control')) return;
  const links: FlowLink[] = forward.map(edge => ({ from: edge.from.nodeId, to: edge.to.nodeId, out: edge.from.port, in: edge.to.port, control: edge.kind === 'control' }));
  keepNeighbors(links, kind);
  const actions = new Set(links.flatMap(link => link.control ? [link.from, link.to] : []));
  const { order, into: incoming, outOf: outgoing, depth } = layers(graph, links);
  // 只给数据的卡贴着第一个用到它的组件。不因“文本”早已备好，就把回信出口提到判断前面。
  for (const id of order.toReversed()) {
    const users = outgoing.get(id);
    if (!actions.has(id) && users?.length) depth.set(id, Math.max(0, Math.min(...users.map(link => depth.get(link.to)!)) - 1));
  }
  // 试跑直线时，“本轮新增上下文”已经在收内容，却还没接到循环历史。先靠着第一张写入它的卡。
  const firstWrite = order.find(id => kind.get(id) === 'round.append');
  if (firstWrite) for (const id of order) {
    if (kind.get(id) === 'round.context' && !outgoing.has(id)) depth.set(id, depth.get(firstWrite)!);
  }
  const columns = Array.from({ length: Math.max(...depth.values()) + 1 }, (_, i) => order.filter(id => depth.get(id) === i)).filter(column => column.length);
  const size = (id: string) => projection.get(id)!;
  // 窗口只决定缩放，不决定列数。先按执行口摆好主线与各分支，再把只送数据的组件放到接收口附近。
  const socket = (id: string, name: string | undefined, side: 'input' | 'output') => size(id).ports.find(p => p.direction === side && p.name === name)?.y ?? size(id).height / 2;
  const tops = new Map<string, number>();
  const place = (ids: string[], want: (id: string) => number, gap: number) => {
    for (const [id, top] of settleColumn(ids.map(id => ({ id, want: want(id), height: size(id).height })), gap)) tops.set(id, top);
  };
  for (const column of columns) place(column.filter(id => actions.has(id)), id => {
    const prev = incoming.get(id)?.find(link => link.control && tops.has(link.from));
    if (!prev) return 0;
    const y = tops.get(prev.from)!, enter = socket(prev.from, 'enter', 'input');
    // 分支按出口的高低分开，右边各自的后续步骤与本支入口对齐。
    if (outgoing.get(prev.from)!.filter(link => link.control).length > 1) return y + socket(prev.from, prev.out, 'output') - enter;
    return y + enter - socket(id, prev.in, 'input');
  }, FLOW_GAP);
  for (const column of columns.toReversed()) {
    const main = column.filter(id => actions.has(id)), feeds = column.filter(id => !actions.has(id));
    place(feeds, id => {
      const use = outgoing.get(id)?.find(link => tops.has(link.to));
      return use ? tops.get(use.to)! + socket(use.to, use.in, 'input') - socket(id, use.out, 'output') : 0;
    }, ROW_GAP);
    if (!main.length || !feeds.length) continue;
    const bottom = Math.max(...main.map(id => tops.get(id)! + size(id).height));
    const lift = Math.max(0, bottom + ROW_GAP - Math.min(...feeds.map(id => tops.get(id)!)));
    for (const id of feeds) tops.set(id, tops.get(id)! + lift);
  }
  const top = Math.min(...tops.values()), positions: CanvasEditorState['positions'] = {};
  let x = 40;
  for (const column of columns) {
    for (const id of column) positions[id] = { x, y: 40 + tops.get(id)! - top };
    x += Math.max(...column.map(id => size(id).width)) + FLOW_GAP;
  }
  return positions;
}

/** 手动整理保留每一步，哪怕画布较窄。未引入执行线时仍按数据依赖排。 */
export function arrangeCanvas(whole: CanvasGraph, positions: CanvasEditorState['positions'], projection = projectNodes(whole), maxWidth = Infinity): CanvasEditorState['positions'] {
  return arrangeFlow(whole, projection) ?? compactLayout(whole, positions, projection, maxWidth);
}

/** 初次打开还不知道可用空间的会话及静态示意图使用紧凑排法。手动整理不会把执行链折回同一列。 */
export function compactLayout(whole: CanvasGraph, positions: CanvasEditorState['positions'], projection = projectNodes(whole), maxWidth = Infinity): CanvasEditorState['positions'] {
  if (!whole.nodes.length) return {};
  const under = followers(whole), dense = inSession(whole), over = dense ? plugsOver({ ...whole, nodes: whole.nodes.filter(n => ![...under.values()].flat().includes(n.id)) }) ?? compactionOver(whole) : null, following = new Set([...[...under.values()].flat(), ...over?.ids ?? []]), graph = { ...whole, nodes: whole.nodes.filter(n => !following.has(n.id)) };
  const withFollowers = (ids: readonly string[]): string[] => ids.flatMap(id => [...over?.on === id ? over.ids : [], id, ...withFollowers(under.get(id) ?? [])]);
  const leads = new Map(graph.nodes.flatMap(n => withFollowers([n.id]).map(id => [id, n.id] as const))), kindOf = new Map(whole.nodes.map(n => [n.id, n.kind]));
  const { order, links, into, outOf, depth } = layers(graph, flowLinks(graph, whole, id => leads.get(id) ?? id));
  for (const id of order) { const next = outOf.get(id); if (!into.has(id) && next) depth.set(id, Math.min(...next.map(link => depth.get(link.to)!)) - 1); }
  // 循环历史下面多了“划分历史”、上面叠了“上下文压缩”，第二列放不下了：工具定义挪到第一列。
  const moved = whole.nodes.some(n => n.kind === 'context.split' || n.kind === 'module.compaction') ? graph.nodes.filter(n => n.kind === 'tools.define').map(n => n.id) : []; for (const id of moved) depth.set(id, 0);
  const box = new Map(canvasBounds(whole, positions, projection).map(b => [b.id, b]));
  const widest = (ids: readonly string[]) => Math.max(0, ...withFollowers(ids).map(id => box.get(id)!.width));
  const columnsOf = (count: number) => Array.from({ length: count }, (_, column) => order.filter(id => Math.min(depth.get(id)!, count - 1) === column).sort((a, b) => depth.get(a)! - depth.get(b)!));
  let columns = columnsOf(Math.max(...depth.values()) + 1);
  /** 刚好放进 maxWidth 时，两列之间能留多宽。 */
  const spare = () => (maxWidth - columns.reduce((sum, ids) => sum + widest(ids), 0)) / Math.max(1, columns.length - 1);
  // 从第六关做完起，提示词那一段要是没收着，或者 Skill 清单、长期记忆还在外面，最左边一列就叠得太高：左边不收，多给一列。
  const spread = dense && (whole.nodes.some(n => PLUGS.includes(n.kind)) || whole.nodes.some(n => n.kind === 'messages.build') && whole.nodes.some(n => n.kind === 'context.split')), most = SESSION_COLUMNS + (spread ? 1 : 0);
  if (dense && !spread && columns.length > most) {
    // 列太多，先收最左边：只给隔壁一列东西的源头，叠进那一列。腾出来的一列留给右边，办完以后的几张不用全挤在最后。
    const left = order.filter(id => depth.get(id) === 0 && !moved.includes(id));
    if (left.every(id => outOf.has(id) && outOf.get(id)!.every(link => depth.get(link.to) === 1))) { for (const id of order) depth.set(id, Math.max(0, depth.get(id)! - 1)); columns = columnsOf(columns.length - 1); }
  }
  while (dense ? columns.length > most : columns.length > FEWEST_COLUMNS && spare() < TIGHT_GAP) columns = columnsOf(columns.length - 1);
  const gap = Math.floor(Math.max(spread ? SPREAD_GAP : dense ? SESSION_GAP : TIGHT_GAP, Math.min(FLOW_GAP, spare())));
  // 一列里谁在上面：看另一头的组件在第几行、接的是第几个端口。隔得远的线靠外。
  const row = new Map<string, number>(), number = () => { for (const ids of columns) ids.forEach((id, i) => row.set(id, i)); };
  const key = (id: string, side: 'in' | 'out') => {
    const ends = ((side === 'in' ? into : outOf).get(id) ?? []).map(link => {
      const other = side === 'in' ? link.from : link.to, port = side === 'in' ? link.out : link.in, card = projection.get(other)!;
      const at = card.ports.find(p => p.name === port && p.direction === (side === 'in' ? 'output' : 'input'));
      return row.get(other)! + (at ? at.y / card.height : 0.5) + Math.abs(depth.get(other)! - depth.get(id)!) / 100;
    });
    return ends.length ? ends.reduce((sum, value) => sum + value, 0) / ends.length : Infinity;
  };
  const sort = (ids: string[], side: 'in' | 'out') => { const keys = new Map(ids.map(id => [id, key(id, side)])); ids.sort((a, b) => Math.sign(keys.get(a)! - keys.get(b)!) || 0); number(); };
  number();
  for (const ids of columns.slice(1)) sort(ids, 'in');
  for (const ids of columns.toReversed()) if (ids.every(id => outOf.has(id))) sort(ids, 'out');
  if (dense) {
    // 寄出去的那条路在上面，取资料的那条在下面，实际输出在右下角。
    const sent = new Set(whole.edges.filter(e => e.kind === 'control' && e.from.port === 'false' && kindOf.get(e.from.nodeId) === 'branch.tools').map(e => e.to.nodeId));
    const lane = (id: string) => { const kind = kindOf.get(id)!; return kind === 'session.save' ? sent.has(id) ? 0 : 5 : SESSION_LANES[kind] ?? 4; };
    for (const ids of columns) ids.sort((a, b) => lane(a) - lane(b));
    number();
  }
  const tops = new Map<string, number>();
  const stack = (ids: readonly string[], from: number) => { let y = from; for (const id of withFollowers(ids)) { tops.set(id, y); y += box.get(id)!.height + ROW_GAP; } };
  const portY = (id: string, name: string | undefined, side: 'input' | 'output') => projection.get(id)!.ports.find(p => p.name === name && p.direction === side)?.y ?? box.get(id)!.height / 2;
  for (const ids of columns) if (ids.length === 1) stack(ids, 0);
  for (const ids of columns.toReversed()) {
    if (ids.length < 2) continue;
    const settled = links.filter(link => link.out && (ids.includes(link.from) ? tops.has(link.to) : ids.includes(link.to) && tops.has(link.from)));
    stack(ids, 0);
    const level = (link: FlowLink) => tops.get(link.to)! + portY(link.to, link.in, 'input') - tops.get(link.from)! - portY(link.from, link.out, 'output');
    const tilt = settled.map(link => ids.includes(link.from) ? level(link) : -level(link)), lowest = withFollowers(ids).at(-1)!, height = tops.get(lowest)! + box.get(lowest)!.height;
    stack(ids, tilt.length ? tilt.reduce((sum, value) => sum + value, 0) / tilt.length : (box.get(ids[0]!)!.height - height) / 2);
  }
  if (dense) {
    // 最高的那一列定下上下边，别的列都收在里面：图不再往上往下多撑一截，能画大一点。
    const spans = columns.map(ids => { const all = withFollowers(ids), last = all.at(-1)!; return { all, top: tops.get(all[0]!)!, height: tops.get(last)! + box.get(last)!.height - tops.get(all[0]!)! }; }), tall = spans.reduce((a, b) => b.height > a.height ? b : a);
    for (const { all, top, height } of spans) { const move = Math.max(tall.top, Math.min(top, tall.top + tall.height - height)) - top; if (move) for (const id of all) tops.set(id, tops.get(id)! + move); }
  }
  const highest = Math.min(...tops.values()), result: CanvasEditorState['positions'] = {};
  let x = 40;
  for (const ids of columns) { for (const id of withFollowers(ids)) result[id] = { x, y: Math.round(40 + tops.get(id)! - highest) }; x += widest(ids) + gap; }
  return result;
}

/** Center a local route and its endpoints without changing the player's zoom.
 * If all incident routes cannot fit, prefer the selected node to offscreen neighbors. */
export function neighborhoodView(id: string, graph: CanvasGraph, routes: RoutingResult, zoom: number, width: number, height: number) {
  const own = routes.bounds.find(b => b.id === id);
  if (!own) return;
  const points = (b: typeof own) => [{ x: b.x, y: b.y }, { x: b.x + b.width, y: b.y + b.height }];
  let region = points(own);
  const peers = graph.edges.filter(e => e.from.nodeId === id || e.to.nodeId === id).map(e => {
    const peer = routes.bounds.find(b => b.id === (e.from.nodeId === id ? e.to.nodeId : e.from.nodeId));
    return peer ? [...points(peer), ...(routes.edges.get(e.id)?.points ?? [])] : [];
  });
  const extent = (world: CanvasPoint[]) => {
    const xs = world.map(p => p.x), ys = world.map(p => p.y);
    return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
  };
  for (const points of peers) {
    const union = [...region, ...points], box = extent(union);
    if ((box.right - box.left) * zoom <= width - 72 && (box.bottom - box.top) * zoom <= height - 28) region = union;
  }
  const box = extent(region);
  return { x: (width + 44 - (box.left + box.right) * zoom) / 2, y: (height - (box.top + box.bottom) * zoom) / 2, zoom };
}
