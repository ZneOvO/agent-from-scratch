import { CANVAS_LEGACY_BUDGET } from '@agent-learning/contracts';
import { createContext, useContext, useEffect, useLayoutEffect, useImperativeHandle, useId, useMemo, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { Icon } from '../../ui/Icon';
import { createPortal, flushSync } from 'react-dom';
import { Background, BaseEdge, Controls, ControlButton, EdgeLabelRenderer, Handle, Position, ReactFlow, ReactFlowProvider, ViewportPortal, getViewportForBounds, useReactFlow, useUpdateNodeInternals, useViewport } from '@xyflow/react';
import type { Edge, EdgeProps, Node, NodeProps } from '@xyflow/react';
import { CANVAS_VERSION } from '@agent-learning/contracts';
import type { CanvasEdge, CanvasEndpoint, CanvasGraph, Diagnostic, EditorGroup, ModuleKind, TeachingComponent } from '@agent-learning/contracts';
import { canvasConnectionError, canvasPort, canvasStarts, CANVAS_COMPONENTS, isDataOnlyKind, teachingComponentsForLevel, teachingQuantity, unusedDataComponents } from '../../../../../packages/capabilities/src';
import { MODULES, moduleCardId, moduleOfCard, modulePort, recognise } from '../../../../../packages/levels/src/modules';
import type { Recognised } from '../../../../../packages/levels/src/modules';
import { moduleHolding, moveCard as moveToLayer, openModulePorts, strayMove } from '../../../../../packages/levels/src/module-wires';
import type { CardMove } from '../../../../../packages/levels/src/module-wires';
import { CanvasHistory, addIndependentNode, connectDocument, defaultConfig, nodeObservations } from './state';
import type { CanvasDocument, CanvasObservation } from './state';
import '@xyflow/react/dist/style.css';
import './canvas.css';
import { ComponentGraphic, ComponentIcon } from './ComponentGraphic';
import { FolderFace } from './FolderFace';
import type { FolderMember } from './FolderFace';
import { CONTROLS_TAUGHT, componentAppearance, componentTitle, portName, portTaught, portTone } from './visual-model';
import { useShowDevInfo } from '../../ui/dev-info';
import type { ComponentDetailsTab, NodeVisualModel } from './visual-model';
import { ARROW_STROKE_WIDTH, PORT_SOCKET_RADIUS, groupPortParts, nodeGeometry, portTargetSize, projectNodes } from './geometry';
import { CANVAS_ZOOM, CANVAS_FIT_OPTIONS, editableViewport, canvasPointFromScreen } from './viewport';
import type { CanvasViewport } from './viewport';
import type { CanvasPoint, NodeGeometry } from './geometry';
import { closestCompatiblePort, draftEdge, elementPort, endpointPoint, insideSurface, portKey, surfacePanVelocity } from './gestures';
import type { ConnectionDraft, SelectedPort, WireRules } from './gestures';
import { canvasBounds, insertRoutePoint, routeCanvas, visibleCurve } from './routing';
import type { RoutedEdge } from './routing';
import type { Box } from './curves';
import { WirePreview } from './WirePreview';
import type { WireAim } from './WirePreview';
import { useSettledWire } from './use-settled-wire';
import { availablePosition, cardSkirt, FLOW_GAP, neighborhoodView, MODULE_ZOOM, NO_SKIRT, roomOnLeft, SESSION_ZOOM } from './layout';
import { wireMiddle, wiresNear } from './wire-pick';
import { arrangeScene, plugPorts, FRAME_TAB, canvasLinks, groupDisplay, placed, wireGeometry, withModuleCards } from './group-display';
import type { GroupCard, GroupDisplay, GroupFrame, OpenedEnd } from './group-display';
import { InteractionContext, accepts, landedOn, samePort, tagScale, useInteraction, wireEnds } from './canvas-interaction';
import type { Interaction, Layer } from './canvas-interaction';
import { ModuleBar, ModuleBlockView, ModuleCardView } from './ModuleViews';
import type { ModuleBlockNode, ModuleCardNode } from './ModuleViews';
import { boardEndpoint, collectedModules, isStrayPort, moduleScene } from './module-display';
import { arrangeInside } from './module-layout';
import type { ModuleCard, ModuleScene } from './module-display';
import { boardOf, collect, connectWire, fitsModule, hasModules, keepCardStill, moduleOrigin, putInside, reconcile, removeFromCanvas, shiftInside, wireError } from './module-edit';
import { sceneHint } from './module-hint';
import type { HintEnd } from './module-hint';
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
  /**
   * 和从输出端口拖到输入端口一样，能撤销。输入端口上原来的线会被换掉。
   * 模块的口也能接（编号用 moduleCardId）。两张真的卡一张在模块里、一张在外面，里外两段一次接好；没有口给它走的，先把放错一层的那张挪过去。
   */
  connect(from: { nodeId: string; port: string }, to: { nodeId: string; port: string }): void;
  /** 和点组上的“展开”“收起”一样：展开放不下时旁边的让开，收起时放回来。 */
  openGroup(id: string, open: boolean): void;
  /** 画布上现在的组。 */
  groups(): readonly EditorGroup[];
  /** 和双击模块卡一样：进到里面。nodeId 是进去以后停在哪一张上。没收过这个模块就是 false。 */
  enterModule(module: ModuleKind, nodeId?: string): boolean;
  /** 和点“回到上一层”一样。本来就在外面，什么都不做。 */
  leaveModule(): void;
  /** 现在在哪个模块里面；在外面是 null。 */
  currentModule(): ModuleKind | null;
  /** 和选中这几样、点“收成模块”一样，能撤销。收错了，返回的 text 就是给学习者看的那句话。 */
  collectModule(nodeIds: readonly string[]): Recognised;
}
/** 画布上圈出来的一样，旁边写 label。pick：要他选中它（合组），不是叫他打开看；不写就是打开看。
 * move：这张放错了一层，要他先收进这个模块，或者拿到外面（null）。圈住它，下面挂那个按钮，不写 label。 */
export interface CanvasSpot { readonly nodeId: string; readonly label: string; readonly pick?: boolean; readonly move?: ModuleKind | null }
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
  /** 引导正叫学习者动手的组件：在画布上圈出来，旁边写一句（第 13 条）。它收在组里时，圈那一组；收在模块里时，在外面圈模块卡，进去了圈它自己。nodeId 也可以就是模块卡（moduleCardId）。要一次选好几样时给一串，一起圈。 */
  spotlight?: CanvasSpot | readonly CanvasSpot[] | null;
  /** 引导叫学习者合组、要点的几样也选齐了：“合成一组”按钮上挂 label 这块蓝牌子，起名框先填好 name。平时不给，起名框是空的。 */
  groupHint?: { readonly label: string; readonly name: string } | null;
  /** 引导正叫学习者收模块：“收成模块”按钮上挂 label 这块蓝牌子。 */
  moduleHint?: { readonly label: string } | null;
  /** 这一关的第几个任务。模块有的口到某个任务才露出来（工具执行的“原始响应”从第五关任务 2 起）。不写就全露。 */
  round?: number;
  /** 进了哪个模块、出来了，都说一声。出来是 null。 */
  onModuleChange?(module: ModuleKind | null): void;
  /** 组件箱底下的一句话，不写就用这一关通用的。 */
  shelfNote?: string;
  /** 这一步刚放出来的组件，没用过之前带一个“新”字。 */
  freshKinds?: readonly string[];
  /** 介绍页看完，这几种组件在组件箱里闪一下（访谈记录意见 5）。闪完调 onFlashed。 */
  flashKinds?: readonly string[];
  onFlashed?(): void;
  /** 引导里这一步要接的两个端口，会亮起来。按组件种类认；同一种有好几张时带着 nodeId，只亮那一张。cut 是这一步要删的线：亮的是那根线，点在它附近就先选中它。一头在模块里、一头在外面的，画布自己看现在差哪一段，该先进去还是该接模块的口。 */
  hintWire?: { readonly from: HintEnd; readonly to: HintEnd; readonly cut?: boolean } | undefined;
  /** 某种组件现在要提醒的一句话，代替它平时的说明。 */
  kindNotes?: Readonly<Record<string, string>>;
  /** 点组件箱加进来的组件放哪：画布中间，或者某种组件的左边、右边。不写就找最近的空位。 */
  placements?: Readonly<Record<string, CanvasPlacement | readonly CanvasPlacement[]>>;
}
export type { HintEnd };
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
/** 在模块里面，输入块、输出块两列加上空档占多宽。 */
const BLOCK_COLUMNS = 516;
const FIT_SIDE = 28;
const NARROW_WINDOW = 1200;
/** 引导替学习者展开的组，做完那一步过多久收回去：够看清线接上了。 */
const AUTO_CLOSE_MS = 700;
const NO_PORTS: readonly OpenedEnd[] = [];
/** 进到模块里面以后，画布自己记着的几样。都是画面，不存；刷新、换页回来，停在最外面一层。 */
interface Room {
  /** 在哪个模块里面；在外面是 null。 */
  readonly module: ModuleKind | null;
  /** 里面的视野。外面的还是编辑状态里存的那个。 */
  readonly view: CanvasViewport;
  /** 拖着卡走的时候，输入块、输出块先留在原来的地方。 */
  readonly blocks: CanvasDocument['editorState']['positions'] | null;
  /** 选中的线里，接在模块口上的那几段：编号不是方案里的，不能存。 */
  readonly wires: readonly string[];
}
type TeachingNode = Node<Omit<NodeVisualModel, 'ports'> & { geometry: NodeGeometry; layer: Layer; note?: string | undefined; hints: readonly string[]; spot?: string | undefined; /** “本轮新增上下文”里现在有几条，和它是不是正被更新。 */ count?: number | undefined; updating?: boolean | undefined; /** 卡片下面的按钮：能收进哪一组、哪个模块，或者该拿到外面。asked 是引导正叫他点它。 */ join?: { readonly text: string; readonly name: string; readonly asked: boolean } | undefined }, 'teaching'>;
/** 类型名不能叫 group：画布组件库给这个名字配了黑边、灰底和内边距，会套在我们的卡片外面。 */
type GroupCardNode = Node<{ card: GroupCard; members: readonly FolderMember[]; layer: Layer; hints: readonly string[]; spot?: string | undefined; acting?: string | undefined }, 'groupCard'>;
type GroupFrameNode = Node<{ frame: GroupFrame }, 'groupFrame'>;
type FlowNode = TeachingNode | GroupCardNode | GroupFrameNode | ModuleCardNode | ModuleBlockNode;
/** rerouted：这根线接在收起的组卡片上，或者接在模块的口上。能重接；走向跟着卡片走，不能加拐点。 */
/** cut：引导正叫学习者删这根线，那句话就贴在线的正中间，盖住组件也不躲开。 */
type TeachingEdge = Edge<{ route: RoutedEdge; manual: CanvasPoint[]; control: boolean; opacity: number; passed: boolean; rerouted: boolean; cut: boolean }, 'curve'>;
const dataOnlyIds = (graph: CanvasGraph): ReadonlySet<string> => new Set(graph.nodes.filter(node => isDataOnlyKind(node.kind)).map(node => node.id));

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
    {data.join && !data.spot && <button type="button" className="canvas-join nodrag nopan" style={{ scale: `${1 / zoom}` }} data-asked={data.join.asked} title={data.join.name} aria-label={data.join.name} disabled={interaction.locked} onClick={event => { event.stopPropagation(); interaction.joinGroup(id); }}><Icon name="folder" size={14} />{data.join.text}</button>}
    {/* Counter-scaled so the action bar keeps its size at any zoom. */}
    <div className="canvas-node-actions nodrag nopan" style={{ transform: `translateX(-50%) scale(${1 / zoom})` }}>
      <button className="canvas-node-inspect nodrag nopan" aria-label={`${settings ? '配置' : '看介绍'} ${data.title}`} title={settings ? '打开设置（也可以双击组件；设置面板打开时，单击组件即可切换）' : '看它的介绍（也可以双击组件）'} onClick={() => interaction.inspectNode(id, 'configuration')}><Icon name={settings ? 'sliders' : 'book'} size={14} /><span>{settings ? '配置' : '看介绍'}</span></button>
      <button className="canvas-node-delete nodrag nopan" aria-label={`删除 ${data.title}`} title="删除组件（可撤销）" disabled={interaction.locked} onClick={() => interaction.deleteNode(id)}><Icon name="trash" size={14} /></button>
    </div>
    {geometry.ports.map(p => {
      const endpoint = { nodeId: id, port: p.name, direction: p.direction };
      const connected = interaction.graph.edges.some(edge => p.direction === 'input' ? edge.to.nodeId === id && edge.to.port === p.name : edge.from.nodeId === id && edge.from.port === p.name);
      const valid = accepts(interaction, endpoint);

      const label = `${p.direction === 'input' ? '输入' : '输出'} · ${portName(data.kind, p.name)}${p.required ? ' · 必须连上' : ''}`;
      return <div key={`${p.direction}:${p.name}`} className={`canvas-port ${p.direction} tone-${portTone(p)} ${p.type === 'control' ? 'control-port' : ''}`} style={{ left: p.x, top: p.y }} data-connected={connected} data-dimmed={data.layer !== 'all' && (p.type === 'control' ? 'control' : 'data') !== data.layer} data-compatible={valid} data-hinted={data.hints.includes(`${p.direction}:${p.name}`)} data-snapped={samePort(interaction.snap, endpoint)} data-invalid={samePort(interaction.invalid, endpoint)} data-fixed={samePort(interaction.pending?.fixed ?? null, endpoint)} data-landed={landedOn(interaction, endpoint)}>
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
  const { card } = data, geometry = card.geometry;
  const updateInternals = useUpdateNodeInternals();
  useEffect(() => { updateInternals(id); }, [id, geometry, zoom, updateInternals]);
  return <article className="canvas-node canvas-group-card" data-group-id={card.group.id} data-acting={Boolean(data.acting)} style={{ width: geometry.width, height: geometry.height, '--label-inset': `${geometry.labelInset}px` } as CSSProperties & { '--label-inset': string }}>
    <FolderFace name={card.group.name} members={data.members} height={geometry.height} acting={data.acting} title={`${card.group.name}：双击展开，看看组里的组件`} foot="双击展开" />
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
      const valid = accepts(interaction, endpoint);
      const side = p.direction === 'input' ? '输入' : '输出', label = `${side} · ${p.name}`;
      return <div key={`${p.direction}:${p.name}`} className={`canvas-port ${p.direction} tone-${portTone(p)} ${p.type === 'control' ? 'control-port' : ''}`} style={{ left: p.x, top: p.y }} data-member={own.nodeId} data-member-port={own.port} data-connected="true" data-dimmed={data.layer !== 'all' && (p.type === 'control' ? 'control' : 'data') !== data.layer} data-compatible={valid} data-hinted={data.hints.includes(`${p.direction}:${p.name}`)} data-snapped={samePort(interaction.snap, endpoint)} data-invalid={samePort(interaction.invalid, endpoint)} data-fixed={samePort(interaction.pending?.fixed ?? null, endpoint)} data-landed={landedOn(interaction, endpoint)}>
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
const nodeTypes = { teaching: CanvasNodeView, groupCard: GroupCardView, groupFrame: GroupFrameView, moduleCard: ModuleCardView, moduleBlock: ModuleBlockView };
const edgeTypes = { curve: CurveEdge };
/** 画布外面的页面要告诉画布的几件事：右边浮着的一栏盖住多宽，引导正叫学习者动哪几个组件、是不是该点“合成一组”“收成模块”了。
 * 页面在外面包一层就行，不用再往画布那一长串属性里加；直接写同名属性也可以，属性优先。 */
export const CanvasSurroundings = createContext<Pick<TeachingCanvasProps, 'sideInset' | 'spotlight' | 'groupHint' | 'moduleHint'>>({});
export function TeachingCanvas(props: TeachingCanvasProps) { const around = useContext(CanvasSurroundings); return <ReactFlowProvider key={props.documentKey}><CanvasInner {...around} {...props} /></ReactFlowProvider>; }

/** 在模块里面时，左上角那一行占多高。 */
const BAR_ROOM = 44;
/** 从第三关起能收成模块。引导在更早的关里就叫他收的（moduleHint），那时候也给。 */
const MODULES_TAUGHT = 3;
/** 现在是第几关。portLevel 只管口露到哪一关：前四关里新的口讲到才露，它会比 level 小；会话关的画布 level 总写 5，真的那个在 portLevel 上。 */
const levelOf = (props: Pick<TeachingCanvasProps, 'level' | 'portLevel'>) => Math.max(props.level, props.portLevel ?? 0);
const OUTSIDE: Room = { module: null, view: UNTOUCHED_VIEW, blocks: null, wires: [] };
interface Drawn { readonly scene: ModuleScene; readonly display: GroupDisplay }
function CanvasInner(given: TeachingCanvasProps) {
  // ---- 在哪一层：外面，还是某个模块里面 ----
  const room = useRef<Room>(OUTSIDE), [, redraw] = useState(0);
  const modules = useMemo(() => collectedModules(given.graph, given.editorState.groups), [given.graph, given.editorState.groups]);
  // 这个模块没有了（删光了、撤销、换了方案）：回到最外面一层。
  if (room.current.module && !modules.some(group => group.module === room.current.module)) room.current = OUTSIDE;
  // 换了一关：也回到最外面一层。
  const floor = useRef(levelOf(given)); if (floor.current !== levelOf(given)) { floor.current = levelOf(given); room.current = OUTSIDE; }
  const here = room.current, inside = here.module;
  /** 外面那一层的视野。在里面怎么挪都不动它，回来还是原来的样子。 */
  const outerView = useRef(given.editorState.viewport); outerView.current = given.editorState.viewport;
  const merged = useMemo(() => !here.module && !here.wires.length ? given.editorState : { ...given.editorState, viewport: here.module ? here.view : given.editorState.viewport, selectedEdgeIds: [...given.editorState.selectedEdgeIds, ...here.wires] }, [given.editorState, here]);
  const props = merged === given.editorState ? given : { ...given, editorState: merged };
  const devInfo = useShowDevInfo();
  const decoration = useRuntimeDecoration() && props.decorationVisible !== false;
  const acts = useMemo(() => new Set(props.graph.nodes.filter(node => !isDataOnlyKind(node.kind)).map(node => node.id)), [props.graph.nodes]);
  const runtime = useRuntimePlayback(props.runtime, acts);
  const session = props.session, viewOnly = Boolean(session?.viewOnly), limits = session?.limits, fanIn = Boolean(session);
  const components = session ? CANVAS_COMPONENTS.filter(c => Object.hasOwn(session.limits, c.kind)) : teachingComponentsForLevel(props.level).filter(c => !props.unlockedKinds || props.unlockedKinds.includes(c.kind));
  /** 带来的组件收数据的口，除了说好能改的，都不动。执行线不管。 */
  const opened = session?.opened ?? NO_PORTS, openedKey = opened.filter(end => end.direction !== 'output').map(portKey).join(' '), broughtKey = session?.brought.join(' ') ?? '';
  const fixedPorts = useMemo(() => {
    const brought = new Set(broughtKey.split(' ')), open = new Set(openedKey.split(' '));
    return new Set(props.graph.nodes.filter(node => brought.has(node.id)).flatMap(node => (CANVAS_COMPONENTS.find(c => c.kind === node.kind)?.ports ?? []).filter(p => p.direction === 'input' && p.type !== 'control').map(p => portKey({ nodeId: node.id, port: p.name }))).filter(key => !open.has(key)));
  }, [props.graph.nodes, broughtKey, openedKey]);
  const broughtNodes = session ? props.graph.nodes.filter(node => session.brought.includes(node.id)) : [];
  /** 不能动的口：接着线的说是哪一关接好的，空着的说用不上。 */
  const refuse = (at: CanvasEdge['to']) => setNotice(drawnRef.current.scene.graph.edges.some(edge => edge.to.nodeId === at.nodeId && edge.to.port === at.port) ? `这根是${session!.from}接好的，这一关不用动。` : '这个口现在用不上。', true);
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
  /** 在模块里面时，左上角多一行“第几关 › 模块名”。 */
  const headroom = (module: ModuleKind | null) => (props.guideInset ?? FIT_INSET.top) + (module ? BAR_ROOM : 0), fitTop = headroom(inside);
  const viewport = editableViewport(props.editorState.viewport, surfaceSize);
  const deleteAction = useRef<HTMLButtonElement>(null), keyboardEdge = useRef<string | null>(null);
  const value = useRef<CanvasDocument>(props);
  value.current = { budgetPolicy: props.budgetPolicy ?? CANVAS_LEGACY_BUDGET, graph: props.graph, editorState: { ...props.editorState, viewport }, ...(props.connectionSelections ? { connectionSelections: props.connectionSelections } : {}) };
  const screenPoint = (point: CanvasPoint) => canvasPointFromScreen(point, surface.current?.getBoundingClientRect() ?? { left: 0, top: 0 }, value.current.editorState.viewport);
  /** 这张卡叫什么：起过名字的用那个名字。 */
  const titleOf = (id: string) => props.editorState.displayNames[id] || componentTitle(props.graph.nodes.find(node => node.id === id)?.kind ?? '');
  /** 学习者自己挪过、缩放过画布没有。点“整理”“适配”是叫画布重新摆好，那以后又算没动过。带着别的视野打开的，分不清是谁动的，当他动过。 */
  const viewTouched = useRef(!sameView(props.editorState.viewport, UNTOUCHED_VIEW));
  const suspended = Boolean(props.interactionSuspended), suspendedRef = useRef(suspended);
  suspendedRef.current = suspended;
  const locked = Boolean(props.semanticLocked || suspended), lockedRef = useRef(locked);
  lockedRef.current = locked;
  const wireGesture = useRef<AbortController | null>(null), curveGesture = useRef<AbortController | null>(null);
  const nodeGesture = useRef<{ ids: string[]; cancelled: boolean; controller: AbortController; /** 按下去的时候画布是什么样、看着哪里。 */ from: CanvasDocument } | null>(null);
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
  /** 这一层画成什么样：先看模块（外面是模块卡，里面是那几张和输入块、输出块），再看收起的组。没有模块时和以前一样。 */
  const draw = (graph: CanvasGraph, editor: CanvasDocument['editorState'], nodes: typeof projection, zoom: number, at: { readonly module: ModuleKind | null; readonly held?: Room['blocks']; readonly spare?: readonly OpenedEnd[] }): Drawn => {
    const scene = moduleScene(graph, editor, nodes, { inside: at.module, level: portLevel, round: props.round ?? Infinity, zoom, held: at.held ?? null }), whole = new Set(graph.edges);
    const shown = scene.graph === graph ? editor : { ...editor, positions: scene.positions, groups: [...scene.groups], edgeCurves: Object.fromEntries(scene.graph.edges.flatMap(edge => whole.has(edge) && editor.edgeCurves[edge.id] ? [[edge.id, editor.edgeCurves[edge.id]!]] : [])) };
    return { scene, display: groupDisplay(scene.graph, shown, scene.projection, zoom, portLabel(graph, editor.displayNames), at.spare ?? []) };
  };
  const drawn = useMemo(() => draw(props.graph, props.editorState, projection, viewport.zoom, { module: inside, held: here.blocks, spare: opened }), [projection, props.graph, props.editorState.groups, props.editorState.positions, props.editorState.edgeCurves, props.editorState.displayNames, viewport.zoom, openedKey, inside, here.blocks, portLevel, props.round]);
  const { scene, display } = drawn;
  const drawnRef = useRef<Drawn>(drawn); drawnRef.current = drawn;
  const displayRef = useRef<GroupDisplay>(display);
  displayRef.current = display;
  /** 换一份图、换一份摆法，画布会画成什么样。拉着线的时候用它预先看路线。 */
  const drawing = useRef<(graph: CanvasGraph, editor: CanvasDocument['editorState']) => Drawn>(null!);
  drawing.current = (graph, editor) => draw(graph, editor, projection, viewport.zoom, { module: room.current.module, held: room.current.blocks, spare: opened });
  // 拉线时，收在卡片里的组件只有卡片上露出来的那几个口能接。
  liveProjection.current = useMemo(() => wireGeometry(scene.graph, scene.positions, scene.projection, display), [scene, display]);
  const routes = useMemo(() => routeCanvas(display.graph, display.editor, display.projection), [display]);
  /** 走向能自己调的线：画的就是方案里那一根。接在模块口上的，走向跟着模块走。 */
  const whole = useMemo(() => new Set(scene.graph === props.graph ? props.graph.edges.map(edge => edge.id) : scene.graph.edges.filter(edge => props.graph.edges.includes(edge)).map(edge => edge.id)), [scene, props.graph]);
  const rerouted = (id: string) => display.rerouted.has(id) || !whole.has(id);
  /** 不能动的口，加上模块的口里替它们收着线的那几个：换了它，等于换了里面那根。 */
  const fixed = useMemo(() => {
    if (!scene.cards.length && !scene.blocks.length) return fixedPorts;
    const ends = new Map(props.graph.edges.map(edge => [edge.id, portKey(edge.to)]));
    return new Set([...fixedPorts, ...scene.graph.edges.flatMap(edge => edge.kind === 'data' && scene.wires.get(edge.id)?.edges.some(id => fixedPorts.has(ends.get(id) ?? '')) ? [portKey(edge.to)] : [])]);
  }, [fixedPorts, scene, props.graph]);
  const fixedRef = useRef(fixed); fixedRef.current = fixed;
  /** 哪两个口能接。模块的口照模块的规矩：里外各接各的。 */
  const rules = useRef<WireRules>({
    type(endpoint, direction) { const end = boardEndpoint(endpoint), module = moduleOfCard(end.nodeId); return module ? modulePort(module, end.port)?.type : canvasPort(value.current.graph, endpoint, direction)?.type; },
    error: edge => hasModules(value.current) ? wireError(value.current, { kind: edge.kind, from: boardEndpoint(edge.from), to: boardEndpoint(edge.to) }) : canvasConnectionError(value.current.graph, edge),
  });
  /** 引导说的那根线，在这一层该亮哪两个口，还是该先进去、先出来。 */
  const hint = useMemo(() => sceneHint({ graph: props.graph, groups: modules.length ? props.editorState.groups! : [] }, props.hintWire, inside), [props.graph, props.editorState.groups, modules, props.hintWire, inside]);
  // 引导正叫学习者删的那根线。两头收在同一组里的线不画，要先展开。
  const cutEdge = hint.cut === undefined ? undefined : scene.graph.edges.find(edge => edge.id === hint.cut);

  /** 交出去、记进撤销里的那一份：视野是外面那一层的，选中的线只留方案里有的。 */
  const outerOf = (doc: CanvasDocument): CanvasDocument => {
    const live = new Set(doc.graph.edges.map(edge => edge.id)), at = room.current.module;
    if (!at && doc.editorState.selectedEdgeIds.every(id => live.has(id))) return doc;
    return { ...doc, editorState: { ...doc.editorState, ...(at ? { viewport: outerView.current } : {}), selectedEdgeIds: doc.editorState.selectedEdgeIds.filter(id => live.has(id)) } };
  };
  /** 反过来：在里面的时候，视野用里面的。 */
  const within = (doc: CanvasDocument): CanvasDocument => room.current.module ? { ...doc, editorState: { ...doc.editorState, viewport: room.current.view } } : doc;
  const holds = (doc: CanvasDocument, module: ModuleKind) => collectedModules(doc.graph, doc.editorState.groups).some(group => group.module === module);
  const setRoom = (next: Room) => {
    const now = room.current;
    if (now.module === next.module && sameView(now.view, next.view) && now.blocks === next.blocks && now.wires.join(' ') === next.wires.join(' ')) return;
    room.current = next; redraw(count => count + 1);
  };
  const emit = (next: CanvasDocument, reason: string, semantic = false, record = true, rollback = false) => {
    if (suspendedRef.current && !rollback) return;
    // Covers controlled changes, configuration transactions and old undo snapshots.
    next = { ...next, editorState: { ...next.editorState, viewport: editableViewport(next.editorState.viewport, surfaceSize) } };
    // 组件删掉了，组里也去掉；剩不到两样，这组就散了。
    const groups = next.editorState.groups, kept = groups && pruneGroups(groups, next.graph.nodes.map(node => node.id));
    if (kept && kept !== groups) next = { ...next, editorState: { ...next.editorState, groups: [...kept] } };
    const changed = semantic && (JSON.stringify(value.current.graph) !== JSON.stringify(next.graph) || value.current.budgetPolicy !== next.budgetPolicy);
    if (changed && lockedRef.current) return;
    const before = value.current, was = outerOf(before);
    let at = room.current.module, blocks = room.current.blocks;
    if (at && !holds(next, at)) { at = null; blocks = null; next = { ...next, editorState: { ...next.editorState, viewport: outerView.current } }; }
    else if (at && !nodeGesture.current) {
      // 在里面挪了、添了、删了卡，外面那张模块卡不跟着动：里面一起挪回来，视野也跟着，看着没动。撤销的时候位置照存着的，只挪视野。
      const rewinding = reason === 'undo' || reason === 'redo', still = rewinding ? null : keepCardStill(before, next, at), from = moduleOrigin(before, at), to = moduleOrigin(next, at);
      const by = still?.by ?? (from && to ? { x: to.x - from.x, y: to.y - from.y } : { x: 0, y: 0 }); if (still) next = still.value;
      if (by.x || by.y) { const { x, y, zoom } = next.editorState.viewport; next = { ...next, editorState: { ...next.editorState, viewport: { x: x - by.x * zoom, y: y - by.y * zoom, zoom } } }; }
    }
    const live = new Set(next.graph.edges.map(edge => edge.id)), wires = next.editorState.selectedEdgeIds.filter(id => !live.has(id));
    const onlyView = room.current.module !== null && at === room.current.module && next.graph === before.graph && (Object.keys(next.editorState) as (keyof CanvasDocument['editorState'])[]).every(key => key === 'viewport' || next.editorState[key] === before.editorState[key]);
    if (at === null && room.current.module === null) outerView.current = next.editorState.viewport;
    setRoom(at ? { module: at, view: next.editorState.viewport, blocks, wires } : wires.length ? { ...OUTSIDE, wires } : OUTSIDE);
    value.current = next;
    const out = outerOf(next);
    if (record) { history.current.end(was); history.current.record(was, out); }
    // 在里面挪视野是自己的事，不用存。
    if (!onlyView) props.onChange(out, { reason, semantic: changed });
  };
  useImperativeHandle(props.transactionRef, () => ({ commit(transform, change) {
    if (suspendedRef.current) throw new Error('教学打开时画布只读。');
    if (change.semantic && lockedRef.current) throw new Error('运行中配置只读。');
    const before = outerOf(value.current);
    emit(within(reconcile(before, transform(before))), change.reason, change.semantic);
  },
  add(kind) { const component = CANVAS_COMPONENTS.find(item => item.kind === kind); // 马上画出来：接着再加一个时，位置要照着刚放下的这个算。
    if (component && !suspendedRef.current) flushSync(() => add(component)); },
  connect(from, to) { if (!suspendedRef.current) commitWire({ fixed: { ...from, direction: 'output' }, moving: 'input' }, { ...to, direction: 'input' }); },
  openGroup(id, open) { openGroup(id, open); },
  groups() { return value.current.editorState.groups ?? []; },
  enterModule(module, nodeId) { if (suspendedRef.current || !holds(value.current, module)) return false; flushSync(() => show(module, nodeId ? { nodeId } : {})); return true; },
  leaveModule() { if (room.current.module) flushSync(() => show(null)); },
  currentModule: () => room.current.module,
  collectModule: nodeIds => collectAction(nodeIds),
  }));
  /** 撤销、重做。进去看过了还是看过了，头一次进去替他摆好的也还摆着，都不跟着退。 */
  const travel = (way: 'undo' | 'redo') => {
    const now = value.current, all = placed(now.graph, now.editorState.positions); let next = history.current[way](outerOf(now));
    for (const { module, nodeIds } of now.editorState.groups?.filter(group => group.module && group.opened) ?? []) {
      const before = next, { groups = [], positions } = before.editorState, had = groups.find(group => group.module === module && !group.opened);
      if (!module || !had) continue;
      const kept = had.nodeIds.filter(id => nodeIds.includes(id) && all[id]);
      next = { ...before, editorState: { ...before.editorState, groups: groups.map(group => group === had ? { ...group, opened: true } : group), positions: { ...positions, ...Object.fromEntries(kept.map(id => [id, all[id]!])) } } };
      next = keepCardStill(before, next, module).value;
    }
    emit(within(next), way, true, false);
  };
  const beginGesture = () => { const now = outerOf(value.current); history.current.end(now); history.current.begin(now); };
  const endGesture = () => history.current.end(outerOf(value.current));
  const cancelGesture = (reason: string, rollback = false) => emit(within(history.current.cancel(outerOf(value.current))), reason, false, false, rollback);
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
  /** 这根线的两头是不是都是真的卡，一张在模块里、一张不在同一层。画面上接不出来，替学习者接的时候会这样给。 */
  const crossing = ({ from, to }: Pick<CanvasEdge, 'from' | 'to'>) => { const groups = value.current.editorState.groups ?? [], card = (end: CanvasEndpoint) => moduleOfCard(boardEndpoint(end).nodeId); return !card(from) && !card(to) && moduleHolding(groups, from.nodeId) !== moduleHolding(groups, to.nodeId); };
  /** 接完以后画布变成什么样。接不了就抛出来。 */
  const joined = (edge: CanvasEdge, replacing?: string): CanvasDocument => {
    if (!crossing(edge)) return connectWire(value.current, { kind: edge.kind, from: boardEndpoint(edge.from), to: boardEndpoint(edge.to) }, { replacing, id: edge.id, fanIn });
    let next = reconcile(value.current, connectDocument(value.current, edge, replacing, { fanIn }));
    for (let move; (move = strayMove(boardOf(next), value.current.graph));) next = rehoused(next, move);
    return next;
  };
  const commitWire = (draft: ConnectionDraft, endpoint: SelectedPort) => {
    if (lockedRef.current) return;
    const { graph } = drawnRef.current.scene, edge = draftEdge(graph, draft, endpoint, draft.replacing ?? draft.edgeId ?? `edge-${crypto.randomUUID()}`, rules.current), across = crossing(edge);
    const error = across ? canvasConnectionError(value.current.graph, edge) : rules.current.error(edge);
    if (endpoint.direction !== draft.moving || error) { setInvalid(endpoint); setNotice(error === 'PORT_TYPE' ? '没连上：这两个端口类型不一样。' : '没连上：要从右边的输出拖到左边的输入。', true); return; }
    if (edge.kind === 'data' && fixedRef.current.has(portKey(edge.to))) { setInvalid(endpoint); refuse(edge.to); return; }
    const within = displayRef.current.cards.find(card => card.group.nodeIds.includes(edge.from.nodeId) && card.group.nodeIds.includes(edge.to.nodeId));
    const occupied = !(fanIn && edge.kind === 'control') && graph.edges.some(e => e.id !== edge.id && e.to.nodeId === edge.to.nodeId && e.to.port === edge.to.port);
    try {
      emit(joined(edge, draft.replacing), draft.replacing ? 'reconnect' : 'connect', true); clearWire();
      // 替他接的时候人在里面、又有一张刚收进来：露不全就重新放进画面。
      if (across && room.current.module) { refresh(); center(edge.to.nodeId, false); }
      const drawnNow = across ? drawing.current(value.current.graph, value.current.editorState).scene : null, seen = drawnNow?.graph.edges.find(item => drawnNow.wires.get(item.id)?.edges.some(id => value.current.graph.edges.some(real => real.id === id && wireEnds(real) === wireEnds(edge))));
      setLanded({ edge: wireEnds(seen ?? edge) });
      // 接在模块的口上，另一头还空着：说清差哪一头。
      const touched = across ? [] : [edge.from, edge.to].map(boardEndpoint).filter(end => moduleOfCard(end.nodeId)), half = touched.length ? openModulePorts(boardOf(value.current)).find(item => touched.some(end => end.nodeId === moduleCardId(item.module) && end.port === item.port.id)) : undefined;
      setNotice(half ? `已连接。${half.text}可以撤销。` : within ? `已连接。这根线在“${within.group.name}”里面，展开就能看到。可以撤销。` : occupied ? '已连接。这个输入原来的线换成了新线，可以撤销。' : '已连接，可以撤销。');
    } catch { setNotice('没连上：连线已经太多了（最多 512 条）。', true); }
  };
  const port = (endpoint: SelectedPort) => {
    if (lockedRef.current) return;
    if (pending) { commitWire(pending, endpoint); return; }
    if (endpoint.direction !== 'output') { setNotice('先点一个输出端口，再点一个输入端口。', true); return; }
    setPending({ fixed: endpoint, moving: 'input' }); setInvalid(null); setNotice('再点一个同类型的输入端口；按 Esc 取消。');
  };
  /** Drag to a port, or click a port, carry the wire over and click again. Both end the same way. */
  const cardAt = (point: CanvasPoint, except: string) => displayRef.current.cards.find(card => !card.group.nodeIds.includes(except) && point.x >= card.position.x && point.x <= card.position.x + card.geometry.width && point.y >= card.position.y && point.y <= card.position.y + card.geometry.height);
  const moduleAt = (point: CanvasPoint, except: string) => drawnRef.current.scene.cards.find(card => card.id !== except && point.x >= card.position.x && point.x <= card.position.x + card.geometry.width && point.y >= card.position.y && point.y <= card.position.y + card.geometry.height);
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
      const geometry = liveProjection.current, { graph, positions } = drawnRef.current.scene;
      const direct = elementPort(globalThis.document.elementFromPoint(pointer.clientX, pointer.clientY));
      const over = direct && !samePort(direct, draft.fixed) ? direct : undefined;
      const result = closestCompatiblePort(graph, positions, draft, point, value.current.editorState.viewport.zoom, over, candidate, geometry, { fixed: fixedRef.current, fanIn, rules: rules.current });
      candidate = result.target?.endpoint; rejected = Boolean(result.rejected);
      const nextSnap = candidate ?? null, nextInvalid = result.rejected ? over ?? null : null;
      setSnap(current => nextSnap && samePort(current, nextSnap) ? current : nextSnap);
      setInvalid(current => nextInvalid && samePort(current, nextInvalid) ? current : nextInvalid);
      const fixed = endpointPoint(graph, positions, draft.fixed, geometry);
      if (fixed) {
        // Preview the exact eventual transaction in memory; do not write graph/history.
        if (candidate && (!routeCache || !samePort(routeCache.endpoint, candidate) || routeCache.graph !== value.current.graph || routeCache.editor !== value.current.editorState || routeCache.projection !== geometry)) {
          const edge = draftEdge(graph, draft, candidate, draft.edgeId, rules.current);
          let next: CanvasDocument | null = null;
          try { next = joined(edge, draft.replacing); } catch { /* 线太多了：松手的时候再说，先不画。 */ }
          const shown = next && drawing.current(next.graph, next.editorState), id = shown?.scene.graph.edges.find(item => wireEnds(item) === wireEnds(edge))?.id;
          routeCache = { endpoint: candidate, graph: value.current.graph, editor: value.current.editorState, projection: geometry, curve: shown && id !== undefined ? routeCanvas(shown.display.graph, shown.display.editor, shown.display.projection).edges.get(id)?.curve : undefined };
        }
        const curve = candidate && routeCache?.curve;
        const first = !aim.current;
        aim.current = { fixed, tip: result.target?.point ?? point, snapped: candidate && curve ? { key: JSON.stringify(candidate), curve } : null, invalid: rejected };
        if (first) setPulling({ id: ++pullId.current, moving: draft.moving, control: rules.current.type(draft.fixed, draft.fixed.direction) === 'control' });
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
      else if (moduleAt(screenPoint({ x: pointer.clientX, y: pointer.clientY }), draft.fixed.nodeId)) setNotice('没有接上：线要接到模块的口上。里面的组件，双击进去再接。', true);
      else setNotice(draft.replacing ? '已取消，原来的线还在。' : '没有接上，线收回来了。');
    }, { capture: true, signal: controller.signal });
    window.addEventListener('pointercancel', pointer => { if (pointer.pointerId === pointerId) { clearWire(true); setNotice('已取消，原来的线还在。'); } }, { capture: true, signal: controller.signal });
  };
  const reconnect = (event: ReactPointerEvent | null, id: string, moving: SelectedPort['direction']) => {
    const edge = drawnRef.current.scene.graph.edges.find(e => e.id === id);
    if (!edge || lockedRef.current) return;
    // 没有口可走的线：在模块上的那一头能改接到模块的口上，外面那一头不动。
    if (isStrayPort((moving === 'input' ? edge.from : edge.to).port)) { selectWire(id); setNotice('这根线接在模块里面的组件上，模块没有口给它走。按 Delete 删掉，再从模块的口接。', true); return; }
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
  const sizeFor = (component: TeachingComponent, zoom = viewport.zoom) => nodeGeometry(component.ports.filter(p => (showControls || p.type !== 'control') && portTaught(component.kind, p, portLevel)), component.title, zoom, component.kind);
  /** 关卡说好了放哪。那里已经有东西就不硬放；说了 makeRoom 的，让右边的先挪开。moved 是跟着挪的组件。 */
  interface Spot { point: CanvasPoint; moved: CanvasDocument['editorState']['positions']; shift: number }
  /** 这张卡在现在这一层画成哪一块：收在模块里的，外面看是模块卡；收在组里的，看那张卡片。这一层看不到的是 undefined。 */
  const shownAs = (id: string): string | undefined => {
    const { scene, display } = drawnRef.current;
    return display.cardOf.get(id) ?? (scene.graph.nodes.some(node => node.id === id) ? id : scene.cards.find(card => card.group.nodeIds.includes(id))?.id);
  };
  /** 画面上的一张卡片：收起的组，或者模块卡。 */
  const cardOn = (id: string) => displayRef.current.cards.find(card => card.id === id) ?? drawnRef.current.scene.cards.find(card => card.id === id);
  /** 反过来：画面上的一块，是方案里的哪几样。模块卡、收着的组是里面那几样；输入块、输出块不在方案里，一样都没有。 */
  const membersOf = (id: string): readonly string[] => {
    const { scene } = drawnRef.current;
    return cardOn(id)?.group.nodeIds ?? (scene.blocks.some(block => block.id === id) ? [] : [id]);
  };
  /** 一张卡下面挂着“收进‘X’”按钮的，按钮也算它占的地方。 */
  const withButton = <B extends { id: string; height: number }>(box: B, zoom: number): B => joins.has(box.id) ? { ...box, height: box.height + cardSkirt(0, zoom, true).bottom } : box;
  /** skirt 是新的这张上下还要占多少；on 是照哪一份画面放，缩小以后卡会变高。不写就照现在的。 */
  const plannedPosition = (kind: string, size: { width: number; height: number }, skirt = NO_SKIRT, on: { readonly display: GroupDisplay; readonly zoom: number } = { display: displayRef.current, zoom: viewport.zoom }): Spot | undefined => {
    const planned = props.placements?.[kind], { graph, editorState: { positions, viewport: view } } = value.current;
    if (!planned) return undefined;
    // 收着的模块、收着的组按那张卡片算地方，不按里面看不见的几样算。在模块里面，输入块、输出块自己会让开，不用躲。
    const { scene: shown } = drawnRef.current, drawn = session || shown.cards.length || shown.inside ? on.display : null, bounds = drawn ? canvasBounds(drawn.graph, drawn.editor.positions, drawn.projection).filter(b => !shown.blocks.some(block => block.id === b.id)).map(b => withButton(b, on.zoom)) : canvasBounds(graph, positions, projection);
    const free = (p: CanvasPoint) => bounds.every(b => p.x + size.width + skirt.side + 16 <= b.x || p.x - skirt.side >= b.x + b.width + 16 || p.y + size.height + skirt.bottom + 16 <= b.y || p.y - skirt.top >= b.y + b.height + 16);
    const still = (point: CanvasPoint): Spot => ({ point, moved: {}, shift: 0 });
    const at = (plan: CanvasPlacement): Spot | undefined => {
      if (plan === 'center') { const point = { x: (surfaceSize.width / 2 - view.x) / view.zoom - size.width / 2, y: (surfaceSize.height * .4 - view.y) / view.zoom - size.height / 2 }; return surfaceSize.width > 0 && free(point) ? still(point) : undefined; }
      const beside = graph.nodes.filter(node => node.kind === plan.beside).map(node => drawn ? shownAs(node.id) : node.id), anchor = bounds.find(b => b.id === beside.find(id => bounds.some(item => item.id === id)));
      if (!anchor) return undefined;
      const point = plan.side === 'left' ? { x: anchor.x - size.width - FLOW_GAP, y: anchor.y } : plan.side === 'right' ? { x: anchor.x + anchor.width + FLOW_GAP, y: anchor.y } : { x: anchor.x, y: plan.side === 'above' ? anchor.y - size.height - Math.max(48, skirt.bottom + 16) : anchor.y + anchor.height + Math.max(48, skirt.top + 16) };
      return free(point) ? still(point) : plan.side === 'left' && plan.makeRoom ? roomOnLeft(bounds, anchor, size) : undefined;
    };
    for (const plan of (Array.isArray(planned) ? planned : [planned]) as readonly CanvasPlacement[]) { const spot = at(plan); if (spot) return spot; }
    return undefined;
  };
  /** 把这几张卡都放进看得见的地方，居中，不放大过 maxZoom。缩到最小还放不下，就从最左边露起。 */
  const fitAll = (boxes: readonly Box[], maxZoom: number) => {
    if (!surfaceSize.width || !boxes.length) return value.current.editorState.viewport;
    const left = Math.min(...boxes.map(b => b.x)), top = Math.min(...boxes.map(b => b.y)), width = Math.max(...boxes.map(b => b.x + b.width)) - left, height = Math.max(...boxes.map(b => b.y + b.height)) - top;
    // 在模块里面，左上角那一行底下才摆。
    const head = room.current.module ? headroom(room.current.module) : FIT_SIDE, across = surfaceSize.width - 2 * FIT_SIDE, down = Math.max(1, surfaceSize.height - FIT_INSET.bottom - head - FIT_SIDE), zoom = Math.max(CANVAS_ZOOM.min, Math.min(maxZoom, across / width, down / height));
    return { x: FIT_SIDE + Math.max(0, (across - width * zoom) / 2) - left * zoom, y: head + Math.max(0, (down - height * zoom) / 2) - top * zoom, zoom };
  };
  /** 画布上的卡片、展开的组和线各占多大一块。线会绕到卡片外面，也要看得见；组的标签在框的上面。 */
  const sceneBoxes = (scene: typeof routes, frames: readonly GroupFrame[]): Box[] => [...scene.bounds, ...frames.map(({ x, y, width, height }) => ({ x, y: y - FRAME_TAB, width, height: height + FRAME_TAB })), ...[...scene.edges.values()].map(({ points }) => { const xs = points.map(p => p.x), ys = points.map(p => p.y), x = Math.min(...xs), y = Math.min(...ys); return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }; })];
  /** 放完以后有一角在外面，就缩小到全都看得见。本来就看得见的不动。 */
  /**
   * 会话关二十来张卡，要缩到六七成才放得下，那时端口的行距会变大，卡会变高。照缩到的那个大小重新量，量到不用再缩为止。收了模块的也一样。
   * 前四关没收模块时不用：没缩到那么小。
   */
  const fitAt = (boxesAt: (zoom: number) => readonly Box[], maxZoom: number) => {
    let view = fitAll(boxesAt(maxZoom), maxZoom);
    for (let i = 0; (session || hasModules(value.current)) && i < 6; i++) { const next = fitAll(boxesAt(view.zoom), view.zoom); if (next.zoom > view.zoom - 0.002) return next; view = next; }
    return view;
  };
  /** 缩到这么大的时候，这份摆法画出来是什么样。 */
  const sceneOf = ({ graph, editorState: editor }: Pick<CanvasDocument, 'graph' | 'editorState'>, zoom: number, spare: readonly OpenedEnd[] = []): Drawn => { const rescale = Boolean(session) || hasModules({ editorState: editor }); return draw(graph, editor, rescale ? projectNodes(graph, editor.displayNames, showControls, zoom, portLevel) : projection, rescale ? zoom : viewport.zoom, { module: room.current.module, spare: [...opened, ...spare] }); };
  const sceneAt = (positions: CanvasDocument['editorState']['positions'], zoom: number, spare: readonly OpenedEnd[] = []) => sceneOf({ graph: value.current.graph, editorState: { ...value.current.editorState, positions } }, zoom, spare).display;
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
    const view = current.editorState.viewport;
    // 收了模块的，只躲这一层画出来的几块。在模块里面，输入块、输出块自己会让开。
    const at = room.current.module, { scene: shown } = drawnRef.current, layered = hasModules(current), around = layered ? { ...shown.graph, nodes: shown.graph.nodes.filter(item => !shown.blocks.some(block => block.id === item.id)) } : current.graph;
    // 收着模块时放在外面的，上面有小工具条，下面多半还挂着“收进‘X’”，都要空出来。
    const outside = layered && !at && !position, button = outside && fitsModule({ ...boardOf(current), graph: { ...current.graph, nodes: [...current.graph.nodes, node] } }, id);
    /** 照画面缩到这么大的样子，放一遍。 */
    const placeAt = (zoom: number) => {
      const size = sizeFor(component, zoom), skirt = outside ? cardSkirt(size.width, zoom, button) : NO_SKIRT, seen = outside ? sceneOf(current, zoom) : drawnRef.current;
      const whole = { width: size.width + 2 * skirt.side, height: size.height + skirt.top + skirt.bottom }, inset = (point: CanvasPoint): CanvasPoint => ({ x: point.x + skirt.side, y: point.y + skirt.top });
      const shapes = !layered ? projection : !outside ? seen.scene.projection : new Map([...seen.scene.projection].map(([key, shape]) => [key, withButton({ ...shape, id: key }, zoom)]));
      const planned = position ? undefined : plannedPosition(component.kind, size, skirt, { display: seen.display, zoom });
      const placed = position ?? planned?.point ?? inset(availablePosition(around, layered ? seen.scene.positions : current.editorState.positions, component, origin, shapes, { ...size, ...whole }, (surfaceSize.width - 70) / view.zoom));
      // 要腾地方，就让右边的先挪开；两头都跟着挪的线，学习者放的控制点也一起挪。
      const { positions, edgeCurves } = planned?.shift ? shifted(current.graph, current.editorState, new Map(Object.keys(planned.moved).flatMap(membersOf).map(moved => [moved, { x: planned.shift, y: 0 }]))) : current.editorState;
      const below = surfaceSize.height > 0 && (placed.y + size.height) * view.zoom + view.y > surfaceSize.height - 10;
      const bare = addIndependentNode(current, node, 'new', limits), put = { ...bare, editorState: { ...current.editorState, positions: { ...positions, [id]: placed }, edgeCurves, selectedNodeIds: [id], selectedEdgeIds: [] } }, next = at ? putInside(put, at, id) : put;
      const boxes = () => [...boxesOf(sceneOf(next, zoom).display), ...(outside ? [{ x: placed.x - skirt.side, y: placed.y - skirt.top, ...whole }] : [])];
      const nextView = layered && (planned || at) ? zoom < view.zoom ? fitAll(boxes(), zoom) : showAll(boxes(), view) : planned ? showAll([...canvasBounds(current.graph, positions, projection), { ...planned.point, ...size }], view) : !position && below ? { ...view, x: (surfaceSize.width - size.width * view.zoom) / 2 - placed.x * view.zoom, y: (surfaceSize.height - size.height * view.zoom) / 2 - placed.y * view.zoom } : view;
      return { next, nextView, planned };
    };
    // 放下以后画面缩小了，工具条和按钮就显得更大：照缩到的大小再放一遍，放到不用再缩为止。
    let done = placeAt(view.zoom);
    for (let i = 0, zoom = view.zoom; outside && i < 4 && done.nextView.zoom < zoom - 0.002; i++) { zoom = done.nextView.zoom; done = placeAt(zoom); }
    const { next, nextView, planned } = done;
    emit({ ...next, editorState: { ...next.editorState, viewport: nextView } }, 'add', true); setLanded({ node: id });
    if (planned?.shift) setNotice('左边放不下，右边的组件往右让了让。可以撤销。');
  };
  const duplicate = (nodeId: string) => {
    if (lockedRef.current || value.current.graph.nodes.length >= 128) return;
    const current = value.current, source = current.graph.nodes.find(node => node.id === nodeId);
    if (!source) return;
    const quantity = teachingQuantity(current.graph, source.kind, limits);
    if (!quantity.canAdd) { setNotice(quantity.reason, true); return; }
    const id = `${source.kind.replaceAll('.', '-')}-${crypto.randomUUID().slice(0, 8)}`, pos = current.editorState.positions[source.id] ?? { x: 0, y: 0 };
    const at = room.current.module, whole = { ...addIndependentNode(current, { ...structuredClone(source), id }, 'copy', limits), editorState: { ...current.editorState, positions: { ...current.editorState.positions, [id]: { x: pos.x + 60, y: pos.y + 60 } }, selectedNodeIds: [id], selectedEdgeIds: [] } };
    emit(at ? putInside(whole, at, id) : whole, 'duplicate', true); setLanded({ node: id });
  };
  // 只是打开看过详情的那个组件。它还选着，但不是为了合组选的：按住 Shift 点第一样时先把它放掉。
  const viewed = useRef<string | null>(null);
  /** Without a tab the owner decides: an open panel keeps its tab, a closed one opens on configuration. */
  const inspectNode = (id: string, initialTab?: ComponentDetailsTab) => { if (suspendedRef.current) return; viewed.current = id; if (props.onInspectNode) props.onInspectNode(id, initialTab); else setInspect(id); };
  /** 刚点的是输入块、输出块。它们不能选中，按 Delete 时说一声。 */
  const onBlock = useRef(false);
  const remove = (ids = value.current.editorState.selectedNodeIds, edgeIds = value.current.editorState.selectedEdgeIds) => {
    if (lockedRef.current) return;
    if (!ids.length && !edgeIds.length) { if (onBlock.current) setNotice('输入块和输出块是固定的，删不掉。', true); return; }
    // 带来的卡、它们收数据的线都留着。模块卡不能整个删：收模块是教学的必须项，要删哪张进到里面删。一起选中的别的照删。
    const { scene: shown } = drawnRef.current, held = shown.cards.filter(card => card.group.nodeIds.every(id => ids.includes(id)));
    if (held.length && !ids.some(id => !held.some(card => card.group.nodeIds.includes(id))) && !edgeIds.length) { const { name, nodeIds } = held[0]!.group; setNotice(nodeIds.some(id => session?.brought.includes(id)) ? `“${name}”里有${session!.from}搭好的，不能整个删。双击进去，可以删您自己放的。` : `“${name}”是模块，不能整个删。双击进去，可以删里面的。`, true); return; }
    ids = ids.filter(id => !held.some(card => card.group.nodeIds.includes(id)));
    const kept = ids.filter(id => session?.brought.includes(id)), wires = shown.graph.edges.filter(edge => edgeIds.includes(edge.id) && edge.kind === 'data' && fixedRef.current.has(portKey(edge.to)));
    if (kept.length || wires.length) {
      ids = ids.filter(id => !kept.includes(id)); edgeIds = edgeIds.filter(id => !wires.some(edge => edge.id === id));
      if (!ids.length && !edgeIds.length) { setNotice(kept.length ? `这是${session!.from}搭好的，这一关不用删。` : `这根是${session!.from}接好的，这一关不用动。`, true); return; }
    }
    const at = room.current.module;
    emit(removeFromCanvas(value.current, ids, edgeIds), 'delete', true); if (inspect && ids.includes(inspect)) setInspect(null);
    setNotice(at && !room.current.module ? `“${MODULES[at].name}”里一张都没有了，已经回到上一层。可以撤销。` : ids.length ? '已删除，连在上面的线也一起删了。可以撤销。' : '已删除这根线。可以撤销。');
  };
  // 合组（细案第五节）：都只改编辑状态里的 groups，不碰方案，运行中也能做。
  const [naming, setNaming] = useState<{ groupId?: string; nodeIds: readonly string[]; name: string } | null>(null);
  const groupsNow = () => value.current.editorState.groups ?? [];
  const groupName = (id: string) => groupsNow().find(group => group.id === id)?.name ?? DEFAULT_GROUP_NAME;
  type EditorState = CanvasDocument['editorState'];
  /** 展开时让开的组件，收起时放回来：展开看一眼再收起，画布和原来一样。nodes 和 after 用来看中间有没有自己动过。 */
  const madeRoom = useRef(new Map<string, { shifts: Shifts; nodes: string; after: EditorState['positions']; view: { before: EditorState['viewport']; after: EditorState['viewport'] } }>());
  const nodeList = () => value.current.graph.nodes.map(node => node.id).join(' ');
  /** 摆位置用的画面：模块卡也当一张卡片，它一挪，里面几样跟着挪。 */
  const displayOf = (editor: EditorState) => { const { scene, display } = drawing.current(value.current.graph, editor); return withModuleCards(display, scene.cards); };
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
    // 模块不在原地展开：打开是进到里面，收起是回到上一层。
    const module = groupsNow().find(group => group.id === id)?.module;
    if (module) { if (open) show(module); else if (room.current.module === module) show(null); return; }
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
    const { expanded } = expandFor(groupsNow().filter(group => !group.module), nodeIds);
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
  const renameGroupAction = (id: string) => {
    if (suspendedRef.current) return;
    if (groupsNow().some(group => group.id === id && group.module)) { setNotice(`“${groupName(id)}”是模块，名字是固定的，不能改。`, true); return; }
    setNaming({ groupId: id, nodeIds: [], name: groupName(id) });
  };
  const ungroupAction = (id: string) => { if (suspendedRef.current) return; const name = groupName(id); layout(reveal([id], (groups, item) => ungroup(groups, item)).editor, 'ungroup', true); setNotice(`已拆开“${name}”，组件和线都没变。可以撤销。`); };
  /** 模块卡、拿到外面的卡刚画出来，压着别的卡没有：压着就挪到最近的空地方。模块里面几样跟着一起挪。 */
  const settled = (value: CanvasDocument, id: string): CanvasDocument => {
    const { display } = draw(value.graph, value.editorState, projection, viewport.zoom, { module: null, spare: opened }), module = moduleOfCard(id), bounds = canvasBounds(display.graph, display.editor.positions, display.projection), own = bounds.find(b => b.id === id), others = bounds.filter(b => b.id !== id);
    if (!own) return value;
    const free = (p: CanvasPoint) => others.every(b => p.x + own.width + 24 <= b.x || p.x >= b.x + b.width + 24 || p.y + own.height + 24 <= b.y || p.y >= b.y + b.height + 24);
    if (free(own)) return value;
    const xs = [own.x, ...others.flatMap(b => [b.x + b.width + FLOW_GAP, b.x - own.width - FLOW_GAP])], ys = [own.y, ...others.flatMap(b => [b.y + b.height + 40, b.y - own.height - 40])], far = (p: CanvasPoint) => Math.hypot(p.x - own.x, p.y - own.y);
    const to = xs.flatMap(x => ys.map(y => ({ x, y }))).filter(free).sort((a, b) => far(a) - far(b))[0];
    return !to ? value : module ? shiftInside(value, module, { x: to.x - own.x, y: to.y - own.y }) : { ...value, editorState: { ...value.editorState, positions: { ...value.editorState.positions, [id]: to } } };
  };
  /** 收成模块以后，外面的卡有没有露不全的：一张都没有，画面不动；有，就缩到全都露出来。照收好以后的样子量，和这一下一起撤销。 */
  const cardsShown = (doc: CanvasDocument): CanvasDocument => {
    const { viewport: now } = doc.editorState, seen = (zoom: number) => sceneOf(doc, zoom).display, scene = seen(now.zoom), cards = canvasBounds(scene.graph, scene.editor.positions, scene.projection);
    const whole = ({ x, y, width, height }: Box) => x * now.zoom + now.x >= 0 && y * now.zoom + now.y >= 0 && (x + width) * now.zoom + now.x <= surfaceSize.width && (y + height) * now.zoom + now.y <= surfaceSize.height - FIT_INSET.bottom;
    if (!surfaceSize.width || cards.every(whole)) return doc;
    // 量两遍：缩得小，端口的行距变大，卡会变高。
    const measure = (zoom: number) => boxesOf(seen(zoom)), view = fitAt(measure, fitAt(measure, now.zoom).zoom);
    if (!viewTouched.current) autoView.current = view;
    return { ...doc, editorState: { ...doc.editorState, viewport: view } };
  };
  /** 收成模块：认得出是哪一个，就变成带颜色的模块卡；认不出，说清差哪张、多了哪张，画布不变。只改画面，运行中也能做。 */
  const collectAction = (nodeIds: readonly string[]): Recognised => {
    if (suspendedRef.current) return { ok: false, text: '教学打开时画布只读。', missing: [], extra: [] };
    if (room.current.module) show(null);
    const { value: next, result } = collect(value.current, nodeIds);
    if (!result.ok) { setNotice(result.text, true); return result; }
    const { name } = MODULES[result.module], size = next.editorState.groups!.find(group => group.module === result.module)!.nodeIds.length;
    emit(cardsShown(settled({ ...next, editorState: { ...next.editorState, selectedNodeIds: [], selectedEdgeIds: [] } }, moduleCardId(result.module))), 'group'); setLanded({ node: moduleCardId(result.module) });
    setNotice(`已收成“${name}”，里面有 ${size} 样。双击可以进去看，运行结果都一样。可以撤销。`);
    return result;
  };
  /** 摆到用它的那样左边，组里右边的往右让。还没人用它：收东西的摆在最右边，线从左往右接；只给东西的摆在最底下。inside 是已经在里面的几样。 */
  const besideUser = (graph: CanvasGraph, id: string, inside: readonly string[], positions: EditorState['positions']): EditorState['positions'] => {
    const bounds = canvasBounds(graph, positions, projection).filter(box => inside.includes(box.id)), anchor = bounds.find(box => graph.edges.some(edge => edge.from.nodeId === id && edge.to.nodeId === box.id)), giver = bounds.find(box => graph.edges.some(edge => edge.to.nodeId === id && edge.from.nodeId === box.id)), takes = projection.get(id)!.ports.some(port => port.direction === 'input');
    if (!anchor && bounds.length && takes) return { ...positions, [id]: { x: Math.max(...bounds.map(box => box.x + box.width)) + FLOW_GAP, y: giver?.y ?? Math.min(...bounds.map(box => box.y)) } };
    if (!anchor) return { ...positions, [id]: { x: Math.min(...bounds.map(box => box.x)), y: Math.max(...bounds.map(box => box.y + box.height)) + 48 } };
    const { point, moved } = roomOnLeft(bounds, anchor, projection.get(id)!);
    return { ...positions, ...moved, [id]: point };
  };
  /** 把一张卡换到该在的一层：收进这个模块，或者拿到外面（null）。收进去的挨着和它接在一起的那样，拿出来的找个空地方；几张模块卡都不动。 */
  const rehoused = (before: CanvasDocument, move: CardMove): CanvasDocument => {
    const { graph, editorState } = before, { nodeId, module } = move, was = moduleHolding(editorState.groups ?? [], nodeId), inside = editorState.groups?.find(group => group.module && group.module === module)?.nodeIds ?? [];
    let next: CanvasDocument = { ...before, editorState: { ...editorState, groups: moveToLayer(boardOf(before), move), ...(module ? { positions: besideUser(graph, nodeId, inside, placed(graph, editorState.positions)) } : {}) } };
    if (!module) next = settled(next, nodeId);
    for (const card of [was, module]) if (card && holds(next, card)) next = keepCardStill(before, next, card).value;
    return next;
  };
  /** 引导正叫他挪的那张，该挪到哪一层。 */
  const askedMove = (nodeId: string): ModuleKind | null | undefined => hint.move?.nodeId === nodeId ? hint.move.module : spots.get(nodeId)?.move;
  /** 这张卡能换到哪一层：在外面、认得出是哪个模块的一样，或者引导正叫他挪。不用换是 undefined。 */
  const moveOf = (nodeId: string): ModuleKind | null | undefined => {
    const { graph, editorState: { groups = [], displayNames } } = value.current, asked = askedMove(nodeId);
    if (asked !== undefined || moduleHolding(groups, nodeId)) return asked;
    const found = recognise(graph, [nodeId], { names: displayNames, groups });
    return found.ok && holds(value.current, found.module) ? found.module : undefined;
  };
  /** 收进这一组、这个模块，或者拿到外面：外面的卡片都还在原来的地方，新的这样摆到用它的那样旁边。组开着的，就留在它现在的地方。 */
  const joinGroupAction = (nodeId: string) => {
    if (suspendedRef.current) return;
    const before = value.current, { graph, editorState } = before, module = moveOf(nodeId);
    if (module !== undefined) {
      const next = rehoused(before, { nodeId, module });
      emit({ ...next, editorState: { ...next.editorState, selectedNodeIds: [], selectedEdgeIds: [] } }, 'group');
      setNotice(module ? `已收进“${MODULES[module].name}”。双击它进去，就能看到，也在里面接线。可以撤销。` : `“${titleOf(nodeId)}”已经拿到外面了。可以撤销。`);
      return;
    }
    const joined = joinable(groupsNow().filter(group => !group.module), nodeId, canvasLinks(graph), dataOnlyIds(graph));
    if (!joined) return;
    let positions = placed(graph, editorState.positions), inside = [...joined.group.nodeIds];
    // 离“消息组装”近的先放：清单、长期记忆一起收时，前后和线的先后一样。
    if (joined.group.collapsed) for (const left = [...joined.nodeIds]; left.length;) {
      const id = left.splice(Math.max(0, left.findIndex(item => graph.edges.some(edge => edge.from.nodeId === item && inside.includes(edge.to.nodeId)))), 1)[0]!;
      positions = besideUser(graph, id, inside, positions); inside = [...inside, id];
    }
    layout({ groups: joinGroup(groupsNow(), joined.group.id, joined.nodeIds), positions, selectedNodeIds: [], selectedEdgeIds: [] }, 'group', true);
    setNotice(`已收进“${joined.group.name}”。双击那一组可以展开看，结果都一样。`);
  };
  /** 卡片挪了多少，里面每样就挪多少。id 是画面上那张卡片的编号，模块卡也一样；positions 是挪到一半的位置，按卡片现在画在哪算。 */
  const moveCard = (id: string, to: CanvasPoint, positions: CanvasDocument['editorState']['positions']) => {
    const card = cardOn(id);
    if (!card) return positions;
    const all = placed(value.current.graph, positions), dx = to.x - card.position.x, dy = to.y - card.position.y;
    return { ...positions, ...Object.fromEntries(card.group.nodeIds.map(id => [id, { x: all[id]!.x + dx, y: all[id]!.y + dy }])) };
  };
  // 引导这一步要碰的端口（细案第五节）：没收在组里的、卡片上露着的，都在画面上接，组不展开。
  // 只有卡片上没露出来、非展开不可的，才替学习者展开；这一步做完，过一会儿再替他收回去。
  const hintKey = props.hintWire ? JSON.stringify(props.hintWire) : '';
  const edgesKey = useMemo(() => JSON.stringify(props.graph.edges.map(edge => [edge.from, edge.to])), [props.graph.edges]);
  /** 要先展开老办法合的组才碰得到的那几样。模块不在里面：模块是进去，不展开。 */
  const buriedNodes = (): string[] => {
    const groups = groupsNow().filter(group => !group.module), { scene: { graph } } = drawnRef.current;
    if (!props.hintWire || !groups.length) return [];
    if (props.hintWire.cut) return cutEdge && groupOf(groups, cutEdge.from.nodeId)?.nodeIds.includes(cutEdge.to.nodeId) ? [cutEdge.from.nodeId] : [];
    const links = canvasLinks(graph);
    const onCard = ({ nodeId, port }: CanvasEndpoint, side: 'inputs' | 'outputs') => { const group = groupOf(groups, nodeId); return !group || opened.some(item => item.nodeId === nodeId && item.port === port && (item.direction === 'output') === (side === 'outputs')) || boundaryPorts(group, links)[side].some(item => item.nodeId === nodeId && item.port === port); };
    return (['outputs', 'inputs'] as const).flatMap(side => hint[side].some(end => onCard(end, side)) ? [] : hint[side].map(end => end.nodeId));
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
    if (suspendedRef.current || !value.current.graph.edges.some(edge => edge.id === id)) return undefined;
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
    curveGesture.current?.abort(); beginGesture();
    const controller = new AbortController(); curveGesture.current = controller;
    const origin = { x: event.clientX, y: event.clientY }; let moved = false;
    // 只点一下不加控制点：那一下是在换选旁边的线。
    const move = (pointer: PointerEvent) => { if (pointer.pointerId === event.pointerId) { pointer.preventDefault(); if (!moved && Math.hypot(pointer.clientX - origin.x, pointer.clientY - origin.y) < 3) return; moved = true; if (index < 0) { const inserted = changeCurve(id, index, seed, false); if (inserted === undefined) { history.current.cancel(outerOf(value.current)); controller.abort(); curveGesture.current = null; return; } index = inserted; } changeCurve(id, index, screenPoint({ x: pointer.clientX, y: pointer.clientY }), false); } };
    const end = (pointer: PointerEvent) => {
      if (pointer.pointerId !== event.pointerId) return;
      if (pointer.type === 'pointerup') { move(pointer); endGesture(); } else cancelGesture('curve-cancel');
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
  /** 挪到一半不挪了：卡放回原处，看着的地方也回去，输入块、输出块重新跟着卡。 */
  const dropMove = (from: CanvasDocument) => {
    if (room.current.module) setRoom({ ...room.current, view: from.editorState.viewport, blocks: null });
    cancelGesture('move-cancel', true);
  };
  const cancelAll = () => {
    // Losing window focus also lands here; only an interrupted gesture is worth a visible notice.
    const interrupted = Boolean(pending || wireGesture.current || curveGesture.current || shelfGesture.current || (nodeGesture.current && !nodeGesture.current.cancelled));
    clearWire(true); stopPan(); suppressShelfClick.current = true; clearShelf();
    if (curveGesture.current) { curveGesture.current.abort(); curveGesture.current = null; cancelGesture('curve-cancel', true); }
    if (nodeGesture.current && !nodeGesture.current.cancelled) { nodeGesture.current.cancelled = true; nodeGesture.current.controller.abort(); dropMove(nodeGesture.current.from); }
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
  /** 在模块里面接好了里面这一段、外面还没接的：线是接着的，不算没用上。 */
  const halfWired = useMemo(() => new Set(scene.graph.edges.flatMap(edge => scene.wires.get(edge.id)?.edges.length === 0 ? [edge.from.nodeId, edge.to.nodeId] : [])), [scene]);
  // 按内容记住：页面每次重画都给一串新的，内容没变就不重算。
  const spotKey = JSON.stringify(([] as CanvasSpot[]).concat(props.spotlight ?? []));
  const spots = useMemo(() => new Map((JSON.parse(spotKey) as CanvasSpot[]).map(spot => [spot.nodeId, spot])), [spotKey]);
  // “本轮新增上下文”和“更新本轮上下文”之间没有线。选中一张，另一张亮边；更新的那一下，本轮新增上下文跟着闪。
  const roundPartners = useMemo(() => {
    const chosen = new Set(props.graph.nodes.filter(node => props.editorState.selectedNodeIds.includes(node.id)).map(node => node.kind));
    return new Set(props.graph.nodes.filter(node => node.kind === 'round.context' && chosen.has('round.append') || node.kind === 'round.append' && chosen.has('round.context')).map(node => node.id));
  }, [props.graph.nodes, props.editorState.selectedNodeIds]);
  const roundUpdating = props.graph.nodes.some(node => node.kind === 'round.append' && ['running', 'receiving'].includes(runtime?.nodes[node.id]?.state ?? '')), roundCount = runtime?.roundCount ?? 0;
  // 卡片下面的按钮：认得出是哪个模块的，给“收进‘X’”；引导叫他挪的也给。会话关里新拿的一样插进了一组中间，线也接好了，给“收进这一组”。
  const joins = useMemo(() => {
    const groups = props.editorState.groups ?? [], links = canvasLinks(props.graph), dataOnly = dataOnlyIds(props.graph);
    const plain = groups.filter(group => !group.module);
    const intoModule = new Map(viewOnly || !modules.length ? [] : props.graph.nodes.flatMap(node => { const module = moveOf(node.id), text = module ? `收进“${MODULES[module].name}”` : '拿到外面'; return module === undefined ? [] : [[node.id, { text, name: `把“${titleOf(node.id)}”${text}`, asked: askedMove(node.id) !== undefined }] as const]; }));
    return new Map<string, NonNullable<TeachingNode['data']['join']>>([...intoModule, ...(session && !viewOnly && plain.length ? props.graph.nodes.flatMap(node => { const joined = intoModule.has(node.id) ? null : joinable(plain, node.id, links, dataOnly), y = (id: string) => props.editorState.positions[id]?.y ?? 0;
      // 连着的几样点一次一起收：按钮只挂在最下面那张底下，不压着别的卡。
      return joined && [...joined.nodeIds].sort((a, b) => y(b) - y(a) || (a < b ? -1 : 1))[0] === node.id ? [[node.id, { text: '收进这一组', name: `把“${titleOf(node.id)}”收进“${joined.group.name}”`, asked: false }] as const] : []; }) : [])]);
  }, [props.graph, props.editorState.groups, props.editorState.positions, props.editorState.displayNames, Boolean(session), viewOnly, modules, inside, hint, spots]);
  /** 引导这一步要接的口，落在画面上这一块的哪几个上。 */
  const hintsAt = (id: string) => [...hint.outputs.flatMap(end => end.nodeId === id ? [`output:${end.port}`] : []), ...hint.inputs.flatMap(end => end.nodeId === id ? [`input:${end.port}`] : [])];
  const teachingNodes: TeachingNode[] = useMemo(() => props.graph.nodes.flatMap((n, index) => display.hidden.has(n.id) || !scene.projection.has(n.id) ? [] : [((): TeachingNode => {
    const geometry = projection.get(n.id)!;
    const latest = nodeObservations(fallbackObservation, n.id).at(-1);
    // 只有挡住运行的问题才标在组件上，提醒不标（experience-interview.md 第四节第 9 条）。运行时在它身上出的错，把它标成“执行失败”（第 14 条）。
    const issues = (props.diagnostics ?? []).filter(d => d.nodeId === n.id && d.severity === 'error');
    const state = issues.some(d => d.source !== 'configuration' && d.source !== 'solution') ? 'failed' : runtime?.nodes[n.id]?.state ?? (latest?.outputs != null ? 'completed' : 'idle');
    const data = { compact, geometry, layer, kind: n.kind, title: props.editorState.displayNames[n.id] || componentTitle(n.kind), errors: issues.map(d => d.message), entry: n.id === roles.start, unused: roles.unused.has(n.id) && !halfWired.has(n.id), dataOnly: isDataOnlyKind(n.kind), state, note: props.kindNotes?.[n.kind] ?? (n.kind === 'system.prompt' && !String(n.config.text ?? '').trim() ? '还没写规则，双击填写' : undefined), hints: hintsAt(n.id), spot: spots.get(n.id)?.label, join: joins.get(n.id), ...(n.kind === 'round.context' ? { count: roundCount, updating: roundUpdating } : {}) };
    const signature = JSON.stringify(data), previous = visualCache.current.get(n.id);
    const stableData = previous?.signature === signature ? previous.data : data;
    visualCache.current.set(n.id, { signature, data: stableData });
    return { id: n.id, type: 'teaching', ...(measured.current.has(n.id) ? { measured: measured.current.get(n.id)! } : {}), className: [n.id === props.inspectedNodeId && 'inspected', n.id === landed.node && 'landed', roundPartners.has(n.id) && 'partner', (spots.has(n.id) || joins.get(n.id)?.asked) && 'spotlight'].filter(Boolean).join(' '), style: { width: geometry.width, height: geometry.height }, position: props.editorState.positions[n.id] ?? { x: 40 + index * 280, y: 40 }, selected: props.editorState.selectedNodeIds.includes(n.id), dragHandle: '.canvas-drag', data: stableData };
  })()]), [props.graph, props.editorState, fallbackObservation, runtime?.nodes, props.diagnostics, compact, projection, layer, props.inspectedNodeId, landed.node, hint, props.kindNotes, roles, halfWired, scene, display.hidden, spots, joins, roundPartners, roundUpdating, roundCount]);
  const spotCard = (card: GroupCard) => card.group.nodeIds.map(id => spots.get(id)).find(Boolean);
  /** 轮到的组件收在这一组里：卡片替它亮。 */
  const actingIn = (card: Pick<GroupCard, 'group'>) => card.group.nodeIds.find(id => acts.has(id) && ['running', 'receiving'].includes(runtime?.nodes[id]?.state ?? ''));
  /** 这一步要接的端口露在卡片上的，在卡片上亮。 */
  const cardHints = (card: GroupCard) => card.ports.flatMap(port => hint[port.direction === 'output' ? 'outputs' : 'inputs'].some(end => end.nodeId === port.nodeId && end.port === port.port) ? [`${port.direction}:${port.name}`] : []);
  /** 引导要看、要接的在这个模块里面：把模块圈出来，让他自己双击进去。 */
  const moduleSpot = (card: ModuleCard) => { const spot = spots.get(card.id) ?? card.group.nodeIds.map(id => spots.get(id)).find(Boolean); return !spot ? hint.enter === card.module ? '双击进去' : undefined : spot.nodeId === card.id ? spot.label : spot.move !== undefined ? '双击进去' : `要${spot.pick ? '点' : '看'}的组件在这个模块里，先双击进去`; };
  /** 反过来：人在里面，要看、要接的在外面，把“回到上一层”圈出来。 */
  const backSpot = inside === null ? undefined : hint.back && !hint.move ? '这根线在外面接，先回到上一层' : hint.back || [...spots.values()].some(spot => spot.nodeId !== moduleCardId(inside) && !scene.projection.has(spot.nodeId) && (moduleOfCard(spot.nodeId) || props.graph.nodes.some(node => node.id === spot.nodeId))) ? '接下来在外面，先回到上一层' : undefined;
  /** 收起来的一叠里有哪几张。 */
  const membersIn = (card: Pick<GroupCard, 'group'>): FolderMember[] => card.group.nodeIds.flatMap(id => { const kind = props.graph.nodes.find(node => node.id === id)?.kind; return kind ? [{ id, kind, title: props.editorState.displayNames[id] || componentTitle(kind) }] : []; });
  /** 里面标红的第一张。外面看，模块卡写“需检查”，点一下进到那张。 */
  const failingIn = (card: ModuleCard) => { const nodeId = card.group.nodeIds.find(id => runtime?.nodes[id]?.state === 'failed' || props.diagnostics?.some(item => item.nodeId === id && item.severity === 'error')); return nodeId ? { nodeId, title: titleOf(nodeId) } : undefined; };
  const nodes: FlowNode[] = useMemo(() => [
    ...display.frames.map((frame): GroupFrameNode => ({ id: `frame:${frame.group.id}`, type: 'groupFrame', position: { x: frame.x, y: frame.y }, style: { width: frame.width, height: frame.height }, draggable: false, selectable: false, focusable: false, zIndex: -1, data: { frame } })),
    ...teachingNodes,
    ...display.cards.map((card): GroupCardNode => ({ id: card.id, type: 'groupCard', ...(measured.current.has(card.id) ? { measured: measured.current.get(card.id)! } : {}), position: card.position, style: { width: card.geometry.width, height: card.geometry.height }, selected: card.group.nodeIds.every(id => props.editorState.selectedNodeIds.includes(id)), dragHandle: '.canvas-drag', ariaLabel: `组 ${card.group.name}，${card.group.nodeIds.length} 样组件，按 Enter 展开`, ...(spotCard(card) ? { className: 'spotlight' } : {}), data: { card, members: membersIn(card), layer, hints: cardHints(card), spot: spotCard(card) && `要${spotCard(card)!.pick ? '点' : '看'}的组件在这一组里，先双击展开`, acting: actingIn(card) } })),
    ...scene.cards.map((card): ModuleCardNode => { const spot = moduleSpot(card); return { id: card.id, type: 'moduleCard', ...(measured.current.has(card.id) ? { measured: measured.current.get(card.id)! } : {}), position: card.position, style: { width: card.geometry.width, height: card.geometry.height }, selected: card.group.nodeIds.every(id => props.editorState.selectedNodeIds.includes(id)), dragHandle: '.canvas-drag', ariaLabel: `模块 ${card.group.name}，${card.group.nodeIds.length} 样组件，按 Enter 进去看`, className: [spot && 'spotlight', card.id === landed.node && 'landed'].filter(Boolean).join(' '), data: { card, members: membersIn(card), layer, hints: hintsAt(card.id), spot, acting: actingIn(card), failing: failingIn(card), entry: roles.start !== null && card.group.nodeIds.includes(roles.start) } }; }),
    ...scene.blocks.map((block): ModuleBlockNode => ({ id: block.id, type: 'moduleBlock', ...(measured.current.has(block.id) ? { measured: measured.current.get(block.id)! } : {}), position: block.position, style: { width: block.geometry.width, height: block.geometry.height }, draggable: false, selectable: false, focusable: false, deletable: false, data: { block, layer, hints: hintsAt(block.id) } })),
  ], [teachingNodes, display, scene, props.editorState.selectedNodeIds, props.editorState.displayNames, props.graph.nodes, props.diagnostics, layer, hint, spots, runtime?.nodes, acts, landed.node, roles]);
  useEffect(() => { const ids = new Set(props.graph.nodes.map(n => n.id)); for (const id of visualCache.current.keys()) if (!ids.has(id)) visualCache.current.delete(id); }, [props.graph.nodes]);
  // 该删的线放最后，画在别的线上面。
  const chosen = useMemo(() => new Set([...props.editorState.selectedNodeIds, ...scene.cards.filter(card => card.group.nodeIds.every(id => props.editorState.selectedNodeIds.includes(id))).map(card => card.id)]), [props.editorState.selectedNodeIds, scene]);
  const edges: TeachingEdge[] = useMemo(() => [...display.graph.edges].sort((a, b) => Number(a.id === cutEdge?.id) - Number(b.id === cutEdge?.id)).map(e => {
    const original = scene.graph.edges.find(edge => edge.id === e.id) ?? e, moved = rerouted(e.id), real = scene.wires.get(e.id)?.edges ?? [e.id];
    const selected = props.editorState.selectedEdgeIds.includes(e.id), related = chosen.has(original.from.nodeId) || chosen.has(original.to.nodeId);
    const cut = e.id === cutEdge?.id;
    const opacity = e.id === pending?.replacing ? 0.18 : selected || cut ? 1 : layer !== 'all' && e.kind !== layer ? 0.22 : props.editorState.selectedNodeIds.length && !related ? 0.28 : e.kind === 'data' && fixed.has(portKey(original.to)) ? 0.5 : 1;
    return { id: e.id, type: 'curve', ...(wireEnds(original) === landed.edge ? { className: 'landed' } : {}), source: e.from.nodeId, target: e.to.nodeId, sourceHandle: e.from.port, targetHandle: e.to.port, selected, reconnectable: false, zIndex: 0, data: { control: e.kind === 'control', opacity, passed: (e.kind === 'control' ? runtime?.controlEdges : runtime?.dataEdges)?.some(id => real.includes(id)) ?? false, route: routes.edges.get(e.id)!, manual: moved ? [] : props.editorState.edgeCurves[e.id] ?? [], rerouted: moved, cut }, ariaLabel: `${e.kind === 'control' ? '控制' : '数据'} ${original.from.nodeId}.${original.from.port} 到 ${original.to.nodeId}.${original.to.port}` };
  }), [display, scene, whole, chosen, props.editorState, routes, layer, runtime?.dataEdges, runtime?.controlEdges, landed.edge, pending?.replacing, cutEdge?.id, fixed]);
  /** 外面那一层的视野有没有动过，进模块的时候记着，出来放回去。 */
  const outerCare = useRef<{ touched: boolean; auto: CanvasViewport | null; full: boolean | null } | null>(null);
  /** 照现在这一层、这份摆法，立刻算一遍画面。后面接着的一步要照着它做，等不到下一次重画。 */
  const refresh = () => { const fresh = sceneOf(value.current, value.current.editorState.viewport.zoom); drawnRef.current = fresh; displayRef.current = fresh.display; return fresh.display; };
  /** 里面排整齐，左上角还在原来的地方，外面的模块卡就不动。 */
  const tidyInside = (doc: CanvasDocument, module: ModuleKind, zoom: number): CanvasDocument => {
    const { graph, editorState } = doc, ids = editorState.groups!.find(group => group.module === module)!.nodeIds, origin = moduleOrigin(doc, module) ?? { x: 0, y: 0 };
    const positions = arrangeInside({ ...graph, nodes: graph.nodes.filter(node => ids.includes(node.id)), edges: graph.edges.filter(edge => ids.includes(edge.from.nodeId) && ids.includes(edge.to.nodeId)) }, projectNodes(graph, editorState.displayNames, showControls, zoom, portLevel), surfaceSize.width ? (surfaceSize.width - 2 * FIT_SIDE) / SESSION_ZOOM - BLOCK_COLUMNS : Infinity);
    return { ...doc, editorState: { ...editorState, positions: { ...editorState.positions, ...Object.fromEntries(Object.entries(positions).map(([id, point]) => [id, { x: point.x + origin.x, y: point.y + origin.y }])) } } };
  };
  const viewOf = (doc: CanvasDocument) => fitAt(zoom => boxesOf(sceneOf(doc, zoom).display), 1);
  /** 排好、量好缩到多少，再照那个大小排一遍。 */
  const tidied = (doc: CanvasDocument, module: ModuleKind) => {
    let next = tidyInside(doc, module, 1), view = viewOf(next);
    for (let i = 0; i < 3; i++) { const again = tidyInside(doc, module, view.zoom), seen = viewOf(again), same = Math.abs(seen.zoom - view.zoom) < 0.005; next = again; view = seen; if (same) break; }
    return { next, view };
  };
  /** 进到这个模块里面，或者回到上一层（null）。只换看的地方，方案、别的卡摆在哪都不动；运行中也能进。nodeId 是停在哪一张上。 */
  const show = (module: ModuleKind | null, { nodeId, select = false }: { nodeId?: string; select?: boolean } = {}) => {
    const from = room.current.module;
    if (suspendedRef.current) return;
    if (from === module) { if (nodeId) center(nodeId, select); return; }
    clearWire();
    let doc = outerOf(value.current);
    // 进去就记成看过了，不等出来：人还在里面就刷新、就换关，下回也不再替他重摆。
    const { groups } = doc.editorState, into = groups?.find(group => module && group.module === module), fresh = !into?.opened;
    const seen = into && !(into.opened && into.collapsed) ? groups!.map(group => group === into ? { ...group, opened: true, collapsed: true } : group) : groups;
    const nothing = <T,>(list: T[]) => list.length ? [] : list;
    doc = { ...doc, editorState: { ...doc.editorState, ...(seen ? { groups: seen } : {}), selectedNodeIds: nothing(doc.editorState.selectedNodeIds), selectedEdgeIds: nothing(doc.editorState.selectedEdgeIds) } };
    if (from === null) outerCare.current = { touched: viewTouched.current, auto: autoView.current, full: openedFull.current };
    room.current = module ? { module, view: doc.editorState.viewport, blocks: null, wires: [] } : OUTSIDE; redraw(count => count + 1);
    if (module) {
      // 头一次进去：里面几样还是照外面摆的，散着或者叠着，先替他排整齐，和点一下“整理”一样。以后再进来，照他摆的。
      const { next, view } = fresh ? tidied(doc, module) : { next: doc, view: viewOf(doc) };
      doc = { ...next, editorState: { ...next.editorState, viewport: view } };
      viewTouched.current = false; autoView.current = view; openedFull.current = true;
    }
    emit(doc, 'module-view', false, false); refresh();
    void flow.setViewport(value.current.editorState.viewport);
    if (nodeId) center(nodeId, select);
    else setFeedback({ text: module ? `进到“${MODULES[module].name}”里面了。左边是输入，右边是输出。` : '回到上一层了。', repair: false });
  };
  /** 照这个视野，这一层看得全不全：左右、左上角那一行底下、工具条上面，一点都没盖住。 */
  const showsAll = (view: CanvasViewport) => {
    const boxes = boxesOf(sceneOf(value.current, view.zoom).display), { width, height } = surfaceSize;
    return boxes.every(box => box.x * view.zoom + view.x >= -1 && (box.x + box.width) * view.zoom + view.x <= width + 1 && box.y * view.zoom + view.y >= headroom(room.current.module) - 1 && (box.y + box.height) * view.zoom + view.y <= height - FIT_INSET.bottom + 1);
  };
  /** 去看这一层里的一张。在模块里面，一屏放得下就整个放进来，两边的输入块、输出块都露着；放不下，和在外面一样，把它挪到中间。
   * 收在卡片里的，停在它所在的那张卡片上；选中就选中整组。 */
  const center = (id: string, select: boolean) => {
    const now = displayRef.current, { viewport: old } = value.current.editorState, card = shownAs(id) ?? id, whole = room.current.module ? showsAll(old) ? old : [viewOf(value.current)].find(showsAll) : undefined;
    const view = whole ?? neighborhoodView(card, now.graph, routeCanvas(now.graph, now.editor, now.projection), old.zoom, surfaceSize.width, surfaceSize.height);
    if (!view) return;
    if (whole) { viewTouched.current = false; autoView.current = whole; }
    layout({ viewport: view, ...(select ? { selectedNodeIds: [...membersOf(card)], selectedEdgeIds: [] } : {}) }, 'locate');
    void flow.setViewport(view);
  };
  /** 去看这一张：不在这一层的，先进到它那一层。写模块卡的编号，就停在外面那张模块卡上。 */
  const locateNode = (id: string, select = false) => {
    if (suspendedRef.current) return;
    const card = moduleOfCard(id), layer = card ? null : moduleHolding(groupsNow(), id);
    if (card ? !holds(value.current, card) : !value.current.graph.nodes.some(node => node.id === id)) return;
    show(layer, { nodeId: id, select });
  };
  useLayoutEffect(() => { const care = outerCare.current; if (inside !== null || !care) return; outerCare.current = null; viewTouched.current = care.touched; autoView.current = care.auto; openedFull.current = care.full; }, [inside]);
  // 进了哪个模块、出来了，告诉外面：引导要知道人在哪一层。
  const told = useRef<ModuleKind | null>(null), tell = useRef(props.onModuleChange); tell.current = props.onModuleChange;
  useEffect(() => { if (told.current === inside) return; told.current = inside; tell.current?.(inside); }, [inside]);
  useEffect(() => () => { if (told.current) { told.current = null; tell.current?.(null); } }, []);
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
    if (sameView(view, now)) return;
    autoView.current = view; layout({ viewport: view }, 'locate'); void flow.setViewport(view);
  }, [surfaceSize, suspended, inside]);
  // 画布大小没变，方块也会变高：执行线的口露出来，组件多一行。这时再看一次放不放得下，露不全就缩小（experience-interview.md 第十一节第 6 条）。
  // 高度都照同一个缩放量，缩小画布时方块变高的那一点不算。正在看教学就等看完再动。
  const steadyHeights = useMemo(() => {
    const nodes = projectNodes(props.graph, props.editorState.displayNames, showControls, 1, portLevel);
    return new Map([...draw(props.graph, props.editorState, nodes, 1, { module: inside, spare: opened }).display.projection].map(([id, { height }]) => [id, height]));
  }, [props.graph.nodes, props.graph.edges, props.editorState.displayNames, props.editorState.groups, showControls, portLevel, inside, props.round]);
  const lastHeights = useRef(steadyHeights), grown = useRef(false);
  // 引导这一步要接的组件，画布上是哪几块。收在组里的，算它那张卡片；要先进模块的，算那张模块卡。
  const wiring = [...hint.outputs, ...hint.inputs, ...(cutEdge ? [cutEdge.from, cutEdge.to] : [])].map(end => display.cardOf.get(end.nodeId) ?? end.nodeId).concat(hint.enter ? [moduleCardId(hint.enter)] : []);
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
  /** 不在眼前这一层的，说在哪个模块、哪一组里。 */
  const holderOf = (id: string) => { const card = display.cards.find(item => item.id === display.cardOf.get(id)), module = modules.find(group => group.module !== inside && group.nodeIds.includes(id)); return card || module ? `（在“${(card?.group ?? module!).name}”里）` : ''; };
  const selectedNode = props.graph.nodes.find(n => n.id === inspect);
  const halves = useMemo(() => inside ? openModulePorts({ graph: props.graph, groups: props.editorState.groups ?? [] }).flatMap(item => item.module === inside ? [item.text] : []) : [], [props.graph, props.editorState.groups, inside]);
  /** 选中的就一根，而且这一层画着它。 */
  const picking = props.editorState.selectedEdgeIds.length === 1 && scene.graph.edges.some(edge => edge.id === props.editorState.selectedEdgeIds[0]) ? props.editorState.selectedEdgeIds[0]! : null;
  const observations = selectedNode ? nodeObservations(props.observation, selectedNode.id) : [];
  const landedEdge = landed.edge ?? null;
  const interaction: Interaction = { graph: scene.graph, rules: rules.current, fixed, introduces: fanIn, locked, pending, snap, invalid, landedEdge, port, startPort: (event, endpoint) => {
    // With a wire already in hand, a port is where it goes. Otherwise it is where one starts, from either side:
    // a wired input picks up the wire that is there, like unplugging it.
    const { graph: seen } = drawnRef.current.scene, wired = endpoint.direction === 'input' ? seen.edges.find(edge => edge.to.nodeId === endpoint.nodeId && edge.to.port === endpoint.port) : undefined;
    // 没有口可走的那根，从模块这头拉，就是把它拔下来另接。
    const stray = isStrayPort(endpoint.port) ? seen.edges.find(edge => { const end = endpoint.direction === 'input' ? edge.to : edge.from; return end.nodeId === endpoint.nodeId && end.port === endpoint.port; }) : undefined;
    if (pending && endpoint.direction === pending.moving) startWire(event, pending);
    else if (stray) reconnect(event, stray.id, endpoint.direction);
    else if (endpoint.direction === 'input' && fixed.has(portKey(endpoint))) { event.preventDefault(); event.stopPropagation(); refuse(endpoint); }
    // 能收好几根的入口：从它这头拉，是再加一根，不是把原来的拔下来。
    else if (wired && !(fanIn && wired.kind === 'control')) reconnect(event, wired.id, 'input');
    else startWire(event, { fixed: endpoint, moving: endpoint.direction === 'output' ? 'input' : 'output' });
  }, inspectNode, deleteNode: id => remove([id], []), reconnect, dragCurve, curve: changeCurve, selectWire, openGroup, renameGroup: renameGroupAction, ungroup: ungroupAction, joinGroup: joinGroupAction, enterModule: (module, nodeId) => show(module, nodeId ? { nodeId, select: true } : {}) };
  // Cursor-only preview updates must not rerender every node/edge. Keep actions
  // current through a ref and publish context only when a visible port state changes.
  const interactionActions = useRef(interaction);
  interactionActions.current = interaction;
  const stableInteraction = useMemo<Interaction>(() => ({
    graph: scene.graph, rules: rules.current, fixed, introduces: fanIn, locked, pending, snap, invalid, landedEdge,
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
    enterModule: (...args) => interactionActions.current.enterModule(...args),
  }), [scene.graph, fixed, fanIn, locked, pending, snap, invalid, landedEdge]);
  const arrange = () => {
    if (suspendedRef.current) return;
    const at = room.current.module;
    if (at) {
      // 在里面：只排里面几样，输入块、输出块重新摆到用它的那张旁边。
      const { next, view } = tidied(value.current, at);
      layout({ positions: next.editorState.positions, viewport: view }, 'arrange', true); void flow.setViewport(view);
    } else {
      // 照画出来的图排：收起的组、模块卡都当一张卡片排，排好以后里面几样跟着卡片挪。
      const { positions: before } = value.current.editorState, layered = hasModules(value.current), rescale = Boolean(session) || layered, width = surfaceSize.width ? (surfaceSize.width - 2 * FIT_SIDE) / (layered ? MODULE_ZOOM : session ? SESSION_ZOOM : CANVAS_ZOOM.min) : Infinity;
      // 缩得小的时候卡会变高：先排一遍看缩到多少，再照那个大小排。
      const arrangedAt = (zoom: number) => { const { scene, display } = sceneOf(value.current, zoom, session ? plugPorts(value.current.graph) : []); return arrangeScene(value.current.graph, withModuleCards(display, scene.cards), before, width); };
      let positions = arrangedAt(rescale ? 1 : viewport.zoom), view = fitAt(zoom => boxesOf(sceneAt(positions, zoom)), 1);
      for (let i = 0; rescale && i < 3; i++) { const again = arrangedAt(view.zoom), next = fitAt(zoom => boxesOf(sceneAt(again, zoom)), 1), same = Math.abs(next.zoom - view.zoom) < 0.005; positions = again; view = next; if (same) break; }
      layout({ positions, viewport: view }, 'arrange', true);
    }
    viewTouched.current = false; if (at) autoView.current = value.current.editorState.viewport; setNotice('已整理布局，可以撤销。连线没有变。');
  };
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
      const { display: scene } = draw(props.graph, props.editorState, expanded, CANVAS_ZOOM.min, { module: inside, held: here.blocks, spare: opened });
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
    if ((shortcut === 'z' || (shortcut === 'y' && !event.shiftKey)) && !locked) { event.preventDefault(); cancelAll(); travel(shortcut === 'y' || event.shiftKey ? 'redo' : 'undo'); }
    const nodeElement = target.closest<HTMLElement>('.react-flow__node');
    const card = nodeElement && cardOn(nodeElement.dataset.id!);
    if ((event.key === 'Enter' || event.key === ' ') && target === nodeElement && card) { event.preventDefault(); event.stopPropagation(); openGroup(card.group.id, true); }
    else if ((event.key === 'Enter' || event.key === ' ') && target === nodeElement) { event.preventDefault(); event.stopPropagation(); layout({ selectedNodeIds: [nodeElement.dataset.id!], selectedEdgeIds: [] }, 'selection'); inspectNode(nodeElement.dataset.id!); }
    const edgeElement = target.closest<SVGElement>('.react-flow__edge');
    if ((event.key === 'Enter' || event.key === ' ') && target === edgeElement) { event.preventDefault(); event.stopPropagation(); keyboardEdge.current = edgeElement.dataset.id!; layout({ selectedNodeIds: [], selectedEdgeIds: [edgeElement.dataset.id!] }, 'selection'); }
    const delta = { ArrowUp: [0, -10], ArrowDown: [0, 10], ArrowLeft: [-10, 0], ArrowRight: [10, 0] }[event.key];
    if (delta && nodeElement && target === nodeElement && card) { event.preventDefault(); event.stopPropagation(); layout({ positions: moveCard(card.id, { x: card.position.x + delta[0]!, y: card.position.y + delta[1]! }, value.current.editorState.positions) }, 'keyboard-move', true); }
    else if (delta && nodeElement && target === nodeElement) { event.preventDefault(); event.stopPropagation(); const id = nodeElement.dataset.id!, position = value.current.editorState.positions[id] ?? { x: 0, y: 0 }; layout({ positions: { ...value.current.editorState.positions, [id]: { x: position.x + delta[0]!, y: position.y + delta[1]! } } }, 'keyboard-move', true); }
    // 刚点过删线的牌子，焦点就在牌子上，接着按 Delete 也要管用。
    if (event.key === 'Delete' && !locked && (!target.closest('button:not(.canvas-cut-tag)') || target === deleteAction.current)) { event.preventDefault(); remove(); }
  }}>
    <div className="canvas-toolbar" role="toolbar" aria-label="画布工具">
      <div className="canvas-layers" aria-label="连线视图">{(['all', 'data', 'control'] as const).map(view => <button key={view} aria-pressed={layer === view} onClick={() => { setLayer(view); if (view === 'control') setControlsWanted(true); }}>{view === 'all' ? '全部' : view === 'data' ? '数据' : '执行'}</button>)}</div>
      <span className="canvas-toolbar-divider" />
      {!viewOnly && <><button className="icon-button" aria-label="撤销" title="撤销（Ctrl+Z）" disabled={locked || !history.current.canUndo} onClick={() => travel('undo')}><Icon name="undo" /></button>
      <button className="icon-button" aria-label="重做" title="重做（Ctrl+Y 或 Ctrl+Shift+Z）" disabled={locked || !history.current.canRedo} onClick={() => travel('redo')}><Icon name="redo" /></button>
      <span className="canvas-toolbar-divider" />
      {props.onInspectNode && <button className="icon-button" aria-label="复制所选组件" title="复制所选组件" disabled={locked || props.graph.nodes.length >= 128 || props.editorState.selectedNodeIds.length !== 1 || !teachingQuantity(props.graph, props.graph.nodes.find(n => n.id === props.editorState.selectedNodeIds[0])?.kind ?? '', limits).canAdd} onClick={() => duplicate(props.editorState.selectedNodeIds[0]!)}><Icon name="copy" /></button>}
      <button ref={deleteAction} className="icon-button" aria-label="删除所选" title="删除所选（Delete）" data-action="delete-selection" disabled={locked || (!props.editorState.selectedNodeIds.length && !props.editorState.selectedEdgeIds.length)} onClick={() => remove()}><Icon name="trash" /></button>
      {/* 第三关的引导还照老办法说的那一步，才有“合成一组”。别的时候都是“收成模块”。 */}
      {props.groupHint && !inside && <button className="canvas-group-action" title="把选中的、连在一起的几样合成一组。只改画面，运行结果不变。" disabled={suspended || props.editorState.selectedNodeIds.length < 2} onClick={startNaming}>合成一组{!naming && <span className="canvas-spot-tag" aria-hidden="true">{props.groupHint.label}</span>}</button>}
      {(props.level >= MODULES_TAUGHT || props.moduleHint) && !inside && !props.groupHint && <button className="canvas-group-action canvas-module-collect" title="选中做同一件事的几样，收成一个模块。只改画面，运行结果不变。" disabled={suspended || !props.editorState.selectedNodeIds.length} onClick={() => collectAction(value.current.editorState.selectedNodeIds)}>收成模块{props.moduleHint && <span className="canvas-spot-tag" aria-hidden="true">{props.moduleHint.label}</span>}</button>}
      <span className="canvas-toolbar-divider" /></>}
      <button className="canvas-arrange" aria-label="整理布局" title="整理布局：顺着线从左往右排（可一步撤销）" onClick={arrange}><Icon name="layout" />整理</button>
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
    {picking && <div className="canvas-edge-actions" aria-label="所选连线操作"><span>所选连线</span><button disabled={locked} onClick={() => reconnect(null, picking, 'output')}>重接起点</button><button disabled={locked} onClick={() => reconnect(null, picking, 'input')}>重接终点</button>{display.rerouted.has(picking) ? <small>这根线接在收起的组上，要改走向先展开那一组</small> : !whole.has(picking) ? <small>这根线接在模块的口上，走向跟着模块走</small> : <button onClick={() => layout({ edgeCurves: { ...value.current.editorState.edgeCurves, [picking]: [] } }, 'curve-reset', true)}>重置所选路线</button>}<button className="canvas-edge-delete" disabled={locked} onClick={() => remove([], [picking])}>删除这根线</button>{!rerouted(picking) && <small>双击线路增加控制点 · 选中控制点按 Delete 删除</small>}</div>}
    {naming && <form className="canvas-edge-actions canvas-group-naming" aria-label={naming.groupId ? '给这一组改名' : '给新的一组起名'} onSubmit={event => { event.preventDefault(); finishNaming(); }}><label>{naming.groupId ? '新名字' : `把 ${naming.nodeIds.length} 样合成一组，名字`}<input autoFocus maxLength={40} value={naming.name} placeholder={DEFAULT_GROUP_NAME} onChange={event => setNaming({ ...naming, name: event.target.value })} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setNaming(null); } }} /></label><button type="submit">{naming.groupId ? '改名' : '合成一组'}</button><button type="button" onClick={() => setNaming(null)}>取消</button></form>}
    {toast && <div key={toast.id} className={`canvas-toast ui-toast${toast.repair ? ' repair' : ''}`} aria-hidden="true" onAnimationEnd={() => setToast(current => current?.id === toast.id ? null : current)}>{toast.text}</div>}
    <div className="canvas-workarea"><aside ref={shelf} className="canvas-shelf" aria-label="组件架" data-collapsed={shelfCollapsed}>
      <div className="canvas-shelf-head"><h2>组件箱</h2><button className="icon-button" aria-label={shelfCollapsed ? '展开组件箱' : '收起组件箱'} title={shelfCollapsed ? '展开组件箱' : '收起组件箱'} aria-expanded={!shelfCollapsed} onClick={() => setShelfCollapsed(value => !value)}><Icon name={shelfCollapsed ? 'expandPanel' : 'collapsePanel'} size={15} /></button></div>
      <p className={feedback.repair ? 'canvas-notice repair' : 'canvas-notice sr-canvas-status'} role="status">{feedback.text}</p>
      {props.graph.nodes.length > 0 && <select className="canvas-locate" aria-label="定位画布组件" value="" onChange={event => {
        const id = event.target.value;
        locateNode(id, true);
      }}><option value="" disabled>在画布上找组件…</option>{props.graph.nodes.map(n => <option key={n.id} value={n.id}>{props.editorState.displayNames[n.id] || componentTitle(n.kind)}{holderOf(n.id)}{devInfo ? ` · ${n.id}` : ''}</option>)}</select>}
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
      <div ref={surface} data-editable-surface className={`canvas-surface${dropReady ? ' drop-ready' : ''}`} {...(inside ? { 'data-inside': inside, 'data-tone': MODULES[inside].color } : {})} onClickCapture={pickWire} onPointerMove={aimWire} onPointerDown={() => aimWire(null)} onPointerLeave={() => aimWire(null)} onAnimationEnd={event => { if (['canvas-ring', 'canvas-paper-ring', 'canvas-wire-land'].includes(event.animationName)) setLanded({}); }}>
        <ReactFlow<FlowNode, TeachingEdge> nodes={nodes} multiSelectionKeyCode={MULTI_SELECT_KEYS} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} defaultViewport={viewport} viewport={viewport} onViewportChange={next => { if (!sameView(next, value.current.editorState.viewport)) viewTouched.current = true; layout({ viewport: next }, 'viewport'); }} minZoom={CANVAS_ZOOM.min} maxZoom={CANVAS_ZOOM.max} deleteKeyCode={null} nodesConnectable={false} edgesReconnectable={false} nodeDragThreshold={5} elevateEdgesOnSelect={false} autoPanOnNodeDrag={false} autoPanOnConnect={false} nodesDraggable={!suspended} nodesFocusable={!suspended} edgesFocusable={!suspended} elementsSelectable={!suspended} panOnDrag={!suspended} zoomOnScroll={!suspended} zoomOnPinch={!suspended} zoomOnDoubleClick={false} preventScrolling={!suspended}
          onNodeDoubleClick={(_event, node) => { if (Date.now() - lastDrag.current <= 250) return; if (node.type === 'groupCard' || node.type === 'moduleCard') openGroup(node.data.card.group.id, true); else if (node.type === 'teaching') inspectNode(node.id); }}
          // While a panel is open, one click moves it to another component. Ports and buttons keep their own meaning.
          // 按着 Shift、Ctrl、⌘ 点是在一次选好几样，只改选中，右边的详情不动。
          onNodeClick={(event, node) => {
            onBlock.current = node.type === 'moduleBlock';
            if (onBlock.current && !(event.target instanceof Element && event.target.closest('.canvas-port')) && (value.current.editorState.selectedNodeIds.length || value.current.editorState.selectedEdgeIds.length)) layout({ selectedNodeIds: [], selectedEdgeIds: [] }, 'selection');
            if (event.shiftKey || event.ctrlKey || event.metaKey || node.type !== 'teaching' || event.target instanceof Element && event.target.closest('.canvas-port, .react-flow__handle, button, input, textarea, select')) return;
            if (props.inspectedNodeId && props.inspectedNodeId !== node.id && Date.now() - lastDrag.current > 250) inspectNode(node.id);
            // 自己点中的算第一样；引导叫他点开看的那个不算。
            const spot = spots.get(node.id); viewed.current = spot && !spot.pick ? node.id : null;
          }}
          onEdgeDoubleClick={(event, edge) => { event.preventDefault(); const id = picked.current?.id ?? edge.id; if (!rerouted(id)) changeCurve(id, -1, screenPoint({ x: event.clientX, y: event.clientY })); }}
          onNodesChange={changes => { let state = value.current.editorState;
            const looked = viewed.current, picks = changes.flatMap(change => change.type === 'select' && !change.id.startsWith('frame:') ? [change] : []);
            if (looked && picks.length) {
              if (!picks.some(change => change.id === looked) && picks.some(change => change.selected) && state.selectedNodeIds.length === 1 && state.selectedNodeIds[0] === looked) state = { ...state, selectedNodeIds: [] };
              viewed.current = null;
            }
            for (const change of changes) {
            // 组卡片和框不是组件：卡片挪动就挪组里每一样，选中卡片就选中整组。
            const card = 'id' in change ? cardOn(change.id) : undefined;
            // 组卡片也要记住量过的大小：不记的话，每选中一次就重量一次，量好以前是隐形的，双击的第二下会落空。
            if (change.type === 'dimensions' && change.dimensions) measured.current.set(change.id, change.dimensions);
            if (change.type === 'position' && change.position && !suspendedRef.current && nodeGesture.current && !nodeGesture.current.cancelled) state = { ...state, positions: card ? moveCard(card.id, change.position, state.positions) : drawnRef.current.scene.blocks.some(block => block.id === change.id) ? state.positions : { ...state.positions, [change.id]: change.position } };
            if (change.type === 'select' && !change.id.startsWith('frame:')) { const ids = card ? card.group.nodeIds : [change.id]; state = { ...state, selectedNodeIds: change.selected ? [...new Set([...state.selectedNodeIds, ...ids])] : state.selectedNodeIds.filter(id => !ids.includes(id)) }; }
          } if (state !== value.current.editorState) layout(state, 'node-layout'); }}
          onEdgesChange={changes => { let ids = value.current.editorState.selectedEdgeIds; for (const change of changes) if (change.type === 'select') ids = change.selected ? [...new Set([...ids, change.id])] : ids.filter(id => id !== change.id); if (ids !== value.current.editorState.selectedEdgeIds) layout({ selectedEdgeIds: ids }, 'selection'); }}
          onNodeDragStart={(_event, node, dragged) => {
            if (suspendedRef.current) return;
            const controller = new AbortController(); beginGesture();
            nodeGesture.current = { ids: (dragged.length ? dragged : [node]).flatMap(n => membersOf(n.id)), cancelled: false, controller, from: value.current };
            // 拖着的时候，输入块、输出块留在原处；放下了再摆到用它的那张旁边。
            if (room.current.module) setRoom({ ...room.current, blocks: Object.fromEntries(drawnRef.current.scene.blocks.map(block => [block.id, block.position])) });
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
              if (!insideSurface({ x: event.clientX, y: event.clientY }, surface.current?.getBoundingClientRect())) { dropMove(gesture.from); setNotice('已取消移动，组件和线都没变。'); }
              else {
                const at = room.current.module;
                if (at) {
                  setRoom({ ...room.current, blocks: null });
                  // 把最左边、最上面那张挪走了：里面整个挪回来，外面那张模块卡还在原处，看着的地方也不动。
                  const { value: still, by } = keepCardStill(gesture.from, value.current, at);
                  if (by.x || by.y) { const { x, y, zoom } = still.editorState.viewport; emit({ ...still, editorState: { ...still.editorState, viewport: { x: x - by.x * zoom, y: y - by.y * zoom, zoom } } }, 'node-layout', false, false); }
                }
                endGesture();
              }
            }
            nodeGesture.current = null; lastDrag.current = Date.now();
          }}>
          <Background gap={22} color="var(--line-strong)" /><Controls showInteractive={false} showFitView={false}><ControlButton className="react-flow__controls-fitview" title="适配画布" aria-label="适配全图" onClick={fitCanvas}><svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 6V2h4m4 0h4v4m0 4v4h-4m-4 0H2v-4" stroke="currentColor" strokeWidth="2" /></svg></ControlButton></Controls>
          {pulling && <ViewportPortal><WirePreview key={pulling.id} aim={aim} moving={pulling.moving} control={pulling.control} zoom={viewport.zoom} markerId={previewMarker} onGone={() => { aim.current = null; setPulling(null); }} /></ViewportPortal>}
        </ReactFlow>
        {!props.graph.nodes.length && <div className="canvas-empty"><ComponentGraphic kind="messages.build" /><h3>从一条消息开始</h3><p>从左边的组件箱加入组件<br />把输出接到下一个组件的输入</p></div>}
        {(props.guide || inside) && <div className="canvas-guide-slot">{props.guide}{inside && <ModuleBar level={levelOf(props)} name={MODULES[inside].name} half={halves} spot={backSpot} onBack={() => show(null)} />}</div>}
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
