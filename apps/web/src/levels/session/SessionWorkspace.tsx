import { SessionConnection, sessionConnectionSelections } from './SessionConnection';
import type { SessionConnectionHandle } from './SessionConnection';
import type { ConnectionSelection } from '../../credentials/connection-metadata';
import type { PageBridge } from '../../workspace/page-bridge';
import { JsonInspector, RawText } from '../../components/ReadContent';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { Icon } from '../../ui/Icon';
import { BarPortal } from '../../ui/BarPortal';
import { applyCompaction, attemptRunId, helperRuleAdditions, PERMISSION_EXAMPLE_RULE, PROJECT_DRAFT_NAMES, SESSION_CONTROL_BOUNDS, SESSION_CURRENT_BUDGET, SESSION_LEGACY_BUDGET, SessionConfigurationSnapshotSchema, RunEventSchema } from '@agent-learning/contracts';
import type { AnniversaryRound, CanvasEditorState, CanvasGraph, CompactionRecord, CompileResult, Draft, JsonObject, LevelManifest, MemoryEntry, ModuleKind, PermissionAnswer, PermissionQuestion, RoundLock, SessionArchive, SessionSubmissionResponse, SolutionSpec } from '@agent-learning/contracts';
import { compactionOptions, compactionOptionsOf, evidenceConfiguration, renderCode, withCompactionOptions } from '../../../../../packages/authoring/src';
import type { CompactionOptions } from '../../../../../packages/authoring/src';
import { RunObserver } from '../../workspace/observer';
import type { ObservationView } from '../../workspace/observer';
import { createCapabilityRegistry, stableJson } from '../../../../../packages/capabilities/src';
import { permissionPlacement, withAddedPermissionRules, withPermissionSettings } from '../../../../../packages/levels/src/permission-settings';
import { permissionRulesAdded, sameAfterAddedRules } from '../../../../../packages/levels/src/project-run';
import { DISPATCH_DRAFTS } from '../../../../../packages/levels/src/dispatch-program';
import { lastRound, roundPractised, sessionRound as roundOf } from '../../../../../packages/levels/src/session-level';
import { sessionTexts } from './page';
import { PAGE_GONE, runFailure } from '../../api/run-failure';
import type { CourseLevel } from './level-11/GraduationPanel';
import type { AnniversaryHost, SessionChatRules, SessionLevelPage, SessionProgress, SessionWork } from './page';
import { anniversaryEvaluationReport } from '../../../../../packages/evaluation/src/anniversary-round';
import { findConfiguration } from './level-11/board';
import type { AnniversaryBoard, BoardState } from './level-11/board';
import { useShowDevInfo } from '../../ui/dev-info';
import { HelpTip } from '../../ui/HelpTip';
import { helpText } from '../../ui/help-text';
import { CoachBubble } from '../../ui/Coach';
import { useCoachTour } from '../../ui/coach-tour';
import type { WorkspaceServices } from '../../WorkspaceApp';
import type { SessionControl } from '../../local-backend/session-control';
import type { StartConfiguration } from '../../workspace/session-db';
import { sessionFeedback } from '../../api/session-feedback';
import type { SessionFeedback } from '../../api/session-feedback';
import { SessionErrorNotice } from './SessionErrorNotice';
import { sessionRefreshCopy } from './refresh-copy';
import { CompletionReward } from '../../components/CompletionReward';
import { SessionKernelEditor, applySessionEditorCommand } from '../../editor/session';
import type { SessionEditorLocation } from '../../editor/session';
import { createLoopEditorState, loopEditorJson, LoopEditorStateSchema } from '../../editor/loop';
import { useDemo } from '../../demo/entry';
import { compileSessionDraft, draftRound, exactSolution, outputVersionLabel, runnableSolution, sessionBudget, sessionBudgetPolicy, sessionContextCalls } from './presentation';
import { SessionWiring, SessionWiringView } from './SessionWiring';
import type { WiringRequest } from './SessionWiring';
import { useSessionCanvas } from './use-session-canvas';
import { wiresBefore } from '../../workspace/session-start';
import { FIRST_THROUGH, firstThrough } from './level-05/tasks';
import { gapLayer, helped, helpLayer, wiringGap } from './wiring-help';
import { cardNamer, modelNamer } from './card-names';
import { wiringProblems } from './wiring-problems';
import type { WiringProblem } from './wiring-problems';
import { cardOf, foldSession, SESSION_CANVAS_FIELD, sessionRuntime } from '../../editor/session-canvas';
import type { CanvasSpot, CanvasTransactionHandle } from '../../editor/sharedcanvas';
import { componentTitle } from '../../editor/sharedcanvas';
import { portName } from '../../editor/sharedcanvas/visual-model';
import { recognised } from '../../../../../packages/levels/src/known-parts';
import { roundOfSolution } from '../../../../../packages/levels/src/session-level';
import { RunSettings } from '../../workspace/RunSettings';
import { useRailInset } from '../guide/rail-inset';
import { ContextView } from '../../context/ContextView';
import { ContextPanel, CompactionSettingsForm, NoContext, TrialsDialog } from './ContextPanel';
import { trialColumns, withoutTrialKeys, withTrialKey } from './trial-columns';
import { SkillComparison, SkillPanel, summarizeSkillRun } from './SkillPanel';
import { memoryStoreFor, permissionPromptsFor, projectStoreFor, projectTestsFor, skillStoreFor } from './lifetime';
import { ProjectPanel } from './level-09/ProjectPanel';
import { PermissionsPanel } from './level-09/PermissionsPanel';
import { PermissionCard } from './level-09/PermissionCard';
import { HelpersPanel } from './level-10/HelpersPanel';
import { HelperRuns } from './level-10/HelperRuns';
import { SessionChanges } from './level-09/SessionChanges';
import { CopiesView } from './level-10/CopiesView';
import { copyRuns } from './level-10/copy-view';
import { liveHelpers } from './level-10/helper-runs';
import { rosterPlacement, withAddedHelperRules, withRosterSettings } from '../../../../../packages/levels/src/roster-settings';
import { sameFiles } from './level-09/records';
import { MemoryPanel } from './level-08/MemoryPanel';
import { EmployeeCard, useEmployee, useLevelScenes } from '../../story';
import { useSessionState } from './lifetime';
import { SessionDialog, LazyDetails } from './parts';
import '../../workspace/canvas-workbench.css';
import './session-page.css';
import './page/chat.css';
import './page/layout.css';
import { SessionChat } from './page/SessionChat';
import type { ChatPath, ChatRun } from './page/SessionChat';
import { firstWords } from './page/chat-items';
import { LookBubble } from './page/LookBubble';
import { RequestsDialog } from './page/RequestsDialog';
import { SessionComposer } from './page/SessionComposer';
import type { ComposerText } from './page/SessionComposer';
import { SessionList } from './page/SessionList';
import type { ListedSession } from './page/SessionList';
import { SessionSide, SideOpenButton, useSideTab } from './page/SessionSide';
import { waitingRows } from './page/waiting-rows';
import type { RuntimeProjection } from '../../workspace/runtime-projection';
import { SessionTaskCard } from './SessionTaskCard';
import { SessionGuideRail } from './SessionGuideRail';
import { SessionCompareDialog } from './SessionCompare';
import { sessionGuidedLevel } from './levels';
import { sessionLookup } from './lookup';
import { advanceDue, advancedRound, guidePendingPorts, moduleSight, nextSessionTask, previewKey, sessionGuideProgress, sessionGuideView, sampleForNew, sampleLetter, sessionOfTopic, shelfRoundOf, usedLetter, withSessionGuide } from './guide';
import type { SessionAnniversaryNow, SessionGuideNow, SessionGuideProgress, SessionGuideStep, SessionGuideTask, SessionHelp, SessionPage, SessionProjectNow, SessionSight } from './guide';
import { enableDelegate, enableTool, fillHelpers, fullConcurrency, pickTrial, readerCalls, sessionHelp, wireFromReference, withReaderCalls } from './help';
import { readTrials, withTrial } from '../guide/trials';
import { sessionIntroPorts, teachingIntroPorts, useComponentIntros } from '../guide/ComponentIntro';
import { useModuleIntros } from '../guide/ModuleIntro';
import { collectHint, collectSpots, goToLayer, helpModule, layerSpot, moduleHelp, moduleLayer } from '../guide/module-steps';
import type { LayerSpot, ModuleCanvas } from '../guide/module-steps';
import { useModuleMarks } from '../guide/use-module-marks';
import { moduleCardId, moduleOfCard, modulePorts, MODULES } from '../../../../../packages/levels/src/modules';
import { stampLines, TaskDoneDialog } from '../guide/TaskDone';
import { serviceNameAt } from '../../components/CanvasCredentialPanel';
import { visibleRunNotice } from '../../workspace/current-task';
import { useRuntimeDecoration } from '../../editor/use-runtime-decoration';
import { budgetChecked, budgetChoice, planBudgetMigration, retainBudgetMigration, undoBudgetMigration } from '../../workspace/output-budget-migration';
import { OutputBudgetNotice } from '../../workspace/OutputBudgetNotice';

/** 主栏上的几页。 */
type WorkspaceTab = 'lesson' | SessionPage | 'graduation' | 'free';
/** 双击这几张卡，打开它自己的那一页：里面有什么都在页上，卡上没有要填的。 */
const CARD_PAGES: Readonly<Partial<Record<string, SessionPage>>> = { 'skills.list': 'skills', 'memory.notes': 'memory', 'tools.permissions': 'permissions' };

export interface SessionPreflight { result: CompileResult; configuration: StartConfiguration | null }
export interface SessionWorkspaceProps {
  sessionId?: string; active?: boolean; bridge?: PageBridge; tutorialRequired?: boolean; interactionSuspended?: boolean; onTutorial?(topicId?: string): void;
  /** The app's top bar. The level's title, status and run controls go there while this level is shown. */
  barSlot?: HTMLElement | null;
  /** The teaching menu, placed at the end of the bar. */
  tutorialEntry?: ReactNode;
  services: WorkspaceServices; page: SessionLevelPage; level: LevelManifest; initialDraft: Draft; controller: SessionControl;
  /** 后面还有没有开放的关卡。 */
  finalLevel?: boolean;
  preflight(draft: Draft, bindingRefs?: StartConfiguration['bindingRefs']): Promise<SessionPreflight>;
  onCompletion(): void; onNavigation(): void;
  /** 打开后面那一关。后面没有关卡就不给。 */
  onNext?: () => void;
  /** 第十一关的毕业页：课程里每一关的名字、章、通关那天。 */
  course?: () => Promise<readonly CourseLevel[]>;
  /** 第十一关：从课程目录点“自由试运行”，打开这一关的自由试运行页（每点一次数加一）。 */
  freeRun?: number;
}
type InputKind = 'initial' | 'supplement' | 'followUp';
const phaseTitle = { idle: '空闲', starting: '正在启动', running: '正在运行', stopping: '正在停止，等当前这次调用结束', confirming: '正在收尾', loading: sessionRefreshCopy.loading, saveFailed: '结果没保存，已暂停', paused: '空闲', unknown: sessionRefreshCopy.unknown };
const reportStatus: Record<string, string> = { passed: '通过', not_passed: '没通过', failed: '没通过', incomplete: '作品不全' };
/** 有剧情的关卡，任务卡上方多一位员工。没有剧情的关卡，页面结构和以前一样。 */
/** 草稿里属于引导的几项：撤销组件配置时不跟着退回。 */
const GUIDE_KEYS = ['sessionGuide', 'trials'] as const;
/** 没有自己的写法时，对话照原样画；没在跑，就没有事件。 */
const noRules: SessionChatRules = {}, noEvents: ObservationView['trace']['events'] = [], NO_GRAPH: CanvasGraph = { version: '2.0.0', nodes: [], edges: [], entryNodeId: null, bindings: [] };
/** 不是第十一关时，那块板的占位。 */
const noBoard = (): BoardState | null => null, noSubscribe = () => () => {};
/** 存着、还没跑过的那条当前任务：框里空着，或者写着一样的字，“开始运行”就跑它，不再存一条。都不一样是 null。 */
function keptInput(archive: SessionArchive | null, sent: string) {
  const kept = [...archive?.inputs ?? []].filter(input => input.kind === 'initial' && ['pending', 'paused'].includes(input.state)).sort((a, b) => b.sequence - a.sequence), words = sent.trim();
  return kept.find(input => input.text.trim() === words) ?? (words ? null : kept[0] ?? null);
}
/** 一种输入最多同时等几条。满了，按钮灰掉，说清楚为什么。 */
const QUEUES = { supplement: { label: '补充', most: SESSION_CONTROL_BOUNDS.maxPendingSupplements, full: (count: number) => `已经有 ${count} 条补充在等了` }, followUp: { label: '排队', most: SESSION_CONTROL_BOUNDS.maxPendingTasks, full: (count: number) => `已经有 ${count} 件在排队了` } } as const;
const queued = (archive: SessionArchive | null, kind: 'supplement' | 'followUp') => (archive?.inputs ?? []).filter(input => input.kind === kind && ['pendingSubmit', 'pending', 'paused'].includes(input.state)).length;
/** 引导这一步要看的东西在右边一栏的哪一样里。 */
const sideOf = (step: SessionGuideStep | null) => !step || step.go !== 'sessions' ? null : step.look === 'timeline' ? 'helpers' as const : step.look === 'changes' ? 'changes' as const : step.look === 'context' || step.look === 'browse' ? 'context' as const : null;
/** 新会话先写上的名字：主题的名字；已经有同名的，后面加个数，名单里分得清。 */
function newName(title: string, taken: readonly string[]): string { let name = title; for (let at = 2; taken.includes(name); at++) name = `${title} ${at}`; return name; }
/** 现在还跑不了，原因就在接线页上：翻过去，浮一句话，不当成出错。 */
class NotReady extends Error {}
function SideColumn({ story, children }: { story: ReactNode; children: ReactNode }) { return story ? <div className="session-story-side">{story}{children}</div> : children; }
export function SessionWorkspace(props: SessionWorkspaceProps) {
  const { controller, services, page } = props, { definition } = page;
  const words = useMemo(() => sessionTexts(page), [page]), { topicTitle } = words, topics = definition.topics.map(item => item.id), rounds = lastRound(definition);
  const decoration = useRuntimeDecoration(props.bridge);
  const state = useSessionState(controller);
  const tutorialBlocked = Boolean(props.active === false || props.tutorialRequired || props.interactionSuspended);
  const tutorialBlockedRef = useRef(tutorialBlocked); tutorialBlockedRef.current = tutorialBlocked;
  const assertTutorialReady = () => { if (tutorialBlockedRef.current) throw new Error('请先看完入门教学，关掉教学窗口。'); };
  const dev = useShowDevInfo();
  const [draft, setDraft] = useState(props.initialDraft), draftRef = useRef(draft); draftRef.current = draft;
  const modelConnections = useRef<SessionConnectionHandle>(null);
  const [modelNode, setModelNode] = useState<string | null>(null);
  const connectionSaving = useRef(false);
  const migrationSaving = useRef(false);
  const [migrationBusy, setMigrationBusy] = useState(false), [migrationError, setMigrationError] = useState('');
  const [migrationAttempt, retryMigration] = useState(0);
  const configurationUndo = useRef<Draft | null>(null);
  const [draftSaveFailed, setDraftSaveFailed] = useState(false);
  const saveFailure = useRef<unknown>(null);
  const operations = useRef(new Set<Promise<unknown>>());
  const [working, setWorking] = useState(0), [recovering, setRecovering] = useState(false);
  const [saving, setSaving] = useState(false), [message, setMessage] = useState(''), queue = useRef(Promise.resolve());
  // 第 5–9 关有任务表：右边是引导，没有“课程”页，一进来停在当前任务的那一页。
  const guided = sessionGuidedLevel(props.level.id);
  const [tab, setTab] = useState<WorkspaceTab>(() => guided ? guided.tasks[sessionGuideProgress(props.initialDraft.editorState.fieldValues, guided, draftRound(definition, props.initialDraft)).task - 1]?.page ?? 'sessions' : 'lesson');
  const [observationRevision, setObservationRevision] = useState(0);
  const [observation, setObservation] = useState<ObservationView>();
  const [inspected, setInspected] = useState<{ configuration: import('@agent-learning/contracts').SessionConfigurationSnapshot; runId: string; runtime?: RuntimeProjection; at?: string }>();
  const [hint, setHint] = useState(0), [location, setLocation] = useState<SessionEditorLocation>();
  // 接线页换成前四关那张画布的关（page.canvas）：标签页进顶栏，运行设置是弹窗，提示浮一下就走。
  const wiringPage = page.canvas, [settingsOpen, setSettingsOpen] = useState(false), [codeOpen, setCodeOpen] = useState(false), [railHidden, setRailHidden] = useState(false), railInset = useRailInset(!railHidden);
  /** “卡住了”里点过“把该接的口亮出来”的那一步。平时不亮。 */
  const [litStep, setLitStep] = useState<string | null>(null), [wiringRequest, setWiringRequest] = useState<WiringRequest | null>(null), requests = useRef(0);
  /** 模块：现在进到了哪个里面，画布告诉这边；要画布做的一下（收、进、出），等接线页装好了再做。 */
  const [inside, setInside] = useState<ModuleKind | null>(null), canvasRef = useRef<CanvasTransactionHandle>(null), [canvasAsk, setCanvasAsk] = useState<{ run(canvas: ModuleCanvas | null): void } | null>(null);
  const [configuration, setConfiguration] = useState<StartConfiguration | null>(null), [checked, setChecked] = useState<CompileResult>(), [faults, setFaults] = useState<readonly WiringProblem[]>([]);
  const [actionFeedback, setActionFeedback] = useState<SessionFeedback | null>(null);
  const [dialog, setDialog] = useState<'create' | 'rename' | 'delete' | 'deliver' | null>(null), [name, setName] = useState(''), [topic, setTopic] = useState(definition.topics[0]!.id);
  /** 框里换上了别的字（示例文字、填回来的那句），换掉的是学习者自己写的 mine。框里还是换上去的那段 put 时，能换回去。 */
  const [replaced, setReplaced] = useState<Record<string, { mine: string; put: string }>>({});
  const [texts, setTexts] = useState<Record<string, Partial<Record<InputKind, string>>>>({});
  // 演示里回放得很快，来不及手动发补充，所以默认勾上“自动补充”“自动排队”，框里也先填好示例文字。
  const demo = useDemo();
  const [presetEnabled, setPresetEnabled] = useState(Boolean(demo?.active)), preset = useRef<{ sessionId: string; kind: 'supplement' | 'followUp'; text: string; runId?: string; submitted: boolean; checking?: boolean } | null>(null);
  const [submission, setSubmission] = useState<SessionSubmissionResponse>(), [submittedAfter, setSubmittedAfter] = useState<string | null>(null), [choices, setChoices] = useState<Record<string, string>>({});
  const [, credentialVersion] = useState(0);
  const [connected, setConnected] = useState(false), [showAll, setShowAll] = useState(false), [replays, setReplays] = useState(0);
  // ---- 第十一关：练习、彩排、交付那一轮在一块板上。一个工作区一块，切换关卡不丢正在跑的彩排和评测；彩排、评测时方案锁住。 ----
  const lesson = page.anniversary;
  const board: AnniversaryBoard | null = useMemo(() => lesson?.board(services, state.workspaceId) ?? null, [lesson, services, state.workspaceId]);
  const boardNow = useSyncExternalStore(board ? board.subscribe : noSubscribe, board ? board.getSnapshot : noBoard);
  useEffect(() => { if (board) void board.load().catch(() => {}); }, [board]);
  // 练习时跑完的上午、下午：判一遍记下来。
  useEffect(() => { if (board && state.phase !== 'loading') void board.sync(state.archives).catch(() => {}); }, [board, state.archives]);
  const round = draftRound(definition, draft), stage = roundOf(definition, round), budget = sessionBudget(definition, draft), locked = !state.canEdit || saving || tutorialBlocked || !!boardNow?.busy;
  const archives = state.archives, selected = state.archive,
    /** 记忆的来源里，把对话写成“第 2 个对话”：按新建的先后数。 */
    sessionLabel = (sessionId: string) => { const index = [...state.sessions].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).findIndex(item => item.agentSessionId === sessionId); return index < 0 ? null : `第 ${index + 1} 个对话`; }, selectedId = state.selectedSession ?? '', selectedTopic = selected?.session.topic ?? topics[0]!;
  const contextCalls = useMemo(() => selected ? sessionContextCalls(selected) : [], [selected]);
  const run = state.run, activeHere = state.activeSession === selectedId && !!run && ['starting', 'running'].includes(run.status);
  const registry = useMemo(() => createCapabilityRegistry(), []), definitions = useMemo(() => registry.listDefinitions(), [registry]);
  const expandComposite = useCallback((node: import('@agent-learning/contracts').NodeSpec) => { const expand = registry.getRegistration(node.kind, node.version)?.expand; if (!expand) throw new Error('该节点不是可展开组件。'); return expand(node.config); }, [registry]);
  const compilation = useMemo(() => { try { return compileSessionDraft(definition, draft); } catch { return undefined; } }, [draft.solution, draft.editorState.fieldValues.budgetPolicy, round, budget]);
  const wholeScope = useMemo(() => definition.scope(exactSolution(draft), round), [draft.solution, round]);
  const scope = useMemo(() => wholeScope.focusNodeIds && !showAll ? { ...wholeScope, visibleNodeIds: wholeScope.focusNodeIds, order: wholeScope.focusNodeIds } : wholeScope, [wholeScope, showAll]);
  // 教上下文管理的关卡才有：教学窗口、阈值、下次会不会自动压缩。
  const contextState = useMemo(() => page.context && selected ? controller.contextStatus(exactSolution(draft), selectedId) : null, [state, draft.solution, selectedId]);
  const viewScope = useMemo(() => {
    // Mark only the inputs this round's reference wiring fills; an optional port left empty on purpose is not "to do".
    let pendingPorts = scope.pendingPorts;
    try {
      const reference = definition.reference(exactSolution(draft), round).agents[0]!.flow.nodes;
      pendingPorts = pendingPorts.filter(port => reference.find(node => node.id === port.nodeId)?.inputs[port.port]);
    } catch { /* an unusual draft keeps the plain list */ }
    return { ...scope, pendingPorts, references: scope.references.map(item => ({ ...item, label: page.referenceLabels[item.id] ?? item.label })) };
  }, [scope, draft.solution, round]);
  const checkNode = draft.solution.agents[0]!.flow.nodes.find(node => node.kind === 'context.check');
  const wiring = LoopEditorStateSchema.safeParse(draft.editorState.fieldValues.sessionWiring);
  // 跑着的时候框里写的、自动替您发的，都是这一轮新学的那种：能排队就是排队，不然是补充。
  const automatic = stage.inputs.filter((kind): kind is 'supplement' | 'followUp' => kind !== 'initial').at(-1);
  const inputScope = `${selectedId}:${round}`;
  // 演示里输入框先填好示例。示例跟着进度变的关卡，刚发出去的那一条不再填一遍，等有了下一条再填。
  // 要在新会话里跑的那封，手上这个跑过了，也不填在它这里：等新的建好再填。
  const followsProgress = !!demo?.active && !!definition.nextInput, demoText = (kind: InputKind) => elsewhere || followsProgress && presets[kind] === selected?.inputs.at(-1)?.text ? '' : presets[kind] ?? '';
  const text = (kind: InputKind) => texts[inputScope]?.[kind] ?? (demo?.active ? demoText(kind) : '');
  const changeText = (kind: InputKind, value: string) => { if (!tutorialBlockedRef.current) setTexts(previous => ({ ...previous, [inputScope]: { ...previous[inputScope], [kind]: value } })); };
  const clearAccepted = (sessionId: string, kind: InputKind, sent: string) => { const key = `${sessionId}:${round}`; setTexts(previous => previous[key]?.[kind] !== undefined && previous[key]?.[kind] !== sent ? previous : followsProgress ? { ...previous, [key]: {} } : ({ ...previous, [key]: { ...previous[key], [kind]: '' } })); };
  /** 往框里换上一段：示例文字，或者那次没跑成的话。能接着改。框里原来写着别的，先留着。 */
  const putText = (kind: InputKind, put: string) => {
    if (tutorialBlockedRef.current) return;
    const mine = text(kind), key = `${inputScope}:${kind}`;
    if (mine !== put) setReplaced(({ [key]: _old, ...rest }) => mine.trim() ? { ...rest, [key]: { mine, put } } : rest);
    changeText(kind, put);
  };
  const fillSample = (kind: InputKind) => putText(kind, presets[kind]);
  const restoreMine = (kind: InputKind) => { const key = `${inputScope}:${kind}`, old = replaced[key]; if (!old) return; changeText(kind, old.mine); setReplaced(({ [key]: _old, ...rest }) => rest); };
  const composerText = (kind: InputKind): ComposerText => ({ value: text(kind), change: value => changeText(kind, value), sample: presets[kind] ? () => fillSample(kind) : undefined, restore: replaced[`${inputScope}:${kind}`]?.put === text(kind) ? () => restoreMine(kind) : undefined });
  // 没接模型跑不了：按钮灰着，就在这一页打开设置。测试里没有平台会话，不用接。
  const needsModel = !!props.sessionId && !connected;
  const connectFirst = needsModel && <button type="button" disabled={locked} onClick={() => setModelNode(modelConnections.current?.missing() ?? draft.solution.agents[0]!.flow.nodes.find(node => node.kind === 'llm.call')?.id ?? null)}>先接上模型</button>;
  // “自动补充”为什么要有，第一次见到时自己说一遍，以后点小问号看。
  const autoRow = useRef<HTMLDivElement>(null), autoTopic = automatic === 'followUp' ? 'sessionAutoQueue' as const : 'sessionAutoSend' as const, autoTour = useCoachTour('auto-send', Boolean(demo?.active));
  useEffect(() => { if (guided && automatic === 'supplement' && tab === 'sessions' && selected && !tutorialBlocked) autoTour.offer(); }, [automatic, tab, !!selected, tutorialBlocked]);
  const error = (value: unknown) => { if (value instanceof NotReady) { setMessage(value.message); return; } setMessage(''); setActionFeedback(sessionFeedback(value)); };
  const action = (operation: () => Promise<unknown>, recovery = false) => { if (tutorialBlockedRef.current && !recovery) return; setActionFeedback(null); setWorking(count => count + 1); const pending = operation(); operations.current.add(pending); void pending.catch(error).finally(() => { operations.current.delete(pending); setWorking(count => count - 1); }); };
  const feedback = actionFeedback ?? (state.error ? state.errorFeedback ?? sessionFeedback(state.error) : null);
  /** 把 draftRef 里的这一份排队存下去。 */
  const persist = (failed: string) => {
    setSaving(true);
    queue.current = queue.current.then(async () => {
      const current = draftRef.current;
      const result = await services.store.saveDraft(current, current.revision);
      if (result.status !== 'saved') throw new Error(failed);
      draftRef.current = { ...draftRef.current, revision: result.draft.revision, updatedAt: result.draft.updatedAt }; setDraft(draftRef.current); saveFailure.current = null; setDraftSaveFailed(false); setSaving(false);
    }).catch(cause => { saveFailure.current = cause; setDraftSaveFailed(true); setSaving(false); error(cause); });
  };
  const save = (change: (draft: Draft) => void) => {
    if (tutorialBlockedRef.current || migrationSaving.current) return;
    if (!controller.getSnapshot().canEdit) { setMessage('正在运行，方案暂时不能改。'); return; }
    let next = structuredClone(draftRef.current); change(next); next = retainBudgetMigration(draftRef.current, next); services.store.secrets.assertSafe(next);
    // This undo owns a whole Draft; it must never overwrite a later ordinary edit.
    configurationUndo.current = null;
    draftRef.current = next; setDraft(next); setConfiguration(null); setChecked(undefined); setFaults([]);
    persist('方案没保存上：可能正在运行，或者别的窗口也在改。请先别关页面。');
  };
  /** 画布上刚动的一下，要等停手才存，还没存的先记着这一份。 */
  const owedView = useRef<CanvasEditorState | null>(null);
  /** 只存画布的样子：不算改方案，查过的结果、标红的卡都留着。教学窗口开着、已经换到别的关了，也照样存，不然刚挪的卡一刷新就回去了。 */
  const saveView = (view: CanvasEditorState) => {
    if (migrationSaving.current || connectionSaving.current || !controller.getSnapshot().canEdit) return false;
    const now = draftRef.current, next: Draft = { ...now, editorState: { ...now.editorState, fieldValues: { ...now.editorState.fieldValues, [SESSION_CANVAS_FIELD]: JSON.parse(JSON.stringify(view)) } } };
    services.store.secrets.assertSafe(next); draftRef.current = next; setDraft(next); persist('画布的样子没保存上：可能正在运行，或者别的窗口也在改。');
    if (owedView.current === view) owedView.current = null;
    return true;
  };
  const persistConnection = async (expected: Draft, next: Draft, isCurrent: () => boolean, recordUndo = true) => {
    if (connectionSaving.current || tutorialBlockedRef.current || !controller.getSnapshot().canEdit) return false;
    connectionSaving.current = true; setSaving(true);
    next = retainBudgetMigration(expected, next);
    let committed = false;
    const operation = queue.current.then(async () => {
      if (draftRef.current !== expected || !isCurrent() || !controller.getSnapshot().canEdit) return;
      services.store.secrets.assertSafe(next);
      const result = await services.store.saveDraft(next, expected.revision);
      if (result.status !== 'saved') return;
      if (draftRef.current !== expected || !isCurrent() || !controller.getSnapshot().canEdit) {
        const restored = await services.store.saveDraft({ ...draftRef.current, revision: result.draft.revision }, result.draft.revision);
        if (restored.status === 'saved') { draftRef.current = restored.draft; setDraft(restored.draft); }
        else { draftRef.current = result.draft; setDraft(result.draft); setMessage('设置已保存，但这时开始了一次运行，模型连接没有改。等运行结束后再改一次。'); }
        return;
      }
      if (recordUndo) configurationUndo.current = structuredClone(expected);
      draftRef.current = result.draft; setDraft(result.draft); setConfiguration(null); setChecked(undefined); setFaults([]); committed = true;
      saveFailure.current = null; setDraftSaveFailed(false);
    });
    queue.current = operation.catch(cause => { saveFailure.current = cause; setDraftSaveFailed(true); error(cause); });
    await queue.current; connectionSaving.current = false; setSaving(false); return committed;
  };
  const saveConnectionMetadata = (bindingId: string, selection: ConnectionSelection) => {
    const mapped = sessionConnectionSelections(draftRef.current);
    if (JSON.stringify(mapped[bindingId]) === JSON.stringify(selection)) return;
    save(value => { value.editorState.fieldValues.canvasConnections = JSON.parse(JSON.stringify({ ...mapped, [bindingId]: selection })); });
  };
  const migrationBlocked = locked || working > 0 || recovering || Boolean(modelNode) || draftSaveFailed;
  const migrateBudget = async (undo = false) => {
    if (migrationSaving.current || migrationBlocked || connectionSaving.current) return;
    const expected = draftRef.current;
    let next: Draft | null;
    try { next = undo ? undoBudgetMigration(expected) : planBudgetMigration(expected, `${state.workspaceId}/${expected.levelId}/${expected.draftId}`, expected.levelId); }
    catch (cause) { setMigrationError(cause instanceof Error ? cause.message : '回复上限检查失败，原来的设置没变。'); return; }
    if (!next) return;
    migrationSaving.current = true; setMigrationBusy(true); setMigrationError('');
    try {
      if (!await persistConnection(expected, next, () => !tutorialBlockedRef.current && controller.getSnapshot().canEdit, false)) setMigrationError('回复上限的调整没保存上，原来的设置没变。请重试。');
      else configurationUndo.current = null;
    } finally { migrationSaving.current = false; setMigrationBusy(false); }
  };
  useEffect(() => {
    if (!budgetChecked(draft) && !migrationBlocked && !migrationError) void migrateBudget();
  }, [draft, migrationBlocked, migrationAttempt, migrationError]);
  useEffect(() => {
    const flush = async () => {
      for (;;) { const pending = queue.current; await pending; await Promise.all([...operations.current]); await controller.flush(); if (pending === queue.current && operations.current.size === 0) break; }
      if (saveFailure.current) throw new Error('方案还没保存。');
    };
    services.flushers?.add(flush);
    return () => { services.flushers?.delete(flush); };
  }, [services, controller]);
  useEffect(() => {
    const id = run?.connection.runId; if (!id || run?.status === 'starting') return;
    const observer = new RunObserver(services.api, services.store, setObservation);
    void observer.watch(id, props.level.id, 3); return () => observer.detach();
  }, [run?.connection.runId, observationRevision]);
  useEffect(() => services.credentials.subscribe(() => credentialVersion(n => n + 1)), [services]);
  useEffect(() => {
    const before = (event: BeforeUnloadEvent) => { if (controller.getSnapshot().hasUnsavedResults || saving) event.preventDefault(); };
    window.addEventListener('beforeunload', before);
    return () => { window.removeEventListener('beforeunload', before); };
  }, [controller, saving]);
  useEffect(() => {
    const pending = preset.current;
    // 正在启动时还没有真正的运行编号，等启动好再说。
    if (!pending || pending.submitted || pending.checking || !run || run.status === 'starting' || run.connection.agentSessionId !== pending.sessionId) return;
    if (pending.runId && pending.runId !== run.connection.runId) return;
    pending.runId = run.connection.runId; pending.checking = true;
    action(async () => { try {
      const dispatched = controller.getSnapshot().archives.find(item => item.session.agentSessionId === pending.sessionId)?.inputs.some(input => input.consumedByRunId === run.connection.runId && input.effectiveCallId !== null);
      if (!dispatched || pending.submitted) return;
      if (!['starting', 'running'].includes(controller.getSnapshot().run?.status ?? '')) { pending.submitted = true; setMessage('没来得及发，她已经办完了。写好的字还在。'); return; }
      pending.submitted = true;
      await controller.submitFor(pending.sessionId, pending.text, pending.kind, 'teachingPreset');
      clearAccepted(pending.sessionId, pending.kind, pending.text);
      setMessage(pending.kind === 'supplement' ? '已经替您补上了。' : '已经替您排上了。');
    } finally { pending.checking = false; } }, true);
  }, [state]);
  /** changed：临时换了压缩设置的方案，只拿来试压缩，不写进草稿。compacting：要的是写摘要的那一串，它还没接进循环也要查。 */
  async function check(changed?: Draft['solution'], compacting = false): Promise<StartConfiguration> {
    assertTutorialReady();
    // 要跑的、要查的都是现在的方案：接线页还停在以前那次的，就回到现在的，不然亮灯、标红都看不到。
    setInspected(undefined);
    if (connectionSaving.current) throw new Error('组件配置正在保存，请稍候。');
    await queue.current;
    assertTutorialReady();
    if (saveFailure.current) throw new Error('方案还没保存，请先点“重试保存”。');
    const refs = props.sessionId ? modelConnections.current?.refs() : undefined;
    if (props.sessionId && !refs && wiringPage) throw new NotReady('还没接上模型。到“会话”点“先接上模型”。');
    if (props.sessionId && !refs) { setTab('kernel'); throw new Error('请先给每个 LLM Call 连接模型：在“接线”里点“连接模型”。'); }
    const result = await props.preflight(changed ? { ...draftRef.current, solution: changed } : draftRef.current, refs ?? undefined); assertTutorialReady();
    if (!changed) { setChecked(result.result); setConfiguration(result.configuration); }
    // 有几种接法编译查得过，跑起来却不对：照样标出来，先不跑。
    const wrong = wiringPage ? wiringProblems(exactSolution(draftRef.current), result.result.diagnostics, compacting, canvasView?.state.groups) : []; setFaults(wrong);
    // 错在模块外面的那根线，标在模块卡上：双击是进到里面，要点“需检查”三个字看。
    const look = wrong.some(item => item.port) ? '标着“需检查”的卡，双击看是哪里不对；是模块卡，就点“需检查”。' : '标着“需检查”的卡，双击看是哪里不对。';
    if (wrong.length && compacting) throw new NotReady(`压缩那一串还没接好。到“接线”，${look}`);
    if (!result.result.ok || !result.configuration || wrong.length) { setTab('kernel'); throw wiringPage ? new NotReady(`接线还跑不起来。${look}`) : new Error('接线还有问题，请看“接线”页右边的“需要修改”。'); }
    return result.configuration;
  }
  /** restored：第九关先问过“恢复底稿再跑”了。 */
  async function start(inputId?: string, restored = false) {
    if (tutorialBlockedRef.current || !controller.getSnapshot().canStart || !stage.runs) return;
    if (!restored && await needsRestore()) { setRestoreAsk({ ...inputId ? { inputId } : {} }); return; }
    const config = await check();
    assertTutorialReady();
    let input = inputId;
    if (!input) { const sent = text('initial'), target = selectedId; input = keptInput(controller.getSnapshot().archive, sent)?.inputId ?? (await controller.submitFor(target, sent, 'initial')).inputId; clearAccepted(target, 'initial', sent); }
    // 框里是空的，没有东西可替您发，就当没勾。
    if (presetEnabled && automatic && text(automatic).trim()) preset.current = { sessionId: selectedId, kind: automatic, text: text(automatic), submitted: false };
    else preset.current = null;
    assertTutorialReady();
    await controller.start(config, input, selectedId); setMessage('已开始运行。');
  }
  const compaction = {
    compact: () => action(async () => { setMessage(''); await controller.compact(await check(undefined, true), selectedId); }),
    // 撤销以后，压的就不是同一段了：改过的设置、刚试的结果都清掉，重新试。
    undo: () => action(async () => { await controller.undoCompaction(selectedId); setTrialEdits({}); setTrialAsked(null); changeGuide(progress => progress.tried ? { ...progress, tried: withoutTrialKeys(progress.tried) } : progress); setMessage('已撤销，上下文回到这次压缩以前。'); }),
    /** 照第几栏现在的设置试一次。 */
    trial: (index: number, options: CompactionOptions) => action(async () => { setMessage(''); keepTrial(); setTrialAsked({ index, before: controller.getSnapshot().compaction?.runId ?? null }); await controller.tryCompaction(await check(withCompactionOptions(draftRef.current.solution, options), true), selectedId); }),
    /** 选定一份：换成它的上下文，再把它的设置写进方案，以后自动压缩也照这个来。 */
    choose: (record: CompactionRecord) => action(async () => { await controller.chooseCompaction(record.compactionId, selectedId); save(d => { d.solution = withCompactionOptions(d.solution, compactionOptionsOf(record)); }); setTrying(false); setMessage(wiringPage ? '已经换成这一份，它的设置也写进了“划分历史”。' : '已经换成这一份，它的设置也写进了“接线”里的“压缩设置”。'); }),
  };
  /** written：跑着的时候只有一个框，写好的字能当补充发，也能排队。 */
  async function submit(kind: InputKind, written: InputKind = kind) { assertTutorialReady(); const sessionId = selectedId, sent = text(written); await controller.submitFor(sessionId, sent, kind); clearAccepted(sessionId, written, sent); }
  const observed = (topic: string) => archives.some(archive => archive.session.topic === topic && roundPractised(definition, round, archive, archives));
  const artifacts = useMemo(() => selected ? page.works.read(selected).slice(-definition.delivery.runs.length) : [], [selected]);
  const candidates = useMemo(() => archives.flatMap(archive => page.works.read(archive)), [archives]);
  /**
   * 这份作品能不能用现在的方案交。通常要是同一个方案做的。
   * 第九关：那次运行里点过“以后都允许”，规则跑完后写进了方案，方案就只比那次多这几条规则。这样的作品照样能交，交的是那次运行用的方案，评测会把这几条规则加上再体检。
   */
  function fits(work: SessionWork, config: StartConfiguration | null): boolean {
    if (!config || work.fingerprint === config.configurationFingerprint) return true;
    const archive = page.project && archives.find(item => item.session.agentSessionId === work.session.agentSessionId);
    const item = archive && archive.evidence.find(entry => entry.envelope.payload.runId === work.runId && entry.envelope.payload.kind === 'report');
    const run = archive && item ? SessionConfigurationSnapshotSchema.safeParse(evidenceConfiguration(archive, item)) : null;
    if (!archive || !run?.success) return false;
    const helperRules = page.helpers ? helperRuleAdditions(archive.reports.find(report => report.runId === work.runId)?.helpers ?? []) : [];
    return sameAfterAddedRules(run.data, permissionRulesAdded(archive, work.runId), { ...run.data, levelId: config.levelId, levelVersion: config.levelVersion, solution: config.solution, limits: definition.limits(config.maxModelCalls, config.budgetPolicy) }, helperRules);
  }
  function chosen(topic: string, role: string): SessionWork | undefined { const values = candidates.filter(value => value.session.topic === topic && value.role === role); return values.find(value => value.runId === choices[topic + role]) ?? [...values].reverse().find(value => fits(value, configuration)); }
  async function deliver() {
    assertTutorialReady();
    const config = configuration ?? await check();
    assertTutorialReady();
    const works = topics.map(topic => ({ topic, runs: definition.delivery.runs.map(({ role }) => ({ role, work: chosen(topic, role) })) }));
    const picked = works.map(({ topic, runs }) => ({ topic, runs: runs.flatMap(({ role, work }) => work ? [{ role, work }] : []) }));
    if (picked.some(({ runs }) => runs.length !== definition.delivery.runs.length)) throw new Error(words.missingWorks);
    if (picked.some(({ runs }) => new Set(runs.map(({ work }) => work.session.agentSessionId)).size !== 1)) throw new Error(words.mixedSessions);
    if (picked.some(({ runs }) => runs.some(({ work }) => !fits(work, config)))) throw new Error(words.staleWorks);
    // 交的是做作品的那个方案。作品都得是同一个方案做的。
    const fingerprint = picked[0]!.runs[0]!.work.fingerprint;
    if (picked.some(({ runs }) => runs.some(({ work }) => work.fingerprint !== fingerprint))) throw new Error(words.staleWorks);
    const result = await controller.deliver({ configurationFingerprint: fingerprint, works: picked.map(({ topic, runs }) => ({ topic, agentSessionId: runs[0]!.work.session.agentSessionId, runs: Object.fromEntries(runs.map(({ role, work }) => [role, work.runId])) })) });
    setSubmission(result); setSubmittedAfter(controller.getSnapshot().run?.connection.runId ?? null); setDialog(null);
    if (result.evaluationReport?.status === 'completed' && result.evaluationReport.conclusion === 'passed') {
      const saved = await services.store.applyCompletion(result.evaluationReport, props.level.rewards);
      if (!saved.ok) throw new Error('评测通过了，但通关记录没保存上。请点“重新保存通关记录”。'); props.onCompletion();
    }
  }
  const displayed = submission ?? state.submissions.at(-1);
  // “作品与评测”：进来先看顶上，结果就在按钮下面。换了一份结果（刚评测完、翻以前的记录）也回到顶上，看得到它。
  const content = useRef<HTMLDivElement>(null), displayedId = displayed?.snapshot.submissionId;
  useEffect(() => { if (tab === 'delivery') content.current?.scrollTo?.({ top: 0 }); }, [tab, displayedId]);
  const terminalLabel = run && ({ completed: '运行完成', failed: '运行失败', cancelled: '已停止，保留了部分结果', interrupted: '运行中断了' } as Record<string, string>)[run.status];
  // 每存一段对话，也会到 confirming 一下。还没跑完的，照写正在运行；跑完了在存最后的结果，才是收尾。
  const phase = state.phase === 'confirming' && run && (run.status === 'starting' || run.status === 'running' || run.status === 'stopping') ? run.status : state.phase;
  const statusLabel = state.otherTab ? '另一个标签页正在运行' : state.hasUnsavedResults || ['loading', 'starting', 'stopping', 'confirming', 'saveFailed', 'unknown'].includes(phase) ? phaseTitle[phase] : terminalLabel ?? phaseTitle[phase];
  const visibleMessage = visibleRunNotice(message, run?.status);
  const taskTopic = page.tutorialTopics[round];
  const copy = page.rounds[round]!;
  const progress = topics.map(value => ({ topic: value, done: observed(value) }));
  /** 这一关每次运行最多用几次工具。 */
  const toolCalls = definition.limits(definition.modelCalls.default).maxToolCalls;
  // 刚才那次运行为什么没跑完：失败的、中断的都说。压缩失败在上下文面板里说。
  const broken = run && ['failed', 'interrupted'].includes(run.status) && !run.purpose && run.connection.agentSessionId === selectedId, brokenBy = selected?.reports.find(item => item.runId === run?.connection.runId)?.diagnostics ?? [];
  const failure = broken ? runFailure(run.status === 'interrupted' && !brokenBy.length ? PAGE_GONE : brokenBy, { toolCalls }) : null;
  const wiringDone = !stage.runs || !!compilation?.ok && (wiringPage ? roundOfSolution(definition, exactSolution(draft)) >= round : !viewScope.pendingPorts.length);
  /** 刚才那次运行用的就是现在的方案和次数：亮灯、实时观察才对得上。 */
  const sameConfiguration = !!state.configuration && JSON.stringify(state.configuration.solution) === JSON.stringify(runnableSolution(definition, draft)) && state.configuration.maxModelCalls === budget;
  const windowTokens = definition.limits(definition.modelCalls.default).contextWindowTokens ?? 0;
  const situation: SessionProgress = { round, archive: selected ?? null, archives, wiringDone, state, status: contextState, solution: exactSolution(draft), report: submission && submittedAfter === (run?.connection.runId ?? null) ? submission.report : null };
  // 员工按模型名称出场；没连上模型时没人在岗。
  const employee = draft.solution.bindings.find(binding => binding.kind === 'model'), modelName = employee && 'model' in employee && connected ? employee.model : null;

  // ---- 右侧引导（第 5–9 关）：任务、步骤、先跑的那一次、进下一个任务。没有任务表的关卡照旧用课程页和任务卡。 ----
  // 进度和先跑的那几次记在草稿的 fieldValues 里（会话关的草稿没有 teachingState）。
  const values = draft.editorState.fieldValues;
  const guideProgress = guided ? sessionGuideProgress(values, guided, round) : null;
  const guideTask: SessionGuideTask | null = guided && guideProgress ? guided.tasks[guideProgress.task - 1] ?? null : null;
  const trials = useMemo(() => readTrials(values), [values.trials]);
  const [skillCount, setSkillCount] = useState<number | null>(null), [notes, setNotes] = useState<readonly MemoryEntry[] | null>(null);
  // 演示里替学习者加了示例 Skill，Skill 页要重新读一遍。
  const [skillKey, setSkillKey] = useState(0);
  const reportCount = archives.reduce((sum, archive) => sum + archive.reports.length, 0);
  useEffect(() => {
    if (!guided || !page.skills) return;
    let live = true; void skillStoreFor(services).list(state.workspaceId).then(list => { if (live) setSkillCount(list.length); }, () => {});
    return () => { live = false; };
  }, [state.workspaceId, reportCount]);
  useEffect(() => {
    if (!guided || !page.memory) return;
    let live = true; void memoryStoreFor(services).read(state.workspaceId).then(book => { if (live) setNotes(book.entries); }, () => {});
    return () => { live = false; };
  }, [state.workspaceId, reportCount, locked]);
  // ---- 第九关：派件程序、确认卡、“以后都允许”加的规则。 ----
  // 程序现在的样子和每次运行前后的快照：引导看任务做到哪了。运行结束、恢复底稿以后重新读。
  const [projectNow, setProjectNow] = useState<SessionProjectNow | null>(null), [projectKey, setProjectKey] = useState(0);
  const [projectView, setProjectView] = useState<'files' | 'changes'>('files'), [openChanges, setOpenChanges] = useState(0);
  useEffect(() => {
    if (!page.project) return;
    const store = projectStoreFor(services);
    const key = lesson?.projectKey(state.workspaceId) ?? state.workspaceId;
    let live = true; void Promise.all([store.read(key), store.snapshots(key)]).then(([project, snapshots]) => { if (live) setProjectNow({ state: project, snapshots }); }, () => {});
    return () => { live = false; };
  }, [state.workspaceId, reportCount, locked, projectKey]);
  /** 这个任务从哪份底稿开始。任务从 1 数，导入也算。 */
  const projectDraft = page.project && guideProgress ? page.project.drafts[guideProgress.task - 1] ?? page.project.drafts.at(-1)! : 'draft-1';
  /** 预演能选的文件：程序里现在有的，加上这个任务底稿里的。她删掉过的也要能选，要试的常常就是它。 */
  const previewable = useMemo(() => [...new Set([...Object.keys(projectNow?.state.files ?? {}), ...Object.keys(DISPATCH_DRAFTS[projectDraft])])].sort(), [projectNow, projectDraft]);
  const [restoreAsk, setRestoreAsk] = useState<{ inputId?: string } | null>(null);
  /** 开始运行前要不要先问“恢复底稿再跑”：这个任务要问，而且程序和底稿不一样。任务 2 接着任务 1 改，不问。 */
  async function needsRestore(): Promise<boolean> {
    if (!page.project || !guideProgress || !page.project.restorePrompt[guideProgress.task - 1]) return false;
    const project = await projectStoreFor(services).read(state.workspaceId);
    return !(project.baseline === projectDraft && sameFiles(project.files, DISPATCH_DRAFTS[projectDraft]));
  }
  async function restoreProject() { await projectStoreFor(services).restore(state.workspaceId, projectDraft); setProjectKey(value => value + 1); }
  // 她来问时，确认卡贴在会话页的输入框上面。您在别的页，不把您拽过去：“会话”两个字亮一个点，再浮一句能点的话。卡开着时停止运行，这一条不执行，卡也撤掉。
  const prompts = useMemo(() => page.project ? permissionPromptsFor(services, props.level.id) : null, [services, props.level.id]);
  const [question, setQuestion] = useState<PermissionQuestion | null>(() => prompts?.current() ?? null);
  useEffect(() => { if (!prompts) return; const update = () => setQuestion(prompts.current()); update(); return prompts.subscribe(update); }, [prompts]);
  const answerQuestion = (answer: PermissionAnswer) => { if (question && prompts) prompts.answer(question.runId, question.toolCallId, answer); };
  // 确认卡上点了“以后都允许”：那条规则这次运行里就照办了。运行跑完，再写进方案的权限策略，以后的运行也照它办。
  // 写过的记在 permissionRulesAt（那次运行的结束时间）：学习者后来删掉这条规则，不会再加回去。
  const addedRules = useMemo(() => {
    if (!page.project) return null;
    const after = typeof values.permissionRulesAt === 'string' ? values.permissionRulesAt : '';
    const runs = archives.flatMap(archive => archive.reports.filter(report => report.createdAt > after).map(report => ({ at: report.createdAt, rules: permissionRulesAdded(archive, report.runId) }))).filter(item => item.rules.length);
    return runs.length ? { at: runs.map(item => item.at).sort().at(-1)!, rules: runs.sort((a, b) => a.at.localeCompare(b.at)).flatMap(item => item.rules) } : null;
  }, [archives, values.permissionRulesAt]);
  useEffect(() => {
    if (!addedRules || locked || state.activeSession || migrationBlocked) return;
    save(d => { d.solution = withAddedPermissionRules(exactSolution(d), addedRules.rules); d.editorState.fieldValues.permissionRulesAt = addedRules.at; });
    setMessage('确认卡上加的规则，已经写进“权限”页。');
  }, [addedRules, locked, state.activeSession, migrationBlocked]);
  // 第十关：项目页“副本和合并”照所有会话的运行记录列。
  const copies = useMemo(() => {
    if (!page.helpers) return undefined;
    const runs = copyRuns(archives.flatMap(archive => archive.reports));
    return { count: runs[0]?.rows.length ?? 0, view: <CopiesView runs={runs} /> };
  }, [archives, page.helpers]);
  // 第十关：帮手的确认卡上点了“以后都允许”，那条规则写进那张帮手卡，不写进她的权限策略。照上面一样等运行跑完再写，写过的记在 helperRulesAt。
  const addedHelperRules = useMemo(() => {
    if (!page.helpers) return null;
    const after = typeof values.helperRulesAt === 'string' ? values.helperRulesAt : '';
    const runs = archives.flatMap(archive => archive.reports.filter(report => report.createdAt > after).map(report => ({ at: report.createdAt, rules: helperRuleAdditions(report.helpers ?? []) }))).filter(item => item.rules.length);
    return runs.length ? { at: runs.map(item => item.at).sort().at(-1)!, rules: runs.sort((a, b) => a.at.localeCompare(b.at)).flatMap(item => item.rules) } : null;
  }, [archives, values.helperRulesAt]);
  useEffect(() => {
    if (!addedHelperRules || locked || state.activeSession || migrationBlocked) return;
    save(d => { d.solution = withAddedHelperRules(exactSolution(d), addedHelperRules.rules); d.editorState.fieldValues.helperRulesAt = addedHelperRules.at; });
    setMessage('确认卡上给帮手加的规则，已经写进“帮手”页的帮手卡。');
  }, [addedHelperRules, locked, state.activeSession, migrationBlocked]);
  // 还没接的线：出口也算（接线页只标这一轮参考方案要接的输入，引导还要知道出口接了没有）。
  const guidePending = useMemo(() => wiringPage ? [] : guidePendingPorts(definition, exactSolution(draft), round), [draft.solution, round]);
  const reveal = useMemo(() => [...new Set(guidePending.map(port => port.nodeId))], [guidePending]);
  const guideFixes = useMemo(() => !wiringPage && compilation && !compilation.ok ? [...new Set(compilation.diagnostics.flatMap(item => item.nodeId ? [item.nodeId] : []))] : [], [compilation]);
  const canvasView = useSessionCanvas({ enabled: !!wiringPage, draft, writable: state.canEdit && !saving, save: saveView });
  // 换到别的关，不等停手，这就存：下一关第一次打开，要照着刚摆好的位置带过去。
  const left = props.active === false;
  useLayoutEffect(() => { const view = owedView.current; if (left && view && canvasView && saveView(view)) canvasView.change(view, true); }, [left]);
  // “试两种设置”刚才试的是哪一栏。一试出来就算这一栏的，步骤当场打勾；记进进度要等存完，见 keepTrial。
  const [trialAsked, setTrialAsked] = useState<{ index: number; before: string | null } | null>(null), lastTrial = trialAsked && state.compaction?.trigger === 'trial' && state.compaction.runId !== trialAsked.before ? state.compaction : null;
  const trialDone = trialAsked && lastTrial?.status === 'completed' && lastTrial.compactionId ? { index: trialAsked.index, compactionId: lastTrial.compactionId } : null;
  const triedNow = useMemo(() => { const kept = guideProgress?.tried ?? []; return trialDone ? withTrialKey(kept, trialDone.index, trialDone.compactionId) : kept; }, [values.sessionGuide, trialDone?.index, trialDone?.compactionId]);
  const passedNow = [...state.submissions, ...submission ? [submission] : []].some(item => item.evaluationReport?.status === 'completed' && item.evaluationReport.conclusion === 'passed');
  // 第十一关：交付通过是那一轮真的模型跑出来的结论。
  const anniversaryNow: SessionAnniversaryNow | null = board && boardNow ? { practice: boardNow.practice, rehearsals: boardNow.rehearsals, round: boardNow.round, busy: boardNow.busy, workspaceId: state.workspaceId, books: boardNow.books, book: key => board.book(key) } : null;
  // 演示里评测（test）通过了也往下走，看得到毕业页，只是不记通关。
  const roundPassed = !!lesson && !!boardNow && lesson.graduated(boardNow.round, !!demo?.active);
  const guideNow: SessionGuideNow | null = guided && guideProgress ? { definition, round, archive: selected ?? null, archives, solution: exactSolution(draft), pending: guidePending, fixes: guideFixes, looked: guideProgress.looked, skipped: guideProgress.skipped, tried: triedNow, trials, passed: passedNow || roundPassed, finished: guideProgress.finished, skills: skillCount, notes, ...page.project ? { project: projectNow } : {}, ...lesson ? { anniversary: anniversaryNow } : {}, groups: canvasView ? canvasView.state.groups ?? [] : wiring.success ? wiring.data.groups ?? [] : [], ...Array.isArray(values.carriedSteps) ? { carried: values.carriedSteps.filter((step): step is string => typeof step === 'string') } : {} } : null;
  const guideView = guided && guideProgress && guideNow ? sessionGuideView(guided, guideProgress, guideNow) : null;
  const guideStep = guideView && guideView.at >= 0 ? guideView.steps[guideView.at]!.step : null;
  /** 示例是要在新会话里跑的，选中的还是跑过的那个。 */
  const elsewhere = !!guideView && !!selected?.reports.length && sampleForNew(guideView);
  // “示例文字”填哪一封：先听引导这一步认的，再照后端这一轮给的。
  const fixedPresets = definition.inputs(round, selectedTopic), letter = guideView ? sampleLetter(guideView) : null, presets = { ...fixedPresets, initial: letter ?? (definition.nextInput && selected ? definition.nextInput(round, selected, archives) : fixedPresets.initial) };
  /** “开始运行”会接着跑的那一条。 */
  const kept = keptInput(selected, text('initial'));
  // 演示里走到“再在 A 上跑一次”这类要再跑的步骤：上一次发掉、空着的框，重新填好示例。自己写的字不动；刚发出去的那一下步骤没换，不会又填一遍。
  const rerun = demo?.active && !followsProgress && guideStep ? sessionHelp(guideStep) : null, rerunTopic = rerun?.does === 'run' ? rerun.topic : undefined;
  useEffect(() => {
    if (!rerunTopic) return;
    const scopes = archives.filter(item => item.session.topic === rerunTopic).map(item => `${item.session.agentSessionId}:${round}`);
    setTexts(previous => ({ ...previous, ...Object.fromEntries(scopes.flatMap(key => previous[key] ? [[key, Object.fromEntries(Object.entries(previous[key]).filter(([, value]) => value !== ''))]] : [])) }));
  }, [rerunTopic, guideStep?.id, guideView?.number]);
  /** 只改引导的记录：不清检查结果，也不算一次组件修改。运行中、教学窗口开着时不记，返回 false。 */
  const saveGuide = (change: (fields: JsonObject) => void) => {
    if (tutorialBlockedRef.current || migrationSaving.current || connectionSaving.current || !controller.getSnapshot().canEdit) return false;
    let next = structuredClone(draftRef.current); change(next.editorState.fieldValues); next = retainBudgetMigration(draftRef.current, next); services.store.secrets.assertSafe(next);
    // “撤销上次组件配置”会换回整份草稿：引导的记录跟着新的走，撤销不把它退回去。
    const undo = configurationUndo.current;
    if (undo) for (const key of GUIDE_KEYS) { const value = next.editorState.fieldValues[key]; if (value === undefined) delete undo.editorState.fieldValues[key]; else undo.editorState.fieldValues[key] = structuredClone(value); }
    draftRef.current = next; setDraft(next); persist('进度没保存上：可能正在运行，或者别的窗口也在改。请先别关页面。');
    return true;
  };
  /** 记的都是眼前这个任务的事。已经进了下一个任务，晚到一步的“做完了”“看过了”就不记了，免得算到新任务头上。 */
  const changeGuide = (change: (progress: SessionGuideProgress) => SessionGuideProgress) => {
    const at = guided && sessionGuideProgress(draftRef.current.editorState.fieldValues, guided, draftRound(definition, draftRef.current));
    if (!guided || !at || at.task !== guideProgress?.task) return false;
    return saveGuide(fields => { Object.assign(fields, withSessionGuide(fields, change(at))); });
  };
  const refused = () => setMessage('正在运行，等这次跑完再点。');
  // 看过了：只记当前这一步要看的那样东西。
  const look = (sight: SessionSight) => { if (guideStep?.look === sight && !guideProgress?.looked.includes(sight)) changeGuide(progress => progress.looked.includes(sight) ? progress : { ...progress, looked: [...progress.looked, sight] }); };
  // 模块进去过、出来过：记进这个任务的进度。运行中记不上，跑完再补。
  const sight = guideNow ? moduleSight(guideNow) : { groups: [], marks: [] }, canvasKey = `${state.workspaceId}:${props.level.id}`;
  useModuleMarks({ task: `${canvasKey}:${guideView?.number ?? 0}`, steps: guideView?.task.steps.map(step => moduleHelp(step.help)) ?? [], sight, inside, save: marks => { changeGuide(progress => ({ ...progress, looked: [...new Set([...progress.looked, ...marks])] })); } });
  const selectedTopicNow = selected?.session.topic ?? null;
  useEffect(() => {
    // 有气泡的，点了“看完了”才算；要看的是一个窗口的，关上才算。这里只管“打开那一页就算”和第五关“切回 A”。
    if (!guideStep?.look || guideStep.bubble) return;
    if (tab !== 'lesson' && guideStep.look === tab) look(tab);
    // 第五关“切回 A”：轮到这一步以后，看的真是那个会话了才算。
    if (guideStep.look === 'switched' && guideStep.help?.does === 'select' && selectedTopicNow === guideStep.help.topic) look('switched');
    // 正在自动调整或者保存设置时记不上（saveGuide 直接退回）：存完了再看一次。不然一打开就停在要看的那一页，这一步永远不打勾。
  }, [tab, selectedTopicNow, guideStep?.look, guideView?.number, state.canEdit, tutorialBlocked, migrationBusy, saving]);
  // 做完了的任务记一笔：以后删了线、换了会话，也不倒回去。跑着、存着的时候记不上，存完了再记。
  const taskDone = !!guideView?.complete;
  useEffect(() => { if (taskDone && !guideProgress?.did) changeGuide(progress => progress.did ? progress : { ...progress, did: true }); }, [taskDone, guideProgress?.did, guideView?.number, state.canEdit, tutorialBlocked, migrationBusy, saving]);
  /** 预演里选到了这一步要试的那一件，就记下来。这一步还要先改设置的，改好以后试的才算。 */
  const tryOut = (...keys: string[]) => { const due = keys.filter(key => guideStep?.tries?.includes(key) && (guideStep.done?.(guideNow!) ?? true) && !guideProgress?.tried?.includes(key)); if (due.length) changeGuide(progress => ({ ...progress, tried: [...new Set([...progress.tried ?? [], ...due])] })); };
  // ---- 第六关“试两种设置”：窗口开没开，两栏改过、还没试的设置，刚才试的是哪一栏。关掉窗口都还在；撤销、换到下一个任务才清。 ----
  const [trying, setTrying] = useState(false), [trialEdits, setTrialEdits] = useState<Readonly<Record<string, Readonly<Record<number, CompactionOptions>>>>>({});
  const trialScope = `${selectedId}:${guideProgress?.task ?? round}`, columns = useMemo(() => page.context && contextState ? trialColumns(page.context.trials, contextState.trials, triedNow, trialEdits[trialScope]) : [], [contextState, triedNow, trialEdits, trialScope]);
  /** 试出来了，把是哪一栏的哪一份记进进度。跑着、存着的时候记不上，返回 false。 */
  function keepTrial(): boolean { return !trialDone || changeGuide(progress => ({ ...progress, tried: withTrialKey(progress.tried ?? [], trialDone.index, trialDone.compactionId) })); }
  useEffect(() => { if (trialAsked && (trialDone ? keepTrial() : lastTrial?.status === 'failed')) setTrialAsked(null); }, [trialAsked, state.compaction, state.canEdit, tutorialBlocked, migrationBusy, saving]);
  // 要来回翻过才算的（“上一次”“下一次”），翻过一次就记在这里，换一步重来。
  const [turnedAt, setTurnedAt] = useState<string | null>(null);
  // 先照现在的样子跑一次：走到这一步以后，正常跑完的第一次记下来，留给后面对照。有指定的信就只认用这封信跑的。
  // 上下文满了停下的那次也算（第十关导入：她一个人读三本，读到第三本超出窗口，这趟停下，正是要看的）。
  const trialStep = guideStep?.trial ?? null;
  const trialBaseline = useRef<{ key: string; runs: ReadonlySet<string> } | null>(null);
  if (trialStep && state.phase !== 'loading' && trialBaseline.current?.key !== trialStep.key) trialBaseline.current = { key: trialStep.key, runs: new Set(archives.flatMap(archive => archive.reports.map(report => report.runId))) };
  useEffect(() => {
    const baseline = trialBaseline.current;
    if (!trialStep || !baseline || baseline.key !== trialStep.key || trialStep.key in trials) return;
    // 只认放不下的那种，什么时候停的都算：中间插过“再读一遍”、刷新过页面，也不用再停一次。
    const full = (report: { diagnostics: readonly { code: string }[] }) => report.diagnostics.some(item => item.code === 'CONTEXT_WINDOW_EXCEEDED');
    const counts = (report: SessionArchive['reports'][number]) => trialStep.only ? full(report) : (report.status === 'completed' || full(report)) && !baseline.runs.has(report.runId);
    const found = archives.flatMap(archive => archive.reports.filter(report => counts(report) && (!trialStep.topic || archive.session.topic === trialStep.topic) && (!trialStep.letter || usedLetter(archive, report.runId, trialStep.letter))).map(report => ({ runId: report.runId, at: report.createdAt }))).sort((a, b) => a.at.localeCompare(b.at))[0];
    if (found) saveGuide(fields => { Object.assign(fields, withTrial(fields, trialStep.key, { runId: found.runId, text: '' })); });
  }, [archives, trialStep?.key, trials, state.canEdit, tutorialBlocked]);
  // 放上新组件：任务开头要先照旧跑一次的，等那次跑完或者跳过了再放，免得半接好的方案跑不起来。
  const advanceReady = !!guideTask && advanceDue(guideTask, values, round, trials);
  useEffect(() => {
    if (!advanceReady || locked || !guideTask) return;
    save(d => { d.solution = definition.advance(exactSolution(d), guideTask.round); d.editorState.fieldValues.sessionAdvanced = guideTask.round; });
  }, [advanceReady, locked]);
  const nextTask = guided && guideProgress ? guided.tasks[guideProgress.task] ?? null : null;
  const guideBlocked = guideView?.complete && nextTask && nextTask.round > round && !compilation?.ok ? words.nextRoundLocked : null;
  /** 进下一个任务。到了新的一轮，轮次先改过去；新组件等 advanceReady 那里放。 */
  const enterNext = (before?: (fields: JsonObject) => void) => {
    // 下一个任务从哪个会话开始，就替学习者翻到那个会话。
    const home = nextTask?.steps.find(step => step.trial?.topic)?.trial?.topic, opened = home ? sessionOfTopic({ archives }, home)?.session.agentSessionId : undefined;
    if (!guided || !nextTask) return;
    if (!controller.getSnapshot().canEdit) { refused(); return; }
    if (nextTask.round > round && !compilation?.ok) { setMessage(words.nextRoundLocked); return; }
    save(d => {
      const fields = d.editorState.fieldValues, at = draftRound(definition, d);
      before?.(fields);
      fields.sessionAdvanced = advancedRound(fields, at);
      if (nextTask.round > at) fields.sessionRound = nextTask.round;
      // 第十一关没有新组件：演示里进下一轮直接换上录好的方案（参考方案），“帮我做这一步”不替您改方案。
      if (lesson && demo?.active && nextTask.round > at) d.solution = definition.reference(exactSolution(d), nextTask.round);
      Object.assign(fields, withSessionGuide(fields, nextSessionTask(sessionGuideProgress(fields, guided, at))));
    });
    setHint(0); setInspected(undefined); setTab(nextTask.page);
    if (opened && opened !== selectedId) action(() => controller.select(opened));
  };
  const guideSkip = (step: SessionGuideStep) => {
    const done = step.trial ? saveGuide(fields => { Object.assign(fields, withTrial(fields, step.trial!.key, { skipped: true })); }) : changeGuide(progress => progress.skipped.includes(step.id) ? progress : { ...progress, skipped: [...progress.skipped, step.id] });
    if (!done) refused(); else if (step.trial && page.project) action(skipToDraft);
  };
  /**
   * 跳过先跑的那次：那次本来要从这个任务的底稿跑起。程序还停在前一个任务的底稿上，就换成这个任务的，不然“改动”把两份底稿差的几行也算成她改的（第九关任务 4）。
   * 已经是这个任务的底稿，后来改过的都留着。
   */
  async function skipToDraft() {
    if (!page.project || !guideProgress || !page.project.restorePrompt[guideProgress.task - 1]) return;
    if ((await projectStoreFor(services).read(state.workspaceId)).baseline !== projectDraft) await restoreProject();
  }
  /** 跳过导入：这个任务里先跑的那几次都记成跳过，直接进任务 1。 */
  const guideSkipIntro = () => enterNext(fields => { for (const step of guideTask?.steps ?? []) if (step.trial) Object.assign(fields, withTrial(fields, step.trial.key, { skipped: true })); });
  const [comparing, setComparing] = useState(false);
  const openCompare = () => setComparing(true);
  /** “看每次递给她什么”：看的是哪一次运行。 */
  const [asked, setAsked] = useState<string | null>(null);
  // 第十关：引导里“看”的一步打开的窗口（三本意见簿、冲突回放）。
  const [viewing, setViewing] = useState<SessionSight | null>(null);
  const openView = (sight: SessionSight) => { if (!page.views?.[sight]) return; setViewing(sight); };
  const views = page.views ? Object.fromEntries(Object.entries(page.views).map(([sight, view]) => [sight, view!.label])) as Partial<Record<SessionSight, string>> : undefined;
  const shownView = viewing ? page.views?.[viewing] : undefined;
  // 剧情。没有剧情的关卡不放（键随便给一个，ready 一直是 false）。
  const scenes = useLevelScenes({ opening: page.story?.opening ?? 'employee/intro', closing: page.story?.closing ?? 'employee/intro', ready: !!page.story && !tutorialBlocked, passed: guided ? !!guideProgress?.finished : situation.report?.status === 'passed', replays, storageKey: demo?.active ? 'agent-learning-demo-story-seen' : undefined });
  // 进入有新组件的任务，组件放上接线图以后，先一个组件一页介绍它（访谈记录意见 5）。在“接线”这一页、别的窗口都关着才放；看完，新组件在图上闪一下。
  const introsDue = guideTask && guideView && !guideView.complete && guideTask.round <= round && advancedRound(values, round) >= guideTask.round ? guideTask.opens : [];
  const intros = useComponentIntros({ due: introsDue, ready: tab === 'kernel' && !inspected && !tutorialBlocked && !scenes.open && !dialog && !comparing && !viewing && !restoreAsk, ports: kind => wiringPage ? teachingIntroPorts(kind, page.number) : sessionIntroPorts(definitions, kind) });
  // 画布上那张图：只有收着模块、或者正在做模块的步骤时才用得上。收成一个模块，弹一次它的介绍。
  const moduleStep = guideStep ? moduleHelp(guideStep.help) : undefined, modular = !!wiringPage && (!!moduleStep || sight.groups.some(group => group.module));
  const drawn = useMemo((): CanvasGraph => modular ? foldSession(exactSolution(draft)) : NO_GRAPH, [draft.solution, modular]);
  const moduleIntros = useModuleIntros({ documentKey: canvasKey, graph: drawn, groups: sight.groups, ready: tab === 'kernel' && !inspected && !tutorialBlocked && !scenes.open && !intros.open && !dialog && !comparing && !viewing && !restoreAsk, ports: module => modulePorts(module, { level: page.number, round: shelfRoundOf(guided, guideProgress?.task ?? 1, values, round) }) });
  // 任务做完，在屏幕中间弹完成页（访谈记录意见 6）。只在这次打开页面时刚做完才弹，导入不弹；剧情、介绍和别的窗口关了再弹。
  const doneNumber = guideView?.number ?? 0;
  const [doneOpen, setDoneOpen] = useState<number | null>(null), wasDone = useRef<{ key: string; done: boolean } | null>(null);
  useEffect(() => {
    const key = `${props.level.id}:${doneNumber}`, before = wasDone.current;
    wasDone.current = { key, done: taskDone };
    if (taskDone && before?.key === key && !before.done && guideView?.task.stamp) setDoneOpen(doneNumber);
  }, [props.level.id, doneNumber, taskDone]);
  const doneTask = guided && guideView && taskDone && doneOpen === doneNumber ? guideView.task : null;
  const doneLast = guided ? doneNumber === guided.tasks.length : false;
  /** 通关以后往哪走：后面有关卡就进去；第十一关后面没有了，去看毕业页。 */
  const onward = props.onNext ? { label: `进入${words.nextLevel}`, run: props.onNext } : lesson ? { label: '去看毕业页', run: () => setTab('graduation') } : null;
  const doneDialog = doneTask && guideView && !tutorialBlocked && !scenes.open && !intros.open && !moduleIntros.open && !dialog && !comparing && !viewing && !restoreAsk && !asked && !(demo?.active && trying) && <TaskDoneDialog title={doneLast ? '这一关通关了' : `${guideView.name} 完成`} stamp={stampLines(doneTask.stamp)} last={doneLast} learned={doneTask.learned} onward={nextTask ? { label: `下一个任务：${nextTask.title}`, run: () => enterNext(), blocked: guideBlocked, busy: locked } : onward}
    {...(doneTask.compare ? { compare: <p className="task-done-compare"><button type="button" onClick={openCompare}>看前后对照</button></p> } : {})} close={() => setDoneOpen(null)} />;
  // ---- 第十一关的几块拿到的东西：现在的方案、怎么预检、怎么锁、怎么记通关。 ----
  /** 开始评测时方案、最多叫几次模型、模型的样子。评测途中再比，变了就作废这一轮。 */
  const lockBasis = useRef<string | null>(null);
  const lockKey = (value: Draft) => stableJson({ solution: value.solution, calls: sessionBudget(definition, value), policy: sessionBudgetPolicy(value) });
  const modelOf = (value: Draft) => { const binding = value.solution.bindings.find(item => item.kind === 'model'); return binding && 'model' in binding ? binding.model : ''; };
  /** 彩排、评测的一次：用现在的方案预检，最多叫几次模型换成这次的。不改草稿。 */
  async function configureFor(maxModelCalls: number): Promise<StartConfiguration> {
    if (connectionSaving.current) throw new Error('组件配置正在保存，请稍候。');
    await queue.current;
    if (saveFailure.current) throw new Error('方案还没保存，请先点“重试保存”。');
    const refs = props.sessionId ? modelConnections.current?.refs() : undefined;
    if (props.sessionId && !refs) throw new Error('请先给每个 LLM Call 连接模型：在“接线”里点“连接模型”。');
    const changed = structuredClone(draftRef.current); changed.editorState.fieldValues.sessionBudget = maxModelCalls;
    const result = await props.preflight(changed, refs ?? undefined);
    if (!result.result.ok || !result.configuration) throw new Error('接线还有问题，请看“接线”页右边的“需要修改”。');
    return result.configuration;
  }
  /** 交付通过（真的模型跑的）：拿评测里判过的一次用的方案写正式记录，存通关。 */
  async function anniversaryPassed(result: AnniversaryRound) {
    const runs = result.sets.flatMap(set => set.attempts.filter(attempt => attempt.status === 'judged').map(attemptRunId));
    const configuration = runs.map(runId => findConfiguration(controller.getSnapshot().archives, runId)).find(value => value !== null) ?? null;
    if (!configuration) throw new Error('评测通过了，但读不到评测时用的方案，通关记录没保存上。');
    const report = anniversaryEvaluationReport(result, { configuration, scenario: props.level.scenario, evaluator: props.level.evaluator });
    if (!report) return;
    const saved = await services.store.applyCompletion(report, props.level.rewards);
    if (!saved.ok) throw new Error('评测通过了，但通关记录没保存上。');
    props.onCompletion();
  }
  const anniversaryHost: AnniversaryHost | null = board && boardNow ? {
    services, workspaceId: state.workspaceId, control: controller, board, now: boardNow, solution: exactSolution(draft), archives,
    demo: !!demo?.active, locked, running: !!state.activeSession && !boardNow.busy,
    configure: configureFor, maxModelCalls: () => sessionBudget(definition, draftRef.current),
    lock: async () => {
      const config = await check(), model = modelOf(draftRef.current);
      if (!model) throw new Error('请先给 LLM Call 连接模型。');
      lockBasis.current = lockKey(draftRef.current);
      return { configurationFingerprint: config.configurationFingerprint, model };
    },
    lockNow: (value: RoundLock) => lockBasis.current === lockKey(draftRef.current) ? value : { configurationFingerprint: '0'.repeat(64), model: modelOf(draftRef.current) || value.model },
    look: sight => { if (page.views?.[sight]) openView(sight); else look(sight); },
    go: value => setTab(value),
    act: work => action(work),
    open: async (name, topic) => {
      const made = await controller.create(name, topic);
      if (controller.getSnapshot().selectedSession !== made.agentSessionId) await controller.select(made.agentSessionId);
      setTab('sessions');
    },
    passed: anniversaryPassed,
  } : null;
  // 第十一关：结束这一关就打开毕业页。
  const guideFinish = () => { if (!changeGuide(progress => ({ ...progress, finished: true }))) refused(); else if (lesson) setTab('graduation'); };
  // 第十一关毕业以后：毕业页、自由试运行两页。从课程目录点“自由试运行”就打开那一页。
  const graduated = !!lesson && (roundPassed || passedNow) && (!guided || !!guideProgress?.finished);
  useEffect(() => { if (props.freeRun && lesson) setTab('free'); }, [props.freeRun]);
  const cardConnection = employee && 'model' in employee ? { provider: serviceNameAt('endpoint' in employee ? employee.endpoint : ''), model: employee.model } : null;
  // ---- 演示里的“帮我做这一步”（细案第十节）：一次一步，走学习者自己动手的同一条路。接线一步接一组，工具定义直接填示例，要输入的直接用示例文字。 ----
  const helpFor: SessionHelp | null = !demo?.active ? null : question ? { does: (typeof page.demoAnswer === 'function' ? page.demoAnswer(question) : page.demoAnswer) === 'once' ? 'allow' : 'refuse' } : guideStep ? sessionHelp(guideStep, guideNow) : null;
  // 第十关“帮手干活的时候点停止”：替做时先开始运行，记下是哪个会话；看到有帮手在干活，就替您点“停止”。这次没有帮手干活就作罢。
  const stopHelping = useRef<string | null>(null);
  /** 替做时，已经替他打开过窗口的是哪一步。 */
  const openedFor = useRef<string | null>(null);
  useEffect(() => {
    const target = stopHelping.current;
    if (!target || !run || run.connection.agentSessionId !== target || run.status === 'starting') return;
    if (!state.activeSession) { stopHelping.current = null; return; }
    if (observation?.trace.runId !== run.connection.runId || !liveHelpers(observation.trace.events).some(item => item.status === 'running')) return;
    stopHelping.current = null;
    action(() => controller.stop(), true);
  }, [observation, run, state.activeSession]);
  /** 这个会话该用的示例文字：和输入框底下“示例文字”填的一样，跟着进度变的关卡用下一封。 */
  const presetsFor = (archive: SessionArchive) => definition.nextInput ? { ...definition.inputs(round, archive.session.topic), initial: definition.nextInput(round, archive, controller.getSnapshot().archives) } : definition.inputs(round, archive.session.topic);
  /**
   * 替做的这一步在哪个会话上做。create 新建一个；指定主题的用这个主题的会话（选中的就是，否则跑得最多的那个），没有就新建；
   * fresh 要一个还没跑过的会话，选中的跑过了就新建；都没写就用选中的，没有就新建。新建和学习者点“新建会话”一样，建好就选中它。
   */
  async function helpSession(target: { readonly create?: true; readonly topic?: string; readonly fresh?: true }): Promise<SessionArchive> {
    const archiveOf = (id: string) => { const found = controller.getSnapshot().archives.find(item => item.session.agentSessionId === id); if (!found) throw new Error('会话没有建好，请再点一次。'); return found; };
    const snapshot = controller.getSnapshot(), current = snapshot.archives.find(item => item.session.agentSessionId === snapshot.selectedSession) ?? null;
    const make = async (topic: string) => archiveOf((await controller.create(topics.length > 1 ? words.nameOf(topic) : `会话 ${snapshot.sessions.length + 1}`, topic)).agentSessionId);
    if (target.create) return make(target.topic ?? current?.session.topic ?? topics[0]!);
    if (target.topic) {
      if (current?.session.topic === target.topic) return current;
      const found = snapshot.archives.filter(item => item.session.topic === target.topic).sort((a, b) => b.reports.length - a.reports.length)[0];
      if (!found) return make(target.topic);
      await controller.select(found.session.agentSessionId); return archiveOf(found.session.agentSessionId);
    }
    if (target.fresh) return current && !current.reports.length && !current.history.groups.length ? current : make(current?.session.topic ?? topics[0]!);
    return current ?? make(topics[0]!);
  }
  /** 替您点“开始运行”：在哪个会话上跑见 helpSession，用哪封信不写就是示例文字。stop 是跑起来以后等帮手一干活就点“停止”。 */
  async function helpRun(target: { readonly topic?: string; readonly fresh?: true; readonly letter?: string }, stop = false) {
    if (!controller.getSnapshot().canStart || !stage.runs) throw new Error('现在不能开始运行，等这次跑完再点。');
    // 第九关：程序和这个任务的底稿不一样，替您点“恢复底稿再跑”。
    if (await needsRestore()) await restoreProject();
    const config = await check(); assertTutorialReady();
    const archive = await helpSession({ ...target.topic ? { topic: target.topic } : {}, ...target.fresh ? { fresh: true as const } : {} }), sessionId = archive.session.agentSessionId, presets = presetsFor(archive), sent = target.letter ?? presets.initial;
    const input = keptInput(archive, sent)?.inputId ?? (await controller.submitFor(sessionId, sent, 'initial')).inputId; clearAccepted(sessionId, 'initial', sent);
    // 要在运行中发补充、加下一任务的那几次，替做时总是自动发示例文字，不看“自动补充”勾没勾。
    preset.current = automatic ? { sessionId, kind: automatic, text: presets[automatic], submitted: false } : null;
    assertTutorialReady();
    if (stop) stopHelping.current = sessionId;
    try { await controller.start(config, input, sessionId); } catch (error) { stopHelping.current = null; throw error; }
    setMessage(stop ? '已开始运行。等帮手开始干活，就替您点“停止”。' : '已开始运行。');
  }
  function doHelp(help: SessionHelp) {
    if (tutorialBlockedRef.current) return;
    setInspected(undefined);
    switch (help.does) {
      case 'wire': {
        let next: SolutionSpec;
        try { const now = exactSolution(draftRef.current); next = wireFromReference(now, definition.reference(now, round), help.wire); }
        catch { setMessage('现在的接法和参考方案差得太多，这一步没法替您接。请照提示自己接。'); return; }
        save(d => { d.solution = next; }); setTab('kernel'); return;
      }
      // 新画布：和自己改线走同一条路，由画布去做，撤销一次退这一步。
      case 'connect': {
        // 收着模块，先走到要动手的那一层，看得见再接。有一张放错了一层的，替他挪好，看挪去的那一层。
        const layer = helpLayer(gap, inside), connect = () => setWiringRequest({ id: ++requests.current, solve: solution => helped(solution, help.connect, wiresBefore(draftRef.current.editorState), sight.groups) });
        setTab('kernel'); if (layer === undefined) connect(); else setCanvasAsk({ run: canvas => { goToLayer(canvas, layer); connect(); } }); return;
      }
      // 收成模块、进到里面、出来：和学习者自己点走同一条路，只改画面，不动方案。
      case 'collect': case 'enter': setInspected(undefined); setTab('kernel'); setCanvasAsk({ run: canvas => helpModule(help, canvas, drawn, sight) }); return;
      case 'enable': save(d => { d.solution = help.tools.reduce(enableTool, exactSolution(d)); }); setTab('kernel'); return;
      case 'rule': case 'mode': save(d => {
        const now = help.does === 'rule' ? withAddedPermissionRules(exactSolution(d), [structuredClone(help.rule ?? PERMISSION_EXAMPLE_RULE)]) : exactSolution(d), mode = help.mode ?? (help.does === 'mode' ? 'autoEdit' : null);
        d.solution = mode ? withPermissionSettings(now, { ...permissionPlacement(now).settings, mode }) : now;
      }); setTab('permissions'); return;
      case 'restore': setTab('project'); action(restoreProject); return;
      // 她来问时：演示里替您点“拒绝”。第十关帮手来问，替您点“只允许这一次”。
      case 'refuse': answerQuestion('deny'); return;
      case 'allow': answerQuestion('once'); return;
      // 第十关的帮手页和“派发子代理”：和点“填入示例”再保存、勾上、改“同时几个”、改最多叫几次模型再保存一样。
      case 'helpers': save(d => { d.solution = fillHelpers(exactSolution(d), page.helpers?.examples[(guideProgress?.task ?? 1) - 1] ?? [], help.fix); }); setTab('helpers'); return;
      case 'delegate': save(d => { d.solution = enableDelegate(exactSolution(d)); }); setTab('kernel'); return;
      case 'concurrency': save(d => { d.solution = fullConcurrency(exactSolution(d)); }); setTab('helpers'); return;
      case 'calls':
        // 先改好最多叫几次模型再保存（已经是这个数就不动）；有后面那件就同一下接着做：新建会话再跑。开始运行前会等保存做完。
        if (readerCalls(exactSolution(draftRef.current)) !== help.calls) save(d => { d.solution = withReaderCalls(exactSolution(d), help.calls); });
        if (help.then) { doHelp(help.then); return; }
        setTab('helpers'); return;
      case 'look':
        if (help.sight === 'compare') openCompare();
        else if (page.views?.[help.sight]) openView(help.sight);
        // 第十一关：写死检查在接线页，没人在旁边那组在帮手页，点过就算。
        else if (lesson && (help.sight === 'overfit' || help.sight === 'group')) { setTab(help.sight === 'overfit' ? 'kernel' : 'helpers'); look(help.sight); }
        // 第五关“看每次递给她什么”：打开最近那一次的，关上就打勾。
        else if (help.sight === 'requests' && selected?.reports.length) { setTab('sessions'); setAsked(selected.reports.at(-1)!.runId); }
        // 要看的在“试两种设置”窗口里：第一下打开给他看，看完关上，第二下替他点“看完了”。
        else if (guideStep?.bubble?.at === 'trials' && openedFor.current !== `${guideView?.number}:${guideStep.id}`) { openedFor.current = `${guideView?.number}:${guideStep.id}`; setTab('sessions'); setTrying(true); }
        else {
          // 第一下替您翻到那一页，第二下替您试、替您点“看完了”。
          const page = guideStep?.go ?? 'sessions', there = tab === page && (help.sight !== 'changes' || page !== 'project' || projectView === 'changes');
          if (!there) { setTab(page); if (page === 'project') setOpenChanges(value => help.sight === 'changes' ? value + 1 : value); }
          else if (guideStep?.tries) tryOut(...guideStep.tries);
          else look(help.sight);
        }
        return;
      case 'skills': setTab('skills'); action(async () => {
        const store = skillStoreFor(services), have = await store.list(state.workspaceId);
        for (const example of page.skills?.examples ?? []) if (!have.some(item => item.example === example.name)) await store.add(state.workspaceId, example.skill, example.name);
        setSkillCount((await store.list(state.workspaceId)).length); setSkillKey(value => value + 1);
      }); return;
      case 'create': setTab('sessions'); action(() => helpSession({ create: true, ...help.topic ? { topic: help.topic } : {} })); return;
      case 'select': setTab('sessions'); action(() => helpSession({ topic: help.topic })); return;
      case 'save': setTab('sessions'); action(async () => {
        const archive = await helpSession(help.topic ? { topic: help.topic } : {}), sent = presetsFor(archive).initial;
        await controller.submitFor(archive.session.agentSessionId, sent, 'initial'); clearAccepted(archive.session.agentSessionId, 'initial', sent);
      }); return;
      case 'withdraw': setTab('sessions'); action(async () => {
        const archive = await helpSession({ topic: help.topic });
        for (const input of archive.inputs) if (input.kind === help.kind && ['pending', 'paused'].includes(input.state)) await controller.withdraw(input.inputId);
      }); return;
      case 'run': case 'stop': setTab('sessions'); action(() => helpRun({ ...help.does === 'run' && help.topic ? { topic: help.topic } : {}, ...help.fresh ? { fresh: true as const } : {}, ...help.letter ? { letter: help.letter } : {} }, help.does === 'stop')); return;
      case 'compact': setTab('sessions'); compaction.compact(); return;
      case 'undo': setTab('sessions'); compaction.undo(); return;
      // 窗口开着替他试，两边的结果就在眼前。
      case 'try': { const column = columns[help.index]; if (!column) return; setTab('sessions'); setTrying(true); compaction.trial(help.index, column.value); return; }
      case 'choose': {
        setTab('sessions'); setTrying(true);
        const lesson = page.context, archive = selected;
        const picked = lesson && archive ? pickTrial(columns.map(column => ({ options: column.value })), columns.flatMap(column => column.record ?? []), compactionOptionsOf, record => applyCompaction(archive.history.groups, record).messages, lesson.checklist) : null;
        if (picked) compaction.choose(picked); else setMessage('还没试过压缩设置。先在“试两种设置”里试一次。');
        return;
      }
      // 和点“选择作品并评测”一样：先检查方案，再打开选作品的窗口，评测还是您自己点。
      case 'deliver': setTab('delivery'); if (!lesson) action(async () => { await check(); setDialog('deliver'); }); return;
      case 'finish': guideFinish(); return;
      // 第十一关：和点“开上午/下午的对话”一样，再用示例文字跑；和点“彩排”“开始评测”一样。
      case 'practice': setTab('sessions'); if (lesson && anniversaryHost) { const host = anniversaryHost; action(async () => { const topic = await lesson.practice(host, help.setId, help.half); await helpRun({ topic }); }); } return;
      case 'rehearse': setTab('sessions'); if (lesson && anniversaryHost) { const host = anniversaryHost; action(() => lesson.rehearse(host, help.setId)); } return;
      // 合组只改画面：和自己勾上那几样、点“合成一组”一样，存进编辑状态，不动方案。
      case 'evaluate': setTab('delivery'); if (lesson && anniversaryHost) { const host = anniversaryHost; action(() => lesson.evaluate(host)); } return;
    }
  }
  const stepHelp = helpFor ? { busy: helpFor.does === 'refuse' || helpFor.does === 'allow' ? tutorialBlocked || !!dialog || !!asked || comparing || !!viewing || intros.open || moduleIntros.open || !!doneDialog : locked || working > 0 || !!state.activeSession || !!dialog || !!asked || !!restoreAsk || comparing || !!viewing || intros.open || moduleIntros.open || !!doneDialog || state.phase === 'loading', run: () => doHelp(helpFor) } : null;
  // 员工的反应：第九关还要知道任务做到哪、她是不是正在等您决定。
  const storySituation: SessionProgress = { ...situation, ...guideView && guideProgress ? { guide: { task: guideProgress.task, complete: guideView.complete, trials } } : {}, ...question ? { asking: true } : {} };
  const lookup = useMemo(() => sessionLookup(serviceNameAt(employee && 'endpoint' in employee ? employee.endpoint : ''), page), [employee && 'endpoint' in employee ? employee.endpoint : '', page]);
  /** One action at a time: the first thing still missing in this round. */
  const nextStep = (() => {
    if (state.activeSession && run && ['starting', 'running'].includes(run.status)) return automatic === 'supplement' ? '正在运行。到“会话”，在底下的框里写好补充，点“补充”。' : automatic === 'followUp' ? `正在运行。到“会话”，在底下的框里写好做${definition.delivery.runs.at(-1)!.title}的要求，点“排队”。` : '正在运行，等它完成。';
    if (situation.report?.status === 'passed') return '这一关通过了。想再试的话，随时可以重新运行。';
    const todo = progress.find(item => !item.done), specific = todo && selected ? page.nextStep?.(situation) : null;
    if (specific) return specific;
    if (!wiringDone && (selected || !page.nextStep)) return '到“接线”，按提示把这一轮的新组件接好。';
    if (todo) {
      const session = state.sessions.find(item => item.topic === todo.topic);
      if (!session) return topics.length > 1 ? `到“会话”点“新建会话”，建 ${words.nameOf(todo.topic)}，主题选“${topicTitle(todo.topic)}”。` : '到“会话”点“新建会话”。';
      return !stage.runs ? `到“会话”选 ${session.name}，写好要做的事，点“先存着，不运行”。` : `到“会话”选 ${session.name}，点“开始运行”。`;
    }
    return round < rounds ? `这一轮做完了。到“课程”点“进入第 ${round + 1} 轮”。` : '到“作品与评测”，点“选择作品并评测”。';
  })();

  // ---- 新画布的接线页：组件箱给到第几个任务、卡住了还差什么、亮灯。 ----
  const shelfRound = shelfRoundOf(guided, guideProgress?.task ?? 1, values, round), waiting = !!guideTask?.opens.length && shelfRound < guideTask.round;
  const shelfNote = waiting ? '先照现在的样子跑一次。跑完，这里会多出新组件。' : wiringPage && !Object.keys(wiringPage.shelf(shelfRound)).length ? '这个任务不用接线。' : undefined;
  const gap = useMemo(() => wiringPage && guideStep?.connect ? wiringGap(exactSolution(draft), guideStep.connect, wiresBefore(draft.editorState), sight.groups, compilation?.diagnostics) : null, [draft.solution, guideStep?.id, canvasView?.state.groups, compilation]);
  // 有一张卡放错了一层：先叫他挪，挪好了再亮要接的口。
  const astray = gap?.move, lit = !!guideStep && litStep === guideStep.id && !astray;
  // 第五关任务 2，第一次里外各接一段：不用点开“卡住了”，该接的两个口自己亮一回。别的任务、后面的关都不亮。
  const through = page.number === 5 && guideStep?.id === FIRST_THROUGH && guideNow && !lit && !astray ? firstThrough(guideNow) : null, throughKey = JSON.stringify(through), throughHint = useMemo(() => through, [throughKey]);
  const cardName = useMemo(() => cardNamer(wiringPage ? foldSession(exactSolution(draft)) : NO_GRAPH, canvasView?.state.groups ?? [], canvasView?.state.displayNames ?? {}), [draft.solution, canvasView?.state.groups, canvasView?.state.displayNames]), modelTitle = modelNamer(exactSolution(draft), nodeId => cardName(nodeId, 'llm.call'));
  const toCanvas = () => { setInspected(undefined); setTab('kernel'); };
  // 模块只接了一头的口也算空着：点名字，差里面的进到里面，差外面的回到外面、停在模块上。卡在模块里，画布直接进去、停在那张。
  const halves = (gap?.halves ?? []).map(({ module, port, missing, text }) => ({ id: `${moduleCardId(module)}:${port}:${missing}`, name: MODULES[module].name, ports: text.replace(`“${MODULES[module].name}”的`, ''), module, missing }));
  /** 放错了一层的那张，先挪到哪。 */
  const moveTo = astray && (astray.module ? `先收进“${MODULES[astray.module].name}”` : '先拿到外面'), moveFirst = (nodeId: string) => astray?.nodeId === nodeId ? moveTo : undefined;
  const stuck = gap && { loose: [...gap.loose.map(item => ({ id: item.nodeId, name: cardName(item.nodeId, item.kind), ports: (moveFirst(item.nodeId) ? `${moveFirst(item.nodeId)}，再接` : '') + item.ports.map((port, index) => `${item.sides ? `${item.sides[index]}的` : ''}${portName(item.kind, port)}`).join('、') })), ...halves.map(({ id, name, ports }) => ({ id, name, ports }))], selfs: (gap.selfs ?? []).map(item => ({ id: item.nodeId, name: cardName(item.nodeId, item.kind), wrong: item.wrong, fix: ['删掉这根线', moveFirst(item.nodeId), item.fix].filter(Boolean).join('，') })),
    wrong: (gap.wrong ?? []).map(({ nodeId, kind, message }) => ({ id: nodeId, name: kind ? cardName(nodeId, kind) : MODULES[moduleOfCard(nodeId)!].name, text: message })),
    move: astray && moveTo && ![...gap.loose, ...gap.selfs ?? []].some(item => item.nodeId === astray.nodeId) ? { id: astray.nodeId, name: cardName(astray.nodeId, drawn.nodes.find(node => node.id === astray.nodeId)?.kind ?? ''), to: moveTo } : undefined,
    // 有一张放错了一层，先挪它：这时候亮不出口来，按钮也不给。
    missing: gap.missing.map(componentTitle), next: gap.next !== null && !astray, lit, light: () => { toCanvas(); setLitStep(lit ? null : guideStep!.id); }, locate: (id: string) => { toCanvas(); const half = halves.find(item => item.id === id); if (half?.missing === 'inside') setCanvasAsk({ run: canvas => goToLayer(canvas, half.module) }); else setLocation({ nodeId: half ? moduleCardId(half.module) : id }); } };
  const shownRun = observation && run && observation.trace.runId === run.connection.runId && sameConfiguration ? observation : undefined;
  const runtime = useMemo(() => !wiringPage || !shownRun || !run || !compilation?.ok ? undefined : sessionRuntime(exactSolution(draft), compilation.sourceMap.entries, {
    scope: { workspaceId: state.workspaceId, documentId: props.level.id, sessionId: run.connection.agentSessionId, methodId: run.connection.configurationFingerprint }, runId: shownRun.trace.runId, status: shownRun.report?.status ?? 'running', diagnostics: shownRun.report?.diagnostics ?? [], source: shownRun.source ?? 'live',
    connection: shownRun.connection === 'stopping' ? 'disconnected' : shownRun.connection ?? 'connected', events: shownRun.trace.events.flatMap(event => { const result = RunEventSchema.safeParse(event); return result.success ? [result.data] : []; }),
  }), [shownRun, compilation, draft.solution]);
  // 点了运行停在会话页：“接线”两个字旁边亮一个点，想看再过去。
  const [unseenRun, setUnseenRun] = useState(false);
  useEffect(() => { setUnseenRun(tab !== 'kernel' && !!state.activeSession); }, [state.activeSession]);
  useEffect(() => { if (tab === 'kernel') setUnseenRun(false); }, [tab]);
  const restoreInspected = () => action(async () => {
    if (!inspected) return;
    const current = draftRef.current, next = structuredClone(current);
    next.solution = structuredClone(inspected.configuration.solution);
    // 每关的运行上限不一样，用这一关的算法对一遍，看当时是哪种回复上限。
    const { limits } = inspected.configuration, policy = [SESSION_LEGACY_BUDGET, SESSION_CURRENT_BUDGET].find(item => stableJson(definition.limits(limits.maxModelCalls, item)) === stableJson(limits));
    if (!policy) throw new Error('这次运行用的运行上限现在没法选，方案没改。');
    next.editorState.fieldValues.budgetPolicy = policy;
    next.editorState.fieldValues.sessionBudget = inspected.configuration.limits.maxModelCalls;
    if (await persistConnection(current, budgetChoice(next, `${state.workspaceId}/${next.levelId}/${next.draftId}`), () => !tutorialBlockedRef.current)) { setInspected(undefined); setMessage('已改回这次运行用的方案和运行上限。'); }
  });
  const pageNames = { lesson: '课程', kernel: '接线', skills: 'Skill', memory: '记忆', project: '项目', permissions: '权限', helpers: '帮手', sessions: '会话', delivery: page.pageNames?.delivery ?? '作品与评测', questions: '题目', graduation: '毕业', free: '自由试运行' };
  const tabs: readonly WorkspaceTab[] = [...guided ? [] : ['lesson'] as const, ...lesson ? ['questions'] as const : [], 'kernel', ...page.skills ? ['skills'] as const : [], ...page.memory ? ['memory'] as const : [], ...page.project ? ['project'] as const : [], ...page.project && round >= page.project.permissionsFromRound ? ['permissions'] as const : [], ...page.helpers && round >= page.helpers.fromRound ? ['helpers'] as const : [], 'sessions', 'delivery', ...graduated || tab === 'graduation' ? ['graduation'] as const : [], ...graduated || tab === 'free' ? ['free'] as const : []] as const;
  const tabButtons = tabs.map(value => <button key={value} role="tab" aria-selected={tab === value} onClick={() => setTab(value)}>{pageNames[value]}{wiringPage && value === 'kernel' && unseenRun && <i role="img" aria-label="这次运行可以看亮灯" title="这次运行可以看亮灯" />}{value === 'sessions' && question && !(tab === 'sessions' && (!state.activeSession || state.activeSession === selectedId)) && <i role="img" aria-label="她在等您决定" title="她在等您决定" />}</button>);
  const onCanvas = !!wiringPage && !!canvasView && tab === 'kernel';
  // ---- 模块：画布装好了，把该点的地方圈出来；要它收、进、出的，等这一轮画完再做：画布要当场画出来，画到一半不让插。离开接线页，就算回到了外面。 ----
  const drawing = onCanvas && !inspected;
  useEffect(() => { if (!drawing) { setInside(null); return; } if (!canvasAsk) return; setCanvasAsk(null); queueMicrotask(() => canvasAsk.run(canvasRef.current)); }, [drawing, canvasAsk]);
  // “停在哪张卡”只管这一次：交给画布了就忘掉。不然每次回到接线页都会再跳过去，卡在模块里的，就每次都进到模块里。（子组件的 effect 先跑，这时候它已经拿到了。）
  useEffect(() => { if (drawing && location) setLocation(undefined); }, [drawing, location]);
  const callable = drawing && !tutorialBlocked && !state.activeSession && !working, layerCall: LayerSpot | null = callable && !lit && !through ? layerSpot(moduleStep ? moduleLayer(moduleStep, sight) : gapLayer(gap, inside), inside, drawn, sight.groups) : null;
  const collecting = callable && !layerCall ? moduleStep : undefined, picked = canvasView?.state.selectedNodeIds ?? [];
  const spots: readonly CanvasSpot[] = layerCall ? [layerCall] : callable && astray ? [{ nodeId: astray.nodeId, label: '', move: astray.module }] : collectSpots(collecting, drawn, picked), collectSign = collectHint(collecting, drawn, picked);
  // 内容没变就给同一份：每次都换新的，整张画布跟着重画。
  const spotlight = useMemo(() => spots, [JSON.stringify(spots)]), moduleHint = useMemo(() => collectSign, [collectSign?.label]);

  // ---- 会话页（session-page-spec.md）：名单、对话、右边一栏。 ----
  const chatRules = useMemo(() => ({ ...page.chat ?? noRules, toolCalls }), [page, toolCalls]), { name: herName } = useEmployee(false);
  const activeSelected = !!state.activeSession && state.activeSession === selectedId, askingHere = tab === 'sessions' && (!state.activeSession || activeSelected);
  const side = useSideTab(page.side ?? [], sideOf(guideStep), `${guideView?.number}:${guideStep?.id}`), [sideOpen, setSideOpen] = useState(false);
  const liveEvents = activeSelected && observation && observation.trace.runId === run?.connection.runId ? observation.trace.events : noEvents;
  /** 正在跑的、刚跑完的那次：事件还在手边，正在说的、没存下的都从这里来。 */
  const chatRun: ChatRun | null = run && run.connection.agentSessionId === selectedId ? { runId: run.connection.runId, events: observation?.trace.runId === run.connection.runId ? observation.trace.events : noEvents, active: activeSelected, compacting: !!run.purpose, asking: !!question && activeSelected, stopping: phase === 'stopping', saving: phase === 'confirming' } : null;
  /** 去接线页看那次走了哪几张。就是现在这份方案，看现在的；换过了，看那次用的那份，只能看。 */
  const runPath = (runId: string, wiringAt: string | null): ChatPath => {
    const now = run?.connection.runId === runId && sameConfiguration, broken = wiringAt?.split(':')[0];
    return { label: broken ? '看看是哪张卡' : now && activeSelected ? '看接线' : '看这次走了哪几张', go: () => {
      const cardIn = (solution: Parameters<typeof cardOf>[0]) => broken ? wiringPage ? cardOf(solution)(broken) : broken : undefined;
      if (now) { const card = cardIn(exactSolution(draft)); setInspected(undefined); if (card) setLocation({ nodeId: card }); setTab('kernel'); return; }
      const item = selected?.evidence.find(entry => entry.envelope.payload.runId === runId && entry.envelope.payload.kind === 'report') ?? selected?.evidence.find(entry => entry.envelope.payload.runId === runId);
      const parsed = selected && item ? SessionConfigurationSnapshotSchema.safeParse(evidenceConfiguration(selected, item)) : null;
      if (!selected || !parsed?.success) { setMessage('这条旧记录里没有当时用的方案。'); return; }
      if (!recognised(parsed.data.solution)) { setMessage('那次用的方案太旧了，里面有的组件现在没有了，看不了。'); return; }
      const configuration = parsed.data, card = cardIn(configuration.solution), report = selected.reports.find(entry => entry.runId === runId);
      setLocation(card && !wiringPage ? { nodeId: card } : undefined); setInspected({ configuration, runId, ...card ? { at: card } : {} }); setTab('kernel');
      if (wiringPage) action(async () => {
        const { events } = await services.store.trace(runId);
        if (!events.length) { setMessage('这次走了哪几张，已经没有记录了。'); return; }
        const seen = sessionRuntime(configuration.solution, configuration.program.sourceMap.entries, { scope: { workspaceId: state.workspaceId, documentId: props.level.id, sessionId: selected.session.agentSessionId, methodId: item!.envelope.payload.configurationFingerprint }, runId, status: report?.status ?? 'completed', diagnostics: report?.diagnostics ?? [], source: 'live', connection: 'connected', events: events.flatMap(event => { const result = RunEventSchema.safeParse(event); return result.success ? [result.data] : []; }) });
        setInspected(previous => previous?.runId === runId ? { ...previous, runtime: seen } : previous);
      }, true);
    } };
  };
  // 现在不能跑的原因，写在“开始运行”旁边：没接模型，或者别的会话正在跑。
  const runningName = state.sessions.find(session => session.agentSessionId === state.activeSession)?.name ?? '一个会话';
  const cannotStart = tutorialBlocked || working > 0 || !state.canStart || saving || needsModel || !wiringPage && !compilation?.ok;
  const why = connectFirst || (state.activeSession && !activeSelected ? <small>{runningName} 正在跑，等它跑完</small> : !wiringPage && !compilation?.ok ? <small>接线还没接好</small> : null);
  const keeps = definition.rounds.some(item => !item.runs);
  const composer = () => selected && <SessionComposer sessionId={selectedId} formatOf={chatRules.formatOf} act={action} blocked={working > 0 || state.hasUnsavedResults} locked={tutorialBlocked || state.otherTab}
    rows={waitingRows(selected, { activeRunId: activeSelected ? run?.connection.runId ?? null : null, kept: stage.runs ? kept?.inputId ?? null : null })}
    actions={{ edit: (inputId, value) => controller.edit(inputId, value), withdraw: inputId => action(() => controller.withdraw(inputId)), start: inputId => action(() => start(inputId)) }}
    task={composerText('initial')} startBlocked={cannotStart} {...(keeps ? { keep: () => action(() => submit('initial')) } : {})}
    {...(stage.runs ? { start: { go: () => action(() => start()), disabled: cannotStart || !text('initial').trim() && !kept, why } } : {})}
    {...(automatic ? { auto: { title: automatic === 'supplement' ? '自动补充' : '自动排队', topic: autoTopic, on: presetEnabled, toggle: on => { if (!tutorialBlockedRef.current) setPresetEnabled(on); }, text: composerText(automatic), label: automatic === 'supplement' ? '补充文本' : '后续任务文本', placeholder: automatic === 'supplement' ? '先写好要补的话，她办到一半替您发' : '先写好下一件事，她办到一半替您排上', row: autoRow,
      tour: autoTour.at !== null && <CoachBubble target={() => autoRow.current} kicker="看这里" title={helpText[autoTopic].title} lines={helpText[autoTopic].lines} close={autoTour.finish}><button type="button" className="primary" onClick={autoTour.finish}>知道了</button></CoachBubble> } } : {})}
    {...(activeSelected ? { running: { text: automatic && !run?.purpose ? composerText(automatic) : null, label: automatic === 'followUp' ? '后续任务文本' : '补充文本', placeholder: automatic === 'followUp' ? '补一句，或者写好下一件事排上' : '她还在忙，想补什么写在这里',
      buttons: stage.inputs.filter((kind): kind is 'supplement' | 'followUp' => kind !== 'initial').map(kind => { const count = queued(selected, kind), full = count >= QUEUES[kind].most; return { kind, label: QUEUES[kind].label, disabled: !activeHere || state.phase === 'stopping' || full, why: full ? QUEUES[kind].full(count) : null, send: () => action(() => submit(kind, automatic)) }; }),
      stop: { go: () => action(() => controller.stop(), true), disabled: recovering || state.otherTab || state.phase === 'stopping' } } } : {})} />;
  const sideBody = (shown: NonNullable<typeof side.tab>) => {
    if (shown === 'verdict') return lesson && anniversaryHost ? <lesson.Verdict host={anniversaryHost} archive={selected ?? null} /> : null;
    if (!selected) return <p className="session-side-empty">先在左边选一个会话。</p>;
    if (shown === 'helpers') return <HelperRuns key={selectedId} archive={selected} events={liveEvents} />;
    if (shown === 'changes') return guideNow ? <SessionChanges archive={selected} now={guideNow} running={activeSelected} /> : null;
    const turned = () => setTurnedAt(guideStep?.id ?? null), latestRun = run?.connection.agentSessionId === selectedId ? run.connection.runId : null;
    if (contextState && page.context) return <ContextPanel key={selectedId} archive={selected} calls={contextCalls} status={contextState} attempt={state.compaction} lesson={page.context} round={round} run={latestRun} disabled={tutorialBlocked || working > 0 || saving || !state.canStart} running={activeSelected} onCompact={compaction.compact} onUndo={compaction.undo} onTrials={() => setTrying(true)} onMove={turned} />;
    return contextCalls.length ? <ContextView key={selectedId} calls={contextCalls} run={latestRun} onMove={turned} /> : <NoContext running={activeSelected} />;
  };
  const listed = state.sessions.map(session => { const archive = archives.find(item => item.session.agentSessionId === session.agentSessionId); return { topic: session.topic, row: { id: session.agentSessionId, name: session.name, note: topics.length > 1 && !lesson ? words.shortTopic(session.topic) : archive ? firstWords(archive, chatRules) : '' } satisfies ListedSession }; });
  const sessionsPage = () => <>
    <SessionList sessions={listed.filter(item => !lesson?.platformSession(item.topic)).map(item => item.row)} {...(lesson ? { folded: { label: (count: number) => `展开彩排和评测的 ${count} 个`, sessions: listed.filter(item => lesson.platformSession(item.topic)).map(item => item.row) } } : {})} selected={selectedId} running={state.activeSession} disabled={tutorialBlocked} onSelect={id => action(() => controller.select(id), true)}
      {...(lesson ? {} : { onCreate: () => { if (tutorialBlockedRef.current) return; setName(topics.length === 1 ? newName(definition.topics[0]!.title, state.sessions.map(session => session.name)) : ''); setDialog('create'); }, createDisabled: tutorialBlocked || state.otherTab })} />
    <section className="session-talk" aria-label={selected?.session.name ?? '会话'}>
      {lesson && anniversaryHost && <lesson.Bar host={anniversaryHost} />}
      {!selected ? <div className="empty session-none"><h3>{words.noSession.title}</h3><p>{words.noSession.body}</p></div> : <>
        <header className="session-talk-head"><h3>{selected.session.name}</h3>{side.tab && <SideOpenButton tab={side.tab} open={sideOpen} toggle={() => setSideOpen(!sideOpen)} />}<button type="button" className="chat-link" disabled={tutorialBlocked || activeSelected} onClick={() => { setName(selected.session.name); setDialog('rename'); }}>改名</button><button type="button" className="chat-link" disabled={tutorialBlocked || activeSelected} onClick={() => setDialog('delete')}>删除</button></header>
        {selected.history.unverifiableGroupIds.length > 0 && <p role="alert" className="session-talk-note">有几段对话的资料来源查不到了。可以照常阅读，做作品时请让模型重新读网页。</p>}
        <SessionChat key={selectedId} archive={selected} rules={chatRules} chat={page.chat} name={herName} run={chatRun} onRequests={setAsked} path={runPath} onRefill={tutorialBlocked || state.otherTab || activeSelected ? null : words => { putText('initial', words); content.current?.querySelector<HTMLTextAreaElement>('.session-write textarea')?.focus(); }} />
        {question && askingHere && <PermissionCard question={question} onAnswer={answerQuestion} busy={tutorialBlocked} />}
        {composer()}</>}
    </section>
    {side.tab && <SessionSide tabs={page.side ?? []} tab={side.tab} pick={side.pick} open={sideOpen} close={() => setSideOpen(false)}>{sideBody(side.tab)}</SessionSide>}
  </>;
  // “看完了”的气泡：轮到这一步、在要看的那一页、没有别的窗口盖着，才出来。
  const triedBoth = columns.length > 0 && columns.every(column => column.record);
  const bubble = guideStep?.bubble && guideStep.look && tab === (guideStep.go ?? 'sessions') && !locked && !inspected && !scenes.open && !intros.open && !doneDialog && !dialog && !comparing && !viewing && !restoreAsk && !asked && !settingsOpen && !codeOpen && !modelNode ? guideStep.bubble : null;

  const recover = () => { setRecovering(true); action(async () => { try { await controller.recover(); } finally { setRecovering(false); } }, true); };
  return <section inert={props.interactionSuspended} className="session-workspace" aria-label={`${words.level}工作区`}>
    <BarPortal slot={props.active === false ? null : props.barSlot}><header className="workbench-heading session-heading" inert={props.interactionSuspended}><div className="workbench-bar">
      <div className="workbench-title"><span>第 {page.number} 关</span><Icon name="chevronRight" size={14} /><h1>{props.level.title}</h1></div>
      {guided && guideView ? <div className="workbench-stage" title={`${guideView.name} · ${guideView.task.title}`}><span className="workbench-stage-bars" aria-hidden="true">{guided.tasks.map((task, index) => <i key={task.title} data-done={index < guideView.number} />)}</span><small>{guideView.name}</small></div>
        : <div className="workbench-stage" title={`第 ${round} / ${rounds} 轮 · ${copy.title}`}><span className="workbench-stage-bars" aria-hidden="true">{definition.rounds.map(item => <i key={item.round} data-done={item.round <= round} />)}</span><small>第 {round} / {rounds} 轮</small></div>}
      {<nav className="session-bar-tabs" aria-label={`${words.level}入口`} role="tablist">{tabButtons}</nav>}
      <p className="session-status" role="status" data-phase={state.phase}><strong>{statusLabel}</strong>{state.activeSession && <span> · 正在运行：{state.sessions.find(session => session.agentSessionId === state.activeSession)?.name ?? '一个会话'}</span>}<span> · {draftSaveFailed ? '方案没保存上' : saving ? '方案保存中' : '方案已保存'}</span>{dev && run && <small> · Run {run.connection.runId}</small>}</p>
      {state.activeSession && (tab !== 'sessions' || state.activeSession !== selectedId) && <button className="workbench-stop danger" aria-label="停止当前工作区任务" title="停止正在进行的运行" disabled={recovering || state.otherTab} onClick={() => action(() => controller.stop(), true)}><Icon name="stop" size={13} />停止</button>}
      <button className="icon-button" aria-label={sessionRefreshCopy.button} title={sessionRefreshCopy.buttonTitle} disabled={recovering || state.phase === 'loading'} onClick={recover}><Icon name="refresh" /></button>
      {wiringPage && <button className="icon-button" aria-label="运行设置" title="运行设置" onClick={() => setSettingsOpen(true)}><Icon name="sliders" /></button>}
      {props.tutorialEntry}
    </div></header></BarPortal>
    {props.sessionId && <SessionConnection services={services} sessionId={props.sessionId} active={props.active !== false} {...(props.bridge ? { bridge: props.bridge } : {})} draft={draft} disabled={locked} activationLocked={!state.canEdit} nodeId={modelNode} back={tab === 'sessions' ? '会话' : '接线'} words={words} onClose={() => setModelNode(null)} maxOutputTokens={definition.limits(budget, sessionBudgetPolicy(draft)).maxOutputTokens} connectionRef={modelConnections} onConnected={setConnected} persist={persistConnection} saveMetadata={saveConnectionMetadata} />}
    <OutputBudgetNotice pending={migrationBlocked && !migrationBusy} busy={migrationBusy} error={migrationError} retry={() => { setMigrationError(''); setDraftSaveFailed(false); retryMigration(value => value + 1); }} />
    {state.otherTab && <p className="notice" role="status">{words.otherTab}</p>}{visibleMessage && <div className="session-toast" role="status"><span key={visibleMessage} className="ui-toast" onAnimationEnd={() => setMessage('')}>{visibleMessage}</span></div>}
    {question && !askingHere && <div className="session-toast session-asking" role="status"><button type="button" className="ui-toast" onClick={() => { setTab('sessions'); if (state.activeSession && state.activeSession !== selectedId) action(() => controller.select(state.activeSession!), true); }}>她在等您决定</button></div>}
    {feedback && <SessionErrorNotice feedback={feedback} here={tab === 'sessions'} saveFailed={state.hasUnsavedResults} busy={working > 0} onAction={next => { if (next === 'retrySave') action(() => controller.retrySave(), true); else if (next === 'recover') action(() => controller.recover(), true); else if (next === 'rebind') action(async () => { await controller.prepareCredentialRebind(); setInspected(undefined); setTab('kernel'); }, true); else setTab('sessions'); }} />}
    {draftSaveFailed && <p role="alert">方案没保存上。<button disabled={!state.canEdit} onClick={() => save(() => {})}>重试保存</button></p>}{state.hasUnsavedResults && !feedback && <p role="alert">有运行结果还没保存，关掉页面可能会丢。<button onClick={() => action(() => controller.retrySave(), true)}>重试保存结果</button></p>}
    {observation?.connection === 'disconnected' && observation.trace.runId === run?.connection.runId && <p className="session-observation" role="status">读取运行状态失败了，已经保存的结果不受影响。<button onClick={() => setObservationRevision(value => value + 1)}>重新读取</button></p>}
    <div className={`session-body${onCanvas ? ' on-canvas' : tab === 'sessions' ? ' on-sessions' : ''}`}><main className="session-center">
    <div ref={content} className={`session-tab-content session-tab-${tab}`} {...(tab === 'sessions' ? { 'data-side': !!side.tab } : {})}>
    {tab === 'lesson' && <div className="session-course">
      <h3>第 {round} 轮 · {copy.title}</h3>
      <section aria-label="这一轮学什么"><h4>这一轮学什么</h4>{copy.concept?.map(line => <p key={line}>{line}</p>)}</section>
      <section aria-label="做完看什么"><h4>做完看什么</h4><p>{copy.observe}</p></section>
      {page.skills && round === page.skills.compareRound && <section aria-label="两个任务的对照"><h4>两个任务的对照</h4><SkillComparison columns={page.skills.compare.map(column => { const found = column.find(archives); return { title: column.title, summary: found ? summarizeSkillRun(found.archive, found.runId, found.output) : null }; })} /></section>}
      {page.memory && <page.memory.Compare round={round} archives={archives} sessionLabel={sessionLabel} />}
      {page.format && round >= page.format.fromRound && <details className="session-format-reference"><summary>{page.format.title}</summary>{page.format.summary.map(line => <p key={line}>{line}</p>)}{topics.map(topic => <details key={topic}><summary>发给模型的完整格式要求（{topicTitle(topic)}）</summary><RawText text={page.format!.detail(topic)} label={topicTitle(topic) + ' 格式原文'} /></details>)}</details>}
      <div className="actions"><button onClick={() => setTab('kernel')}>去接线</button><button onClick={() => setTab('sessions')}>去会话</button>{page.story && <button disabled={tutorialBlocked} onClick={() => setReplays(count => count + 1)}>重看开场</button>}{round < rounds && <button className="primary" disabled={locked || !topics.every(observed) || !compilation?.ok} onClick={() => { save(d => { d.solution = (demo?.active ? definition.reference : definition.advance)(exactSolution(d), round + 1); d.editorState.fieldValues.sessionRound = round + 1; }); setHint(0); setTab('kernel'); }}>进入第 {round + 1} 轮</button>}</div>
      {round < rounds && !(topics.every(observed) && compilation?.ok) && <p className="session-next-note">{words.nextRoundLocked}</p>}
      <details className="session-help" open={hint > 0} onToggle={event => setHint(event.currentTarget.open ? 1 : 0)}><summary>卡住了？看提示</summary><p>{copy.help}</p><ul>{page.generalHelp.map(line => <li key={line}>{line}</li>)}</ul>{dev && <details><summary>当前实际内核的完整接线参考（只读）</summary><pre>{JSON.stringify(definition.reference(exactSolution(draft), round), null, 2)}</pre></details>}</details>
    </div>}
    {onCanvas && wiringPage && (inspected ? <section className="session-inspected"><header style={{ paddingRight: railInset }}><strong>这是那次用的方案{dev && ` · ${inspected.runId}`}</strong><button disabled={locked} onClick={restoreInspected}>改回这个方案</button><button onClick={() => setInspected(undefined)}>回到现在的</button></header>
      <div><SessionWiringView documentKey={`inspected:${inspected.runId}`} level={page.number} solution={inspected.configuration.solution} wiring={wiringPage} positions={draft.editorState} definitions={definitions} inset={railInset} windowTokens={windowTokens} {...(inspected.runtime ? { runtime: inspected.runtime } : {})} {...(inspected.at ? { at: inspected.at } : {})} /></div></section>
      : <SessionWiring canvas={canvasRef} onModuleChange={setInside} spotlight={spotlight} moduleHint={moduleHint} documentKey={canvasKey} level={page.number} wiring={wiringPage} solution={exactSolution(draft)} fieldValues={values} view={canvasView!} definitions={definitions} shelfRound={shelfRound} note={shelfNote} fresh={waiting ? [] : guideTask?.opens ?? []}
        locked={!state.canEdit || tutorialBlocked} suspended={props.interactionSuspended ?? false} decoration={decoration} problems={faults} windowTokens={windowTokens} runtime={runtime} failure={failure ? `${failure.reason}${failure.next}` : null} flashKinds={intros.flash} onFlashed={intros.flashed}
        hint={lit ? gap?.next ?? null : throughHint} location={location} request={wiringRequest} onRequestDone={refused => { setWiringRequest(null); if (refused) setMessage('现在的接法差得太多，这一步没法替您接。请照提示自己接。'); }} inset={railInset} {...(dev ? { toolbarEnd: <button type="button" onClick={() => setCodeOpen(true)}>代码</button> } : {})} onConfigureModel={setModelNode}
        onConfigure={(nodeId, config) => save(d => { const node = exactSolution(d).agents[0]!.flow.nodes.find(item => item.id === nodeId); if (node) node.config = config; })}
        onConfigureSolution={change => save(d => { d.solution = change(exactSolution(d)); })}
        onOpenPage={kind => { const to = CARD_PAGES[kind]; if (!to || !tabs.includes(to)) return false; setTab(to); return true; }}
        onChange={({ command, scope: allowed, editorState }) => { owedView.current = command ? null : editorState; canvasView!.change(editorState, !!command); if (command && allowed) save(d => { d.solution = applySessionEditorCommand(exactSolution(d), allowed, command, !controller.getSnapshot().canEdit); d.editorState.fieldValues[SESSION_CANVAS_FIELD] = JSON.parse(JSON.stringify(editorState)); }); }} />)}
    {tab === 'kernel' && !wiringPage && <div>{lesson && anniversaryHost && <lesson.Kernel host={anniversaryHost} />}{inspected && <section className="session-detail"><h3>这次运行用的方案{dev && ` · ${inspected.runId}`}</h3><button disabled={locked} onClick={restoreInspected}>改回这次运行用的方案</button><button onClick={() => setInspected(undefined)}>回到现在的方案</button><SessionKernelEditor solution={inspected.configuration.solution} definitions={definitions} scope={definition.scope(inspected.configuration.solution, round)} round={round} diagnostics={[]} readOnly onCommand={() => {}} {...(location ? { location } : {})} {...(() => { const projection = renderCode(inspected.configuration.program, registry); return projection.ok ? { projection: projection.value } : {}; })()} /></section>}<div hidden={!!inspected}>{locked && <p className="session-readonly">正在运行或保存，方案暂时不能改。</p>}<p className="session-identity">{page.inherited}{dev && ` 来源：${draft.baseSnapshotId}`}</p>{wholeScope.focusNodeIds && <label className="session-focus"><input type="checkbox" checked={showAll} onChange={event => setShowAll(event.target.checked)} />显示全部组件（现在只显示和这一关有关的 {wholeScope.focusNodeIds.length} 个）</label>}<SessionKernelEditor decorationVisible={decoration} interactionSuspended={props.interactionSuspended ?? false} solution={draft.solution} definitions={definitions} scope={viewScope} round={round} hint={copy.wiring ?? []} flashKinds={intros.flash} reveal={reveal} onFlashed={intros.flashed} intro={intros} diagnostics={checked?.diagnostics ?? compilation?.diagnostics ?? []} readOnly={locked} active={!state.canEdit} {...(observation && observation.trace.runId === run?.connection.runId && selectedId === run.connection.agentSessionId && state.configuration && JSON.stringify(state.configuration.solution) === JSON.stringify(exactSolution(draft)) && state.configuration.maxModelCalls === budget ? { observation: { runId: observation.trace.runId, scope: { workspaceId: state.workspaceId, documentId: props.level.id, sessionId: selectedId, methodId: run.connection.configurationFingerprint }, source: observation.source ?? 'live', ...(observation.report ? { status: observation.report.status, diagnostics: observation.report.diagnostics } : {}), connection: observation.connection === 'stopping' ? 'disconnected' : observation.connection ?? 'connected', gaps: observation.trace.gaps, events: observation.trace.events.flatMap(event => { const result = RunEventSchema.safeParse(event); return result.success ? [result.data] : []; }), calls: observation.report?.calls ?? [], ...(run ? { state: run } : {}) } } : {})} {...(location ? { location } : {})} onLocate={setLocation} editorState={wiring.success ? wiring.data : createLoopEditorState()} onEditorStateChange={value => { if (!locked) save(d => { d.editorState.fieldValues.sessionWiring = loopEditorJson(value); }); }} onCommand={command => save(d => { d.solution = applySessionEditorCommand(d.solution, { ...scope, definitions }, command, !controller.getSnapshot().canEdit); })} {...(compilation?.ok ? { projection: { code: compilation.code, sourceMap: compilation.sourceMap } } : {})} expandComposite={expandComposite} onConfigureModel={setModelNode} renderSettings={({ readOnly }) => <>{page.project?.Settings && <page.project.Settings round={round} solution={exactSolution(draft)} disabled={readOnly} onChange={change => save(d => { d.solution = change(exactSolution(d)); })} />}{page.context && compactionOptions(draft.solution) && <CompactionSettingsForm key={JSON.stringify([compactionOptions(draft.solution), checkNode?.config])} options={compactionOptions(draft.solution)!} threshold={checkNode ? Number(checkNode.config.thresholdPercent) : null} disabled={readOnly} onSave={(options, percent) => save(d => { d.solution = withCompactionOptions(d.solution, options); if (percent !== null) for (const node of d.solution.agents[0]!.flow.nodes) if (node.kind === 'context.check') node.config = { thresholdPercent: percent }; })} />}<fieldset disabled={readOnly}><p>要换模型连接，双击 LLM Call，或点上面的“连接模型”按钮。</p><div className="session-setting-row"><label className="field">每次运行最多调用模型<select aria-label="每次运行最多调用模型" value={budget} onChange={event => { const value = Number(event.target.value); save(d => { d.editorState.fieldValues.sessionBudget = value; }); }}>{Array.from({ length: definition.modelCalls.maximum - definition.modelCalls.minimum + 1 }, (_, i) => i + definition.modelCalls.minimum).map(value => <option key={value} value={value}>{value} 次</option>)}</select></label><HelpTip topic="sessionModelCalls" /></div><p>{words.redoAfterChange}</p></fieldset>{dev && <details><summary>实际绑定与完整参数</summary><pre>{JSON.stringify(draft.solution.bindings, null, 2)}</pre></details>}</>} /><div className="actions"><button disabled={locked || !configurationUndo.current} onClick={() => action(async () => {
      const previous = configurationUndo.current, current = draftRef.current; if (!previous) return;
      if (await persistConnection(current, { ...previous, ...(current.outputBudgetMigration ? { outputBudgetMigration: current.outputBudgetMigration } : {}), revision: current.revision, updatedAt: current.updatedAt }, () => !tutorialBlockedRef.current, false)) { configurationUndo.current = null; setMessage('已撤销上次的修改，原来的设置都恢复了。'); }
    })}>撤销上次组件配置</button><button disabled={locked} onClick={() => action(check)}>检查方案</button><button onClick={() => setTab('sessions')}>去会话</button></div></div></div>}
    {tab === 'skills' && page.skills && <SkillPanel key={skillKey} store={skillStoreFor(services)} workspaceId={state.workspaceId} examples={page.skills.examples} archive={selected ?? null} locked={locked} onChange={list => setSkillCount(list.length)} />}
    {tab === 'memory' && page.memory && <MemoryPanel key={`${locked}-${archives.reduce((sum, archive) => sum + archive.reports.length, 0)}`} store={memoryStoreFor(services)} workspaceId={state.workspaceId} locked={locked} sessionLabel={sessionLabel} onOpenSession={sessionId => action(async () => { await controller.select(sessionId); setTab('sessions'); }, true)} onChange={book => setNotes(book.entries)} />}
    {tab === 'project' && lesson && anniversaryHost && <lesson.Project host={anniversaryHost} refreshKey={`${projectKey}-${reportCount}`} />}
    {tab === 'project' && page.project && !lesson && <ProjectPanel store={projectStoreFor(services)} workspaceId={state.workspaceId} locked={locked} draft={projectDraft} runTests={projectTestsFor(services)} refreshKey={`${projectKey}-${reportCount}`} openChanges={openChanges} {...copies ? { copies } : {}} onView={setProjectView} onChange={project => setProjectNow(previous => ({ state: project, snapshots: previous?.snapshots ?? [] }))} />}
    {tab === 'permissions' && page.project && <PermissionsPanel placement={permissionPlacement(exactSolution(draft))} files={previewable} /* 边打字边存，存的时候不锁：锁一下光标就没了 */ locked={!state.canEdit || tutorialBlocked || migrationBusy || !!boardNow?.busy} onChange={settings => save(d => { d.solution = withPermissionSettings(exactSolution(d), settings); })} onPreview={(tool, path) => tryOut(previewKey(tool, path))} />}
    {tab === 'helpers' && page.helpers && (() => { const gate = permissionPlacement(exactSolution(draft)); return <HelpersPanel placement={rosterPlacement(exactSolution(draft))} her={gate.wired && !gate.invalid ? gate.settings : null} files={previewable} examples={page.helpers.examples[(guideProgress?.task ?? 1) - 1] ?? page.helpers.examples.at(-1) ?? []} {...page.helpers.sample ? { sample: page.helpers.sample } : {}} locked={locked} onChange={roster => save(d => { d.solution = withRosterSettings(exactSolution(d), roster); })} onPreview={shown => { tryOut(previewKey(shown.tool, shown.path, { name: shown.card.name, ...shown.unattended ? { unattended: true } : {} })); }} {...lesson ? { unattendedSwitch: true, below: anniversaryHost ? <lesson.Helpers host={anniversaryHost} /> : null } : {}} />; })()}
    {tab === 'questions' && lesson && anniversaryHost && <lesson.Questions host={anniversaryHost} />}
    {tab === 'sessions' && sessionsPage()}
    {tab === 'delivery' && lesson && anniversaryHost && <lesson.Delivery host={anniversaryHost} />}
    {tab === 'graduation' && lesson && anniversaryHost && (graduated ? <lesson.Graduation host={anniversaryHost} levelId={props.level.id} course={props.course} connection={cardConnection} onFreeRun={() => setTab('free')} onLevels={props.onNavigation} /> : <p className="trial-note">交付通过、结束这一关以后，这里是毕业页。</p>)}
    {tab === 'free' && lesson && anniversaryHost && (graduated ? <lesson.FreeRun host={anniversaryHost} /> : <p className="trial-note">毕业以后才能自由试运行。</p>)}
    {tab === 'delivery' && !lesson && <div className="session-work"><h3>作品与评测</h3><p>{words.worksIntro}</p><button className="primary" disabled={!state.canDeliver || round !== rounds || saving} onClick={() => action(async () => { await check(); setDialog('deliver'); })}>选择作品并评测</button>{round !== rounds && <small>{words.worksLocked}</small>}{displayed && <section aria-label="作品评测结果"><h3>{displayed.report.status === 'passed' ? words.passed : displayed.report.status === 'incomplete' ? '作品不全，还评不了' : '还没通过'}</h3>{dev && <p>版本 {displayed.snapshot.submissionId} · 指纹 {displayed.snapshot.configurationFingerprint}</p>}{displayed.report.works.map(work => <div key={work.topic}><strong>{topicTitle(work.topic)}：{reportStatus[work.status] ?? work.status}</strong>{work.diagnostics.map((d, i) => <p key={i}>{dev && `${d.code}：`}{/[一-鿿]/.test(d.message) ? d.message : '这份作品有问题。打开“显示开发信息”可以看到原始说明。'}</p>)}{work.status !== 'passed' && <button onClick={() => action(async () => { await controller.select(work.agentSessionId); setTab('sessions'); })}>去这个会话修改</button>}</div>)}{displayed.report.status !== 'passed' && <p>{words.repair}</p>}{dev && <LazyDetails title="不可变交付快照与来源">{() => <JsonInspector value={displayed} label="不可变交付快照原始 JSON" />}</LazyDetails>}{displayed.evaluationReport?.conclusion === 'passed' && <><CompletionReward fresh={!!submission} identity={displayed.snapshot.submissionId} finalLevel={props.finalLevel ?? true} rewards={[...page.rewards]} onContinue={() => setTab('kernel')} onLog={() => setTab('sessions')} onNavigation={props.onNavigation} onAnimationEnd={() => {}} {...props.onNext && (taskDone || !guided) ? { onNext: props.onNext, nextTitle: words.nextLevel } : {}} />{wiringPage ? <LazyDetails title="查看您通过的方案">{() => <><div className="session-passed-canvas"><SessionWiringView level={page.number} windowTokens={windowTokens} documentKey={`passed:${displayed.snapshot.submissionId}`} solution={displayed.snapshot.solution} wiring={wiringPage} positions={draft.editorState} definitions={definitions} /></div><p>{(props.finalLevel ?? true) && '后面的关卡还没开放。'}{words.kept}</p></>}</LazyDetails> : <details><summary>查看您通过的方案</summary><SessionKernelEditor solution={definition.reward(displayed.snapshot.solution)} definitions={definitions} scope={definition.scope(definition.reward(displayed.snapshot.solution), rounds)} round={rounds} diagnostics={[]} readOnly onCommand={() => {}} expandComposite={expandComposite} /><p>{(props.finalLevel ?? true) && '后面的关卡还没开放。'}{words.kept}</p></details>}<button onClick={() => action(async () => { const result = await services.store.applyCompletion(displayed.evaluationReport!, props.level.rewards); if (!result.ok) throw new Error('通关记录还是没保存上，请再试一次。'); props.onCompletion(); setMessage('通关记录已保存。'); })}>重新保存通关记录</button></>}</section>}{artifacts.map(value => <div id={'artifact-' + value.runId} key={value.runId}><page.works.View value={value} preferred={value.role === definition.delivery.runs.at(-1)!.role && chosen(value.session.topic, value.role)?.runId === value.runId} /></div>)}{state.submissions.length > 0 && <details><summary>以前的评测记录</summary>{state.submissions.map(item => <button key={item.snapshot.submissionId} onClick={() => setSubmission(item)}>{reportStatus[item.report.status] ?? item.report.status} · {new Date(item.snapshot.createdAt).toLocaleString()}</button>)}</details>}</div>}
    </div></main>{guided && guideView ? <SessionGuideRail level={guided} view={guideView} model={modelName} reaction={page.story ? page.story.reaction(storySituation) : null} lookup={lookup} page={tab === 'lesson' || tab === 'free' ? 'sessions' : tab === 'graduation' ? 'delivery' : tab} blocked={guideBlocked} busy={locked} help={stepHelp} go={value => { setInspected(undefined); setTab(value); }} {...page.pageNames ? { pageNames: page.pageNames } : {}} skip={guideSkip} skipIntro={guideSkipIntro} compare={openCompare} {...views ? { views, openView } : {}} finish={guideFinish} next={() => enterNext()} onward={tab === 'graduation' && !props.onNext ? null : onward} {...(taskDone && guideView.task.stamp ? { reopenDone: () => setDoneOpen(doneNumber) } : {})} replayOpening={() => setReplays(count => count + 1)} {...(wiringPage ? { stuck, onHidden: setRailHidden } : {})} /> : <SideColumn story={page.story && <EmployeeCard model={modelName} reaction={page.story.reaction(storySituation)} />}><SessionTaskCard state={state} page={page} words={words} round={round} text={text} next={nextStep} progress={progress} onInput={() => setTab('sessions')} {...(props.onTutorial && taskTopic ? { onTutorial: () => props.onTutorial?.(taskTopic) } : {})} /></SideColumn>}</div>
    {comparing && guideView?.task.compare && guideNow && <SessionCompareDialog compare={guideView.task.compare} now={guideNow} chat={page.chat} close={() => { setComparing(false); look('compare'); }} {...page.project ? { Extra: page.project.CompareExtra } : {}} {...guideView.task.compare.beforeView && page.views?.[guideView.task.compare.beforeView] ? { Before: page.views[guideView.task.compare.beforeView]!.View } : {}} />}
    {shownView && guideNow && <SessionDialog title={shownView.title} close={() => { setViewing(null); if (viewing) look(viewing); }}><shownView.View now={guideNow} /></SessionDialog>}
    {asked && selected && <RequestsDialog archive={selected} runId={asked} rules={chatRules} chat={page.chat} {...(!page.side ? { parts: (callId: string) => <ContextView calls={contextCalls} at={callId} /> } : {})} close={() => { setAsked(null); look('requests'); }} />}
    {trying && selected && contextState && page.context && <TrialsDialog archive={selected} status={contextState} attempt={state.compaction} lesson={page.context} disabled={tutorialBlocked || working > 0 || saving || !state.canStart} columns={columns} onChange={(index, value) => setTrialEdits(previous => ({ ...previous, [trialScope]: { ...previous[trialScope], [index]: value } }))} onTry={index => compaction.trial(index, columns[index]!.value)} onChoose={compaction.choose} close={() => setTrying(false)} />}
    {bubble && <LookBubble key={guideStep!.id} bubble={bubble} ready={!bubble.needs || (bubble.needs === 'turned' ? turnedAt === guideStep!.id : triedBoth)} read={() => look(guideStep!.look!)} />}
    {scenes.dialog}
    {intros.dialog}
    {moduleIntros.dialog}
    {doneDialog}
    {restoreAsk && <SessionDialog title="先恢复底稿吗？" close={() => setRestoreAsk(null)}><p>程序和这个任务的底稿（{PROJECT_DRAFT_NAMES[projectDraft]}）不一样。这个任务要从底稿开始跑，才算数。</p><div className="actions"><button className="primary" disabled={tutorialBlocked || working > 0 || !state.canStart} onClick={() => { const { inputId } = restoreAsk; setRestoreAsk(null); action(async () => { await restoreProject(); await start(inputId, true); }); }}>恢复底稿再跑</button><button disabled={tutorialBlocked || working > 0 || !state.canStart} onClick={() => { const { inputId } = restoreAsk; setRestoreAsk(null); action(() => start(inputId, true)); }}>照现在的样子跑</button><button onClick={() => setRestoreAsk(null)}>取消</button></div></SessionDialog>}
    {settingsOpen && <SessionDialog title="运行设置" close={() => setSettingsOpen(false)}><RunSettings limits={definition.limits(budget, sessionBudgetPolicy(draft))} maxModelCalls={budget} callRange={definition.modelCalls} locked={locked} models={draft.solution.agents[0]!.flow.nodes.filter(node => node.kind === 'llm.call').map(node => ({ id: node.id, name: modelTitle(node.id), ready: connected }))} openModel={id => { setSettingsOpen(false); setModelNode(id); }}
      outputErrors={[]} outputLimit={0} connectionMessage="" connectionsReady retryConnections={() => {}} changeModelCalls={value => save(d => { d.editorState.fieldValues.sessionBudget = value; })} note={topics.length > 1 ? '改了它，两份卷子要重做。' : '改了它，作品要重做。'} /></SessionDialog>}
    {codeOpen && <SessionDialog title="代码" close={() => setCodeOpen(false)}>{compilation?.ok ? <pre>{compilation.code}</pre> : <><p>现在的接线还编译不过。</p><JsonInspector value={JSON.parse(JSON.stringify(compilation?.diagnostics ?? []))} label="检查结果" /></>}<details><summary>实际绑定与完整参数</summary><pre>{JSON.stringify(draft.solution.bindings, null, 2)}</pre></details></SessionDialog>}
    {dialog && <SessionDialog title={{ create: '新建会话', rename: '会话改名', delete: '删除会话', deliver: '选择作品并评测' }[dialog]} close={() => setDialog(null)}>{(dialog === 'create' || dialog === 'rename') && <><label className="field">会话名称<input autoFocus value={name} onChange={event => setName(event.target.value)} /></label>{dialog === 'create' && topics.length > 1 && <label className="field">主题<select value={topic} onChange={event => setTopic(event.target.value)}>{topics.map(topic => <option key={topic} value={topic}>{topicTitle(topic)}</option>)}</select></label>}<button disabled={tutorialBlocked || !name.trim()} onClick={() => action(async () => { if (dialog === 'create') await controller.create(name.trim(), topic); else await controller.rename(selectedId, name.trim()); setDialog(null); })}>确定</button></>}{dialog === 'delete' && <><p>会删掉“{selected?.session.name}”的对话、还没处理的输入和作品。已经通关的记录会保留。</p><button className="danger" onClick={() => action(async () => { await controller.delete(selectedId, true); setDialog(null); })}>删除</button></>}{dialog === 'deliver' && <><p>{words.choose}</p>{dev && <p>共同配置指纹：{configuration?.configurationFingerprint}</p>}{topics.map(topic => <section key={topic}><h3>{topicTitle(topic)}</h3>{definition.delivery.runs.map(({ role, title }) => <label className="field" key={role}>{title}<select value={chosen(topic, role)?.runId ?? ''} onChange={event => setChoices(previous => ({ ...previous, [topic + role]: event.target.value }))}><option value="">请选择</option>{candidates.filter(value => value.session.topic === topic && value.role === role).map(value => <option key={value.runId} value={value.runId}>{outputVersionLabel(value)}{dev ? ` · ${value.runId}` : ''}{fits(value, configuration ?? null) ? '' : '（旧方案做的，不能用）'}</option>)}</select>{dev && <small>Run {chosen(topic, role)?.runId}</small>}</label>)}{definition.delivery.runs.slice(-1).map(({ role, title }) => chosen(topic, role) && <LazyDetails key={role} title={`预览${title}`}>{() => <page.works.View value={chosen(topic, role)!} preferred />}</LazyDetails>)}</section>)}<button disabled={tutorialBlocked || working > 0 || !state.canDeliver} onClick={() => action(deliver)}>开始评测</button>{working > 0 && <p role="status">正在评测，不会再调用模型。</p>}</>}</SessionDialog>}
  </section>;
}
