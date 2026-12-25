// 画布上每一块（组件、组、模块卡、输入块输出块）和画布之间怎么说话。TeachingCanvas 给，各块用。
import { createContext, useContext } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { CanvasEdge, CanvasGraph, ModuleKind } from '@agent-learning/contracts';
import { draftEdge, portKey } from './gestures';
import type { ConnectionDraft, SelectedPort, WireRules } from './gestures';
import type { CanvasPoint } from './geometry';
import type { ComponentDetailsTab } from './visual-model';

export type Layer = 'all' | 'data' | 'control';
/** 画布上挂的小牌子跟着画布缩小，但字不小于 13px。 */
export const tagScale = (zoom: number) => Math.max(1, 13 / 16 / zoom);
/** 一根线的两头。方案写回去再画出来会换编号，认刚接上的那根就认两头。 */
export const wireEnds = ({ from, to }: Pick<CanvasEdge, 'from' | 'to'>) => `${portKey(from)}>${portKey(to)}`;
export const samePort = (a: SelectedPort | null, b: SelectedPort) => a?.nodeId === b.nodeId && a.port === b.port && a.direction === b.direction;

export interface Interaction {
  /** 这一层画出来的图。有模块时，模块卡、输入块、输出块也在里面。 */
  graph: CanvasGraph; locked: boolean;
  /** 哪两个口能接。 */
  rules: WireRules;
  /** 带来的组件上不能改的收数据的口。 */
  fixed: ReadonlySet<string>;
  /** 会话关：双击组件看介绍，只有 LLM Call 有设置。 */
  introduces: boolean; pending: ConnectionDraft | null;
  snap: SelectedPort | null; invalid: SelectedPort | null;
  /** The wire that was just joined, while its confirmation plays. */
  landedEdge: string | null;
  port(endpoint: SelectedPort): void;
  startPort(event: ReactPointerEvent, endpoint: SelectedPort): void;
  inspectNode(nodeId: string, initialTab?: ComponentDetailsTab): void;
  deleteNode(nodeId: string): void;
  reconnect(event: ReactPointerEvent | null, id: string, moving: SelectedPort['direction']): void;
  dragCurve(id: string, index: number, seed: CanvasPoint, event: ReactPointerEvent): void;
  curve(id: string, index: number, point: CanvasPoint | null): void;
  /** 选中一根线，接着按 Delete 就能删。 */
  selectWire(id: string): void;
  /** 合组：展开、收起、改名、拆开。只改画面，不改方案。 */
  openGroup(id: string, open: boolean): void;
  renameGroup(id: string): void;
  ungroup(id: string): void;
  /** 把接好的这一样收进它前后都连着的那一组，或者收进它该在的那个模块。 */
  joinGroup(nodeId: string): void;
  /** 进到模块里面；nodeId 是进去以后停在哪一张上。 */
  enterModule(module: ModuleKind, nodeId?: string): void;
  releaseModule(module: ModuleKind): void;
}
export const InteractionContext = createContext<Interaction | null>(null);
export const useInteraction = () => useContext(InteractionContext)!;

/** 手里拿着一根线时，这个口接不接得上。 */
export const accepts = ({ graph, pending, fixed, rules }: Interaction, endpoint: SelectedPort): boolean => Boolean(pending && endpoint.direction === pending.moving && !(endpoint.direction === 'input' && fixed.has(portKey(endpoint))) && !rules.error(draftEdge(graph, pending, endpoint, 'preview', rules)));
/** 刚接上的那根线，有一头是不是这个口。 */
export const landedOn = ({ graph, landedEdge }: Interaction, endpoint: SelectedPort): boolean => landedEdge !== null && graph.edges.some(edge => wireEnds(edge) === landedEdge && samePort({ ...(endpoint.direction === 'input' ? edge.to : edge.from), direction: endpoint.direction }, endpoint));
