import { CANVAS_LEGACY_BUDGET } from '@agent-learning/contracts';
import { createContext, useContext, useEffect, useLayoutEffect, useImperativeHandle, useId, useMemo, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { Icon } from '../../ui/Icon';
import { createPortal, flushSync } from 'react-dom';
import { Background, BaseEdge, Controls, ControlButton, EdgeLabelRenderer, Handle, Position, ReactFlow, ReactFlowProvider, ViewportPortal, getViewportForBounds, useReactFlow, useUpdateNodeInternals, useViewport } from '@xyflow/react';
import type { Edge, EdgeProps, Node, NodeProps } from '@xyflow/react';
import { CANVAS_VERSION } from '@agent-learning/contracts';
import type { CanvasEdge, CanvasGraph, Diagnostic, EditorGroup, TeachingComponent } from '@agent-learning/contracts';
import { canvasConnectionError, canvasPort, canvasStarts, CANVAS_COMPONENTS, isDataOnlyKind, teachingComponentsForLevel, teachingQuantity, unusedDataComponents } from '../../../../../packages/capabilities/src';
import { CanvasHistory, addIndependentNode, connectDocument, defaultConfig, nodeObservations, removeElements } from './state';
import type { CanvasDocument, CanvasObservation } from './state';
import '@xyflow/react/dist/style.css';
import './canvas.css';
import { ComponentGraphic, ComponentIcon } from './ComponentGraphic';
import { CONTROLS_TAUGHT, componentAppearance, componentTitle, portName, portTaught, portTone } from './visual-model';
import { useShowDevInfo } from '../../ui/dev-info';
import type { ComponentDetailsTab, NodeVisualModel } from './visual-model';
import { ARROW_STROKE_WIDTH, GROUP_ICONS, GROUP_ICON_LIMIT, GROUP_TITLE, PORT_SOCKET_RADIUS, groupPortParts, nodeGeometry, portTargetSize, projectNodes } from './geometry';
import { CANVAS_ZOOM, CANVAS_FIT_OPTIONS, editableViewport, canvasPointFromScreen } from './viewport';
import type { CanvasViewport } from './viewport';
import type { CanvasPoint, NodeGeometry } from './geometry';
import { closestCompatiblePort, draftEdge, elementPort, endpointPoint, insideSurface, portKey, surfacePanVelocity } from './gestures';
import type { ConnectionDraft, SelectedPort } from './gestures';
import { canvasBounds, insertRoutePoint, routeCanvas, visibleCurve } from './routing';
import type { RoutedEdge } from './routing';
import type { Box } from './curves';
import { WirePreview } from './WirePreview';
import type { WireAim } from './WirePreview';
import { useSettledWire } from './use-settled-wire';
import { availablePosition, FLOW_GAP, neighborhoodView, roomOnLeft, SESSION_ZOOM } from './layout';
import { wireMiddle, wiresNear } from './wire-pick';
import { arrangeScene, plugPorts, FRAME_TAB, canvasLinks, groupDisplay, placed, wireGeometry } from './group-display';
import type { GroupCard, GroupDisplay, GroupFrame, OpenedEnd } from './group-display';
import { DEFAULT_GROUP_NAME, boundaryPorts, expandFor, groupOf, groupProblem, joinable, joinGroup, mergeGroup, pruneGroups, renameGroup, setCollapsed, ungroup } from '../groups';
import { displayBoxes, roomToOpen, shifted } from './group-room';
import type { Shifts } from './group-room';
import type { RuntimeProjection } from '../../workspace/runtime-projection';
import { useRuntimeDecoration } from '../use-runtime-decoration';
import { useRuntimePlayback } from './use-runtime-playback';

export interface CanvasChange { reason: string; semantic: boolean }
export interface CanvasLocation { nodeId: string; port?: string; /** 顺手选中它，二十来张里才认得出是哪一张。 */ select?: true }
/** 点组件箱加进来的组件放哪：画布中间，或者挨着某种组件。给一串就按顺序试，第一个空着的位置算数。
 * makeRoom 只管左边：左边放不下，就把那个组件和它右边的一起往右挪，腾出位置。 */
export type CanvasPlacement = 'center' | { readonly beside: string; readonly side: 'left' | 'right' | 'above' | 'below'; readonly makeRoom?: boolean };
/** External configuration uses the same synchronous transaction and undo history as gestures. */
export interface CanvasTransactionHandle {
  commit(transform: (current: CanvasDocument) => CanvasDocument, change: CanvasChange): void;
  /** 和在组件箱里点一下一样：放在关卡说好的位置，能撤销。 */
  add(kind: string): void;
  /** 和从输出端口拖到输入端口一样，能撤销。输入端口上原来的线会被换掉。 */
  connect(from: { nodeId: string; port: string }, to: { nodeId: string; port: string }): void;
  /** 和点组上的“展开”“收起”一样：展开放不下时旁边的让开，收起时放回来。 */
  openGroup(id: string, open: boolean): void;
  /** 画布上现在的组。 */
  groups(): readonly EditorGroup[];
}
/** 画布上圈出来的一样，旁边写 label。pick：要他选中它（合组），不是叫他打开看；不写就是打开看。 */
export interface CanvasSpot { readonly nodeId: string; readonly label: string; readonly pick?: boolean }
/**
 * 会话关的画布（session-canvas-spec.md 第二节“能动什么”）。给了它就是会话关：组件箱只有这一关能拿的几种，带来的不能删，
 * 收数据的线也不能动；执行线随便改，一个入口能收好几根；路线提示不给学习者看。第 1–4 关不给。
 */
export interface CanvasSession {
  /** 这一关能拿的几种，每种最多几张（画布上一共）。一样都拿不了就是空的。 */
  readonly limits: Readonly<Record<string, number>>;
  /** 从哪带来的，例如“第四关”。 */
  readonly from: string;
  /** 带来的组件。 */
  readonly brought: readonly string[];
  /** 带来的组件上，现在能改的那几个收数据的口。收在组里也在卡片上露出来。写了 direction: 'output' 的是往外给的口，只管露出来：往外给本来就不拦。 */
  readonly opened: readonly OpenedEnd[];
  /** 组件箱最上面的一句话，例如“这个任务不用接线。” */
  readonly note?: string;
  /** 方案从哪张开始。刚拿出来的卡还没接线，光看图说不准是哪一张。 */
  readonly start: string | null;
  /** 只能看：以前那次用的方案、通过的方案。没有组件箱，工具条上只留看的几样。 */
  readonly viewOnly?: boolean;
}
export interface TeachingCanvasProps extends CanvasDocument {
  /** 第几关。会话关从 5 起，另外给 session。 */
  level: number;
  session?: CanvasSession;
  /** 端口照第几关的样子露出来，不写就是这一关。这一关新教的端口要晚点出现时，先给上一关的数。 */
  portLevel?: number;
  onChange(value: CanvasDocument, change: CanvasChange): void;
  diagnostics?: readonly Diagnostic[];
  observation?: CanvasObservation;
  runtime?: RuntimeProjection;
  decorationVisible?: boolean;
  semanticLocked?: boolean;
  /** Cancels in-flight gestures and blocks all editor actions without unmounting nodes or Run observations. */
  interactionSuspended?: boolean;
  unlockedKinds?: readonly string[];
  /** 撤销记录放在外面：会话关切到别的页，画布卸下来，回来还能接着撤销。不给就跟着画布走。 */
  undoHistory?: CanvasHistory;
  /** Switch workspaces without carrying undo or measured geometry across documents. */
  documentKey: string;
  location?: CanvasLocation;
  onLocate?(location: CanvasLocation): void;
  /** Read-only request. The consumer owns configuration commits. */
  onInspectNode?(nodeId: string, initialTab?: ComponentDetailsTab): void;
  transactionRef?: React.Ref<CanvasTransactionHandle>;
  createConfig?(component: TeachingComponent): CanvasGraph['nodes'][number]['config'];
  /** Floats over the top-left of the surface, e.g. the current task guide. */
  guide?: ReactNode;
  /** Height the guide takes when it is taller than one row, so fitting the graph keeps clear of it. */
  guideInset?: number;
  /** Extra controls at the end of the toolbar, e.g. the results toggle. */
  toolbarEnd?: ReactNode;
  /** The node whose details are open beside the canvas; it is marked on the surface. */
  inspectedNodeId?: string | null;
  /** A panel is open beside the canvas. In a narrow window the shelf steps aside for it. */
  sidePanelOpen?: boolean;
  /** 右边浮在画布上的那一栏盖住的宽度（像素）。画布铺到它底下，适配、定位、居中只算它左边看得见的部分（experience-interview.md 第四节第 12 条）。 */
  sideInset?: number;
  /** 引导正叫学习者动手的组件：在画布上圈出来，旁边写一句（第 13 条）。它收在组里时，圈那一组。要一次选好几样时给一串，一起圈。 */
  spotlight?: CanvasSpot | readonly CanvasSpot[] | null;
  /** 引导叫学习者合组、要点的几样也选齐了：“合成一组”按钮上挂 label 这块蓝牌子，起名框先填好 name。平时不给，起名框是空的。 */
  groupHint?: { readonly label: string; readonly name: string } | null;
  /** 组件箱底下的一句话，不写就用这一关通用的。 */
  shelfNote?: string;
  /** 这一步刚放出来的组件，没用过之前带一个“新”字。 */
  freshKinds?: readonly string[];
  /** 介绍页看完，这几种组件在组件箱里闪一下（访谈记录意见 5）。闪完调 onFlashed。 */
  flashKinds?: readonly string[];
  onFlashed?(): void;
  /** 引导里这一步要接的两个端口，会亮起来。按组件种类认；同一种有好几张时带着 nodeId，只亮那一张。cut 是这一步要删的线：亮的是那根线，点在它附近就先选中它。 */
  hintWire?: { readonly from: HintEnd; readonly to: HintEnd; readonly cut?: boolean } | undefined;
  /** 某种组件现在要提醒的一句话，代替它平时的说明。 */
  kindNotes?: Readonly<Record<string, string>>;
  /** 点组件箱加进来的组件放哪：画布中间，或者某种组件的左边、右边。不写就找最近的空位。 */
  placements?: Readonly<Record<string, CanvasPlacement | readonly CanvasPlacement[]>>;
}
export interface HintEnd { readonly kind: string; readonly port: string; readonly nodeId?: string }
/** 引导说的是不是画布上这一张。 */
const hinted = (end: HintEnd | undefined, node: { id: string; kind: string }) => end?.kind === node.kind && (end.nodeId ?? node.id) === node.id;
type Layer = 'all' | 'data' | 'control';
const SHELF_GROUPS = [{ tone: 'data', label: '输入与数据' }, { tone: 'control', label: '模型' }, { tone: 'tool', label: '工具' }, { tone: 'result', label: '循环与输出' }] as const;
/** 组件箱先分“只给数据”和“做事”两栏，每栏里再按上面四组分。 */
const SHELF_ROLES = [{ dataOnly: true, label: '只给数据', title: '不调用模型、不用工具；谁要用，就在谁动手前现做一份' }, { dataOnly: false, label: '做事', title: '调用模型、用工具、判断或转圈；有了判断和转圈，用执行线定先后' }] as const;
const ZOOM_STEPS = [0.5, 0.65, 0.8, 1, 1.25, 1.5];
/** 按住 Shift（也可以 Ctrl、⌘）点组件，一次选好几样，好合成一组。 */
const MULTI_SELECT_KEYS = ['Shift', 'Meta', 'Control'];
/** Space kept clear of the floating guide (top) and toolbar (bottom) when fitting the graph. */
const FIT_INSET = { top: 84, bottom: 76 };
/** 没人动过的画布从这个视野开始。 */
const UNTOUCHED_VIEW: CanvasViewport = { x: 0, y: 0, zoom: 1 };
const sameView = (a: CanvasViewport, b: CanvasViewport) => a.x === b.x && a.y === b.y && a.zoom === b.zoom;
/** 自动摆好以后，组件离画布四边至少留这么多。 */
const FIT_SIDE = 28;
/** 画布上挂的小牌子跟着画布缩小，但字不小于 13px。 */
const tagScale = (zoom: number) => Math.max(1, 13 / 16 / zoom);
const NARROW_WINDOW = 1200;
/** 引导替学习者展开的组，做完那一步过多久收回去：够看清线接上了。 */
const AUTO_CLOSE_MS = 700;
/** 一根线的两头。方案写回去再画出来会换编号，认刚接上的那根就认两头。 */
const wireEnds = ({ from, to }: Pick<CanvasEdge, 'from' | 'to'>) => `${portKey(from)}>${portKey(to)}`;
const NO_PORTS: readonly OpenedEnd[] = [];
interface Interaction {
  graph: CanvasGraph; locked: boolean;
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
  /** 把接好的这一样收进它前后都连着的那一组。 */
  joinGroup(nodeId: string): void;
}
const InteractionContext = createContext<Interaction | null>(null);
const useInteraction = () => useContext(InteractionContext)!;
type TeachingNode = Node<Omit<NodeVisualModel, 'ports'> & { geometry: NodeGeometry; layer: Layer; note?: string | undefined; hints: readonly string[]; spot?: string | undefined; /** “本轮新增上下文”里现在有几条，和它是不是正被更新。 */ count?: number | undefined; updating?: boolean | undefined; /** 能收进哪一组：那一组的名字。 */ join?: string | undefined }, 'teaching'>;
/** 类型名不能叫 group：画布组件库给这个名字配了黑边、灰底和内边距，会套在我们的卡片外面。 */
type GroupCardNode = Node<{ card: GroupCard; members: readonly { id: string; kind: string; title: string }[]; layer: Layer; hints: readonly string[]; spot?: string | undefined; acting?: string | undefined }, 'groupCard'>;
type GroupFrameNode = Node<{ frame: GroupFrame }, 'groupFrame'>;
type FlowNode = TeachingNode | GroupCardNode | GroupFrameNode;
/** rerouted：这根线接在收起的组卡片上。能在卡片上重接；走向跟着卡片走，不能加拐点。 */
/** cut：引导正叫学习者删这根线，那句话就贴在线的正中间，盖住组件也不躲开。 */
type TeachingEdge = Edge<{ route: RoutedEdge; manual: CanvasPoint[]; control: boolean; opacity: number; passed: boolean; rerouted: boolean; cut: boolean }, 'curve'>;
const dataOnlyIds = (graph: CanvasGraph): ReadonlySet<string> => new Set(graph.nodes.filter(node => isDataOnlyKind(node.kind)).map(node => node.id));
const samePort = (a: SelectedPort | null, b: SelectedPort) => a?.nodeId === b.nodeId && a.port === b.port && a.direction === b.direction;

function CanvasNodeView({ id, data }: NodeProps<TeachingNode>) {
  const interaction = useInteraction();
  const { zoom } = useViewport();
  const geometry = data.geometry;
  const updateInternals = useUpdateNodeInternals();
  useEffect(() => { updateInternals(id); }, [id, geometry, zoom, updateInternals]);
  const appearance = componentAppearance(data.kind), settings = !interaction.introduces || data.kind === 'llm.call';
  return <article className={`canvas-node tone-${appearance.tone} ${data.dataOnly ? 'role-data' : 'role-act'}`} data-node-id={id} data-state={data.state} data-unused={data.unused} data-updating={data.updating} data-diagnostic={Boolean(data.errors.length)} style={{ width: geometry.width, height: geometry.height, '--label-inset': `${geometry.labelInset}px` } as CSSProperties & { '--label-inset': string }}>
    <header className="canvas-drag" style={{ height: geometry.bodyHeight }}><ComponentGraphic kind={data.kind} geometry={geometry} title={data.title} state={data.state} diagnostic={Boolean(data.errors.length)} unused={data.unused} note={data.note} count={data.count} />
    </header>
    {data.entry && <span className="canvas-start-badge" title="没有执行线接进它的“进入”，就从它开始">起点</span>}
    {data.spot && <span className="canvas-spot-tag" style={{ scale: `${tagScale(zoom)}` }}>{data.spot}</span>}
    {data.join && !data.spot && <button type="button" className="canvas-join nodrag nopan" style={{ scale: `${1 / zoom}` }} title={`把“${data.title}”收进“${data.join}”`} aria-label={`把“${data.title}”收进“${data.join}”`} disabled={interaction.locked} onClick={event => { event.stopPropagation(); interaction.joinGroup(id); }}><Icon name="folder" size={14} />收进这一组</button>}
    {/* Counter-scaled so the action bar keeps its size at any zoom. */}
    <div className="canvas-node-actions nodrag nopan" style={{ transform: `translateX(-50%) scale(${1 / zoom})` }}>
      <button className="canvas-node-inspect nodrag nopan" aria-label={`${settings ? '配置' : '看介绍'} ${data.title}`} title={settings ? '打开设置（也可以双击组件；设置面板打开时，单击组件即可切换）' : '看它的介绍（也可以双击组件）'} onClick={() => interaction.inspectNode(id, 'configuration')}><Icon name={settings ? 'sliders' : 'book'} size={14} /><span>{settings ? '配置' : '看介绍'}</span></button>
      <button className="canvas-node-delete nodrag nopan" aria-label={`删除 ${data.title}`} title="删除组件（可撤销）" disabled={interaction.locked} onClick={() => interaction.deleteNode(id)}><Icon name="trash" size={14} /></button>
    </div>
    {geometry.ports.map(p => {
      const endpoint = { nodeId: id, port: p.name, direction: p.direction };
      const connected = interaction.graph.edges.some(edge => p.direction === 'input' ? edge.to.nodeId === id && edge.to.port === p.name : edge.from.nodeId === id && edge.from.port === p.name);
      const valid = interaction.pending && p.direction === interaction.pending.moving && !(p.direction === 'input' && interaction.fixed.has(portKey(endpoint))) && !canvasConnectionError(interaction.graph, draftEdge(interaction.graph, interaction.pending, endpoint));

      const label = `${p.direction === 'input' ? '输入' : '输出'} · ${portName(data.kind, p.name)}${p.required ? ' · 必须连上' : ''}`;
      return <div key={`${p.direction}:${p.name}`} className={`canvas-port ${p.direction} tone-${portTone(p)} ${p.type === 'control' ? 'control-port' : ''}`} style={{ left: p.x, top: p.y }} data-connected={connected} data-dimmed={data.layer !== 'all' && (p.type === 'control' ? 'control' : 'data') !== data.layer} data-compatible={Boolean(valid)} data-hinted={data.hints.includes(`${p.direction}:${p.name}`)} data-snapped={samePort(interaction.snap, endpoint)} data-invalid={samePort(interaction.invalid, endpoint)} data-fixed={samePort(interaction.pending?.fixed ?? null, endpoint)} data-landed={interaction.graph.edges.some(edge => wireEnds(edge) === interaction.landedEdge && (p.direction === 'input' ? edge.to : edge.from).nodeId === id && (p.direction === 'input' ? edge.to : edge.from).port === p.name)}>
        <Handle id={p.name} type={p.direction === 'input' ? 'target' : 'source'} position={p.direction === 'input' ? Position.Left : Position.Right} isConnectableStart={false} isConnectableEnd={false} aria-label={`${id} ${p.direction} ${p.name}`} title={label} data-port={`${id}:${p.direction}:${p.name}`} style={{ width: portTargetSize(zoom), height: portTargetSize(zoom), pointerEvents: 'auto' }} onPointerDown={event => interaction.startPort(event, endpoint)} />
        <button className="canvas-port-label nodrag nopan" style={{ minHeight: portTargetSize(zoom) }} disabled={interaction.locked} title={label} aria-pressed={samePort(interaction.pending?.fixed ?? null, endpoint)} aria-label={`${id} ${p.direction === 'input' ? '输入' : '输出'} ${p.name}`} onPointerDown={event => interaction.startPort(event, endpoint)} onClick={event => { if (event.detail === 0) interaction.port(endpoint); }}>{portName(data.kind, p.name)}</button>
      </div>;
    })}
  </article>;
}

function CurveEdge({ id, sourceX, sourceY, targetX, targetY, data, selected }: EdgeProps<TeachingEdge>) {
  const interaction = useInteraction();
  const { zoom } = useViewport();
  const markerId = `canvas-arrow-${useId().replaceAll(':', '')}`;
  const visible = visibleCurve(data?.route.curve ?? [], zoom), settling = useSettledWire(visible.curve), path = settling ?? visible.path;
  if (!data) return null;
  const points = data.route.points;
  // Design tokens: wires read their colours from CSS, so the palette lives in one place.
  const color = data.cut ? 'var(--danger)' : selected ? 'var(--accent)' : data.passed ? 'var(--success)' : data.control ? 'var(--tone-control)' : 'var(--tone-data)';
  const center = points.length ? wireMiddle(points) : { x: (sourceX + targetX) / 2, y: (sourceY + targetY) / 2 };
  // XYFlow's edge-side handle coordinates include half the hit area's width.
  // Reconnect grips stay at the logical socket, independently of shortened visible wires.
  const source = points[0] ?? { x: sourceX, y: sourceY }, target = points.at(-1) ?? { x: targetX, y: targetY };
  // 要删的线中间贴着牌子，就不在同一个地方再放“加拐点”的把手。
  const handles = data.manual.length ? data.manual.map((point, index) => ({ point, index })) : data.cut ? [] : [{ point: center, index: -1 }];
  return <><OpenArrow id={markerId} color={color} /><path className="canvas-wire-halo" d={path} style={{ opacity: data.opacity }} />{data.cut && <path className="canvas-wire-cut" d={path} />}
    <BaseEdge id={id} className={data.passed ? 'canvas-wire-passed' : ''} path={path} markerEnd={`url(#${markerId})`} interactionWidth={portTargetSize(zoom)} style={{ opacity: data.opacity, stroke: color, strokeWidth: data.cut ? 4 : selected ? 2.5 : 2, strokeLinecap: 'round', ...(data.control ? { strokeDasharray: '7 4' } : {}) }} />
    {data.cut && <EdgeLabelRenderer><button type="button" className="canvas-cut-tag nodrag nopan" data-cut={id} style={{ transform: `translate(-50%, -50%) translate(${center.x}px, ${center.y}px) scale(${tagScale(zoom)})` }} onClick={event => { event.stopPropagation(); interaction.selectWire(id); }}>{selected ? '选中了，按 Delete 删掉' : '点这根，再按 Delete'}</button></EdgeLabelRenderer>}
    {selected && <EdgeLabelRenderer>
      {!data.rerouted && handles.map(({ point, index }) => <button key={index} aria-label={`调整曲线 ${id}${index >= 0 ? ` 控制点 ${index + 1}` : ''}`} data-curve={id} data-point-index={index} className="canvas-curve nodrag nopan" style={{ minWidth: portTargetSize(zoom), minHeight: portTargetSize(zoom), transform: `translate(-50%, -50%) translate(${point.x}px, ${point.y}px)` }} onClick={event => event.stopPropagation()} onPointerDown={event => interaction.dragCurve(id, index, point, event)} onKeyDown={event => {
        const delta = { ArrowUp: [0, -10], ArrowDown: [0, 10], ArrowLeft: [-10, 0], ArrowRight: [10, 0] }[event.key];
        if (delta) { event.preventDefault(); event.stopPropagation(); interaction.curve(id, index, { x: point.x + delta[0]!, y: point.y + delta[1]! }); }
        if (event.key === 'Delete' && index >= 0) { event.preventDefault(); event.stopPropagation(); interaction.curve(id, index, null); }
      }}>↕</button>)}
      {!interaction.locked && (['output', 'input'] as const).map(moving => <button key={moving} className="canvas-reconnect nodrag nopan" data-reconnect={`${id}:${moving}`} aria-label={`重接${moving === 'output' ? '起点' : '终点'} ${id}`} title={`拖动重接${moving === 'output' ? '起点' : '终点'}`} style={{ left: moving === 'output' ? source.x : target.x, top: moving === 'output' ? source.y : target.y, width: portTargetSize(zoom), height: portTargetSize(zoom) }} onPointerDown={event => interaction.reconnect(event, id, moving)} onClick={event => { if (event.detail === 0) interaction.reconnect(null, id, moving); }} />)}
    </EdgeLabelRenderer>}
  </>;
}
/** 收起的组：一张卡片，只露出穿过边界的口，口上写“组件 · 端口”。露出来的口能直接接线，接的就是组里那个组件的端口。 */
function GroupCardView({ id, data }: NodeProps<GroupCardNode>) {
  const interaction = useInteraction();
  const { zoom } = useViewport();
  const { card } = data, geometry = card.geometry, acting = data.members.find(member => member.id === data.acting), shown = data.members.length > GROUP_ICON_LIMIT ? GROUP_ICON_LIMIT - 1 : GROUP_ICON_LIMIT;
  const updateInternals = useUpdateNodeInternals();
  useEffect(() => { updateInternals(id); }, [id, geometry, zoom, updateInternals]);
  return <article className="canvas-node canvas-group-card" data-group-id={card.group.id} data-acting={Boolean(data.acting)} style={{ width: geometry.width, height: geometry.height, '--label-inset': `${geometry.labelInset}px` } as CSSProperties & { '--label-inset': string }}>
    <div className="canvas-drag canvas-group-folder" style={{ height: geometry.height }} title="双击展开，看看组里的组件">
      <header className="canvas-group-title" style={{ height: GROUP_TITLE }}><Icon name="folder" size={24} /><strong title={card.group.name}>{card.group.name}</strong><span>{card.group.nodeIds.length} 样</span></header>
      <div className="canvas-group-icons" style={{ height: GROUP_ICONS }}>{data.members.slice(0, shown).map(member => <span key={member.id} className={`tone-${componentAppearance(member.kind).tone}`} title={member.title} data-acting={member.id === data.acting}><ComponentIcon kind={member.kind} /></span>)}{data.members.length > shown && <em>+{data.members.length - shown}</em>}</div>
      <footer className="canvas-group-foot">{acting ? <><span className="component-status-dot" aria-hidden="true" />{acting.title} 执行中</> : '双击展开'}</footer>
    </div>
    {data.spot && <span className="canvas-spot-tag" style={{ scale: `${tagScale(zoom)}` }}>{data.spot}</span>}
    <div className="canvas-node-actions nodrag nopan" style={{ transform: `translateX(-50%) scale(${1 / zoom})` }}>
      {/* 不让点击再传到卡片上：那会选中整组，里面几样一露出来就都是选中的。 */}
      <button className="nodrag nopan" onClick={event => { event.stopPropagation(); interaction.openGroup(card.group.id, true); }}>展开</button>
      <button className="nodrag nopan" onClick={() => interaction.renameGroup(card.group.id)}>改名</button>
      <button className="nodrag nopan" onClick={event => { event.stopPropagation(); interaction.ungroup(card.group.id); }}>拆开</button>
    </div>
    {geometry.ports.map(p => {
      const own = card.ports.find(item => item.name === p.name && item.direction === p.direction)!;
      const endpoint = { nodeId: own.nodeId, port: own.port, direction: own.direction };
      const valid = interaction.pending && p.direction === interaction.pending.moving && !(p.direction === 'input' && interaction.fixed.has(portKey(endpoint))) && !canvasConnectionError(interaction.graph, draftEdge(interaction.graph, interaction.pending, endpoint));
      const side = p.direction === 'input' ? '输入' : '输出', label = `${side} · ${p.name}`;
      const landed = interaction.graph.edges.some(edge => wireEnds(edge) === interaction.landedEdge && samePort({ ...(p.direction === 'input' ? edge.to : edge.from), direction: p.direction }, endpoint));
      return <div key={`${p.direction}:${p.name}`} className={`canvas-port ${p.direction} tone-${portTone(p)} ${p.type === 'control' ? 'control-port' : ''}`} style={{ left: p.x, top: p.y }} data-member={own.nodeId} data-member-port={own.port} data-connected="true" data-dimmed={data.layer !== 'all' && (p.type === 'control' ? 'control' : 'data') !== data.layer} data-compatible={Boolean(valid)} data-hinted={data.hints.includes(`${p.direction}:${p.name}`)} data-snapped={samePort(interaction.snap, endpoint)} data-invalid={samePort(interaction.invalid, endpoint)} data-fixed={samePort(interaction.pending?.fixed ?? null, endpoint)} data-landed={landed}>
        <Handle id={p.name} type={p.direction === 'input' ? 'target' : 'source'} position={p.direction === 'input' ? Position.Left : Position.Right} isConnectableStart={false} isConnectableEnd={false} aria-label={`${own.nodeId} ${p.direction} ${own.port}`} title={label} data-port={`${own.nodeId}:${p.direction}:${own.port}`} style={{ width: portTargetSize(zoom), height: portTargetSize(zoom), pointerEvents: 'auto' }} onPointerDown={event => interaction.startPort(event, endpoint)} />
        <button className="canvas-port-label canvas-group-port nodrag nopan" style={{ minHeight: portTargetSize(zoom) }} disabled={interaction.locked} title={label} aria-pressed={samePort(interaction.pending?.fixed ?? null, endpoint)} aria-label={`${own.nodeId} ${side} ${own.port}`} onPointerDown={event => interaction.startPort(event, endpoint)} onClick={event => { if (event.detail === 0) interaction.port(endpoint); }}><small>{groupPortParts(p.name).owner}</small>{groupPortParts(p.name).port}</button>
      </div>;
    })}
  </article>;
}
/** 展开的组：一张白纸垫在最底下，不挡鼠标；左上角的标签能收起、改名、拆开。标签单独画在连线上面，不然线穿过去就点不到。 */
function GroupFrameView({ data }: NodeProps<GroupFrameNode>) {
  const interaction = useInteraction(), { group, x, y, width, height } = data.frame;
  return <><div className="canvas-group-frame" data-group-id={group.id} style={{ width, height }} />
    <EdgeLabelRenderer><header className="canvas-group-tab nodrag nopan" data-group-id={group.id} style={{ height: FRAME_TAB, transform: `translate(${x}px, ${y - FRAME_TAB}px)` }}><Icon name="folder" size={18} /><strong>{group.name}</strong><span>{group.nodeIds.length} 样</span><button onClick={() => interaction.openGroup(group.id, false)}>收起</button><button onClick={() => interaction.renameGroup(group.id)}>改名</button><button onClick={() => interaction.ungroup(group.id)}>拆开</button></header></EdgeLabelRenderer></>;
}
function OpenArrow({ id, color }: { id: string; color: string }) {
  return <defs><marker id={id} markerWidth="12" markerHeight="10" viewBox="-10 -5 12 10" refX="0" refY="0" orient="auto" markerUnits="userSpaceOnUse"><path d="M -8,-3 L 0,0 L -8,3" fill="none" style={{ stroke: color }} strokeWidth={ARROW_STROKE_WIDTH} strokeLinecap="round" strokeLinejoin="round" /></marker></defs>;
}
const nodeTypes = { teaching: CanvasNodeView, groupCard: GroupCardView, groupFrame: GroupFrameView };
const edgeTypes = { curve: CurveEdge };
/** 画布外面的页面要告诉画布的几件事：右边浮着的一栏盖住多宽，引导正叫学习者动哪几个组件、是不是该点“合成一组”了。
 * 页面在外面包一层就行，不用再往画布那一长串属性里加；直接写同名属性也可以，属性优先。 */
export const CanvasSurroundings = createContext<Pick<TeachingCanvasProps, 'sideInset' | 'spotlight' | 'groupHint'>>({});
export function TeachingCanvas(props: TeachingCanvasProps) { const around = useContext(CanvasSurroundings); return <ReactFlowProvider key={props.documentKey}><CanvasInner {...around} {...props} /></ReactFlowProvider>; }

function CanvasInner(props: TeachingCanvasProps) {
  const devInfo = useShowDevInfo();
  const decoration = useRuntimeDecoration() && props.decorationVisible !== false;
  const acts = useMemo(() => new Set(props.graph.nodes.filter(node => !isDataOnlyKind(node.kind)).map(node => node.id)), [props.graph.nodes]);
  const runtime = useRuntimePlayback(props.runtime, acts);
  const session = props.session, viewOnly = Boolean(session?.viewOnly), limits = session?.limits, fanIn = Boolean(session);
  const components = session ? CANVAS_COMPONENTS.filter(c => Object.hasOwn(session.limits, c.kind)) : teachingComponentsForLevel(props.level).filter(c => !props.unlockedKinds || props.unlockedKinds.includes(c.kind));
  /** 带来的组件收数据的口，除了说好能改的，都不动。执行线不管。 */
  const opened = session?.opened ?? NO_PORTS, openedKey = opened.filter(end => end.direction !== 'output').map(portKey).join(' '), broughtKey = session?.brought.join(' ') ?? '';
  const fixed = useMemo(() => {
    const brought = new Set(broughtKey.split(' ')), open = new Set(openedKey.split(' '));
    return new Set(props.graph.nodes.filter(node => brought.has(node.id)).flatMap(node => (CANVAS_COMPONENTS.find(c => c.kind === node.kind)?.ports ?? []).filter(p => p.direction === 'input' && p.type !== 'control').map(p => portKey({ nodeId: node.id, port: p.name }))).filter(key => !open.has(key)));
  }, [props.graph.nodes, broughtKey, openedKey]);
  const fixedRef = useRef(fixed); fixedRef.current = fixed;
  const broughtNodes = session ? props.graph.nodes.filter(node => session.brought.includes(node.id)) : [];
  /** 不能动的口：接着线的说是哪一关接好的，空着的说用不上。 */
  const refuse = (at: CanvasEdge['to']) => setNotice(value.current.graph.edges.some(edge => edge.to.nodeId === at.nodeId && edge.to.port === at.port) ? `这根是${session!.from}接好的，这一关不用动。` : '这个口现在用不上。', true);
  const flow = useReactFlow<FlowNode, TeachingEdge>();
  const previewMarker = `canvas-preview-${useId().replaceAll(':', '')}`;
  // Measurements survive controlled rerenders, autosave and observation polling.
  const measured = useRef(new Map<string, TeachingNode['measured']>());
  const visualCache = useRef(new Map<string, { signature: string; data: TeachingNode['data'] }>());
  const ownHistory = useRef<CanvasHistory>(null!); ownHistory.current ??= new CanvasHistory();
  const history = useRef(props.undoHistory ?? ownHistory.current); history.current = props.undoHistory ?? ownHistory.current;
  const root = useRef<HTMLElement>(null), shelf = useRef<HTMLElement>(null), surface = useRef<HTMLDivElement>(null);
  const [measuredSurface, setSurfaceSize] = useState({ width: 0, height: 0 });
  // 右边浮着的一栏盖住的那一条不算：下面所有“看得见的画布有多宽”都用这个数。
  const sideInset = Math.max(0, props.sideInset ?? 0);
  const surfaceSize = useMemo(() => sideInset && measuredSurface.width ? { width: Math.max(1, measuredSurface.width - sideInset), height: measuredSurface.height } : measuredSurface, [measuredSurface, sideInset]);
  useLayoutEffect(() => {
    const element = surface.current;
    if (!element) return;
    const measure = () => setSurfaceSize(previous => {
      const next = { width: element.clientWidth, height: element.clientHeight };
      return previous.width === next.width && previous.height === next.height ? previous : next;
    });
    measure();
    const observer = new ResizeObserver(measure); observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const fitTop = props.guideInset ?? FIT_INSET.top;
  const viewport = editableViewport(props.editorState.viewport, surfaceSize);
  const deleteAction = useRef<HTMLButtonElement>(null), keyboardEdge = useRef<string | null>(null);
  const value = useRef<CanvasDocument>(props);
  value.current = { budgetPolicy: props.budgetPolicy ?? CANVAS_LEGACY_BUDGET, graph: props.graph, editorState: { ...props.editorState, viewport }, ...(props.connectionSelections ? { connectionSelections: props.connectionSelections } : {}) };
  const screenPoint = (point: CanvasPoint) => canvasPointFromScreen(point, surface.current?.getBoundingClientRect() ?? { left: 0, top: 0 }, value.current.editorState.viewport);
  /** 学习者自己挪过、缩放过画布没有。点“整理”“适配”是叫画布重新摆好，那以后又算没动过。带着别的视野打开的，分不清是谁动的，当他动过。 */
  const viewTouched = useRef(!sameView(props.editorState.viewport, UNTOUCHED_VIEW));
  const suspended = Boolean(props.interactionSuspended), suspendedRef = useRef(suspended);
  suspendedRef.current = suspended;
  const locked = Boolean(props.semanticLocked || suspended), lockedRef = useRef(locked);
  lockedRef.current = locked;
  // 引导正叫学习者删的那根线。两头收在同一组里的线不画，要先展开。
  const cutPort = props.hintWire?.cut ? props.hintWire.to : undefined;
  const cutEdge = cutPort && props.graph.edges.find(edge => edge.to.port === cutPort.port && props.graph.nodes.some(node => node.id === edge.to.nodeId && hinted(cutPort, node)));
  const wireGesture = useRef<AbortController | null>(null), curveGesture = useRef<AbortController | null>(null);
  const nodeGesture = useRef<{ ids: string[]; cancelled: boolean; controller: AbortController } | null>(null);
  const lastDrag = useRef(0), pullId = useRef(0);
  const shelfGesture = useRef<AbortController | null>(null), suppressShelfClick = useRef(false);
  const panFrame = useRef<number | null>(null), dragPointer = useRef<CanvasPoint | null>(null);
  const [componentPreview, setComponentPreview] = useState<{ component: TeachingComponent; point: CanvasPoint } | null>(null);
  const [feedback, setFeedback] = useState({ text: '', repair: false });
  // The same words are spoken by the status region and, for a moment, drawn as a toast over the surface.
  const [toast, setToast] = useState<{ id: number; text: string; repair: boolean } | null>(null);
  const toastId = useRef(0);
  const setNotice = (text: string, repair = false) => { setFeedback({text, repair}); setToast(text ? { id: ++toastId.current, text, repair } : null); };
  const [pending, setPending] = useState<ConnectionDraft | null>(null), [snap, setSnap] = useState<SelectedPort | null>(null), [invalid, setInvalid] = useState<SelectedPort | null>(null);
  // What was just added or joined. Only the learner's own action sets it, so opening a level or undoing stays quiet.
  const [landed, setLanded] = useState<{ node?: string; edge?: string }>({});
  // The wire in hand. Where it points lives in a ref, so following the pointer never rerenders the canvas.
  const aim = useRef<WireAim | null>(null);
  const [pulling, setPulling] = useState<{ id: number; moving: SelectedPort['direction']; control: boolean } | null>(null);
  const [inspect, setInspect] = useState<string | null>(null), [layer, setLayer] = useState<Layer>('all');
  const [controlsWanted, setControlsWanted] = useState(true), [dropReady, setDropReady] = useState(false);
  const compactKey = `agent-learning-canvas-compact:${props.level}`;
  const [compact, setCompact] = useState(() => { try { return localStorage.getItem(compactKey) !== 'false'; } catch { return true; } });
  const [shelfCollapsed, setShelfCollapsed] = useState(false);
  // 要闪的组件先让组件箱打开、滚到看得见的地方。
  const flashing = props.flashKinds?.join(' ') ?? '';
  useEffect(() => {
    if (!flashing) return;
    setShelfCollapsed(false);
    requestAnimationFrame(() => shelf.current?.querySelector('[data-flash]')?.scrollIntoView?.({ block: 'nearest' }));
  }, [flashing]);
  // Below this window width a side panel and an open shelf leave too little surface.
  const steppedAside = useRef(false);
  useEffect(() => {
    if (props.sidePanelOpen) { if (window.innerWidth < NARROW_WINDOW) setShelfCollapsed(collapsed => { steppedAside.current = !collapsed; return true; }); }
    else if (steppedAside.current) { steppedAside.current = false; setShelfCollapsed(false); }
  }, [props.sidePanelOpen]);
  useEffect(() => { try { localStorage.setItem(compactKey, String(compact)); } catch { /* View preferences cannot mutate documents. */ } }, [compactKey, compact]);
  useEffect(() => () => { wireGesture.current?.abort(); curveGesture.current?.abort(); nodeGesture.current?.controller.abort(); shelfGesture.current?.abort(); if (panFrame.current !== null) cancelAnimationFrame(panFrame.current); }, []);
  const portLevel = props.portLevel ?? props.level;
  // 执行端口到第三关结尾才讲：没讲到时连“显示执行端口”的勾选框都不出现。已经接了线的照样看得到。
  const controlsTaught = portLevel >= CONTROLS_TAUGHT, showControls = controlsTaught && controlsWanted;
  const projection = useMemo(() => projectNodes(props.graph, props.editorState.displayNames, showControls, viewport.zoom, portLevel), [props.graph.nodes, props.graph.edges, props.editorState.displayNames, showControls, viewport.zoom, portLevel]);
  const liveProjection = useRef<typeof projection>(projection);
  // 合组只改画面：收起的组换成卡片，路线、碰撞、视野都照画出来的这张图算。
  const portLabel = (graph: CanvasGraph, names: CanvasDocument['editorState']['displayNames']) => (nodeId: string, port: string) => { const kind = graph.nodes.find(node => node.id === nodeId)?.kind; return `${names[nodeId] || componentTitle(kind ?? '')} · ${portName(kind, port)}`; };
  const display = useMemo(() => groupDisplay(props.graph, props.editorState, projection, viewport.zoom, portLabel(props.graph, props.editorState.displayNames), opened), [projection, props.graph, props.editorState.groups, props.editorState.positions, props.editorState.edgeCurves, props.editorState.displayNames, viewport.zoom, openedKey]);
  const displayRef = useRef<GroupDisplay>(display);
  displayRef.current = display;
  /** 换一份图、换一份摆法，画布会画成什么样。拉着线的时候用它预先看路线。 */
  const drawing = useRef<(graph: CanvasGraph, editor: CanvasDocument['editorState']) => GroupDisplay>(null!);
  drawing.current = (graph, editor) => groupDisplay(graph, editor, projection, viewport.zoom, portLabel(graph, editor.displayNames), opened);
  // 拉线时，收在卡片里的组件只有卡片上露出来的那几个口能接。
  liveProjection.current = useMemo(() => wireGeometry(props.graph, props.editorState.positions, projection, display), [props.graph, props.editorState.positions, projection, display]);
  const routes = useMemo(() => routeCanvas(display.graph, display.editor, display.projection), [display]);
  const emit = (next: CanvasDocument, reason: string, semantic = false, record = true, rollback = false) => {
    if (suspendedRef.current && !rollback) return;
    // Covers controlled changes, configuration transactions and old undo snapshots.
    next = { ...next, editorState: { ...next.editorState, viewport: editableViewport(next.editorState.viewport, surfaceSize) } };
    // 组件删掉了，组里也去掉；剩不到两样，这组就散了。
    const groups = next.editorState.groups, kept = groups && pruneGroups(groups, next.graph.nodes.map(node => node.id));
    if (kept && kept !== groups) next = { ...next, editorState: { ...next.editorState, groups: [...kept] } };
    const changed = semantic && (JSON.stringify(value.current.graph) !== JSON.stringify(next.graph) || value.current.budgetPolicy !== next.budgetPolicy);
    if (changed && lockedRef.current) return;
    if (record) { history.current.end(value.current); history.current.record(value.current, next); }
    value.current = next;
    props.onChange(next, { reason, semantic: changed });
  };
  useImperativeHandle(props.transactionRef, () => ({ commit(transform, change) {
    if (suspendedRef.current) throw new Error('教学打开时画布只读。');
    if (change.semantic && lockedRef.current) throw new Error('运行中配置只读。');
    emit(transform(value.current), change.reason, change.semantic);
  },
  add(kind) { const component = CANVAS_COMPONENTS.find(item => item.kind === kind); // 马上画出来：接着再加一个时，位置要照着刚放下的这个算。
    if (component && !suspendedRef.current) flushSync(() => add(component)); },
  connect(from, to) { if (!suspendedRef.current) commitWire({ fixed: { ...from, direction: 'output' }, moving: 'input' }, { ...to, direction: 'input' }); },
  openGroup(id, open) { openGroup(id, open); },
  groups() { return value.current.editorState.groups ?? []; },
  }));
  const layout = (patch: Partial<CanvasDocument['editorState']>, reason: string, record = false) => emit({ ...value.current, editorState: { ...value.current.editorState, ...patch } }, reason, false, record);
  useLayoutEffect(() => {
    // Wait for the actual surface to anchor a legacy view before its first paint.
    // Keep metadata ownership in the parent's normal nonsemantic save transaction.
    if (surfaceSize.width && surfaceSize.height && viewport !== props.editorState.viewport && !suspended) layout({ viewport }, 'viewport-normalize');
  }, [props.editorState.viewport, surfaceSize, suspended]);
  /** Lets go of the wire in hand. `retract` plays it back to the port it came from; nothing waits for that. */
  const clearWire = (retract = false) => {
    wireGesture.current?.abort(); wireGesture.current = null; setPending(null); setSnap(null); setInvalid(null);
    if (retract && aim.current) aim.current = { ...aim.current, snapped: null, retract: true }; else { aim.current = null; setPulling(null); }
  };
  const commitWire = (draft: ConnectionDraft, endpoint: SelectedPort) => {
    if (lockedRef.current) return;
    const edge = draftEdge(value.current.graph, draft, endpoint, draft.replacing ?? draft.edgeId ?? `edge-${crypto.randomUUID()}`);
    const error = canvasConnectionError(value.current.graph, edge);
    if (endpoint.direction !== draft.moving || error) { setInvalid(endpoint); setNotice(error === 'PORT_TYPE' ? '没连上：这两个端口类型不一样。' : '没连上：要从右边的输出拖到左边的输入。', true); return; }
    if (edge.kind === 'data' && fixedRef.current.has(portKey(edge.to))) { setInvalid(endpoint); refuse(edge.to); return; }
    const inside = displayRef.current.cards.find(card => card.group.nodeIds.includes(edge.from.nodeId) && card.group.nodeIds.includes(edge.to.nodeId));
    const occupied = !(fanIn && edge.kind === 'control') && value.current.graph.edges.some(e => e.id !== edge.id && e.to.nodeId === edge.to.nodeId && e.to.port === edge.to.port);
    try { emit(connectDocument(value.current, edge, draft.replacing, { fanIn }), draft.replacing ? 'reconnect' : 'connect', true); clearWire(); setLanded({ edge: wireEnds(edge) }); setNotice(inside ? `已连接。这根线在“${inside.group.name}”里面，展开就能看到。可以撤销。` : occupied ? '已连接。这个输入原来的线换成了新线，可以撤销。' : '已连接，可以撤销。'); }
    catch { setNotice('没连上：连线已经太多了（最多 512 条）。', true); }
  };
  const port = (endpoint: SelectedPort) => {
    if (lockedRef.current) return;
    if (pending) { commitWire(pending, endpoint); return; }
    if (endpoint.direction !== 'output') { setNotice('先点一个输出端口，再点一个输入端口。', true); return; }
    setPending({ fixed: endpoint, moving: 'input' }); setInvalid(null); setNotice('再点一个同类型的输入端口；按 Esc 取消。');
  };
  /** Drag to a port, or click a port, carry the wire over and click again. Both end the same way. */
  const cardAt = (point: CanvasPoint, except: string) => displayRef.current.cards.find(card => !card.group.nodeIds.includes(except) && point.x >= card.position.x && point.x <= card.position.x + card.geometry.width && point.y >= card.position.y && point.y <= card.position.y + card.geometry.height);
  const startWire = (event: ReactPointerEvent, draft: ConnectionDraft) => {
    if (lockedRef.current || event.button !== 0) return;
    event.preventDefault(); event.stopPropagation(); event.currentTarget.setPointerCapture(event.pointerId);
    const carrying = draft === pending;
    draft = { ...draft, edgeId: draft.replacing ?? `edge-${crypto.randomUUID()}` };
    clearWire(); setPending(draft); portPicked.current = false;
    const controller = new AbortController(); wireGesture.current = controller;
    const origin = { x: event.clientX, y: event.clientY };
    let pointerId = event.pointerId, held = true, moved = carrying;
    let candidate: SelectedPort | undefined;
    let routeCache: { endpoint: SelectedPort; graph: CanvasGraph; editor: CanvasDocument['editorState']; projection: typeof projection; curve: RoutedEdge['curve'] | undefined } | undefined;
    let rejected = false, said = '', barred: SelectedPort | undefined;
    // Each notice restarts its own animation, so say something only when it changes.
    const say = (text: string) => { if (text !== said) { said = text; setNotice(text); } };
    const update = (pointer: PointerEvent) => {
      const point = screenPoint({ x: pointer.clientX, y: pointer.clientY });
      // Reconnecting a control edge can expose fresh sockets after pointerdown.
      const geometry = liveProjection.current;
      const direct = elementPort(globalThis.document.elementFromPoint(pointer.clientX, pointer.clientY));
      const over = direct && !samePort(direct, draft.fixed) ? direct : undefined;
      const result = closestCompatiblePort(value.current.graph, value.current.editorState.positions, draft, point, value.current.editorState.viewport.zoom, over, candidate, geometry, { fixed: fixedRef.current, fanIn });
      candidate = result.target?.endpoint; rejected = Boolean(result.rejected);
      const nextSnap = candidate ?? null, nextInvalid = result.rejected ? over ?? null : null;
      setSnap(current => nextSnap && samePort(current, nextSnap) ? current : nextSnap);
      setInvalid(current => nextInvalid && samePort(current, nextInvalid) ? current : nextInvalid);
      const fixed = endpointPoint(value.current.graph, value.current.editorState.positions, draft.fixed, geometry);
      if (fixed) {
        // Preview the exact eventual transaction in memory; do not write graph/history.
        if (candidate && (!routeCache || !samePort(routeCache.endpoint, candidate) || routeCache.graph !== value.current.graph || routeCache.editor !== value.current.editorState || routeCache.projection !== geometry)) {
          const edge = draftEdge(value.current.graph, draft, candidate, draft.edgeId);
          const canPreview = value.current.graph.edges.length < 512 || draft.replacing || value.current.graph.edges.some(e => e.to.nodeId === edge.to.nodeId && e.to.port === edge.to.port);
          const next = canPreview && connectDocument(value.current, edge, draft.replacing, { fanIn });
          const scene = next && drawing.current(next.graph, next.editorState);
          routeCache = { endpoint: candidate, graph: value.current.graph, editor: value.current.editorState, projection: geometry, curve: scene ? routeCanvas(scene.graph, scene.editor, scene.projection).edges.get(edge.id)?.curve : undefined };
        }
        const curve = candidate && routeCache?.curve;
        const first = !aim.current;
        aim.current = { fixed, tip: result.target?.point ?? point, snapped: candidate && curve ? { key: JSON.stringify(candidate), curve } : null, invalid: rejected };
        if (first) setPulling({ id: ++pullId.current, moving: draft.moving, control: canvasPort(value.current.graph, draft.fixed, draft.fixed.direction)?.type === 'control' });
      }
      barred = over && over.direction === 'input' && fixedRef.current.has(portKey(over)) ? over : undefined;
      if (barred) { said = ''; refuse(barred); return; }
      say(result.rejected ? '这两个端口不能相连。' : candidate ? '松手就连上高亮的端口；按 Esc 取消' : '拖到同类型的端口或组件上；按 Esc 取消');
    };
    window.addEventListener('pointermove', pointer => {
      if (held && pointer.pointerId !== pointerId) return;
      pointerId = pointer.pointerId; pointer.preventDefault();
      if (!moved && Math.hypot(pointer.clientX - origin.x, pointer.clientY - origin.y) < 5) return;
      moved = true; update(pointer);
    }, { capture: true, signal: controller.signal });
    window.addEventListener('pointerup', pointer => {
      if (held && pointer.pointerId !== pointerId) return;
      // A click picks the wire up: it stays on the pointer until the next click.
      if (!moved && !carrying && cutEdge && (draft.replacing === cutEdge.id || samePort(draft.fixed, { ...cutEdge.from, direction: 'output' }))) { clearWire(); selectWire(cutEdge.id); portPicked.current = true; return; }
      if (!moved) { held = false; say(`再点一个同类型的${draft.moving === 'input' ? '输入' : '输出'}端口；按 Esc 取消。`); return; }
      update(pointer); const target = candidate; clearWire(!target);
      if (target) commitWire(draft, target);
      else if (barred) refuse(barred);
      else if (rejected) setNotice('这两个端口不能相连，请换一个同类型的端口。', true);
      else if (cardAt(screenPoint({ x: pointer.clientX, y: pointer.clientY }), draft.fixed.nodeId)) setNotice('没有接上：这一组的卡片上没露出能接的端口。双击展开，再接里面的。', true);
      else setNotice(draft.replacing ? '已取消，原来的线还在。' : '没有接上，线收回来了。');
    }, { capture: true, signal: controller.signal });
    window.addEventListener('pointercancel', pointer => { if (pointer.pointerId === pointerId) { clearWire(true); setNotice('已取消，原来的线还在。'); } }, { capture: true, signal: controller.signal });
  };
  const reconnect = (event: ReactPointerEvent | null, id: string, moving: SelectedPort['direction']) => {
    const edge = value.current.graph.edges.find(e => e.id === id);
    if (!edge || lockedRef.current) return;
    if (edge.kind === 'data' && fixedRef.current.has(portKey(edge.to))) { refuse(edge.to); return; }
    if (edge.kind === 'control') setControlsWanted(true);
    const draft: ConnectionDraft = { fixed: moving === 'input' ? { ...edge.from, direction: 'output' } : { ...edge.to, direction: 'input' }, moving, replacing: id };
    if (event) startWire(event, draft); else { clearWire(); setPending(draft); setNotice(`请选新的${moving === 'input' ? '输入端口' : '输出端口'}；按 Esc 取消。`); }
  };
  /** 选中一根线，把键盘也交给它，接着按 Delete 就能删。 */
  const selectWire = (id: string) => {
    layout({ selectedNodeIds: [], selectedEdgeIds: [id] }, 'selection');
    surface.current?.querySelector<SVGElement>(`.react-flow__edge[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  };
  // 点线：选离鼠标最近的那根，不看谁画在上面。在同一个地方再点一下，换成旁边那根。
  // portPicked：刚点端口选中了该删的线。跟着来的那下点击不能再去选中整个组件，不然按 Delete 会删掉组件。
  const portPicked = useRef(false), picked = useRef<{ id: string; x: number; y: number } | null>(null), aimed = useRef<Element | null>(null);
  const overWires = (target: EventTarget | null) => target instanceof Element && (target.classList.contains('react-flow__pane') || Boolean(target.closest('.react-flow__edge, .canvas-curve[data-point-index="-1"]')));
  const wiresAt = (event: { clientX: number; clientY: number }) => wiresNear(routes.edges, screenPoint({ x: event.clientX, y: event.clientY }), viewport.zoom, cutEdge?.id);
  const pickWire = (event: ReactMouseEvent) => {
    if (portPicked.current) { portPicked.current = false; event.stopPropagation(); return; }
    if (suspendedRef.current || !event.detail || !overWires(event.target)) return;
    const near = wiresAt(event), last = picked.current, selected = value.current.editorState.selectedEdgeIds;
    if (!near.length) { picked.current = null; return; }
    event.stopPropagation();
    if (event.shiftKey || event.ctrlKey || event.metaKey) { const id = near[0]!; layout({ selectedEdgeIds: selected.includes(id) ? selected.filter(item => item !== id) : [...selected, id] }, 'selection'); return; }
    const here = last && selected.length === 1 && selected[0] === last.id && near.includes(last.id) && Math.hypot(last.x - event.clientX, last.y - event.clientY) < 4;
    // 双击的第二下不换：双击是加控制点。
    const id = here ? event.detail > 1 ? last.id : near[(near.indexOf(last.id) + 1) % near.length]! : near[0]!;
    picked.current = { id, x: event.clientX, y: event.clientY }; selectWire(id);
  };
  /** 会选中的那根先变粗。只改那根线上的标记，鼠标怎么动都不重画画布。 */
  const aimWire = (event: ReactPointerEvent | null) => {
    const id = event && !event.buttons && !pending && !suspendedRef.current && overWires(event.target) ? wiresAt(event)[0] : undefined;
    const next = id === undefined ? null : surface.current?.querySelector(`.react-flow__edge[data-id="${CSS.escape(id)}"]`) ?? null;
    if (next === aimed.current) return;
    aimed.current?.removeAttribute('data-aimed'); next?.setAttribute('data-aimed', 'true'); aimed.current = next;
    surface.current?.toggleAttribute('data-aiming', Boolean(next));
  };
  const sizeFor = (component: TeachingComponent) => nodeGeometry(component.ports.filter(p => (showControls || p.type !== 'control') && portTaught(component.kind, p, portLevel)), component.title, viewport.zoom, component.kind);
  /** 关卡说好了放哪。那里已经有东西就不硬放；说了 makeRoom 的，让右边的先挪开。moved 是跟着挪的组件。 */
  interface Spot { point: CanvasPoint; moved: CanvasDocument['editorState']['positions']; shift: number }
  const plannedPosition = (kind: string, size: { width: number; height: number }): Spot | undefined => {
    const planned = props.placements?.[kind], { graph, editorState: { positions, viewport: view } } = value.current;
    if (!planned) return undefined;
    // 会话关的卡多半收在组里：收着的一组按那张卡片算地方，不按里面看不见的几样算。
    const drawn = session ? displayRef.current : null, bounds = drawn ? canvasBounds(drawn.graph, drawn.editor.positions, drawn.projection) : canvasBounds(graph, positions, projection);
    const free = (p: CanvasPoint) => bounds.every(b => p.x + size.width + 16 <= b.x || p.x >= b.x + b.width + 16 || p.y + size.height + 16 <= b.y || p.y >= b.y + b.height + 16);
    const still = (point: CanvasPoint): Spot => ({ point, moved: {}, shift: 0 });
    const at = (plan: CanvasPlacement): Spot | undefined => {
      if (plan === 'center') { const point = { x: (surfaceSize.width / 2 - view.x) / view.zoom - size.width / 2, y: (surfaceSize.height * .4 - view.y) / view.zoom - size.height / 2 }; return surfaceSize.width > 0 && free(point) ? still(point) : undefined; }
      const at = graph.nodes.find(node => node.kind === plan.beside)?.id, anchor = at && bounds.find(b => b.id === (drawn?.cardOf.get(at) ?? at));
      if (!anchor) return undefined;
      const point = plan.side === 'left' ? { x: anchor.x - size.width - FLOW_GAP, y: anchor.y } : plan.side === 'right' ? { x: anchor.x + anchor.width + FLOW_GAP, y: anchor.y } : { x: anchor.x, y: plan.side === 'above' ? anchor.y - size.height - 48 : anchor.y + anchor.height + 48 };
      return free(point) ? still(point) : plan.side === 'left' && plan.makeRoom ? roomOnLeft(bounds, anchor, size) : undefined;
    };
    for (const plan of (Array.isArray(planned) ? planned : [planned]) as readonly CanvasPlacement[]) { const spot = at(plan); if (spot) return spot; }
    return undefined;
  };
  /** 把这几张卡都放进看得见的地方，居中，不放大过 maxZoom。缩到最小还放不下，就从最左边露起。 */
  const fitAll = (boxes: readonly Box[], maxZoom: number) => {
    if (!surfaceSize.width || !boxes.length) return value.current.editorState.viewport;
    const left = Math.min(...boxes.map(b => b.x)), top = Math.min(...boxes.map(b => b.y)), width = Math.max(...boxes.map(b => b.x + b.width)) - left, height = Math.max(...boxes.map(b => b.y + b.height)) - top;
    const across = surfaceSize.width - 2 * FIT_SIDE, down = Math.max(1, surfaceSize.height - FIT_INSET.bottom - 2 * FIT_SIDE), zoom = Math.max(CANVAS_ZOOM.min, Math.min(maxZoom, across / width, down / height));
    return { x: FIT_SIDE + Math.max(0, (across - width * zoom) / 2) - left * zoom, y: FIT_SIDE + Math.max(0, (down - height * zoom) / 2) - top * zoom, zoom };
  };
  /** 画布上的卡片、展开的组和线各占多大一块。线会绕到卡片外面，也要看得见；组的标签在框的上面。 */
  const sceneBoxes = (scene: typeof routes, frames: readonly GroupFrame[]): Box[] => [...scene.bounds, ...frames.map(({ x, y, width, height }) => ({ x, y: y - FRAME_TAB, width, height: height + FRAME_TAB })), ...[...scene.edges.values()].map(({ points }) => { const xs = points.map(p => p.x), ys = points.map(p => p.y), x = Math.min(...xs), y = Math.min(...ys); return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }; })];
  /** 放完以后有一角在外面，就缩小到全都看得见。本来就看得见的不动。 */
  /**
   * 会话关二十来张卡，要缩到六成上下才放得下，那时端口的行距会变大，卡会变高。照缩到的那个大小重新量，量到不用再缩为止。
   * 前四关不用：没缩到那么小。
   */
  const fitAt = (boxesAt: (zoom: number) => readonly Box[], maxZoom: number) => {
    let view = fitAll(boxesAt(maxZoom), maxZoom);
    for (let i = 0; session && i < 6; i++) { const next = fitAll(boxesAt(view.zoom), view.zoom); if (next.zoom > view.zoom - 0.002) return next; view = next; }
    return view;
  };
  /** 缩到这么大的时候，这份摆法画出来是什么样。 */
  const sceneAt = (positions: CanvasDocument['editorState']['positions'], zoom: number, spare: readonly OpenedEnd[] = []) => groupDisplay(value.current.graph, { ...value.current.editorState, positions }, session ? projectNodes(value.current.graph, value.current.editorState.displayNames, showControls, zoom, portLevel) : projection, session ? zoom : viewport.zoom, portLabel(value.current.graph, value.current.editorState.displayNames), [...opened, ...spare]);
  const boxesOf = (scene: GroupDisplay) => sceneBoxes(routeCanvas(scene.graph, scene.editor, scene.projection), scene.frames);
  const showAll = (boxes: readonly Box[], view: { x: number; y: number; zoom: number }) => {
    const left = Math.min(...boxes.map(b => b.x)), top = Math.min(...boxes.map(b => b.y)), right = Math.max(...boxes.map(b => b.x + b.width)), bottom = Math.max(...boxes.map(b => b.y + b.height));
    const bottomLimit = surfaceSize.height - FIT_INSET.bottom;
    if (!surfaceSize.width || left * view.zoom + view.x >= 16 && right * view.zoom + view.x <= surfaceSize.width - 16 && top * view.zoom + view.y >= 16 && bottom * view.zoom + view.y <= bottomLimit) return view;
    return fitAll(boxes, Math.min(1, view.zoom));
  };
  const add = (component: TeachingComponent, position?: CanvasPoint) => {
    if (lockedRef.current) return;
    const quantity = teachingQuantity(value.current.graph, component.kind, limits);
    if (!quantity.canAdd) { setNotice(quantity.reason, true); return; }
    if (value.current.graph.nodes.length >= 128) { setNotice('组件太多了（最多 128 个），先删掉不需要的。', true); return; }
    const id = `${component.kind.replaceAll('.', '-')}-${crypto.randomUUID().slice(0, 8)}`, current = value.current;
    const bounds = surface.current?.getBoundingClientRect();
    const origin = screenPoint({ x: (bounds?.left ?? 0) + 55, y: (bounds?.top ?? 0) + 45 });
    const node = { id, kind: component.kind, version: CANVAS_VERSION, config: props.createConfig?.(component) ?? defaultConfig(component.kind, current.graph.bindings.find(b => b.kind === 'model')?.bindingId) };
    const size = sizeFor(component), view = current.editorState.viewport;
    const planned = position ? undefined : plannedPosition(component.kind, size);
    const placed = position ?? planned?.point ?? availablePosition(current.graph, current.editorState.positions, component, origin, projection, size, (surfaceSize.width - 70) / view.zoom);
    // 要腾地方，就让右边的先挪开；两头都跟着挪的线，学习者放的控制点也一起挪。
    const { positions, edgeCurves } = planned?.shift ? shifted(current.graph, current.editorState, new Map(Object.keys(planned.moved).map(moved => [moved, { x: planned.shift, y: 0 }]))) : current.editorState;
    const below = surfaceSize.height > 0 && (placed.y + size.height) * view.zoom + view.y > surfaceSize.height - 10;
    const nextView = planned ? showAll([...canvasBounds(current.graph, positions, projection), { ...planned.point, ...size }], view) : !position && below ? { ...view, x: (surfaceSize.width - size.width * view.zoom) / 2 - placed.x * view.zoom, y: (surfaceSize.height - size.height * view.zoom) / 2 - placed.y * view.zoom } : view;
    emit({ ...addIndependentNode(current, node, 'new', limits), editorState: { ...current.editorState, viewport: nextView, positions: { ...positions, [id]: placed }, edgeCurves, selectedNodeIds: [id], selectedEdgeIds: [] } }, 'add', true); setLanded({ node: id });
    if (planned?.shift) setNotice('左边放不下，右边的组件往右让了让。可以撤销。');
  };
  const duplicate = (nodeId: string) => {
    if (lockedRef.current || value.current.graph.nodes.length >= 128) return;
    const current = value.current, source = current.graph.nodes.find(node => node.id === nodeId);
    if (!source) return;
    const quantity = teachingQuantity(current.graph, source.kind, limits);
    if (!quantity.canAdd) { setNotice(quantity.reason, true); return; }
    const id = `${source.kind.replaceAll('.', '-')}-${crypto.randomUUID().slice(0, 8)}`, pos = current.editorState.positions[source.id] ?? { x: 0, y: 0 };
    emit({ ...addIndependentNode(current, { ...structuredClone(source), id }, 'copy', limits), editorState: { ...current.editorState, positions: { ...current.editorState.positions, [id]: { x: pos.x + 60, y: pos.y + 60 } }, selectedNodeIds: [id], selectedEdgeIds: [] } }, 'duplicate', true); setLanded({ node: id });
  };
  // 只是打开看过详情的那个组件。它还选着，但不是为了合组选的：按住 Shift 点第一样时先把它放掉。
  const viewed = useRef<string | null>(null);
  /** Without a tab the owner decides: an open panel keeps its tab, a closed one opens on configuration. */
  const inspectNode = (id: string, initialTab?: ComponentDetailsTab) => { if (suspendedRef.current) return; viewed.current = id; if (props.onInspectNode) props.onInspectNode(id, initialTab); else setInspect(id); };
  const remove = (ids = value.current.editorState.selectedNodeIds, edgeIds = value.current.editorState.selectedEdgeIds) => {
    if (lockedRef.current) return;
    // 带来的卡、它们收数据的线都留着。一起选中的别的照删。
    const kept = ids.filter(id => session?.brought.includes(id)), wires = value.current.graph.edges.filter(edge => edgeIds.includes(edge.id) && edge.kind === 'data' && fixedRef.current.has(portKey(edge.to)));
    if (kept.length || wires.length) {
      ids = ids.filter(id => !kept.includes(id)); edgeIds = edgeIds.filter(id => !wires.some(edge => edge.id === id));
      if (!ids.length && !edgeIds.length) { setNotice(kept.length ? `这是${session!.from}搭好的，这一关不用删。` : `这根是${session!.from}接好的，这一关不用动。`, true); return; }
    }
    emit(removeElements(value.current, ids, edgeIds), 'delete', true); if (inspect && ids.includes(inspect)) setInspect(null); setNotice(ids.length ? '已删除，连在上面的线也一起删了。可以撤销。' : '已删除这根线。可以撤销。');
  };
  // 合组（细案第五节）：都只改编辑状态里的 groups，不碰方案，运行中也能做。
  const [naming, setNaming] = useState<{ groupId?: string; nodeIds: readonly string[]; name: string } | null>(null);
  const groupsNow = () => value.current.editorState.groups ?? [];
  const groupName = (id: string) => groupsNow().find(group => group.id === id)?.name ?? DEFAULT_GROUP_NAME;
  type EditorState = CanvasDocument['editorState'];
  /** 展开时让开的组件，收起时放回来：展开看一眼再收起，画布和原来一样。nodes 和 after 用来看中间有没有自己动过。 */
  const madeRoom = useRef(new Map<string, { shifts: Shifts; nodes: string; after: EditorState['positions']; view: { before: EditorState['viewport']; after: EditorState['viewport'] } }>());
  const nodeList = () => value.current.graph.nodes.map(node => node.id).join(' ');
  const displayOf = (editor: EditorState) => drawing.current(value.current.graph, editor);
  /** 让收着的这几组露出来（展开或者拆开），旁边的先让开。让开以后有一角在外面，就缩小到看得全。 */
  const reveal = (ids: readonly string[], change: (groups: NonNullable<EditorState['groups']>, id: string) => NonNullable<EditorState['groups']>): { editor: EditorState; moved: boolean } => {
    let editor = value.current.editorState; const before = editor.viewport, made = new Map<string, Shifts>();
    for (const id of ids) {
      const next = { ...editor, groups: change([...(editor.groups ?? [])], id) }, shifts = roomToOpen(displayOf(editor), displayOf(next), id);
      editor = shifts.size ? { ...next, ...shifted(value.current.graph, next, shifts) } : next; madeRoom.current.delete(id);
      if (shifts.size) made.set(id, shifts);
    }
    if (made.size) editor = { ...editor, viewport: showAll(displayBoxes(displayOf(editor)), before) };
    for (const [id, shifts] of made) madeRoom.current.set(id, { shifts, nodes: nodeList(), after: editor.positions, view: { before, after: editor.viewport } });
    return { editor, moved: made.size > 0 };
  };
  /** 这几组要是开着，是引导替学习者开的，这一步做完就收回去。他自己开过、收过的不在里面，不替他动。 */
  const autoOpened = useRef(new Set<string>());
  const openGroup = (id: string, open: boolean) => {
    if (suspendedRef.current) return;
    autoOpened.current.delete(id);
    if (open) {
      const { editor, moved } = reveal([id], (groups, item) => setCollapsed(groups, item, false)), members = groupsNow().find(group => group.id === id)?.nodeIds ?? [];
      // 点卡片就是选中整组；展开是想看里面，不是要选它们，不然每样上面都冒出一条“配置”。
      layout({ ...editor, selectedNodeIds: editor.selectedNodeIds.filter(item => !members.includes(item)) }, 'group-open', moved);
      setNotice(moved ? `已展开“${groupName(id)}”，旁边的组件让了让，收起时会放回来。` : `已展开“${groupName(id)}”。点标签上的“收起”可以收回去。`);
      return;
    }
    closeGroup(id);
  };
  /** 收起一组。展开时让开的组件没有自己动过，就放回原处。auto：引导替他展开、又替他收回去的，不占撤销的一步。 */
  const closeGroup = (id: string, auto?: string) => {
    const editor = { ...value.current.editorState, groups: setCollapsed(groupsNow(), id, true) }, room = madeRoom.current.get(id); if (!auto) madeRoom.current.delete(id);
    const untouched = room && room.nodes === nodeList() && value.current.graph.nodes.every(node => { const at = editor.positions[node.id], left = room.after[node.id]; return at?.x === left?.x && at?.y === left?.y; });
    if (!untouched) { layout(editor, 'group-close'); setNotice(auto ?? `已收起“${groupName(id)}”。`); return; }
    const { x, y, zoom } = editor.viewport, same = x === room.view.after.x && y === room.view.after.y && zoom === room.view.after.zoom;
    layout({ ...editor, ...shifted(value.current.graph, editor, new Map([...room.shifts].map(([node, by]) => [node, { x: -by.x, y: -by.y }]))), viewport: same ? room.view.before : editor.viewport }, 'group-close', !auto); setNotice(auto ?? `已收起“${groupName(id)}”，旁边的组件放回原处。`);
  };
  /** 替学习者展开这几样组件所在的组。不占撤销的一步，也不算他自己展开看过。 */
  const openGroupsOf = (nodeIds: readonly string[], notice: string) => {
    const { expanded } = expandFor(groupsNow(), nodeIds);
    if (!expanded.length) return;
    const { editor } = reveal(expanded.map(group => group.id), (groups, id) => groups.map(group => group.id === id ? { ...group, collapsed: false } : group));
    layout(editor, 'group-open'); setNotice(notice);
    for (const group of expanded) autoOpened.current.add(group.id);
  };
  const startNaming = () => {
    const ids = value.current.editorState.selectedNodeIds, names = Object.fromEntries(value.current.graph.nodes.map(node => [node.id, value.current.editorState.displayNames[node.id] || componentTitle(node.kind)]));
    const problem = groupProblem(groupsNow(), ids, canvasLinks(value.current.graph), names);
    if (problem) { setNotice(problem, true); return; }
    setNaming({ nodeIds: ids, name: props.groupHint?.name ?? '' });
  };
  const finishNaming = () => {
    if (!naming || suspendedRef.current) return;
    if (naming.groupId) { layout({ groups: renameGroup(groupsNow(), naming.groupId, naming.name) }, 'group-rename', true); setNotice(`已改名为“${groupName(naming.groupId)}”。`); setNaming(null); return; }
    const problem = groupProblem(groupsNow(), naming.nodeIds, canvasLinks(value.current.graph));
    if (problem) { setNotice(problem, true); setNaming(null); return; }
    const groups = mergeGroup(groupsNow(), naming.nodeIds, naming.name);
    layout({ groups, selectedNodeIds: [], selectedEdgeIds: [] }, 'group', true);
    setNotice(`已合成一组“${groups.at(-1)!.name}”。双击可以展开，合不合运行结果都一样。`); setNaming(null);
  };
  const renameGroupAction = (id: string) => { if (!suspendedRef.current) setNaming({ groupId: id, nodeIds: [], name: groupName(id) }); };
  const ungroupAction = (id: string) => { if (suspendedRef.current) return; const name = groupName(id); layout(reveal([id], (groups, item) => ungroup(groups, item)).editor, 'ungroup', true); setNotice(`已拆开“${name}”，组件和线都没变。可以撤销。`); };
  /** 收进这一组：摆到用它的那样左边，组里右边的往右让；卡片还在原来的地方。组开着的，就留在它现在的地方。 */
  const joinGroupAction = (nodeId: string) => {
    if (suspendedRef.current) return;
    const { graph, editorState } = value.current, joined = joinable(groupsNow(), nodeId, canvasLinks(graph), dataOnlyIds(graph));
    if (!joined) return;
    let positions = placed(graph, editorState.positions), inside = [...joined.group.nodeIds];
    // 离“消息组装”近的先放：清单、长期记忆一起收时，前后和线的先后一样。
    if (joined.group.collapsed) for (const left = [...joined.nodeIds]; left.length;) {
      const id = left.splice(Math.max(0, left.findIndex(item => graph.edges.some(edge => edge.from.nodeId === item && inside.includes(edge.to.nodeId)))), 1)[0]!, bounds = canvasBounds(graph, positions, projection);
      const anchor = bounds.find(box => inside.includes(box.id) && graph.edges.some(edge => edge.from.nodeId === id && edge.to.nodeId === box.id))!, { point, moved } = roomOnLeft(bounds.filter(box => inside.includes(box.id)), anchor, projection.get(id)!);
      positions = { ...positions, ...moved, [id]: point }; inside = [...inside, id];
    }
    layout({ groups: joinGroup(groupsNow(), joined.group.id, joined.nodeIds), positions, selectedNodeIds: [], selectedEdgeIds: [] }, 'group', true);
    setNotice(`已收进“${joined.group.name}”。双击那一组可以展开看，结果都一样。`);
  };
  /** 卡片挪了多少，组里每样就挪多少。 */
  const moveCard = (groupId: string, to: CanvasPoint, positions: CanvasDocument['editorState']['positions']) => {
    const card = displayRef.current.cards.find(item => item.group.id === groupId);
    if (!card) return positions;
    const all = placed(value.current.graph, positions), dx = to.x - card.position.x, dy = to.y - card.position.y;
    return { ...positions, ...Object.fromEntries(card.group.nodeIds.map(id => [id, { x: all[id]!.x + dx, y: all[id]!.y + dy }])) };
  };
  // 引导这一步要碰的端口（细案第五节）：没收在组里的、卡片上露着的，都在画面上接，组不展开。
  // 只有卡片上没露出来、非展开不可的，才替学习者展开；这一步做完，过一会儿再替他收回去。
  const hintKey = props.hintWire ? JSON.stringify(props.hintWire) : '';
  const edgesKey = useMemo(() => JSON.stringify(props.graph.edges.map(edge => [edge.from, edge.to])), [props.graph.edges]);
  const buriedNodes = (): string[] => {
    const hint = props.hintWire, { graph } = value.current;
    if (!hint) return [];
    if (hint.cut) return cutEdge && groupOf(groupsNow(), cutEdge.from.nodeId)?.nodeIds.includes(cutEdge.to.nodeId) ? [cutEdge.from.nodeId] : [];
    const links = canvasLinks(graph);
    const onCard = (nodeId: string, port: string, side: 'inputs' | 'outputs') => { const group = groupOf(groupsNow(), nodeId); return !group || opened.some(item => item.nodeId === nodeId && item.port === port && (item.direction === 'output') === (side === 'outputs')) || boundaryPorts(group, links)[side].some(item => item.nodeId === nodeId && item.port === port); };
    return ([[hint.from, 'outputs'], [hint.to, 'inputs']] as const).flatMap(([end, side]) => { const ids = graph.nodes.filter(node => hinted(end, node)).map(node => node.id); return ids.some(id => onCard(id, end.port, side)) ? [] : ids; });
  };
  useEffect(() => {
    if (suspendedRef.current) return undefined;
    const buried = buriedNodes();
    openGroupsOf(buried, props.hintWire?.cut ? '要删的线在组里，先替您展开了，删掉以后会收回去。' : '要接的端口没露在卡片上，先替您展开了，接好会收回去。');
    const finished = () => groupsNow().filter(group => !group.collapsed && autoOpened.current.has(group.id) && !group.nodeIds.some(id => buried.includes(id)));
    if (!finished().length) return undefined;
    // 先让他看清线接上了，再收。手里还拿着线、还在拖组件，就再等等。
    let timer = window.setTimeout(function close() {
      const { pending: carrying } = interactionActions.current;
      if (carrying || wireGesture.current || curveGesture.current || nodeGesture.current) { timer = window.setTimeout(close, AUTO_CLOSE_MS); return; }
      for (const group of finished()) closeGroup(group.id, `这一步做完了，“${group.name}”收回去了。`);
    }, AUTO_CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [hintKey, edgesKey, suspended]);
  const changeCurve = (id: string, index: number, point: CanvasPoint | null, record = true) => {
    if (suspendedRef.current) return undefined;
    let points = [...(value.current.editorState.edgeCurves[id] ?? [])];
    if (index < 0 && point) {
      if (points.length >= 8) { setNotice('一条线最多 8 个拐点，可以移动或删掉已有的。', true); return undefined; }
      points = insertRoutePoint(points, routes.edges.get(id)?.points ?? [], point);
      index = points.findIndex(p => p === point);
    } else if (point) points[index] = point; else points.splice(index, 1);
    layout({ edgeCurves: { ...value.current.editorState.edgeCurves, [id]: points } }, 'curve', record);
    return index;
  };
  const dragCurve = (id: string, index: number, seed: CanvasPoint, event: ReactPointerEvent) => {
    if (suspendedRef.current || event.button !== 0) return;
    event.preventDefault(); event.stopPropagation(); event.currentTarget.setPointerCapture(event.pointerId);
    curveGesture.current?.abort(); history.current.end(value.current); history.current.begin(value.current);
    const controller = new AbortController(); curveGesture.current = controller;
    const origin = { x: event.clientX, y: event.clientY }; let moved = false;
    // 只点一下不加控制点：那一下是在换选旁边的线。
    const move = (pointer: PointerEvent) => { if (pointer.pointerId === event.pointerId) { pointer.preventDefault(); if (!moved && Math.hypot(pointer.clientX - origin.x, pointer.clientY - origin.y) < 3) return; moved = true; if (index < 0) { const inserted = changeCurve(id, index, seed, false); if (inserted === undefined) { history.current.cancel(value.current); controller.abort(); curveGesture.current = null; return; } index = inserted; } changeCurve(id, index, screenPoint({ x: pointer.clientX, y: pointer.clientY }), false); } };
    const end = (pointer: PointerEvent) => {
      if (pointer.pointerId !== event.pointerId) return;
      if (pointer.type === 'pointerup') { move(pointer); history.current.end(value.current); } else emit(history.current.cancel(value.current), 'curve-cancel', false, false);
      controller.abort(); curveGesture.current = null; if (moved) setNotice('线的走向已更新。');
    };
    window.addEventListener('pointermove', move, { capture: true, signal: controller.signal });
    window.addEventListener('pointerup', end, { capture: true, signal: controller.signal });
    window.addEventListener('pointercancel', end, { capture: true, signal: controller.signal });
  };
  const stopPan = () => { if (panFrame.current !== null) cancelAnimationFrame(panFrame.current); panFrame.current = null; };
  const updatePan = (point: CanvasPoint) => {
    dragPointer.current = point;
    const velocity = surfacePanVelocity(point, surface.current?.getBoundingClientRect());
    if ((!velocity.x && !velocity.y) || suspendedRef.current || nodeGesture.current?.cancelled) { stopPan(); return; }
    if (panFrame.current !== null) return;
    const tick = () => {
      panFrame.current = null;
      const gesture = nodeGesture.current, pointer = dragPointer.current;
      if (!gesture || gesture.cancelled || suspendedRef.current || !pointer) return;
      const delta = surfacePanVelocity(pointer, surface.current?.getBoundingClientRect());
      if (!delta.x && !delta.y) return;
      const current = value.current.editorState, viewport = { ...current.viewport, x: current.viewport.x + delta.x, y: current.viewport.y + delta.y };
      // Keep the grabbed component under the pointer while the viewport moves.
      const positions = { ...current.positions };
      for (const id of gesture.ids) { const position = positions[id]; if (position) positions[id] = { x: position.x - delta.x / viewport.zoom, y: position.y - delta.y / viewport.zoom }; }
      viewTouched.current = true; layout({ viewport, positions }, 'move-pan');
      void flow.setViewport(viewport);
      panFrame.current = requestAnimationFrame(tick);
    };
    panFrame.current = requestAnimationFrame(tick);
  };
  const clearShelf = () => { shelfGesture.current?.abort(); shelfGesture.current = null; setComponentPreview(null); setDropReady(false); };
  const startShelf = (event: ReactPointerEvent<HTMLButtonElement>, component: TeachingComponent) => {
    if (lockedRef.current || event.button !== 0 || value.current.graph.nodes.length >= 128 || !teachingQuantity(value.current.graph, component.kind, limits).canAdd) return;
    clearShelf(); suppressShelfClick.current = false;
    const origin = { x: event.clientX, y: event.clientY }, pointerId = event.pointerId, target = event.currentTarget;
    target.setPointerCapture(pointerId);
    const controller = new AbortController(); shelfGesture.current = controller;
    let dragging = false;
    const update = (pointer: PointerEvent) => {
      if (pointer.pointerId !== pointerId) return;
      const point = { x: pointer.clientX, y: pointer.clientY };
      if (!insideSurface(point, { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight })) { suppressShelfClick.current = true; clearShelf(); return; }
      if (!dragging && Math.hypot(point.x - origin.x, point.y - origin.y) < 5) return;
      const first = !dragging; dragging = true; suppressShelfClick.current = true; pointer.preventDefault();
      const preview = () => { setComponentPreview({ component, point }); setDropReady(insideSurface(point, surface.current?.getBoundingClientRect())); };
      if (first) flushSync(preview); else preview();
    };
    window.addEventListener('pointermove', update, { capture: true, signal: controller.signal });
    window.addEventListener('pointerup', pointer => {
      if (pointer.pointerId !== pointerId) return;
      update(pointer);
      const valid = dragging && insideSurface({ x: pointer.clientX, y: pointer.clientY }, surface.current?.getBoundingClientRect());
      clearShelf();
      if (valid && !lockedRef.current) { const point = screenPoint({ x: pointer.clientX, y: pointer.clientY }), geometry = sizeFor(component); add(component, { x: point.x - geometry.width / 2, y: point.y - geometry.bodyHeight / 2 }); }
    }, { capture: true, signal: controller.signal });
    window.addEventListener('pointercancel', pointer => { if (pointer.pointerId === pointerId) { suppressShelfClick.current = true; clearShelf(); } }, { capture: true, signal: controller.signal });
    window.addEventListener('pointerout', pointer => { if (pointer.relatedTarget === null && !insideSurface({ x: pointer.clientX, y: pointer.clientY }, { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight })) { suppressShelfClick.current = true; clearShelf(); } }, { capture: true, signal: controller.signal });
  };
  const cancelAll = () => {
    // Losing window focus also lands here; only an interrupted gesture is worth a visible notice.
    const interrupted = Boolean(pending || wireGesture.current || curveGesture.current || shelfGesture.current || (nodeGesture.current && !nodeGesture.current.cancelled));
    clearWire(true); stopPan(); suppressShelfClick.current = true; clearShelf();
    if (curveGesture.current) { curveGesture.current.abort(); curveGesture.current = null; emit(history.current.cancel(value.current), 'curve-cancel', false, false, true); }
    if (nodeGesture.current && !nodeGesture.current.cancelled) { nodeGesture.current.cancelled = true; nodeGesture.current.controller.abort(); emit(history.current.cancel(value.current), 'move-cancel', false, false, true); }
    if (interrupted) setNotice('已取消，组件和线都没变。'); else setFeedback({ text: '已取消，组件和线都没变。', repair: false });
  };
  useEffect(() => { window.addEventListener('blur', cancelAll); const escape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !globalThis.document.querySelector('dialog[open]') && !(event.target instanceof Element && event.target.closest('[data-panel]'))) cancelAll(); }; window.addEventListener('keydown', escape, true); return () => { window.removeEventListener('blur', cancelAll); window.removeEventListener('keydown', escape, true); }; });
  useEffect(() => { if (locked) cancelAll(); }, [locked, suspended]);
  const fallbackObservation = props.runtime ? undefined : props.observation;
  // 起点自动定，正好一个时挂牌子；只给数据的组件顺着数据线找不到做事的组件，这次不跑，画成灰的。
  // 会话关照方案的起点挂；拿出来一根线都没接的，当它没放，也画成灰的。
  const roles = useMemo(() => {
    if (session) { const wired = new Set(props.graph.edges.flatMap(edge => [edge.from.nodeId, edge.to.nodeId])); return { start: session.start, unused: new Set([...unusedDataComponents(props.graph), ...props.graph.nodes.filter(node => !wired.has(node.id)).map(node => node.id)]) }; }
    const starts = canvasStarts(props.graph); return { start: starts.length === 1 ? starts[0]! : null, unused: new Set(unusedDataComponents(props.graph)) };
  }, [props.graph, session?.start, fanIn]);
  // 按内容记住：页面每次重画都给一串新的，内容没变就不重算。
  const spotKey = JSON.stringify(([] as CanvasSpot[]).concat(props.spotlight ?? []));
  const spots = useMemo(() => new Map((JSON.parse(spotKey) as CanvasSpot[]).map(spot => [spot.nodeId, spot])), [spotKey]);
  // “本轮新增上下文”和“更新本轮上下文”之间没有线。选中一张，另一张亮边；更新的那一下，本轮新增上下文跟着闪。
  const roundPartners = useMemo(() => {
    const chosen = new Set(props.graph.nodes.filter(node => props.editorState.selectedNodeIds.includes(node.id)).map(node => node.kind));
    return new Set(props.graph.nodes.filter(node => node.kind === 'round.context' && chosen.has('round.append') || node.kind === 'round.append' && chosen.has('round.context')).map(node => node.id));
  }, [props.graph.nodes, props.editorState.selectedNodeIds]);
  const roundUpdating = props.graph.nodes.some(node => node.kind === 'round.append' && ['running', 'receiving'].includes(runtime?.nodes[node.id]?.state ?? '')), roundCount = runtime?.roundCount ?? 0;
  // 会话关：新拿的一样插进了一组中间，线也接好了，卡片下面给一个“收进这一组”。
  const joins = useMemo(() => {
    const groups = props.editorState.groups ?? [], links = canvasLinks(props.graph), dataOnly = dataOnlyIds(props.graph);
    return new Map(session && !viewOnly && groups.length ? props.graph.nodes.flatMap(node => { const joined = joinable(groups, node.id, links, dataOnly), y = (id: string) => props.editorState.positions[id]?.y ?? 0;
      // 连着的几样点一次一起收：按钮只挂在最下面那张底下，不压着别的卡。
      return joined && [...joined.nodeIds].sort((a, b) => y(b) - y(a) || (a < b ? -1 : 1))[0] === node.id ? [[node.id, joined.group.name] as const] : []; }) : []);
  }, [props.graph, props.editorState.groups, props.editorState.positions, Boolean(session), viewOnly]);
  const teachingNodes: TeachingNode[] = useMemo(() => props.graph.nodes.flatMap((n, index) => display.hidden.has(n.id) ? [] : [((): TeachingNode => {
    const geometry = projection.get(n.id)!;
    const latest = nodeObservations(fallbackObservation, n.id).at(-1);
    // 只有挡住运行的问题才标在组件上，提醒不标（experience-interview.md 第四节第 9 条）。运行时在它身上出的错，把它标成“执行失败”（第 14 条）。
    const issues = (props.diagnostics ?? []).filter(d => d.nodeId === n.id && d.severity === 'error');
    const state = issues.some(d => d.source !== 'configuration' && d.source !== 'solution') ? 'failed' : runtime?.nodes[n.id]?.state ?? (latest?.outputs != null ? 'completed' : 'idle');
    const data = { compact, geometry, layer, kind: n.kind, title: props.editorState.displayNames[n.id] || componentTitle(n.kind), errors: issues.map(d => d.message), entry: n.id === roles.start, unused: roles.unused.has(n.id), dataOnly: isDataOnlyKind(n.kind), state, note: props.kindNotes?.[n.kind] ?? (n.kind === 'system.prompt' && !String(n.config.text ?? '').trim() ? '还没写规则，双击填写' : undefined), hints: props.hintWire?.cut ? [] : [...(props.hintWire && hinted(props.hintWire.from, n) ? [`output:${props.hintWire.from.port}`] : []), ...(props.hintWire && hinted(props.hintWire.to, n) ? [`input:${props.hintWire.to.port}`] : [])], spot: spots.get(n.id)?.label, join: joins.get(n.id), ...(n.kind === 'round.context' ? { count: roundCount, updating: roundUpdating } : {}) };
    const signature = JSON.stringify(data), previous = visualCache.current.get(n.id);
    const stableData = previous?.signature === signature ? previous.data : data;
    visualCache.current.set(n.id, { signature, data: stableData });
    return { id: n.id, type: 'teaching', ...(measured.current.has(n.id) ? { measured: measured.current.get(n.id)! } : {}), className: [n.id === props.inspectedNodeId && 'inspected', n.id === landed.node && 'landed', roundPartners.has(n.id) && 'partner', spots.has(n.id) && 'spotlight'].filter(Boolean).join(' '), style: { width: geometry.width, height: geometry.height }, position: props.editorState.positions[n.id] ?? { x: 40 + index * 280, y: 40 }, selected: props.editorState.selectedNodeIds.includes(n.id), dragHandle: '.canvas-drag', data: stableData };
  })()]), [props.graph, props.editorState, fallbackObservation, runtime?.nodes, props.diagnostics, compact, projection, layer, props.inspectedNodeId, landed.node, props.hintWire, props.kindNotes, roles, display.hidden, spots, joins, roundPartners, roundUpdating, roundCount]);
  const spotCard = (card: GroupCard) => card.group.nodeIds.map(id => spots.get(id)).find(Boolean);
  /** 轮到的组件收在这一组里：卡片替它亮。 */
  const actingIn = (card: GroupCard) => card.group.nodeIds.find(id => acts.has(id) && ['running', 'receiving'].includes(runtime?.nodes[id]?.state ?? ''));
  /** 这一步要接的端口露在卡片上的，在卡片上亮。 */
  const cardHints = (card: GroupCard) => { const hint = props.hintWire; return !hint || hint.cut ? [] : card.ports.flatMap(port => { const end = port.direction === 'output' ? hint.from : hint.to; return end.port === port.port && props.graph.nodes.some(node => node.id === port.nodeId && hinted(end, node)) ? [`${port.direction}:${port.name}`] : []; }); };
  const nodes: FlowNode[] = useMemo(() => [
    ...display.frames.map((frame): GroupFrameNode => ({ id: `frame:${frame.group.id}`, type: 'groupFrame', position: { x: frame.x, y: frame.y }, style: { width: frame.width, height: frame.height }, draggable: false, selectable: false, focusable: false, zIndex: -1, data: { frame } })),
    ...teachingNodes,
    ...display.cards.map((card): GroupCardNode => ({ id: card.id, type: 'groupCard', ...(measured.current.has(card.id) ? { measured: measured.current.get(card.id)! } : {}), position: card.position, style: { width: card.geometry.width, height: card.geometry.height }, selected: card.group.nodeIds.every(id => props.editorState.selectedNodeIds.includes(id)), dragHandle: '.canvas-drag', ariaLabel: `组 ${card.group.name}，${card.group.nodeIds.length} 样组件，按 Enter 展开`, ...(spotCard(card) ? { className: 'spotlight' } : {}), data: { card, members: card.group.nodeIds.flatMap(id => { const kind = props.graph.nodes.find(node => node.id === id)?.kind; return kind ? [{ id, kind, title: props.editorState.displayNames[id] || componentTitle(kind) }] : []; }), layer, hints: cardHints(card), spot: spotCard(card) && `要${spotCard(card)!.pick ? '点' : '看'}的组件在这一组里，先双击展开`, acting: actingIn(card) } })),
  ], [teachingNodes, display, props.editorState.selectedNodeIds, props.editorState.displayNames, props.graph.nodes, layer, props.hintWire, spots, runtime?.nodes, acts]);
  useEffect(() => { const ids = new Set(props.graph.nodes.map(n => n.id)); for (const id of visualCache.current.keys()) if (!ids.has(id)) visualCache.current.delete(id); }, [props.graph.nodes]);
  // 该删的线放最后，画在别的线上面。
  const edges: TeachingEdge[] = useMemo(() => [...display.graph.edges].sort((a, b) => Number(a.id === cutEdge?.id) - Number(b.id === cutEdge?.id)).map(e => {
    const original = props.graph.edges.find(edge => edge.id === e.id) ?? e, rerouted = display.rerouted.has(e.id);
    const selected = props.editorState.selectedEdgeIds.includes(e.id), related = props.editorState.selectedNodeIds.includes(original.from.nodeId) || props.editorState.selectedNodeIds.includes(original.to.nodeId);
    const cut = e.id === cutEdge?.id;
    const opacity = e.id === pending?.replacing ? 0.18 : selected || cut ? 1 : layer !== 'all' && e.kind !== layer ? 0.22 : props.editorState.selectedNodeIds.length && !related ? 0.28 : e.kind === 'data' && fixed.has(portKey(original.to)) ? 0.5 : 1;
    return { id: e.id, type: 'curve', ...(wireEnds(original) === landed.edge ? { className: 'landed' } : {}), source: e.from.nodeId, target: e.to.nodeId, sourceHandle: e.from.port, targetHandle: e.to.port, selected, reconnectable: false, zIndex: 0, data: { control: e.kind === 'control', opacity, passed: (e.kind === 'control' ? runtime?.controlEdges : runtime?.dataEdges)?.includes(e.id) ?? false, route: routes.edges.get(e.id)!, manual: rerouted ? [] : props.editorState.edgeCurves[e.id] ?? [], rerouted, cut }, ariaLabel: `${e.kind === 'control' ? '控制' : '数据'} ${original.from.nodeId}.${original.from.port} 到 ${original.to.nodeId}.${original.to.port}` };
  }), [display, props.graph.edges, props.editorState, routes, layer, runtime?.dataEdges, runtime?.controlEdges, landed.edge, pending?.replacing, cutEdge?.id, fixed]);
  const locateNode = (id: string, select = false) => {
    // 收在卡片里的组件找它所在的卡片，选中就选中整组。
    const card = displayRef.current.cardOf.get(id), members = card ? displayRef.current.cards.find(item => item.id === card)!.group.nodeIds : [id];
    const view = neighborhoodView(card ?? id, displayRef.current.graph, routes, value.current.editorState.viewport.zoom, surfaceSize.width, surfaceSize.height);
    if (view && !suspendedRef.current) {
      layout({ viewport: view, ...(select ? { selectedNodeIds: [...members], selectedEdgeIds: [] } : {}) }, 'locate');
      void flow.setViewport(view);
    }
  };
  const located = useRef<CanvasLocation | undefined>(undefined);
  useEffect(() => {
    if (props.location && props.location !== located.current && surfaceSize.width && !suspended) {
      locateNode(props.location.nodeId, props.location.select);
      located.current = props.location;
    }
  }, [props.location, suspended, surfaceSize.width]);
  // 画布没人挪过、缩放过的时候，替他把组件都放进视野：打开时就有组件的（演示备好的那份）居中，自己从空画布放起来的只在露不全时才缩小。
  // 右边一栏晚一点才量出宽度，窗口也会变，所以画布大小一变就再看一次。自己动过视野就不管了。
  const autoView = useRef<CanvasViewport | null>(null), openedFull = useRef<boolean | null>(null);
  useLayoutEffect(() => {
    const now = value.current.editorState.viewport, own = autoView.current ?? UNTOUCHED_VIEW;
    if (suspended || !surfaceSize.width || !surfaceSize.height) return;
    openedFull.current ??= routes.bounds.length > 0;
    if (!routes.bounds.length || !sameView(now, own)) return;
    const view = openedFull.current ? fitAt(zoom => boxesOf(sceneAt(value.current.editorState.positions, zoom)), 1) : showAll(routes.bounds, now);
    if (view === now) return;
    autoView.current = view; layout({ viewport: view }, 'locate'); void flow.setViewport(view);
  }, [surfaceSize, suspended]);
  // 画布大小没变，方块也会变高：执行线的口露出来，组件多一行。这时再看一次放不放得下，露不全就缩小（experience-interview.md 第十一节第 6 条）。
  // 高度都照同一个缩放量，缩小画布时方块变高的那一点不算。正在看教学就等看完再动。
  const steadyHeights = useMemo(() => {
    const nodes = projectNodes(props.graph, props.editorState.displayNames, showControls, 1, portLevel);
    return new Map([...groupDisplay(props.graph, props.editorState, nodes, 1, portLabel(props.graph, props.editorState.displayNames), opened).projection].map(([id, { height }]) => [id, height]));
  }, [props.graph.nodes, props.graph.edges, props.editorState.displayNames, props.editorState.groups, showControls, portLevel]);
  const lastHeights = useRef(steadyHeights), grown = useRef(false);
  // 引导这一步要接的组件，画布上是哪几块。收在组里的，算它那张卡片。
  const wiring = props.hintWire ? [props.hintWire.from, props.hintWire.to].flatMap(end => props.graph.nodes.filter(node => hinted(end, node)).map(node => display.cardOf.get(node.id) ?? node.id)) : [];
  /** 要接线的组件有一截在底下的工具条后面，就把画布往上挪到它露出来，不改缩放。放得下就两样一起露。
   * 缩得很小的时候端口的行距会变大，高度照 view 的缩放量。 */
  const clearToolbar = (view: CanvasViewport) => {
    if (!wiring.length) return view;
    const shapes = projectNodes(props.graph, props.editorState.displayNames, showControls, view.zoom, portLevel), floor = surfaceSize.height - FIT_INSET.bottom;
    const blocks = routes.bounds.filter(block => wiring.includes(block.id)).map(block => ({ ...block, height: shapes.get(block.id)?.height ?? block.height }));
    const top = (block: Box) => block.y * view.zoom + view.y, bottom = (block: Box) => top(block) + block.height * view.zoom;
    const covered = blocks.filter(block => bottom(block) > floor + 1);
    if (!covered.length) return view;
    const lift = (group: readonly Box[]) => { const high = Math.min(...group.map(top)), low = Math.max(...group.map(bottom)); return low - high <= floor - fitTop ? low - floor : Math.max(0, high - fitTop); };
    const together = Math.max(...blocks.map(bottom)) - Math.min(...blocks.map(top)) <= floor - fitTop;
    return { ...view, y: view.y - lift(together ? blocks : covered) };
  };
  useLayoutEffect(() => {
    const before = lastHeights.current; lastHeights.current = steadyHeights;
    if ([...steadyHeights].some(([id, height]) => height > (before.get(id) ?? Infinity))) grown.current = true;
    if (suspended || !surfaceSize.width || !surfaceSize.height) return;
    const now = value.current.editorState.viewport, refit = grown.current && !viewTouched.current;
    grown.current = false;
    const view = clearToolbar(refit ? showAll(sceneBoxes(routes, display.frames), now) : now);
    if (sameView(view, now)) return;
    if (!viewTouched.current) autoView.current = view;
    layout({ viewport: view }, 'locate'); void flow.setViewport(view);
  }, [steadyHeights, wiring.join(' '), surfaceSize, suspended]);
  // A panel beside the canvas narrows the surface. Slide the inspected node back into view; the zoom stays the player's.
  useEffect(() => {
    const own = props.inspectedNodeId ? routes.bounds.find(b => b.id === props.inspectedNodeId) : undefined;
    if (!own || suspendedRef.current || !surfaceSize.width || !surfaceSize.height) return;
    const { x, y, zoom } = value.current.editorState.viewport;
    const slide = (start: number, size: number, low: number, high: number) => size > high - low || start < low ? low - start : start + size > high ? high - start - size : 0;
    const dx = slide(own.x * zoom + x, own.width * zoom, 24, surfaceSize.width - 24), dy = slide(own.y * zoom + y, own.height * zoom, fitTop, surfaceSize.height - FIT_INSET.bottom);
    if (!dx && !dy) return;
    const view = { x: x + dx, y: y + dy, zoom };
    layout({ viewport: view }, 'locate'); void flow.setViewport(view);
  }, [props.inspectedNodeId, surfaceSize.width, surfaceSize.height]);
  useEffect(() => { if (keyboardEdge.current && props.editorState.selectedEdgeIds.includes(keyboardEdge.current)) { deleteAction.current?.focus(); keyboardEdge.current = null; } }, [props.editorState.selectedEdgeIds]);
  const selectedNode = props.graph.nodes.find(n => n.id === inspect);
  const observations = selectedNode ? nodeObservations(props.observation, selectedNode.id) : [];
  const landedEdge = landed.edge ?? null;
  const interaction: Interaction = { graph: props.graph, fixed, introduces: fanIn, locked, pending, snap, invalid, landedEdge, port, startPort: (event, endpoint) => {
    // With a wire already in hand, a port is where it goes. Otherwise it is where one starts, from either side:
    // a wired input picks up the wire that is there, like unplugging it.
    const wired = endpoint.direction === 'input' ? value.current.graph.edges.find(edge => edge.to.nodeId === endpoint.nodeId && edge.to.port === endpoint.port) : undefined;
    if (pending && endpoint.direction === pending.moving) startWire(event, pending);
    else if (endpoint.direction === 'input' && fixed.has(portKey(endpoint))) { event.preventDefault(); event.stopPropagation(); refuse(endpoint); }
    // 能收好几根的入口：从它这头拉，是再加一根，不是把原来的拔下来。
    else if (wired && !(fanIn && wired.kind === 'control')) reconnect(event, wired.id, 'input');
    else startWire(event, { fixed: endpoint, moving: endpoint.direction === 'output' ? 'input' : 'output' });
  }, inspectNode, deleteNode: id => remove([id], []), reconnect, dragCurve, curve: changeCurve, selectWire, openGroup, renameGroup: renameGroupAction, ungroup: ungroupAction, joinGroup: joinGroupAction };
  // Cursor-only preview updates must not rerender every node/edge. Keep actions
  // current through a ref and publish context only when a visible port state changes.
  const interactionActions = useRef(interaction);
  interactionActions.current = interaction;
  const stableInteraction = useMemo<Interaction>(() => ({
    graph: props.graph, fixed, introduces: fanIn, locked, pending, snap, invalid, landedEdge,
    port: (...args) => interactionActions.current.port(...args),
    startPort: (...args) => interactionActions.current.startPort(...args),
    inspectNode: (...args) => interactionActions.current.inspectNode(...args),
    deleteNode: (...args) => interactionActions.current.deleteNode(...args),
    reconnect: (...args) => interactionActions.current.reconnect(...args),
    dragCurve: (...args) => interactionActions.current.dragCurve(...args),
    curve: (...args) => interactionActions.current.curve(...args),
    selectWire: (...args) => interactionActions.current.selectWire(...args),
    openGroup: (...args) => interactionActions.current.openGroup(...args),
    renameGroup: (...args) => interactionActions.current.renameGroup(...args),
    ungroup: (...args) => interactionActions.current.ungroup(...args),
    joinGroup: (...args) => interactionActions.current.joinGroup(...args),
  }), [props.graph, fixed, fanIn, locked, pending, snap, invalid, landedEdge]);
  const fitCanvas = () => {
    if (suspendedRef.current) return;
    if (!routes.bounds.length) return;
    const fit = (scene: typeof routes, maxZoom: number) => {
      const points = [...scene.bounds.flatMap(b => [{ x: b.x, y: b.y }, { x: b.x + b.width, y: b.y + b.height }]), ...[...scene.edges.values()].flatMap(r => r.points)];
      const xs = points.map(p => p.x), ys = points.map(p => p.y), x = Math.min(...xs), y = Math.min(...ys);
      const bounds = { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
      const view = getViewportForBounds(bounds, Math.max(1, surfaceSize.width), Math.max(1, surfaceSize.height - fitTop - FIT_INSET.bottom), CANVAS_ZOOM.min, maxZoom, CANVAS_FIT_OPTIONS.padding);
      return { ...view, y: view.y + fitTop };
    };
    let view = fit(routes, CANVAS_ZOOM.max);
    if (view.zoom < viewport.zoom && view.zoom < 0.8) {
      // Below reading size the sockets need wider rows. Fit against their largest
      // possible envelope, so a second fit cannot expose a previously clipped wire.
      const expanded = projectNodes(props.graph, props.editorState.displayNames, showControls, CANVAS_ZOOM.min, portLevel);
      const scene = groupDisplay(props.graph, props.editorState, expanded, CANVAS_ZOOM.min, portLabel(props.graph, props.editorState.displayNames), opened);
      view = fit(routeCanvas(scene.graph, scene.editor, scene.projection), view.zoom);
    }
    viewTouched.current = false; layout({ viewport: view }, 'fit');
    void flow.setViewport(view);
    setNotice('已把整张画布放进视野。拖动空白处可以移动画布。');
  };
  const zoomTo = (zoom: number) => {
    const { x, y, zoom: oldZoom } = value.current.editorState.viewport;
    const cx = surfaceSize.width / 2, cy = surfaceSize.height / 2;
    const view = { x: cx - (cx - x) * zoom / oldZoom, y: cy - (cy - y) * zoom / oldZoom, zoom };
    viewTouched.current = true; layout({ viewport: view }, 'zoom');
    void flow.setViewport(view);
  };
  const stepZoom = (direction: 1 | -1) => {
    const next = direction > 0 ? ZOOM_STEPS.find(zoom => zoom > viewport.zoom + 0.001) : [...ZOOM_STEPS].reverse().find(zoom => zoom < viewport.zoom - 0.001);
    if (next) zoomTo(next);
  };
  return <InteractionContext.Provider value={stableInteraction}><section ref={root} className={`teaching-canvas${compact ? ' canvas-compact' : ''}`} data-shelf={viewOnly ? 'none' : shelfCollapsed ? 'collapsed' : 'open'} data-side={props.sidePanelOpen ? 'open' : 'closed'} {...(sideInset ? { style: { '--side-inset': `${sideInset}px` } as CSSProperties } : {})} data-wiring={Boolean(pending)} aria-label="自由搭建画布" data-decoration={decoration} inert={suspended} data-interaction-suspended={suspended} onClickCapture={event => { if (suspendedRef.current) { event.preventDefault(); event.stopPropagation(); } }} onPointerDownCapture={event => { if (suspendedRef.current) { event.preventDefault(); event.stopPropagation(); } }} onKeyDownCapture={event => {
    if (suspendedRef.current) { event.preventDefault(); event.stopPropagation(); return; }
    const target = event.target as Element;
    if (target.matches('input, textarea, select, [contenteditable="true"]')) return;
    if (event.key === 'Escape') { event.preventDefault(); cancelAll(); }
    const shortcut = (event.ctrlKey || event.metaKey) && !event.altKey ? event.key.toLowerCase() : '';
    if ((shortcut === 'z' || (shortcut === 'y' && !event.shiftKey)) && !locked) { event.preventDefault(); cancelAll(); const redo = shortcut === 'y' || event.shiftKey, next = redo ? history.current.redo(value.current) : history.current.undo(value.current); emit(next, redo ? 'redo' : 'undo', true, false); }
    const nodeElement = target.closest<HTMLElement>('.react-flow__node');
    const card = nodeElement && displayRef.current.cards.find(item => item.id === nodeElement.dataset.id);
    if ((event.key === 'Enter' || event.key === ' ') && target === nodeElement && card) { event.preventDefault(); event.stopPropagation(); openGroup(card.group.id, true); }
    else if ((event.key === 'Enter' || event.key === ' ') && target === nodeElement) { event.preventDefault(); event.stopPropagation(); layout({ selectedNodeIds: [nodeElement.dataset.id!], selectedEdgeIds: [] }, 'selection'); inspectNode(nodeElement.dataset.id!); }
    const edgeElement = target.closest<SVGElement>('.react-flow__edge');
    if ((event.key === 'Enter' || event.key === ' ') && target === edgeElement) { event.preventDefault(); event.stopPropagation(); keyboardEdge.current = edgeElement.dataset.id!; layout({ selectedNodeIds: [], selectedEdgeIds: [edgeElement.dataset.id!] }, 'selection'); }
    const delta = { ArrowUp: [0, -10], ArrowDown: [0, 10], ArrowLeft: [-10, 0], ArrowRight: [10, 0] }[event.key];
    if (delta && nodeElement && target === nodeElement && card) { event.preventDefault(); event.stopPropagation(); layout({ positions: moveCard(card.group.id, { x: card.position.x + delta[0]!, y: card.position.y + delta[1]! }, value.current.editorState.positions) }, 'keyboard-move', true); }
    else if (delta && nodeElement && target === nodeElement) { event.preventDefault(); event.stopPropagation(); const id = nodeElement.dataset.id!, position = value.current.editorState.positions[id] ?? { x: 0, y: 0 }; layout({ positions: { ...value.current.editorState.positions, [id]: { x: position.x + delta[0]!, y: position.y + delta[1]! } } }, 'keyboard-move', true); }
    // 刚点过删线的牌子，焦点就在牌子上，接着按 Delete 也要管用。
    if (event.key === 'Delete' && !locked && (!target.closest('button:not(.canvas-cut-tag)') || target === deleteAction.current)) { event.preventDefault(); remove(); }
  }}>
    <div className="canvas-toolbar" role="toolbar" aria-label="画布工具">
      <div className="canvas-layers" aria-label="连线视图">{(['all', 'data', 'control'] as const).map(view => <button key={view} aria-pressed={layer === view} onClick={() => { setLayer(view); if (view === 'control') setControlsWanted(true); }}>{view === 'all' ? '全部' : view === 'data' ? '数据' : '执行'}</button>)}</div>
      <span className="canvas-toolbar-divider" />
      {!viewOnly && <><button className="icon-button" aria-label="撤销" title="撤销（Ctrl+Z）" disabled={locked || !history.current.canUndo} onClick={() => emit(history.current.undo(value.current), 'undo', true, false)}><Icon name="undo" /></button>
      <button className="icon-button" aria-label="重做" title="重做（Ctrl+Y 或 Ctrl+Shift+Z）" disabled={locked || !history.current.canRedo} onClick={() => emit(history.current.redo(value.current), 'redo', true, false)}><Icon name="redo" /></button>
      <span className="canvas-toolbar-divider" />
      {props.onInspectNode && <button className="icon-button" aria-label="复制所选组件" title="复制所选组件" disabled={locked || props.graph.nodes.length >= 128 || props.editorState.selectedNodeIds.length !== 1 || !teachingQuantity(props.graph, props.graph.nodes.find(n => n.id === props.editorState.selectedNodeIds[0])?.kind ?? '', limits).canAdd} onClick={() => duplicate(props.editorState.selectedNodeIds[0]!)}><Icon name="copy" /></button>}
      <button ref={deleteAction} className="icon-button" aria-label="删除所选" title="删除所选（Delete）" data-action="delete-selection" disabled={locked || (!props.editorState.selectedNodeIds.length && !props.editorState.selectedEdgeIds.length)} onClick={() => remove()}><Icon name="trash" /></button>
      {props.level >= 3 && <button className="canvas-group-action" title="把选中的、连在一起的几样合成一组。只改画面，运行结果不变。" disabled={suspended || props.editorState.selectedNodeIds.length < 2} onClick={startNaming}>合成一组{props.groupHint && !naming && <span className="canvas-spot-tag" aria-hidden="true">{props.groupHint.label}</span>}</button>}
      <span className="canvas-toolbar-divider" /></>}
      <button className="canvas-arrange" aria-label="整理布局" title="整理布局：顺着线从左往右排（可一步撤销）" onClick={() => {
        // 照画出来的图排：收起的组当一张卡片排，排好以后组里几样跟着卡片挪。
        const { positions: before } = value.current.editorState, width = surfaceSize.width ? (surfaceSize.width - 2 * FIT_SIDE) / (session ? SESSION_ZOOM : CANVAS_ZOOM.min) : Infinity;
        // 会话关照缩完以后的大小排：先排一遍看缩到多少，再照那个大小排。
        const arrangedAt = (zoom: number) => arrangeScene(value.current.graph, sceneAt(before, zoom, session ? plugPorts(value.current.graph) : []), before, width);
        let positions = arrangedAt(session ? 1 : viewport.zoom), view = fitAt(zoom => boxesOf(sceneAt(positions, zoom)), 1);
        for (let i = 0; session && i < 3; i++) { const again = arrangedAt(view.zoom), next = fitAt(zoom => boxesOf(sceneAt(again, zoom)), 1), same = Math.abs(next.zoom - view.zoom) < 0.005; positions = again; view = next; if (same) break; }
        layout({ positions, viewport: view }, 'arrange', true); viewTouched.current = false; setNotice('已整理布局，可以撤销。连线没有变。');
      }}><Icon name="layout" />整理</button>
      <button className="icon-button" aria-label="适配画布" title="在50%–150%内居中适配；大图可平移查看" onClick={fitCanvas}><Icon name="fit" /></button>
      <span className="canvas-toolbar-divider" />
      <button className="icon-button" aria-label="缩小画布" title="缩小" disabled={viewport.zoom <= CANVAS_ZOOM.min + 0.001} onClick={() => stepZoom(-1)}><Icon name="minus" size={14} /></button>
      <span className="canvas-zoom"><span aria-label="画布缩放">{Math.round(viewport.zoom * 100)}%</span><select aria-label="调整画布缩放" title="画布缩放；也可用滚轮连续调整" value={[0.5, 0.65, 0.8, 1, 1.25, 1.5].includes(viewport.zoom) ? viewport.zoom : ''} onChange={e => zoomTo(Number(e.target.value))}>
        <option value="" hidden>{Math.round(viewport.zoom * 100)}%</option>
        {[0.5, 0.65, 0.8, 1, 1.25, 1.5].map(zoom => <option key={zoom} value={zoom}>{Math.round(zoom * 100)}%</option>)}
      </select></span>
      <button className="icon-button" aria-label="放大画布" title="放大" disabled={viewport.zoom >= CANVAS_ZOOM.max - 0.001} onClick={() => stepZoom(1)}><Icon name="plus" size={14} /></button>
      <span className="canvas-toolbar-divider" />
      <button className="icon-button" aria-label="配置详情" title="配置详情（双击组件也可打开）" disabled={!props.editorState.selectedNodeIds.length} onClick={() => inspectNode(props.editorState.selectedNodeIds[0]!)}><Icon name="sliders" /></button>
      <details className="canvas-view-menu" onBlur={event => { const next = event.relatedTarget; if (next instanceof Element && !event.currentTarget.contains(next)) event.currentTarget.open = false; }}>
        <summary aria-label="视图选项" title="视图选项"><Icon name="eye" /></summary>
        <div>{controlsTaught && <label><input type="checkbox" checked={showControls} onChange={e => setControlsWanted(e.target.checked)} />显示执行端口</label>}
        <label><input type="checkbox" checked={compact} onChange={e => setCompact(e.target.checked)} />紧凑端口</label></div>
      </details>
      {/* Only a restriction is worth the room; "可编辑" stays for assistive technology. */}
      {!viewOnly && <span className="canvas-edit-state" data-state={suspended ? 'suspended' : locked ? 'locked' : 'editable'} title={locked && !suspended ? '运行时不能改连线和设置，但可以挪动组件' : undefined}>{(suspended || locked) && <Icon name="lock" size={13} />}{suspended ? '正在看教学' : locked ? <>运行中，暂时不能改线<span className="canvas-edit-more"> · 可以挪动组件</span></> : '可编辑'}</span>}
      {props.toolbarEnd && <><span className="canvas-toolbar-divider" />{props.toolbarEnd}</>}
    </div>
    {props.editorState.selectedEdgeIds.length === 1 && <div className="canvas-edge-actions" aria-label="所选连线操作"><span>所选连线</span><button disabled={locked} onClick={() => reconnect(null, props.editorState.selectedEdgeIds[0]!, 'output')}>重接起点</button><button disabled={locked} onClick={() => reconnect(null, props.editorState.selectedEdgeIds[0]!, 'input')}>重接终点</button>{display.rerouted.has(props.editorState.selectedEdgeIds[0]!) && <small>这根线接在收起的组上，要改走向先展开那一组</small>}<button onClick={() => layout({ edgeCurves: { ...value.current.editorState.edgeCurves, [props.editorState.selectedEdgeIds[0]!]: [] } }, 'curve-reset', true)}>重置所选路线</button><button className="canvas-edge-delete" disabled={locked} onClick={() => remove([], [props.editorState.selectedEdgeIds[0]!])}>删除这根线</button><small>双击线路增加控制点 · 选中控制点按 Delete 删除</small></div>}
    {naming && <form className="canvas-edge-actions canvas-group-naming" aria-label={naming.groupId ? '给这一组改名' : '给新的一组起名'} onSubmit={event => { event.preventDefault(); finishNaming(); }}><label>{naming.groupId ? '新名字' : `把 ${naming.nodeIds.length} 样合成一组，名字`}<input autoFocus maxLength={40} value={naming.name} placeholder={DEFAULT_GROUP_NAME} onChange={event => setNaming({ ...naming, name: event.target.value })} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setNaming(null); } }} /></label><button type="submit">{naming.groupId ? '改名' : '合成一组'}</button><button type="button" onClick={() => setNaming(null)}>取消</button></form>}
    {toast && <div key={toast.id} className={`canvas-toast ui-toast${toast.repair ? ' repair' : ''}`} aria-hidden="true" onAnimationEnd={() => setToast(current => current?.id === toast.id ? null : current)}>{toast.text}</div>}
    <div className="canvas-workarea"><aside ref={shelf} className="canvas-shelf" aria-label="组件架" data-collapsed={shelfCollapsed}>
      <div className="canvas-shelf-head"><h2>组件箱</h2><button className="icon-button" aria-label={shelfCollapsed ? '展开组件箱' : '收起组件箱'} title={shelfCollapsed ? '展开组件箱' : '收起组件箱'} aria-expanded={!shelfCollapsed} onClick={() => setShelfCollapsed(value => !value)}><Icon name={shelfCollapsed ? 'expandPanel' : 'collapsePanel'} size={15} /></button></div>
      <p className={feedback.repair ? 'canvas-notice repair' : 'canvas-notice sr-canvas-status'} role="status">{feedback.text}</p>
      {props.graph.nodes.length > 0 && <select className="canvas-locate" aria-label="定位画布组件" value="" onChange={event => {
        const id = event.target.value;
        locateNode(id, true);
      }}><option value="" disabled>在画布上找组件…</option>{props.graph.nodes.map(n => <option key={n.id} value={n.id}>{props.editorState.displayNames[n.id] || componentTitle(n.kind)}{display.cardOf.has(n.id) ? `（在“${display.cards.find(card => card.id === display.cardOf.get(n.id))?.group.name}”里）` : ''}{devInfo ? ` · ${n.id}` : ''}</option>)}</select>}
      <div className="canvas-shelf-list">{session && components.length > 0 && <h3 className="canvas-shelf-own">这一关能拿的</h3>}{session?.note && <p className="canvas-shelf-empty">{session.note}</p>}{SHELF_ROLES.map(role => components.some(component => isDataOnlyKind(component.kind) === role.dataOnly) && <section className="canvas-shelf-role" key={role.label} data-role={role.dataOnly ? 'data' : 'act'}><h3 title={role.title}>{role.label}</h3>{SHELF_GROUPS.map(group => {
        const members = components.filter(component => isDataOnlyKind(component.kind) === role.dataOnly && componentAppearance(component.kind).tone === group.tone);
        return members.length > 0 && <div className="canvas-shelf-group" key={group.tone}>{!session && <h4>{group.label}</h4>}{members.map(component => {
          const quantity = teachingQuantity(props.graph, component.kind, limits);
          const full = Boolean(limits) && quantity.count > 1 && !quantity.canAdd;
          return <div className="canvas-shelf-item" data-full={full || undefined} key={component.kind}>
            <button className={`canvas-shelf-part tone-${group.tone}`} disabled={locked || props.graph.nodes.length >= 128 || !quantity.canAdd} data-add={component.kind} data-flash={props.flashKinds?.includes(component.kind) || undefined} onAnimationEnd={event => { if (event.animationName === 'canvas-shelf-flash') props.onFlashed?.(); }} title={quantity.reason || '点击或拖入画布'} onPointerDown={event => startShelf(event, component)} onClick={event => { if (event.detail === 0 || !suppressShelfClick.current) add(component); }}><span className="canvas-shelf-icon"><ComponentIcon kind={component.kind} /></span><span>{component.title}</span>{props.freshKinds?.includes(component.kind) && !props.graph.nodes.some(n => n.kind === component.kind) && <em className="canvas-shelf-fresh">新</em>}</button>
            {/* A placed single-instance component shows its count; the count itself locates the node. */}
            {quantity.limit !== null && quantity.count > 0 && (quantity.singleton || !quantity.canAdd) && <div className="canvas-shelf-existing">{quantity.count === 1 && quantity.limit === 1
              ? <button data-locate-existing={quantity.nodeIds[0]} aria-label="定位已有组件" title="已放置 1/1，点击定位" onClick={() => { locateNode(quantity.nodeIds[0]!, true); }}><span>1/1</span></button>
              : full ? <><span>已放置 {quantity.count}/{quantity.limit}</span>{quantity.nodeIds.map((id, index) => <button key={id} data-locate-existing={id} aria-label={`定位第 ${index + 1} 张${component.title}`} onClick={() => { locateNode(id, true); }}>{index + 1}</button>)}</>
              : <><span>已放置 {quantity.count}/1</span>{quantity.nodeIds.map(id => <button key={id} data-locate-existing={id} onClick={() => { locateNode(id, true); }}>定位 {props.editorState.displayNames[id] || (devInfo ? id : `第 ${quantity.nodeIds.indexOf(id) + 1} 个`)}</button>)}</>}</div>}
          </div>;
        })}</div>;
      })}</section>)}{session && <details className="canvas-shelf-brought"><summary>从{session.from}带来的 · {broughtNodes.length} 样</summary>{broughtNodes.map(node => <button key={node.id} data-locate-brought={node.id} title="点击定位" onClick={() => { locateNode(node.id, true); }}><span className="canvas-shelf-icon"><ComponentIcon kind={node.kind} /></span>{props.editorState.displayNames[node.id] || componentTitle(node.kind)}</button>)}</details>}</div>
      <div className="canvas-shelf-foot"><p>{props.shelfNote ?? (session ? '这一关拿出来的，随时能删，也能撤销。' : undefined) ?? (props.level >= 3 ? '本轮用户消息、工具定义和实际输出各放一个，其他组件可以放多个。' : '本轮用户消息和实际输出各放一个。')}</p><details className="canvas-shelf-tip"><summary>搭建小提示</summary><p>拖到画布上就加好了<br />选中后按 Delete 删除<br />双击组件打开设置<br />折了角的纸只给数据，紫色标题的做事{controlsTaught && <><br />圆的端口传数据，方的端口接执行线</>}</p></details></div></aside>
      <div ref={surface} data-editable-surface className={`canvas-surface${dropReady ? ' drop-ready' : ''}`} onClickCapture={pickWire} onPointerMove={aimWire} onPointerDown={() => aimWire(null)} onPointerLeave={() => aimWire(null)} onAnimationEnd={event => { if (['canvas-ring', 'canvas-paper-ring', 'canvas-wire-land'].includes(event.animationName)) setLanded({}); }}>
        <ReactFlow<FlowNode, TeachingEdge> nodes={nodes} multiSelectionKeyCode={MULTI_SELECT_KEYS} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} defaultViewport={viewport} viewport={viewport} onViewportChange={next => { if (!sameView(next, value.current.editorState.viewport)) viewTouched.current = true; layout({ viewport: next }, 'viewport'); }} minZoom={CANVAS_ZOOM.min} maxZoom={CANVAS_ZOOM.max} deleteKeyCode={null} nodesConnectable={false} edgesReconnectable={false} nodeDragThreshold={5} elevateEdgesOnSelect={false} autoPanOnNodeDrag={false} autoPanOnConnect={false} nodesDraggable={!suspended} nodesFocusable={!suspended} edgesFocusable={!suspended} elementsSelectable={!suspended} panOnDrag={!suspended} zoomOnScroll={!suspended} zoomOnPinch={!suspended} zoomOnDoubleClick={false} preventScrolling={!suspended}
          onNodeDoubleClick={(_event, node) => { if (Date.now() - lastDrag.current <= 250) return; if (node.type === 'groupCard') openGroup(node.data.card.group.id, true); else if (node.type === 'teaching') inspectNode(node.id); }}
          // While a panel is open, one click moves it to another component. Ports and buttons keep their own meaning.
          // 按着 Shift、Ctrl、⌘ 点是在一次选好几样，只改选中，右边的详情不动。
          onNodeClick={(event, node) => {
            if (event.shiftKey || event.ctrlKey || event.metaKey || node.type !== 'teaching' || event.target instanceof Element && event.target.closest('.canvas-port, .react-flow__handle, button, input, textarea, select')) return;
            if (props.inspectedNodeId && props.inspectedNodeId !== node.id && Date.now() - lastDrag.current > 250) inspectNode(node.id);
            // 自己点中的算第一样；引导叫他点开看的那个不算。
            const spot = spots.get(node.id); viewed.current = spot && !spot.pick ? node.id : null;
          }}
          onEdgeDoubleClick={(event, edge) => { event.preventDefault(); const id = picked.current?.id ?? edge.id; if (!displayRef.current.rerouted.has(id)) changeCurve(id, -1, screenPoint({ x: event.clientX, y: event.clientY })); }}
          onNodesChange={changes => { let state = value.current.editorState;
            const looked = viewed.current, picks = changes.flatMap(change => change.type === 'select' && !change.id.startsWith('frame:') ? [change] : []);
            if (looked && picks.length) {
              if (!picks.some(change => change.id === looked) && picks.some(change => change.selected) && state.selectedNodeIds.length === 1 && state.selectedNodeIds[0] === looked) state = { ...state, selectedNodeIds: [] };
              viewed.current = null;
            }
            for (const change of changes) {
            // 组卡片和框不是组件：卡片挪动就挪组里每一样，选中卡片就选中整组。
            const card = 'id' in change ? displayRef.current.cards.find(item => item.id === change.id) : undefined;
            // 组卡片也要记住量过的大小：不记的话，每选中一次就重量一次，量好以前是隐形的，双击的第二下会落空。
            if (change.type === 'dimensions' && change.dimensions) measured.current.set(change.id, change.dimensions);
            if (change.type === 'position' && change.position && !suspendedRef.current && nodeGesture.current && !nodeGesture.current.cancelled) state = { ...state, positions: card ? moveCard(card.group.id, change.position, state.positions) : { ...state.positions, [change.id]: change.position } };
            if (change.type === 'select' && !change.id.startsWith('frame:')) { const ids = card ? card.group.nodeIds : [change.id]; state = { ...state, selectedNodeIds: change.selected ? [...new Set([...state.selectedNodeIds, ...ids])] : state.selectedNodeIds.filter(id => !ids.includes(id)) }; }
          } if (state !== value.current.editorState) layout(state, 'node-layout'); }}
          onEdgesChange={changes => { let ids = value.current.editorState.selectedEdgeIds; for (const change of changes) if (change.type === 'select') ids = change.selected ? [...new Set([...ids, change.id])] : ids.filter(id => id !== change.id); if (ids !== value.current.editorState.selectedEdgeIds) layout({ selectedEdgeIds: ids }, 'selection'); }}
          onNodeDragStart={(_event, node, dragged) => {
            if (suspendedRef.current) return;
            const controller = new AbortController(); history.current.end(value.current); history.current.begin(value.current);
            nodeGesture.current = { ids: (dragged.length ? dragged : [node]).flatMap(n => displayRef.current.cards.find(card => card.id === n.id)?.group.nodeIds ?? [n.id]), cancelled: false, controller };
            window.addEventListener('pointermove', event => updatePan({ x: event.clientX, y: event.clientY }), { capture: true, signal: controller.signal });
            window.addEventListener('pointerup', event => {
              stopPan();
              if (!insideSurface({ x: event.clientX, y: event.clientY }, surface.current?.getBoundingClientRect())) cancelAll();
            }, { capture: true, signal: controller.signal });
            window.addEventListener('pointercancel', cancelAll, { capture: true, signal: controller.signal });
          }}
          onNodeDrag={event => { if (nodeGesture.current && !nodeGesture.current.cancelled) updatePan({ x: event.clientX, y: event.clientY }); }}
          onNodeDragStop={event => {
            stopPan(); const gesture = nodeGesture.current; if (!gesture) return; gesture.controller.abort();
            if (!gesture.cancelled) {
              if (!insideSurface({ x: event.clientX, y: event.clientY }, surface.current?.getBoundingClientRect())) { emit(history.current.cancel(value.current), 'move-cancel', false, false, true); setNotice('已取消移动，组件和线都没变。'); }
              else history.current.end(value.current);
            }
            nodeGesture.current = null; lastDrag.current = Date.now();
          }}>
          <Background gap={22} color="var(--line-strong)" /><Controls showInteractive={false} showFitView={false}><ControlButton className="react-flow__controls-fitview" title="适配画布" aria-label="适配全图" onClick={fitCanvas}><svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 6V2h4m4 0h4v4m0 4v4h-4m-4 0H2v-4" stroke="currentColor" strokeWidth="2" /></svg></ControlButton></Controls>
          {pulling && <ViewportPortal><WirePreview key={pulling.id} aim={aim} moving={pulling.moving} control={pulling.control} zoom={viewport.zoom} markerId={previewMarker} onGone={() => { aim.current = null; setPulling(null); }} /></ViewportPortal>}
        </ReactFlow>
        {!props.graph.nodes.length && <div className="canvas-empty"><ComponentGraphic kind="messages.build" /><h3>从一条消息开始</h3><p>从左边的组件箱加入组件<br />把输出接到下一个组件的输入</p></div>}
        {props.guide && <div className="canvas-guide-slot">{props.guide}</div>}
      </div>
      {selectedNode && !props.onInspectNode && <aside className="canvas-inspector" aria-label="节点属性和本次 I/O"><header><h2>{CANVAS_COMPONENTS.find(c => c.kind === selectedNode.kind)?.title}</h2><button aria-label="关闭详情" onClick={() => setInspect(null)}>×</button></header><details className="canvas-technical-id"><summary>技术身份</summary><small>{selectedNode.id}</small></details>
        <label>显示名称<input value={props.editorState.displayNames[selectedNode.id] ?? ''} onChange={event => layout({ displayNames: { ...value.current.editorState.displayNames, [selectedNode.id]: event.target.value } }, 'display-name')} /></label>
        <button disabled={locked || props.graph.nodes.length >= 128 || !teachingQuantity(props.graph, selectedNode.kind, limits).canAdd} onClick={() => duplicate(selectedNode.id)}>复制此组件</button>
        {selectedNode.kind === 'system.prompt' && <label>系统提示<textarea aria-label="系统提示" disabled={locked} value={String(selectedNode.config.text ?? '')} onChange={event => emit({ ...value.current, graph: { ...value.current.graph, nodes: value.current.graph.nodes.map(n => n.id === selectedNode.id ? { ...n, config: { text: event.target.value } } : n) } }, 'config', true)} /></label>}
        <h3>本次实际 I/O</h3><p>{props.observation ? `Run ${props.observation.runId} · ${props.observation.status}` : '尚未选择运行'}</p>{observations.length === 0 ? <p>该组件在所选 Run 中没有可验证的实际 I/O。</p> : observations.map(activation => <details key={activation.activationId} open><summary>执行 {activation.activationId}</summary><pre>{JSON.stringify({ inputs: activation.inputs, sources: activation.sources, outputs: activation.outputs, ports: activation.ports, modelCalls: activation.modelCalls, toolCalls: activation.toolCalls }, null, 2)}</pre></details>)}
      </aside>}
    </div>

    {componentPreview && createPortal(<ComponentDragPreview component={componentPreview.component} point={componentPreview.point} zoom={viewport.zoom} controlsVisible={showControls} level={portLevel} compact={compact} withinCanvas={dropReady} />, globalThis.document.body)}
  </section></InteractionContext.Provider>;
}

/** Shares the exact body and socket classes with the mounted node, without registering Handles or graph state. */
function ComponentDragPreview({ component, point, zoom, controlsVisible, level, compact, withinCanvas }: { component: TeachingComponent; point: CanvasPoint; zoom: number; controlsVisible: boolean; level: number; compact: boolean; withinCanvas: boolean }) {
  const geometry = nodeGeometry(component.ports.filter(p => controlsVisible || p.type !== 'control'), component.title, zoom, component.kind), appearance = componentAppearance(component.kind);
  const left = point.x - geometry.width * zoom / 2, top = point.y - geometry.bodyHeight * zoom / 2;
  // Off-canvas only: include protruding sockets in the first paint, with no measure/effect jump.
  // The valid drop preview keeps its original center anchor; pointer/flow coordinates and history never change.
  const margin = 4, socketMargin = PORT_SOCKET_RADIUS * zoom + margin;
  const position = withinCanvas ? { left, top } : {
    left: `clamp(${socketMargin}px, ${left}px, calc(100vw - ${geometry.width * zoom + socketMargin}px))`,
    top: `clamp(${margin}px, ${top}px, calc(100vh - ${geometry.height * zoom + margin}px))`,
  };
  return <div className={`canvas-node canvas-component-preview tone-${appearance.tone} ${isDataOnlyKind(component.kind) ? 'role-data' : 'role-act'}${compact ? ' canvas-compact' : ''}`} data-preview-kind={component.kind} aria-hidden="true" style={{ ...position, width: geometry.width, height: geometry.height, transform: `scale(${zoom})`, '--label-inset': `${geometry.labelInset}px` } as CSSProperties & { '--label-inset': string }}>
    <header className="canvas-drag" style={{ height: geometry.bodyHeight }}><ComponentGraphic kind={component.kind} geometry={geometry} /></header>
    {geometry.ports.filter(p => (controlsVisible || p.type !== 'control') && portTaught(component.kind, p, level)).map(p => <div key={`${p.direction}:${p.name}`} className={`canvas-port ${p.direction} tone-${portTone(p)} ${p.type === 'control' ? 'control-port' : ''}`} style={{ left: p.x, top: p.y }}><span className="react-flow__handle" /><span className="canvas-port-label" style={{ minHeight: portTargetSize(zoom) }}>{portName(component.kind, p.name)}</span></div>)}
  </div>;
}
