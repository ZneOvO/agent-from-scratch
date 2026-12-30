import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { NonSensitiveObjectSchema, MAX_MODEL_OUTPUT_TOKENS, NEW_MODEL_OUTPUT_TOKENS, SESSION_CURRENT_BUDGET, SessionBudgetPolicySchema, type SessionBudgetPolicy } from '@agent-learning/contracts';
import type { Draft, NodeSpec } from '@agent-learning/contracts';
import { ModelConfig, stableJson } from '../../../../../packages/capabilities/src';
import { CanvasCredentialPanel } from '../../components/CanvasCredentialPanel';
import { useDocumentConnections } from '../../credentials/use-document-connections';
import type { DocumentConnections } from '../../credentials/use-document-connections';
import { ConnectionSelectionSchema, ConnectionSelectionsSchema, modelBinding, newBindingId, selectionFor } from '../../credentials/connection-metadata';
import type { ConnectionSelection, ConnectionSelections } from '../../credentials/connection-metadata';
import type { PageBridge } from '../../workspace/page-bridge';
import type { WorkspaceServices } from '../../WorkspaceApp';
import { sessionBudgetPolicy } from './presentation';
import type { StartConfiguration } from '../../workspace/session-db';
import { canvasConnectionApi } from '../../credentials/connection-controller';
import type { CanvasConnectionController } from '../../credentials/connection-controller';
import '../../workspace/component-details/component-details.css';
import { componentNames } from '../../editor/session-canvas/names';
import { Icon } from '../../ui/Icon';
import { HelpTip } from '../../ui/HelpTip';
import { useShowDevInfo } from '../../ui/dev-info';
import { Done } from '../../ui/Done';
import { useExit } from '../../ui/motion';

export function sessionConnectionSelections(draft: Draft): ConnectionSelections {
  const mapped = ConnectionSelectionsSchema.safeParse(draft.editorState.fieldValues.canvasConnections);
  const legacy = ConnectionSelectionSchema.shape.connection.safeParse(draft.editorState.fieldValues.canvasConnection);
  const source = { primaryBindingId: draft.solution.bindings.find(binding => binding.kind === 'model')?.bindingId, ...(mapped.success ? { connectionSelections: mapped.data } : {}), ...(legacy.success ? { connection: legacy.data } : {}) };
  return Object.fromEntries(draft.solution.bindings.filter(binding => binding.kind === 'model').map(binding => [binding.bindingId, selectionFor(binding, source)]));
}
export function applySessionConnection(draft: Draft, expected: NodeSpec, selection: ConnectionSelection, config: NodeSpec['config'], candidateId?: string, budgetPolicy?: SessionBudgetPolicy): Draft {
  const current = draft.solution.agents[0]!.flow.nodes.find(node => node.id === expected.id);
  if (!current || stableJson(current) !== stableJson(expected)) throw new Error('模型实例已变化，请重新打开。');
  const oldId = String(current.config.bindingId), shared = draft.solution.agents[0]!.flow.nodes.filter(node => node.kind === 'llm.call' && node.config.bindingId === oldId).length > 1;
  const id = shared ? candidateId ?? newBindingId() : oldId;
  if (candidateId && candidateId !== id) throw new Error('导入目标已变化，请重新导入。');
  if (id !== oldId && draft.solution.bindings.some(binding => binding.bindingId === id)) throw new Error('连接身份已占用。');
  const next = structuredClone(draft), node = next.solution.agents[0]!.flow.nodes.find(node => node.id === expected.id)!;
  if (budgetPolicy) next.editorState.fieldValues.budgetPolicy = SessionBudgetPolicySchema.parse(budgetPolicy);
  node.config = NonSensitiveObjectSchema.parse(ModelConfig.parse({ ...config, bindingId: id }));
  const binding = modelBinding(id, selection.connection);
  next.solution.bindings = next.solution.bindings.some(value => value.bindingId === id) ? next.solution.bindings.map(value => value.bindingId === id ? binding : value) : [...next.solution.bindings, binding];
  next.editorState.fieldValues.canvasConnections = JSON.parse(JSON.stringify({ ...sessionConnectionSelections(draft), [id]: selection }));
  return next;
}
export interface SessionConnectionHandle { refs(): StartConfiguration['bindingRefs'] | null; /** 第一个还没连上模型的 LLM Call。都连上了是 null。 */ missing(): string | null }
interface Props {
  services: WorkspaceServices; sessionId: string; active: boolean; bridge?: PageBridge;
  draft: Draft; disabled: boolean; activationLocked: boolean; nodeId: string | null; onClose(): void; maxOutputTokens: number;
  connectionRef: React.Ref<SessionConnectionHandle>;
  /** 从哪一页打开的，关掉就回哪一页。 */
  back: string;
  /** 这是第几关，例如“第五关”；改了连接，哪些要重做。都随关卡变。 */
  words: { readonly level: string; readonly redo: string };
  /** 每个 LLM Call 都连上模型了没有。 */
  onConnected?(connected: boolean): void;
  persist(expected: Draft, next: Draft, isCurrent: () => boolean): Promise<boolean>;
  saveMetadata(bindingId: string, selection: ConnectionSelection): void;
}
/** Mounted for the workspace lifetime, including while Session/history tabs are visible. */
export function SessionConnection(props: Props) {
  const current = useRef(props); current.current = props;
  // Business A/B sessions own a different stable IndexedDB workspace identity.
  // Credential targets use the desktop/canvas identity returned by the n02 API.
  const [workspaceId, setWorkspaceId] = useState(''), [workspaceError, setWorkspaceError] = useState(false), [workspaceAttempt, retryWorkspace] = useState(0);
  useEffect(() => { let stale = false; setWorkspaceId(''); setWorkspaceError(false); void canvasConnectionApi().workspace().then(value => { if (!stale) setWorkspaceId(value.workspaceId); }).catch(() => { if (!stale) setWorkspaceError(true); }); return () => { stale = true; }; }, [props.sessionId, props.services.api, workspaceAttempt]);
  const connections = useDocumentConnections({ api: props.services.api, ...(props.bridge ? { bridge: props.bridge } : {}), workspaceId, sessionId: props.sessionId, documentKey: props.draft.draftId, bindings: props.draft.solution.bindings, selections: sessionConnectionSelections(props.draft), active: props.active, locked: props.activationLocked, onMetadata: props.saveMetadata });
  useEffect(() => { props.onConnected?.(connections.allBound); }, [connections.allBound]);
  useImperativeHandle(props.connectionRef, () => ({ refs: () => connections.allBound && connections.isCurrent() ? connections.bindingRefs() : null, missing: () => props.draft.solution.agents[0]!.flow.nodes.find(item => item.kind === 'llm.call' && !connections.handles.get(String(item.config.bindingId))?.snapshot().ready)?.id ?? null }));
  const node = props.draft.solution.agents[0]!.flow.nodes.find(node => node.id === props.nodeId && node.kind === 'llm.call');
  const handle = node ? connections.handles.get(String(node.config.bindingId)) : undefined;
  return <>{workspaceError && props.active && <p role="status">模型连接还没准备好。<button disabled={props.activationLocked} onClick={() => retryWorkspace(value => value + 1)}>重试</button></p>}{connections.message && props.active && <p role="status">{connections.message}{!connections.ready && <button disabled={props.activationLocked} onClick={connections.retry}>重试</button>}</p>}{node && handle && connections.ready && <SessionModelConnection key={`${props.draft.draftId}:${node.id}`} {...props} node={node} handle={handle} connections={connections} current={() => current.current} />}</>;
}
function SessionModelConnection(props: Props & { node: NodeSpec; handle: CanvasConnectionController; connections: DocumentConnections; current(): Props }) {
  const [base, setBase] = useState(() => structuredClone(props.node));
  const [tokens, setTokens] = useState(String(base.config.maxOutputTokens ?? ''));
  const [adoptDefault, setAdoptDefault] = useState(false), [saving, setSaving] = useState(false), [message, setMessage] = useState('');
  const cap = adoptDefault ? MAX_MODEL_OUTPUT_TOKENS : props.maxOutputTokens;
  const [capabilities, setCapabilities] = useState(() => ModelConfig.parse(base.config).requiredCapabilities);
  const dialog = useRef<HTMLDialogElement>(null), live = useRef(true), leaving = useExit(dialog);
  const [saved, setSaved] = useState(false);
  const dev = useShowDevInfo();
  useEffect(() => { live.current = true; dialog.current?.showModal(); return () => { live.current = false; dialog.current?.close(); }; }, []);
  const release = async (handle: CanvasConnectionController) => { await handle.cancelImport(); if (!props.current().draft.solution.bindings.some(binding => binding.bindingId === handle.bindingId)) { await props.connections.registry.remove(handle.bindingId); props.connections.handles.delete(handle.bindingId); } };
  const name = componentNames(props.draft.solution)[props.node.id] ?? 'LLM Call';
  return <dialog ref={leaving} className="component-details tone-model" aria-label={`LLM Call · ${props.node.id}`} onCancel={event => { event.preventDefault(); props.onClose(); }}><div className="detail-shell"><header className="detail-heading"><span className="station-symbol"><Icon name="sliders" size={21} /></span><div><h2>{name}{dev && ` · ${props.node.id}`}</h2><p>{props.words.level} · 这个 LLM Call 的模型连接</p></div><button className="detail-close" aria-label="关闭组件详情" onClick={props.onClose}><Icon name="close" /></button></header><section className="detail-body">
    <details open className="detail-instance-options"><summary>单次回复上限和请求能力</summary><fieldset disabled={props.disabled || saving} className="detail-fields"><label><span>单次回复上限<HelpTip topic="outputTokens" /></span><input aria-label="单次回复上限" type="number" min={1} max={cap} value={tokens} onChange={event => setTokens(event.target.value)} /></label><div><p>现在是 {String(props.node.config.maxOutputTokens)}，最多可以设到 {cap}。{dev && <small> 预算策略：{sessionBudgetPolicy(props.draft) === SESSION_CURRENT_BUDGET ? '现行' : '旧版'}</small>}</p><button type="button" onClick={() => { setTokens(String(NEW_MODEL_OUTPUT_TOKENS)); setAdoptDefault(true); }}>改用新的默认值 {NEW_MODEL_OUTPUT_TOKENS}</button>{adoptDefault && <p>点“应用”后生效。改了以后，{props.words.redo}要重做，以前的记录会保留。</p>}</div><div>{([['streaming', '边生成边返回', 'capStreaming'], ['toolCalls', '能提出工具请求', 'capToolCalls'], ['jsonOutput', 'JSON 输出模式', 'capJson']] as const).map(([capability, label, topic]) => <label className="detail-check" key={capability}><input type="checkbox" checked={capabilities.includes(capability)} onChange={event => setCapabilities(event.target.checked ? [...capabilities, capability] : capabilities.filter(value => value !== capability))} />{label}<HelpTip topic={topic} /></label>)}</div></fieldset></details>
    <CanvasCredentialPanel controller={props.handle} registry={props.connections.registry} disabled={props.disabled || saving} consumers={savedId => props.draft.solution.agents[0]!.flow.nodes.filter(node => props.connections.registry.consumers(savedId).includes(String(node.config.bindingId))).map(node => node.id)} prepareImport={async () => {
      const shared = props.current().draft.solution.agents[0]!.flow.nodes.filter(node => node.kind === 'llm.call' && node.config.bindingId === base.config.bindingId).length > 1;
      if (!shared) return props.handle;
      const candidate = props.connections.ensure(newBindingId(), { connection: props.handle.snapshot().connection, preference: { savedConnectionId: null, autoRestore: false } }); await candidate.initialize(props.sessionId); return candidate;
    }} releaseImport={release} commit={async (selection, importTarget) => {
      const expected = props.current().draft, handleSnapshot = props.handle.snapshot();
      const maximum = Number(tokens);
      if (!Number.isInteger(maximum) || maximum < 1 || maximum > cap) return { ok: false, message: `单次回复上限要在 1 到 ${cap} 之间。` };
      let next: Draft;
      try { next = applySessionConnection(expected, base, selection, { ...base.config, maxOutputTokens: maximum, requiredCapabilities: capabilities }, importTarget?.bindingId, adoptDefault ? SESSION_CURRENT_BUDGET : undefined); }
      catch { return { ok: false, message: '设置不对，或者这个组件刚被改过。请关掉再打开一次。' }; }
      const guard = () => live.current && props.connections.isCurrent() && props.handle.snapshot() === handleSnapshot && !props.current().activationLocked;
      if (!await props.persist(expected, next, guard)) return { ok: false, message: '没保存上：可能刚开始了一次运行。模型连接没有改。' };
      const node = next.solution.agents[0]!.flow.nodes.find(node => node.id === base.id)!;
      setBase(structuredClone(node)); setAdoptDefault(false);
      const target = props.connections.ensure(String(node.config.bindingId), { ...selection, preference: { ...selection.preference, autoRestore: false } }); await target.initialize(props.sessionId);
      return { ok: true, controller: target, isCurrent: () => live.current && props.connections.isCurrent() && !props.current().activationLocked && stableJson(props.current().draft.solution.agents[0]!.flow.nodes.find(value => value.id === node.id)) === stableJson(node) };
    }} />
    <p className="detail-muted">改了模型连接或这里的设置，{props.words.redo}要重做。会话、对话和以前的记录都会保留。</p>
    </section><footer className="detail-footer"><span role="status">{saved ? <Done>{message}</Done> : message || '保存设置不会开始运行。'}</span><button onClick={props.onClose}>回到{props.back}</button><button className="detail-primary" disabled={props.disabled || saving} onClick={async () => {
      setSaved(false); setMessage('');
      const expected = props.current().draft, maximum = Number(tokens);
      if (!Number.isInteger(maximum) || maximum < 1 || maximum > cap) { setMessage(`单次回复上限要在 1 到 ${cap} 之间。`); return; }
      const next = structuredClone(expected), node = next.solution.agents[0]!.flow.nodes.find(n => n.id === base.id);
      if (!node || stableJson(node) !== stableJson(base)) { setMessage('这个组件刚被改过，请关掉再打开一次。'); return; }
      node.config = NonSensitiveObjectSchema.parse(ModelConfig.parse({ ...base.config, maxOutputTokens: maximum, requiredCapabilities: capabilities }));
      if (adoptDefault) next.editorState.fieldValues.budgetPolicy = SESSION_CURRENT_BUDGET;
      setSaving(true);
      try {
        if (await props.persist(expected, next, () => live.current && !props.current().activationLocked)) {
          setBase(structuredClone(node)); setAdoptDefault(false); setMessage('已保存这个 LLM Call 的设置，其他 LLM Call 不变。'); setSaved(true);
        } else setMessage('没保存上，原来的设置没变。');
      } finally { if (live.current) setSaving(false); }
    }}>应用</button></footer></div></dialog>;
}
