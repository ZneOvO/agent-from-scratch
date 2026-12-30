// 会话关的接线页：前四关那张画布，加上双击一张卡看的窗口、只能看的一张。这一关能动什么写在 page.canvas。
// 细案见 docs/plans/learner-experience/session-canvas-spec.md 第二节、第四节。
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import type { CanvasEditorState, CapabilityDefinition, Diagnostic, DraftSolution, ModuleKind, NodeSpec, SolutionSpec } from '@agent-learning/contracts';
import { broughtCards, foldSession, openSessionCanvas, SessionCanvas } from '../../editor/session-canvas';
import type { SessionCanvasChange } from '../../editor/session-canvas';
import { settle } from '../../editor/session-canvas/state';
import { CanvasSurroundings, componentTitle } from '../../editor/sharedcanvas';
import type { CanvasLocation, CanvasSpot, CanvasTransactionHandle } from '../../editor/sharedcanvas';
import type { HintEnd } from '../../editor/sharedcanvas/TeachingCanvas';
import { ModulePortFaults } from '../../editor/sharedcanvas/ModuleViews';
import type { RuntimeProjection } from '../../workspace/runtime-projection';
import { ComponentIntroPage, teachingIntroPorts } from '../guide/ComponentIntro';
import { COMPONENT_INTROS, introPage } from '../guide/component-intros';
import { ModuleIntroPage } from '../guide/ModuleIntro';
import { SessionDialog } from './parts';
import type { SessionLevelPage } from './page';
import type { SessionCanvasView } from './use-session-canvas';
import { moduleHolding } from '../../../../../packages/levels/src/module-wires';
import { moduleOfCard, modulePorts, MODULES } from '../../../../../packages/levels/src/modules';
import { adoptCards } from '../guide/module-steps';
import { CompactionFields, ThresholdField } from './ContextPanel';
import type { WiringProblem } from './wiring-problems';
import { ToolOffers } from './ToolOffers';
import type { ToolOffer } from './ToolOffers';
import './session-wiring.css';

type CanvasWiring = SessionLevelPage['canvas'];
/** 替做的一步：算出接好以后的方案，走学习者自己改线的同一条路，撤销一次退这一步。 */
export interface WiringRequest { readonly id: number; solve(solution: SolutionSpec): SolutionSpec }
export interface SessionWiringProps {
  documentKey: string; wiring: CanvasWiring; /** 第几关。 */ level: number;
  solution: SolutionSpec; fieldValues: Parameters<typeof broughtCards>[1]['fieldValues']; view: SessionCanvasView; definitions: readonly CapabilityDefinition[];
  /** 组件箱照第几个任务给：开头要先照旧跑一次的，跑完才给这个任务的。 */
  shelfRound: number; note: string | undefined; fresh: readonly string[];
  locked: boolean; suspended: boolean; decoration: boolean;
  /** 点了“开始运行”或者“压缩”查出来的，标红的就是这几张；标在模块卡上的，还写着是哪个口。还没点就不标：没接完不算错。 */
  problems: readonly WiringProblem[];
  runtime: RuntimeProjection | undefined;
  windowTokens: number;
  /** 这次运行为什么停下。画布上标红的那张，双击看得到。 */
  failure: string | null;
  flashKinds: readonly string[]; onFlashed(): void;
  hint: { readonly from: HintEnd; readonly to: HintEnd } | null; location: CanvasLocation | undefined;
  request: WiringRequest | null; onRequestDone(refused: boolean): void;
  /** 右边浮着的引导盖住多宽。 */
  inset: number;
  toolbarEnd?: ReactNode;
  /** 替他收模块、进模块、出来，页面要直接叫画布做，所以把画布的把手交出去。 */
  canvas?: RefObject<CanvasTransactionHandle | null>;
  /** 进了哪个模块，回到外面是 null。 */
  onModuleChange?(module: ModuleKind | null): void;
  /** 引导要圈的几张（该进的模块、收成模块要点的几张），和“收成模块”按钮上的牌子。 */
  spotlight?: readonly CanvasSpot[]; moduleHint?: { readonly label: string } | null;
  onChange(change: SessionCanvasChange): void;
  onConfigureModel(nodeId: string): void;
  /** 双击改了设置，关掉的时候存。 */
  onConfigure(nodeId: string, config: NodeSpec['config']): void;
  /** 在“工具定义”里加一个工具：工具定义和执行工具一起改，所以改的是整个方案。 */
  onConfigureSolution(change: (solution: SolutionSpec) => SolutionSpec): void;
  /** 双击有自己一页的那几张：打开那一页。没有页的返回 false。 */
  onOpenPage?(kind: string): boolean;
}
export function SessionWiring(p: SessionWiringProps) {
  const { wiring, solution, view } = p, limits = wiring.shelf(p.shelfRound), limitsKey = JSON.stringify(limits);
  const brought = useMemo(() => broughtCards(solution, { fieldValues: p.fieldValues }, limits, wiring.owns), [solution, p.fieldValues.canvasV2, limitsKey]);
  const session = useMemo(() => ({ limits, from: wiring.from, brought, opened: wiring.opened(solution, p.shelfRound), ...(p.note ? { note: p.note } : {}) }), [solution, limitsKey, brought, p.note, p.shelfRound]);
  const mine = useRef<CanvasTransactionHandle>(null), canvas = p.canvas ?? mine, handled = useRef(0), [found, setFound] = useState<CanvasLocation>(), [opened, setOpened] = useState<string | null>(null);
  // 替做的一步：画布装好了再交给它。新拿的卡收进它该在的模块，放在它要接的那张旁边，画面挪过去；他自己放错了一层的，也挪过去重新摆。
  useEffect(() => {
    const { request } = p;
    if (!request || handled.current === request.id || !canvas.current) return;
    handled.current = request.id; let refused = false;
    try {
      canvas.current.commit(now => {
        const next = foldSession(request.solve(solution)), { groups: before = [], positions } = now.editorState, groups = adoptCards(now.graph, next, before);
        const added = next.nodes.find(node => !now.graph.nodes.some(item => item.id === node.id)), moved = new Set(next.nodes.filter(({ id }) => moduleHolding(groups, id) !== moduleHolding(before, id)).map(({ id }) => id));
        const editorState = { ...now.editorState, ...(now.editorState.groups ? { groups: [...groups] } : {}), positions: Object.fromEntries(Object.entries(positions).filter(([id]) => !moved.has(id))), selectedNodeIds: [], selectedEdgeIds: [] };
        const seen = added?.id ?? [...moved][0]; if (seen) setFound({ nodeId: seen });
        return { ...now, graph: next, editorState: { ...editorState, positions: settle(next, editorState) } };
      }, { reason: 'help', semantic: true });
    } catch { refused = true; }
    p.onRequestDone(refused);
  }, [p.request]);
  useEffect(() => { if (p.location) setFound({ ...p.location, select: true }); }, [p.location]);
  const problems = useMemo((): Diagnostic[] => p.problems.map(({ nodeId, message }) => ({ code: 'WIRING', source: 'configuration', severity: 'error', retryable: false, path: [], nodeId, message })), [p.problems]);
  const faults = useMemo(() => p.problems.flatMap(({ nodeId, port, message, missing }) => port === undefined ? [] : [{ nodeId, port, message, inside: missing === 'inside' }]), [p.problems]);
  const told = (id: string | null) => id === null ? [] : [...problems.filter(item => item.nodeId === id).map(item => item.message), ...(p.failure && p.runtime?.nodes[id]?.state === 'failed' ? [p.failure] : [])];
  const node = opened ? solution.agents[0]!.flow.nodes.find(item => item.id === opened) : undefined, module = opened ? moduleOfCard(opened) : undefined;
  const inspect = (id: string) => { const kind = solution.agents[0]!.flow.nodes.find(item => item.id === id)?.kind; if (kind === 'llm.call' && !told(id).length) p.onConfigureModel(id); else if (!kind || told(id).length || !p.onOpenPage?.(kind)) setOpened(id); };
  const offers = wiring.tools?.filter(offer => offer.from <= p.shelfRound) ?? [];
  const surroundings = useMemo(() => ({ sideInset: p.inset, ...(p.spotlight?.length ? { spotlight: p.spotlight } : {}), ...(p.moduleHint ? { moduleHint: p.moduleHint } : {}) }), [p.inset, p.spotlight, p.moduleHint]);
  return <div className="session-wiring"><CanvasSurroundings.Provider value={surroundings}><ModulePortFaults.Provider value={faults}>
    <SessionCanvas documentKey={p.documentKey} portLevel={p.level} solution={solution} editorState={view.state} undoHistory={view.history} definitions={p.definitions} session={session} transactionRef={canvas} round={p.shelfRound} {...(p.onModuleChange ? { onModuleChange: p.onModuleChange } : {})}
      semanticLocked={p.locked} interactionSuspended={p.suspended} decorationVisible={p.decoration} diagnostics={problems} {...(p.runtime ? { runtime: p.runtime } : {})}
      freshKinds={p.fresh} flashKinds={p.flashKinds} onFlashed={p.onFlashed} hintWire={p.hint ?? undefined} {...(found ? { location: found } : {})} {...(p.toolbarEnd ? { toolbarEnd: p.toolbarEnd } : {})}
      onInspectNode={inspect} onChange={p.onChange} />
  </ModulePortFaults.Provider></CanvasSurroundings.Provider>
    {module && told(opened).length > 0 && <SessionDialog title={MODULES[module].name} close={() => setOpened(null)}><Problems items={told(opened)} />
      <ModuleIntroPage module={module} ports={modulePorts(module, { level: p.level, round: p.shelfRound })} kinds={view.state.groups?.find(group => group.module === module)?.nodeIds.flatMap(id => solution.agents[0]!.flow.nodes.find(item => item.id === id)?.kind ?? []) ?? []} /></SessionDialog>}
    {node && <CardDialog key={node.id} level={p.level} node={node} windowTokens={p.windowTokens} name={view.state.displayNames[node.id] || componentTitle(foldedKind(node.kind))} problems={told(node.id)} close={() => setOpened(null)} {...(p.locked ? {} : { save: config => p.onConfigure(node.id, config) })} {...(node.kind === 'llm.call' ? { configure: () => { setOpened(null); p.onConfigureModel(node.id); } } : {})}
      {...(node.kind === 'tools.define' && offers.length ? { offers, solution, change: p.locked ? null : p.onConfigureSolution } : {})} />}
  </div>;
}
/** 弹窗最上面：哪里不对。 */
const Problems = ({ items }: { items: readonly string[] }) => <div className="session-card-problems" role="alert"><strong>哪里不对</strong><ul>{[...new Set(items)].map(text => <li key={text}>{text}</li>)}</ul></div>;
/** 方案里的几块，画布上叫什么种类。 */
const foldedKind = (kind: string) => kind === 'history.read' ? 'history.loop' : kind === 'finish' ? 'output' : kind;
/** 双击一张卡：哪里不对，它是干什么的，里面写了什么。能改设置的几种，关掉就存；没给 save 的只能看。 */
function CardDialog({ level, node, name, problems, close, configure, save, windowTokens = 0, offers = [], solution, change = null }: { level: number; node: NodeSpec; name: string; /** 这个任务能加的工具，只有“工具定义”那张有。 */ offers?: readonly ToolOffer[]; solution?: SolutionSpec; change?: SessionWiringProps['onConfigureSolution'] | null; problems: readonly string[]; close(): void; configure?(): void; save?(config: NodeSpec['config']): void; /** 这一关的窗口多大，检查用量那张要用。 */ windowTokens?: number }) {
  // 和打开时比：开着的时候加了工具，方案里的这张已经变了，不能拿旧的盖回去。
  const [before] = useState(node.config), [config, setConfig] = useState(node.config), changed = JSON.stringify(config) !== JSON.stringify(before), latest = useRef({ config, changed, save }); latest.current = { config, changed, save };
  // 关掉就存。切到别的页、整个窗口没了，也算关掉。
  useEffect(() => () => { const { config: value, changed: dirty, save: write } = latest.current; if (dirty) write?.(value); }, []);
  const set = (patch: NodeSpec['config']) => setConfig(previous => ({ ...previous, ...patch }));
  const kind = introPage(foldedKind(node.kind)), pair = COMPONENT_INTROS[kind]?.pair, offered = new Set(offers.flatMap(offer => offer.tools.map(tool => tool.name)));
  // 这个任务能加的，单独一块；别的是以前写好的。
  const tools = (node.kind === 'tools.define' && Array.isArray(node.config.tools) ? node.config.tools : []).filter(tool => !offered.has((tool as { function?: { name?: string } }).function?.name ?? ''));
  return <SessionDialog title={name} close={close}>
    {problems.length > 0 && <Problems items={problems} />}
    {configure && <p><button type="button" className="primary" onClick={configure}>打开模型连接</button></p>}
    {node.kind === 'context.split' && <CompactionFields value={{ keepRecentTokens: Number(config.keepRecentTokens), keepUserMessages: config.keepUserMessages === true, instructions: String(config.instructions ?? '') }} disabled={!save} onChange={patch => set(patch)} />}
    {node.kind === 'context.check' && <div className="compaction-fields"><ThresholdField percent={Number(config.thresholdPercent)} windowTokens={windowTokens} disabled={!save} onChange={thresholdPercent => set({ thresholdPercent })} /></div>}
    {node.kind === 'system.prompt' && <section className="session-card-text"><h3>上面写的</h3><p>{String(node.config.text ?? '')}</p></section>}
    {tools.length > 0 && <section className="session-card-text"><h3>{offers.length && solution ? '其他已配好的工具（这次能调整的列在下面）' : '已配好的工具'}</h3>{tools.map((tool, index) => { const { name: title, description } = (tool as { function?: { name?: string; description?: string } }).function ?? {}; return <p key={index}><strong>{title}</strong>：{description}</p>; })}</section>}
    {offers.length > 0 && solution && <ToolOffers offers={offers} solution={solution} change={change} />}
    <ComponentIntroPage kind={kind} ports={teachingIntroPorts(kind, level)} pairPorts={pair ? teachingIntroPorts(pair, level) : undefined} />
  </SessionDialog>;
}
/** 以前那份方案打开时的样子：卡摆在老地方，模块照样收着。现在画布上只接了一头的线记在模块里，不是那份方案的，不带过去。 */
function openEarlier(solution: DraftSolution, positions: Parameters<typeof openSessionCanvas>[1]): CanvasEditorState {
  const { groups, ...state } = openSessionCanvas(solution, positions);
  return { ...state, ...(groups ? { groups: groups.map(({ segments: _segments, ...group }) => group) } : {}), viewport: { x: 0, y: 0, zoom: 1 }, edgeCurves: {}, selectedNodeIds: [], selectedEdgeIds: [] };
}
/** 只能看的一张：那次运行用的方案、通过的方案。能拖着看、能缩放，改不了。 */
export function SessionWiringView({ documentKey, level, solution, wiring, positions, definitions, inset = 0, windowTokens = 0, runtime, at }: { windowTokens?: number; documentKey: string; /** 第几关。 */ level: number; solution: DraftSolution; wiring: CanvasWiring; /** 现在的画布和第四关那张：同一张卡摆在老地方。 */ positions: Parameters<typeof openSessionCanvas>[1]; definitions: readonly CapabilityDefinition[]; inset?: number; /** 那次运行走过哪几张卡。 */ runtime?: RuntimeProjection; /** 一打开先指给您看的那张：那次停在它这儿。 */ at?: string }) {
  const [state, setState] = useState(() => openEarlier(solution, positions));
  const session = useMemo(() => ({ limits: {}, from: wiring.from, brought: foldSession(solution).nodes.map(node => node.id), opened: [], viewOnly: true }), [solution]), [opened, setOpened] = useState<string | null>(null);
  const node = opened ? solution.agents[0]!.flow.nodes.find(item => item.id === opened) as NodeSpec | undefined : undefined, location = useMemo(() => at ? { nodeId: at, select: true as const } : undefined, [at]);
  return <div className="session-wiring"><CanvasSurroundings.Provider value={{ sideInset: inset }}><SessionCanvas documentKey={documentKey} portLevel={level} solution={solution} editorState={state} definitions={definitions} session={session} semanticLocked {...(runtime ? { runtime } : {})} {...(location ? { location } : {})} onInspectNode={setOpened} onChange={change => setState(change.editorState)} /></CanvasSurroundings.Provider>
    {node && <CardDialog key={node.id} level={level} node={node} windowTokens={windowTokens} name={state.displayNames[node.id] || componentTitle(foldedKind(node.kind))} problems={[]} close={() => setOpened(null)} />}</div>;
}
