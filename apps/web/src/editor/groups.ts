// 合组（细案第五节）：几样连在一起的组件在画面上收成一张卡片。只改画面：组存在编辑状态里，不进方案，运行和成绩都不看它。
// 画布（第 1–4 关）和会话页（第 5–11 关）共用这里的规则；怎么画由各自的编辑器决定。
import type { EditorGroup, FlowSpec } from '@agent-learning/contracts';

export type { EditorGroup };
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
export const renameGroup = (groups: readonly EditorGroup[], id: string, name: string): EditorGroup[] => groups.map(group => group.id === id ? { ...group, name: cleanName(name) } : group);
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
/** 组件删掉了，组里也去掉；剩不到两样，这组就散了。什么都没变时原样返回同一个数组。 */
export function pruneGroups(groups: readonly EditorGroup[], existing: Iterable<string>): readonly EditorGroup[] {
  const ids = new Set(existing);
  let changed = false;
  const next = groups.flatMap(group => {
    const nodeIds = group.nodeIds.filter(id => ids.has(id));
    if (nodeIds.length === group.nodeIds.length) return [group];
    changed = true;
    return nodeIds.length >= 2 ? [{ ...group, nodeIds }] : [];
  });
  return changed ? next : groups;
}
/** 换一套组件标识（第五关导入第四关的方案，按来源表换）。换不过去的成员去掉，剩不到两样的组散掉。 */
export function translateGroups(groups: readonly EditorGroup[], map: (nodeId: string) => string | undefined): EditorGroup[] {
  return groups.flatMap(group => {
    const nodeIds = [...new Set(group.nodeIds.map(map).filter((id): id is string => typeof id === 'string'))];
    return nodeIds.length >= 2 ? [{ ...group, nodeIds }] : [];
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
