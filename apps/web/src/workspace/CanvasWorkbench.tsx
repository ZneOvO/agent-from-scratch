import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { DialogHeader } from '../ui/DialogHeader';
import { Icon } from '../ui/Icon';
import { useShowDevInfo } from '../ui/dev-info';
import { useExit } from '../ui/motion';
import { RunSettings } from './RunSettings';
import { LetterEditor } from './LetterEditor';
import { useRailInset } from '../levels/guide/rail-inset';
import { diagnosticText, leftoverWireHint, MessageList, nodeName, PassageToFind } from './component-details/learner-views';
import { HelpTip } from '../ui/HelpTip';
import { BarPortal } from '../ui/BarPortal';
import { ToolDeclarationSchema, VERSIONS, CANVAS_LEGACY_BUDGET, NEW_MODEL_OUTPUT_TOKENS } from '@agent-learning/contracts';
import type { ApiClient, Diagnostic, ExecutionEvidence, JsonObject } from '@agent-learning/contracts';
import type { CanvasTarget, Message, ModuleKind } from '@agent-learning/contracts';
import { CANVAS_TASKSET_VERSION, COMPOSE_LETTERS, CONNECT_LETTERS, SESSION_LEVELS, STATION_CABINET, TOOL_LETTERS, canvasBudgetLimits, canvasPolicyForLimits } from '../../../../packages/levels/src';
import { dropStaleControl, dropStaleRequestCap, teachingQuantityDiagnostics } from '../../../../packages/capabilities/src';
import { READ_WEBPAGE_DECLARATION } from '../../../../packages/integrations/src';
import { unsetConnection } from '../credentials/connection-controller';
import type { CanvasConnectionController, ConnectionSnapshot } from '../credentials/connection-controller';
import { adoptConnection, chosenSelection, connectionFor, selectionFor, newBindingId, retainConnectionHistory, metadataForMethod } from '../credentials/connection-metadata';
import { useDocumentConnections } from '../credentials/use-document-connections';
import type { DocumentConnections } from '../credentials/use-document-connections';
import type { ConnectionCommitReceipt } from '../components/CanvasCredentialPanel';
export { connectionFor } from '../credentials/connection-metadata';
import type { PageBridge } from './page-bridge';
import { CanvasSurroundings, TeachingCanvas, defaultConfig } from '../editor/sharedcanvas';
import { removeElements } from '../editor/sharedcanvas/state';
import { removeFromCanvas } from '../editor/sharedcanvas/module-edit';
import { ModulePortFaults } from '../editor/sharedcanvas/ModuleViews';
import { dropOldGroups, gatherModules } from '../editor/modules';
import type { CanvasDocument, CanvasLocation, CanvasSpot, CanvasTransactionHandle, ComponentDetailsTab } from '../editor/sharedcanvas';
import { ApiFailure } from '../api/client';
import { canvasApi, canvasRequest } from './canvas-api';
import type { CanvasCatalog, CanvasCompilation, CanvasCompileRequest, CanvasEvaluationResponse, CanvasProgress, CanvasRunView } from './canvas-api';
import { CanvasWorkspaceStore, newCanvasLearningDraft, restartedCanvasDraft } from './canvas-store';
import type { CanvasLearningDraft } from './canvas-store';
import { budgetChecked, budgetChoice, planBudgetMigration, retainBudgetMigration, undoBudgetMigration } from './output-budget-migration';
import { OutputBudgetNotice } from './OutputBudgetNotice';
import { canvasOutputTokenLimit, invalidOutputTokenNodes } from './CanvasOutputTokenSettings';
import { ComponentDetails, RunDetailReader, applyConfigurationCommit, configurationCommitIsSemantic, attemptScope, scopeKey, buildRunDetailModel } from './component-details';
import type { ComponentIssue, DetailScope, DetailReadState, ConfigurationCommitRequest, SharedSettingsSection } from './component-details';
import { scopedRecord, currentAttempt, evaluationBarrier, historicalEvaluationBarrier } from './attempt-state';
import { sameRunSnapshot, targetChanged } from './component-details/run-detail-model';
import type { AttemptSelection } from './attempt-state';
import './canvas-workbench.css';
import { EvaluationFeedback } from './EvaluationFeedback';
import { matchesEvaluation, savedJudgmentLabel } from './evaluation-feedback';
import type { CurrentFeedback } from './evaluation-feedback';
import { TaskReader } from './TaskReader';
import { CanvasReset, ResultRail, RunResults } from './ResultRail';
import { canvasTaskPresentation, visibleRunNotice, canvasRunFeedback } from './current-task';
import { CanvasRuntimeObserver } from './canvas-runtime-observer';
import type { RuntimeProjection } from './runtime-projection';
import { useRuntimeDecoration } from '../editor/use-runtime-decoration';
import { EmployeeCard, useArrival, useEmployee, useLevelScenes } from '../story';
import { CANVAS_SCENES, canvasReaction } from './canvas-story';
import { useDemo } from '../demo/entry';
import type { DemoOpening } from '../demo/entry';
import { alignTaskPosition, guidedLevel, historyThrough, practiceHistory, savedAnswers, skipsCheck, taskTarget, withAnswer } from '../levels/canvas';
import { guideProgress, introsDue, onwardLabel, portLevel, stepWire, taskName, taskPosition, withGuide } from '../levels/canvas/guide';
import { MODULE_PORT, placeProblems, portFaults, strayModuleWires } from '../levels/canvas/module-problems';
import { ModuleTrouble } from '../levels/canvas/ModuleTrouble';
import { layerCall, stepSpot } from '../levels/canvas/spotlight';
import { useGreeting } from '../levels/canvas/use-greeting';
import type { GuideAction, GuideProgress } from '../levels/canvas/guide';
import { referencePassage, secondRequestPassage } from '../levels/canvas/level-04-notes';
import { GuestLetterText } from '../levels/canvas/GuestLetterText';
import { GuideRail, StepNote } from '../levels/canvas/GuideRail';
import { letterOutcome, LetterReply, LetterResults } from '../levels/canvas/LetterResults';
import { useCanvasGuide } from '../levels/canvas/use-canvas-guide';
import { coachSeen } from '../ui/coach-tour';
import { runTrouble } from '../levels/canvas/trouble';
import { useStepHelp } from '../levels/canvas/use-step-help';
import { useStepPopups, useWritten } from '../levels/canvas/use-step-popups';
import { outputText, readTrials, trialRun, withTrial } from '../levels/guide/trials';
import { teachingIntroPorts, useComponentIntros } from '../levels/guide/ComponentIntro';
import { useModuleIntros } from '../levels/guide/ModuleIntro';
import { collectHint, collectSpots, moduleHelp } from '../levels/guide/module-steps';
import { useModuleMarks } from '../levels/guide/use-module-marks';
import { moduleOfCard, modulePorts } from '../../../../packages/levels/src/modules';
import { moduleHolding } from '../../../../packages/levels/src/module-wires';
import { AgentProgress } from '../levels/guide/AgentMap';
import { ToolTour } from '../levels/canvas/ToolTour';
import { TaskDoneDialog } from '../levels/guide/TaskDone';
import { undoCarry } from '../demo/carry';
import { serviceNameAt } from '../components/CanvasCredentialPanel';

const ids = ['connect-model', 'compose-messages', 'call-tools', 'build-loop'];
/** 这一关做完去哪一关：画布关挨着往后，第四关后面是接着它做的那个会话关。 */
const levelAfter = (levelId: string) => ids[ids.indexOf(levelId) + 1] ?? SESSION_LEVELS.find(item => item.inherits.levelId === levelId)?.level.id;
const titles = ['连接模型', '组装消息', '调用工具', '搭建循环'];
const goals = ['把您的问题交给模型，再把回答拿回来。', '把系统提示、之前的对话和这次的问题一起交给模型，四轮对话后得到一份寄信登记单。', '让模型提出“读网页”的请求，由程序真正去读，再把读到的内容显示出来。', '让模型自己决定还要不要读网页，读完接着问，直到任务完成。'];
const initialInput = (id: string) => id === 'compose-messages' ? COMPOSE_LETTERS.badge.text : id === 'call-tools' ? TOOL_LETTERS.mailing.text : CONNECT_LETTERS.first.text;
/** 演示里“帮我做这一步”填的工具定义，和演示的参考方案是同一份。 */
const REFERENCE_TOOL = { description: READ_WEBPAGE_DECLARATION.function.description, url: String((READ_WEBPAGE_DECLARATION.function.parameters.properties as { url: { description: string } }).url.description) };
const safeError = (error: unknown) => error instanceof ApiFailure ? error.message : '没有保存成功，请再试一次。';
/** 引导上方多了员工卡以后，画布自动摆放时要让开的高度：员工卡 80，间距 8，引导一行 50，上下各留一点。 */
const STORY_GUIDE_INSET = 172;
const active = (run: CanvasRunView | null) => run?.status === 'running' || run?.status === 'queued';
/** 右边浮在画布上的那一栏盖住多宽。和 levels/canvas/guide.css 里 .workbench-body > .guide-rail 的宽度是同一个算法，改一处要改另一处。 */
function toolParts(draft: CanvasLearningDraft) {
  const schema = { type: 'object' as const, properties: { url: { type: draft.tool.parameterType, description: draft.tool.parameterDescription } }, required: draft.tool.required ? ['url'] : [], additionalProperties: false };
  return { schema, declaration: { type: 'function', function: { name: 'read_webpage', description: draft.tool.description, parameters: schema } } };
}
function restoredTool(document: CanvasDocument, fallback: CanvasLearningDraft['tool']): CanvasLearningDraft['tool'] {
  const values = document.graph.nodes.find(n => n.kind === 'tools.define')?.config.tools;
  const declaration = ToolDeclarationSchema.safeParse(Array.isArray(values) ? values[0] : undefined);
  if (!declaration.success) {
    // A shared declaration can be an incomplete draft. Read its current fields too:
    // undo owns the graph, so the old form metadata must not override the restored node.
    const raw = Array.isArray(values) ? values[0] : undefined;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
    const f = raw.function;
    if (!f || typeof f !== 'object' || Array.isArray(f)) return fallback;
    const parameters = f.parameters;
    const properties = parameters && typeof parameters === 'object' && !Array.isArray(parameters) ? parameters.properties : null;
    const url = properties && typeof properties === 'object' && !Array.isArray(properties) ? properties.url : null;
    return { description: typeof f.description === 'string' ? f.description : '', parameterType: url && typeof url === 'object' && !Array.isArray(url) && url.type === 'number' ? 'number' : 'string', required: Boolean(parameters && typeof parameters === 'object' && !Array.isArray(parameters) && Array.isArray(parameters.required) && parameters.required.includes('url')), parameterDescription: url && typeof url === 'object' && !Array.isArray(url) && typeof url.description === 'string' ? url.description : '', confirmed: false };
  }
  const f = declaration.data.function, url = f.parameters.properties?.url;
  return { description: f.description, parameterType: url?.type === 'number' ? 'number' : 'string', required: f.parameters.required?.includes('url') ?? false, parameterDescription: url?.description ?? '', confirmed: true };
}
/** n07 can supply teaching semantics without replacing the shared canvas, persistence or scoring. */
export interface CanvasTeachingContext {
  draft: CanvasLearningDraft; run: CanvasRunView | null; evidence: ExecutionEvidence | null; locked: boolean;
  update(change: Partial<CanvasLearningDraft>): void;
}
export interface CanvasTeachingPlugin {
  initialInput: string;
  target(context: Pick<CanvasTeachingContext, 'draft'>): CanvasTarget;
  hint(context: CanvasTeachingContext): string;
  render(context: CanvasTeachingContext): ReactNode;
  canRun?(context: CanvasTeachingContext): string | undefined;
  unlockedKinds?(context: CanvasTeachingContext): readonly string[];
}
export interface CanvasWorkbenchProps {
  api: ApiClient; sessionId: string; levelId: string; bridge?: PageBridge;
  /** Where the app shell wants this level's bar controls. Without it they render inside the workbench. */
  barSlot?: HTMLElement | null;
  store: CanvasWorkspaceStore; tutorialEntry?: ReactNode; tutorialBlocked?: boolean; externalLocked?: boolean; interactionSuspended?: boolean; onTutorial?(topicId?: string): void; onTutorialTransaction?(pending: boolean): void; plugin?: CanvasTeachingPlugin;
  /** 第 1–4 关里哪几关能进，哪几关通关了。 */
  onAvailable(levels: string[], passed: string[]): void; onLocked(locked: boolean): void; onNext(levelId: string): void;
}
export function CanvasWorkbench(props: CanvasWorkbenchProps) {
  // 演示里打开一关时用哪张画布，由演示那边定；工牌上要写员工现在的名字。
  const opening = useRef<{ choose: DemoOpening | undefined; staff: string }>(undefined); opening.current = { choose: useDemo()?.opening, staff: useEmployee(false).name };
  const [draft, setDraft] = useState<CanvasLearningDraft>();
  const [draftLevel, setDraftLevel] = useState('');
  const ref = useRef<CanvasLearningDraft | undefined>(undefined);
  const [workspaceId, setWorkspaceId] = useState('');
  const workspaceRef = useRef('');
  const [catalog, setCatalog] = useState<CanvasCatalog>();
  const [origin, setOrigin] = useState<'real' | 'test'>('real');
  const [reader] = useState(() => new RunDetailReader());
  const read = useSyncExternalStore(reader.subscribe, reader.getSnapshot);
  const [runtimeObserver] = useState(() => new CanvasRuntimeObserver());
  const [observationRevision, setObservationRevision] = useState(0);
  const runtime = useSyncExternalStore(runtimeObserver.subscribe, runtimeObserver.getSnapshot);
  const [selection, setSelection] = useState<AttemptSelection | null>(null);
  const [inspection, setInspection] = useState<{nodeId: string; tab: ComponentDetailsTab; old: boolean} | null>(null);
  const canvasTransaction = useRef<CanvasTransactionHandle>(null);
  const scopeRef = useRef('');
  const [pendingRunId, setPendingRunId] = useState<string | null>(null);
  // Scope is computed without Run data: changing a method cannot select an earlier success.
  const target: CanvasTarget | undefined = draft && draftLevel === props.levelId ? (draft.caseId ? { kind: 'case', taskSetVersion: CANVAS_TASKSET_VERSION, caseId: draft.caseId } : props.plugin ? props.plugin.target({ draft }) : { kind: 'teaching', round: draft.round, currentInput: draft.currentInput, history: practiceHistory(props.levelId, draft) }) : undefined;
  const scope: DetailScope | null = target && workspaceId ? { canvasVersion: '2.0.0', workspaceId, origin, levelId: props.levelId, scope: attemptScope(target) } : null;
  const key = scope ? scopeKey(scope) : '';
  scopeRef.current = key;
  const run = currentAttempt(scope, read, selection);
  const evidence = run && read.evidence?.runId === run.runId ? read.evidence : null;
  const [compilation, setCompilation] = useState<CanvasCompilation>();
  const [progress, setProgress] = useState<CanvasProgress>();
  const [historicalCompletion, setHistoricalCompletion] = useState<'real' | 'test' | null>(null);
  const [diagnostics, setDiagnostics] = useState<Diagnostic[]>([]);
  const [notice, setNotice] = useState('正在恢复画布…');
  const [saving, setSaving] = useState('已保存');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [feedback, setFeedback] = useState<CurrentFeedback | null>(null);
  const [location, setLocation] = useState<CanvasLocation>();
  const [generation, setGeneration] = useState(0);
  /** 换了一份方案，画布从头开始。上次叫它停在哪张卡，跟着忘掉：不然画布一重开，又跳进那张卡在的模块里。 */
  const renew = () => { setLocation(undefined); setGeneration(n => n + 1); };
  const revision = useRef(0);
  const saveVersion = useRef(0);
  const latestDocuments = useRef(new Map<string, CanvasLearningDraft>());
  const levelRef = useRef(props.levelId);
  const evaluationButton = useRef<HTMLButtonElement>(null);
  const suspended = useRef(Boolean(props.interactionSuspended)); suspended.current = Boolean(props.interactionSuspended);
  const [connectionSaving, setConnectionSaving] = useState(false);
  const connectionSavingRef = useRef(false);
  const migrationSavingRef = useRef(false);
  const [migrationSaving, setMigrationSaving] = useState(false), [migrationError, setMigrationError] = useState('');
  const [migrationAttempt, retryMigration] = useState(0);
  const commitLock = useRef(false); commitLock.current = busy || Boolean(pendingRunId) || active(run) || Boolean(props.externalLocked) || Boolean(props.interactionSuspended);
  const businessLocked = migrationSaving || connectionSaving || busy || Boolean(pendingRunId) || active(run) || Boolean(props.externalLocked);
  const locked = businessLocked || Boolean(props.interactionSuspended);
  const persist = (value: CanvasLearningDraft) => {
    const previous = ref.current, workspace = workspaceRef.current, level = levelRef.current;
    const next = retainConnectionHistory(previous ? retainBudgetMigration(previous, value) : value, previous);
    latestDocuments.current.set(`${workspace}/${level}`, next);
    ref.current = next; setDraft(next); setSaving('保存中…');
    const savingVersion = ++saveVersion.current;
    return props.store.save(workspace, level, next).then(() => { if (saveVersion.current === savingVersion) setSaving('已保存'); return true; }).catch(async error => {
      if (previous && ref.current === next && saveVersion.current === savingVersion) {
        // A failed atomic document write restores values, policy and metadata together.
        ref.current = previous; setDraft(previous); latestDocuments.current.set(`${workspace}/${level}`, previous);
        revision.current++; setCompilation(undefined); renew();
        try { await props.store.save(workspace, level, previous); setSaving('已恢复原配置'); }
        catch { setSaving('恢复保存失败 · 请勿关闭'); }
      } else setSaving('保存失败 · 请勿关闭');
      setNotice(safeError(error)); return false;
    });
  };
  const connections = useDocumentConnections({ api: props.api, ...(props.bridge ? { bridge: props.bridge } : {}), sessionId: props.sessionId, workspaceId, documentKey: `${workspaceId}:${props.levelId}`, bindings: draft?.graph.bindings ?? [], selections: Object.fromEntries((draft?.graph.bindings ?? []).filter(b => b.kind === 'model').map(b => [b.bindingId, selectionFor(b, draft!)])), active: Boolean(draft && draftLevel === props.levelId), locked: busy || Boolean(pendingRunId) || active(run) || Boolean(props.externalLocked), onMetadata: (bindingId, selection) => {
    if (!ref.current || migrationSavingRef.current) return;
    const old = ref.current.connectionSelections?.[bindingId];
    if (JSON.stringify(old) === JSON.stringify(selection)) return;
    persist({ ...ref.current, connectionSelections: { ...ref.current.connectionSelections, [bindingId]: selection } });
  } });
  const documentNow = (): CanvasLearningDraft => ({ ...ref.current!, connectionSelections: Object.fromEntries(ref.current!.graph.bindings.filter(b => b.kind === 'model').map(b => [b.bindingId, selectionFor(b, ref.current!)])) });
  const alreadyPersisted = useRef(false);
  const pendingPatch = useRef<Partial<CanvasLearningDraft> | null>(null);
  const applyUpdate = (change: Partial<CanvasLearningDraft>, semantic = true, rollback = false) => {
    if (suspended.current && !rollback) return;
    if (!ref.current || (migrationSavingRef.current && !alreadyPersisted.current) || (semantic && (busyRef.current || pendingRunId || active(run) || props.externalLocked))) return;
    if (semantic) { revision.current++; setCompilation(undefined); setDiagnostics([]); if (change.graph || change.maxModelCalls) { setProgress(undefined); setNotice('方案已修改。'); } else if (change.currentInput !== undefined || change.history) setNotice('问题改了，需要重新运行。'); }
    const next = retainConnectionHistory(adoptConnection(retainBudgetMigration(ref.current, { ...ref.current, ...change }), chosenSelection(ref.current)), ref.current);
    if (alreadyPersisted.current) { latestDocuments.current.set(`${workspaceRef.current}/${levelRef.current}`, next); ref.current = next; setDraft(next); setSaving('已保存'); } else persist(next);
  };
  const update = (change: Partial<CanvasLearningDraft>, semantic = true) => {
    if (suspended.current) return;
    if ((change.graph || change.editorState) && canvasTransaction.current) {
      pendingPatch.current = change;
      try { canvasTransaction.current.commit(current => ({ ...current, graph: change.graph ?? current.graph, editorState: change.editorState ?? current.editorState, ...(change.connectionSelections ? { connectionSelections: change.connectionSelections } : {}), ...(change.budgetPolicy ? { budgetPolicy: change.budgetPolicy } : {}) }), { reason: 'shared-configuration', semantic }); }
      finally { pendingPatch.current = null; }
    } else applyUpdate(change, semantic);
  };
  const refreshCatalog = async (level = levelRef.current) => {
    const catalogs = await Promise.all(ids.map(id => canvasApi.catalog(id)));
    const having = (key: 'available' | 'passed') => catalogs.filter(c => c[key]).map(c => c.taskSet.levelId); props.onAvailable(having('available'), having('passed'));
    const current = catalogs.find(c => c.taskSet.levelId === level)!; if (levelRef.current === level) setCatalog(current); return current;
  };
  useEffect(() => { props.onLocked(businessLocked || connections.busy); }, [businessLocked, connections.busy, connections.ready]);
  useEffect(() => {
    let disposed = false;
    const level = props.levelId; levelRef.current = level; revision.current++;
    setMigrationError('');
    setFeedback(null); setDraft(undefined); setDraftLevel(''); ref.current = undefined; reader.clear(); setSelection(null); setInspection(null); setPendingRunId(null); setProgress(undefined); setCompilation(undefined); setDiagnostics([]);
    void (async () => {
      await props.store.flush();
      const workspace = await canvasApi.workspace(); if (disposed) return; workspaceRef.current = workspace.workspaceId; setWorkspaceId(workspace.workspaceId); setOrigin(workspace.origin);
      const loadedCatalog = await refreshCatalog(level); if (disposed) return;
      if (!loadedCatalog.available) throw new Error(loadedCatalog.lockedReason ?? '关卡未开放');
      const historical = await canvasApi.lastPassed(level); if (disposed) return;
      if (!disposed) setHistoricalCompletion(historical.completion ? workspace.origin : null);
      const stored = await props.store.load(workspace.workspaceId, level); if (disposed) return;
      // 点过“重走这一关”的，当作头一回进来：照样从上一关通过的方案开始，只留下模型连接。
      const saved = stored?.startOver ? undefined : stored;
      const index = ids.indexOf(level), { choose, staff } = opening.current!;
      const previous = index > 0 && (!saved || choose) ? (await canvasApi.lastPassed(ids[index - 1]!)).completion : null; if (disposed) return;
      let value = choose ? choose({ workspaceId: workspace.workspaceId, levelId: level, saved, passed: previous !== null, staff }) : saved;
      if (!value) {
        const binding = previous?.method.canonicalSolution.bindings.find(b => b.kind === 'model');
        const previousDraft = index > 0 ? await props.store.load(workspace.workspaceId, ids[index - 1]!) : undefined;
        const choices = previousDraft ? [previousDraft.connection, ...previousDraft.connectionHistory] : [];
        const connection = binding?.kind === 'model' ? connectionFor(binding, choices) : unsetConnection();
        // 旧进度里没收过模块的，进来时替他收好。
        const carried = previous ? { graph: previous.method.canonicalSolution, editorState: { ...previous.editorState, groups: gatherModules(previous.method.canonicalSolution, previous.editorState.groups ?? []) } } : undefined;
        value = newCanvasLearningDraft(connection, props.plugin?.initialInput ?? initialInput(level), carried, { workspaceId: workspace.workspaceId, levelId: level });
        if (previous && previousDraft) value.connectionSelections = Object.fromEntries(previous.method.canonicalSolution.bindings.filter(b => b.kind === 'model').map(b => [b.bindingId, selectionFor(b, metadataForMethod(previousDraft, previous.method.methodHash))]));
        value.tool = restoredTool(value, value.tool);
      }
      if (stored?.startOver) value = restartedCanvasDraft(value, stored, historical.completion !== null);
      if (value !== saved) await props.store.save(workspace.workspaceId, level, value);
      if (disposed) return;
      // 旧画布：只给数据的组件已经没有执行端口，接在上面的执行线和旧的起点标记去掉，其余的线保留。Tool Use 里已经没有的“单次工具请求上限”也拿掉。
      // 以前随便合的组也丢掉，里面几张卡照样在画布上。
      const normalized = dropStaleRequestCap(dropStaleControl(value.graph)), editorState = dropOldGroups(value.editorState);
      if (normalized !== value.graph || editorState !== value.editorState) { value = { ...value, graph: normalized, editorState }; await props.store.save(workspace.workspaceId, level, value); if (disposed) return; }
      // 从演示带回来的后几关，服务空着：接着用上一关选的那家。
      const before = ids[ids.indexOf(level) - 1], earlier = before && !chosenSelection(value) ? await props.store.load(workspace.workspaceId, before) : undefined; if (disposed) return;
      const adopted = adoptConnection(value, chosenSelection(value) ?? chosenSelection(earlier));
      if (adopted !== value) { value = adopted; await props.store.save(workspace.workspaceId, level, value); if (disposed) return; }
      const aligned = alignTaskPosition(value, level, loadedCatalog.taskSet);
      if (aligned !== value) { value = aligned; await props.store.save(workspace.workspaceId, level, value); if (disposed) return; }
      latestDocuments.current.set(`${workspace.workspaceId}/${level}`, value);
      ref.current = value; setDraft(value); setDraftLevel(level); renew();
      setNotice(workspace.origin === 'test' ? '这是测试环境：模型和网页由本地替身回答，成绩不算数。' : '先双击 LLM Call 连接模型，再点运行。');
    })().catch(error => { if (!disposed) setNotice(safeError(error)); });
    return () => { disposed = true; revision.current++; };
  }, [props.levelId, props.sessionId]);
  const teachingRun = evaluationBarrier(run, compilation, false, read) ? null : run;
  const context: CanvasTeachingContext | undefined = draft ? { draft, run: teachingRun, evidence: teachingRun ? evidence : null, locked, update } : undefined;
  const request = (): CanvasCompileRequest => ({ canvasVersion: '2.0.0', workspaceId: workspaceRef.current, levelId: levelRef.current, graph: ref.current!.graph, budgetPolicy: ref.current!.budgetPolicy ?? CANVAS_LEGACY_BUDGET, maxModelCalls: ref.current!.maxModelCalls, target: target! });
  const semanticKey = draft ? JSON.stringify([draft.graph, draft.budgetPolicy, draft.maxModelCalls, target]) : '';
  useEffect(() => {
    setInspection(null); setPendingRunId(null);
    if (!scope) { reader.clear(); setSelection(null); return; }
    setNotice(scope.origin === 'test' ? '测试环境 · 成绩不算数' : '');
    setSelection({ scope: key, phase: 'current' });
    void reader.select(scope);
    return () => { reader.clear(); };
  }, [key, reader]);
  const connectionMigrationBlocked = useRef(true); connectionMigrationBlocked.current = !connections.ready || connections.busy;
  const historyContextBlocked = useRef(true);
  historyContextBlocked.current = migrationSaving || connectionSaving || Boolean(pendingRunId) || active(read.run) || Boolean(props.externalLocked) || Boolean(props.interactionSuspended) || connections.busy || selection?.phase === 'unknown' || selection?.phase === 'checking';
  const migrationBlocked = locked || connectionMigrationBlocked.current || saving.includes('中') || saving.includes('失败') || Boolean(inspection)
    || read.phase !== 'ready' || !read.scope || scopeKey(read.scope) !== key || active(read.run)
    || Boolean(read.run && read.run.persistence !== 'durable') || selection?.phase !== 'current';
  const migrationBlockedRef = useRef(migrationBlocked); migrationBlockedRef.current = migrationBlocked;
  const migrateBudget = async (undo = false) => {
    if (migrationSavingRef.current || migrationBlockedRef.current || !ref.current) return;
    const expected = ref.current, workspace = workspaceRef.current, level = levelRef.current, version = saveVersion.current;
    const identity = `${workspace}/${level}`;
    let next: CanvasLearningDraft | null;
    try { next = undo ? undoBudgetMigration(expected) : planBudgetMigration(expected, identity, level); }
    catch (error) { setMigrationError(error instanceof Error ? error.message : '预算检查失败，原草稿保持不变。'); return; }
    if (!next) return;
    const safe = () => ref.current === expected && workspaceRef.current === workspace && levelRef.current === level && saveVersion.current === version
      && !busyRef.current && !commitLock.current && !connectionSavingRef.current && !connectionMigrationBlocked.current && reader.getSnapshot().phase === 'ready' && !active(reader.getSnapshot().run);
    migrationSavingRef.current = true; setMigrationSaving(true); setMigrationError(''); props.onTutorialTransaction?.(true);
    let written = false;
    try {
      await props.store.save(workspace, level, next, safe, expected); written = true;
      if (!safe()) throw new Error('保存期间草稿或运行锁已变化，预算升级未应用。');
      // Persist first, then publish graph+policy as one normal canvas transaction.
      flushSync(() => setMigrationSaving(false));
      alreadyPersisted.current = true;
      try {
        if (canvasTransaction.current && next.outputBudgetMigration?.state !== 'checked') {
          pendingPatch.current = next.outputBudgetMigration ? { outputBudgetMigration: next.outputBudgetMigration } : {};
          try { canvasTransaction.current.commit(current => ({ ...current, graph: next!.graph, budgetPolicy: next!.budgetPolicy ?? CANVAS_LEGACY_BUDGET }), { reason: undo ? 'budget-undo' : 'budget-migration', semantic: true }); }
          finally { pendingPatch.current = null; }
        }
        // Empty/checked documents have no graph change, so Canvas emits nothing.
        if (ref.current === expected) applyUpdate(next, next.outputBudgetMigration?.state !== 'checked');
      } finally { alreadyPersisted.current = false; }
      setSaving('已保存');
    } catch (error) {
      if (written) {
        try { await props.store.save(workspace, level, latestDocuments.current.get(identity) ?? expected, () => true, next); }
        catch { setSaving('恢复保存失败 · 请勿关闭'); }
      }
      setMigrationError(error instanceof Error ? error.message : '预算升级未保存，原草稿保持不变。请重试。');
    } finally { migrationSavingRef.current = false; setMigrationSaving(false); props.onTutorialTransaction?.(false); }
  };
  useEffect(() => {
    if (draft && !budgetChecked(draft) && !migrationBlocked && !migrationError) void migrateBudget();
  }, [draft, migrationBlocked, migrationAttempt, migrationError]);
  useEffect(() => {
    if (!draft || !target) return;
    let stale = false;
    const readVersion = revision.current, readScope = key;
    const obsolete = () => stale || readVersion !== revision.current || scopeRef.current !== readScope;
    setCompilation(undefined); setProgress(undefined);
    const timer = setTimeout(() => { void (async () => {
      if (obsolete()) return;
      const result = await canvasApi.compile(request()); if (obsolete()) return;
      setCompilation(result);
      if (result.method) { const p = await canvasApi.progress(workspaceRef.current, levelRef.current, result.method.methodHash); if (!obsolete()) { setProgress(p); setNotice(current => current.startsWith('方案已修改') ? p.methodCompleted ? '这个方案已通过全部正式题。只挪动位置不影响结果。' : p.passed ? `这个方案已通过 ${p.passed}/${p.required} 道正式题。` : '' : current); } }
    })().catch(error => { if (!obsolete()) setNotice(safeError(error)); }); }, 180);
    return () => { stale = true; clearTimeout(timer); };
  }, [semanticKey, key, generation]);
  const observedMethod = compilation?.method?.methodHash;
  useEffect(() => {
    if (!run || observedMethod !== run.method.methodHash) { runtimeObserver.detach(); return; }
    void runtimeObserver.watch(props.api, { workspaceId, documentId: key, sessionId: props.sessionId, methodId: observedMethod }, { run, evidence }, async () => {
      await reader.refresh(); const value = reader.getSnapshot();
      return value.run ? { run: value.run, evidence: value.evidence } : null;
    });
    return () => runtimeObserver.detach();
  }, [run?.runId, key, observedMethod, runtimeObserver, reader, props.api, props.sessionId, observationRevision]);
  useEffect(() => {
    if (!pendingRunId) return;
    const timer = setTimeout(() => void reader.refresh(), 1000);
    return () => clearTimeout(timer);
  }, [pendingRunId, reader]);
  useEffect(() => { if (pendingRunId && read.run?.runId === pendingRunId) setPendingRunId(null); }, [pendingRunId, read]);
  useEffect(() => {
    const before = (event: BeforeUnloadEvent) => { if (migrationSavingRef.current || connectionSavingRef.current || saving === '保存中…' || saving.includes('失败')) event.preventDefault(); };
    window.addEventListener('beforeunload', before); return () => window.removeEventListener('beforeunload', before);
  }, [saving]);
  const act = async (action: () => Promise<void>, allowSuspended = false) => {
    if (suspended.current && !allowSuspended) return;
    if (busyRef.current) return; busyRef.current = true; setBusy(true);
    try { await action(); } catch (error) { setNotice(safeError(error)); if (error instanceof ApiFailure) setDiagnostics([...error.diagnostics]); }
    finally { busyRef.current = false; setBusy(false); }
  };
  const start = () => act(async () => {
    if (migrationSavingRef.current) return;
    const version = ++revision.current, selectedScope = scope!, selectedKey = key;
    const fresh = () => version === revision.current && scopeRef.current === selectedKey;
    // The details panel stays open through a run (read-only meanwhile); it only stops pointing at an old record.
    setSelection({ scope: selectedKey, phase: 'checking' }); setInspection(value => value?.old ? { ...value, old: false } : value); setDiagnostics([]);
    setNotice('正在检查当前图与输入…');
    let accepted = false;
    try {
      await props.store.flush(); if (!fresh()) return;
      const current = request(), checked = await canvasApi.compile(current); if (!fresh()) return;
      // 编译查得过、可是模块外面接错了地方的，也先不跑：跑起来不会转圈，还要花钱。
      const wrong = checked.ok ? strayModuleWires(ref.current!.graph, ref.current!.editorState.groups ?? []) : checked.diagnostics ?? [];
      setCompilation(checked); setDiagnostics(wrong);
      if (!checked.ok || wrong.length) { setSelection({ scope: selectedKey, phase: 'not-started' }); setNotice('还没运行：先修正下面列出的问题。'); return; }
      if (!connections.allBound || connections.busy) { setSelection({ scope: selectedKey, phase: 'not-started' }); setNotice('还没运行：先双击 LLM Call 连接模型。'); return; }
      if (suspended.current) { setSelection({ scope: selectedKey, phase: 'not-started' }); setNotice('尚未启动；关闭教学后可重新运行。'); return; }
      const connectionSource = documentNow().connectionSelections!;
      const response = await canvasRequest<{ handle: { runId: string } }>('/runs', { ...current, requestId: crypto.randomUUID(), editorState: ref.current!.editorState, bindingRefs: connections.bindingRefs() });
      if (!fresh()) return; accepted = true;
      persist({ ...ref.current!, runConnectionSelections: Object.fromEntries([...Object.entries(ref.current!.runConnectionSelections ?? {}), [response.handle.runId, connectionSource]].slice(-80)) });
      setPendingRunId(response.handle.runId); setSelection({ scope: selectedKey, phase: 'current', expectedRunId: response.handle.runId });
      setNotice('本次运行已启动；完成并保存后可单独评测。');
      await reader.select(selectedScope, response.handle.runId);
    } catch (error) {
      if (fresh() && !accepted) { setSelection({ scope: selectedKey, phase: 'unknown' }); setNotice(`启动未确认，未选择旧记录作为本轮。${safeError(error)}`); }
      else throw error;
    }
  });
  const evaluate = () => act(async () => {
    if (!run || !scope) return;
    setFeedback(null);
    const version = ++revision.current, selectedKey = key, id = run.runId, requestId = crypto.randomUUID();
    const fresh = () => version === revision.current && scopeRef.current === selectedKey;
    await props.store.flush(); if (!fresh()) return;
    // Re-read latest before evaluating. No earlier success can become the selected Run.
    await reader.refresh(); if (!fresh()) return;
    const latest = currentAttempt(scope, reader.getSnapshot(), selection);
    if (latest?.runId !== id) { setNotice('最近尝试已变化，请阅读当前记录后再操作。'); return; }
    const checked = await canvasApi.compile(request()); if (!fresh()) return;
    setCompilation(checked);
    const reason = evaluationBarrier(latest, checked, false, reader.getSnapshot());
    if (reason) { setNotice(reason); return; }
    if (suspended.current) return;
    const result = await canvasRequest<CanvasEvaluationResponse>(`/runs/${id}/evaluate`, { canvasVersion: '2.0.0', workspaceId, methodHash: checked.method!.methodHash, input: latest.input, requestId, editorState: ref.current!.editorState });
    if (!fresh()) return;
    await reader.refresh(); if (!fresh()) return;
    const stillCurrent = () => {
      const selected = currentAttempt(scope, reader.getSnapshot(), selection);
      return fresh() && !!selected && sameRunSnapshot(latest, selected) && !evaluationBarrier(selected, checked, false, reader.getSnapshot())
        && matchesEvaluation(selected, result);
    };
    if (!stillCurrent()) { setNotice('评测或证据与当前运行不符，请重新读取本轮记录。'); return; }
    setProgress(result.progress); setDiagnostics(result.judgment.diagnostics); setNotice(result.judgment.summary);
    if (result.judgment.outcome !== 'success') return;
    await refreshCatalog(); if (!stillCurrent()) return;
    if (result.completion) {
      setHistoricalCompletion(result.progress.origin);
      const hash = result.completion.method.methodHash, source = ref.current!.runConnectionSelections?.[id];
      // Completions are immutable, including when the same method passes again under another account.
      if (source && !ref.current!.passedConnectionSelections?.[hash] && result.completion.completedAt === result.judgment.evaluatedAt) {
        if (!await persist({ ...ref.current!, passedConnectionSelections: { ...ref.current!.passedConnectionSelections, [hash]: source } }) || !stillCurrent()) return;
      }
      // 重走的这一遍也走到通关了。
      if (ref.current!.rewalking) { const { rewalking: _again, ...rest } = ref.current!; if (!await persist(rest) || !stillCurrent()) return; }
    }
    if (result.judgment.firstCompletion && !ref.current!.seenCompletion && !await persist({ ...ref.current!, seenCompletion: true })) return;
    await props.store.flush();
    if (stillCurrent()) setFeedback({scopeKey:key, runId:id, requestId, revision:version, result});
  });
  // 跟着任务走的关卡没有“评测”按钮：运行完就自动核对一次。核对只读运行记录，不调用模型。先照现在的样子跑的、自己写的信不核对。
  const guided = guidedLevel(props.levelId), checkedRun = useRef(''), [uncheckedRun, setUncheckedRun] = useState('');
  const check = (runId: string) => {
    checkedRun.current = runId; setUncheckedRun('');
    void evaluate().then(() => { const after = reader.getSnapshot().run; if (after?.runId === runId && !after.evaluation) setUncheckedRun(runId); });
  };
  useEffect(() => {
    // 试跑由 WorkbenchView 记进草稿。子组件的 effect 先跑，所以走到这里 ref 里已经有这一次了。
    if (guided && run && !run.evaluation && checkedRun.current !== run.runId && !locked && !connections.busy && !evaluationBarrier(run, compilation, false, read) && !skipsCheck(guided, ref.current!.teachingState, run)) check(run.runId);
  }, [guided, run, compilation, read, locked, connections.busy]);
  const evaluateHistory = () => {
    const selected = scopedRecord(scope, reader.getSnapshot());
    if (historicalEvaluationBarrier(selected, locked || connections.busy || migrationSavingRef.current || connectionSavingRef.current || selection?.phase === 'unknown' || selection?.phase === 'checking', reader.getSnapshot()) || !selected) return;
    void act(async () => {
      const version = revision.current, selectedKey = key;
      const fresh = () => version === revision.current && scopeRef.current === selectedKey && !historyContextBlocked.current && !migrationSavingRef.current && !connectionSavingRef.current;
      await props.store.flush(); if (!fresh()) return;
      await reader.refresh(); if (!fresh()) return;
      const latest = reader.getSnapshot().run;
      if (!latest || !sameRunSnapshot(selected, latest)) { setNotice('所选历史运行已变化，请重新阅读后评测。'); return; }
      const reason = historicalEvaluationBarrier(latest, false, reader.getSnapshot());
      if (reason) { setNotice(reason); return; }
      const result = await canvasRequest<CanvasEvaluationResponse>(`/runs/${latest.runId}/evaluate`, { canvasVersion: '2.0.0', workspaceId: latest.workspaceId, methodHash: latest.method.methodHash, input: latest.input, requestId: crypto.randomUUID(), editorState: latest.editorState });
      if (!fresh()) return;
      setNotice(`历史运行 / 原配置：${result.judgment.summary} 这个成绩记在当时的方案上，不影响当前方案的进度。`);
      if (result.completion) setHistoricalCompletion(result.progress.origin);
      // Never publish old progress or restore/persist any portion of the current draft.
      await reader.refresh(); if (!fresh()) return;
      await refreshCatalog();
    });
  };
  const restore = () => act(async () => {
    const saved = (await canvasApi.lastPassed(props.levelId)).completion;
    if (!saved) { setNotice('本关尚无全部题目通过的版本。'); return; }
    if (suspended.current) return;
    const connectionSelections = Object.fromEntries(saved.method.canonicalSolution.bindings.filter(b => b.kind === 'model').map(b => [b.bindingId, selectionFor(b, metadataForMethod(ref.current!, saved.method.methodHash))]));
    props.onTutorialTransaction?.(true);
    try {
    const restored = { graph: saved.method.canonicalSolution, editorState: saved.editorState, budgetPolicy: canvasPolicyForLimits(props.levelId, saved.method.limits), maxModelCalls: saved.method.limits.maxModelCalls };
    setCompilation(undefined); setProgress(undefined); setDiagnostics([]); const savedDraft = await persist(budgetChoice({ ...ref.current!, ...restored, connectionSelections, tool: restoredTool(restored, ref.current!.tool) }, `${workspaceRef.current}/${levelRef.current}`)); revision.current++; renew(); if (savedDraft) setNotice('已恢复最后全部通过的方法、原预算和布局。');
    } finally { props.onTutorialTransaction?.(false); }
  });
  const uncarry = () => act(async () => { setCompilation(undefined); setProgress(undefined); setDiagnostics([]); revision.current++; await persist(alignTaskPosition(undoCarry(ref.current!), props.levelId, catalog!.taskSet)); renew(); });
  const detailKey = `${key}:${generation}`;
  const commitConfiguration = async (commit: ConfigurationCommitRequest, guard?: { controller: CanvasConnectionController; snapshot: Readonly<ConnectionSnapshot> }) => {
    if (connectionSavingRef.current) return { ok: false as const, message: '配置正在保存，请稍候。' };
    const expected = ref.current, expectedWorkspace = workspaceRef.current, expectedLevel = levelRef.current, expectedRevision = revision.current;
    let persisted = false, applied = false;
    const valid = () => ref.current === expected && levelRef.current === expectedLevel && revision.current === expectedRevision && !migrationSavingRef.current && !commitLock.current && !suspended.current && (!guard || guard.controller.snapshot() === guard.snapshot);
    connectionSavingRef.current = true; setConnectionSaving(true);
    try {
      if (!canvasTransaction.current || !ref.current || !valid()) throw new Error('工作区或连接已变化，请重新打开组件。');
      const next = applyConfigurationCommit(detailKey, documentNow(), commit, false);
      await props.store.save(expectedWorkspace, expectedLevel, retainConnectionHistory(retainBudgetMigration(ref.current, { ...ref.current, ...next }), ref.current), valid); persisted = true;
      if (!valid()) throw new Error('保存期间工作区或运行锁变化，配置未应用。');
      flushSync(() => setConnectionSaving(false));
      if (!valid()) throw new Error('工作区已变化，未应用旧配置。');
      alreadyPersisted.current = true;
      try { canvasTransaction.current.commit(document => applyConfigurationCommit(detailKey, document, commit, false), { reason: 'configuration', semantic: configurationCommitIsSemantic(commit) }); }
      finally { alreadyPersisted.current = false; }
      applied = true; return { ok: true as const, document: next };
    } catch (error) {
      if (persisted && !applied && expected) {
        try { await props.store.save(expectedWorkspace, expectedLevel, latestDocuments.current.get(`${expectedWorkspace}/${expectedLevel}`) ?? expected); }
        catch { return { ok: false as const, message: '配置写入后工作区已变化，恢复原草稿未完成；未修改授权，请保留页面并重试保存。' }; }
      }
      return { ok: false as const, message: error instanceof Error ? error.message : '配置未保存，连接保持不变。' };
    }
    finally { connectionSavingRef.current = false; setConnectionSaving(false); }
  };
  const commitConnection = async (commit: ConfigurationCommitRequest, guard: { controller: CanvasConnectionController; snapshot: Readonly<ConnectionSnapshot> }): Promise<ConnectionCommitReceipt & { document?: CanvasDocument }> => {
    const result = await commitConfiguration(commit, guard);
    if (!result.ok || !commit.connection) return result.ok ? { ok: false, message: '连接配置缺失。' } : result;
    const id = commit.connection.binding.bindingId, scope = detailKey;
    const isCurrent = () => connections.isCurrent() && scope === `${scopeRef.current}:${generation}` && !commitLock.current && JSON.stringify(ref.current?.graph.nodes.find(node => node.id === commit.nodeId)?.config) === JSON.stringify(commit.next.config) && JSON.stringify(ref.current?.graph.bindings.find(binding => binding.bindingId === id)) === JSON.stringify(commit.connection!.binding);
    const handle = connections.ensure(id, { ...commit.connection.selection, preference: { ...commit.connection.selection.preference, autoRestore: false } });
    await handle.initialize(props.sessionId);
    return { ...result, controller: handle, isCurrent };
  };
  if (!draft || !catalog || !scope || !target) return <section className="canvas-loading" role="status">{notice}</section>;
  const currentTool = restoredTool(draft, draft.tool);
  const displayedDraft = { ...draft, tool: { ...currentTool, confirmed: draft.tool.confirmed && currentTool.confirmed } };
  return <WorkbenchView migrationSaving={migrationSaving} budgetNotice={() => <OutputBudgetNotice pending={migrationBlocked && !migrationSaving} busy={migrationSaving} error={migrationError} retry={() => { setMigrationError(''); retryMigration(value => value + 1); }} />} retryObservation={() => { void reader.refresh().then(() => setObservationRevision(n => n + 1)); }} runtime={runtime?.runId === run?.runId && runtime?.scope.methodId === observedMethod ? runtime : null} key={`${workspaceId}:${props.levelId}`} {...props} draft={displayedDraft} connections={connections} sessionId={props.sessionId} catalog={catalog} context={context!} progress={progress} historicalCompletion={historicalCompletion} run={run} pendingRunId={pendingRunId} evidence={evidence} compilation={compilation} diagnostics={diagnostics} notice={notice} saving={saving} locked={locked} generation={generation} location={location} workspaceId={workspaceId} feedback={feedback?.scopeKey === key && feedback.revision === revision.current && feedback.runId === run?.runId && !evaluationBarrier(run, compilation, false, read) ? feedback : null} scope={scope} target={target} read={read} selection={selection} reader={reader} detailKey={detailKey} inspection={inspection} inspect={(nodeId, tab = 'configuration', old = false) => setInspection({ nodeId, tab, old })} closeInspection={() => setInspection(null)} commitConfiguration={commitConfiguration} commitConnection={commitConnection} canvasTransaction={canvasTransaction} evaluationButton={evaluationButton}
    update={update} onChange={(document, semantic, reason) => applyUpdate({ ...pendingPatch.current, ...document }, semantic, !semantic && ['move-cancel', 'curve-cancel'].includes(reason ?? ''))} start={() => void start()} evaluate={() => void evaluate()} stop={() => void act(async () => { const id = pendingRunId ?? run?.runId, selectedKey = key; if (!id) return; await canvasRequest(`/runs/${id}/cancel`, { protocolVersion: VERSIONS.api, requestId: crypto.randomUUID() }); if (scopeRef.current !== selectedKey) return; await reader.refresh(); if (scopeRef.current !== selectedKey) return; setPendingRunId(null); setNotice('运行已停止；本次不计成绩，已通过题目保留。'); }, true)}
    uncheckedRun={uncheckedRun} check={() => { if (run) check(run.runId); }} evaluateHistory={evaluateHistory} restore={() => void restore()} uncarry={() => void uncarry()} locate={setLocation} closeResult={() => setFeedback(null)}
    clear={() => update(removeElements(documentNow(), draft.graph.nodes.map(node => node.id), draft.graph.edges.map(edge => edge.id)))} />;
}

interface ViewProps extends CanvasWorkbenchProps {
  /** Built with the view's own way of opening a component, which asks before unapplied edits are dropped. */
  budgetNotice(inspect: (nodeId: string) => void): ReactNode; migrationSaving: boolean;
  runtime: RuntimeProjection | null; retryObservation(): void;
  draft: CanvasLearningDraft; connections: DocumentConnections; catalog: CanvasCatalog; context: CanvasTeachingContext; progress?: CanvasProgress | undefined;
  historicalCompletion: 'real' | 'test' | null;
  scope: DetailScope; target: CanvasTarget; read: DetailReadState; selection: AttemptSelection | null; reader: RunDetailReader;
  detailKey: string; inspection: {nodeId: string; tab: ComponentDetailsTab; old: boolean} | null;
  inspect(nodeId: string, tab?: ComponentDetailsTab, old?: boolean): void; closeInspection(): void;
  commitConfiguration(request: ConfigurationCommitRequest): Promise<{ok:true} | {ok:false; message:string}>;
  commitConnection(request: ConfigurationCommitRequest, guard: { controller: CanvasConnectionController; snapshot: Readonly<ConnectionSnapshot> }): Promise<ConnectionCommitReceipt & { document?: CanvasDocument }>;
  canvasTransaction: React.RefObject<CanvasTransactionHandle | null>;
  run: CanvasRunView | null; pendingRunId: string | null; evidence: ExecutionEvidence | null; compilation?: CanvasCompilation | undefined; diagnostics: Diagnostic[]; notice: string; saving: string; locked: boolean;
  workspaceId: string; generation: number; location?: CanvasLocation | undefined; feedback: CurrentFeedback | null; evaluationButton: React.RefObject<HTMLButtonElement | null>;
  /** 自动核对没有做成的那次运行；再核对一次。 */
  uncheckedRun: string; check(): void;
  update(change: Partial<CanvasLearningDraft>, semantic?: boolean): void; onChange(document: CanvasDocument, semantic: boolean, reason?: string): void;
  start(): void; evaluate(): void; evaluateHistory(): void; stop(): void; restore(): void; uncarry(): void; clear(): void; locate(location: CanvasLocation): void; closeResult(): void;
}
function WorkbenchView(p: ViewProps) {
  const decoration = useRuntimeDecoration(p.bridge);
  const root = useRef<HTMLElement>(null);
  const [settings, setSettings] = useState<'input' | 'limits' | 'tools' | null>(null);
  const settingsTitle = useId(), settingsDialog = useRef<HTMLDialogElement>(null), settingsLeaving = useExit(settingsDialog);
  const settingsOpener = useRef<HTMLElement | null>(null);
  const taskTrigger = useRef<HTMLButtonElement>(null);
  const settingsTrigger = useRef<HTMLButtonElement>(null);
  const clickedFeedback = useRef(false);
  const blockDialogClickThrough = (event: MouseEvent<HTMLElement>) => {
    const inside = event.target instanceof Element && Boolean(event.target.closest('[data-feedback-dialog]'));
    if (event.type === 'mousedown' && event.detail === 1) clickedFeedback.current = inside;
    // The second click of a native double click can land on a node after its covering dialog closes.
    if (clickedFeedback.current && event.detail > 1 && !inside) { event.preventDefault(); event.stopPropagation(); }
  };
  const [reading, setReading] = useState(false);
  const [guideOpen, setGuideOpen] = useState(true);
  const [replays, setReplays] = useState(0);
  const demo = useDemo();
  // One column beside the canvas holds either the component details or the results; details win while open.
  const [resultsOpen, setResultsOpen] = useState(false);
  const resultsTrigger = useRef<HTMLButtonElement>(null);
  const detailsDirty = useRef(false);
  const [leave, setLeave] = useState<{ reason: string; run(): void } | null>(null);
  const detailsSave = useRef<(() => Promise<string>) | null>(null);
  /** 关掉详情、换一个组件、看结果、进下一个任务：改过的先自动存上再走，不用点“保存修改”（experience-interview.md 第四节第 11 条）。
   * 存不上（填的值不对、正在运行）才留下来说原因，让学习者接着改，或者不要这次修改。 */
  const leaveDetails = (run: () => void) => {
    const save = p.inspection && detailsDirty.current ? detailsSave.current : null;
    if (!save) { setLeave(null); run(); return; }
    void save().then(reason => { if (reason) setLeave({ reason, run }); else { detailsDirty.current = false; setLeave(null); run(); } });
  };
  /** 点“运行”也一样：详情里改过的先存上，这次运行用的就是刚改的。存不上就不运行，原因写在详情里。 */
  const startRun = () => {
    const save = p.inspection && detailsDirty.current ? detailsSave.current : null;
    if (!save) { p.start(); return; }
    void save().then(reason => { if (!reason) p.start(); });
  };
  // The tab the open panel shows, so moving to another component keeps it (reading each node's I/O after a run).
  const panelTab = useRef<ComponentDetailsTab>('configuration'), [shownTab, setShownTab] = useState<ComponentDetailsTab>('configuration');
  // 本轮详情里正摆着哪个组件、哪次运行的“第几次”；引导要学习者亲眼看某一次时用。turnRequest 是“帮我做这一步”要翻到的那一次。
  const [shownTurn, setShownTurn] = useState<{ nodeId: string; runId: string | null; ordinal: number | null } | null>(null), [turnRequest, setTurnRequest] = useState<{ turn: number; stamp: number } | null>(null);
  // 引导这一步要学习者去看哪种组件的本轮详情：双击它就直接开在那一页，不用再点一下。
  const lookKind = useRef<string | null>(null);
  // 引导正叫学习者打开的组件和要看的那一页（下面算出来再填）。双击它直接到那一页，不用再找“本轮详情”。
  const spotted = useRef<{ nodeId: string; tab: ComponentDetailsTab } | null>(null);
  /** 点了哪张模块卡上的“需检查”。 */
  const [troubled, setTroubled] = useState<ModuleKind | null>(null);
  const inspect = (nodeId: string, requested?: ComponentDetailsTab, old = false, turn?: number) => {
    const module = moduleOfCard(nodeId); if (module) { setTroubled(module); return; }
    const looking = !old && lookKind.current !== null && p.draft.graph.nodes.find(node => node.id === nodeId)?.kind === lookKind.current;
    const tab = requested ?? (spotted.current?.nodeId === nodeId ? spotted.current.tab : looking ? 'latest' : p.inspection ? panelTab.current : 'configuration');
    const open = () => { panelTab.current = tab; setShownTab(tab); setTurnRequest(old => turn ? { turn, stamp: (old?.stamp ?? 0) + 1 } : null); p.inspect(nodeId, tab, old); };
    if (p.inspection?.nodeId === nodeId) { setLeave(null); open(); }
    else leaveDetails(open);
  };
  // Ctrl+Enter presses the run button, wherever focus is, unless something is being typed or a dialog holds the page.
  const runButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const run = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.repeat) return;
      if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
      const button = runButton.current;
      if (!button || button.matches(':disabled') || button.closest('[inert]') || document.querySelector('dialog[open]')) return;
      event.preventDefault(); event.stopPropagation(); button.click();
    };
    window.addEventListener('keydown', run, true); return () => window.removeEventListener('keydown', run, true);
  }, []);
  const lastInspected = useRef<string | null>(null);
  useEffect(() => {
    if (p.inspection) { lastInspected.current = p.inspection.nodeId; return; }
    detailsDirty.current = false; setLeave(null);
    const id = lastInspected.current; lastInspected.current = null;
    // Closing the panel must not leave keyboard focus nowhere: fall back to the component it described.
    if (id) requestAnimationFrame(() => {
      if (document.activeElement && document.activeElement !== document.body) return;
      [...root.current?.querySelectorAll<HTMLElement>('.react-flow__node') ?? []].find(node => node.dataset.id === id)?.focus({ preventScroll: true });
    });
  }, [p.inspection]);
  const returnToTask = useRef<'input' | 'tools' | 'tutorial' | null>(null);
  const focusTaskAction = (action: string) => requestAnimationFrame(() => {
    root.current?.querySelector<HTMLElement>(`[data-reader-action="${action}"]`)?.focus({preventScroll:true});
  });
  /** 确认工具定义：点了就关窗，连同它的设置一起让开，回到画布看那一步打勾。 */
  const confirmTool = () => { p.update({ tool: { ...p.draft.tool, confirmed: true } }); closeSettings(); if (guidedLevel(p.levelId)) leaveDetails(p.closeInspection); };
  const closeTask = () => { setReading(false); requestAnimationFrame(() => taskTrigger.current?.focus({preventScroll:true})); };
  const closeSettings = () => {
    const back = returnToTask.current;
    setSettings(null);
    if (back) { returnToTask.current = null; setReading(true); focusTaskAction(back); }
    else requestAnimationFrame(() => {
      const opener = settingsOpener.current;
      (opener?.isConnected && !opener.matches(':disabled') ? opener : taskTrigger.current)?.focus({preventScroll:true});
    });
  };
  useEffect(() => {
    if (!p.interactionSuspended && returnToTask.current === 'tutorial') {
      returnToTask.current = null; setReading(true); focusTaskAction('tutorial');
    }
  }, [p.interactionSuspended]);
  useEffect(() => {
    if (settings) { settingsDialog.current?.showModal(); settingsDialog.current?.querySelector<HTMLElement>('[data-settings] textarea, [data-settings] select, [data-settings] button')?.focus(); }
  }, [settings]);
  const closeReaders = () => { for (const panel of root.current?.querySelectorAll<HTMLDetailsElement>('.workbench-diagnostics[open]') ?? []) panel.open = false; };
  const connection = { ready: p.connections.allBound, busy: p.connections.busy };
  const showDevInfo = useShowDevInfo();
  const modelNodes = p.draft.graph.nodes.filter(node => node.kind === 'llm.call');
  // Learners see a component's own name; ids are for the developer view.
  const modelName = (id: string) => p.draft.editorState.displayNames[id] || (modelNodes.length > 1 ? `LLM Call ${modelNodes.findIndex(node => node.id === id) + 1}` : 'LLM Call');
  const selections = Object.fromEntries(p.draft.graph.bindings.filter(b => b.kind === 'model').map(b => [b.bindingId, selectionFor(b, p.draft)]));
  const inspectedNode = p.draft.graph.nodes.find(node => node.id === p.inspection?.nodeId);
  const inspectedHandle = typeof inspectedNode?.config.bindingId === 'string' ? p.connections.handles.get(inspectedNode.config.bindingId) : undefined;
  const number = (ids.indexOf(p.levelId) + 1) as 1 | 2 | 3 | 4;
  const outputTokenLimit = canvasOutputTokenLimit(p.levelId, p.draft.budgetPolicy);
  const outputTokenReason = invalidOutputTokenNodes(p.draft.graph, outputTokenLimit).length ? `模型输出上限不符合本关 1–${outputTokenLimit} tokens 的要求；请双击对应模型组件调整，原配置尚未更改。` : '';
  const quantityDiagnostics = teachingQuantityDiagnostics(p.draft.graph);
  const quantityKey = quantityDiagnostics.map(d => d.nodeId).join('|');
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(Boolean(quantityKey));
  useEffect(() => { if (quantityKey) setDiagnosticsOpen(true); }, [quantityKey]);
  const runReason = quantityDiagnostics[0]?.message || outputTokenReason;
  const historical = scopedRecord(p.scope, p.read);
  const historyReason = historicalEvaluationBarrier(historical, p.locked || connection.busy || p.selection?.phase === 'unknown' || p.selection?.phase === 'checking', p.read);
  const task = p.catalog.taskSet.cases.find(c => c.caseId === p.draft.caseId);
  const passed = p.progress?.passed ?? '…', required = p.catalog.taskSet.cases.length;
  const evaluateReason = evaluationBarrier(p.run, p.compilation, p.locked || p.saving === '保存中…' || p.saving.includes('失败'), p.read);
  const noAttempt = p.selection?.phase !== 'current';
  const resultIsCurrent = !evaluationBarrier(p.run, p.compilation, false, p.read);
  const runFeedback = canvasRunFeedback(p.run, p.runtime, p.read.phase === 'error' || p.read.evidenceState === 'error', !evaluateReason && !p.run?.evaluation);
  const phaseLabel = p.selection?.phase === 'not-started' ? '还没运行' : p.selection?.phase === 'checking' ? '正在检查…' : p.selection?.phase === 'unknown' ? '没能确认是否已开始运行' : p.pendingRunId && !runFeedback.status ? '运行中…' : runFeedback.label;
  const openShared = (section: SharedSettingsSection) => {
    // The run-settings button lives in the top bar, which may be outside this section.
    settingsOpener.current = (section === 'connection' || section === 'limits' ? settingsTrigger.current : root.current?.querySelector<HTMLElement>(`[data-open-settings="${section}"]`)) ?? null;
    if (reading && (section === 'input' || section === 'tools')) { setReading(false); returnToTask.current = section; }
    setSettings(section === 'connection' ? 'limits' : section);
  };
  const taskView = canvasTaskPresentation(p.levelId, p.draft, p.catalog);
  const displayedNotice = visibleRunNotice(p.notice, runFeedback.status);
  const limits = canvasBudgetLimits(p.levelId, p.draft.maxModelCalls, p.draft.budgetPolicy);
  const detailView = p.inspection ? buildRunDetailModel({ nodeId: p.inspection.nodeId, document: p.draft, scope: p.scope, read: p.read, currentMethodHash: p.compilation?.method?.methodHash ?? null, currentInput: p.compilation?.inputIdentity ?? null, currentTarget: p.target }) : null;
  if (detailView && noAttempt && !p.inspection?.old) Object.assign(detailView, { status: 'no-run', message: '还没运行。运行以后，这里会显示这个组件收到和送出的内容。', run: null, configuration: null, activations: [] });
  const insufficient = p.run?.status === 'completed' && p.read.phase === 'ready' && ['missing','mismatch'].includes(p.read.evidenceState);
  const outputRun = p.run && !targetChanged(p.target, p.run.target) ? p.run : null;
  const inspectRunOutput = (record: CanvasRunView, old: boolean) => {
    const nodes = record.method.canonicalSolution.nodes;
    const node = nodes.find(n => n.kind === 'output') ?? nodes[0];
    if (node) inspect(node.id, 'latest', old || !p.draft.graph.nodes.some(n => n.id === node.id));
  };
  /** 运行失败时停在哪个组件。报错挂在组件上的就是它；次数用完这类运行引擎没挂在组件上的，是失败那一刻还没做完的那个（experience-interview.md 第四节第 14 条）。 */
  const brokenNodeId = (() => {
    if (p.run?.status !== 'failed' || !p.runtime || p.runtime.runId !== p.run.runId) return null;
    const states = Object.entries(p.runtime.nodes).filter(([id]) => p.draft.graph.nodes.some(n => n.id === id));
    return (states.find(([, node]) => node.state === 'failed') ?? states.find(([, node]) => node.state === 'interrupted') ?? states.find(([, node]) => node.state === 'unknown' && node.activations.length > 0))?.[0] ?? null;
  })();
  const runDiagnostics = (p.runtime ? p.run?.report?.diagnostics ?? [] : []).map(d => { const nodeId = d.nodeId ? p.run?.sourceMap.nodes.find(n => n.runtimeNodeId === d.nodeId)?.userNodeId ?? d.nodeId : d.severity === 'error' && d.source !== 'configuration' ? brokenNodeId : null; return { ...d, ...(nodeId ? { nodeId } : {}) }; });
  // 错的那根线在模块外面，标在模块卡的那个口上，和第五关起一样；执行线断在两张卡之间，标在空着出口的那张上。
  const { groups = [], displayNames } = p.draft.editorState, placed = useMemo(() => placeProblems(p.draft.graph, groups, p.diagnostics, displayNames), [p.draft.graph, groups, p.diagnostics, displayNames]), faults = useMemo(() => portFaults(placed), [placed]);
  const visibleDiagnostics = [...quantityDiagnostics, ...placed.filter(d => d.code !== 'TEACHING_SINGLETON'), ...runDiagnostics];
  /** 问题清单里点一条：定位到那张卡，打开它。漏在模块里面的，直接进去。 */
  const openProblem = (d: Diagnostic) => {
    if (!d.nodeId) return;
    const module = d.code === MODULE_PORT ? moduleOfCard(d.nodeId) : undefined; closeReaders();
    if (module && d.path[1] === 'inside') { p.canvasTransaction.current?.enterModule(module); return; }
    p.locate({ nodeId: d.nodeId }); inspect(d.nodeId, 'latest');
  };
  const unconnectedModel = !connection.ready && p.draft.graph.nodes.some(n => n.kind === 'llm.call');
  const hint = leftoverWireHint(p.draft) ?? (p.plugin ? p.plugin.hint(p.context) : !p.draft.graph.nodes.length ? '从左边的组件箱加入本轮用户消息、LLM Call 和实际输出，再把它们连起来。' : (p.diagnostics[0] ? diagnosticText(p.diagnostics[0], p.draft) : undefined) ?? (unconnectedModel ? '双击 LLM Call，填上您的 API key，点“保存并连接”。' : number === 3 && !p.draft.tool.confirmed ? '先打开工具定义，写清工具用途和网址参数，再点确认。' : task ? `现在做正式题“${task.title}”：点“运行”，读完结果后点“评测”。` : '点“运行”，读完结果后点“评测”。'));
  const changeTool = (change: Partial<CanvasLearningDraft['tool']>, confirmed = false) => {
    const next = { ...p.draft, tool: { ...p.draft.tool, ...change, confirmed } }; const parts = toolParts(next);
    p.update({ tool: next.tool, graph: { ...next.graph, bindings: [...next.graph.bindings.filter(b => b.bindingId !== 'webpage'), { bindingId: 'webpage', kind: 'tool', tool: 'read_webpage', version: '1.0.0', schema: parts.schema }], nodes: next.graph.nodes.map(n => n.kind === 'tools.define' ? { ...n, config: { tools: [parts.declaration] } as JsonObject } : n.kind === 'tools.execute' ? { ...n, config: { ...n.config, bindings: [{ name: 'read_webpage', bindingId: 'webpage', parameters: parts.schema }] } as JsonObject } : n) } });
  };
  const taskContext = `第 ${number} 关 · ${task ? `${titles[number - 1]} · 正式题 ${p.catalog.taskSet.cases.indexOf(task) + 1}/${required}` : `练习 ${p.draft.round}/${p.catalog.teaching.totalRounds}`}`;
  const taskTitle = task ? task.title : titles[number - 1]!;
  // 第一、二关跟着任务走，没有这一套。
  const topic = 'branch-and-memory';
  const running = active(p.run) || Boolean(p.pendingRunId);
  // A run that finishes here brings its output into view; one that was already there on arrival does not.
  const sawRunning = useRef(false);
  useEffect(() => {
    if (running) { sawRunning.current = true; return; }
    if (!sawRunning.current) return;
    sawRunning.current = false;
    // 跟着任务走的关卡：成了就放出回信，没成就回到引导。详情里有没保存的改动就不关它。
    if (guidedLevel(p.levelId) && !detailsDirty.current) { p.closeInspection(); setResultsOpen(p.run?.status === 'completed'); }
    else if (p.run?.status === 'completed') setResultsOpen(true);
  }, [running, p.run?.status]);
  const detailsShown = Boolean(p.inspection && detailView);
  const resultsShown = resultsOpen && !detailsShown;
  const closeResults = () => { setResultsOpen(false); requestAnimationFrame(() => resultsTrigger.current?.focus({preventScroll:true})); };
  const toggleResults = () => {
    if (resultsShown) closeResults();
    else leaveDetails(() => { p.closeInspection(); setResultsOpen(true); });
  };
  const resultsState = running ? 'running' : outputRun?.report?.outputs ? 'ready' : 'idle';
  const resultsToggle = <button ref={resultsTrigger} className="canvas-results-toggle" data-action="toggle-results" data-state={resultsState} aria-expanded={resultsShown} {...(resultsShown ? { 'aria-controls': 'workbench-results' } : {})} title={resultsShown ? '收起结果' : resultsState === 'ready' ? '查看本次运行的实际输出' : '查看结果'} onClick={toggleResults}><i aria-hidden="true" />结果</button>;
  const stageTotal = task ? required : p.catalog.teaching.totalRounds;
  const stageAt = task ? p.catalog.taskSet.cases.indexOf(task) + 1 : p.draft.round;
  // The guide floats over the canvas: what this round is for, the next step, and the way into the full task.
  // 剧情。员工的反应只看真实的运行和评测；开场等教学页关掉再放，收尾在通过以后放，放完才出评测结果。
  const employeeBinding = p.draft.graph.bindings.find(b => b.kind === 'model');
  const staffName = useEmployee(false).name;
  const employeeModel = connection.ready && employeeBinding?.kind === 'model' ? employeeBinding.model : null;
  const liveNodes = running && p.runtime && p.runtime.runId === p.run?.runId ? p.runtime.nodes : null;
  const started = (kind: string) => p.draft.graph.nodes.filter(n => n.kind === kind).reduce((sum, n) => sum + (liveNodes?.[n.id]?.activations.length ?? 0), 0);
  const judged = outputRun?.evaluation && resultIsCurrent && outputRun.evaluation.outcome !== 'inconclusive' ? outputRun.evaluation : null;
  // 跟着任务走的关卡：引导在右侧一栏，别的关还是画布左上角的引导卡。
  // 第一关任务 1 要打一次招呼，收到回复才算接通；别的任务、别的关连上就算。
  const level = guidedLevel(p.levelId), guideAt = level ? guideProgress(p.draft.teachingState, level.tasks.length) : null, greets = Boolean(guideAt && level?.greet === guideAt.task);
  const connected = connection.ready && modelNodes.length > 0 && (!greets || Boolean(guideAt?.greeting)), connectedModel = connected ? employeeModel : null;
  const endpoint = (employeeBinding?.kind === 'model' ? employeeBinding : p.draft.connection).endpoint, service = serviceNameAt(endpoint);
  const authorization = p.draft.graph.bindings.map(b => b.kind === 'model' ? p.connections.handles.get(b.bindingId)?.snapshot().binding?.generation ?? '' : '').join('|');
  const saveGuide = (progress: GuideProgress, change: Partial<CanvasLearningDraft> = {}) => p.update({ ...change, teachingState: withGuide(change.teachingState ?? p.draft.teachingState, progress) }, Object.keys(change).length > 0);
  const greeting = useGreeting({ on: greets, said: guideAt?.greeting ?? null, demo: Boolean(demo?.active), save: said => { if (guideAt) { const { greeting: _old, ...rest } = guideAt; saveGuide(said ? { ...rest, greeting: said } : rest); } } });
  const record = outputRun && p.read.evidence?.runId === outputRun.runId ? p.read.evidence : null;
  const outcome = letterOutcome(outputRun, record?.modelCalls);
  const guided = useCanvasGuide({
    level, missed: greeting.missed, graph: p.draft.graph, groups: p.draft.editorState.groups ?? [], teachingState: p.draft.teachingState, history: p.draft.history.length, letter: p.draft.currentInput, tool: p.draft.tool.confirmed, connected, service, authorization,
    inspected: inspectedNode && !p.inspection?.old ? inspectedNode.kind : null,
    record, maxModelCalls: p.draft.maxModelCalls,
    completedRounds: p.catalog.teaching.completedRounds, cleared: p.historicalCompletion !== null && !p.draft.rewalking, running, run: outputRun, current: resultIsCurrent,
    unchecked: p.uncheckedRun !== '' && p.uncheckedRun === outputRun?.runId, explain: d => diagnosticText(d, p.draft), save: saveGuide,
    broken: brokenNodeId ? nodeName(p.draft, brokenNodeId) : '',
  });
  const guideStep = guided?.view.steps[guided.view.at]?.step;
  // 模块：现在进到了哪个里面，画布告诉这边；进去过、出来过的记进这个任务的进度。
  const canvasKey = `${p.workspaceId}:${p.levelId}:${p.generation}`;
  const [inside, setInside] = useState<ModuleKind | null>(null);
  const sight = { groups: p.draft.editorState.groups ?? [], marks: guided?.progress.seen ?? [] };
  useModuleMarks({ task: `${p.workspaceId}:${p.levelId}:${guideAt?.task ?? 0}`, opened: p.generation, steps: guided?.view.task.steps.map(step => moduleHelp(step.help)) ?? [], sight, inside, save: marks => { if (guided) saveGuide({ ...guided.progress, seen: [...guided.progress.seen ?? [], ...marks] }); } });
  lookKind.current = guideStep?.look ? guideStep.help.does === 'open' ? guideStep.help.kind : guideStep.look.also ?? null : null;
  const employeeLine = number === 1 ? null : canvasReaction({
    level: number, formal: Boolean(task), running, modelCalls: started('llm.call'), toolStarted: started('tools.execute') > 0,
    run: outputRun ? { status: outputRun.status, limitHit: outputRun.report?.diagnostics.some(d => d.code === 'MODEL_CALL_LIMIT') ?? false } : null,
    judgment: judged ? (judged.outcome === 'success' ? 'success' : 'failure') : null, completed: Boolean(judged?.methodCompleted),
  });
  const levelPassed = Boolean(p.progress?.methodCompleted || p.feedback?.result.judgment.methodCompleted);
  const scenes = useLevelScenes({ ...CANVAS_SCENES[number], vacant: number === 1, ready: !p.tutorialBlocked && !reading && !settings && !p.locked, passed: guided ? guided.progress.finished : levelPassed, replays, storageKey: demo?.active ? 'agent-learning-demo-story-seen' : undefined });
  // 进入有新组件的任务，剧情放完先一个组件一页介绍它（访谈记录意见 5）。看完，新组件在组件箱里闪一下。
  const intros = useComponentIntros({ due: guided ? introsDue(guided.view) : [], quiet: kind => Boolean(guided?.view.task.steps.some(step => step.meet?.includes(kind))), ready: !p.tutorialBlocked && !reading && !settings && !p.locked && !scenes.open, agent: number === 1 && guided?.view.number === 1 && guided.view.at >= 0, ports: kind => teachingIntroPorts(kind, portsShown) });
  // 收成一个模块，弹一次它的介绍。
  const moduleIntros = useModuleIntros({ documentKey: canvasKey, graph: p.draft.graph, groups: sight.groups, ready: !p.tutorialBlocked && !reading && !settings && !p.locked && !scenes.open && !intros.open, ports: module => modulePorts(module, { level: number, round: guided?.view.number ?? 1 }) });
  // 这一关新教的端口，介绍过要接的组件才在画布上露出来（第二关的“消息列表”）。
  // 第三关的执行端口要等看过“数据线和执行线”那张卡；画布上已经接着执行线，就一直在。
  const portsShown = guided ? portLevel(guided.level, number, guided.view.number, intros.met, { card: coachSeen('card-wires', false), wired: p.draft.graph.edges.some(edge => edge.kind === 'control') }) : number;
  const guideCard = <div className="workbench-guide" data-open={guideOpen}>
    <span className="workbench-guide-stage" title={taskContext}>{stageAt}/{stageTotal}</span>
    {guideOpen && <div className="workbench-guide-text"><strong title={goals[number - 1]}>{goals[number - 1]}</strong><span title={hint}>{hint}</span></div>}
    <button ref={taskTrigger} className="workbench-quiet" data-action="read-task" aria-haspopup="dialog" onClick={() => setReading(true)}>查看任务</button>
    <button className="icon-button" aria-label={guideOpen ? '收起引导' : '展开引导'} title={guideOpen ? '收起引导' : '展开引导'} aria-expanded={guideOpen} onClick={() => setGuideOpen(value => !value)}><Icon name={guideOpen ? 'chevronUp' : 'chevronDown'} size={15} /></button>
  </div>;
  // 回复出来以后，先留一会儿给人读，再响铃。
  const arrival = useArrival({ model: guided ? connectedModel : null, ready: !greeting.reading && !p.tutorialBlocked && !reading && !settings && !p.locked && !scenes.open && !intros.open && !moduleIntros.open });
  // 任务做完，在屏幕中间弹完成页（访谈记录意见 6）。只在这次打开页面时刚做完才弹，导入不弹；剧情和介绍放完再弹。
  const taskDone = Boolean(guided && guided.view.at < 0), doneNumber = guided?.view.number ?? 0;
  const [doneOpen, setDoneOpen] = useState<number | null>(null), wasDone = useRef<{ key: string; done: boolean } | null>(null);
  useEffect(() => {
    const key = `${p.levelId}:${doneNumber}`, before = wasDone.current;
    wasDone.current = { key, done: taskDone };
    if (taskDone && before?.key === key && !before.done && guided?.view.task.stamp.length) setDoneOpen(doneNumber);
  }, [p.levelId, doneNumber, taskDone]);
  const doneTask = guided && taskDone && doneOpen === doneNumber ? guided.view.task : null;
  const doneReady = !p.tutorialBlocked && !reading && !settings && !scenes.open && !intros.open && !moduleIntros.open && !arrival.open;
  // 步骤上的卡片和“看这里”的气泡（guide-popups-spec.md）。别的弹窗都关了、没在运行才出。
  const seeStep = (id: string) => {
    if (guided && !guided.progress.seen?.includes(id)) saveGuide({ ...guided.progress, seen: [...guided.progress.seen ?? [], id] });
    // 本段试跑已经看完，让出右边一栏，显示下一段为什么要改线。
    if (guided?.view.section && guideStep?.help.does === 'results') setResultsOpen(false);
  };
  const written = useWritten();
  // 要看的那块开着没有：运行结果，或者那种组件的“本轮详情”。记录还在读就再等等。
  const lookShown = !guideStep?.look ? null : guideStep.help.does === 'results' && resultsShown ? outputRun?.report ? 'ready' : null
    : detailsShown && !p.inspection?.old && inspectedNode?.kind === lookKind.current && shownTab === 'latest' && detailView!.status !== 'loading' ? detailView!.status === 'executed' ? 'ready' : 'unread' : null;
  // 这次运行没跑到要看的第几次，就不强求切过去。
  const lookTurn = guideStep?.look?.turn, turnShown = lookTurn && (detailView?.activations.length ?? 0) < lookTurn ? lookTurn : shownTurn && shownTurn.nodeId === inspectedNode?.id && shownTurn.runId === (outputRun?.runId ?? null) ? shownTurn.ordinal : null;
  const popups = useStepPopups({ step: guideStep, ready: doneReady && !doneTask && !running && !guided?.trouble, running, inside: inside !== null, root, shown: lookShown, turn: turnShown, staff: staffName, record, seen: seeStep });
  const guide = guided ? null : <div className="workbench-story"><EmployeeCard model={employeeModel} reaction={employeeLine} />{guideCard}</div>;
  // 选好员工、做完一个任务，就把详情和结果都让开，露出完整的引导。
  const clearRail = () => leaveDetails(() => { p.closeInspection(); setResultsOpen(false); });
  const wasArriving = useRef(false);
  useEffect(() => { if (wasArriving.current && !arrival.open) clearRail(); wasArriving.current = arrival.open; }, [arrival.open]);
  const [guideHidden, setGuideHidden] = useState(false);
  // 右边的引导、详情、结果浮在画布上（experience-interview.md 第四节第 12 条）：告诉画布它盖住多宽，适配和定位好避开。
  const railInset = useRailInset(Boolean(guided) && (detailsShown || resultsShown || !guideHidden));
  // 这一步要打开某个组件的详情：在画布上把它圈出来（第 13 条）。已经打开了、正在运行、卡住了、任务做完了，就不圈。
  const spotStep = guided && !running && !taskDone && !guided.trouble ? stepSpot(guided.view.steps[guided.view.at]?.step) : null;
  const spotNodeId = spotStep ? p.draft.graph.nodes.find(node => node.kind === spotStep.kind)?.id : undefined;
  const spot = spotStep && spotNodeId && !(detailsShown && p.inspection?.nodeId === spotNodeId) ? { nodeId: spotNodeId, tab: spotStep.tab, label: spotStep.label } : null;
  spotted.current = spot;
  // 要动手的地方和人不在一层：先圈该进的模块，或者“回到上一层”。
  const layer = guided && !running && !taskDone && !guided.trouble ? layerCall(guideStep, p.draft.graph, sight, inside) : null;
  // 收成模块那一步：要点的几样一起圈，点中一个少一个。这一步不用打开组件，双击哪一页照旧。
  const collecting = guided && !running && !taskDone && !guided.trouble && !layer ? moduleHelp(guideStep?.help) : undefined;
  const picks = collectSpots(collecting, p.draft.graph, p.draft.editorState.selectedNodeIds);
  // 选齐了，圈都没了，就在“收成模块”按钮上挂牌子（第四轮走查第 8 条）。
  const moduleCallKey = JSON.stringify(collectHint(collecting, p.draft.graph, p.draft.editorState.selectedNodeIds));
  // 演示里刚替他写进去的组件先圈一会儿。它的详情开着就不圈，字就在眼前。
  const marked: readonly CanvasSpot[] = written.spot && !(detailsShown && p.inspection?.nodeId === written.spot.nodeId) ? [written.spot] : layer ? [layer] : spot ? [spot] : picks;
  const markedKey = JSON.stringify(marked.map(({ nodeId, label, pick }) => ({ nodeId, label, ...(pick ? { pick } : {}) })));
  const surroundings = useMemo(() => ({ sideInset: railInset, spotlight: JSON.parse(markedKey) as CanvasSpot[], moduleHint: JSON.parse(moduleCallKey) as ReturnType<typeof collectHint> }), [railInset, markedKey, moduleCallKey]);
  // 卡住了时那个“打开 LLM Call 的设置”开的就是这一页：已经开着，就不放按钮。
  const modelSettingsOpen = detailsShown && !p.inspection?.old && p.inspection?.nodeId === modelNodes[0]?.id && shownTab === 'configuration';
  const openModel = (tab: ComponentDetailsTab) => { const node = modelNodes[0]; if (node) { setResultsOpen(false); inspect(node.id, tab); } };
  // 这次跑通的练习里的信和回信。不是这个任务这一轮跑通的，就没有。
  const latestAnswer = (): Message[] | null => {
    const run = outputRun, content = p.evidence?.modelCalls[0]?.response.message.content;
    if (!guided || typeof guided.view.task.run !== 'number' || !run?.evaluation?.teachingPassed || run.target.kind !== 'teaching' || run.target.round !== p.draft.round || typeof content !== 'string' || !content.trim()) return null;
    return [{ role: 'user', content: run.target.currentInput }, { role: 'assistant', content }];
  };
  /** 存下这次的问答，再把第 1 到第 through 轮的问答放进聊天记录。缺了哪一轮就只存不放。 */
  const remembered = (through: number): Partial<CanvasLearningDraft> => {
    const answer = latestAnswer(), teachingState = answer ? withAnswer(p.draft.teachingState, p.draft.round, answer) : p.draft.teachingState;
    const history = historyThrough(savedAnswers(teachingState), through);
    return { teachingState, ...(history ? { history } : {}) };
  };
  /** 前面最近一个要运行的任务是第几轮。 */
  const roundsBefore = () => { const runs = guided?.level.tasks.slice(0, guided.progress.task - 1).map(task => task.run).filter((run): run is number => typeof run === 'number') ?? []; return runs.length ? Math.max(...runs) : 0; };
  // 走到“先照现在的样子跑一次”那一步时，跑完的那次记下来，留给后面对照。只认用这一步的信跑的。
  const trialStep = guided?.view.steps[guided.view.at]?.step.trial;
  const trialLetter = trialStep ? trialStep.letter?.text ?? guided?.view.task.letter?.text ?? p.draft.currentInput : null;
  useEffect(() => {
    const run = outputRun;
    if (!trialStep || !run || run.status !== 'completed' || !run.report || run.target.kind !== 'teaching' || run.target.currentInput !== trialLetter) return;
    if (readTrials(p.draft.teachingState)[trialStep.key]) return;
    p.update({ teachingState: withTrial(p.draft.teachingState, trialStep.key, { runId: run.runId, text: outputText(run.report.outputs) }) }, false);
  }, [outputRun?.runId, outputRun?.status, Boolean(outputRun?.report), trialStep?.key]);
  const guideAct = (action: GuideAction) => {
    if (!guided) return;
    if (action === 'ring') arrival.ring();
    else if (action === 'letter') { if (trialLetter !== null) p.update({ caseId: null, currentInput: trialLetter }, true); }
    else if (action === 'remember') { const change = remembered(roundsBefore()); p.update(change, true); }
    else { saveGuide({ ...guided.progress, finished: true }); clearRail(); }
  };
  const enterNextLevel = () => { const id = levelAfter(p.levelId); if (id) p.onNext(id); };
  const guideNext = (extra: Partial<CanvasLearningDraft> = {}) => {
    if (!guided) return;
    const next = guided.progress.task + 1;
    if (next > guided.level.tasks.length) { enterNextLevel(); return; }
    // 没按“放进聊天记录”也先把问答存着，下一个任务里一按就能补上。
    const answer = latestAnswer(), teachingState = extra.teachingState ?? (answer ? withAnswer(p.draft.teachingState, p.draft.round, answer) : p.draft.teachingState);
    saveGuide({ task: next, finished: false }, { ...extra, ...taskTarget(guided.level, next, p.catalog.taskSet), teachingState }); clearRail();
    // 上一个任务里双击过的那张还选中着：清掉，不然照提示按住 Shift 点它，反而点掉了。和自己点一下空白处一样，不占撤销。
    const { graph, editorState } = p.draft; if (editorState.selectedNodeIds.length || editorState.selectedEdgeIds.length) p.onChange({ graph, editorState: { ...editorState, selectedNodeIds: [], selectedEdgeIds: [] } }, false, 'selection');
  };
  /** 做完以后往下走。该放进聊天记录的先放好（第 12 条），不再另外给一个“不放、直接走”。 */
  const guideOnward = () => { const task = guided?.view.task; guideNext(task?.keep && typeof task.run === 'number' ? remembered(task.run) : {}); };
  // 通关以后可以写自己的信。打了字才换掉客人的信，全删掉又换回来；通关以前怎么都改不了来信。演示里只有预设的回复，不给写。
  const mayWrite = Boolean(guided?.progress.finished) && !demo?.active, ownLetter = mayWrite && !p.draft.caseId;
  const writeLetter = (text: string) => { if (guided && mayWrite) p.update(text ? { caseId: null, currentInput: text } : { caseId: p.catalog.taskSet.cases[0]!.caseId, currentInput: guided.level.tasks.find(item => typeof item.run === 'number')?.letter?.text ?? '' }); };
  const currentLetter = task ? String(task.input.task.currentInput) : p.draft.currentInput, letterFormat = ownLetter ? undefined : guided?.view.letter?.format;
  // 当前任务里排在“运行”前面、还没做到的那一步。有的话先别运行。没接通才说接电话线；步骤都做完了的（导入、不用运行的任务），下一步就是进下一个任务。
  const stepFirst = guided && `先做这一步：${guided.view.steps[guided.view.at]?.step.text ?? `点“${onwardLabel(guided.level, guided.view.number, '')}”`}`;
  const beforeRun = guided && (ownLetter && !p.draft.currentInput.trim() ? '信还是空的，先写几句' : trialStep ? trialLetter !== p.draft.currentInput ? stepFirst : '' : guided.view.task.run === undefined ? connected ? stepFirst : '先接通电话线' : guided.view.at >= 0 && guided.view.at < guided.view.steps.findIndex(item => item.step.id === 'run') && guided.view.steps[guided.view.at]!.step.help.does !== 'run' ? stepFirst : '');
  const saveTrouble = p.saving !== '已保存' && p.saving !== '保存中…';
  const guidedStatus = !guided ? null : saveTrouble ? p.saving : running ? '运行中…' : guided.trouble ? guided.trouble.note ? `没打通 · ${guided.trouble.note.split(' · ')[0]}` : guided.trouble.title : insufficient ? '运行记录读不全' : p.selection?.phase === 'not-started' || p.selection?.phase === 'unknown' ? p.notice : outputRun && Object.values(readTrials(p.draft.teachingState)).some(trial => trial.runId === outputRun.runId) ? '跑完了，这一次不核对' : ownLetter ? '自己写的信 · 不核对' : guided.progress.finished ? '这一关通关了' : guided.passed ? outcome.status : '';
  const stepHelp = useStepHelp({
    step: demo?.active && guided ? guided.view.steps[guided.view.at]?.step : undefined, graph: p.draft.graph, sight, root, canvas: p.canvasTransaction,
    blocked: p.locked || running || connection.busy || scenes.open || intros.open || moduleIntros.open || arrival.open || popups.open, loose: modelNodes.find(node => !p.connections.handles.get(String(node.config.bindingId))?.snapshot().ready)?.id ?? (connected ? null : modelNodes[0]?.id ?? null),
    staff: staffName, open: (nodeId, tab, turn) => { setResultsOpen(false); inspect(nodeId, tab, false, turn); }, hire: arrival.hire, start: () => { if (trialLetter !== null && trialLetter !== p.draft.currentInput) guideAct('letter'); else startRun(); }, finish: () => guideAct('finish'), remember: () => guideAct('remember'),
    results: () => leaveDetails(() => { p.closeInspection(); setResultsOpen(true); }), read: popups.read,
    defineTool: () => changeTool({ description: REFERENCE_TOOL.description, parameterType: 'string', required: true, parameterDescription: REFERENCE_TOOL.url }, true),
    settle: leaveDetails, wrote: written.show,
  });
  // 没运行过之前，问题只列编译时查出来的；运行以后的毛病由引导来说，不重复列。
  const shownDiagnostics = guided && p.selection?.phase !== 'not-started' ? quantityDiagnostics : visibleDiagnostics;
  // 前后对照：这封信先前跑过的那次，和这一次。先前那次就是这一次的话不对照。
  const compareSpec = guided?.view.task.compare, comparedLetter = guided?.view.task.letter?.text;
  // 先前那次可能是在前面的关跑的（第四关任务 1 拿第三关没查资料那次来比）：去那一关的草稿里取。
  const compareFrom = compareSpec?.from, [earlierState, setEarlierState] = useState<{ level: string; state: JsonObject } | null>(null);
  useEffect(() => {
    if (!compareFrom) return;
    let left = false;
    void p.store.load(p.workspaceId, compareFrom).then(value => { if (!left) setEarlierState({ level: compareFrom, state: value?.teachingState ?? {} }); }, () => undefined);
    return () => { left = true; };
  }, [compareFrom, p.workspaceId]);
  const earlier = compareSpec && compareFrom && earlierState?.level === compareFrom ? trialRun(earlierState.state, compareSpec.letter) : null;
  // 那一关没有，就看这一关的草稿里备没备：演示里直接点进第四关时有。
  const before = earlier ?? (compareSpec ? trialRun(p.draft.teachingState, compareSpec.letter) : null);
  // 第四关先用同一封信试跑直线。取回的原文不和第三关的回信作对照。
  const logging = outputRun?.method.levelId === 'build-loop' && readTrials(p.draft.teachingState)['round-log']?.runId === outputRun.runId;
  const compare = compareSpec && outputRun && !logging && before?.runId !== outputRun.runId && (outputRun.target.kind !== 'teaching' || !comparedLetter || outputRun.target.currentInput === comparedLetter) ? { before: compareSpec.before, after: compareSpec.after, was: before?.text ?? null, missing: compareSpec.missing ?? '导入时没试', ...(compareSpec.empty ? { empty: compareSpec.empty } : {}), ...(compareSpec.source ? { source: compareSpec.source } : {}) } : undefined;
  const answerModel = outputRun?.method.canonicalSolution.bindings.find(b => b.kind === 'model')?.model ?? null;
  const doneLast = Boolean(guided && !guided.level.tasks[guided.view.number]), nextLevel = `进入第${'一二三四五'[number]}关`;
  const doneDialog = guided && doneTask && doneReady && <TaskDoneDialog title={doneLast ? '这一关通关了' : `${taskName(guided.level, doneNumber)} 完成`} stamp={doneTask.stamp} last={doneLast} learned={doneTask.learned} onward={{ label: onwardLabel(guided.level, doneNumber, nextLevel), run: guideOnward }} {...(doneLast ? { lead: <AgentProgress level={number} /> } : {})}
    compare={<>{guided.view.steps.map(({ step, note }) => note && <section key={step.id}><h3>{step.text}</h3><StepNote note={note} /></section>)}{doneLast && !demo?.active && <p className="guide-free">还想聊两句？先留在这里，双击“本轮用户消息”，写一封自己的信，随便试，不影响成绩。</p>}</>}
    {...(doneTask.run !== undefined && outputRun?.report?.outputs ? { replyTitle: outcome.title, reply: <><GuestLetterText label={ownLetter ? '您的信' : '来信'} text={currentLetter} format={letterFormat} /><LetterReply run={outputRun} model={answerModel} modelCalls={p.evidence?.modelCalls} compare={compare} /></> } : {})} close={() => setDoneOpen(null)} />;
  // 第四关导入叫人在“看全文”里找写着另一份资料的那句：只在这一步标亮它，运行结果和“本轮详情”里都标。
  const reference = guideStep?.id === 'find-reference' ? referencePassage(record) : null;
  const passage = reference ? { text: reference } : null;
  // 任务 2 可以自己翻，也可以选“找网址”。只给本次运行、模型第 2 次调用的详情，结果栏不跟着变。
  const second = guideStep?.id === 'see-second' && lookShown === 'ready' && turnShown === 2 ? secondRequestPassage(record) : null;
  const detailPassage = second ? { text: second, action: '在第一份资料里找网址' } : passage;
  const letterResults = <PassageToFind.Provider value={passage}><LetterResults {...(compare ? { compare } : {})} run={outputRun} record={record} label={ownLetter ? '您的信' : '来信'} letter={currentLetter} format={letterFormat} model={answerModel} {...(outputRun && p.evidence ? { modelCalls: p.evidence.modelCalls } : {})} running={running} arrived={Boolean(guided?.view.steps[guided.view.at]?.swapped)} explainTokens={guided?.view.task.run === 'final'} inspectModel={() => openModel('latest')}><CanvasReset locked={p.locked || connection.busy || p.saving === '保存中…'} clear={p.clear} restore={p.restore} undoCarry={p.draft.beforeCarry ? p.uncarry : undefined} /></LetterResults></PassageToFind.Provider>;
  // 画布上给这个组件标了“需检查”或“执行失败”的那几条，打开详情就列出来：是哪条、怎么改（experience-interview.md 第四节第 9 条）。
  const inspectedIssues: ComponentIssue[] = !p.inspection || p.inspection.old ? [] : visibleDiagnostics.filter(d => d.nodeId === p.inspection!.nodeId && d.severity === 'error').map(d => {
    if (d.source === 'configuration' || d.source === 'solution') return { run: false, judged: resultIsCurrent && Boolean(p.run?.evaluation) && p.diagnostics.includes(d), text: diagnosticText(d, p.draft) };
    const said = runTrouble([d], service, false, item => diagnosticText(item, p.draft));
    return { run: true, title: said.title, text: said.text, steps: said.steps };
  });
  const details = p.inspection && detailView && <PassageToFind.Provider value={detailPassage}><ComponentDetails presentation="panel" request={turnRequest ? { ...p.inspection, turn: turnRequest.turn, turnStamp: turnRequest.stamp } : p.inspection} onTabChange={tab => { panelTab.current = tab; setShownTab(tab); }} onTurnChange={ordinal => setShownTurn({ nodeId: p.inspection!.nodeId, runId: detailView.run?.runId ?? null, ordinal })} onDirtyChange={dirty => { detailsDirty.current = dirty; }} saver={detailsSave} issues={inspectedIssues} leavePrompt={leave ? { reason: leave.reason, discard: () => { detailsDirty.current = false; setLeave(null); leave.run(); }, stay: () => setLeave(null) } : null} documentKey={p.detailKey} nodeId={p.inspection.nodeId} document={{ ...p.draft, connectionSelections: selections }} shared={{ limits, target: p.target, inputSourceLabel: task ? '正式题' : '练习', toolDeclarationSource: 'shared' }} locked={p.locked || connection.busy} view={detailView} initialTab={p.inspection.tab} {...(guided ? { letter: { title: ownLetter ? '您写的信' : '这次的来信', scope: mayWrite ? number === 2 ? '写自己的信不会带上客人的旧记录。请写全寄到哪里、每周几次、每次几封。' : '通关了，可以写自己的信' : '客人写的，不能改', text: currentLetter, history: taskView.history, ...(mayWrite ? { write: { label: '写自己的信', run: () => openShared('input') } } : {}) } } : {})} {...(p.inspection.old ? { readContext: '这是以前的一次运行记录。' } : {})} {...(inspectedHandle && inspectedNode && p.connections.ready ? { connection: { controller: inspectedHandle, registry: p.connections.registry, commit: p.commitConnection, rejected: !greeting.missed && guided?.trouble?.kind === 'credential', greeting: greeting.desk, consumers: (savedId: string) => p.draft.graph.nodes.filter(node => p.connections.registry.consumers(savedId).includes(String(node.config.bindingId))).map(node => modelName(node.id)), prepareImport: async () => {
      const id = String(inspectedNode.config.bindingId), shared = p.draft.graph.nodes.filter(node => node.kind === 'llm.call' && node.config.bindingId === id).length > 1;
      if (!shared) return inspectedHandle;
      const candidate = p.connections.ensure(newBindingId(), { connection: inspectedHandle.snapshot().connection, preference: { savedConnectionId: null, autoRestore: false } }); await candidate.initialize(p.sessionId); return candidate;
    }, releaseImport: async (handle: CanvasConnectionController) => { await handle.cancelImport(); if (!p.draft.graph.bindings.some(binding => binding.bindingId === handle.bindingId)) { await p.connections.registry.remove(handle.bindingId); p.connections.handles.delete(handle.bindingId); } } } } : {})} onRequestCommit={p.commitConfiguration} onRequestSharedSettings={openShared} onReadContent={(id, ref) => p.reader.readContent(id, ref)} onLocateNode={id => p.locate({ nodeId: id })} onRemoveEdge={id => p.update(removeFromCanvas(p.draft, [], [id]))} {...(guided && inspectedNode && intros.has(inspectedNode.kind) ? { onIntro: () => intros.show(inspectedNode.kind) } : {})} onClose={() => leaveDetails(p.closeInspection)} /></PassageToFind.Provider>;
  return <section ref={root} onMouseDownCapture={blockDialogClickThrough} onClickCapture={blockDialogClickThrough} onDoubleClickCapture={blockDialogClickThrough} inert={p.interactionSuspended || p.migrationSaving} className="canvas-workbench" data-task-key={scopeKey(p.scope)} aria-label={`${titles[number - 1]}工作台`}>
    <BarPortal slot={p.barSlot}><header className="workbench-heading" inert={p.interactionSuspended || p.migrationSaving}><fieldset className="workbench-bar" disabled={Boolean(p.externalLocked)}>
      <div className="workbench-title"><span>第 {number} 关</span><Icon name="chevronRight" size={14} /><h1 title={taskTitle}>{titles[number - 1]}</h1></div>
      {guided ? <>
        <div className="workbench-stage" title={guided.view.task.title}><span className="workbench-stage-bars" aria-hidden="true">{guided.level.tasks.map((item, index) => <i key={item.title} data-done={index + 1 <= guided.view.number} data-passed={index + 1 < guided.view.number || index + 1 === guided.view.number && guided.view.at < 0} />)}</span><small>{guided.level.tasks[0]?.intro && guided.view.number === 1 ? '导入' : `任务 ${taskPosition(guided.level, guided.view.number)}`}</small></div>
        <div className="workbench-status" role="status" aria-live="polite" data-trouble={guided.trouble !== null || saveTrouble}><strong title={guidedStatus ?? ''}>{guidedStatus}</strong></div>
        <div className="workbench-actions">{running ? <button className="workbench-stop" onClick={p.stop}><Icon name="stop" size={13} />停止</button> : <button ref={runButton} className="primary" title={runReason || beforeRun || (connected ? '运行（Ctrl+Enter）' : '先接通电话线')} disabled={Boolean(runReason || beforeRun) || p.locked || connection.busy || !connected} onClick={startRun}><Icon name="play" size={13} />运行</button>}</div>
      </> : <>
      <div className="workbench-stage" title={taskContext}><span className="workbench-stage-bars" aria-hidden="true">{Array.from({ length: stageTotal }, (_, index) => <i key={index} data-done={index < stageAt} />)}</span><small>{task ? '正式题' : '练习'} {stageAt}/{stageTotal}</small></div>
      <label className="workbench-task"><span>任务</span><select disabled={p.locked || connection.busy} aria-label="选择任务" value={p.draft.caseId ?? 'teaching'} onChange={e => p.update({ caseId: e.target.value === 'teaching' ? null : e.target.value })}><option value="teaching">练习</option>{p.catalog.taskSet.cases.map(c => <option key={c.caseId} value={c.caseId} disabled={!p.catalog.teaching.readyForCases}>{c.title} {p.progress?.acceptedCases.some(a => a.case.caseId === c.caseId) ? '✓' : ''}</option>)}</select></label>
      <div className="workbench-progress" aria-live="polite"><strong>已通过 {passed}/{required} 题</strong><span>{p.progress?.methodCompleted ? (p.progress.origin === 'test' ? '✓ 本关完成（测试）' : '✓ 本关通关') : p.historicalCompletion ? '有上次通过的方案' : '还没过关'}</span><small>{p.saving}</small></div>
      <div className="workbench-status" role="status" aria-live="polite"><strong>{insufficient ? '运行记录不完整，无法评测' : phaseLabel}</strong>{p.run?.evaluation && <span className={p.run.evaluation.outcome === 'success' ? 'workbench-accepted' : 'workbench-rejected'}>{savedJudgmentLabel(p.run.evaluation.outcome, resultIsCurrent, Boolean(task))}</span>}<span className="workbench-notice" title={outputTokenReason || displayedNotice}>{outputTokenReason || displayedNotice}</span></div>
      <div className="workbench-actions">{running ? <button className="workbench-stop" onClick={p.stop}><Icon name="stop" size={13} />停止</button> : <button ref={runButton} className="primary" title={runReason || (unconnectedModel ? '先双击 LLM Call 连接模型' : number === 3 && !guided && !p.draft.tool.confirmed ? '先确认工具定义' : '运行（Ctrl+Enter）')} disabled={Boolean(runReason) || p.locked || connection.busy || !connection.ready || (number === 3 && !guided && !p.draft.tool.confirmed) || Boolean(p.plugin?.canRun?.(p.context)) } onClick={startRun}><Icon name="play" size={13} />运行</button>}<button ref={p.evaluationButton} aria-label="评测本次结果" disabled={Boolean(evaluateReason)} title={evaluateReason || '检查这次结果是否达标（不会再调用模型）'} onClick={p.evaluate}>评测</button></div>
      </>}
      <button ref={settingsTrigger} className="icon-button" data-open-settings="limits" aria-label="运行设置" title="运行设置" onClick={() => openShared('limits')}><Icon name="sliders" /></button>
      {p.tutorialEntry}
    </fieldset></header></BarPortal>
    {p.budgetNotice(nodeId => inspect(nodeId))}
    <CanvasSurroundings.Provider value={surroundings}>
    <div className="workbench-body"><main className="workbench-main">

    {shownDiagnostics.length > 0 && <details className="workbench-diagnostics" open={diagnosticsOpen} onToggle={event => setDiagnosticsOpen(event.currentTarget.open)}><summary role="alert">{shownDiagnostics.length} 个问题，点一条可以定位到组件</summary><div>{shownDiagnostics.map((d, i) => <button key={i} data-singleton={d.code === 'TEACHING_SINGLETON' ? true : undefined} onClick={() => openProblem(d)}>{diagnosticText(d, p.draft)}{showDevInfo && <small>{d.code} · {d.nodeId} · {d.path.join('.')} · {d.message}</small>}</button>)}</div></details>}
    {insufficient && <p className="workbench-observation" role="status">没能读到这次运行的记录。<button onClick={p.retryObservation}>重新读取运行状态</button></p>}
    {(p.read.phase === 'error' || p.read.evidenceState === 'error') && <p className="workbench-observation" role="status">读取运行记录失败。<button onClick={p.retryObservation}>重新读取运行状态</button></p>}
    {p.read.phase !== 'error' && p.read.evidenceState !== 'error' && p.runtime && p.runtime.connection !== 'connected' && <p className="workbench-observation" role="status">{p.runtime.connection === 'disconnected' ? '暂时看不到运行进度。' : '正在重新连接运行进度…'}{p.runtime.connection === 'disconnected' && <button onClick={p.retryObservation}>重新读取运行状态</button>}</p>}
    <div className="workbench-canvas" onPointerDownCapture={closeReaders} onFocusCapture={closeReaders}><ModulePortFaults.Provider value={faults}><TeachingCanvas {...(guided ? { round: guided.view.number, shelfNote: guided.level.shelfNote(guided.view.number), freshKinds: guided.view.task.fresh, flashKinds: intros.flash, onFlashed: intros.flashed, hintWire: stepWire(guided.view.steps[guided.view.at]?.step, p.draft.graph), kindNotes: guided.trouble?.note ? { 'llm.call': guided.trouble.note } : connected ? {} : { 'llm.call': connection.ready ? '还没打通，双击设置' : '模型未连接，双击设置' }, placements: guided.level.placements, portLevel: portsShown, unlockedKinds: guided.view.task.opens } : { guide, guideInset: STORY_GUIDE_INSET })} toolbarEnd={resultsToggle} inspectedNodeId={detailsShown ? p.inspection!.nodeId : null} sidePanelOpen={detailsShown || resultsShown || Boolean(guided && !guideHidden)} decorationVisible={decoration} {...(p.runtime ? { runtime: p.runtime } : {})} interactionSuspended={Boolean(p.interactionSuspended || p.migrationSaving)} transactionRef={p.canvasTransaction} onInspectNode={inspect} documentKey={canvasKey} level={number} onModuleChange={setInside} {...(p.plugin?.unlockedKinds ? { unlockedKinds: p.plugin.unlockedKinds(p.context) } : {})} budgetPolicy={p.draft.budgetPolicy ?? CANVAS_LEGACY_BUDGET} graph={p.draft.graph} editorState={p.draft.editorState} connectionSelections={selections} semanticLocked={p.locked || connection.busy} diagnostics={visibleDiagnostics} {...(p.location ? { location: p.location } : {})} {...(p.runtime && p.run && p.evidence ? { observation: { runId: p.run.runId, status: p.run.status, sourceMap: p.run.sourceMap, evidence: p.evidence } } : {})} onChange={(next, change) => p.onChange(next, change.semantic, change.reason)} createConfig={component => component.kind === 'tools.define' ? { tools: [toolParts(p.draft).declaration] } : component.kind === 'tools.execute' ? { bindings: [{ name: 'read_webpage', bindingId: 'webpage', parameters: toolParts(p.draft).schema }] } : component.kind === 'llm.call' ? { ...defaultConfig(component.kind, p.draft.graph.bindings.find(binding => binding.kind === 'model')?.bindingId), maxOutputTokens: NEW_MODEL_OUTPUT_TOKENS, requiredCapabilities: number >= 3 ? ['streaming', 'toolCalls'] : ['streaming'] } : defaultConfig(component.kind, p.draft.graph.bindings.find(binding => binding.kind === 'model')?.bindingId)} /></ModulePortFaults.Provider></div>
    </main>{guided && written.toast(railInset)}{guided ? <GuideRail level={guided.level} view={guided.view} trouble={guided.trouble} settingsOpen={modelSettingsOpen} model={connectedModel} service={service} ownLetter={ownLetter} reaction={ownLetter && !running && !guided.trouble ? null : guided.reaction} running={running} help={stepHelp} nextLevel={nextLevel} act={guideAct} onward={guideOnward} showCard={popups.showCard} fix={kind => { if (kind === 'connection') openModel('configuration'); else if (kind === 'limits') openShared('limits'); else if (kind === 'component') { if (brokenNodeId) { if (moduleHolding(sight.groups, brokenNodeId)) p.locate({ nodeId: brokenNodeId }); setResultsOpen(false); inspect(brokenNodeId, 'latest'); } } else p.check(); }} replayOpening={() => setReplays(count => count + 1)} {...(taskDone && guided.view.task.stamp.length ? { reopenDone: () => setDoneOpen(doneNumber) } : {})} onHidden={setGuideHidden} panel={detailsShown ? details : resultsShown ? <ResultRail open onClose={closeResults}>{letterResults}</ResultRail> : null} /> : <><ResultRail open={resultsShown} onClose={closeResults}><RunResults key={scopeKey(p.scope)} run={outputRun} {...(outputRun && p.evidence ? { modelCalls: p.evidence.modelCalls } : {})} showContext={number >= 2} question={task ? String(task.input.task.currentInput) : p.draft.currentInput} phase={p.run && !outputRun ? '问题改了，需要重新运行' : phaseLabel}
      reason={evaluateReason} historical={historical} historyReason={historyReason} evaluateHistory={p.evaluateHistory}
      readOld={noAttempt || !resultIsCurrent} inspect={inspectRunOutput}
      locked={p.locked || connection.busy || p.saving === '保存中…'} clear={p.clear} restore={p.restore} /></ResultRail>{details}</>}
    </div>
    </CanvasSurroundings.Provider>
    {reading && !guided && !p.interactionSuspended && <TaskReader title={taskTitle} context={taskContext} goal={goals[number - 1]!} requirements={taskView.requirements} expected={taskView.expected} hint={hint} onClose={closeTask}
      input={<><small>{taskView.source}</small><pre data-task-input>{taskView.input || '还没有填写问题'}</pre>
        {Array.isArray(taskView.history) && <><small>{task ? '题目给出的之前的对话（固定）' : `之前加入的对话 · ${taskView.history.length} 条`}</small>{taskView.history.length ? <div data-task-history><MessageList messages={taskView.history} /></div> : <p>没有之前的对话。</p>}</>}
      </>} actions={<>
        <button data-reader-action="input" onClick={() => openShared('input')}>{task ? '查看这道题的问题和历史' : '修改问题和历史'}</button>
        {number >= 3 && <button data-reader-action="tools" data-open-settings="tools" onClick={() => openShared('tools')}>编辑工具定义{!p.draft.tool.confirmed && '（还没确认）'}</button>}
        {!task && p.draft.round === p.catalog.teaching.totalRounds && p.catalog.teaching.readyForCases && <button disabled={p.locked} onClick={() => { p.update({caseId:p.catalog.taskSet.cases[0]!.caseId}); closeTask(); }}>开始做正式题</button>}
        {p.onTutorial && <button data-reader-action="tutorial" disabled={p.tutorialBlocked} onClick={() => { setReading(false); returnToTask.current = 'tutorial'; p.onTutorial?.(topic); }}>查看这一步的教学</button>}
        <button data-reader-action="story" disabled={p.tutorialBlocked} onClick={() => { closeTask(); setReplays(count => count + 1); }}>重看开场</button>
      </>} />}
    {settings === 'input' && guided
      ? <LetterEditor ref={settingsLeaving} value={ownLetter ? p.draft.currentInput : ''} disabled={p.locked} readOnly={!mayWrite}
          example={number === 3 ? { text: TOOL_LETTERS.mailing.text, url: STATION_CABINET.mailing.url } : undefined} change={writeLetter} close={closeSettings} />
      : settings && <dialog ref={settingsLeaving} className="task-settings-dialog ui-dialog" aria-labelledby={settingsTitle} onCancel={event => { event.preventDefault(); closeSettings(); }}>
        <DialogHeader id={settingsTitle} icon={settings === 'input' ? 'mail' : settings === 'tools' ? 'component' : 'sliders'}
          title={settings === 'input' ? (task ? '这道题的问题和历史（只读）' : '练习用的问题和历史') : settings === 'tools' ? '工具定义' : '运行设置'} close={closeSettings}>
          {settings === 'tools' && guided && <ToolTour dialog={settingsDialog} confirmed={p.draft.tool.confirmed} />}
        </DialogHeader>
      {settings === 'limits' && <RunSettings limits={limits} maxModelCalls={p.draft.maxModelCalls} locked={p.locked} models={modelNodes.map(node => ({ id: node.id, name: modelName(node.id), ready: Boolean(p.connections.handles.get(String(node.config.bindingId))?.snapshot().ready) }))} openModel={id => { setSettings(null); inspect(id); }} outputErrors={outputTokenReason ? invalidOutputTokenNodes(p.draft.graph, outputTokenLimit).map(node => ({ id: node.id, name: modelName(node.id), current: String(node.config.maxOutputTokens) })) : []} outputLimit={outputTokenLimit} connectionMessage={p.connections.message} connectionsReady={p.connections.ready} retryConnections={p.connections.retry} changeModelCalls={value => p.update({ maxModelCalls: value })} />}
      {settings === 'input' && !guided && <div data-settings="input">{p.plugin && !task ? p.plugin.render(p.context) : <><label>本轮用户消息<textarea aria-label="本轮用户消息" readOnly={Boolean(task)} disabled={p.locked} value={task ? String(task.input.task.currentInput) : p.draft.currentInput} onChange={e => p.update({ currentInput: e.target.value })} /></label>{number >= 2 && <details><summary>{task ? '题目给出的之前的对话（只读）' : `之前加入的对话 · ${p.draft.history.length} 条`}</summary>{task ? <MessageList messages={task.input.task.history} empty="这道题没有之前的对话。" /> : !p.draft.history.length && <p>还没有加入对话。练习通过后，点下面的按钮把这次问答加进来。</p>}{!task && p.draft.history.map((message, index) => <label key={index}>{message.role === 'user' ? '用户' : message.role === 'assistant' ? '模型' : message.role}<textarea aria-label={`历史消息 ${index + 1}`} disabled={p.locked} value={message.content ?? ''} onChange={e => p.update({ history: p.draft.history.map((m, i) => i === index ? { ...m, content: e.target.value } : m) })} /></label>)}</details>}</>}</div>}
      {settings === 'tools' && <div data-settings="tools"><p>这个工具叫 read_webpage，作用是读一个网页。下面写的内容是给模型看的说明。工具定义是共用的：在这里改，画布上的工具定义和 Tool Use 会一起更新。</p><fieldset disabled={p.locked}><label data-coach="tool-description"><span>工具用途<HelpTip topic="toolDescription" /></span><textarea aria-label="工具用途" placeholder="例如：读取一个公开网页，返回网页的标题和正文。" value={p.draft.tool.description} onChange={e => changeTool({ description: e.target.value })} /></label><label data-coach="tool-type"><span>网址参数的类型<HelpTip topic="toolParamType" /></span><select aria-label="网址参数的类型" value={p.draft.tool.parameterType} onChange={e => changeTool({ parameterType: e.target.value as 'string' | 'number' })}><option value="string">字符串（string）</option><option value="number">数字（number）</option></select></label><label data-coach="tool-required"><input type="checkbox" checked={p.draft.tool.required} onChange={e => changeTool({ required: e.target.checked })} />网址必须填写<HelpTip topic="toolParamRequired" /></label><label data-coach="tool-parameter"><span>网址参数说明<HelpTip topic="toolParamDescription" /></span><textarea aria-label="网址参数说明" placeholder="例如：从客人的信里取完整的网址。" value={p.draft.tool.parameterDescription} onChange={e => changeTool({ parameterDescription: e.target.value })} /></label><button disabled={!p.draft.tool.description.trim() || p.draft.tool.parameterType !== 'string' || !p.draft.tool.required || !p.draft.tool.parameterDescription.trim()} onClick={confirmTool}>{p.draft.tool.confirmed ? '已确认' : '确认工具定义'}</button>{number !== 3 && <><p>还要在 LLM Call 的“需要模型支持”里勾上“能提出工具请求”。</p><p>确认不会调用模型。确认后，还要自己把工具定义和 Tool Use 放到画布上连好。</p></>}</fieldset></div>}
    </dialog>}

    {/* The details panel is not a reader that holds the page, so a verdict may appear over it. */}
    {scenes.dialog}
    {intros.dialog}
    {moduleIntros.dialog}
    {troubled && faults.some(item => moduleOfCard(item.nodeId) === troubled) && <ModuleTrouble module={troubled} faults={faults} ports={modulePorts(troubled, { level: number, round: guided?.view.number ?? 1 })} graph={p.draft.graph} groups={groups} close={() => setTroubled(null)} />}
    {arrival.dialog}
    {doneDialog}
    {popups.popup}
    {p.feedback && !guided && !scenes.open && !arrival.open && !reading && !settings && !p.locked && <EvaluationFeedback key={p.feedback.requestId} feedback={p.feedback} catalog={p.catalog} caseId={p.draft.caseId} title={task?.title ?? `${taskTitle} · 第 ${p.draft.round} 轮练习`} round={p.draft.round} nextLevel={titles[number] ?? '会话与运行控制'} close={restoreFocus => {
      p.closeResult();
      if (restoreFocus) requestAnimationFrame(() => p.evaluationButton.current?.focus({preventScroll:true}));
    }} selectCase={caseId => { p.update({caseId}); requestAnimationFrame(() => taskTrigger.current?.focus({preventScroll:true})); }}
      openInputs={() => { settingsOpener.current = p.evaluationButton.current; setSettings('input'); }}
      enterLevel={enterNextLevel} />}
  </section>;
}
