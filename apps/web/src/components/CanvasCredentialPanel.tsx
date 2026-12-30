import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ReasoningEffortSchema, type ReasoningEffort } from '@agent-learning/contracts';
import { CanvasConnectionController, CanvasConnectionRegistry, isUnset, officialConnection, sameConnection } from '../credentials/connection-controller';
import { GREETING, greetedBy } from '../credentials/greeting';
import { ConnectionSelectionSchema } from '../credentials/connection-metadata';
import type { ConnectionSelection } from '../credentials/connection-metadata';
import { HelpTip } from '../ui/HelpTip';
import { CoachTour } from '../ui/Coach';
import { useCoachTour } from '../ui/coach-tour';
import { connectionStops } from './connection-tour';
import { Done } from '../ui/Done';
import { demoSecret, useDemo } from '../demo/entry';
import { DemoLink } from '../demo/DemoLink';
import { API_DOCS_ENTRY, keyHelp } from '../levels/canvas/lookup';
import { StepNote } from '../levels/canvas/GuideRail';
import type { GreetingDesk } from '../levels/canvas/use-greeting';
import { LookupDialog } from '../levels/guide/LookupDialog';
import type { SavedConnection } from '../workspace/page-bridge';
import { COMMON_MODEL_SERVICES, VERIFIED_MODEL_ORIGINS, VERIFIED_MODEL_SERVICES } from '../../../../packages/integrations/src/model-presets';
import { approveEndpoint, approvedEndpoints, endpointAllowed, endpointOrigin, withdrawEndpoint } from '../local-backend/endpoint-policy';

export type ConnectionCommitReceipt = { ok: true; controller: CanvasConnectionController; isCurrent(): boolean } | { ok: false; message: string };
export interface CanvasCredentialPanelProps {
  controller: CanvasConnectionController; registry: CanvasConnectionRegistry; disabled?: boolean;
  commit(selection: ConnectionSelection, importTarget?: CanvasConnectionController): Promise<ConnectionCommitReceipt>;
  prepareImport(): Promise<CanvasConnectionController>;
  releaseImport(handle: CanvasConnectionController): Promise<void>;
  consumers?(savedId: string): string[];
  /** 上次运行服务商不认这个 key。重新连一次以后由外面收回。 */
  rejected?: boolean;
  /** 保存以后要打一次招呼（第一关任务 1）。不给就只保存。 */
  greeting?: GreetingDesk | null;
  /** 信任新地址以后重新加载页面。只给测试换掉。 */
  reload?(): void;
}
const CONNECTED = '已连接。这里只保存，没有发消息。key 对不对，下次运行就知道。', REJECTED = '上次运行报了 401：key 不对。重新粘贴一次，再点“保存并连接”。', KEPT_FAILED = '“记住连接”没保存成功，可以点“重试记住连接”。';
/** 打招呼的几句，照抄 level-01-redesign-spec.md 第四节。 */
const DIALING = '正在打招呼，等对方回话…', ANSWERED = '打通了，对方回话了。', MISSED = '没打通。照引导里“卡住了”写的改好，再点一次“保存并连接”。', UNGREETED = '设置还在，还没打过招呼。点“保存并连接”，打一次试试。';
const missedBefore = { credential: '刚才打招呼报了 401：key 不对。重新粘贴一次，再点“保存并连接”。', other: '刚才没打通。改好以后，再点一次“保存并连接”，会再打一次招呼。' };
const effortNames: Record<ReasoningEffort, string> = { minimal: '最低', low: '低', medium: '中', high: '高', xhigh: '很高', max: '最高' };
const services = [...VERIFIED_MODEL_SERVICES, ...COMMON_MODEL_SERVICES], CUSTOM_SERVICE = 'custom';
/** 按来源认，不比较路径：同一家的地址写法不止一种，例如 DeepSeek 后面加不加 /v1 都行。 */
const serviceAt = (endpoint: string) => { const origin = endpointOrigin(endpoint); return origin === null ? undefined : services.find(service => endpointOrigin(service.endpoint) === origin); };
/** 这个地址是哪家的。认不出来就说“这家服务”，还没选过服务是空的。 */
export const serviceNameAt = (endpoint: string): string => isUnset({ endpoint }) ? '' : serviceAt(endpoint)?.name ?? '这家服务';
/** 空着的表格：一家都没选。 */
const blank = (id: string): SavedConnection => ({ id, provider: '', endpoint: '', model: '', options: {} });
/** 表格里显示什么。还没选过服务就空着，让学习者自己选；演示不用真的 key，照旧替他填好 DeepSeek。 */
const shownFields = (connection: SavedConnection, demo: boolean): SavedConnection => !isUnset(connection) ? connection : demo ? officialConnection(connection.id) : blank(connection.id);
/** 选一个模型服务：地址自动填好，型号有默认的就填上。各家的思考档位不同，换了服务就回到服务默认。 */
function chooseService(fields: SavedConnection, provider: string): SavedConnection {
  const service = services.find(item => item.provider === provider), { thinking: _thinking, reasoningEffort: _effort, ...options } = fields.options;
  return { ...fields, provider: service?.provider ?? CUSTOM_SERVICE, endpoint: service?.endpoint ?? '', model: service?.model ?? '', options };
}
/** 手改地址时名字跟着变，免得 Kimi 的地址还叫 deepseek。学习者以前自己起的名字不动。 */
function changeEndpoint(fields: SavedConnection, endpoint: string): SavedConnection {
  const provider = serviceAt(endpoint)?.provider ?? (!fields.provider || services.some(item => item.provider === fields.provider) ? CUSTOM_SERVICE : fields.provider);
  return { ...fields, provider, endpoint };
}
/** All mutation entry points are local to the inspected instance. Keys never enter a draft. */
export function CanvasCredentialPanel(props: CanvasCredentialPanelProps) {
  const { controller, registry } = props;
  const demo = useDemo(), inDemo = Boolean(demo?.active);
  const state = useSyncExternalStore(controller.subscribe, controller.snapshot);
  const saved = useSyncExternalStore(registry.subscribe, registry.snapshot);
  const [secret, setSecret] = useState('');
  const [remember, setRemember] = useState(state.preference.autoRestore);
  const [fields, setFields] = useState(() => shownFields(state.connection, inDemo));
  const [mode, setMode] = useState<'saved' | 'new'>(state.preference.savedConnectionId && !inDemo ? 'saved' : 'new');
  const [savedId, setSavedId] = useState(state.preference.savedConnectionId ?? '');
  const [message, setMessage] = useState(''), [working, setWorking] = useState(false);
  // Only a save made here is confirmed; a panel that opens on a working connection stays quiet.
  const [joined, setJoined] = useState(false);
  const [helping, setHelping] = useState(false), [docs, setDocs] = useState(false);
  const [approved, setApproved] = useState(approvedEndpoints);
  const [importing, setImporting] = useState<CanvasConnectionController>();
  const [pending, setPending] = useState<ReturnType<CanvasConnectionController['snapshot']>['pendingImport']>();
  const live = useRef(true), activeImport = useRef<CanvasConnectionController | undefined>(undefined);
  const current = useRef(props); current.current = props;
  const section = useRef<HTMLElement>(null), tour = useCoachTour('connection', inDemo);
  useEffect(() => { setFields(shownFields(state.connection, inDemo)); setSecret(''); setSavedId(state.preference.savedConnectionId ?? ''); setRemember(state.preference.autoRestore); }, [state.connection, state.preference.savedConnectionId, state.preference.autoRestore]);
  useEffect(() => {
    live.current = true;
    void registry.list().catch(() => { if (live.current) setMessage('读取已保存的连接失败，请点“刷新已保存连接”再试。'); });
    return () => { live.current = false; const handle = activeImport.current; activeImport.current = undefined; if (handle) void current.current.releaseImport(handle); };
  }, [registry]);
  const busy = Boolean(props.disabled || working || state.busy);
  // 逐栏介绍：还没连上，第一次打开这里就自动出；已经连着的人不打扰。介绍到一半就连上了，自己收起来，让后面的“电话响了”出来。
  const unconnected = mode === 'new' && !state.ready && !state.busy && !working;
  useEffect(() => { if (unconnected) tour.offer(); }, [unconnected]);
  useEffect(() => { if (state.ready) tour.finish(); }, [state.ready]);
  const finish = (text: string) => { if (live.current) setMessage(text); };
  const dialable = (target: CanvasConnectionController) => target.snapshot().ready && Boolean(demo?.active || endpointAllowed(target.snapshot().connection.endpoint));
  /** 接着打一次招呼。收到回复才算接通；没打通的原因和怎么改，写在引导的“卡住了”里。 */
  async function greet(desk: GreetingDesk, target: CanvasConnectionController, extra = '') {
    finish(DIALING);
    const answered = await desk.dial(target);
    if (answered === null) { finish(''); return; }
    if (live.current) setJoined(answered);
    finish((answered ? ANSWERED : MISSED) + extra);
  }
  async function save(intent: 'save' | 'unbind' | 'import' = 'save') {
    if (busy) return;
    // 演示里不让填 key，用占位的，并且记住：刷新演示不用再连一次。
    const value = inDemo ? demoSecret() : secret, keep = inDemo || remember; setSecret(''); setWorking(true); setMessage('正在保存…'); setJoined(false);
    try {
      const selected = intent === 'unbind' ? state.connection : intent === 'import' ? pending?.connection : mode === 'saved' ? saved.find(item => item.id === savedId) : fields;
      if (!selected) { finish('请选一个已保存的连接，或者填写新连接。'); return; }
      if (mode === 'new' && intent === 'save' && !selected.provider) { finish('没有保存：先选一家模型服务。'); return; }
      if (mode === 'new' && intent === 'save' && !selected.model.trim()) { finish('没有保存：还没有填模型名称。照这家服务的 API 文档填。'); return; }
      const validation = ConnectionSelectionSchema.safeParse({ connection: selected, preference: { savedConnectionId: intent === 'unbind' ? state.preference.savedConnectionId : intent === 'import' ? null : mode === 'saved' ? savedId || null : sameConnection(fields, state.connection) ? state.preference.savedConnectionId : null, autoRestore: intent === 'unbind' || intent === 'import' ? false : mode === 'saved' ? true : keep } });
      if (!validation.success) { finish('没有保存：请检查模型服务、服务地址（要以 https:// 开头）、模型名称和模型参数。'); return; }
      const desk = intent === 'unbind' ? null : current.current.greeting ?? null;
      desk?.begin();
      const receipt = await props.commit(validation.data, intent === 'import' ? importing : undefined);
      if (!receipt.ok) { finish(receipt.message); return; }
      if (!receipt.isCurrent() || !live.current) return;
      const target = receipt.controller;
      if (intent === 'import') {
        const result = await target.confirmImport(); activeImport.current = undefined; setPending(undefined); setImporting(undefined);
        if (result.ok && desk && dialable(target)) { await greet(desk, target); return; }
        if (live.current) setJoined(result.ok);
        finish(result.ok ? CONNECTED : '设置已保存，但没连上。请重新导入凭据文件再试。');
        return;
      }
      // A pure instance-option/display edit keeps an unchanged authorization.
      const unchanged = sameConnection(target.snapshot().connection, validation.data.connection) && target.snapshot().ready && !value && intent === 'save' && mode === 'new';
      const configured = unchanged ? { ok: true as const } : await target.configure(validation.data.connection, validation.data.preference);
      if (!receipt.isCurrent() || !live.current) return;
      if (!configured.ok) { finish('设置已保存，但没连上。请再点一次“保存并连接”。'); return; }
      const result = intent === 'unbind' ? await target.unbind() : mode === 'saved' ? await target.restore() : value.trim() ? await target.bind(value, keep) : unchanged && remember !== target.snapshot().preference.autoRestore ? await target.remember(remember) : { ok: true as const };
      if (!receipt.isCurrent() || !live.current) return;
      if (desk && dialable(target)) { await greet(desk, target, result.ok ? '' : KEPT_FAILED); return; }
      setJoined(intent !== 'unbind' && result.ok && target.snapshot().ready && Boolean(demo?.active || endpointAllowed(validation.data.connection.endpoint)));
      finish(intent === 'unbind' && result.ok ? '已断开这个组件的连接。保存的连接还在，别的组件不受影响。' : result.ok ? !demo?.active && !endpointAllowed(validation.data.connection.endpoint) ? '设置已保存。要先信任这个服务地址，才能运行。' : target.snapshot().ready ? CONNECTED : '设置已保存。填上 API key 再保存，就能连上。' : target.snapshot().ready ? '已连接，但“记住连接”没保存成功。可以点“重试记住连接”。' : '设置已保存，但没连上。请再点一次“保存并连接”。');
    } catch { finish('没有连上，请再试一次。'); }
    finally { if (live.current) setWorking(false); }
  }
  async function importFile() {
    if (busy) return; setSecret(''); setWorking(true);
    try {
      const target = await props.prepareImport();
      if (!live.current) { await props.releaseImport(target); return; }
      activeImport.current = target;
      const result = await target.importFile();
      if (!live.current) { await props.releaseImport(target); return; }
      setImporting(target); setPending(target.snapshot().pendingImport);
      if (!result.ok) setMessage(target.snapshot().message);
      if (!target.snapshot().pendingImport) { await props.releaseImport(target); activeImport.current = undefined; }
    } catch { finish('没有导入成功，原来的设置没变。'); }
    finally { if (live.current) setWorking(false); }
  }
  async function retryRemember() {
    if (busy) return; setWorking(true); setMessage('正在重试记住连接…');
    try { await controller.remember(true); finish(controller.snapshot().message); }
    finally { if (live.current) setWorking(false); }
  }
  const names = state.preference.savedConnectionId ? props.consumers?.(state.preference.savedConnectionId) ?? registry.consumers(state.preference.savedConnectionId) : [];
  const blockedEndpoint = demo?.active || isUnset(state.connection) || endpointAllowed(state.connection.endpoint) ? null : endpointOrigin(state.connection.endpoint);
  const shownOrigin = endpointOrigin(fields.endpoint), note = serviceAt(fields.endpoint)?.note, untried = !demo?.active && !blockedEndpoint && shownOrigin !== null && !VERIFIED_MODEL_ORIGINS.includes(shownOrigin);
  const greeting = props.greeting ?? null, waiting = Boolean(greeting && !greeting.said);
  const phase = working || state.busy ? '处理中' : props.rejected || greeting?.missed === 'credential' ? 'key 不对' : greeting?.missed ? '没打通' : state.phase === 'failed' ? '没连上' : !state.ready ? '未连接' : waiting ? '还没打招呼' : '已连接';
  const confirmed = joined && phase === '已连接', picked = serviceAt(fields.endpoint)?.provider ?? (fields.provider ? CUSTOM_SERVICE : '');
  // 还没存过时，这句话跟着表格走：选好服务，就该说下一步了。
  const pendingHint = inDemo ? '演示里已填好，点“保存并连接”。' : isUnset(state.connection) && picked ? '填好 key，点“保存并连接”。' : state.message;
  const resting = greeting?.missed ? missedBefore[greeting.missed] : state.ready && greeting ? greeting.said ? ANSWERED : UNGREETED : state.phase === 'pending' ? pendingHint : state.message;
  return <section ref={section} className="component-connection" aria-label="模型连接" data-binding-id={controller.bindingId}>
    <div className="connection-title"><h3>模型连接</h3><button type="button" className="connection-help-link" onClick={() => { setMode('new'); tour.replay(); }}>逐栏介绍</button><span className="connection-phase" data-phase={phase}>{phase}</span></div>
    <fieldset disabled={busy} className="connection-fields">
      {!inDemo && <div className="connection-modes"><button aria-pressed={mode === 'saved'} onClick={() => { setMode('saved'); setSecret(''); }}>已保存连接</button><button aria-pressed={mode === 'new'} onClick={() => { setMode('new'); setSecret(''); }}>新连接</button></div>}
      {mode === 'saved' && <label className="connection-wide">选择已保存连接<select aria-label="选择已保存连接" value={savedId} onChange={event => { const item = saved.find(item => item.id === event.target.value); setSavedId(event.target.value); if (item) setFields(item); setRemember(true); setSecret(''); }}><option value="">请选择保存项</option>{saved.map(item => <option key={item.id} value={item.id}>{item.id} · {item.provider} · {item.model}</option>)}</select></label>}
      <label data-coach="service">模型服务{mode === 'saved' ? <input aria-label="模型服务" readOnly value={fields.provider} /> : <select aria-label="模型服务" value={picked} onChange={event => { setFields(chooseService(fields, event.target.value)); setSecret(''); }}>
        {!picked && <option value="" disabled>请选一家</option>}
        <optgroup label="试过，能用">{VERIFIED_MODEL_SERVICES.map(service => <option key={service.provider} value={service.provider}>{service.name}</option>)}</optgroup>
        <optgroup label="还没试过">{COMMON_MODEL_SERVICES.map(service => <option key={service.provider} value={service.provider}>{service.name}</option>)}<option value={CUSTOM_SERVICE}>其他（自己填地址）</option></optgroup>
      </select>}</label>
      <label data-coach="model"><span>模型名称<HelpTip topic="modelName" more={{ label: API_DOCS_ENTRY.title, open: () => setDocs(true) }} /></span><input aria-label="模型名称" readOnly={mode === 'saved'} value={fields.model} placeholder={picked ? '照这家的 API 文档填' : '先选模型服务'} onChange={event => setFields({ ...fields, model: event.target.value })} /></label>
      <label className="connection-wide" data-coach="endpoint"><span>服务地址<HelpTip topic="endpoint" /></span><input aria-label="服务地址" readOnly={mode === 'saved'} value={fields.endpoint} placeholder={picked ? 'https://' : '选好模型服务就自动填上'} onChange={event => setFields(changeEndpoint(fields, event.target.value))} /></label>
      {mode === 'new' && <label className="connection-wide" data-coach="key"><span>API key<HelpTip topic="apiKey" />{!inDemo && <button type="button" className="connection-help-link" aria-expanded={helping} onClick={event => { event.preventDefault(); setHelping(value => !value); }}>还没有 API key？</button>}{demo && !inDemo && <DemoLink className="connection-help-link" to={demo.enter()}>先看演示</DemoLink>}</span>{inDemo ? <input aria-label="API key" type="text" disabled value="演示用的电话卡，已经填好" /> : <input aria-label="API key" type="password" autoComplete="off" value={secret} onChange={event => setSecret(event.target.value)} placeholder={!state.ready || props.rejected || greeting?.missed === 'credential' ? '粘贴您的 API key' : waiting ? 'key 已经填好；要换，就在这里填新的' : '已连接；要换 key，就在这里填新的'} />}{helping && <small className="connection-key-help">{keyHelp(picked ? serviceNameAt(fields.endpoint) : '')}</small>}</label>}
      {!inDemo && <label className="connection-check connection-wide"><input type="checkbox" checked={remember} disabled={!controller.bridge || mode === 'saved'} onChange={event => setRemember(event.target.checked)} />记住连接<HelpTip topic="remember" /></label>}
      <div className="connection-actions connection-wide" data-coach="save"><span>{inDemo ? greeting ? '演示里不调用真模型，不花钱。招呼的回复是预设好的。' : '演示里不调用真模型，不花钱。' : greeting ? `点下去会打一次招呼：“${GREETING}”，花一点点话费。` : '这里只保存，不发消息。运行时才调用模型。'}</span><button className="detail-primary" data-action="save-component-connection" onClick={() => void save()}>保存并连接</button></div>
    </fieldset>
    <p className="connection-message" role="status">{confirmed ? <Done>{message}</Done> : message || (props.rejected ? REJECTED : resting)}</p>
    {greeting?.said && state.ready && !working && <StepNote note={{ quote: greeting.said.reply, lines: [greetedBy(greeting.said)] }} />}
    {untried && <p className="connection-message">这个服务还没有试过。第三关起要用工具，请选支持工具调用的型号。运行报错时，先在“模型参数”里换一个思考模式或思考强度。{note}</p>}
    {blockedEndpoint && <section className="connection-endpoint" aria-label="信任服务地址">
      <h4>要信任这个服务地址吗？</h4>
      <p><code>{blockedEndpoint}</code></p>
      <p>您的 API key 会发到这个地址。为了不让 key 发到别处，页面默认只连名单里的常用模型服务，这个地址不在里面。请先核对地址没有填错，是您信得过的服务。点下面的按钮后，页面会重新加载{state.remembered ? '' : '；没有勾“记住连接”的 key 要重新填一次'}。</p>
      <p>自己填的服务不一定能用：它要允许网页直接调用；第三关起，型号还要支持工具调用。</p>
      <button disabled={busy} onClick={() => { if (approveEndpoint(blockedEndpoint)) (props.reload ?? (() => location.reload()))(); else setMessage('没有记下来：浏览器不让这个页面保存数据。'); }}>信任这个地址并重新加载</button>
    </section>}
    {state.errorCode === 'PERSISTENCE_FAILED' && state.ready && <button disabled={busy} onClick={() => void retryRemember()}>重试记住连接</button>}
    <details className="connection-advanced"><summary>模型参数（可选）</summary>
      <fieldset disabled={busy} className="connection-options"><label><span>思考模式<HelpTip topic="thinking" /></span><select aria-label="思考模式" disabled={mode === 'saved'} value={String(fields.options.thinking ?? '')} onChange={event => { const options = { ...fields.options }; if (event.target.value) options.thinking = event.target.value; else delete options.thinking; if (event.target.value === 'disabled') delete options.reasoningEffort; setFields({ ...fields, options }); }}><option value="">服务默认</option><option value="disabled">关闭</option><option value="enabled">开启</option></select></label><label><span>思考强度<HelpTip topic="reasoningEffort" /></span><select aria-label="思考强度" disabled={mode === 'saved' || fields.options.thinking === 'disabled'} value={String(fields.options.reasoningEffort ?? '')} onChange={event => { const options = { ...fields.options }; if (event.target.value) options.reasoningEffort = event.target.value; else delete options.reasoningEffort; setFields({ ...fields, options }); }}><option value="">服务默认</option>{ReasoningEffortSchema.options.map(effort => <option key={effort} value={effort}>{effortNames[effort]}（{effort}）</option>)}</select></label>{(['temperature', 'topP'] as const).map(option => <label key={option}><span>{option}<HelpTip topic={option} /></span><input type="number" aria-label={option} min={0} max={option === 'temperature' ? 2 : 1} step="0.1" disabled={mode === 'saved'} value={String(fields.options[option] ?? '')} placeholder="服务默认" onChange={event => { const options = { ...fields.options }; if (event.target.value) options[option] = Number(event.target.value); else delete options[option]; setFields({ ...fields, options }); }} /></label>)}</fieldset>
    </details>
    {!inDemo && <details className="connection-advanced"><summary>管理连接</summary>
      <fieldset disabled={busy}><button onClick={() => { setMode('new'); setFields(blank(controller.bindingId)); setSecret(''); }}>清空，重新选</button><button onClick={() => void registry.list().catch(() => finish('读取失败，请再试一次。'))}>刷新已保存连接</button><button onClick={() => void save('unbind')}>断开这个组件</button></fieldset>
      <p>“断开”只影响这个组件，保存的连接还在。{names.length ? `正在用这个保存连接的组件：${names.join('、')}。` : ''}</p>
      <button disabled={busy || !state.preference.savedConnectionId || !controller.bridge} onClick={() => { setSecret(''); void controller.forget().then(result => finish(result.ok ? '已删掉保存的连接。这次还能用，下次打开要重新填 key。' : '没有删掉，请再试一次。')); }}>删除保存的连接</button>
      {approved.length > 0 && <ul className="connection-approved" aria-label="信任的服务地址">{approved.map(origin => <li key={origin}><code>{origin}</code><button disabled={busy} onClick={() => { withdrawEndpoint(origin); setApproved(approvedEndpoints()); finish('已不再信任这个地址，下次打开页面时生效。'); }}>不再信任</button></li>)}</ul>}
      <p>导出的文件里 key 是明文，请自己保管好。导入时会先让您核对，确认后才连接。</p><div className="connection-actions"><button disabled={busy || !controller.bridge} onClick={() => void importFile()}>导入凭据文件</button><button disabled={busy || !controller.bridge} onClick={() => void controller.exportFile()}>导出凭据文件</button></div>
    </details>}
    {pending && <section aria-label="确认导入"><h3>核对要导入的连接</h3><p>{pending.connection.provider} · {pending.connection.model}</p><p>{pending.connection.endpoint}</p>{Object.keys(pending.connection.options).length > 0 && <p>模型参数：{Object.entries(pending.connection.options).map(([key, value]) => `${key} = ${String(value)}`).join('，')}</p>}<button disabled={busy} onClick={() => void save('import')}>确认导入并连接</button><button disabled={busy} onClick={() => { const target = importing; activeImport.current = undefined; setPending(undefined); setImporting(undefined); if (target) void props.releaseImport(target); }}>取消导入</button></section>}
    {tour.at !== null && <CoachTour stops={connectionStops(inDemo, () => setDocs(true), Boolean(greeting))} at={tour.at} find={key => section.current?.querySelector(`[data-coach="${key}"]`) ?? null} go={tour.go} finish={tour.finish} focus={tour.asked} />}
    {docs && <LookupDialog entry={API_DOCS_ENTRY} close={() => setDocs(false)} />}
  </section>;
}
