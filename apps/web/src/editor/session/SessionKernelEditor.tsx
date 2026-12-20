import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { CapabilityDefinition, CodeProjection, CompositeExpansion, Diagnostic, DraftSolution, NodeSpec, RunEvent, SessionRunState, CallRecord, RunStatus } from '@agent-learning/contracts';
import { LoopEditor } from '../loop/LoopEditor';
import type { LoopEditorState } from '../loop/editor-state';
import { wiringCommand } from './adapter';
import type { SessionEditScope, SessionEditorCommand } from './adapter';
import './session.css';
import { activationState, RuntimeProjector } from '../../workspace/runtime-projection';
import { componentNames } from '../loop/names';
import { useShowDevInfo } from '../../ui/dev-info';
import type { RuntimeProjection, RuntimeScope } from '../../workspace/runtime-projection';

export interface SessionEditorLocation { nodeId: string; port?: string; componentPath?: readonly string[] }
export interface SessionKernelEditorProps {
  solution: DraftSolution;
  definitions: readonly CapabilityDefinition[];
  scope: SessionEditScope;
  round: number;
  diagnostics: readonly Diagnostic[];
  onCommand(command: SessionEditorCommand): void;
  projection?: CodeProjection;
  readOnly?: boolean; interactionSuspended?: boolean;
  active?: boolean;
  editorState?: LoopEditorState;
  onEditorStateChange?(state: LoopEditorState): void;
  /** Use registry.getRegistration(node.kind,node.version).expand(node.config). */
  expandComposite?(node: NodeSpec): CompositeExpansion;
  /** Selected run only. Never pass events from another session. */
  observation?: { runId: string; events: readonly RunEvent[]; calls: readonly CallRecord[]; state?: SessionRunState; scope?: RuntimeScope; source?: 'live' | 'history'; status?: RunStatus; diagnostics?: readonly Diagnostic[]; connection?: RuntimeProjection['connection']; gaps?: readonly { fromSeq: number; toSeq: number }[] };
  decorationVisible?: boolean;
  location?: SessionEditorLocation;
  onLocate?(location: SessionEditorLocation): void;
  onConfigureModel?(nodeId: string): void;
  /** Existing system/model/tool/parameter panels must obey this effective lock. */
  renderSettings?(context: { readOnly: boolean }): ReactNode;
  /** This round's wiring, in words, shown above the editor. */
  hint?: readonly string[];
  /** 介绍页看完要闪一下的组件，和“看介绍”。只给外层的图。 */
  flashKinds?: readonly string[] | undefined;
  onFlashed?: (() => void) | undefined;
  intro?: { has(kind: string): boolean; show(kind: string): void } | undefined;
  /** 引导这一轮还要接线的组件：在收起的组里就先展开。 */
  reveal?: readonly string[] | undefined;
}

export function SessionKernelEditor(props: SessionKernelEditorProps) {
  const { solution, definitions, diagnostics, projection, observation } = props;
  const scope = useMemo(() => ({ ...props.scope, definitions }), [props.scope, definitions]);
  const locked = Boolean(props.readOnly || props.active);
  const dev = useShowDevInfo();
  const uid = useId();
  const code = useRef<HTMLDetailsElement>(null);
  const root = useRef<HTMLElement>(null);
  const [location, setLocation] = useState<SessionEditorLocation | undefined>();
  const selected = props.location ?? location;
  const [notice, setNotice] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const flow = solution.agents[0]!.flow;
  useEffect(() => {
    const target = props.location;
    if (!target) return;
    const node = [...(root.current?.querySelectorAll<HTMLElement>('[data-node-id]') ?? [])].find(el => el.dataset.nodeId === target.nodeId);
    if (node) { node.tabIndex = -1; node.scrollIntoView({ block: 'nearest' }); node.focus(); }
  }, [props.location]);
  const locate = (next: SessionEditorLocation) => {
    setLocation(next); props.onLocate?.(next);
    if (code.current) code.current.open = true;
    const entry = projection?.sourceMap.entries.find(e => (e.nodeId === next.nodeId || e.userNodeId === next.nodeId) && (!next.componentPath || e.componentPath.join('/') === next.componentPath.join('/')));
    const target = entry?.code && document.getElementById(`${uid}-line-${entry.code.startLine}`);
    if (target) { target.scrollIntoView({ block: 'nearest' }); target.focus(); }
    else {
      const node = [...(root.current?.querySelectorAll<HTMLElement>('[data-node-id]') ?? [])].find(el => el.dataset.nodeId === next.nodeId);
      if (node) { node.tabIndex = -1; node.scrollIntoView({ block: 'nearest' }); node.focus(); }
    }
  };
  const events = useMemo(() => observation?.events.filter(e => e.runId === observation.runId) ?? [], [observation?.events, observation?.runId]);
  const projector = useMemo(() => {
    if (!observation) return null;
    const entries = projection?.sourceMap.entries ?? flow.nodes.map(n => ({ nodeId: n.id, userNodeId: n.id }));
    const map = { version: '2.0.0' as const, nodes: entries.map(e => ({ runtimeNodeId: e.nodeId, userNodeId: e.userNodeId, role: 'session' })), ports: [], edges: [], dataEdges: [] };
    return new RuntimeProjector(observation.scope ?? { workspaceId: '', documentId: '', sessionId: '', methodId: '' }, observation.runId, map, 'running', observation.source ?? 'live');
  }, [observation?.runId, observation?.scope?.workspaceId, observation?.scope?.documentId, observation?.scope?.sessionId, observation?.scope?.methodId, observation?.source, projection?.sourceMap, flow]);
  const runtime = useMemo(() => {
    if (!projector) return undefined;
    for (const gap of observation?.gaps ?? []) projector.retainedGap(gap.fromSeq, gap.toSeq);
    projector.ingest(events);
    const status = observation?.status ?? observation?.state?.status;
    if (status) projector.reconcile(null, status === 'starting' ? 'queued' : status === 'stopping' ? 'running' : status, undefined, observation?.diagnostics);
    projector.setConnection(observation?.connection ?? 'connected');
    return projector.snapshot();
  }, [projector, events, observation?.status, observation?.diagnostics, observation?.state?.status, observation?.connection, observation?.gaps]);
  const composite = flow.nodes.find(n => n.id === expanded);
  const { expansion, expansionError } = useMemo((): { expansion?: CompositeExpansion; expansionError: string } => {
    if (!composite || !props.expandComposite) return { expansionError: '' };
    try { return { expansion: props.expandComposite(composite), expansionError: '' }; }
    catch (error) { return { expansionError: error instanceof Error ? error.message : '无法展开实际组件。' }; }
  }, [composite, props.expandComposite]);
  const expandedSolution = useMemo(() => expansion ? { ...solution, agents: [{ ...solution.agents[0]!, flow: expansion.flow }] } : undefined, [solution, expansion]);
  const expandedScope = useMemo(() => ({ definitions, visibleNodeIds: expansion?.flow.nodes.map(n => n.id) ?? [], editablePorts: [] }), [definitions, expansion]);
  const expandedNodes = useMemo(() => runtime && expanded && expansion ? Object.fromEntries(expansion.flow.nodes.map(child => {
    const ids = new Set(projection?.sourceMap.entries.filter(e => e.userNodeId === expanded && e.componentPath.includes(`${expanded}/${child.id}`)).map(e => e.nodeId));
    const activations = runtime.nodes[expanded]?.activations.filter(a => ids.has(a.runtimeNodeId)) ?? [];
    return [child.id, { activations, state: activations.length ? activationState(activations) : runtime.continuity === 'gap' ? 'unknown' as const : 'idle' as const }];
  })) : undefined, [runtime?.nodes, runtime?.continuity, expanded, expansion, projection?.sourceMap]);
  const expandedRuntime: RuntimeProjection | undefined = runtime && expandedNodes ? { ...runtime, pathEvidence: 'unavailable', dataEdges: [], controlEdges: [], nodes: expandedNodes } : undefined;
  const state = observation?.state?.connection.runId === observation?.runId ? observation?.state : undefined;
  const names = componentNames(solution);
  return <section ref={root} className="session-kernel" aria-label="Session 内核" onDoubleClick={event => { const id = (event.target as HTMLElement).closest<HTMLElement>('[data-node-id]')?.dataset.nodeId; if (id && flow.nodes.some(node => node.id === id && node.kind === 'llm.call')) props.onConfigureModel?.(id); }}>
    <header className="session-kernel-heading"><div><small>第 {props.round} 轮 · 接线</small><h1>把会话组件接进循环</h1><p>这是你在第四关搭好的循环。每一轮会多出新的会话组件，按提示把它接好。</p></div><span>{locked ? '运行中，暂时不能改' : '可以编辑'}</span></header>
    {dev && <details className="session-metadata"><summary>本轮能力与真实端口</summary>{definitions.filter(d => flow.nodes.some(n => n.kind === d.id && n.version === d.version && scope.visibleNodeIds.includes(n.id))).map(d => <article key={`${d.id}@${d.version}`}><h3>{d.title}</h3><p>{d.id}@{d.version} · {d.description}</p><p>输入：{d.inputs.map(p => `${p.name} (${p.dataType}${p.required ? '，必需' : '，可选'})`).join(' / ') || '无'}</p><p>输出：{d.outputs.map(p => `${p.name} (${p.dataType})`).join(' / ') || '无'}</p><p>控制出口：{d.exits.join(' / ')}</p></article>)}</details>}
    {props.onConfigureModel && <nav className="session-model-connections" aria-label="模型实例连接">{flow.nodes.filter(node => node.kind === 'llm.call').map(node => <button key={node.id} data-configure-model={node.id} onClick={() => props.onConfigureModel?.(node.id)}>连接模型 · {names[node.id]}</button>)}</nav>}
    {props.hint && <section className="session-explanation" aria-label="这一轮要接的线"><strong>这一轮要接的线</strong><ul>{props.hint.map(line => <li key={line}>{line}</li>)}</ul></section>}
    {notice && <p role="alert">{notice}</p>}
    {dev && runtime && <p className="session-path-evidence">{runtime.source === 'history' ? '历史运行 · ' : ''}{runtime.connection === 'connected' ? '节点状态来自运行事件。' : '观察连接暂不可用；节点活动待确认。'} 当前会话记录未提供精确路径证据，连线保持中性。</p>}
    <LoopEditor interactionSuspended={props.interactionSuspended ?? false} solution={solution} scope={scope} diagnostics={diagnostics} readOnly={locked} running={Boolean(props.active)} runtime={runtime} decorationVisible={props.decorationVisible} title="循环和会话组件" flashKinds={props.flashKinds} onFlashed={props.onFlashed} intro={props.intro} reveal={props.reveal} {...(props.editorState ? { editorState: props.editorState } : {})} {...(props.onEditorStateChange ? { onEditorStateChange: props.onEditorStateChange } : {})} onChange={next => {
      if (locked) return;
      try { props.onCommand(wiringCommand(solution, next, scope)); setNotice(''); } catch (error) { setNotice(error instanceof Error ? error.message : '没保存上，请再试一次。'); }
    }} />
    {flow.nodes.some(n => definitions.some(d => d.id === n.kind && d.version === n.version && d.kind === 'composite')) && <div className="actions">{flow.nodes.filter(n => definitions.some(d => d.id === n.kind && d.version === n.version && d.kind === 'composite')).map(n => <button key={n.id} disabled={!props.expandComposite} aria-expanded={expanded === n.id} onClick={() => setExpanded(expanded === n.id ? null : n.id)}>{expanded === n.id ? '收起' : '展开查看'}：{names[n.id]}</button>)}</div>}
    {dev && <div className="session-inspect"><section><h2>诊断与详情定位</h2><p aria-live="polite">{selected ? `当前位置：${selected.nodeId}${selected.port ? `.${selected.port}` : ''}` : '选择诊断或节点，定位实际投影。'}</p><nav aria-label="节点定位">{flow.nodes.filter(n => scope.visibleNodeIds.includes(n.id)).map(n => <button key={n.id} onClick={() => locate({ nodeId: n.id })}>{n.id}</button>)}</nav>{diagnostics.map((d, i) => <button className="session-diagnostic" key={i} disabled={!d.nodeId} onClick={() => d.nodeId && locate({ nodeId: d.nodeId, ...(d.path.includes('inputs') && typeof d.path.at(-1) === 'string' ? { port: String(d.path.at(-1)) } : {}) })}>{d.code} · {d.nodeId} · {d.path.join('.')}<br />{d.message}</button>)}
    </section><section aria-label="真实运行状态"><h2>运行事实</h2>{observation ? <><p>Run：{observation.runId} · {state?.status ?? '仅有轨迹'}</p>{events.filter(e => ['node.started', 'node.completed', 'diagnostic'].includes(e.type)).map(e => <p key={e.eventId}>{e.type} · <button onClick={() => e.nodeId && locate({ nodeId: e.nodeId })}>{e.nodeId ?? 'Run'}</button> · activation {e.activationId ?? '—'} {e.type === 'diagnostic' ? e.payload.message : e.type === 'node.completed' ? `出口 ${e.payload.exit}` : ''}</p>)}{observation.calls.filter(c => c.runId === observation.runId).map(c => <p key={c.callId}>call {c.callId} · activation {c.activationId} · {c.kind} / {c.status} / {c.origin}</p>)}</> : <p>没有注入运行证据；不推断执行状态。</p>}</section></div>}
    {expansionError && <p role="alert">{expansionError}</p>}
    {expandedSolution && <LoopEditor title={`${names[expanded!] ?? '组件'}里面的接线`} solution={expandedSolution} scope={expandedScope} diagnostics={[]} runtime={expandedRuntime} decorationVisible={props.decorationVisible} readOnly onChange={() => undefined} />}
    {dev && projection && <details className="session-code" ref={code}><summary>只读执行代码 · authoring 当前方案投影</summary><pre aria-label="Session 只读代码">{projection.code.split('\n').map((line, index) => { const matches = projection.sourceMap.entries.some(e => (e.nodeId === selected?.nodeId || e.userNodeId === selected?.nodeId) && e.code && index + 1 >= e.code.startLine && index + 1 <= e.code.endLine); return <span key={index} id={`${uid}-line-${index + 1}`} tabIndex={-1} data-selected={matches}><i>{index + 1}</i>{line}{'\n'}</span>; })}</pre></details>}
    {props.renderSettings && <fieldset disabled={locked} className="session-settings"><legend>运行设置</legend>{props.renderSettings({ readOnly: locked })}</fieldset>}
  </section>;
}
