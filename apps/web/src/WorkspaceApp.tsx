import { TutorialProgressStore } from './tutorials';
import { TutorialEntry, TutorialGate, sessionTutorialReady, useWorkspaceTutorial } from './tutorials/TutorialGate';
import { openedDraft, sessionLevelAvailable, sessionLevelDraft } from './workspace/session-start';
import { CanvasWorkbench } from './workspace/CanvasWorkbench';
import { CanvasWorkspaceStore } from './workspace/canvas-store';
import { canvasApi } from './workspace/canvas-api';
import type { PageBridge } from './workspace/page-bridge';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { VERSIONS } from '@agent-learning/contracts';
import type { ApiClient, CourseManifest, Draft, LevelManifest, MigrationRegistry, ProjectFiles, SandboxTestResult } from '@agent-learning/contracts';
import { SessionLevelHost } from './levels/session/SessionLevelHost';
import { sessionControlFor, useSessionStates } from './levels/session/lifetime';
import { SESSION_PAGES, getSessionPage } from './levels/session/pages';
import { CANVAS_LEVEL_IDS } from '../../../packages/levels/src/canvas-tasks';
import type { CanvasLevelId } from '../../../packages/levels/src/canvas-tasks';
import type { SessionControl } from './local-backend/session-control';
import type { SessionService } from './local-backend/session-service';
import { HttpApiClient, ApiFailure } from './api/client';
import { CredentialSession } from './credentials/session';
import { WorkspaceHeader } from './components/WorkspaceLayout';
import { Icon } from './ui/Icon';
import { setShowDevInfo, useShowDevInfo } from './ui/dev-info';
import { setReduceMotion, useExit, useMotionReduced } from './ui/motion';
import { SecretGuard } from './workspace/privacy';
import { DraftUpgradeRequired, IndexedWorkspace } from './workspace/store';
import { DEMO_STORAGE, DemoContext, LEARNER_SELECTED_LEVEL } from './demo/entry';
import { DemoLink } from './demo/DemoLink';
import { readCarry } from './demo/carry';
import { useCarryIn, useDemoDoor } from './demo/door';
import { useRedesignNotice } from './workspace/redesign-notice';
import { useRestartLevel } from './workspace/restart-level';
import { restartLosses, restartSessionLevel } from './levels/session/restart';
import { forgetFirstTime } from './levels/first-time';
import { courseLevels } from './levels/course-stamps';
import { StaffProvider, createStaffStore, staffName } from './story';
import type { MemoryStore } from './workspace/memory-store';
import type { ProjectStore } from './workspace/project-store';
import type { SkillStore } from './workspace/skill-store';
import type { DemoEntry } from './demo/entry';

export interface WorkspaceServices { /** 会话关卡的控制。由页面里的本地后端提供。 */ sessions?: Pick<SessionService, 'open'>; api: ApiClient; store: IndexedWorkspace; credentials: CredentialSession; flushers?: Set<() => Promise<void>>; tutorialStore?: TutorialProgressStore; /** 记住连接、凭据文件、离开页面前保存。只有单独渲染组件的测试才不给。 */ bridge?: PageBridge; /** 画布草稿存在哪。不给时用学习者自己的草稿库。 */ canvasStore?: CanvasWorkspaceStore; /** 不给时页面上不出现演示入口。 */ demo?: DemoEntry; /** 第七关起的 Skill 可用列表存在哪。不给时用学习者自己的库。 */ skillStore?: SkillStore; /** 第八关起的记忆存在哪。不给时用学习者自己的库。 */ memoryStore?: MemoryStore; /** 第九关的派件程序存在哪。不给时用学习者自己的库。 */ projectStore?: ProjectStore; /** 第九关跑测试。不给时打开这次页面的测试沙箱；给 null 表示跑不了。 */ projectTests?: ((files: ProjectFiles) => Promise<SandboxTestResult>) | null }
export function createBrowserWorkspace(options: { api?: ApiClient; databaseName?: string } = {}): WorkspaceServices {
  const secrets = new SecretGuard();
  const api = options.api ?? new HttpApiClient(secrets);
  const store = new IndexedWorkspace(options.databaseName ?? 'agent-learning-workspace-v2', secrets);
  return { api, store, credentials: new CredentialSession(), flushers: new Set() };
}
export interface WorkspaceAppProps {
  services: WorkspaceServices;
  migrations?: MigrationRegistry<Draft>;
  initializeDraft?: (level: LevelManifest, draft: Draft) => Draft;
}
const isCanvasLevel = (id: string): id is CanvasLevelId => CANVAS_LEVEL_IDS.some(value => value === id);
const messageOf = (error: unknown) => error instanceof ApiFailure ? error.message : '操作未完成，请保留当前页面并重试。';

export function WorkspaceApp(props: WorkspaceAppProps) {
  const { api, store, credentials } = props.services;
  const devInfo = useShowDevInfo(), reduceMotion = useMotionReduced(), backdropLeaving = useExit<HTMLDivElement>();
  const bridge = props.services.bridge;
  const [canvasStore] = useState(() => props.services.canvasStore ?? new CanvasWorkspaceStore());
  const demo = props.services.demo;
  // 演示里打开过哪一关单独记，不改学习者自己上次停在哪。
  const [staff] = useState(() => createStaffStore(demo?.active ? DEMO_STORAGE.staff : undefined));
  const selectedLevelKey = demo?.active ? DEMO_STORAGE.selectedLevel : LEARNER_SELECTED_LEVEL;
  const [tutorialStore] = useState(() => props.services.tutorialStore ?? new TutorialProgressStore());
  const [tutorialIdentity, setTutorialIdentity] = useState<{ workspaceId: string; origin: string }>();
  const [tutorialEntry, setTutorialEntry] = useState(0);
  const [tutorialTransaction, setTutorialTransaction] = useState(false);
  const opening = useRef(0);
  const initialization = useRef<Promise<void>>(Promise.resolve());
  const sessionControls = useRef<ReadonlyMap<string, SessionControl>>(new Map());
  const [sessionId, setSessionId] = useState('');
  const [canvasAvailable, setCanvasAvailable] = useState<string[]>(['connect-model']), [canvasPassed, setCanvasPassed] = useState<string[]>([]);
  const [canvasLocked, setCanvasLocked] = useState(false);
  // 会话关卡可以有好几关：能不能进、草稿、控制，都按关卡 ID 存。
  const [sessionAvailable, setSessionAvailable] = useState<string[]>([]);
  const refreshSessionAvailability = async () => {
    const open = await Promise.all(SESSION_PAGES.map(page => sessionLevelAvailable(page.definition, store, demo?.active)));
    const available = SESSION_PAGES.filter((_page, index) => open[index]).map(page => page.definition.level.id); setSessionAvailable(available); return available;
  };
  useEffect(() => { const unregister = bridge?.registerFlush(async () => { await initialization.current; for (const control of sessionControls.current.values()) await control.flush(); await canvasStore.flush(); await Promise.all([...props.services.flushers ?? []].map(flush => flush())); const reading = await tutorialStore.flush(); if (!reading.ok) throw new Error('阅读进度尚未保存，请重试。'); }); return () => { unregister?.(); bridge?.dispose(); }; }, [bridge, canvasStore, tutorialStore]);
  const [course, setCourse] = useState<CourseManifest>();
  const [levels, setLevels] = useState<LevelManifest[]>([]);
  const [selected, setSelected] = useState<LevelManifest>();
  const [sessionDrafts, setSessionDrafts] = useState<Readonly<Record<string, Draft>>>({});
  const [controls, setControls] = useState<ReadonlyMap<string, SessionControl>>(sessionControls.current);
  const sessionStates = useSessionStates(controls);
  const sessionLocked = [...sessionStates.values()].some(state => !state.canEdit);
  // 占着工作区的是哪一关：正在运行的会话在谁那里。
  const busyLevel = levels.find(level => { const state = sessionStates.get(level.id); return state && !state.canEdit && state.sessions.some(session => session.agentSessionId === state.activeSession); })
    ?? levels.find(level => { const state = sessionStates.get(level.id); return state && !state.canEdit && state.phase !== 'loading'; });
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
  const tutorial = useWorkspaceTutorial(tutorialStore, tutorialIdentity, selected?.id, tutorialEntry, Boolean(selected && getSessionPage(selected.id)) && !sessionTutorialReady(sessionStates.get(selected?.id ?? ''), connecting), () => { setPanelFullscreen(false); setNavigationOpen(true); }, tutorialTransaction);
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
  const levelName = (id: string) => { const index = levels.findIndex(level => level.id === id); return index < 0 ? id : `第 ${index + 1} 关 · ${levels[index]!.title}`; };
  const door = useDemoDoor({ demo, api, bridge, levelName });
  const [canvasReload, setCanvasReload] = useState(0);
  // 第十一关毕业以后：从目录点“自由试运行”，打开第十一关的那一页。每点一次加一。
  const [freeRun, setFreeRun] = useState(0);
  const carry = useCarryIn({ active: Boolean(demo && !demo.active), store: canvasStore, staff, levelName, passed: async id => isCanvasLevel(id) && (await canvasApi.catalog(id)).passed, changed: () => setCanvasReload(value => value + 1) });
  const redesign = useRedesignNotice({ demo: Boolean(demo?.active), store, canvasStore });
  const closeNavigation = () => { setNavigationOpen(false); navigationTrigger.current?.focus(); };
  // 会话关卡通没通关：只认关卡现在这一版的通关快照。
  const refreshProgress = async () => setProgress([...new Set((await store.snapshots()).filter(item => item.levelVersion === getSessionPage(item.levelId)?.definition.level.version).map(item => item.levelId))]);
  const openLevel = async (level: LevelManifest) => {
    if (canvasLocked && !(getSessionPage(level.id) && sessionLocked)) return;
    const request = ++opening.current;
    // Guard the actual action as well as disabled navigation buttons (including startup restoration).
    const available = isCanvasLevel(level.id) ? (await canvasApi.catalog(level.id)).available : (await refreshSessionAvailability()).includes(level.id);
    if (!available || request !== opening.current) return;
    setTutorialEntry(value => value + 1);
    localStorage.setItem(selectedLevelKey, level.id);
    setSelected(level); setUpgrade(undefined); closeNavigation(); setPanelFullscreen(false);
    void redesign.opened(level.id).catch(() => undefined);
    const page = getSessionPage(level.id); if (!page) return;
    try {
      const imported = await sessionLevelDraft(page.definition, { store, canvasStore }, demo?.active, staffName(staff));
      const opened = await store.openDraft(level, [], imported);
      // 旧接法的草稿先把只给数据的组件从执行线上拿下来，再存回去；有认不得的组件的，从这一关的开头重来。
      const rewired = openedDraft(structuredClone(opened), imported);
      const initialized = props.initializeDraft?.(level, rewired) ?? rewired;
      let current = opened;
      if (JSON.stringify(initialized) !== JSON.stringify(opened)) {
        const saved = await store.saveDraft(initialized, opened.revision);
        if (saved.status !== 'saved') throw new Error('DRAFT_INITIALIZATION_FAILED');
        current = saved.draft;
      }
      setSessionDrafts(previous => previous[level.id] ? previous : { ...previous, [level.id]: current });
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
      const workspace = await canvasApi.workspace(); setTutorialIdentity(workspace);
      // 从演示带回来的，赶在打开关卡之前放好。放不进去也不耽误学习。
      await carry.receive(workspace.workspaceId).catch(() => undefined);
      const catalogs = await Promise.all(CANVAS_LEVEL_IDS.map(id => canvasApi.catalog(id)));
      const canvasUnlocked = catalogs.filter(c => c.available).map(c => c.taskSet.levelId); setCanvasAvailable(canvasUnlocked); setCanvasPassed(catalogs.filter(c => c.passed).map(c => c.taskSet.levelId));
      credentials.synchronize(session.credentials); setExpired(false);
      const manifest = (await api.getCourse(VERSIONS.course)).course;
      const entries = await Promise.all(manifest.levels.map(ref => api.getLevel(ref.id, ref.version).then(response => response.level)));
      const sessionUnlocked = await refreshSessionAvailability();
      setCourse(manifest); setLevels(entries); await refreshProgress();
      const opened = new Map<string, SessionControl>();
      for (const level of entries) if (getSessionPage(level.id)) opened.set(level.id, await sessionControlFor(props.services, level.id));
      sessionControls.current = opened; setControls(opened);
      const activeReport = session.activeEvaluations[0] ? (await api.getEvaluation(session.activeEvaluations[0].evaluationId)).report : undefined;
      const initial = entries.find(item => item.id === activeReport?.snapshot.levelId) ?? entries.find(item => item.id === localStorage.getItem(selectedLevelKey) && (isCanvasLevel(item.id) ? canvasUnlocked.includes(item.id) : sessionUnlocked.includes(item.id))) ?? entries[0];
      if (initial) await openLevel(initial);
      setMessage('');
    } catch (error) {
      setExpired(error instanceof ApiFailure && error.expired);
      setMessage(error instanceof ApiFailure && error.sessionCondition === 'restarted' ? '页面里的课程数据重新加载过了。点“重新开始”继续，再重新连接模型；你的画布和成绩都还在。' : error instanceof ApiFailure && error.expired ? '页面开得太久，模型连接已过期。点“重新开始”继续，再重新连接模型；你的画布和成绩都还在。' : error instanceof ApiFailure && error.code === 'NETWORK_ERROR' ? '课程数据没有读出来，请再试一次。你的画布和成绩都还在。' : messageOf(error));
    } finally { loading.current = false; setConnecting(false); }
  };
  /** 正在换回开头的那一关：它的页面先撤下来，免得还没写完的又把旧的存回去；换好再重新打开。 */
  const [restarting, setRestarting] = useState('');
  const restartLevel = async (levelId: string) => {
    const level = levels.find(item => item.id === levelId)!, page = getSessionPage(levelId), control = controls.get(levelId);
    await Promise.all([...props.services.flushers ?? []].map(flush => flush())); await canvasStore.flush();
    flushSync(() => setRestarting(levelId));
    try {
      if (page && control) {
        const start = await sessionLevelDraft(page.definition, { store, canvasStore }, demo?.active, staffName(staff));
        await restartSessionLevel({ services: props.services, page, control, start: props.initializeDraft?.(level, start) ?? start, saved: draft => setSessionDrafts(previous => ({ ...previous, [levelId]: draft })) });
      } else { const { workspaceId } = await canvasApi.workspace(); await canvasApi.restart(levelId); await canvasStore.startOver(workspaceId, levelId); }
      forgetFirstTime(levelId, Boolean(demo?.active));
    } finally { setRestarting(''); }
  };
  const load = (create = false) => { const pending = initialize(create); initialization.current = pending; return pending; };
  useEffect(() => { void load(); }, []);
  // Canvas levels put their own controls into the top bar; other screens show the course title there.
  const sessionSelected = Boolean(selected && getSessionPage(selected.id));
  // The session level does the same, so every level shares one bar and none stacks a header of its own.
  const workbenchLevel = Boolean(selected && (isCanvasLevel(selected.id) || sessionSelected));
  const levelOpen = (level: LevelManifest) => isCanvasLevel(level.id) ? canvasAvailable.includes(level.id) : sessionAvailable.includes(level.id);
  // 第 1–4 关通没通关，后端说了算。会话关卡看下一关开没开；演示里每关都开着，所以看自己的记录。
  const levelPassed = (level: LevelManifest, index: number) => { if (isCanvasLevel(level.id)) return canvasPassed.includes(level.id); const next = levels[index + 1]; return next && !demo?.active ? levelOpen(next) : progress.includes(level.id); };
  const directoryLabel = navigationOpen ? '关闭目录' : '打开目录';
  // 毕业页要的课程：每关的章和通关那天。画布关的通关时间问画布那边。
  const courseOf = async () => {
    const canvas = await Promise.all(levels.filter(level => isCanvasLevel(level.id) && canvasPassed.includes(level.id)).map(async level => [level.id, (await canvasApi.lastPassed(level.id).catch(() => null))?.completion?.completedAt ?? null] as const));
    return courseLevels(levels, await store.snapshots(), Object.fromEntries(canvas));
  };
  // 最后一关（第十一关）通关以后，目录最后多一条“自由试运行”。演示里没有。
  const graduationLevel = levels.find(level => getSessionPage(level.id)?.anniversary), freeOpen = Boolean(graduationLevel && !demo?.active && progress.includes(graduationLevel.id));
  const demoLink = !demo ? null : demo.active
    ? <DemoLink className="demo-link" to={demo.exit} title="回到你自己的学习进度">退出演示</DemoLink>
    : <DemoLink className="demo-link" to={demo.enter(selected?.id)} title="不用 API key，先在演示里走一遍。演示的成绩不算数。">看演示</DemoLink>;
  const carried = navigationOpen && demo && !demo.active ? readCarry() : null;
  const selectedPage = selected && getSessionPage(selected.id), selectedPassed = Boolean(selected && levelPassed(selected, levels.indexOf(selected)));
  const restart = useRestartLevel({ demo: Boolean(demo?.active), locked: canvasLocked || sessionLocked || tutorial.optionalBlocked, restart: restartLevel, level: !selected || tutorial.required ? null : { id: selected.id, name: levelName(selected.id), passed: selectedPassed, canvas: !selectedPage, losses: selectedPage ? restartLosses(selectedPage, selectedPassed) : [] } });
  const levelEntry = <><TutorialEntry compact gate={tutorial} />{restart.button}{demoLink}</>;
  return <DemoContext.Provider value={door.entry}><StaffProvider store={staff}><main className={`app${panelFullscreen ? ' workspace-fullscreen' : ''}${workbenchLevel ? ' app-workbench' : ''}`}><WorkspaceHeader slotRef={setBarSlot} {...(workbenchLevel ? {} : { title: course?.title ?? '从零开始的 Agent 学习', subtitle: `当前关卡：${selected?.title ?? '正在连接'}` })} start={<button ref={navigationTrigger} className="icon-button" aria-label={directoryLabel} title={directoryLabel} aria-controls="course-navigation" aria-expanded={navigationOpen && !panelFullscreen} disabled={!selected || canvasLocked || panelFullscreen} onClick={() => setNavigationOpen(value => !value)}><Icon name="panel" size={17} /></button>}>{!workbenchLevel && <span className="version">v{VERSIONS.product}</span>}</WorkspaceHeader>
    {selected && tutorial.required && !tutorial.modalOpen && tutorial.snapshot && (tutorial.deferred
      ? <p className="app-notice" role="status">先处理活动任务或恢复状态；空闲后阅读本关入场教学。</p>
      : <p className="app-notice" role="status">本关的入场教学还没有读完，读完后才能操作本关。<button onClick={tutorial.openIntro}>继续入场教学</button></p>)}
    {demo?.active && <p className="app-notice demo-notice" role="status"><strong><Icon name="play" size={13} />这是演示</strong><span className="demo-notice-main">回复是预设好的，不调用真实模型。自己加的要求可能不起作用，换了题目也可能接不上。想试自己的问题，请退出演示，用自己的 key。</span><span className="demo-notice-more">不想动手，就点“帮我做这一步”。成绩不算数。{selected && getSessionPage(selected.id)?.context && '用量是按字数模拟的。'}</span><DemoLink to={demo.exit}>退出演示</DemoLink></p>}
    {carry.notice}
    <TutorialGate compact gate={tutorial} directoryRef={navigationTrigger} {...(bridge ? { bridge } : {})} />
    {(!selected || sessionSelected || expired) && message && <p className="banner" role="status">{message}</p>}
    {[...controls].map(([id, control]) => sessionStates.get(id)?.phase === 'unknown' && <div role="alert" key={id}><p>{sessionStates.get(id)?.error}</p><button onClick={() => { void control.recover().catch(() => undefined); }}>重新读取会话</button></div>)}
    {expired && <button disabled={connecting} onClick={() => { void load(true); }}>重新开始</button>}
    {!course && !expired && <button disabled={connecting} onClick={() => { void load(); }}>重新读取课程</button>}
    <div className={`workspace-layout${navigationOpen ? ' navigation-open' : ''}${panelFullscreen ? ' panel-fullscreen' : ''}`}>{navigationOpen && !panelFullscreen && <div ref={backdropLeaving} className="course-backdrop" onClick={closeNavigation} />}<nav id="course-navigation" aria-label="课程导航" aria-hidden={!navigationOpen || panelFullscreen} inert={!navigationOpen || panelFullscreen} className="course-navigation">
      <div className="course-heading"><span className="station-symbol"><Icon name="compass" size={22} /></span><div><strong>学习路线</strong><small>{course?.title}</small></div><button ref={navigationClose} className="icon-button navigation-close" aria-label="关闭目录" title="关闭目录" onClick={closeNavigation}><Icon name="close" /></button></div>
      <div className="course-levels">{levels.map((level, index) => {
        const open = levelOpen(level), passed = levelPassed(level, index), current = selected?.id === level.id;
        return <button key={level.id} className="course-level" data-state={passed ? 'passed' : open ? 'open' : 'locked'} aria-current={current ? 'step' : undefined} disabled={canvasLocked || !open} onClick={() => { void openLevel(level); }}>
          <span className="course-level-mark">{passed ? <Icon name="check" size={15} /> : open ? index + 1 : <Icon name="lock" size={14} />}</span>
          <strong>第 {index + 1} 关 · {level.title}</strong>
          <small>{passed ? (current ? '已通关 · 当前关卡' : '已通关 · 可重玩') : open ? (current ? '当前关卡' : '已开放') : '完成前一关后开放'}</small>
        </button>;
      })}{course?.futureRoute.map((item, index) => <div className="course-level" key={item.title} data-state="upcoming">
          <span className="course-level-mark">{levels.length + index + 1}</span>
          <strong>第 {levels.length + index + 1} 关 · {item.title}</strong>
          <small>未开放 · {item.description}</small>
        </div>)}{freeOpen && graduationLevel && <button className="course-level course-free" data-state="open" disabled={canvasLocked} onClick={() => { void openLevel(graduationLevel).then(() => setFreeRun(value => value + 1)); }}>
          <span className="course-level-mark"><Icon name="play" size={14} /></span>
          <strong>自由试运行</strong>
          <small>毕业以后，拿毕业时的方案随便试，不计成绩</small>
        </button>}</div>
      {demo && !demo.active && <DemoLink className="course-demo" to={demo.enter()}>没有 API key？先看演示</DemoLink>}
      {carried && tutorialIdentity && Object.keys(carried.levels).some(id => !canvasPassed.includes(id)) && <button type="button" className="course-demo" disabled={canvasLocked} onClick={() => { closeNavigation(); void canvasStore.flush().then(() => carry.receive(tutorialIdentity.workspaceId, true)).catch(() => setMessage('没有放进来，请再试一次。')); }}>把演示里搭好的带过来</button>}
      <div className="course-version"><span>版本 v{VERSIONS.product}</span><label className="course-dev-info"><input type="checkbox" checked={reduceMotion} onChange={event => setReduceMotion(event.target.checked)} />减少动态效果</label><label className="course-dev-info"><input type="checkbox" checked={devInfo} onChange={event => setShowDevInfo(event.target.checked)} />显示开发信息</label></div>
    </nav>
    <div className={`workspace-content${selected && isCanvasLevel(selected.authoring.view.kind) ? ' graphical-workspace' : ''}`}>{upgrade && <section><h2>草稿版本需要迁移</h2><p>{upgrade.message}（{upgrade.version}）</p><button disabled={!props.migrations} onClick={() => { if (!props.migrations) return; void store.migrateDraftCopy(upgrade.draftId, props.migrations).then(result => { if (result.ok) setUpgrade(undefined); else setMessage(result.diagnostics.map(item => item.message).join('\n')); }); }}>创建当前版本副本</button>{!props.migrations && <p>当前发布没有注册此版本迁移；原稿保持不变。</p>}</section>}
    {sessionLocked && busyLevel && selected?.id !== busyLevel.id && <p className="session-readonly">第 {levels.indexOf(busyLevel) + 1} 关还有任务在运行，或者有结果没保存。它结束之前，这一关只能看，不能改。<button onClick={() => { void openLevel(busyLevel); }}>去看那个会话</button></p>}
    <fieldset className="legacy-session-lock" disabled={sessionLocked}>
    {selected && sessionId && isCanvasLevel(selected.id) && !restarting && <CanvasWorkbench key={canvasReload} barSlot={barSlot} tutorialEntry={levelEntry} tutorialBlocked={tutorial.required || tutorial.optionalBlocked} api={api} sessionId={sessionId} levelId={selected.id} {...(bridge ? { bridge } : {})} store={canvasStore} externalLocked={sessionLocked} interactionSuspended={tutorial.suspended} onTutorial={tutorial.openMore} onTutorialTransaction={setTutorialTransaction} onAvailable={(values, passed) => { setCanvasAvailable(values); setCanvasPassed(passed); if (selected.id === 'build-loop') void refreshSessionAvailability().catch(() => setSessionAvailable([])); }} onLocked={setCanvasLocked} onNext={id => { const level = levels.find(l => l.id === id); if (level) void openLevel(level); }} />}
    </fieldset>
    {levels.map(level => {
      const page = getSessionPage(level.id), draft = sessionDrafts[level.id], control = controls.get(level.id), active = selected?.id === level.id;
      const next = levels.find(item => getSessionPage(item.id)?.definition.inherits.levelId === level.id);
      return page && draft && control && restarting !== level.id && <SessionLevelHost key={level.id} page={page} level={level} initialDraft={draft} controller={control} api={api} active={active} barSlot={active ? barSlot : null} tutorialEntry={active ? levelEntry : null} tutorialRequired={tutorial.required} interactionSuspended={tutorial.modalOpen} onTutorial={tutorial.openMore} sessionId={sessionId} {...(bridge ? { bridge } : {})} services={props.services} {...getSessionPage(level.id)?.anniversary ? { course: courseOf, freeRun } : {}} finalLevel={!next} {...next ? { onNext: () => { void openLevel(next); } } : {}} onCompletion={() => { void refreshProgress(); void refreshSessionAvailability().catch(() => undefined); }} onNavigation={() => setNavigationOpen(true)} />;
    })}
    {!selected && <section className="empty"><h2>正在打开课程…</h2><p>如果一直停在这里，请刷新页面。</p></section>}</div></div>
    {door.dialog}{carry.dialog}{restart.dialog}{tutorial.snapshot && !tutorial.modalOpen && !door.dialog && !carry.dialog && redesign.dialog}
  </main></StaffProvider></DemoContext.Provider>;
}
