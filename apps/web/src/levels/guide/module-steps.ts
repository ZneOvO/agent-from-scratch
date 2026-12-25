// 和模块有关的两种步骤：“收成模块”“进到模块里”。两套引导（画布关、会话关）都用这里的规则，各自只管怎么画、怎么存。
// 细案见 docs/plans/learner-experience/modules-tasks.md 第四、五节。这里只有规则，不画界面。
import type { CanvasGraph, EditorGroup, ModuleKind } from '@agent-learning/contracts';
import { MODULE_KINDS } from '@agent-learning/contracts';
import { moduleCardId, moduleParts } from '../../../../../packages/levels/src/modules';
import type { Recognised } from '../../../../../packages/levels/src/modules';
import { moduleHolding } from '../../../../../packages/levels/src/module-wires';
import { addToModule, moduleGroup } from '../../editor/groups';

/** 模块的步骤要学习者做哪一样，也是“帮我做这一步”替他做哪一样。 */
export type ModuleHelp =
  /** 选中这个模块的几样，点“收成模块”。 */
  | { readonly does: 'collect'; readonly module: ModuleKind }
  /** 双击模块进到里面。back：看过以后还要点“回到上一层”出来，才算做到。 */
  | { readonly does: 'enter'; readonly module: ModuleKind; readonly back?: boolean };

/** 做过、后来又看不出来的三样：收成过、进去过、出来过。记在这个任务的进度里，换任务就清掉。
 * 收成过要记，是因为拆开以后引导不催他再收。 */
export type ModuleMark = `${'collected' | 'entered' | 'left'}:${ModuleKind}`;
const MARK = new RegExp(`^(collected|entered|left):(${MODULE_KINDS.join('|')})$`, 'u');
export const isModuleMark = (value: string): value is ModuleMark => MARK.test(value);

/** 判断要看的：画布上收着的组，和这个任务里记下的几样。 */
export interface ModuleSight { readonly groups: readonly EditorGroup[]; readonly marks: readonly string[] }
const marked = ({ marks }: ModuleSight, mark: ModuleMark) => marks.includes(mark);

/** 这一步做到了没有。 */
export function moduleDone(help: ModuleHelp, sight: ModuleSight): boolean {
  if (help.does === 'collect') return !!moduleGroup(sight.groups, help.module) || marked(sight, `collected:${help.module}`);
  return marked(sight, `${help.back ? 'left' : 'entered'}:${help.module}`);
}
/**
 * 要进的模块画布上没有：收过又拆开了，或者前面的任务里就拆了。没有门可进，也不催他再收，这一步就不拦着他。
 * 同一个任务里前面还有没做的“收成模块”，不算：那是还没轮到。
 */
export function moduleGone(help: ModuleHelp, task: readonly (ModuleHelp | undefined)[], sight: ModuleSight): boolean {
  return help.does === 'enter' && !moduleGroup(sight.groups, help.module) && !task.some(other => other?.does === 'collect' && other.module === help.module && !moduleDone(other, sight));
}
/** 从一串步骤的 help 里挑出模块的那几条。别的都是 undefined。 */
export const moduleHelp = (help: { readonly does: string } | undefined): ModuleHelp | undefined => help?.does === 'collect' || help?.does === 'enter' ? help as ModuleHelp : undefined;

/** 现在该新记下哪几样：只记这个任务的步骤用得上的。inside 是现在在哪个模块里，was 是刚才在哪个里。 */
export function newMarks(task: readonly (ModuleHelp | undefined)[], sight: ModuleSight, inside: ModuleKind | null, was: ModuleKind | null): ModuleMark[] {
  const marks = task.flatMap((help): ModuleMark[] => {
    if (!help) return [];
    if (help.does === 'collect') return moduleGroup(sight.groups, help.module) ? [`collected:${help.module}`] : [];
    return [...(inside === help.module ? [`entered:${help.module}` as const] : []), ...(help.back && was === help.module && inside !== was ? [`entered:${help.module}` as const, `left:${help.module}` as const] : [])];
  });
  return [...new Set(marks)].filter(mark => !marked(sight, mark));
}

// ---- 在哪一层动手 ----
/** 画布上圈一张卡，旁边写一句。nodeId 可以是模块卡。 */
export interface LayerSpot { readonly nodeId: string; readonly label: string }
export const ENTER_LABEL = '双击进去', BACK_LABEL = '点这里，回到外面', PICK_LABEL = '按住 Shift 点它', COLLECT_LABEL = '点这里';
/**
 * 这一步要动的东西在哪一层（layer：模块，或者外面 null），人现在在哪一层（inside）。不在一层，就先圈该点的那一处：
 * 人在外面，圈要进的那个模块；人在里面，圈“回到上一层”（随便给一张外面的卡，画布自己知道该圈哪）。在一层、或者说不清，是 null。
 */
export function layerSpot(layer: ModuleKind | null | undefined, inside: ModuleKind | null, graph: CanvasGraph, groups: readonly EditorGroup[]): LayerSpot | null {
  if (layer === undefined || layer === inside) return null;
  if (inside === null) return layer !== null && moduleGroup(groups, layer) ? { nodeId: moduleCardId(layer), label: ENTER_LABEL } : null;
  const out = graph.nodes.find(node => moduleHolding(groups, node.id) !== inside);
  return out ? { nodeId: out.id, label: BACK_LABEL } : null;
}
/** 模块的步骤该在哪一层动手。收成模块在外面点；进去看看再回来，进去过了就该出来了。 */
export function moduleLayer(help: ModuleHelp, sight: ModuleSight): ModuleKind | null {
  return help.does === 'collect' || help.back && marked(sight, `entered:${help.module}`) ? null : help.module;
}
/** 收成模块那一步，还没点中的几样。画布上一起圈出来，点中一个少一个。pick：是要他选中的，不是叫他打开看的。 */
export function collectSpots(help: ModuleHelp | undefined, graph: CanvasGraph, selected: readonly string[]): readonly (LayerSpot & { readonly pick: true })[] {
  if (help?.does !== 'collect') return [];
  return moduleParts(graph, help.module).needed.filter(id => !selected.includes(id)).map(nodeId => ({ nodeId, label: PICK_LABEL, pick: true }));
}
/** 要点的几样都选中了，就轮到“收成模块”按钮：挂一块“点这里”。没选齐、画布上一样都没有，是 null。 */
export function collectHint(help: ModuleHelp | undefined, graph: CanvasGraph, selected: readonly string[]): { readonly label: string } | null {
  if (help?.does !== 'collect' || !moduleParts(graph, help.module).needed.length || collectSpots(help, graph, selected).length) return null;
  return { label: COLLECT_LABEL };
}

// ---- 替他做 ----
/** 画布交出来的几个动作（任务 3 定的）。“帮我做这一步”和学习者自己点，走的是同一条路。 */
export interface ModuleCanvas {
  /** 进到模块里，停在这张卡上。没收这个模块就是 false。 */
  enterModule(module: ModuleKind, nodeId?: string): boolean;
  leaveModule(): void;
  currentModule(): ModuleKind | null;
  /** 和选中这几样、点“收成模块”一样。认不出时带着那句话。 */
  collectModule(nodeIds: readonly string[]): Recognised;
}
/** 从画布的句柄里拿出这几个动作。画布还没有模块这一套时是 null，替做照老样子。 */
export const moduleCanvas = (handle: object | null | undefined): ModuleCanvas | null => handle && 'enterModule' in handle ? handle as ModuleCanvas : null;
/** 先走到要动手的那一层，看得见再动。nodeId 是进去以后停在哪张卡上。 */
export function goToLayer(canvas: ModuleCanvas | null | undefined, layer: ModuleKind | null | undefined, nodeId?: string): void {
  if (!canvas || layer === undefined) return;
  if (layer === null) { if (canvas.currentModule() !== null) canvas.leaveModule(); } else canvas.enterModule(layer, nodeId);
}
/** 模块的步骤替他做一下。进去看看再回来要按两下：先进去，再出来，中间看得见里面。 */
export function helpModule(help: ModuleHelp, canvas: ModuleCanvas | null | undefined, graph: CanvasGraph, sight: ModuleSight): void {
  if (!canvas) return;
  goToLayer(canvas, moduleLayer(help, sight));
  if (help.does === 'collect') canvas.collectModule(moduleParts(graph, help.module).needed);
}

/** 替他接好以后，新放的几张卡属于哪个已经收着的模块，就收进去；不属于的留在外面。方案一根线都不动。 */
export function adoptCards(before: CanvasGraph, after: CanvasGraph, groups: readonly EditorGroup[]): readonly EditorGroup[] {
  const had = new Set(before.nodes.map(node => node.id));
  return groups.flatMap(group => group.module ?? []).reduce<readonly EditorGroup[]>((all, module) => {
    const { needed, loose } = moduleParts(after, module);
    return [...needed, ...loose].filter(id => !had.has(id) && moduleHolding(all, id) === null).reduce<readonly EditorGroup[]>((next, id) => addToModule(next, module, id), all);
  }, groups);
}
