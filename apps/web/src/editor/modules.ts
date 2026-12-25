// 画布上的四个模块：收成模块、往里添卡、删了卡怎么办、进下一关时替学习者收好（modules-tasks.md 第二、四节）。
// 只改画面：模块存在编辑状态里（groups 那一栏），不进方案，运行和成绩都不看它。圈到哪看 packages/levels/src/modules.ts，里外两段线看 module-wires.ts。
import type { CanvasEditorState, CanvasGraph, CanvasModule, ModuleKind } from '@agent-learning/contracts';
import { findModules, MODULES, moduleCardId, moduleOfCard, recognise } from '../../../../packages/levels/src/modules';
import type { Recognised } from '../../../../packages/levels/src/modules';
import { changeModules, moduleHolding } from '../../../../packages/levels/src/module-wires';
import type { ModuleBoard } from '../../../../packages/levels/src/module-wires';

/** 收着的这个模块。没收就是 undefined。 */
export const keptModule = (groups: readonly CanvasModule[], module: ModuleKind): CanvasModule | undefined => groups.find(item => item.module === module);
const newModule = (module: ModuleKind, nodeIds: readonly string[]): CanvasModule => ({ id: moduleCardId(module), name: MODULES[module].name, nodeIds: [...nodeIds], collapsed: true, module });
/**
 * “收成模块”：选中的认得出是哪一个，就收好（已经收着的，是往里添）；认不出，text 是给学习者看的话，模块不变。
 * 只换 groups，方案一根线都不动。原来跨过边界的线不用重接，读的时候（moduleWires）自己分成里外两段。
 */
export function collectModule(board: ModuleBoard, selected: readonly string[], names: Readonly<Record<string, string>> = {}): { readonly groups: readonly CanvasModule[]; readonly result: Recognised } {
  const { groups } = board, result = recognise(board.graph, selected, { names, groups });
  if (!result.ok) return { groups, result };
  const { module, nodeIds } = result, held = keptModule(groups, module);
  return { groups: changeModules(board, held ? groups.map(item => item === held ? { ...item, nodeIds: [...nodeIds] } : item) : [...groups, newModule(module, nodeIds)]), result };
}
/** 进到模块里从组件箱拿的，直接算这个模块的。卡刚放上，还没有线。 */
export const addToModule = (groups: readonly CanvasModule[], module: ModuleKind, nodeId: string): CanvasModule[] => groups.map(item => item.module === module && !item.nodeIds.includes(nodeId) ? { ...item, nodeIds: [...item.nodeIds, nodeId] } : item);
/** 组件删掉了，模块里也去掉；接着它的半段线一起去掉。剩一张模块也还在，一张不剩才没有。什么都没变时原样返回同一个数组。 */
export function pruneModules(groups: readonly CanvasModule[], existing: Iterable<string>): readonly CanvasModule[] {
  const ids = new Set(existing), live = ({ nodeId }: { readonly nodeId: string }) => ids.has(nodeId) || moduleOfCard(nodeId) !== undefined;
  let changed = false;
  const next = groups.flatMap(item => {
    const { segments = [], ...rest } = item, nodeIds = item.nodeIds.filter(id => ids.has(id)), kept = segments.filter(({ from, to }) => live(from) && live(to));
    if (nodeIds.length === item.nodeIds.length && kept.length === segments.length) return [item];
    changed = true;
    return nodeIds.length ? [{ ...rest, nodeIds, ...(kept.length ? { segments: kept } : {}) }] : [];
  });
  return changed ? next : groups;
}
/**
 * 进下一关时替学习者收好：旧进度里没收过的、里面被删光过的，照“收成模块”的规矩收；已经收着的留着，后来在外面接的也收进去。
 * 只接了一头的线不带过去。graph 是下一关打开时的画布。
 */
export function gatherModules(graph: CanvasGraph, groups: readonly CanvasModule[]): CanvasModule[] {
  const kept = pruneModules(groups, graph.nodes.map(node => node.id)).map(({ segments: _segments, ...item }): CanvasModule => item);
  return findModules(graph).reduce<CanvasModule[]>((all, { module, nodeIds }) => {
    const held = keptModule(all, module), own = nodeIds.filter(id => { const holder = moduleHolding(all, id); return holder === null || holder === module; });
    if (held) return all.map(item => item === held ? { ...item, nodeIds: [...item.nodeIds, ...own.filter(id => !item.nodeIds.includes(id))] } : item);
    return own.length < 2 ? all : [...all, newModule(module, own)];
  }, kept);
}
/** 以前随便合的组不认了，丢掉，里面几张卡照样在画布上。别处读存档都过一遍格式核对，那里会丢；只有草稿是原样读出来的，用这个。没有旧组，原样返回。 */
export function dropOldGroups(editorState: CanvasEditorState): CanvasEditorState {
  const { groups = [] } = editorState, modules = groups.filter(item => 'module' in item);
  return modules.length === groups.length ? editorState : { ...editorState, groups: modules };
}
