// 合组：几样组件在画面上收成一张卡片。只改画面：组存在编辑状态里，不进方案，运行和成绩都不看它。
// 画布（第 1–4 关）和会话页（第 5–11 关）共用这里的规则；怎么画由各自的编辑器决定。
// 组有两种。写了 module 的是四个模块里的一个（modules-tasks.md 第二、四节）：圈到哪看 packages/levels/src/modules.ts，里外两段线看 module-wires.ts。
// 没写的是以前随便合的组，旧存档里会有；新画布不再给这种收法，第十一关的老接线页还在用。
import type { CanvasGraph, EditorGroup, FlowSpec, ModuleKind } from '@agent-learning/contracts';
import { findModules, MODULES, moduleCardId, moduleOfCard, recognise } from '../../../../packages/levels/src/modules';
import type { Recognised } from '../../../../packages/levels/src/modules';
import { moduleHolding, regroup } from '../../../../packages/levels/src/module-wires';
import type { ModuleBoard } from '../../../../packages/levels/src/module-wires';

export type { EditorGroup, ModuleBoard };
/** 组件之间的一根线：画布上的数据线、执行线，会话页上的执行线和数据来源，都写成这个样子。 */
export interface GroupLink { readonly from: { readonly nodeId: string; readonly port: string }; readonly to: { readonly nodeId: string; readonly port: string }; readonly control: boolean }
/** 收起的组卡片上露出的一个口：一根穿过边界的线接在组里哪样组件的哪个端口上。 */
export interface GroupPort { readonly nodeId: string; readonly port: string; readonly direction: 'input' | 'output'; readonly control: boolean }
/** 会话页一条运行流程里的线：执行线接到下一样的“进入”，数据来源接到用它的输入。只算两头都在 shown 里的。 */
export function flowLinks(flow: Pick<FlowSpec, 'nodes' | 'edges'> | undefined, shown: ReadonlySet<string>): GroupLink[] {
  const list: GroupLink[] = [];
  for (const edge of flow?.edges ?? []) if (shown.has(edge.from) && shown.has(edge.to)) list.push({ from: { nodeId: edge.from, port: edge.exit }, to: { nodeId: edge.to, port: 'enter' }, control: true });
  for (const node of flow?.nodes ?? []) if (shown.has(node.id)) for (const [port, ref] of Object.entries(node.inputs)) if (ref.kind === 'output' && shown.has(ref.nodeId)) list.push({ from: { nodeId: ref.nodeId, port: ref.port }, to: { nodeId: node.id, port }, control: false });
  return list;
}
export const GROUP_NAME_LIMIT = 40;
export const DEFAULT_GROUP_NAME = '一组';

/** 这样组件在哪个组里。不在组里是 undefined。 */
export const groupOf = (groups: readonly EditorGroup[], nodeId: string): EditorGroup | undefined => groups.find(group => group.nodeIds.includes(nodeId));

/** 这几样连成一片没有：只看它们彼此之间的线，方向不管。 */
export function connectedAmong(nodeIds: readonly string[], links: readonly GroupLink[]): boolean {
  const members = new Set(nodeIds);
  if (members.size < 2) return members.size === 1;
  const [first] = members, seen = new Set([first!]), queue = [first!];
  while (queue.length) {
    const id = queue.shift()!;
    for (const link of links) {
      const other = link.from.nodeId === id ? link.to.nodeId : link.to.nodeId === id ? link.from.nodeId : undefined;
      if (other !== undefined && members.has(other) && !seen.has(other)) { seen.add(other); queue.push(other); }
    }
  }
  return seen.size === members.size;
}

/** 这几样能不能合成一组。能合返回 undefined，不能合返回给学习者看的一句话。 */
export function groupProblem(groups: readonly EditorGroup[], nodeIds: readonly string[], links: readonly GroupLink[], names: Readonly<Record<string, string>> = {}): string | undefined {
  const ids = [...new Set(nodeIds)];
  if (ids.length < 2) return '至少选两样，才能合成一组。';
  const inside = ids.map(id => [id, groupOf(groups, id)] as const).find(([, group]) => group);
  if (inside) return `“${names[inside[0]] ?? '有一样'}”已经在“${inside[1]!.name}”里了。一样组件只能在一个组里，先拆开那一组。`;
  if (!connectedAmong(ids, links)) return '选中的这几样没有连成一片。连在一起的几样才能合成一组。';
  return undefined;
}

const cleanName = (name: string) => Array.from(name.trim()).slice(0, GROUP_NAME_LIMIT).join('') || DEFAULT_GROUP_NAME;
/** 没用过的组标识：group-1、group-2…… */
export function nextGroupId(groups: readonly EditorGroup[]): string {
  let index = groups.length + 1;
  while (groups.some(group => group.id === `group-${index}`)) index++;
  return `group-${index}`;
}
/** 合成一组。合好就是收起的。先用 groupProblem 看能不能合，这里不再查。 */
export function mergeGroup(groups: readonly EditorGroup[], nodeIds: readonly string[], name: string, id = nextGroupId(groups)): EditorGroup[] {
  return [...groups, { id, name: cleanName(name), nodeIds: [...new Set(nodeIds)], collapsed: true }];
}
/** 改组名。模块的名字是固定的，改不了。 */
export const renameGroup = (groups: readonly EditorGroup[], id: string, name: string): EditorGroup[] => groups.map(group => group.id === id && !group.module ? { ...group, name: cleanName(name) } : group);
export const ungroup = (groups: readonly EditorGroup[], id: string): EditorGroup[] => groups.filter(group => group.id !== id);
/** 收起或展开。展开过一次记下来：第三关“双击这一组，看看里面，再收起来”看它。 */
export function setCollapsed(groups: readonly EditorGroup[], id: string, collapsed: boolean): EditorGroup[] {
  return groups.map(group => group.id !== id || group.collapsed === collapsed && (collapsed || group.opened) ? group : { ...group, collapsed, ...(collapsed ? {} : { opened: true }) });
}
/**
 * 新拿的一样，现在能收进哪一组（“收进这一组”按钮看它）。只有只给数据的能收：它和连着它的几样都不在组里，每样进出的线都接好了，
 * 线的另一头全在同一个组里。连着的几样一起收：先拿了清单、又拿了长期记忆，都没收过，点一次两样都进去。收不了是 undefined。
 */
export function joinable(groups: readonly EditorGroup[], nodeId: string, links: readonly GroupLink[], dataOnly: ReadonlySet<string>): { readonly group: EditorGroup; readonly nodeIds: readonly string[] } | undefined {
  if (!dataOnly.has(nodeId) || groupOf(groups, nodeId)) return undefined;
  const taken = new Set([nodeId]), queue = [nodeId], around = new Set<string>();
  while (queue.length) {
    const id = queue.shift()!, into = links.filter(link => link.to.nodeId === id), out = links.filter(link => link.from.nodeId === id);
    if (!into.length || !out.length) return undefined;
    for (const other of [...into.map(link => link.from.nodeId), ...out.map(link => link.to.nodeId)]) {
      const group = groupOf(groups, other);
      if (group) { around.add(group.id); continue; }
      if (!dataOnly.has(other)) return undefined;
      if (!taken.has(other)) { taken.add(other); queue.push(other); }
    }
  }
  return around.size === 1 ? { group: groups.find(group => around.has(group.id))!, nodeIds: [...taken] } : undefined;
}
/** 收进一组。收着的还收着，开着的还开着。 */
export const joinGroup = (groups: readonly EditorGroup[], id: string, nodeIds: readonly string[]): EditorGroup[] => groups.map(group => group.id === id ? { ...group, nodeIds: [...new Set([...group.nodeIds, ...nodeIds])] } : group);
/** 剩几样才还算一组：随便合的要两样，模块一样也还在（在里面删着删着、换着换着，它不能没了）。 */
const enough = (group: EditorGroup, nodeIds: readonly string[]) => nodeIds.length >= (group.module ? 1 : 2);
/** 只接了一头的线，接着的卡没了就一起去掉。 */
function withMembers(group: EditorGroup, nodeIds: string[], map: (nodeId: string) => string | undefined): EditorGroup {
  const { segments, ...rest } = group, end = ({ nodeId, port }: { nodeId: string; port: string }) => { const id = moduleOfCard(nodeId) ? nodeId : map(nodeId); return id === undefined ? [] : [{ nodeId: id, port }]; };
  const kept = (segments ?? []).flatMap(({ kind, from, to }) => end(from).flatMap(a => end(to).map(b => ({ kind, from: a, to: b }))));
  return { ...rest, nodeIds, ...(kept.length ? { segments: kept } : {}) };
}
/** 组件删掉了，组里也去掉；剩得不够，这组就散了。什么都没变时原样返回同一个数组。 */
export function pruneGroups(groups: readonly EditorGroup[], existing: Iterable<string>): readonly EditorGroup[] {
  const ids = new Set(existing);
  let changed = false;
  const next = groups.flatMap(group => {
    const nodeIds = group.nodeIds.filter(id => ids.has(id)), ends = (group.segments ?? []).flatMap(({ from, to }) => [from.nodeId, to.nodeId]);
    if (nodeIds.length === group.nodeIds.length && ends.every(id => ids.has(id) || moduleOfCard(id))) return [group];
    changed = true;
    return enough(group, nodeIds) ? [withMembers(group, nodeIds, id => ids.has(id) ? id : undefined)] : [];
  });
  return changed ? next : groups;
}
/** 换一套组件标识（第五关导入第四关的方案，按来源表换）。换不过去的成员去掉，剩得不够的组散掉。 */
export function translateGroups(groups: readonly EditorGroup[], map: (nodeId: string) => string | undefined): EditorGroup[] {
  return groups.flatMap(group => {
    const nodeIds = [...new Set(group.nodeIds.map(map).filter((id): id is string => typeof id === 'string'))];
    return enough(group, nodeIds) ? [withMembers(group, nodeIds, map)] : [];
  });
}
/** 要碰到这几样组件：它们在收起的组里，就把那些组展开。返回展开以后的组和展开了哪几组。 */
export function expandFor(groups: readonly EditorGroup[], nodeIds: Iterable<string>): { groups: readonly EditorGroup[]; expanded: readonly EditorGroup[] } {
  const wanted = new Set(nodeIds), expanded = groups.filter(group => group.collapsed && group.nodeIds.some(id => wanted.has(id)));
  return { groups: expanded.reduce<readonly EditorGroup[]>((all, group) => setCollapsed(all, group.id, false), groups), expanded };
}
/** 收起的组卡片上露出哪些口：每根穿过边界的线，接在组里那一头的端口。同一个端口接了几根线只算一个口。 */
export function boundaryPorts(group: Pick<EditorGroup, 'nodeIds'>, links: readonly GroupLink[]): { inputs: GroupPort[]; outputs: GroupPort[] } {
  const members = new Set(group.nodeIds), inputs: GroupPort[] = [], outputs: GroupPort[] = [];
  const push = (list: GroupPort[], port: GroupPort) => { if (!list.some(item => item.nodeId === port.nodeId && item.port === port.port)) list.push(port); };
  for (const link of links) {
    const from = members.has(link.from.nodeId), to = members.has(link.to.nodeId);
    if (to && !from) push(inputs, { ...link.to, direction: 'input', control: link.control });
    if (from && !to) push(outputs, { ...link.from, direction: 'output', control: link.control });
  }
  // 执行的口排在前面，和组件上的“进入”“继续”一样。
  const order = (list: GroupPort[]) => [...list.filter(port => port.control), ...list.filter(port => !port.control)];
  return { inputs: order(inputs), outputs: order(outputs) };
}
/** 这根线两头都在同一个组里。 */
export const insideGroup = (group: Pick<EditorGroup, 'nodeIds'>, link: GroupLink): boolean => group.nodeIds.includes(link.from.nodeId) && group.nodeIds.includes(link.to.nodeId);

// ---- 四个模块 ----
/** 写着 module 的那一组。没收就是 undefined。 */
export const moduleGroup = (groups: readonly EditorGroup[], module: ModuleKind): EditorGroup | undefined => groups.find(group => group.module === module);
const newModule = (module: ModuleKind, nodeIds: readonly string[]): EditorGroup => ({ id: moduleCardId(module), name: MODULES[module].name, nodeIds: [...nodeIds], collapsed: true, module });
/** 一样组件只在一个组里：收进模块的几样，从以前随便合的组里拿出来，剩不到两样的散掉。 */
function claim(groups: readonly EditorGroup[], nodeIds: readonly string[]): EditorGroup[] {
  return groups.flatMap(group => { if (group.module) return [group]; const rest = group.nodeIds.filter(id => !nodeIds.includes(id)); return rest.length === group.nodeIds.length ? [group] : rest.length >= 2 ? [{ ...group, nodeIds: rest }] : []; });
}
/**
 * “收成模块”：选中的认得出是哪一个，就收好（已经收着的，是往里添）；认不出，text 是给学习者看的话，组不变。
 * 只换 groups，方案一根线都不动。原来跨过边界的线不用重接，读的时候（moduleWires）自己分成里外两段。
 */
export function collectModule(board: ModuleBoard, selected: readonly string[], names: Readonly<Record<string, string>> = {}): { readonly groups: readonly EditorGroup[]; readonly result: Recognised } {
  const result = recognise(board.graph, selected, { names, groups: board.groups });
  if (!result.ok) return { groups: board.groups, result };
  const { module, nodeIds } = result, held = moduleGroup(board.groups, module), rest = claim(board.groups, nodeIds);
  return { groups: regroup(board, held ? rest.map(group => group === held ? { ...group, nodeIds: [...nodeIds] } : group) : [...rest, newModule(module, nodeIds)]), result };
}
/** 拆开一个模块。两头都接好的线照旧；只接了一头的，外面那头没地方接了，一起去掉。 */
export const releaseModule = (board: ModuleBoard, module: ModuleKind): EditorGroup[] => regroup(board, board.groups.filter(group => group.module !== module));
/** 进到模块里从组件箱拿的，直接算这个模块的。卡刚放上，还没有线。 */
export const addToModule = (groups: readonly EditorGroup[], module: ModuleKind, nodeId: string): EditorGroup[] => groups.map(group => group.module === module && !group.nodeIds.includes(nodeId) ? { ...group, nodeIds: [...group.nodeIds, nodeId] } : group);
/**
 * 进下一关时替学习者收好：没收的、拆开了的，照“收成模块”的规矩收；已经收着的留着，后来在外面接的也收进去。
 * 只接了一头的线不带过去。以前随便合的组，和模块碰不着的照旧。graph 是下一关打开时的画布。
 */
export function gatherModules(graph: CanvasGraph, groups: readonly EditorGroup[]): EditorGroup[] {
  const kept = pruneGroups(groups, graph.nodes.map(node => node.id)).map((group): EditorGroup => { const { segments: _segments, ...rest } = group; return group.module ? rest : group; });
  return findModules(graph).reduce<EditorGroup[]>((all, { module, nodeIds }) => {
    const held = moduleGroup(all, module), own = nodeIds.filter(id => { const holder = moduleHolding(all, id); return holder === null || holder === module; });
    if (held) { const more = [...held.nodeIds, ...own.filter(id => !held.nodeIds.includes(id))]; return claim(all, own).map(group => group === held ? { ...group, nodeIds: more } : group); }
    return own.length < 2 ? all : [...claim(all, own), newModule(module, own)];
  }, kept);
}
