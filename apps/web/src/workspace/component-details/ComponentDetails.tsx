import { CANVAS_CURRENT_BUDGET, MAX_MODEL_OUTPUT_TOKENS, NEW_MODEL_OUTPUT_TOKENS } from '@agent-learning/contracts';
import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { ContentRef, JsonValue } from '@agent-learning/contracts';
import { TEACHING_COMPONENTS } from '../../../../../packages/capabilities/src';
import type { CanvasDocument } from '../../editor/sharedcanvas/state';
import { ComponentIcon } from '../../editor/sharedcanvas/ComponentGraphic';
import { componentAppearance, componentTitle, portName } from '../../editor/sharedcanvas/visual-model';
import { HelpTip } from '../../ui/HelpTip';
import type { HelpTopic } from '../../ui/help-text';
import { useShowDevInfo } from '../../ui/dev-info';
import { BranchChoice, Conversation, MessageList, nodeName, PortValues, ToolCallView, ToolSummary, WireList } from './learner-views';
import type { ComponentDetailsTab } from '../../editor/sharedcanvas/visual-model';
import { applyConfigurationCommit, configurationDraft, configurationRequest, withConnectionCommit } from './configuration';
import type { ConfigurationCommitRequest, ConfigurationCommitResult, ConfigurationDraft, SharedConfigurationSummary, SharedSettingsSection } from './configuration';
import { Icon } from '../../ui/Icon';
import { guidedLevel } from '../../levels/canvas';
import { Done } from '../../ui/Done';
import { useExit } from '../../ui/motion';
import { useEmployee } from '../../story';
import type { DetailActivation, DetailContentResponse, RunDetailModel } from './run-detail-model';
import { visibleBinding } from './run-detail-model';
import { StructuredValue } from './StructuredValue';
import { CanvasCredentialPanel } from '../../components/CanvasCredentialPanel';
import type { CanvasCredentialPanelProps, ConnectionCommitReceipt } from '../../components/CanvasCredentialPanel';
import type { CanvasConnectionController, ConnectionSnapshot } from '../../credentials/connection-controller';
import '../../workshop-tokens.css';
import './component-details.css';

export interface ComponentDetailsProps {
  documentKey: string; nodeId: string; document: CanvasDocument;
  shared: SharedConfigurationSummary; locked: boolean; view: RunDetailModel;
  initialTab?: ComponentDetailsTab;
  /** Explicit old-record context after a preflight that produced no Run. */
  readContext?: string;
  /** One atomic request. The owner validates scope/lock/base and commits to its store/history. */
  onRequestCommit(request: ConfigurationCommitRequest): ConfigurationCommitResult | Promise<ConfigurationCommitResult>;
  onRequestSharedSettings?(section: SharedSettingsSection): void;
  onReadContent?(runId: string, ref: ContentRef): Promise<DetailContentResponse | null>;
  onLocateNode?(nodeId: string): void;
  /** Panel only: disconnect one wire from the “连线” list. */
  onRemoveEdge?(edgeId: string): void;
  onClose(): void;
  /** 这个组件有介绍页时，标题旁放“看介绍”，再看一遍导入时的那一页。 */
  onIntro?(): void;
  /** 'dialog' holds the page (level 5). 'panel' sits beside an editable canvas and never traps focus. */
  presentation?: 'dialog' | 'panel';
  /** Panel only: a new identity moves to its tab without remounting the draft. */
  request?: { tab: ComponentDetailsTab; /** 本轮详情里直接翻到“第几次”；turnStamp 每请求一次变一次，同一次也能再翻回去。 */ turn?: number; turnStamp?: number };
  /** Panel only: the tab the learner chose, so moving to another component can keep it. */
  onTabChange?(tab: ComponentDetailsTab): void;
  /** 本轮详情正摆着“第几次”；这次运行没执行到这个组件时是 null。引导用它知道学习者看没看到那一次。 */
  onTurnChange?(ordinal: number | null): void;
  /** Panel only: whether the fields differ from what is saved. */
  onDirtyChange?(dirty: boolean): void;
  /** 跟着任务走的关卡：本轮用户消息里装着哪封信。写了就代替“这次的问题”。 */
  /** 跟着任务走的关卡里的这封信。history 是这封信之前的聊天记录，练习和正式题都直接列出来，不让学习者去别处找。 */
  letter?: { title: string; scope: string; text: string; history?: unknown; write?: { label: string; run(): void } };
  /** Panel only: 离开时自动保存没存上，留下来说原因，让学习者接着改或者不要这次修改。 */
  leavePrompt?: { reason: string; discard(): void; stay(): void } | null;
  /** Panel only: 外面要离开这个组件（关掉、换一个、点运行）之前，用它把改动存上。存上了给 ''，没存上给原因。 */
  saver?: { current: (() => Promise<string>) | null };
  /** 画布上给这个组件标了“需检查”或“执行失败”的那几条：是哪条、怎么改。两页都看得到。 */
  issues?: readonly ComponentIssue[];
  connection?: Omit<CanvasCredentialPanelProps, 'disabled' | 'commit'> & {
    commit(request: ConfigurationCommitRequest, guard: { controller: CanvasConnectionController; snapshot: Readonly<ConnectionSnapshot> }): Promise<ConnectionCommitReceipt & { document?: CanvasDocument }>;
  };
}
export interface ComponentIssue { /** 运行时出的，不是画布检查查出来的。 */ run: boolean; /** 跑完以后核对出来的：不改也能再运行，只是还通不过。 */ judged?: boolean; title?: string; text: string; steps?: readonly string[] }
/** Mount only when inspecting a node. Changing scope/node intentionally resets local drafts;
 * polling the same selection does not remount fields or steal focus. */
export function ComponentDetails(props: ComponentDetailsProps) {
  return <DetailsSelection key={`${props.documentKey}:${props.nodeId}`} {...props} />;
}
function DetailsSelection(props: ComponentDetailsProps) {
  const currentNode = props.document.graph.nodes.find(n => n.id === props.nodeId);
  const node = currentNode ?? props.view.configuration?.node;
  const [base, setBase] = useState(() => structuredClone(props.document));
  const baseNode = base.graph.nodes.find(n => n.id === props.nodeId) ?? props.view.configuration?.node;
  const [draft, setDraft] = useState(() => baseNode ? configurationDraft(base, baseNode) : null);
  const [tab, setTab] = useState<ComponentDetailsTab>(props.initialTab ?? 'configuration');
  const [saving, setSaving] = useState(false), [message, setMessage] = useState('');
  const dialog = useRef<HTMLDialogElement>(null), firstTab = useRef<HTMLButtonElement>(null), secondTab = useRef<HTMLButtonElement>(null);
  const leavingPanel = useExit<HTMLElement>(), leavingDialog = useExit(dialog);
  const live = useRef(true), id = useId(), busy = props.locked || saving || !currentNode;
  const panel = props.presentation === 'panel';
  const devInfo = useShowDevInfo(), { name: staff } = useEmployee(false);
  useEffect(() => {
    live.current = true;
    const opener = globalThis.document.activeElement instanceof HTMLElement ? globalThis.document.activeElement : null;
    const modal = dialog.current;
    if (modal && !modal.open) modal.showModal();
    (props.initialTab === 'latest' ? secondTab : firstTab).current?.focus({ preventScroll: true });
    return () => {
      live.current = false; modal?.close();
      // A panel never held the page: hand focus back only when closing it left focus nowhere.
      const stranded = !globalThis.document.activeElement || globalThis.document.activeElement === globalThis.document.body;
      if (opener?.isConnected && (!panel || stranded)) opener.focus({ preventScroll: true });
    };
  }, []); // Selection is the stable key; callbacks/polling must not reopen the modal.
  const seenRequest = useRef(props.request);
  useEffect(() => {
    if (props.request && props.request !== seenRequest.current) { seenRequest.current = props.request; setTab(props.request.tab); }
  }, [props.request]);
  const dirty = Boolean(draft && baseNode && draftKey(draft) !== draftKey(configurationDraft(base, baseNode)));
  useEffect(() => { props.onDirtyChange?.(dirty); }, [dirty]);
  useEffect(() => () => props.onDirtyChange?.(false), []);
  // 每次渲染都换成最新的 apply；这个组件收起来时交还。
  const saver = props.saver;
  useEffect(() => { if (saver) saver.current = () => apply(true); });
  useEffect(() => () => { if (saver) saver.current = null; }, [saver]);
  // The canvas stays editable beside a panel. While nothing is typed here, follow what it now holds.
  const liveKey = currentNode ? savedKey(props.document, currentNode.id) : '';
  useEffect(() => {
    if (!panel || !currentNode || dirty || saving || savedKey(base, currentNode.id) === liveKey) return;
    const next = structuredClone(props.document);
    setBase(next); setDraft(configurationDraft(next, next.graph.nodes.find(n => n.id === currentNode.id)!));
  }, [liveKey, dirty, saving]);
  if (!node || !baseNode || !draft) return null;
  const component = TEACHING_COMPONENTS.find(c => c.kind === node.kind), appearance = componentAppearance(node.kind);
  const name = currentNode ? nodeName(props.document, node.id) : props.document.editorState.displayNames[node.id] || componentTitle(node.kind);
  const title = devInfo ? `${name} · ${node.id.slice(-8)}` : name;
  const update = (patch: Partial<typeof draft>) => { setDraft({ ...draft, ...patch }); setMessage(''); };
  const chooseTab = (next: ComponentDetailsTab) => { setTab(next); props.onTabChange?.(next); };
  // A modal must leave before another one opens; a panel can stay where it is.
  const openShared = (section: SharedSettingsSection) => { if (!panel) props.onClose(); props.onRequestSharedSettings?.(section); };
  /** 存上了给 ''，没存上给原因。`leaving` 是外面替学习者存的（关掉、换组件、点运行）：没存上就翻回“配置”页，让原因看得见。 */
  async function apply(leaving = false): Promise<string> {
    if (!baseNode || !draft || !currentNode) return '';
    const refuse = (reason: string) => { if (live.current) { setMessage(reason); if (leaving) chooseTab('configuration'); } return reason; };
    if (props.locked) return refuse('运行中，暂时不能修改。等这次运行结束再保存。');
    if (saving) return '正在保存，请稍候。';
    const request = configurationRequest(props.documentKey, base, baseNode, draft, props.shared.limits);
    if (typeof request === 'string') return refuse(request);
    setSaving(true); setMessage('');
    try {
      const result = await props.onRequestCommit(request);
      if (!result.ok) return refuse(result.message);
      if (!live.current) return '';
      const applied = applyConfigurationCommit(props.documentKey, base, request, false);
      setBase(applied); setDraft(configurationDraft(applied, applied.graph.nodes.find(n => n.id === request.nodeId)!));
      setMessage(SAVED); return '';
    } catch { return refuse('没有保存成功，请关掉这个组件再打开试试。'); }
    finally { if (live.current) setSaving(false); }
  }
  const shell = <div className="detail-shell">
      <header className="detail-heading"><span className="detail-emblem"><ComponentIcon kind={node.kind} /></span><div><h2 id={`${id}-title`} title={title}>{title}</h2><p>{appearance.caption}</p></div>{props.onIntro && <button type="button" className="detail-meet" onClick={props.onIntro}>看介绍</button>}<button className="detail-close" aria-label="关闭组件详情" title="关闭" onClick={props.onClose}><Icon name="close" /></button></header>
      {props.issues && props.issues.length > 0 && <section className="detail-issues" role="alert" aria-label="这个组件要处理的问题" data-kind={props.issues.some(issue => issue.run) ? 'run' : 'check'}>
        <strong>{props.issues.some(issue => issue.run) ? '这次运行在这个组件上出了问题' : props.issues.every(issue => issue.judged) ? `这次没通过，这个组件有 ${props.issues.length} 处要改` : `这个组件有 ${props.issues.length} 处要改，改好才能运行`}</strong>
        <ul>{props.issues.map((issue, index) => <li key={index}>{issue.title && <b>{issue.title}。</b>}{issue.text}{issue.steps && issue.steps.length > 0 && <ol>{issue.steps.map(step => <li key={step}>{step}</li>)}</ol>}</li>)}</ul>
      </section>}
      <div className="detail-tabs ui-tabs" role="tablist" aria-label="组件详情" onKeyDown={e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); const next = tab === 'configuration' ? 'latest' : 'configuration'; chooseTab(next); (next === 'configuration' ? firstTab : secondTab).current?.focus(); } }}>
        <button ref={firstTab} id={`${id}-configuration-tab`} role="tab" tabIndex={tab === 'configuration' ? 0 : -1} aria-selected={tab === 'configuration'} aria-controls={`${id}-configuration`} onClick={() => chooseTab('configuration')}>配置</button>
        <button ref={secondTab} id={`${id}-latest-tab`} role="tab" tabIndex={tab === 'latest' ? 0 : -1} aria-selected={tab === 'latest'} aria-controls={`${id}-latest`} onClick={() => chooseTab('latest')}>本轮详情</button>
      </div>
      <section className="detail-body" id={`${id}-configuration`} role="tabpanel" aria-labelledby={`${id}-configuration-tab`} hidden={tab !== 'configuration'}>
        {currentNode ? <>{props.locked && <p className="detail-intro"><strong className="detail-lock">运行中，暂时不能修改</strong></p>}
        {node.kind === 'llm.call' && props.connection && <CanvasCredentialPanel {...props.connection} disabled={busy} commit={async (selection, importTarget) => {
          const request = configurationRequest(props.documentKey, base, baseNode, draft, props.shared.limits);
          if (typeof request === 'string') return { ok: false, message: request };
          const connection = props.connection!;
          const currentBase = { ...base, ...(props.document.connectionSelections ? { connectionSelections: props.document.connectionSelections } : {}) };
          const change = withConnectionCommit(currentBase, request, selection, importTarget?.bindingId);
          const result = await connection.commit(change, { controller: connection.controller, snapshot: connection.controller.snapshot() });
          if (result.ok && live.current) { const applied = result.document ?? applyConfigurationCommit(props.documentKey, currentBase, change, false); setBase(applied); setDraft(configurationDraft(applied, applied.graph.nodes.find(n => n.id === change.nodeId)!)); }
          return result;
        }} />}
        {(node.kind === 'system.prompt' || node.kind === 'llm.call') && <fieldset className="detail-fields" disabled={busy}>
          {node.kind === 'llm.call' && <h3 className="detail-section-title">回复设置</h3>}
          {node.kind === 'system.prompt' && <label className="detail-wide"><span>系统提示<HelpTip topic="systemPrompt" /></span><small>最多 {props.shared.limits.maxSystemCodePoints} 字</small><textarea aria-label="系统提示" rows={6} value={draft.systemText} placeholder={`（还没写，现在发给模型的系统提示是空的）\n例如：你叫${staff}，在 AI 驿站接待客人。`} onChange={e => update({ systemText: e.target.value })} /></label>}
          {node.kind === 'llm.call' && <><label><span>单次回复上限<HelpTip topic="outputTokens" /></span><small>1–{draft.adoptOutputDefault ? MAX_MODEL_OUTPUT_TOKENS : props.shared.limits.maxOutputTokens} token</small><input type="number" aria-label="单次回复上限" min={1} max={draft.adoptOutputDefault ? MAX_MODEL_OUTPUT_TOKENS : props.shared.limits.maxOutputTokens} step={1} value={draft.maxOutputTokens} onChange={e => update({ maxOutputTokens: e.target.value })} /></label>{(base.budgetPolicy !== CANVAS_CURRENT_BUDGET || draft.maxOutputTokens !== String(NEW_MODEL_OUTPUT_TOKENS)) && <div className="detail-inline"><button type="button" onClick={() => update({ maxOutputTokens: String(NEW_MODEL_OUTPUT_TOKENS), adoptOutputDefault: true })}>恢复默认值（{NEW_MODEL_OUTPUT_TOKENS}）</button>{draft.adoptOutputDefault && <p role="status">保存后改为 8192。之前的运行记录不变。</p>}</div>}<fieldset className="detail-capabilities"><legend>需要模型支持</legend>{capabilities.map(([capability, label, topic]) => <label className="detail-check" key={capability} data-coach={capability}><input type="checkbox" checked={draft.requiredCapabilities.includes(capability)} onChange={e => update({ requiredCapabilities: e.target.checked ? [...draft.requiredCapabilities, capability] : draft.requiredCapabilities.filter(c => c !== capability) })} />{label}<HelpTip topic={topic} /></label>)}</fieldset></>}
        </fieldset>}
        <div className="detail-source-list">
          {node.kind === 'input.current' && props.letter ? <SourceCard title={props.letter.title} scope={props.letter.scope}><StructuredValue value={props.letter.text} />{props.letter.write && <button disabled={busy} onClick={props.letter.write.run}>{props.letter.write.label}</button>}</SourceCard>
          : (node.kind === 'input.current' || node.kind === 'input.history') && <SourceCard title={node.kind === 'input.current' ? '这次的问题' : props.letter ? '聊天记录' : '之前的对话'} scope={props.letter ? '之前的信和回信，这里只能看' : props.shared.target.kind === 'case' ? '正式题的内容是固定的' : '练习时可以修改'}>
            {props.letter && node.kind === 'input.history' ? <MessageList messages={props.letter.history} empty="这封信之前没有聊天记录。" />
            : props.shared.target.kind === 'teaching' ? node.kind === 'input.current' ? <StructuredValue value={props.shared.target.currentInput} /> : <MessageList messages={props.shared.target.history} empty="还没有历史消息。" /> : <p>点“查看任务”可以看到这道题的全文。</p>}
            {/* 跟着任务走的关卡（有 letter）里聊天记录不让改，共用的问题弹窗只剩“写自己的信”，不给这个按钮（experience-interview.md 第四节第 6 条）。 */}
            {props.shared.target.kind === 'teaching' && props.onRequestSharedSettings && !props.letter && <button disabled={busy} onClick={() => openShared('input')}>{node.kind === 'input.current' ? '修改问题' : '查看和修改历史'}</button>}
          </SourceCard>}
          {node.kind === 'llm.call' && !props.connection && <SourceCard title="模型连接" scope="正在准备"><p>连接正在准备，请稍后再打开这个组件。</p>{devInfo && <StructuredValue value={props.document.graph.bindings.filter(b => b.bindingId === node.config.bindingId).map(visibleBinding)} label="当前绑定" />}</SourceCard>}
          {(node.kind === 'tools.define' || node.kind === 'tools.execute') && <SourceCard title={node.kind === 'tools.define' ? '工具说明' : '执行哪个工具'} scope={node.kind === 'tools.define' ? '写给模型看，模型据此决定要不要用这个工具' : '网址来自模型的请求，不用在这里填'}>
            <ToolSummary value={node.kind === 'tools.define' ? node.config.tools : node.config.bindings} />
            {node.kind === 'tools.define' && props.shared.toolDeclarationSource === 'shared' && <p className="detail-muted">工具定义是共用的：在这里改，画布上的工具组件会一起更新。</p>}
            {devInfo && <StructuredValue value={node.kind === 'tools.define' ? node.config.tools : node.config.bindings} label="原始声明" />}
            {props.onRequestSharedSettings && props.shared.toolDeclarationSource === 'shared' && <button disabled={busy} onClick={() => openShared('tools')}>编辑工具定义</button>}
          </SourceCard>}
          {(node.kind === 'llm.call' || node.kind === 'tools.execute') && <p className="detail-note">{node.kind === 'llm.call' ? `每次运行最多调用模型 ${props.shared.limits.maxModelCalls} 次。` : props.shared.limits.maxToolCalls ? `每次运行最多执行工具 ${props.shared.limits.maxToolCalls} 次。` : '这一关的运行不执行工具。'}{props.onRequestSharedSettings && <button className="detail-link" disabled={busy} onClick={() => openShared('limits')}>运行设置</button>}</p>}
        </div>
        <SourceCard title="连线" scope="这个组件接了什么"><WireList document={props.document} nodeId={node.id} {...(props.onRemoveEdge ? { onRemove: props.onRemoveEdge } : {})} disabled={props.locked} /></SourceCard>
        <details className="detail-more"><summary>更多设置</summary><fieldset className="detail-fields" disabled={busy}><label>显示名称 <small>只改画布上显示的名字</small><input aria-label="显示名称" maxLength={200} value={draft.displayName} placeholder={componentTitle(node.kind)} onChange={e => update({ displayName: e.target.value })} /></label></fieldset></details>
        {devInfo && <details className="detail-identity"><summary>开发信息</summary><p>{node.id} · {node.kind} · v{node.version}</p><div className="detail-ports">{component?.ports.map(port => <span key={`${port.direction}:${port.name}`} className={port.type === 'control' ? 'control' : ''}>{port.direction === 'input' ? '输入' : '输出'} · {portName(node.kind, port.name)} <small>{port.type}</small></span>)}</div><StructuredValue value={props.document.graph.edges.filter(e => e.to.nodeId === node.id || e.from.nodeId === node.id)} label="连线数据" /><StructuredValue value={node.config} label="当前配置结构" /><StructuredValue value={props.shared.limits} label="本次运行上限" /></details>}</> : <p>这个组件已经从画布上删掉了。可以在“本轮详情”里看它那次运行的记录。</p>}
      </section>
      <section className="detail-body" id={`${id}-latest`} role="tabpanel" aria-labelledby={`${id}-latest-tab`} hidden={tab !== 'latest'}>
        {props.readContext && <p className="detail-difference" role="status">{props.readContext}</p>}
        <RunDetails key={props.view.run?.runId ?? 'none'} view={props.view} {...(props.request?.turn ? { turn: props.request.turn, turnStamp: props.request.turnStamp ?? 0 } : {})} {...(props.onTurnChange ? { onTurn: props.onTurnChange } : {})} {...(props.onReadContent ? { readContent: props.onReadContent } : {})} />
      </section>
      {props.leavePrompt
        ? <footer className="detail-footer detail-leave"><span role="alert">这处修改没存上：{props.leavePrompt.reason}</span><div><button onClick={props.leavePrompt.stay}>继续编辑</button><button className="detail-danger" onClick={props.leavePrompt.discard}>放弃修改</button></div></footer>
        : <footer className="detail-footer"><span role="status">{tab === 'configuration' ? message === SAVED ? <Done>{SAVED}</Done> : message || (dirty && !panel ? '有修改还没保存' : '') : '运行记录只能查看'}</span><div>{currentNode && props.onLocateNode && <button onClick={() => { if (!panel) props.onClose(); props.onLocateNode?.(node.id); }}>在画布上找到它</button>}<button onClick={props.onClose}>关闭</button>{tab === 'configuration' && <button className="detail-primary" disabled={busy} onClick={() => void apply()}>{saving ? '正在保存…' : '保存修改'}</button>}</div></footer>}
    </div>;
  if (panel) return <aside ref={leavingPanel} className={`component-details component-panel tone-${appearance.tone}`} data-panel="inspector" aria-labelledby={`${id}-title`} onKeyDown={event => {
    keepKeyInside(event);
    if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); props.onClose(); }
  }}>{shell}</aside>;
  return <dialog ref={leavingDialog} className={`component-details tone-${appearance.tone}`} aria-labelledby={`${id}-title`} onCancel={event => { event.preventDefault(); props.onClose(); }} onKeyDown={event => {
    keepKeyInside(event);
    if (event.key !== 'Tab') return;
    const elements = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),summary,[tabindex="0"]')].filter(el => !el.closest('[hidden]') && el.getClientRects().length > 0);
    const first = elements[0], last = elements.at(-1);
    if (event.shiftKey && globalThis.document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && globalThis.document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }}>{shell}</dialog>;
}
const SAVED = '已保存。';
/** 详情里按的键不传到画布去，不然 Esc、空格、Delete 会动到画布。只有修饰键放过去：详情开着时，画布也要知道 Shift 按着，才能一次选好几样。 */
const keepKeyInside = (event: ReactKeyboardEvent) => { if (!['Shift', 'Control', 'Meta', 'Alt'].includes(event.key)) event.stopPropagation(); };
/** Capability order is not a change. */
const draftKey = (draft: ConfigurationDraft) => JSON.stringify({ ...draft, requiredCapabilities: [...draft.requiredCapabilities].sort() });
/** Everything a configuration commit compares before it writes. */
const savedKey = (document: CanvasDocument, nodeId: string) => JSON.stringify([document.graph.nodes.find(n => n.id === nodeId) ?? null, document.editorState.displayNames[nodeId] ?? '', document.budgetPolicy ?? null]);
const capabilities: [string, string, HelpTopic][] = [['streaming', '边生成边返回', 'capStreaming'], ['toolCalls', '能提出工具请求', 'capToolCalls'], ['jsonOutput', 'JSON 输出模式', 'capJson']];
function SourceCard({ title, scope, children }: { title: string; scope: string; children: React.ReactNode }) {
  return <section className="detail-source"><h3>{title}</h3><p className="detail-scope">{scope}</p>{children}</section>;
}
const runStatuses = { queued: '等待执行', running: '运行中', completed: '运行完成', failed: '运行失败', cancelled: '已停止', interrupted: '运行被中断' };
const activationStatuses = { completed: '已完成', running: '执行中', failed: '执行失败', cancelled: '已停止', interrupted: '被中断了', partial: '记录不完整' };
function RunDetails({ view, turn, turnStamp, onTurn, readContent }: { view: RunDetailModel; turn?: number; turnStamp?: number; onTurn?(ordinal: number | null): void; readContent?: ComponentDetailsProps['onReadContent'] }) {
  const [selected, setSelected] = useState<string | null>(null);
  const devInfo = useShowDevInfo();
  // “帮我做这一步”要翻到第几次：请求一变就照它翻；学习者自己点的照样算数。
  const wanted = turn === undefined ? undefined : view.activations.find(a => a.ordinal === turn)?.activationId;
  useEffect(() => { if (wanted) setSelected(wanted); }, [wanted, turnStamp]);
  const run = view.run, activation = view.activations.find(a => a.activationId === selected) ?? view.activations[0];
  const shown = activation?.ordinal ?? null;
  useEffect(() => { onTurn?.(shown); }, [shown]);
  // A model call reads best as the conversation it was; its raw ports stay in the developer view.
  const conversational = Boolean(activation && !devInfo && (activation.modelCalls.length || activation.toolCalls.length));
  const branch = run && !devInfo && view.configuration?.node?.kind === 'branch.tools' && activation?.status === 'completed' && (activation.exit === 'true' || activation.exit === 'false')
    ? <BranchChoice key={activation.activationId} graph={run.method.canonicalSolution} nodeId={view.configuration.node.id} exit={activation.exit} inputs={activation.inputs} /> : null;
  return <>
    {run && <div className="detail-run-meta"><strong className={`detail-run-status status-${run.status}`}>{runStatuses[run.status]}</strong>{!guidedLevel(run.levelId) && <span>{run.target.kind === 'teaching' ? `练习 · 第 ${run.target.round} 轮` : devInfo ? `正式题 · ${run.target.caseId}` : '正式题'}</span>}<span>{new Date(run.createdAt).toLocaleString('zh-CN', { hour12: false })}</span>{view.activations.length > 1 && <span>执行了 {view.activations.length} 次</span>}</div>}
    {view.difference === 'different' && <p className="detail-notice">这是修改之前那次运行的记录。</p>}
    {devInfo && run && view.difference === 'unknown' && <p className="detail-muted">当前方法或输入身份尚未完整核对。旧快照仅供阅读，评测资格由工作台单独检查。</p>}
    {view.status !== 'executed' && <div className="detail-empty" role="status"><strong>{view.status === 'loading' ? '正在读取' : view.status === 'no-run' ? '还没运行' : view.status === 'unavailable' ? '读不到运行记录' : '这次运行没有执行到这个组件'}</strong><p>{view.message}</p></div>}
    {activation && run && <>
      {view.activations.length > 1 && <div className="detail-activations" aria-label="循环中的执行">{view.activations.map(a => <button key={a.activationId} aria-pressed={a.activationId === activation.activationId} onClick={() => setSelected(a.activationId)}>第 {a.ordinal} 次 <small>{roleLabel(a.role)}</small></button>)}</div>}
      <p className="detail-activation-status">{activationStatuses[activation.status]}{devInfo ? ` · ${roleLabel(activation.role)}${activation.exit ? ` · 出口 ${activation.exit}` : ''}` : ''}</p>
      <ActualCalls key={`calls-${activation.activationId}`} activation={activation} runId={run.runId} {...(readContent ? { readContent } : {})} />
      {branch ?? (!conversational && <div className="detail-io-grid" key={`io-${activation.activationId}`} data-activation-id={activation.activationId}><article><h3>收到</h3><PortValues kind={view.configuration?.node?.kind} values={activation.inputs} empty="没有收到内容。" /></article><article><h3>送出</h3>{activation.outputs === null ? <p className="detail-no-output">{activationStatuses[activation.status]}，没有送出内容。</p> : <PortValues kind={view.configuration?.node?.kind} values={activation.outputs} empty="没有送出内容。" />}</article></div>)}
      {devInfo && <details className="detail-identity"><summary>执行身份、来源与投影映射</summary><p>Run {run.runId}</p><p>Activation {activation.activationId} · 运行节点 {activation.runtimeNodeId}</p><p>证据顺序 {activation.sequence + 1} · {activation.role}</p><StructuredValue value={{ sources: activation.sources, ports: activation.ports, regionIterations: activation.regionIterations }} /></details>}
    </>}
    {run?.report?.diagnostics.length ? <section className="detail-diagnostics" aria-label="本轮诊断"><h3>运行中发现的问题</h3>{run.report.diagnostics.map((diagnostic, index) => <p key={index}>{devInfo && <><strong>{diagnostic.code}</strong> · </>}{diagnostic.message}</p>)}</section> : null}
    {devInfo && view.configuration && <SourceCard title="本次运行使用的配置" scope="只读冻结快照 · 不随当前编辑改变">
      <StructuredValue value={view.configuration.node?.config ?? null} label="组件配置" />
      <StructuredValue value={view.configuration.bindings} label="本次绑定" />
      <StructuredValue value={view.configuration.limits} label="本次共享额度" />
      <StructuredValue value={view.configuration.shared} label="本次共享配置" />
      <StructuredValue value={view.configuration.target} label="本次任务与教学输入" />
      <p className="detail-muted">仅展示已保存字段。没有记录的服务端默认值或解析参数不可用。</p>
    </SourceCard>}
    {devInfo && run && <details className="detail-identity"><summary>Run 身份与保存状态</summary><p>{run.runId} · {run.origin} · {run.persistence}</p><p>{run.method.methodHash}</p><p>记录原始资格（仍需工作台核对当前评测选择）：{run.eligibility.message}</p></details>}
  </>;
}
function ActualCalls({ activation, runId, readContent }: { activation: DetailActivation; runId: string; readContent?: ComponentDetailsProps['onReadContent'] }) {
  const devInfo = useShowDevInfo();
  if (!devInfo) return <section className="detail-calls">{activation.modelCalls.map(call => <Conversation key={call.response.callId} call={call} />)}{activation.toolCalls.map(call => <ToolCallView key={call.invocation.request.id} call={call} />)}</section>;
  return <section className="detail-calls">
    {activation.modelCalls.map(call => <SourceCard key={call.response.callId} title="模型请求与响应" scope={`Activation 对应 · callId ${call.response.callId}`}><StructuredValue value={call.request} label="实际模型请求（含解析参数）" /><StructuredValue value={call.response} label="实际模型响应" /></SourceCard>)}
    {activation.toolCalls.map(call => <SourceCard key={call.invocation.request.id} title={`工具请求 · ${call.invocation.request.function.name}`} scope={`request ID ${call.invocation.request.id}`}><StructuredValue value={call.invocation} label="实际名称与参数" />{call.identityError ? <p role="alert">工具结果的请求 ID 不匹配，已拒绝拼接。</p> : <StructuredValue value={call.result} label="对应工具结果" />}</SourceCard>)}
    {activation.records.length > 0 && <details className="detail-transport"><summary>完整传输内容 · {activation.records.length} 条调用记录</summary>{activation.records.map(record => <div className="detail-call-record" key={record.callId}><p>{record.kind === 'model' ? '模型' : '工具'} · {record.status} · {record.callId}</p><RemoteContent key={`${runId}:${record.requestRef.contentId}`} label="完整请求" runId={runId} contentRef={record.requestRef} {...(readContent ? { readContent } : {})} />{record.resultRef ? <RemoteContent key={`${runId}:${record.resultRef.contentId}`} label="完整响应" runId={runId} contentRef={record.resultRef} {...(readContent ? { readContent } : {})} /> : <p>没有已保存的响应内容。</p>}</div>)}</details>}
  </section>;
}
function RemoteContent({ label, runId, contentRef, readContent }: { label: string; runId: string; contentRef: ContentRef; readContent?: ComponentDetailsProps['onReadContent'] }) {
  const [content, setContent] = useState<{ value: JsonValue } | null>(null), [status, setStatus] = useState(''), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  async function load() {
    if (!readContent) return;
    setStatus('读取中');
    try {
      const value = await readContent(runId, contentRef);
      if (!alive.current) return;
      if (!value) { setStatus('所选运行已变化，请在当前运行中重新读取。'); return; }
      if (value.runId !== runId || value.contentRef.contentId !== contentRef.contentId || value.contentRef.digest !== contentRef.digest) throw new Error('identity');
      setContent({ value: value.content }); setStatus('');
    } catch { if (alive.current) setStatus('内容不可用或身份不符，未显示其他运行的内容。'); }
  }
  return <div><button disabled={!readContent || status === '读取中'} onClick={() => void load()}>{label} · {contentRef.byteLength.toLocaleString()} 字节</button>{status && <p role="status">{status}</p>}{content && <StructuredValue value={content.value} label={label} />}</div>;
}
function roleLabel(role: string) { return ({ 'history-init': '历史初始化', 'history-initialize': '历史初始化', 'history-update': '历史更新', 'history-read': '读取历史', 'history-current': '当前历史', component: '组件执行', 'direct': '组件执行', 'text-to-messages': '文本转消息', 'output': '输出' } as Record<string, string>)[role] ?? role; }
