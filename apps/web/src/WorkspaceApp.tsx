import { TutorialProgressStore } from './tutorials';
import { TutorialEntry, TutorialGate, sessionTutorialReady, useWorkspaceTutorial } from './tutorials/TutorialGate';
import { loopTeaching } from './workspace/loop-teaching';
import { canvasSessionAvailable, canvasSessionDraft } from './workspace/canvas-session';
import { CanvasWorkbench } from './workspace/CanvasWorkbench';
import { CanvasWorkspaceStore } from './workspace/canvas-store';
import { canvasApi } from './workspace/canvas-api';
import { createDesktopBridge } from './desktop/bridge';
import type { DesktopBridge } from './desktop/bridge';
import { useEffect, useRef, useState } from 'react';
import { VERSIONS } from '@agent-learning/contracts';
import type { ApiClient, CourseManifest, Draft, LevelManifest, MigrationRegistry } from '@agent-learning/contracts';
import { SessionWorkspace } from './levels/session/SessionWorkspace';
import { sessionControllerFor, useSessionState } from './levels/session/lifetime';
import { sessionBudget, sessionBudgetPolicy } from './levels/session/presentation';
import { sessionRefreshCopy } from './levels/session/refresh-copy';
import { HttpSessionApiClient } from './api/session-client';
import type { SessionController } from './workspace/session-controller';
import { HttpApiClient, ApiFailure } from './api/client';
import { CredentialFiles, CredentialSession, browserFileAccess } from './credentials/files';
import type { CredentialFileAccess } from './credentials/files';
import { WorkspaceHeader } from './components/WorkspaceLayout';
import { Icon } from './ui/Icon';
import { setShowDevInfo, useShowDevInfo } from './ui/dev-info';
import { SecretGuard } from './workspace/privacy';
import { DraftUpgradeRequired, IndexedWorkspace } from './workspace/store';
import { DEMO_STORAGE, DemoContext, LEARNER_SELECTED_LEVEL } from './demo/entry';
import type { DemoEntry } from './demo/entry';

export interface WorkspaceServices { api: ApiClient; store: IndexedWorkspace; credentials: CredentialSession; files: CredentialFiles; desktopFlushers?: Set<() => Promise<void>>; tutorialStore?: TutorialProgressStore; /** 网页版把自己的桥接放在这里；不给时沿用桌面外壳的桥接。 */ bridge?: DesktopBridge; /** 画布草稿存在哪。不给时用学习者自己的草稿库。 */ canvasStore?: CanvasWorkspaceStore; /** 纯网页版才有演示。不给时页面上不出现演示入口。 */ demo?: DemoEntry }
export function createBrowserWorkspace(options: { api?: ApiClient; databaseName?: string; fileAccess?: CredentialFileAccess } = {}): WorkspaceServices {
  const secrets = new SecretGuard();
  const api = options.api ?? new HttpApiClient(secrets);
  const store = new IndexedWorkspace(options.databaseName ?? 'agent-learning-workspace-v2', secrets);
  return { api, store, credentials: new CredentialSession(api, secrets), files: new CredentialFiles(options.fileAccess ?? browserFileAccess(), store, secrets), desktopFlushers: new Set() };
}
export interface WorkspaceAppProps {
  services: WorkspaceServices;
  migrations?: MigrationRegistry<Draft>;
  initializeDraft?: (level: LevelManifest, draft: Draft) => Draft;
}
const messageOf = (error: unknown) => error instanceof ApiFailure ? error.message : '操作未完成，请保留当前页面并重试。';

export function WorkspaceApp(props: WorkspaceAppProps) {
  const { api, store, files, credentials } = props.services;
  const devInfo = useShowDevInfo();
  const [bridge] = useState(() => props.services.bridge ?? createDesktopBridge());
  const [canvasStore] = useState(() => props.services.canvasStore ?? new CanvasWorkspaceStore());
  const demo = props.services.demo;
  // 演示里打开过哪一关单独记，不改学习者自己上次停在哪。
  const selectedLevelKey = demo?.active ? DEMO_STORAGE.selectedLevel : LEARNER_SELECTED_LEVEL;
  const [tutorialStore] = useState(() => props.services.tutorialStore ?? new TutorialProgressStore());
  const [tutorialIdentity, setTutorialIdentity] = useState<{ workspaceId: string; origin: string }>();
  const [tutorialEntry, setTutorialEntry] = useState(0);
  const [tutorialTransaction, setTutorialTransaction] = useState(false);
  const opening = useRef(0);
  const initialization = useRef<Promise<void>>(Promise.resolve());
  const sessionControllerRef = useRef<SessionController | undefined>(undefined);
  const [sessionId, setSessionId] = useState('');
  const [canvasAvailable, setCanvasAvailable] = useState<string[]>(['connect-model']);
  const [canvasLocked, setCanvasLocked] = useState(false);
  const [sessionAvailable, setSessionAvailable] = useState(false);
  const refreshSessionAvailability = async () => { const [saved, workspace] = await Promise.all([canvasApi.lastPassed('build-loop'), canvasApi.workspace()]); const available = canvasSessionAvailable(saved, workspace); setSessionAvailable(available); return available; };
  useEffect(() => { const unregister = bridge?.registerFlush(async () => { await initialization.current; await sessionControllerRef.current?.flush(); await canvasStore.flush(); await Promise.all([...props.services.desktopFlushers ?? []].map(flush => flush())); const reading = await tutorialStore.flush(); if (!reading.ok) throw new Error('阅读进度尚未保存，请重试。'); }); return () => { unregister?.(); bridge?.dispose(); }; }, [bridge, canvasStore, tutorialStore]);
  const [course, setCourse] = useState<CourseManifest>();
  const [levels, setLevels] = useState<LevelManifest[]>([]);
  const [selected, setSelected] = useState<LevelManifest>();
  const [sessionDraft, setSessionDraft] = useState<Draft>();
  const [sessionController, setSessionController] = useState<SessionController>();
  const sessionState = useSessionState(sessionController);
  const sessionLocked = Boolean(sessionState && !sessionState.canEdit);
  const sessionLevel = levels.find(level => level.id === 'session-control');
  const [progress, setProgress] = useState<string[]>([]);
  const [message, setMessage] = useState('正在恢复浏览器工作区…');
  const [expired, setExpired] = useState(false);
  const loading = useRef(false);
  const [connecting, setConnecting] = useState(true);
  const [upgrade, setUpgrade] = useState<DraftUpgradeRequired>();
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [barSlot, setBarSlot] = useState<HTMLDivElement | null>(null);
  const [panelFullscreen, setPanelFullscreen] = useState(false);
  const navigationTrigger = useRef<HTMLButtonElement>(null);
  const navigationClose = useRef<HTMLButtonElement>(null);
  const fullscreenTrigger = useRef<HTMLButtonElement>(null);
  const tutorial = useWorkspaceTutorial(tutorialStore, tutorialIdentity, selected?.id, tutorialEntry, selected?.id === 'session-control' && !sessionTutorialReady(sessionState, connecting), () => { setPanelFullscreen(false); setNavigationOpen(true); }, tutorialTransaction);
  useEffect(() => { if (navigationOpen && !panelFullscreen) navigationClose.current?.focus(); }, [navigationOpen, panelFullscreen]);
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || tutorial.modalOpen) return;
      if (panelFullscreen) { setPanelFullscreen(false); fullscreenTrigger.current?.focus(); }
      else if (navigationOpen) { setNavigationOpen(false); navigationTrigger.current?.focus(); }
    };
    document.addEventListener('keydown', onEscape);
    return () => document.removeEventListener('keydown', onEscape);
  }, [navigationOpen, panelFullscreen, tutorial.modalOpen]);
  const closeNavigation = () => { setNavigationOpen(false); navigationTrigger.current?.focus(); };
  const refreshProgress = async () => setProgress((await store.progress()).filter(item => item.completedSnapshotIds.length).map(item => item.levelId));
  const openLevel = async (level: LevelManifest) => {
    if (canvasLocked && !(level.id === 'session-control' && sessionLocked)) return;
    const request = ++opening.current;
    // Guard the actual action as well as disabled navigation buttons (including startup restoration).
    const available = ['connect-model', 'compose-messages', 'call-tools', 'build-loop'].includes(level.id) ? (await canvasApi.catalog(level.id)).available : level.id === 'session-control' ? await refreshSessionAvailability() : false;
    if (!available || request !== opening.current) return;
    setTutorialEntry(value => value + 1);
    localStorage.setItem(selectedLevelKey, level.id);
    setSelected(level); setUpgrade(undefined); closeNavigation(); setPanelFullscreen(false);
    if (['connect-model', 'compose-messages', 'call-tools', 'build-loop'].includes(level.id)) return;
    try {
      const workspace = await canvasApi.workspace();
      const savedLoop = await canvasApi.lastPassed('build-loop');
      if (!canvasSessionAvailable(savedLoop, workspace)) throw new Error('需要新版第四关两题完整通过。');
      const previous = await canvasStore.load(workspace.workspaceId, 'build-loop');
      const imported = canvasSessionDraft(level, savedLoop, previous ?? []);
      const opened = await store.openDraft(level, [], imported);
      const initialized = props.initializeDraft?.(level, structuredClone(opened)) ?? opened;
      if (JSON.stringify(initialized) !== JSON.stringify(opened)) {
        const saved = await store.saveDraft(initialized, opened.revision);
        if (saved.status !== 'saved') throw new Error('DRAFT_INITIALIZATION_FAILED');
      }
      if (level.id === 'session-control') setSessionDraft(previous => previous ?? opened);
    }
    catch (error) { if (error instanceof DraftUpgradeRequired) setUpgrade(error); else setMessage('无法打开本地草稿，请检查浏览器存储权限。'); }
  };
  const initialize = async (create = false) => {
    if (loading.current) return;
    loading.current = true; setConnecting(true);
    try {
      const session = create ? await api.createSession({ protocolVersion: VERSIONS.api }) : await api.getSession().catch(error => {
        if (error instanceof ApiFailure && (error.sessionCondition === 'missing' || error.sessionCondition === 'restarted')) return api.createSession({ protocolVersion: VERSIONS.api });
        throw error;
      });
      setSessionId(session.sessionId);
      setTutorialIdentity(await canvasApi.workspace());
      const catalogs = await Promise.all(['connect-model', 'compose-messages', 'call-tools', 'build-loop'].map(id => canvasApi.catalog(id)));
      const canvasUnlocked = catalogs.filter(c => c.available).map(c => c.taskSet.levelId); setCanvasAvailable(canvasUnlocked);
      credentials.synchronize(session.credentials); const sessionUnlocked = await refreshSessionAvailability(); setExpired(false);
      const manifest = (await api.getCourse(VERSIONS.course)).course;
      const entries = await Promise.all(manifest.levels.map(ref => api.getLevel(ref.id, ref.version).then(response => response.level)));
      setCourse(manifest); setLevels(entries); await refreshProgress();
      let recovery: Promise<void> | undefined;
      if (entries.some(level => level.id === 'session-control')) {
        const control = await sessionControllerFor(props.services); sessionControllerRef.current = control; setSessionController(control);
        recovery = control.recover().catch(() => undefined); // The controller owns recovery diagnostics, including clearing them after success.
        control.observe();
      }
      const activeReport = session.activeEvaluations[0] ? (await api.getEvaluation(session.activeEvaluations[0].evaluationId)).report : undefined;
      const available = (await store.progress()).filter(item => item.completedSnapshotIds.length).map(item => item.levelId);
      const initial = entries.find(item => item.id === activeReport?.snapshot.levelId) ?? entries.find(item => item.id === localStorage.getItem(selectedLevelKey) && (['connect-model', 'compose-messages', 'call-tools', 'build-loop'].includes(item.id) ? canvasUnlocked.includes(item.id as typeof canvasUnlocked[number]) : item.id === 'session-control' ? sessionUnlocked : available.includes(item.id) || item.prerequisites.every(id => available.includes(id)))) ?? entries[0];
      if (initial) await openLevel(initial);
      setMessage(bridge ? '' : '这是浏览器预览：作品只保存在这个浏览器里。正式学习请打开桌面应用。');
      await files.restoreHandle().catch(() => false);
      await recovery;
    } catch (error) {
      setExpired(error instanceof ApiFailure && error.expired);
      setMessage(error instanceof ApiFailure && error.sessionCondition === 'restarted' ? '课程服务重新启动过了。点“建立新会话”继续，再重新连接模型；你的画布和成绩都还在。' : error instanceof ApiFailure && error.expired ? '连接已过期。点“建立新会话”继续，再重新连接模型；你的画布和成绩都还在。' : error instanceof ApiFailure && error.code === 'NETWORK_ERROR' ? '暂时连不上课程服务，请稍后重试。你的画布和成绩都还在。' : messageOf(error));
    } finally { loading.current = false; setConnecting(false); }
  };
  const load = (create = false) => { const pending = initialize(create); initialization.current = pending; return pending; };
  useEffect(() => { void load(); }, []);
  const canvasLevelIds = ['connect-model', 'compose-messages', 'call-tools', 'build-loop'];
  // Canvas levels put their own controls into the top bar; other screens show the course title there.
  const sessionSelected = selected?.id === 'session-control';
  // The session level does the same, so every level shares one bar and none stacks a header of its own.
  const workbenchLevel = Boolean(selected && (canvasLevelIds.includes(selected.id) || sessionSelected));
  const levelOpen = (level: LevelManifest) => canvasLevelIds.includes(level.id) ? canvasAvailable.includes(level.id) : level.id === 'session-control' ? sessionAvailable : progress.includes(level.id) || level.prerequisites.every(id => progress.includes(id));
  // A level opens only once the one before it is completed, so an open successor means this level was passed.
  const levelPassed = (level: LevelManifest, index: number) => { const next = levels[index + 1]; return next ? levelOpen(next) : progress.includes(level.id); };
  const directoryLabel = navigationOpen ? '关闭目录' : '打开目录';
  const demoLink = !demo ? null : demo.active
    ? <a className="demo-link" href={demo.exit} title="回到你自己的学习进度">退出演示</a>
    : <a className="demo-link" href={demo.enter(selected?.id)} title="不用 API key，看本关的参考方案怎么跑。演示的成绩不算数。">看演示</a>;
  const levelEntry = <><TutorialEntry compact gate={tutorial} />{demoLink}</>;
  return <DemoContext.Provider value={demo}><main className={`app${panelFullscreen ? ' workspace-fullscreen' : ''}${workbenchLevel ? ' app-workbench' : ''}`}><WorkspaceHeader slotRef={setBarSlot} {...(workbenchLevel ? {} : { title: course?.title ?? '从零开始的 Agent 学习', subtitle: `当前关卡：${selected?.title ?? '正在连接'}` })} start={<button ref={navigationTrigger} className="icon-button" aria-label={directoryLabel} title={directoryLabel} aria-controls="course-navigation" aria-expanded={navigationOpen && !panelFullscreen} disabled={!selected || canvasLocked || panelFullscreen} onClick={() => setNavigationOpen(value => !value)}><Icon name="panel" size={17} /></button>}>{!workbenchLevel && <span className="version">v{VERSIONS.product}</span>}</WorkspaceHeader>
    {selected && tutorial.required && !tutorial.modalOpen && tutorial.snapshot && (tutorial.deferred
      ? <p className="app-notice" role="status">先处理活动任务或恢复状态；空闲后阅读本关入场教学。</p>
      : <p className="app-notice" role="status">本关的入场教学还没有读完，读完后才能操作本关。<button onClick={tutorial.openIntro}>继续入场教学</button></p>)}
    {demo?.active && <p className="app-notice demo-notice" role="status"><strong>这是演示</strong><span>模型的回复是事先写好的，不会调用真实模型，也不需要 API key。{sessionSelected ? '每一轮的接线已经替你接好，照页面上的提示建会话、点运行就行。' : '画布上是本关的参考方案，点“运行”看它怎么跑。'}这里的成绩不算数，也不会解锁关卡。</span><a href={demo.exit}>退出演示</a></p>}
    <TutorialGate compact gate={tutorial} directoryRef={navigationTrigger} {...(bridge ? { bridge } : {})} />
    {(!selected || sessionSelected || expired) && message && <p className="banner" role="status">{message}</p>}
    {sessionState?.recoveryStage && <p role="status">会话恢复：{sessionRefreshCopy.stages[sessionState.recoveryStage]}。{sessionState.phase === 'unknown' && '上次恢复未完成，工作区仍保持锁定。'}</p>}
    {sessionState?.phase === 'unknown' && <div role="alert"><p>{sessionState.error}</p><button onClick={() => { void sessionController?.recover().catch(() => undefined); }}>重新查询会话状态</button></div>}
    {expired && <button disabled={connecting} onClick={() => { void load(true); }}>建立新会话</button>}
    {!course && !expired && <button disabled={connecting} onClick={() => { void load(); }}>重新连接课程服务</button>}
    <div className={`workspace-layout${navigationOpen ? ' navigation-open' : ''}${panelFullscreen ? ' panel-fullscreen' : ''}`}>{navigationOpen && !panelFullscreen && <div className="course-backdrop" onClick={closeNavigation} />}<nav id="course-navigation" aria-label="课程导航" aria-hidden={!navigationOpen || panelFullscreen} inert={!navigationOpen || panelFullscreen} className="course-navigation">
      <div className="course-heading"><div><strong>学习路线</strong><small>{course?.title}</small></div><button ref={navigationClose} className="icon-button navigation-close" aria-label="关闭目录" title="关闭目录" onClick={closeNavigation}><Icon name="close" /></button></div>
      <div className="course-levels">{levels.map((level, index) => {
        const open = levelOpen(level), passed = levelPassed(level, index), current = selected?.id === level.id;
        return <button key={level.id} className="course-level" data-state={passed ? 'passed' : open ? 'open' : 'locked'} aria-current={current ? 'step' : undefined} disabled={canvasLocked || !open} onClick={() => { void openLevel(level); }}>
          <span className="course-level-mark">{passed ? <Icon name="check" size={15} /> : open ? index + 1 : <Icon name="lock" size={14} />}</span>
          <strong>第 {index + 1} 关 · {level.title}</strong>
          <small>{passed ? (current ? '已通关 · 当前关卡' : '已通关 · 可重玩') : open ? (current ? '当前关卡' : '已开放') : '完成前一关后开放'}</small>
        </button>;
      })}{course?.futureRoute.map(item => <p className="future" key={item.title}>{item.title}<small>{item.description}</small></p>)}</div>
      {demo && !demo.active && <a className="course-demo" href={demo.enter()}>没有 API key？先看演示</a>}
      <div className="course-version"><span>版本 v{VERSIONS.product}</span><label className="course-dev-info"><input type="checkbox" checked={devInfo} onChange={event => setShowDevInfo(event.target.checked)} />显示开发信息</label></div>
    </nav>
    <div className={`workspace-content${selected && ['connect-model', 'compose-messages', 'call-tools', 'build-loop'].includes(selected.authoring.view.kind) ? ' graphical-workspace' : ''}`}>{upgrade && <section><h2>草稿版本需要迁移</h2><p>{upgrade.message}（{upgrade.version}）</p><button disabled={!props.migrations} onClick={() => { if (!props.migrations) return; void store.migrateDraftCopy(upgrade.draftId, props.migrations).then(result => { if (result.ok) setUpgrade(undefined); else setMessage(result.diagnostics.map(item => item.message).join('\n')); }); }}>创建当前版本副本</button>{!props.migrations && <p>当前发布没有注册此版本迁移；原稿保持不变。</p>}</section>}
    {sessionLocked && selected?.id !== 'session-control' && <p className="session-readonly">第五关工作区正在执行或等待确认，本关方案与启动入口只读。{sessionLevel && <button onClick={() => { void openLevel(sessionLevel); }}>查看活动会话</button>}</p>}
    <fieldset className="legacy-session-lock" disabled={sessionLocked}>
    {selected && sessionId && ['connect-model', 'compose-messages', 'call-tools', 'build-loop'].includes(selected.id) && <CanvasWorkbench barSlot={barSlot} tutorialEntry={levelEntry} tutorialBlocked={tutorial.required || tutorial.optionalBlocked} api={api} sessionId={sessionId} levelId={selected.id} {...(bridge ? { bridge } : {})} store={canvasStore} externalLocked={sessionLocked} interactionSuspended={tutorial.suspended} onTutorial={tutorial.openMore} onTutorialTransaction={setTutorialTransaction} {...(selected.id === 'build-loop' ? { plugin: loopTeaching } : {})} onAvailable={values => { setCanvasAvailable(values); if (selected.id === 'build-loop') void refreshSessionAvailability().catch(() => setSessionAvailable(false)); }} onLocked={setCanvasLocked} onNext={id => { const level = levels.find(l => l.id === id); if (level) void openLevel(level); }} />}
    </fieldset>
    {sessionDraft && sessionLevel && sessionController && <div className="session-workspace-host" hidden={selected?.id !== 'session-control'}><SessionWorkspace barSlot={barSlot} tutorialEntry={levelEntry} tutorialRequired={tutorial.required} interactionSuspended={tutorial.modalOpen} onTutorial={tutorial.openMore} active={selected?.id === 'session-control'} sessionId={sessionId} {...(bridge ? { bridge } : {})} services={props.services} level={sessionLevel} initialDraft={sessionDraft} controller={sessionController} onCompletion={() => { void refreshProgress(); }} onNavigation={() => setNavigationOpen(true)} preflight={async (current, selectedBindingRefs) => {
      credentials.synchronize((await api.getSession()).credentials);
      const bindingRefs = selectedBindingRefs ?? current.solution.bindings.map(binding => ({ bindingId: binding.bindingId, generation: binding.kind === 'tool' ? 0 : credentials.status(binding.bindingId)?.generation ?? null }));
      const response = await new HttpSessionApiClient(store.secrets).compileSession({ schemaVersion: '1.0.0', workspaceId: sessionController.workspaceId, levelId: sessionLevel.id, levelVersion: sessionLevel.version, solution: current.solution, bindingRefs, maxModelCalls: sessionBudget(current), budgetPolicy: sessionBudgetPolicy(current), topic: sessionController.getSnapshot().archive?.session.topic ?? 'arithmetic', currentInput: '检查当前方案的实际配置与接线' });
      return { result: response.result, configuration: response.configuration && response.configurationFingerprint ? { levelId: sessionLevel.id, levelVersion: sessionLevel.version, solution: response.configuration.solution, bindingRefs, maxModelCalls: sessionBudget(current), budgetPolicy: sessionBudgetPolicy(current), configurationFingerprint: response.configurationFingerprint } : null };
    }} /></div>}
    {!selected && <section className="empty"><h2>正在打开课程…</h2><p>如果一直停在这里，请重新打开应用。</p></section>}</div></div>
  </main></DemoContext.Provider>;
}
