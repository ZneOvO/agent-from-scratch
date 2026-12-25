// 模块里外两段线：外面的线接在模块卡的口上，里面的线接在输入块、输出块上，两头都接上，才是方案里的一根卡接卡的线。
// 细案见 docs/plans/learner-experience/modules-tasks.md 第四节、第六节“要注意的”。
//
// 方案（CanvasGraph）一直是卡接卡，运行只看它。这里把它读成画面上的线（moduleWires），再把画面上的改动写回去（connect、cut……）。
// 从方案里看得出来的不另存：跨过边界的线，按它的种类就知道走哪个口。另外记在组的 segments 里的只有两样：
// 只接了一头的，和学习者特意接到另一个输出上的（比如“读取补充”没有补充，也接到“再转一圈”）。
// 存着的几段和方案对不上了（方案被别处改过、卡没了），读的时候不算数，不报错。
import type { CanvasEdge, CanvasEndpoint, CanvasGraph, EditorGroup, ModuleKind, ModuleSegment } from '@agent-learning/contracts';
import { canvasConnectionError, canvasPort } from '../../capabilities/src';
import { MODULES, moduleCardId, moduleHome, moduleOfCard, modulePort, moduleTakes } from './modules';
import type { ModulePort } from './modules';

/** 一张画布和它上面收着的组。下面几个写的函数都不改传进来的，返回新的一份。 */
export interface ModuleBoard { readonly graph: CanvasGraph; readonly groups: readonly EditorGroup[] }
/** 画面上的一根线。两头是卡，或者是模块的口（nodeId 是模块卡的编号）。 */
export interface ModuleWire extends ModuleSegment {
  /** 卡接卡、没跨边界的，就是方案里那根线的编号；接在模块口上的，照两头编，两头不变编号就不变。 */
  readonly id: string;
  /** 画在哪一层：外面是 null，里面是那个模块。 */
  readonly inside: ModuleKind | null;
  /** 方案里走它的是哪几根。空的就是只接了一头，方案里没有。 */
  readonly edges: readonly string[];
}
export interface ModuleWiring {
  readonly wires: readonly ModuleWire[];
  /** 跨过边界、可模块没有口给它走的：方案里照旧算数，画面上从卡片边上画出来，学习者才删得掉。 */
  readonly strays: readonly CanvasEdge[];
}
export interface ModuleConnectOptions {
  /** 换掉画面上的这一根。 */
  readonly replacing?: string;
  /** 和 connectCanvasEdge 一样：执行线的入口能不能收好几根。会话关开着。 */
  readonly fanIn?: boolean;
  /** 方案里多一根线时用的编号。里外一接通，可能一次多好几根。 */
  readonly newId: () => string;
}

type Link = ModuleSegment;
const end = ({ nodeId, port }: CanvasEndpoint) => `${nodeId}:${port}`;
const same = (a: CanvasEndpoint, b: CanvasEndpoint) => a.nodeId === b.nodeId && a.port === b.port;
const segmentId = ({ kind, from, to }: Link) => `${kind}/${end(from)}/${end(to)}`;
const isPort = ({ nodeId }: CanvasEndpoint) => moduleOfCard(nodeId) !== undefined;
const portAt = ({ nodeId, port }: CanvasEndpoint): ModulePort | undefined => { const module = moduleOfCard(nodeId); return module && modulePort(module, port); };
const endOf = (module: ModuleKind, port: ModulePort): CanvasEndpoint => ({ nodeId: moduleCardId(module), port: port.id });
const modulesOf = (groups: readonly EditorGroup[]) => groups.filter((group): group is EditorGroup & { module: ModuleKind } => group.module !== undefined);
/** 这张卡在哪个模块里。在外面是 null。 */
export const moduleHolding = (groups: readonly EditorGroup[], nodeId: string): ModuleKind | null => modulesOf(groups).find(group => group.nodeIds.includes(nodeId))?.module ?? null;

/** 这根线画在哪一层。两头对不上（一头在里面、一头在外面）是 undefined。 */
function layerOf(groups: readonly EditorGroup[], { from, to }: Link): ModuleKind | null | undefined {
  // 输入口：当终点是外面接进来，当起点是里面拿去用。输出口反过来。
  const side = (point: CanvasEndpoint, role: 'from' | 'to') => {
    const module = moduleOfCard(point.nodeId); if (!module) return moduleHolding(groups, point.nodeId);
    return (portAt(point)?.direction === 'input') === (role === 'from') ? module : null;
  };
  const a = side(from, 'from'), b = side(to, 'to');
  if (a !== b || isPort(from) && isPort(to) && (a !== null || from.nodeId === to.nodeId)) return undefined;
  return a;
}
/** 这根线能不能接。能接是 null。除了 canvasConnectionError 的几种，多一种 MODULE_SIDE：一头在模块里、一头在外面，要分两段接。 */
export function moduleWireError({ graph, groups }: ModuleBoard, wire: ModuleSegment): string | null {
  if (!isPort(wire.from) && !isPort(wire.to)) return canvasConnectionError(graph, { id: 'wire', ...wire }) ?? (layerOf(groups, wire) === undefined ? 'MODULE_SIDE' : null);
  const holds = (point: CanvasEndpoint) => !isPort(point) || modulesOf(groups).some(group => group.module === moduleOfCard(point.nodeId));
  const from = isPort(wire.from) ? portAt(wire.from) : canvasPort(graph, wire.from, 'output') ?? canvasPort(graph, wire.from), to = isPort(wire.to) ? portAt(wire.to) : canvasPort(graph, wire.to, 'input') ?? canvasPort(graph, wire.to);
  if (!from || !to || !holds(wire.from) || !holds(wire.to)) return 'UNKNOWN_PORT';
  if (!isPort(wire.from) && from.direction !== 'output' || !isPort(wire.to) && to.direction !== 'input') return 'PORT_DIRECTION';
  const accepts = ('accepts' in to ? to.accepts : undefined) ?? [to.type];
  if (!accepts.includes(from.type) || (wire.kind === 'control') !== (from.type === 'control')) return 'PORT_TYPE';
  return layerOf(groups, wire) === undefined ? 'MODULE_SIDE' : null;
}

/** 跨过边界的线走哪个口。没有合适的是 undefined。 */
function defaultPort(graph: CanvasGraph, module: ModuleKind, edge: CanvasEdge, direction: ModulePort['direction']): ModulePort | undefined {
  const type = canvasPort(graph, edge.from, 'output')?.type, ports = MODULES[module].ports.filter(port => port.direction === direction && port.type === type);
  if (ports.length < 2) return ports[0];
  const kind = (id: string) => graph.nodes.find(node => node.id === id)?.kind;
  if (module === 'compaction') return ports.find(port => port.id === (kind(edge.from.nodeId) === 'context.check' && edge.from.port === 'under' ? 'under' : 'done'));
  return ports.find(port => port.id === (kind(edge.to.nodeId) === 'history.loop' ? 'again' : 'done'));
}
/** 把画面上的线串起来：每两张卡之间走得通的一条，就是方案里的一根。 */
function pathsOf(links: readonly Link[]): Link[] {
  const next = new Map<string, Link[]>(), found = new Map<string, Link>();
  for (const link of links) next.set(end(link.from), [...next.get(end(link.from)) ?? [], link]);
  const walk = (start: Link, link: Link): void => {
    if (isPort(link.to)) for (const after of next.get(end(link.to)) ?? []) walk(start, after);
    else { const path = { kind: start.kind, from: start.from, to: link.to }; found.set(segmentId(path), path); }
  };
  for (const link of links) if (!isPort(link.from)) walk(link, link);
  return [...found.values()];
}

/**
 * 把方案读成画面上的线。没有模块时，就是方案里那些线原样。
 * 几根线抢同一个口时，存着的先画（那是学习者自己接的），再是转回循环历史的，再按先后；抢不到的算 strays。
 */
export const moduleWires = (board: ModuleBoard): ModuleWiring => read(board, 'saved');
/** first 是 'graph' 时反过来：方案里的线先画，存着的半段和它抢口、对不上的，不算数。 */
function read({ graph, groups }: ModuleBoard, first: 'saved' | 'graph'): ModuleWiring {
  const saved = modulesOf(groups).flatMap(group => group.segments ?? []).filter(segment => moduleWireError({ graph, groups }, segment) === null), known = new Set(saved.map(segmentId));
  const chainOf = (edge: CanvasEdge): Link[] | null => {
    const a = moduleHolding(groups, edge.from.nodeId), b = moduleHolding(groups, edge.to.nodeId), kind = edge.kind;
    if (a === b) return [{ kind, from: edge.from, to: edge.to }];
    const chosen = a && saved.find(segment => same(segment.from, edge.from) && moduleOfCard(segment.to.nodeId) === a);
    const out = a ? chosen ? portAt(chosen.to) : defaultPort(graph, a, edge, 'output') : undefined, into = b ? defaultPort(graph, b, edge, 'input') : undefined;
    if (a && !out || b && !into) return null;
    const stops = [edge.from, ...(a && out ? [endOf(a, out)] : []), ...(b && into ? [endOf(b, into)] : []), edge.to];
    return stops.slice(1).map((to, index) => ({ kind, from: stops[index]!, to }));
  };
  const loops = new Set(graph.nodes.filter(node => node.kind === 'history.loop').map(node => node.id)), real = new Set(graph.edges.map(segmentId));
  const chains = graph.edges.map((edge, index) => { const links = chainOf(edge); return { edge, links, order: (links?.some(link => known.has(segmentId(link))) ? 0 : loops.has(edge.to.nodeId) ? 1 : 2) * graph.edges.length + index }; }).sort((a, b) => a.order - b.order);

  const drawn = new Map<string, { link: Link; edges: string[] }>(), sources = new Map<string, string>(), exits = new Map<string, string>();
  // 收数据的口只有一个来处，执行线的出口只去一个地方，模块的口也一样。
  const clashes = ({ kind, from, to }: Link) => kind === 'data' ? (sources.get(end(to)) ?? end(from)) !== end(from) : (exits.get(end(from)) ?? end(to)) !== end(to);
  // 画上就会通、可方案里没有那根线：不能这么画。
  const untrue = (links: readonly Link[]) => pathsOf([...[...drawn.values()].map(item => item.link), ...links]).some(path => !real.has(segmentId(path)));
  const draw = (link: Link, edgeId?: string) => {
    if (link.kind === 'data') sources.set(end(link.to), end(link.from)); else exits.set(end(link.from), end(link.to));
    const id = segmentId(link), item = drawn.get(id) ?? { link, edges: [] };
    if (edgeId !== undefined) item.edges.push(edgeId);
    drawn.set(id, item);
  };
  // 存着的一段，它那张卡的口上已经有别的线了：方案在别处改过，这一段不算数。
  const current = (segment: Link) => {
    const held = isPort(segment.kind === 'data' ? segment.to : segment.from) ? [] : chains.filter(({ edge }) => edge.kind === segment.kind && (edge.kind === 'data' ? same(edge.to, segment.to) : same(edge.from, segment.from)));
    return !held.length || held.some(({ links }) => links?.some(link => segmentId(link) === segmentId(segment)));
  };
  const strays: CanvasEdge[] = [];
  const drawSaved = () => { for (const segment of saved) if (!drawn.has(segmentId(segment)) && current(segment) && !clashes(segment) && !untrue([segment])) draw(segment); };
  if (first === 'saved') drawSaved();
  const halves = drawn.size > 0;
  for (const { edge, links } of chains) if (links && (links.length === 1 || !links.some(clashes) && !(halves && untrue(links)))) for (const link of links) draw(link, edge.id); else strays.push(edge);
  if (first === 'graph') drawSaved();
  const position = new Map(graph.edges.map((edge, index) => [edge.id, index])), earliest = (edges: readonly string[]) => Math.min(...edges.map(id => position.get(id)!));
  const wires = [...drawn].map(([id, { link, edges }]): ModuleWire => ({ ...link, id: !isPort(link.from) && !isPort(link.to) ? edges[0]! : id, inside: layerOf(groups, link) ?? null, edges }));
  return { wires: wires.sort((a, b) => earliest(a.edges) - earliest(b.edges)), strays: strays.sort((a, b) => position.get(a.id)! - position.get(b.id)!) };
}

/** 方案里看不出来的几段，记到组里。只有这几段要存，别的读的时候现算。 */
function remember(graph: CanvasGraph, groups: readonly EditorGroup[], links: readonly Link[]): EditorGroup[] {
  const ported = links.filter(link => isPort(link.from) || isPort(link.to)), kept: Link[] = [];
  const store = (): EditorGroup[] => groups.map(({ segments: _segments, ...group }) => {
    // 两个模块口之间的一段，记在它出来的那个模块里。
    const own = kept.filter(link => group.module !== undefined && (moduleOfCard(link.from.nodeId) ?? moduleOfCard(link.to.nodeId)) === group.module).map(({ kind, from, to }) => ({ kind, from: { ...from }, to: { ...to } }));
    return own.length ? { ...group, segments: own } : group;
  });
  // 记下几段，抢口的先后会变，所以再读一遍，直到读出来的一段不少。
  for (;;) {
    const stored = store(), shown = new Set(read({ graph, groups: stored }, 'saved').wires.map(segmentId)), lost = ported.filter(link => !shown.has(segmentId(link)) && !kept.includes(link));
    if (!lost.length) return stored;
    kept.push(...lost);
  }
}
/** 画面上的线写回方案。原来就有的线留着原来的编号；没口走的 strays 也留着，除非新接的占了它的位置。 */
function settle({ graph, groups }: ModuleBoard, links: readonly Link[], strays: readonly CanvasEdge[], options: Pick<ModuleConnectOptions, 'fanIn' | 'newId'>): ModuleBoard {
  const paths = pathsOf(links), had = new Set(graph.edges.map(segmentId)), added = paths.filter(path => !had.has(segmentId(path)));
  const taken = (edge: CanvasEdge) => added.some(path => path.kind === edge.kind && (path.kind === 'data' ? same(path.to, edge.to) : same(path.from, edge.from) || !options.fanIn && same(path.to, edge.to)));
  const kept = new Set([...paths.map(segmentId), ...strays.filter(edge => !taken(edge)).map(segmentId)]);
  const edges = [...graph.edges.filter(edge => kept.has(segmentId(edge))), ...added.map((path): CanvasEdge => ({ id: options.newId(), kind: path.kind, from: { ...path.from }, to: { ...path.to } }))];
  const next = { ...graph, edges };
  for (const edge of edges.slice(edges.length - added.length)) { const error = canvasConnectionError(next, edge); if (error) throw new Error(error); }
  return { graph: next, groups: remember(next, groups, links) };
}
const unused = (): string => { throw new Error('UNEXPECTED_WIRE'); };

/** 接一根：卡接卡、卡接模块的口、模块接模块，都用它。接不了就抛 moduleWireError 的那个代号，画布不变。 */
export function connectModuleWire(board: ModuleBoard, wire: ModuleSegment, options: ModuleConnectOptions): ModuleBoard {
  const error = moduleWireError(board, wire); if (error) throw new Error(error);
  const { wires, strays } = moduleWires(board), link: Link = { kind: wire.kind, from: wire.from, to: wire.to };
  const replaced = (item: Link & { readonly id: string }) => item.id === options.replacing || item.kind === link.kind && (link.kind === 'data' ? same(item.to, link.to) : same(item.from, link.from) || !options.fanIn && same(item.to, link.to));
  return settle(board, [...wires.filter(item => !replaced(item)), link], strays.filter(edge => !replaced(edge)), options);
}
/** 删掉画面上的几根。删的是外面那一段，里面那一段还在；反过来也一样。 */
export function cutModuleWires(board: ModuleBoard, ids: Iterable<string>): ModuleBoard {
  const cut = new Set(ids), { wires, strays } = moduleWires(board);
  return settle(board, wires.filter(wire => !cut.has(wire.id)), strays.filter(edge => !cut.has(edge.id)), { fanIn: true, newId: unused });
}
/** 删掉几张卡，连着它们的线一起没了；隔着模块口的另一段留着。里面一张不剩的模块也没了。 */
export function dropModuleCards(board: ModuleBoard, nodeIds: Iterable<string>): ModuleBoard {
  const gone = new Set(nodeIds), graph = { ...board.graph, nodes: board.graph.nodes.filter(node => !gone.has(node.id)) }, { wires, strays } = moduleWires(board);
  const groups = board.groups.flatMap((group): EditorGroup[] => { const nodeIds = group.nodeIds.filter(id => !gone.has(id)); return nodeIds.length === group.nodeIds.length ? [group] : nodeIds.length >= (group.module ? 1 : 2) ? [{ ...group, nodeIds }] : []; });
  const lost = ({ from, to }: Link) => [from, to].some(point => { const module = moduleOfCard(point.nodeId); return module ? !groups.some(group => group.module === module) : gone.has(point.nodeId); });
  return settle({ graph, groups }, wires.filter(wire => !lost(wire)), strays.filter(edge => !lost(edge)), { fanIn: true, newId: unused });
}
/** 方案被别处整个换过以后用（替他接好一步）：方案里的线先占口，和它对不上的半段去掉，别的半段留着。组里没有了的卡由 pruneGroups 去掉。 */
export const replaceGraph = (graph: CanvasGraph, groups: readonly EditorGroup[]): ModuleBoard => ({ graph, groups: remember(graph, groups, read({ graph, groups }, 'graph').wires) });
/** 换一批组，方案不动。只接了一头的几段，两头都还在、还对得上的留着。收成模块、往模块里添卡、把卡挪出去，最后都走它。 */
export function regroup({ graph, groups: before }: ModuleBoard, groups: readonly EditorGroup[]): EditorGroup[] {
  const next = groups.map(group => { const { segments: _segments, ...rest } = group; return rest; }), halves = moduleWires({ graph, groups: before }).wires;
  // 没有了的模块（里面最后一张挪出去了），它口上里外两段并成一段。
  const released = modulesOf(before).filter(group => !next.some(item => item.module === group.module)).map(group => moduleCardId(group.module));
  let links: Link[] = halves.map(({ kind, from, to }) => ({ kind, from, to }));
  for (const card of released) {
    const into = links.filter(link => link.to.nodeId === card), out = links.filter(link => link.from.nodeId === card);
    links = [...links.filter(link => link.from.nodeId !== card && link.to.nodeId !== card), ...into.flatMap(a => out.filter(b => same(a.to, b.from)).map(b => ({ kind: a.kind, from: a.from, to: b.to })))];
  }
  // 新收进去的卡，外面那一段改成从口上过。
  const split = links.flatMap((link): Link[] => {
    const a = isPort(link.from) ? null : moduleHolding(next, link.from.nodeId), b = isPort(link.to) ? null : moduleHolding(next, link.to.nodeId);
    if (layerOf(next, link) !== undefined || !isPort(link.from) && !isPort(link.to)) return [link];
    // 接在自己那个模块口上的卡，也收进来了：这一段没有意义了。
    if (a !== null && moduleOfCard(link.to.nodeId) === a || b !== null && moduleOfCard(link.from.nodeId) === b) return [];
    const edge: CanvasEdge = { id: 'half', ...link }, out = a && defaultPort(graph, a, edge, 'output'), into = b && defaultPort(graph, b, edge, 'input');
    return a && out ? [{ ...link, to: endOf(a, out) }, { ...link, from: endOf(a, out) }] : b && into ? [{ ...link, to: endOf(b, into) }, { ...link, from: endOf(b, into) }] : [];
  });
  let stored = remember(graph, next, split.filter(link => moduleWireError({ graph, groups: next }, link) === null));
  // 方案里的线换了走法（比如两头都收进来了，直接画，不再从口上过），有几段就画不出来了，不留着占地方。
  for (;;) {
    const shown = new Set(moduleWires({ graph, groups: stored }).wires.map(segmentId)), left = stored.map(({ segments, ...group }): EditorGroup => { const live = segments?.filter(segment => shown.has(segmentId(segment))) ?? []; return live.length ? { ...group, segments: live } : group; });
    if (left.every((group, index) => group.segments?.length === stored[index]!.segments?.length)) return stored;
    stored = left;
  }
}

// ---- 没有口可走的线：挪哪张卡就通 ----
/** 一张卡该换到哪一层：收进这个模块，或者拿到外面（null）。 */
export interface CardMove { readonly nodeId: string; readonly module: ModuleKind | null }
/** 照着挪。方案不动。 */
export const moveCard = (board: ModuleBoard, { nodeId, module }: CardMove): EditorGroup[] => regroup(board, board.groups.flatMap((group): EditorGroup[] => {
  if (!group.module || (group.module === module) === group.nodeIds.includes(nodeId)) return [group];
  const nodeIds = group.module === module ? [...group.nodeIds, nodeId] : group.nodeIds.filter(id => id !== nodeId);
  return nodeIds.length ? [{ ...group, nodeIds }] : [];
}));
/** 这根线的两头，哪一张放错了层。挪了它，没有口可走的少一根，才算；挪哪张都不通是 null。 */
function moveFor(board: ModuleBoard, { from, to }: CanvasEdge, lost: number): CardMove | null {
  const { graph, groups } = board, kept = (module: ModuleKind) => modulesOf(groups).some(group => group.module === module);
  for (const [{ nodeId }, other] of [[from, to], [to, from]] as const) {
    // 认得出归谁的，就去那儿，那个模块没收着就是外面；还说不准的，看它能不能接在另一头那个模块的路上。
    const home = moduleHome(graph, nodeId), there = moduleHolding(groups, other.nodeId), module = home === undefined ? there && moduleTakes(there, graph.nodes.find(node => node.id === nodeId)!.kind) ? there : null : home && kept(home) ? home : null;
    if (module !== moduleHolding(groups, nodeId) && moduleWires({ graph, groups: moveCard(board, { nodeId, module }) }).strays.length < lost) return { nodeId, module };
  }
  return null;
}
/** 新接的线里有没有口可走的，就说先挪哪张。before 是接以前的方案：原来就没有口的不管。都有口走、挪哪张都不通，是 null。 */
export function strayMove(board: ModuleBoard, before: CanvasGraph): CardMove | null {
  const { strays } = moduleWires(board), had = new Set(before.edges.map(segmentId));
  for (const edge of strays) if (!had.has(segmentId(edge))) { const move = moveFor(board, edge, strays.length); if (move) return move; }
  return null;
}
/** 一张一张挪，直到新接的线都有口走，或者挪不动了。不用挪的，原样返回同一份 groups。 */
export function houseCards(board: ModuleBoard, before: CanvasGraph): readonly EditorGroup[] {
  let { groups } = board;
  for (let move; (move = strayMove({ graph: board.graph, groups }, before));) groups = moveCard({ graph: board.graph, groups }, move);
  return groups;
}

/** 只接了一头的口。text 直接给学习者看。 */
export interface OpenModulePort { readonly module: ModuleKind; readonly port: ModulePort; /** 还差哪一头。 */ readonly missing: 'outside' | 'inside'; readonly text: string }
export function openModulePorts(board: ModuleBoard): OpenModulePort[] {
  const { wires } = moduleWires(board);
  return modulesOf(board.groups).flatMap(({ module }) => MODULES[module].ports.flatMap((port): OpenModulePort[] => {
    const here = wires.filter(wire => same(wire.from, endOf(module, port)) || same(wire.to, endOf(module, port))), inside = here.some(wire => wire.inside === module), outside = here.some(wire => wire.inside !== module);
    if (inside === outside) return [];
    const missing = inside ? 'outside' : 'inside';
    return [{ module, port, missing, text: `“${MODULES[module].name}”的“${port.name}”，${missing === 'outside' ? '外面还没接' : port.direction === 'input' ? '里面还没用上' : '里面还没接'}。` }];
  }));
}
