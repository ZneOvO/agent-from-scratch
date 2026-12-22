import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Diagnostic, DraftSolution, SourceMap } from '@agent-learning/contracts';
import { canEdit, connect, definitionFor, describeRef, disconnect, portKey, samePort, setPredicate } from './adapter';
import type { LoopScope, Port } from './adapter';
import { createLoopEditorState, visibleSelection } from './editor-state';
import type { LoopEditorState } from './editor-state';
import { componentNames, contextSettingText, loopDiagnosticText, sourceText } from './names';
import './loop.css';
import { ComponentIcon } from '../sharedcanvas/ComponentGraphic';
import { Icon } from '../../ui/Icon';
import { isDataOnlyKind } from '../../../../../packages/capabilities/src';
import { componentAppearance, portName } from '../sharedcanvas/visual-model';
import { runtimeStateLabel } from '../../workspace/runtime-projection';
import type { RuntimeProjection } from '../../workspace/runtime-projection';
import { useRuntimeDecoration } from '../use-runtime-decoration';
import { useShowDevInfo } from '../../ui/dev-info';
import { boundaryPorts, DEFAULT_GROUP_NAME, expandFor, flowLinks, GROUP_NAME_LIMIT, groupOf, groupProblem, mergeGroup, pruneGroups, renameGroup, setCollapsed, ungroup } from '../groups';
import type { EditorGroup, GroupPort } from '../groups';

export interface LoopEditorProps {
  solution: DraftSolution;
  scope: LoopScope;
  diagnostics: readonly Diagnostic[];
  onChange: (solution: DraftSolution) => void;
  /** Controlled presentation state; use with onEditorStateChange for saved/restored drafts. */
  editorState?: LoopEditorState;
  onEditorStateChange?: (state: LoopEditorState) => void;
  readOnly?: boolean; interactionSuspended?: boolean;
  /** When running, the caller supplies the fixed run solution. Editing is locked. */
  running?: boolean;
  /** Current run only; supplied by the observer, never inferred from the editable graph. */
  activities?: Readonly<Record<string, readonly string[]>>;
  runtime?: RuntimeProjection | undefined;
  decorationVisible?: boolean | undefined;
  title?: string;
  /** Supply only the projection compiled from this exact solution, never an older draft. */
  projection?: { code: string; sourceMap: SourceMap };
  /** 介绍页看完，这几种组件在图上闪一下（访谈记录意见 5）。闪完调 onFlashed。 */
  flashKinds?: readonly string[] | undefined;
  onFlashed?: (() => void) | undefined;
  /** 有介绍页的组件，标题旁放“看介绍”，再看一遍那一页。 */
  intro?: { has(kind: string): boolean; show(kind: string): void } | undefined;
  /** 引导这一轮还要接线的组件（执行线的出口、入口也算）。它们在收起的组里，就先替学习者展开。 */
  reveal?: readonly string[] | undefined;
}
const idle = '先点一个输出端口或方的出口，再点要接到的输入端口或“进入”。';
/** 收起的组卡片上显示哪个状态：组里有一样在动，卡片就算在动。 */
const STATE_ORDER = ['failed', 'running', 'receiving', 'interrupted', 'unknown', 'completed', 'idle'] as const;
/** 收起的组卡片上的口，换回组里那样组件自己的端口：按钮用同一个，线照样接在它上面。 */
const groupPort = (port: GroupPort): Port => ({ nodeId: port.nodeId, kind: port.direction === 'input' ? (port.control ? 'entry' : 'input') : (port.control ? 'exit' : 'output'), port: port.port });

export function LoopEditor({ solution, scope, diagnostics, onChange, editorState, onEditorStateChange, readOnly = false, interactionSuspended = false, running = false, activities = {}, runtime, decorationVisible, title = '循环和会话组件', projection, flashKinds, onFlashed, intro, reveal }: LoopEditorProps) {
  const decoration = useRuntimeDecoration() && decorationVisible !== false;
  const dev = useShowDevInfo();
  const locked = readOnly || running || interactionSuspended;
  const [cancelled, setCancelled] = useState(false);
  useLayoutEffect(() => { if (interactionSuspended) setCancelled(true); }, [interactionSuspended]);
  const [localState, setLocalState] = useState(createLoopEditorState);
  const presentation = editorState ?? localState;
  const [dismissed, setDismissed] = useState<LoopEditorState | null>(null);
  const selected = cancelled || presentation === dismissed ? null : visibleSelection(presentation, solution, scope);
  const { order, showData } = presentation;
  const replace = cancelled || presentation === dismissed ? false : presentation.selected && !selected ? false : presentation.replace;
  const changePresentation = (patch: Partial<LoopEditorState>) => {
    if (interactionSuspended) return;
    setCancelled(false);
    const next = { ...presentation, selected, replace, ...patch };
    if (!editorState) setLocalState(next);
    onEditorStateChange?.(next);
  };
  const [notice, setNotice] = useState(idle);
  const canvas = useRef<HTMLDivElement>(null);
  const endpoints = useRef(new Map<string, HTMLButtonElement>());
  const [paths, setPaths] = useState<{ d: string; data: boolean; from: string; to: string }[]>([]);
  /** The two ports just joined, while their confirmation plays. A data reference has no port of its own. */
  const [landed, setLanded] = useState<{ from: string | null; to: string } | null>(null);
  const uid = useId();
  const flow = solution.agents[0]?.flow;
  const names = useMemo(() => ({ ...componentNames(solution), ...scope.labels }), [solution, scope.labels]);
  const kindOf = (nodeId: string) => flow?.nodes.find(n => n.id === nodeId)?.kind;
  // 要闪的组件先滚到看得见的地方。
  const flashing = flashKinds?.join(' ') ?? '';
  useEffect(() => {
    const node = flashing ? flow?.nodes.find(item => flashKinds!.includes(item.kind)) : undefined;
    if (node) document.getElementById(`${uid}-${node.id}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [flashing]);
  const label = (nodeId: string, port: string) => portName(kindOf(nodeId), port);
  const place = (ids: readonly string[] | undefined, id: string) => { const index = ids?.indexOf(id) ?? -1; return index < 0 ? 999 : index; };
  const nodes = [...(flow?.nodes ?? [])].filter(n => scope.visibleNodeIds.includes(n.id)).sort((a, b) => place(order, a.id) - place(order, b.id) || place(scope.order, a.id) - place(scope.order, b.id));
  // 合组（接线和合组细案第五节）：只改这一页的样子，存在编辑状态里，不进方案。这一轮看不见的组件不算在组里显示。
  const savedGroups = presentation.groups ?? [];
  const groups = pruneGroups(savedGroups, scope.visibleNodeIds);
  const groupsKey = JSON.stringify(groups.map(group => [group.id, group.collapsed, group.nodeIds]));
  const links = useMemo(() => flowLinks(flow, new Set(scope.visibleNodeIds)), [flow, scope.visibleNodeIds]);
  const [picked, setPicked] = useState<readonly string[]>([]);
  const [naming, setNaming] = useState<{ groupId?: string; name: string } | null>(null);
  const connectedPort = (p: Port) => p.kind === 'input' ? Boolean(flow?.nodes.find(n => n.id === p.nodeId)?.inputs[p.port]) : p.kind === 'exit' ? Boolean(flow?.edges.some(e => e.from === p.nodeId && e.exit === p.port)) : false;
  // 引导要接的端口在收起的组里，先替学习者展开（第五节）。
  const waiting = [...(scope.pendingPorts ?? []).filter(port => !connectedPort(port)).map(port => port.nodeId), ...(reveal ?? [])];
  const hiding = JSON.stringify(groups.filter(group => group.collapsed && group.nodeIds.some(id => waiting.includes(id))).map(group => group.id));
  useEffect(() => {
    if (locked || hiding === '[]') return;
    const { groups: next, expanded } = expandFor(savedGroups, waiting);
    if (!expanded.length) return;
    changePresentation({ groups: [...next] }); setNotice('要接的端口在组里，先替您展开了。');
  }, [hiding, locked]);
  useLayoutEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const measure = () => {
      const box = el.getBoundingClientRect();
      const result: typeof paths = [];
      const add = (a: Port, b: Port, data: boolean) => {
        const from = endpoints.current.get(portKey(a))?.getBoundingClientRect();
        const to = endpoints.current.get(portKey(b))?.getBoundingClientRect();
        if (!from || !to) return;
        const x1 = from.right - box.left, y1 = from.top + from.height / 2 - box.top;
        const x2 = to.left - box.left, y2 = to.top + to.height / 2 - box.top;
        const bend = Math.max(24, Math.abs(y2 - y1) / 8);
        result.push({ data, from: portKey(a), to: portKey(b), d: `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}` });
      };
      for (const edge of flow?.edges ?? []) add({ nodeId: edge.from, kind: 'exit', port: edge.exit }, { nodeId: edge.to, kind: 'entry', port: 'enter' }, false);
      if (showData) for (const node of flow?.nodes ?? []) for (const [port, ref] of Object.entries(node.inputs)) if (ref.kind === 'output') add({ nodeId: ref.nodeId, kind: 'output', port: ref.port }, { nodeId: node.id, kind: 'input', port }, true);
      setPaths(result);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    for (const button of endpoints.current.values()) observer.observe(button);
    return () => observer.disconnect();
  }, [flow, scope, order, showData, groupsKey]);
  const cancel = () => { setDismissed(presentation); changePresentation({ selected: null, replace: false }); setNotice('已取消。'); };
  const edit = (operation: () => DraftSolution) => {
    if (locked) return false;
    try { onChange(operation()); changePresentation({ selected: null, replace: false }); setNotice('已改好。开始运行前会再检查一遍。'); return true; }
    catch (error) { setNotice(error instanceof Error ? error.message : '这两个端口接不上。'); return false; }
  };
  const pick = (port: Port) => {
    if (locked) return;
    if (port.kind === 'output' || port.kind === 'exit') {
      const source = visibleSelection({ ...presentation, selected: { ...port, kind: port.kind } }, solution, scope);
      if (!source) return;
      changePresentation({ selected: source }); setNotice(`已选“${names[port.nodeId]}”的“${label(port.nodeId, port.port)}”。再点要接到的端口；点别的输出端口可以改选。`);
    }
    else if (selected) { if (edit(() => connect(solution, scope, selected, port, replace))) setLanded({ from: 'referenceId' in selected ? null : portKey(selected), to: portKey(port) }); }
    else setNotice('先点输出端口或方的出口，再点这里。');
  };
  /** owner：收起的组卡片上，端口前面写是组里哪样组件的。 */
  const portButton = (p: Port, detail?: string, owner?: string) => {
    if (scope.visiblePorts && !scope.visiblePorts.some(x => samePort(x, p))) return null;
    const connected = connectedPort(p);
    const pending = !connected && scope.pendingPorts?.some(x => samePort(x, p));
    const active = selected && !('referenceId' in selected) && samePort(selected, p);
    const note = [dev ? `${p.port}${detail ? ` · ${detail}` : ''}` : '', pending ? '待接线' : ''].filter(Boolean).join(' · ');
    return <button type="button" className={`loop-port ${p.kind} ${pending ? 'pending' : ''}`} key={portKey(p)}
      ref={el => { if (el) endpoints.current.set(portKey(p), el); else endpoints.current.delete(portKey(p)); }}
      disabled={locked || !canEdit(scope, p)} aria-pressed={Boolean(active)} data-landed={landed?.from === portKey(p) || landed?.to === portKey(p)} aria-label={`${p.nodeId} ${p.kind} ${p.port}`}
      onClick={() => pick(p)}><span className="loop-dot" /><span>{owner && `${owner} · `}{label(p.nodeId, p.port)}{note && <small>{note}</small>}</span></button>;
  };
  const remove = (p: Port) => <button type="button" disabled={locked || !canEdit(scope, p)} aria-label={`断开 ${p.nodeId}.${p.port}`} onClick={() => edit(() => disconnect(solution, scope, p))}>断开</button>;
  const nameOf = (nodeId: string) => names[nodeId] ?? definitionFor(solution, scope, nodeId)?.title ?? kindOf(nodeId) ?? nodeId;
  const togglePick = (nodeId: string, on: boolean) => setPicked(list => on ? [...list.filter(id => id !== nodeId), nodeId] : list.filter(id => id !== nodeId));
  const chosen = picked.filter(id => scope.visibleNodeIds.includes(id) && !groupOf(groups, id));
  const startMerge = () => {
    if (locked) return;
    const problem = groupProblem(savedGroups, chosen, links, Object.fromEntries(chosen.map(id => [id, nameOf(id)])));
    if (problem) { setNotice(problem); return; }
    setNaming({ name: '' });
  };
  const finishNaming = () => {
    if (!naming || locked) return;
    const name = naming.name.trim() || DEFAULT_GROUP_NAME;
    if (naming.groupId) { changePresentation({ groups: renameGroup(savedGroups, naming.groupId, name) }); setNotice(`已改名为“${name}”。`); }
    else { changePresentation({ groups: mergeGroup(savedGroups, chosen, name) }); setPicked([]); setNotice(`已合成一组“${name}”。点“展开”可以看里面，合不合运行结果都一样。`); }
    setNaming(null);
  };
  const openGroup = (group: EditorGroup, open: boolean) => { changePresentation({ groups: setCollapsed(savedGroups, group.id, !open) }); setNotice(open ? `已展开“${group.name}”。点框上的“收起”可以收回去。` : `已收起“${group.name}”。`); };
  const dropGroup = (group: EditorGroup) => { if (locked) return; changePresentation({ groups: ungroup(savedGroups, group.id) }); setNotice(`已拆开“${group.name}”，组件和线都没变。`); };
  const groupActions = (group: EditorGroup, open: boolean) => <>
    <button type="button" onClick={() => openGroup(group, !open)}>{open ? '收起' : '展开'}</button>
    <button type="button" disabled={locked} onClick={() => setNaming({ groupId: group.id, name: group.name })}>改名</button>
    <button type="button" disabled={locked} onClick={() => dropGroup(group)}>拆开</button>
  </>;
  const nodeCard = (node: (typeof nodes)[number], index: number) => {
    const def = definitionFor(solution, scope, node.id);
    const errors = diagnostics.filter(d => d.nodeId === node.id);
    const appearance = componentAppearance(node.kind);
    const fact = runtime?.nodes[node.id];
    const state = fact?.state ?? (activities[node.id]?.length ? 'running' : 'idle');
    return <article key={node.id} className={`loop-node tone-${appearance.tone} ${errors.length ? 'has-diagnostic' : ''}`} data-state={state} data-node-id={node.id} data-activation-ids={fact?.activations.filter(a => a.state === 'running' || a.state === 'receiving').map(a => a.activationId).join(' ') ?? activities[node.id]?.join(' ') ?? ''} data-observed-activations={fact?.activations.length ?? 0} data-flash={flashKinds?.includes(node.kind) || undefined} id={`${uid}-${node.id}`}>
      <header>{!locked && !groupOf(groups, node.id) && <label className="loop-pick"><input type="checkbox" checked={picked.includes(node.id)} onChange={e => togglePick(node.id, e.target.checked)} aria-label={`选中 ${nameOf(node.id)}`} />选中</label>}<span className="loop-icon" aria-hidden="true"><ComponentIcon kind={node.kind} /></span><div><h3>{names[node.id] ?? def?.title ?? node.kind}</h3><p className="loop-purpose">{appearance.caption}</p>{contextSettingText(node) && <p className="loop-purpose">{contextSettingText(node)}</p>}</div>{intro?.has(node.kind) && <button type="button" className="loop-meet" onClick={() => intro.show(node.kind)}>看介绍</button>}</header>
      {isDataOnlyKind(node.kind)
        ? <p className="loop-control loop-data-only">只给数据，不接执行线：谁要用它，它就在谁动手前现做一份。</p>
        : <div className="loop-control">{portButton({ nodeId: node.id, kind: 'entry', port: 'enter' })}{def?.exits.map(exit => portButton({ nodeId: node.id, kind: 'exit', port: exit }))}</div>}
      <div className="loop-port-columns"><div><h4>数据输入</h4>{def?.inputs.map(p => portButton({ nodeId: node.id, kind: 'input', port: p.name }, p.dataType))}</div><div><h4>数据输出</h4>{def?.outputs.map(p => portButton({ nodeId: node.id, kind: 'output', port: p.name }, p.dataType))}</div></div>
      {scope.predicates?.[node.id] && <label className="loop-condition">分支条件<select aria-label={`${node.id} 分支条件`} disabled={locked} value={scope.predicates[node.id]!.find(p => JSON.stringify(p.config) === JSON.stringify(node.config))?.id ?? ''} onChange={e => edit(() => setPredicate(solution, scope, node.id, e.target.value))}><option value="" disabled>选择条件</option>{scope.predicates[node.id]!.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>}
      <details><summary>输入来自哪里 · {Object.keys(node.inputs).length}</summary>{Object.entries(node.inputs).map(([p, ref]) => <p className="loop-source-detail" key={p}><strong>{label(node.id, p)}{dev && ` (${p})`}</strong><span>{sourceText(solution, ref)}{dev && ` · ${describeRef(ref)}`}</span>{remove({ nodeId: node.id, kind: 'input', port: p })}</p>)}</details>
      {errors.map((d, i) => <p className="loop-error" key={i}>{dev && <>{d.code} · {d.path.join('.')}<br /></>}{loopDiagnosticText(d, solution)}</p>)}
      <button type="button" className="loop-reorder" disabled={index === 0} onClick={() => { const ids = nodes.map(n => n.id); [ids[index - 1], ids[index]] = [ids[index]!, ids[index - 1]!]; changePresentation({ order: ids }); }}>上移</button>
      <div className="loop-activity" title={dev ? fact?.activations.map(a => `${a.activationId} · ${a.state}`).join('\n') : undefined}><span className="loop-activity-dot" aria-hidden="true" />{state === 'failed' ? runtimeStateLabel[state] : errors.length ? '需要修改' : runtimeStateLabel[state]}<small>{fact?.activations.length ? `执行了 ${fact.activations.length} 次` : dev ? node.id : ''}</small></div>
    </article>;
  };
  // 组的成员挨着排，放在第一个成员的位置上。
  type Block = { kind: 'node'; node: (typeof nodes)[number]; index: number } | { kind: 'group'; group: EditorGroup; members: { node: (typeof nodes)[number]; index: number }[] };
  const blocks: Block[] = [];
  nodes.forEach((node, index) => {
    const group = groupOf(groups, node.id);
    if (!group) { blocks.push({ kind: 'node', node, index }); return; }
    const block = blocks.find(item => item.kind === 'group' && item.group.id === group.id);
    if (block?.kind === 'group') block.members.push({ node, index });
    else blocks.push({ kind: 'group', group, members: [{ node, index }] });
  });
  const groupCard = (group: EditorGroup, members: { node: (typeof nodes)[number] }[]) => {
    const { inputs, outputs } = boundaryPorts(group, links);
    const ids = members.map(member => member.node.id);
    const states = ids.map(id => runtime?.nodes[id]?.state ?? (activities[id]?.length ? 'running' : 'idle'));
    const state = STATE_ORDER.find(item => states.includes(item)) ?? 'idle';
    const errors = diagnostics.filter(d => d.nodeId && ids.includes(d.nodeId));
    const button = (port: GroupPort) => portButton(groupPort(port), undefined, nameOf(port.nodeId));
    return <article key={`group:${group.id}`} className={`loop-node loop-group-card ${errors.length ? 'has-diagnostic' : ''}`} data-state={state} data-group-id={group.id} aria-label={`组“${group.name}”，收起着`} onDoubleClick={event => { if (!(event.target as HTMLElement).closest('button, input, select')) openGroup(group, true); }}>
      <header className="loop-group-title"><Icon name="folder" size={20} /><h3>{group.name}</h3><span>{members.length} 样组件</span></header>
      <ul className="loop-group-members" aria-label="组里的组件">{members.map(({ node }) => <li key={node.id} className={`tone-${componentAppearance(node.kind).tone}`}><span aria-hidden="true"><ComponentIcon kind={node.kind} /></span>{nameOf(node.id)}</li>)}</ul>
      <div className="loop-port-columns"><div><h4>接进来的</h4>{inputs.map(button)}</div><div><h4>接出去的</h4>{outputs.map(button)}</div></div>
      {!!errors.length && <p className="loop-error">组里有 {errors.length} 处需要修改，展开看看。</p>}
      <div className="loop-group-actions">{groupActions(group, false)}</div>
      <div className="loop-activity"><span className="loop-activity-dot" aria-hidden="true" />{state === 'failed' ? runtimeStateLabel[state] : errors.length ? '需要修改' : runtimeStateLabel[state]}</div>
    </article>;
  };
  const selectedName = selected && ('referenceId' in selected ? scope.references?.find(r => r.id === selected.referenceId)?.label : `“${names[selected.nodeId]}”的“${label(selected.nodeId, selected.port)}”`);
  return <section className="loop-editor" data-decoration={decoration} aria-label={title} onAnimationEnd={event => { if (event.animationName === 'loop-port-land') setLanded(null); else if (event.animationName === 'loop-node-flash') onFlashed?.(); }} onKeyDown={event => { if (event.key === 'Escape' && (selected || replace)) { event.stopPropagation(); cancel(); } }}>
    <header className="loop-header"><div><h2>{title}</h2></div><span className="loop-badge">{running ? '运行中，不能编辑' : readOnly ? '只能查看' : '没接完也会自动保存'}</span></header>
    <div className="loop-toolbar"><label><input type="checkbox" checked={showData} onChange={e => changePresentation({ showData: e.target.checked })} />显示数据线</label><span>实线是执行线，虚线是数据线</span><button type="button" disabled={locked || !selected} onClick={cancel}>取消选择（Esc）</button><label><input type="checkbox" disabled={locked} checked={replace} onChange={e => changePresentation({ replace: e.target.checked })} />更换已有连接</label><button type="button" className="loop-group-merge" disabled={locked || chosen.length < 2} onClick={startMerge}>合成一组{chosen.length ? `（已选 ${chosen.length} 样）` : ''}</button></div>
    {naming && !locked && <form className="loop-group-naming" onSubmit={event => { event.preventDefault(); finishNaming(); }} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setNaming(null); } }}><label>{naming.groupId ? '新名字' : '这一组叫什么'}<input autoFocus maxLength={GROUP_NAME_LIMIT} placeholder={DEFAULT_GROUP_NAME} value={naming.name} onChange={event => setNaming({ ...naming, name: event.target.value })} /></label><button type="submit">{naming.groupId ? '改名' : '合成一组'}</button><button type="button" onClick={() => setNaming(null)}>取消</button></form>}
    <p className="loop-status" role="status" aria-live="polite">{locked ? '现在不能编辑，可以查看所有连线。' : notice}</p>
    {!locked && selected && <p className="loop-selection">已选：{selectedName}。<button type="button" onClick={cancel}>取消选择（Esc）</button></p>}
    {!!scope.references?.length && <div className="loop-sources" aria-label="允许的数据来源">{scope.references.map(r => <button key={r.id} disabled={locked} type="button" aria-pressed={selected && 'referenceId' in selected ? selected.referenceId === r.id : false} onClick={() => { changePresentation({ selected: { referenceId: r.id } }); setNotice(`已选“${r.label}”。再点要接到的数据输入端口。`); }}>{r.label}{dev && <small>{describeRef(r.ref)}</small>}</button>)}</div>}
    <div className="loop-layout"><div className="loop-canvas" ref={canvas}>
      <svg className="loop-wires" aria-hidden="true"><defs><marker id={`${uid}-arrow`} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6" style={{ fill: 'var(--tone-control)' }} /></marker></defs>{paths.map((p, i) => <path key={i} d={p.d} className={p.data ? 'is-data' : ''} data-landed={landed?.from === p.from && landed.to === p.to} markerEnd={`url(#${uid}-arrow)`} />)}</svg>
      {blocks.map(block => block.kind === 'node' ? nodeCard(block.node, block.index) : block.group.collapsed ? groupCard(block.group, block.members) : <div key={`group:${block.group.id}`} className="loop-group" role="group" aria-label={`组“${block.group.name}”`} data-group-id={block.group.id}>
        <div className="loop-group-head"><Icon name="folder" size={18} /><strong>{block.group.name}</strong><span>{block.members.length} 样组件</span>{groupActions(block.group, true)}</div>
        {block.members.map(member => nodeCard(member.node, member.index))}
      </div>)}
      {!nodes.length && <p>这一轮没有可以显示的组件。</p>}
    </div><aside className="loop-connections" aria-label="真实方案连线"><h3>执行线</h3><p>每个出口只能接一个组件。</p>{(flow?.edges ?? []).filter(e => scope.visibleNodeIds.includes(e.from) || scope.visibleNodeIds.includes(e.to)).map((edge, i) => <div className="loop-edge" key={`${edge.from}-${edge.exit}-${i}`}><span><b>{names[edge.from] ?? edge.from}</b> · {label(edge.from, edge.exit)}<br /><span aria-hidden="true">↳ </span>{names[edge.to] ?? edge.to}</span>{remove({ nodeId: edge.from, kind: 'exit', port: edge.exit })}</div>)}<h3>需要修改 · {diagnostics.length}</h3>{diagnostics.length ? diagnostics.map((d, i) => <div className="loop-diagnostic" key={i}>{d.nodeId && nodes.some(n => n.id === d.nodeId) && <a href={`#${uid}-${d.nodeId}`}>{names[d.nodeId]}</a>}{dev && <><code>{d.code}</code><small>{d.path.join('.')}</small></>}<p>{loopDiagnosticText(d, solution)}</p></div>) : <p>暂时没发现问题。</p>}</aside></div>
    {dev && projection && <details className="loop-projection"><summary>只读执行代码 · 当前方案编译投影</summary><nav aria-label="代码节点定位">{projection.sourceMap.entries.filter(e => e.code).map((entry, i) => <a key={i} href={`#${uid}-code-${entry.code!.startLine}`}>{entry.userNodeId} · 第 {entry.code!.startLine} 行</a>)}</nav><pre tabIndex={0} aria-label="只读执行代码">{projection.code.split('\n').map((line, i) => <span key={i} id={`${uid}-code-${i + 1}`}><i>{i + 1}</i>{line}{'\n'}</span>)}</pre></details>}
    <footer className="loop-help"><strong>怎么接线</strong><p>先点输出端口或方的出口，再点要接到的端口。也可以用 Tab 移动、Enter 选择、Esc 取消。要断开，点“输入来自哪里”或右边执行线旁的“断开”。要换一根线，勾上“更换已有连接”再接。“上移”只改排列顺序。没接完也会自动保存，但不会帮你补线。</p></footer>
  </section>;
}
