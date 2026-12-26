// 和模块有关的两种步骤：“收成模块”“进到模块里”。两套引导（画布关、会话关）都用这里的规则，各自只管怎么画、怎么存。
// 细案见 docs/plans/learner-experience/modules-tasks.md 第四、五节。这里只有规则，不画界面。
import type { CanvasEndpoint, CanvasGraph, CanvasModule, ModuleKind } from '@agent-learning/contracts';
import { CANVAS_VERSION, MODULE_KINDS } from '@agent-learning/contracts';
import { canvasPort, connectCanvasEdge } from '../../../../../packages/capabilities/src';
import { moduleCardId, moduleHome, moduleParts, moduleTakes } from '../../../../../packages/levels/src/modules';
import { houseCards, moduleHolding, replaceGraph } from '../../../../../packages/levels/src/module-wires';
import { addToModule, keptModule } from '../../editor/modules';
import type { CanvasTransactionHandle } from '../../editor/sharedcanvas';

/** 模块的步骤要学习者做哪一样，也是“帮我做这一步”替他做哪一样。 */
export type ModuleHelp =
  /** 选中这个模块的几样，点“收成模块”。 */
  | { readonly does: 'collect'; readonly module: ModuleKind }
  /** 双击模块进到里面。back：看过以后还要点“回到上一层”出来，才算做到。 */
  | { readonly does: 'enter'; readonly module: ModuleKind; readonly back?: boolean };

/** 做过、后来又看不出来的两样：进去过、出来过。记在这个任务的进度里，换任务就清掉。
 * 收没收成不用记，看画布上有没有：收完又撤销了，这一步跟着退回没做，要再收一次。 */
export type ModuleMark = `${'entered' | 'left'}:${ModuleKind}`;
const MARK = new RegExp(`^(entered|left):(${MODULE_KINDS.join('|')})$`, 'u');
export const isModuleMark = (value: string): value is ModuleMark => MARK.test(value);

/** 判断要看的：画布上收着的模块，和这个任务里记下的几样。 */
export interface ModuleSight { readonly groups: readonly CanvasModule[]; readonly marks: readonly string[] }
const marked = ({ marks }: ModuleSight, mark: ModuleMark) => marks.includes(mark);

/** 这一步做到了没有。 */
export function moduleDone(help: ModuleHelp, sight: ModuleSight): boolean {
  if (help.does === 'collect') return !!keptModule(sight.groups, help.module);
  return marked(sight, `${help.back ? 'left' : 'entered'}:${help.module}`);
}
/**
 * 要进的模块画布上没有：里面的卡被他删光了，模块跟着没了。卡由引导带他放回来、接好；没有门可进，这一步就不拦着他，进下一关时替他收好。
 * 这个任务里有“收成模块”那一步的，不算：带他再收一次。
 */
export function moduleGone(help: ModuleHelp, task: readonly (ModuleHelp | undefined)[], sight: ModuleSight): boolean {
  return help.does === 'enter' && !keptModule(sight.groups, help.module) && !task.some(other => other?.does === 'collect' && other.module === help.module && !moduleDone(other, sight));
}
/** 从一串步骤的 help 里挑出模块的那几条。别的都是 undefined。 */
export const moduleHelp = (help: { readonly does: string } | undefined): ModuleHelp | undefined => help?.does === 'collect' || help?.does === 'enter' ? help as ModuleHelp : undefined;

/**
 * 现在该新记下哪几样：只记这个任务的步骤用得上的。inside 是现在在哪个模块里，was 是刚才在哪个里。
 * 进去过、现在又不在里面，就是出来了，不一定看得见他出来：在里面时刷新、换关，再打开时人已经在外面。没进去过的不算。
 */
export function newMarks(task: readonly (ModuleHelp | undefined)[], sight: ModuleSight, inside: ModuleKind | null, was: ModuleKind | null): ModuleMark[] {
  const marks = task.flatMap((help): ModuleMark[] => {
    if (help?.does !== 'enter') return [];
    return [...(inside === help.module ? [`entered:${help.module}` as const] : []), ...(help.back && inside !== help.module && (was === help.module || marked(sight, `entered:${help.module}`)) ? [`entered:${help.module}` as const, `left:${help.module}` as const] : [])];
  });
  return [...new Set(marks)].filter(mark => !marked(sight, mark));
}

// ---- 在哪一层动手 ----
/** 画布上圈一张卡，旁边写一句。nodeId 可以是模块卡。 */
export interface LayerSpot { readonly nodeId: string; readonly label: string }
export const ENTER_LABEL = '双击进去', PICK_LABEL = '按住 Shift 点它', DROP_LABEL = '它也选上了，按住 Shift 再点它一下', COLLECT_LABEL = '点这里';
/**
 * 这一步要动的东西在哪一层（layer：模块，或者外面 null），人现在在哪一层（inside）。不在一层，就先圈该点的那一处：
 * 人在外面，圈要进的那个模块；人在里面，给一张外面的卡就行：画布看不到它，会自己圈“回到上一层”、自己写那句话，所以 label 空着。在一层、或者说不清，是 null。
 */
export function layerSpot(layer: ModuleKind | null | undefined, inside: ModuleKind | null, graph: CanvasGraph, groups: readonly CanvasModule[]): LayerSpot | null {
  if (layer === undefined || layer === inside) return null;
  if (inside === null) return layer !== null && keptModule(groups, layer) ? { nodeId: moduleCardId(layer), label: ENTER_LABEL } : null;
  const out = graph.nodes.find(node => moduleHolding(groups, node.id) !== inside);
  return out ? { nodeId: out.id, label: '' } : null;
}
/** 模块的步骤该在哪一层动手。收成模块在外面点；进去看看再回来，进去过了就该出来了。 */
export function moduleLayer(help: ModuleHelp, sight: ModuleSight): ModuleKind | null {
  return help.does === 'collect' || help.back && marked(sight, `entered:${help.module}`) ? null : help.module;
}
/**
 * 画布上还没有的这几种，该在哪一层拿：归哪个收着的模块，就进到哪个里面；别的在外面（null）。
 * 同一种在几处都用得上、说不准的是 undefined。归不归，照认模块的规则：假装放上去了，看它算谁的。
 */
export function homesOf(kinds: readonly string[], graph: CanvasGraph, groups: readonly CanvasModule[]): readonly (ModuleKind | null | undefined)[] {
  const kept = groups.map(item => item.module), fresh = kinds.map((kind, index) => ({ id: ` new-${index}`, kind, version: CANVAS_VERSION, config: {} })), after = { ...graph, nodes: [...graph.nodes, ...fresh] };
  return fresh.map(({ id, kind }) => {
    const home = moduleHome(after, id);
    return home === undefined ? kept.some(module => moduleTakes(module, kind)) ? undefined : null : home && kept.includes(home) ? home : null;
  });
}
/** 要拿的这几种先去哪一层：人在的这一层有要拿的，就在这儿拿；没有，先去模块里，再回外面。都说不准，或者一样都不缺，是 undefined。 */
export function takeLayer(kinds: readonly string[], graph: CanvasGraph, groups: readonly CanvasModule[], inside: ModuleKind | null): ModuleKind | null | undefined {
  const homes = homesOf(kinds, graph, groups);
  return homes.includes(inside) ? inside : homes.find(home => home) ?? (homes.includes(null) ? null : undefined);
}
/** 替他接这一根，接好以后画在哪一层：没有口可走、要先挪的卡，照挪好以后算。跨着两层接的，在外面看。 */
export function wireLayer(graph: CanvasGraph, groups: readonly CanvasModule[], from: CanvasEndpoint, to: CanvasEndpoint): ModuleKind | null {
  let housed = groups;
  if (moduleHolding(groups, from.nodeId) !== moduleHolding(groups, to.nodeId)) try {
    const kind = canvasPort(graph, from, 'output')?.type === 'control' ? 'control' : 'data';
    housed = houseCards(replaceGraph(connectCanvasEdge(graph, { id: ' help', kind, from, to }), groups), graph);
  } catch { /* 接不了的，画布自己会说为什么。 */ }
  const layer = moduleHolding(housed, from.nodeId);
  return layer === moduleHolding(housed, to.nodeId) ? layer : null;
}
/** 选中的里面，不归这个模块的几样：前面拉线、打开设置时顺带选上的。还没接线的备料、多放的空卡，选不选都行，不算。 */
function strayPicks(module: ModuleKind, graph: CanvasGraph, selected: readonly string[]): readonly string[] {
  const { needed, loose, copies } = moduleParts(graph, module), own = new Set([...needed, ...loose, ...copies]);
  return selected.filter(id => !own.has(id) && graph.nodes.some(node => node.id === id));
}
/**
 * 收成模块那一步，还没点中的几样。画布上一起圈出来，点中一个少一个。pick：是要他选中的，不是叫他打开看的。
 * 开始选了，又多选了别的，先只圈多选的：不放掉它，点“收成模块”收不成。一样都没选对以前不提：那是上一步留下的，他接着点第一样时多半就放掉了。
 */
export function collectSpots(help: ModuleHelp | undefined, graph: CanvasGraph, selected: readonly string[]): readonly (LayerSpot & { readonly pick: true })[] {
  if (help?.does !== 'collect') return [];
  const { needed } = moduleParts(graph, help.module), strays = needed.some(id => selected.includes(id)) ? strayPicks(help.module, graph, selected) : [];
  if (strays.length) return strays.map(nodeId => ({ nodeId, label: DROP_LABEL, pick: true }));
  return needed.filter(id => !selected.includes(id)).map(nodeId => ({ nodeId, label: PICK_LABEL, pick: true }));
}
/**
 * 轮到收成模块了：“收成模块”按钮摆出来，第一次收的第二关也一样。要点的几样都选中、没有多选的，按钮上再挂一块“点这里”；还没选好，label 空着。
 * 不是这一步、画布上一样都没有，是 null。
 */
export function collectHint(help: ModuleHelp | undefined, graph: CanvasGraph, selected: readonly string[]): { readonly label: string } | null {
  if (help?.does !== 'collect' || !moduleParts(graph, help.module).needed.length) return null;
  return { label: collectSpots(help, graph, selected).length ? '' : COLLECT_LABEL };
}

// ---- 替他做 ----
/** 画布交出来的几个动作。“帮我做这一步”和学习者自己点，走的是同一条路。画布还没装好时是 null，什么都不做。 */
export type ModuleCanvas = Pick<CanvasTransactionHandle, 'enterModule' | 'leaveModule' | 'currentModule' | 'collectModule'>;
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

/**
 * 替他接好以后，新放的几张卡属于哪个已经收着的模块，就收进去；不属于的留在外面。方案一根线都不动。
 * 他自己拿的，放在哪就在哪；只有留在那儿新接的线就没有口可走的，才挪到该在的那一层。
 */
export function adoptCards(before: CanvasGraph, after: CanvasGraph, groups: readonly CanvasModule[]): readonly CanvasModule[] {
  const had = new Set(before.nodes.map(node => node.id));
  const adopted = groups.map(item => item.module).reduce<readonly CanvasModule[]>((all, module) => {
    const { needed, loose } = moduleParts(after, module);
    return [...needed, ...loose].filter(id => !had.has(id) && moduleHolding(all, id) === null).reduce<readonly CanvasModule[]>((next, id) => addToModule(next, module, id), all);
  }, groups);
  const board = replaceGraph(after, adopted), housed = houseCards(board, before);
  return housed === board.groups ? adopted : housed;
}
