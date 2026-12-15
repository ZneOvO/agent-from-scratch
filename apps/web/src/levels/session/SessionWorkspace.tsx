import { SessionConnection, sessionConnectionSelections } from './SessionConnection';
import type { SessionConnectionHandle } from './SessionConnection';
import type { ConnectionSelection } from '../../credentials/connection-metadata';
import type { DesktopBridge } from '../../desktop/bridge';
import { ModelCalls, ModelReply } from '../../components/ModelReply';
import { JsonInspector, RawText } from '../../components/ReadContent';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Icon } from '../../ui/Icon';
import { BarPortal } from '../../ui/BarPortal';
import { SESSION_CONTROL_BOUNDS, sessionControlLimits, sessionPolicyForLimits, SessionConfigurationSnapshotSchema, RunEventSchema, SolutionSpecSchema } from '@agent-learning/contracts';
import type { CompileResult, Draft, LevelManifest, SessionArchive, SessionSubmissionResponse } from '@agent-learning/contracts';
import { evidenceConfiguration, renderCode } from '../../../../../packages/authoring/src';
import { RunObserver } from '../../workspace/observer';
import type { ObservationView } from '../../workspace/observer';
import { createCapabilityRegistry } from '../../../../../packages/capabilities/src';
import { advanceSessionSolution, sessionArtifactFormat, sessionRoundInput, sessionRoundReference, sessionRoundScope, sessionControlRewardTemplate } from '../../../../../packages/levels/src';
import { FORMAT_SUMMARY, GENERAL_HELP, REFERENCE_LABELS, ROUND_COPY, TOPIC_TITLE } from './round-copy';
import { useShowDevInfo } from '../../ui/dev-info';
import { HelpTip } from '../../ui/HelpTip';
import type { SessionRound } from '../../../../../packages/levels/src';
import type { WorkspaceServices } from '../../WorkspaceApp';
import type { SessionController, StartConfiguration } from '../../workspace/session-controller';
import { sessionFeedback } from '../../api/session-feedback';
import type { SessionFeedback } from '../../api/session-feedback';
import { SessionInputLedger } from './SessionInputLedger';
import { SessionErrorNotice } from './SessionErrorNotice';
import { otherTabNotice, sessionRefreshCopy } from './refresh-copy';
import { CompletionReward } from '../../components/CompletionReward';
import { SessionKernelEditor, applySessionEditorCommand } from '../../editor/session';
import type { SessionEditorLocation } from '../../editor/session';
import { createLoopEditorState, LoopEditorStateSchema } from '../../editor/loop';
import { useDemo } from '../../demo/entry';
import { actualArtifacts, artifactVersionLabel, compileSessionDraft, exactSolution, sessionBudget, sessionBudgetPolicy, sessionRound } from './presentation';
import { useSessionState } from './lifetime';
import { SessionArtifact, CapturedRequest, SessionDialog, LazyDetails } from './Artifact';
import '../../workspace/canvas-workbench.css';
import './session-page.css';
import { SessionTaskCard } from './SessionTaskCard';
import { visibleRunNotice } from '../../workspace/current-task';
import { useRuntimeDecoration } from '../../editor/use-runtime-decoration';
import { budgetChoice, planBudgetMigration, retainBudgetMigration, undoBudgetMigration } from '../../workspace/output-budget-migration';
import { OutputBudgetNotice } from '../../workspace/OutputBudgetNotice';

export interface SessionPreflight { result: CompileResult; configuration: StartConfiguration | null }
export interface SessionWorkspaceProps {
  sessionId?: string; active?: boolean; bridge?: DesktopBridge; tutorialRequired?: boolean; interactionSuspended?: boolean; onTutorial?(topicId?: string): void;
  /** The app's top bar. The level's title, status and run controls go there while this level is shown. */
  barSlot?: HTMLElement | null;
  /** The teaching menu, placed at the end of the bar. */
  tutorialEntry?: ReactNode;
  services: WorkspaceServices; level: LevelManifest; initialDraft: Draft; controller: SessionController;
  preflight(draft: Draft, bindingRefs?: StartConfiguration['bindingRefs']): Promise<SessionPreflight>;
  onCompletion(): void; onNavigation(): void;
}
type Topic = 'arithmetic' | 'conditionals';
type InputKind = 'initial' | 'supplement' | 'followUp';
const topics: Topic[] = ['arithmetic', 'conditionals'];
const topicTitle = (topic: Topic) => TOPIC_TITLE[topic];
const phaseTitle = { idle: '空闲', starting: '正在启动', running: '正在运行', stopping: '正在停止，等当前这次调用结束', confirming: '正在保存结果', reconnecting: sessionRefreshCopy.reconnecting, saveFailed: '结果没保存，已暂停', paused: '空闲，结果都已保存', unknown: sessionRefreshCopy.unknown };
const roleName: Record<string, string> = { system: '系统提示', user: '用户', assistant: '模型', tool: '工具结果' };
const reportStatus: Record<string, string> = { passed: '通过', not_passed: '没通过', failed: '没通过', incomplete: '作品不全' };
/** The url a read_webpage request asks for, or the raw arguments when they are not JSON. */
function toolArgument(raw: string) { try { const value = JSON.parse(raw) as { url?: unknown }; return typeof value.url === 'string' ? value.url : raw; } catch { return raw; } }
export function SessionWorkspace(props: SessionWorkspaceProps) {
  const { controller, services } = props;
  const decoration = useRuntimeDecoration(props.bridge);
  const state = useSessionState(controller)!;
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
  const [tab, setTab] = useState<'lesson' | 'kernel' | 'sessions' | 'delivery'>('lesson');
  const [observationRevision, setObservationRevision] = useState(0);
  const [observation, setObservation] = useState<ObservationView>();
  const [inspected, setInspected] = useState<{ configuration: import('@agent-learning/contracts').SessionConfigurationSnapshot; runId: string }>();
  const [hint, setHint] = useState(0), [location, setLocation] = useState<SessionEditorLocation>();
  const [configuration, setConfiguration] = useState<StartConfiguration | null>(null), [checked, setChecked] = useState<CompileResult>();
  const [actionFeedback, setActionFeedback] = useState<SessionFeedback | null>(null);
  const [archives, setArchives] = useState<SessionArchive[]>([]), [previewInput, setPreviewInput] = useState<string>();
  const [dialog, setDialog] = useState<'create' | 'rename' | 'delete' | 'continue' | 'deliver' | null>(null), [name, setName] = useState(''), [topic, setTopic] = useState<Topic>('arithmetic');
  const [template, setTemplate] = useState<{ sessionId: string; round: SessionRound; kind: InputKind; value: string }>();
  const [texts, setTexts] = useState<Record<string, Partial<Record<InputKind, string>>>>({});
  // 演示里回放得很快，来不及手动发补充，所以默认打开“自动帮我发送”，输入框也先填好示例文字。
  const demo = useDemo();
  const [presetEnabled, setPresetEnabled] = useState(Boolean(demo?.active)), preset = useRef<{ sessionId: string; kind: 'supplement' | 'followUp'; text: string; runId?: string; submitted: boolean; checking?: boolean } | null>(null);
  const [submission, setSubmission] = useState<SessionSubmissionResponse>(), [choices, setChoices] = useState<Record<string, string>>({});
  const [, credentialVersion] = useState(0);
  const round = sessionRound(draft), budget = sessionBudget(draft), locked = !state.canEdit || saving || tutorialBlocked;
  const selected = state.archive, selectedId = state.selectedSession ?? '', selectedTopic = selected?.session.topic ?? 'arithmetic';
  const run = state.run, activeHere = state.activeSession === selectedId && !!run && ['starting', 'running'].includes(run.status);
  const registry = useMemo(() => createCapabilityRegistry(), []), definitions = useMemo(() => registry.listDefinitions(), [registry]);
  const expandComposite = useCallback((node: import('@agent-learning/contracts').NodeSpec) => { const expand = registry.getRegistration(node.kind, node.version)?.expand; if (!expand) throw new Error('该节点不是可展开组件。'); return expand(node.config); }, [registry]);
  const compilation = useMemo(() => { try { return compileSessionDraft(draft); } catch { return undefined; } }, [draft.solution, draft.editorState.fieldValues.budgetPolicy, round, budget]);
  const scope = useMemo(() => sessionRoundScope(exactSolution(draft), round), [draft.solution, round]);
  const viewScope = useMemo(() => {
    // Mark only the inputs this round's reference wiring fills; an optional port left empty on purpose is not "to do".
    let pendingPorts = scope.pendingPorts;
    try {
      const reference = sessionRoundReference(exactSolution(draft), round).agents[0]!.flow.nodes;
      pendingPorts = pendingPorts.filter(port => reference.find(node => node.id === port.nodeId)?.inputs[port.port]);
    } catch { /* an unusual draft keeps the plain list */ }
    return { ...scope, pendingPorts, references: scope.references.map(item => ({ ...item, label: REFERENCE_LABELS[item.id] ?? item.label })) };
  }, [scope, draft.solution, round]);
  const wiring = LoopEditorStateSchema.safeParse(draft.editorState.fieldValues.sessionWiring);
  const presets = sessionRoundInput(round, selectedTopic);
  const inputScope = `${selectedId}:${round}`;
  const text = (kind: InputKind) => texts[inputScope]?.[kind] ?? (demo?.active ? presets[kind] ?? '' : '');
  const changeText = (kind: InputKind, value: string) => { if (!tutorialBlockedRef.current) setTexts(previous => ({ ...previous, [inputScope]: { ...previous[inputScope], [kind]: value } })); };
  const clearAccepted = (sessionId: string, kind: InputKind, sent: string) => { const key = `${sessionId}:${round}`; setTexts(previous => previous[key]?.[kind] !== undefined && previous[key]?.[kind] !== sent ? previous : ({ ...previous, [key]: { ...previous[key], [kind]: '' } })); };
  const error = (value: unknown) => { setMessage(''); setActionFeedback(sessionFeedback(value)); };
  const action = (operation: () => Promise<unknown>, recovery = false) => { if (tutorialBlockedRef.current && !recovery) return; setActionFeedback(null); setWorking(count => count + 1); const pending = operation(); operations.current.add(pending); void pending.catch(error).finally(() => { operations.current.delete(pending); setWorking(count => count - 1); }); };
  const feedback = actionFeedback ?? (state.error ? state.errorFeedback ?? sessionFeedback(state.error) : null);
  const save = (change: (draft: Draft) => void) => {
    if (tutorialBlockedRef.current || migrationSaving.current) return;
    if (!controller.getSnapshot().canEdit) { setMessage('正在运行，方案暂时不能改。'); return; }
    let next = structuredClone(draftRef.current); change(next); next = retainBudgetMigration(draftRef.current, next); services.store.secrets.assertSafe(next);
    // This undo owns a whole Draft; it must never overwrite a later ordinary edit.
    configurationUndo.current = null;
    draftRef.current = next; setDraft(next); setSaving(true); setConfiguration(null); setChecked(undefined);
    queue.current = queue.current.then(async () => {
      const current = draftRef.current;
      const result = await services.store.saveDraft(current, current.revision);
      if (result.status !== 'saved') throw new Error('方案没保存上：可能正在运行，或者别的窗口也在改。请先别关页面。');
      draftRef.current = { ...draftRef.current, revision: result.draft.revision, updatedAt: result.draft.updatedAt }; setDraft(draftRef.current); saveFailure.current = null; setDraftSaveFailed(false); setSaving(false);
    }).catch(cause => { saveFailure.current = cause; setDraftSaveFailed(true); setSaving(false); error(cause); });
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
      draftRef.current = result.draft; setDraft(result.draft); setConfiguration(null); setChecked(undefined); committed = true;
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
    if (!draft.outputBudgetMigration && !migrationBlocked && !migrationError) void migrateBudget();
  }, [draft, migrationBlocked, migrationAttempt, migrationError]);
  useEffect(() => {
    const flush = async () => {
      for (;;) { const pending = queue.current; await pending; await Promise.all([...operations.current]); await controller.flush(); if (pending === queue.current && operations.current.size === 0) break; }
      if (saveFailure.current) throw new Error('第五关的方案还没保存。');
    };
    services.desktopFlushers?.add(flush);
    return () => { services.desktopFlushers?.delete(flush); };
  }, [services, controller]);
  useEffect(() => {
    const id = run?.connection.runId; if (!id || run?.status === 'starting') return;
    const observer = new RunObserver(services.api, services.store, setObservation);
    void observer.watch(id, props.level.id, 3); return () => observer.detach();
  }, [run?.connection.runId, observationRevision]);
  useEffect(() => services.credentials.subscribe(() => credentialVersion(n => n + 1)), [services]);
  const sessionIds = state.sessions.map(session => session.agentSessionId).join('|');
  useEffect(() => {
    // The controller already read and verified this selected archive. Reuse it;
    // rereading every session on every heartbeat queues readonly IDB transactions
    // in front of the very consumption/save transactions the UI is waiting for.
    if (state.archive) setArchives(previous => [...previous.filter(item => item.session.agentSessionId !== state.archive!.session.agentSessionId), state.archive!]);
  }, [state.archive]);
  useEffect(() => {
    if (!state.canDeliver) return;
    let cancelled = false;
    void Promise.all(state.sessions.map(session => controller.store.read(state.workspaceId, session.agentSessionId))).then(next => { if (!cancelled) setArchives(next); }).catch(error);
    return () => { cancelled = true; };
  }, [sessionIds, state.canDeliver, tab === 'delivery']);
  useEffect(() => {
    const before = (event: BeforeUnloadEvent) => { if (controller.getSnapshot().hasUnsavedResults || saving) event.preventDefault(); };
    window.addEventListener('beforeunload', before);
    return () => { window.removeEventListener('beforeunload', before); };
  }, [controller, saving]);
  useEffect(() => {
    const pending = preset.current;
    if (!pending || pending.submitted || pending.checking || !run || run.connection.agentSessionId !== pending.sessionId) return;
    if (pending.runId && pending.runId !== run.connection.runId) return;
    pending.runId = run.connection.runId; pending.checking = true;
    action(async () => { try {
      const archive = await controller.store.read(state.workspaceId, pending.sessionId);
      const dispatched = archive.inputs.some(input => input.consumedByRunId === run.connection.runId && input.effectiveCallId !== null);
      if (!dispatched || pending.submitted) return;
      if (!['starting', 'running'].includes(controller.getSnapshot().run?.status ?? '')) { pending.submitted = true; setMessage('自动发送没成功：这次运行已经结束了。文字还留在输入框里。'); return; }
      pending.submitted = true;
      await controller.submitFor(pending.sessionId, pending.text, pending.kind, 'teachingPreset');
      clearAccepted(pending.sessionId, pending.kind, pending.text);
      setMessage('已自动发送。运行完成后，可以在“已发送的输入”里看它有没有生效。');
    } finally { pending.checking = false; } }, true);
  }, [state]);
  async function check(): Promise<StartConfiguration> {
    assertTutorialReady();
    if (connectionSaving.current) throw new Error('组件配置正在保存，请稍候。');
    await queue.current;
    assertTutorialReady();
    if (saveFailure.current) throw new Error('方案还没保存，请先点“重试保存”。');
    const refs = props.sessionId ? modelConnections.current?.refs() : undefined;
    if (props.sessionId && !refs) { setTab('kernel'); throw new Error('请先给每个 LLM Call 连接模型：在“接线”里点“连接模型”。'); }
    const result = await props.preflight(draftRef.current, refs ?? undefined); assertTutorialReady(); setChecked(result.result); setConfiguration(result.configuration);
    if (!result.result.ok || !result.configuration) { setTab('kernel'); throw new Error('接线还有问题，请看“接线”页右边的“需要修改”。'); }
    return result.configuration;
  }
  async function start(inputId?: string) {
    if (tutorialBlockedRef.current || !controller.getSnapshot().canStart || round === 1) return;
    const config = await check();
    assertTutorialReady();
    let input = inputId;
    if (!input) { const sent = text('initial'), target = selectedId; const result = await controller.submitFor(target, sent, 'initial'); input = result.input!.inputId; clearAccepted(target, 'initial', sent); }
    if (presetEnabled && round >= 4) { const kind = round === 4 ? 'supplement' : 'followUp'; preset.current = { sessionId: selectedId, kind, text: text(kind), submitted: false }; }
    else preset.current = null;
    assertTutorialReady();
    await controller.continue(config, input, selectedId); setMessage('已开始运行。');
  }
  async function submit(kind: InputKind) { assertTutorialReady(); const sessionId = selectedId, sent = text(kind); const result = await controller.submitFor(sessionId, sent, kind); if (result.state === 'accepted') clearAccepted(sessionId, kind, sent); }
  function observed(topic: Topic) {
    return archives.filter(item => item.session.topic === topic).some(archive => {
    if (round === 1) return !!archive && archive.history.groups.length === 0 && archive.inputs.some(input => input.acceptedAt !== null);
    return !!archive?.reports.some(report => report.status === 'completed' && archive.evidence.some(item => {
      if (item.envelope.payload.kind !== 'report' || item.envelope.payload.runId !== report.runId) return false;
      const config = evidenceConfiguration(archive, item) as Record<string, unknown> | undefined; const parsed = SolutionSpecSchema.safeParse(config && typeof config === 'object' && !Array.isArray(config) ? config.solution : null);
      if (!parsed.success) return false;
      const kinds = parsed.data.agents[0]!.flow.nodes.map(node => node.kind);
      const actualRound = kinds.includes('session.nextTask') ? 5 : kinds.includes('session.takeSupplements') ? 4 : kinds.includes('session.load') ? 3 : kinds.includes('session.save') ? 2 : 1;
      return actualRound === round && (round !== 4 || archive.inputs.some(input => input.kind === 'supplement' && input.consumedByRunId === report.runId && input.effectiveCallId));
    }));
    });
  }
  const artifacts = useMemo(() => selected ? actualArtifacts(selected).slice(-2) : [], [selected]);
  const candidates = useMemo(() => archives.flatMap(archive => actualArtifacts(archive).map(value => ({ ...value, session: archive.session }))), [archives]);
  function chosen(topic: Topic, kind: 'exercise' | 'self-test') { const values = candidates.filter(value => value.session.topic === topic && value.kind === kind); return values.find(value => value.runId === choices[topic + kind]) ?? [...values].reverse().find(value => !configuration || value.fingerprint === configuration.configurationFingerprint); }
  async function deliver() {
    assertTutorialReady();
    const config = configuration ?? await check();
    assertTutorialReady();
    const aExercise = chosen('arithmetic', 'exercise'), aFinal = chosen('arithmetic', 'self-test'), bExercise = chosen('conditionals', 'exercise'), bFinal = chosen('conditionals', 'self-test');
    if (!aExercise || !aFinal || !bExercise || !bFinal) throw new Error('请给 A 和 B 都选好练习卷和自测卷。');
    if (aExercise.session.agentSessionId !== aFinal.session.agentSessionId || bExercise.session.agentSessionId !== bFinal.session.agentSessionId) throw new Error('同一个主题的练习卷和自测卷，要来自同一个会话。');
    if ([aExercise, aFinal, bExercise, bFinal].some(value => value.fingerprint !== config.configurationFingerprint)) throw new Error('方案改过了，A 和 B 都要用现在的方案重做第 5 轮。以前的记录会保留。');
    const result = await controller.prepareDelivery({ configurationFingerprint: config.configurationFingerprint, arithmetic: { agentSessionId: aFinal.session.agentSessionId, exerciseRunId: aExercise.runId, finalRunId: aFinal.runId }, conditionals: { agentSessionId: bFinal.session.agentSessionId, exerciseRunId: bExercise.runId, finalRunId: bFinal.runId } });
    setSubmission(result); setDialog(null);
    if (result.evaluationReport?.status === 'completed' && result.evaluationReport.conclusion === 'passed') {
      const saved = await services.store.applyCompletion(result.evaluationReport, props.level.rewards);
      if (!saved.ok) throw new Error('评测通过了，但通关记录没保存上。请点“重新保存通关记录”。'); props.onCompletion();
    }
  }
  const displayed = submission ?? state.submissions.at(-1);
  const terminalLabel = run && ({ completed: '运行完成，已保存', failed: '运行失败', cancelled: '已停止，保留了部分结果', interrupted: '运行中断了' } as Record<string, string>)[run.status];
  const statusLabel = state.otherTab ? '另一个标签页正在运行' : state.hasUnsavedResults || ['starting', 'stopping', 'confirming', 'reconnecting', 'saveFailed', 'unknown'].includes(state.phase) ? phaseTitle[state.phase] : terminalLabel ?? phaseTitle[state.phase];
  const visibleMessage = visibleRunNotice(message, run?.status);
  const taskTopic = ['session-ab', 'session-save-load', 'session-save-load', 'session-supplements', 'session-next-task'][round - 1];
  const copy = ROUND_COPY[round];
  const progress = topics.map(value => ({ topic: value, done: observed(value) }));
  const wiringDone = round === 1 || (!!compilation?.ok && !viewScope.pendingPorts.length);
  /** One action at a time: the first thing still missing in this round. */
  const nextStep = (() => {
    if (state.activeSession && run && ['starting', 'running'].includes(run.status)) return round === 4 ? '正在运行。到“会话”的“补充”里写好补充，点“发送补充”。' : round === 5 ? '正在运行。到“会话”的“下一任务”里放进做自测卷的要求，点“加入下一任务”。' : '正在运行，等它完成。';
    if (!wiringDone) return '到“接线”，按提示把这一轮的新组件接好。';
    const todo = progress.find(item => !item.done);
    if (todo) {
      const session = state.sessions.find(item => item.topic === todo.topic), letter = todo.topic === 'arithmetic' ? 'A' : 'B';
      if (!session) return `到“会话”点“新建会话”，建 ${letter}，主题选“${TOPIC_TITLE[todo.topic]}”。`;
      return round === 1 ? `到“会话”选 ${session.name}，写好当前任务，点“保存输入，先不运行”。` : `到“会话”选 ${session.name}，点“开始运行”。`;
    }
    return round < 5 ? `这一轮做完了。到“课程”点“进入第 ${round + 1} 轮”。` : '到“作品与评测”，点“选择作品并评测”。';
  })();

  const recover = () => { setRecovering(true); action(async () => { try { await controller.recover(); } finally { setRecovering(false); } }, true); };
  return <section inert={props.interactionSuspended} className="session-workspace" aria-label="第五关工作区">
    <BarPortal slot={props.active === false ? null : props.barSlot}><header className="workbench-heading session-heading" inert={props.interactionSuspended}><div className="workbench-bar">
      <div className="workbench-title"><span>第 5 关</span><Icon name="chevronRight" size={14} /><h1>会话与运行控制</h1></div>
      <div className="workbench-stage" title={`第 ${round} / 5 轮 · ${copy.title}`}><span className="workbench-stage-bars" aria-hidden="true">{[1, 2, 3, 4, 5].map(value => <i key={value} data-done={value <= round} />)}</span><small>第 {round} / 5 轮</small></div>
      <p className="session-status" role="status" data-phase={state.phase}><strong>{statusLabel}</strong>{state.activeSession && <span> · 正在运行：{state.sessions.find(session => session.agentSessionId === state.activeSession)?.name ?? '一个会话'}</span>}<span> · {draftSaveFailed ? '方案没保存上' : saving ? '方案保存中' : '方案已保存'}</span>{dev && run && <small> · Run {run.connection.runId}{sessionRefreshCopy.showGeneration && ` · 连接代次 ${run.connection.connectionGeneration}`}</small>}</p>
      {state.activeSession && <button className="workbench-stop danger" aria-label="停止当前工作区任务" title="停止正在进行的运行" disabled={recovering} onClick={() => action(() => controller.stop(), true)}><Icon name="stop" size={13} />停止</button>}
      <button className="icon-button" aria-label={sessionRefreshCopy.button} title={sessionRefreshCopy.buttonTitle} disabled={recovering || state.phase === 'reconnecting'} onClick={recover}><Icon name="refresh" /></button>
      {props.tutorialEntry}
    </div></header></BarPortal>
    {props.sessionId && <SessionConnection services={services} sessionId={props.sessionId} active={props.active !== false} {...(props.bridge ? { bridge: props.bridge } : {})} draft={draft} disabled={locked} activationLocked={!state.canEdit} nodeId={modelNode} onClose={() => setModelNode(null)} maxOutputTokens={sessionControlLimits(budget, sessionBudgetPolicy(draft)).maxOutputTokens} connectionRef={modelConnections} persist={persistConnection} saveMetadata={saveConnectionMetadata} />}
    <OutputBudgetNotice migration={draft.outputBudgetMigration} pending={migrationBlocked && !migrationBusy} busy={migrationBusy} error={migrationError} undo={() => void migrateBudget(true)} retry={() => { setMigrationError(''); setDraftSaveFailed(false); retryMigration(value => value + 1); }} inspect={nodeId => { setTab('kernel'); setModelNode(nodeId); }} />
    {state.otherTab && <p className="notice" role="status">{otherTabNotice}</p>}{visibleMessage && <p className="notice" role="status">{visibleMessage}</p>}{feedback && <SessionErrorNotice feedback={feedback} saveFailed={state.hasUnsavedResults} busy={working > 0} onAction={next => { if (next === 'retrySave') action(() => controller.retrySave(), true); else if (next === 'recover') action(() => controller.recover(), true); else if (next === 'rebind') action(async () => { await controller.prepareCredentialRebind(); setInspected(undefined); setTab('kernel'); }, true); else setTab('sessions'); }} />}
    {draftSaveFailed && <p role="alert">方案没保存上。<button disabled={!state.canEdit} onClick={() => save(() => {})}>重试保存</button></p>}{state.hasUnsavedResults && !feedback && <p role="alert">有运行结果还没保存，关掉页面可能会丢。<button onClick={() => action(() => controller.retrySave(), true)}>重试保存结果</button></p>}
    {observation?.connection === 'disconnected' && observation.trace.runId === run?.connection.runId && <p className="session-observation" role="status">读取运行状态失败了，已经保存的结果不受影响。<button onClick={() => setObservationRevision(value => value + 1)}>重新读取</button></p>}
    <div className="session-body"><main className="session-center">
    {/* One row: where you are (the four entries) on the left, what is being looked at and checked on the right. */}
    <div className="session-switch">
    <nav className="session-tabs" aria-label="第五关入口" role="tablist">{(['lesson', 'kernel', 'sessions', 'delivery'] as const).map(value => <button key={value} role="tab" aria-selected={tab === value} onClick={() => setTab(value)}>{({ lesson: '课程', kernel: '接线', sessions: '会话', delivery: '作品与评测' })[value]}</button>)}</nav>
    <div className="session-current-actions"><label>正在查看<select aria-label="选择查看会话" value={selectedId} disabled={tutorialBlocked} onChange={event => action(() => controller.select(event.target.value), true)}><option value="" disabled>尚未选择会话</option>{state.sessions.map(item => <option key={item.agentSessionId} value={item.agentSessionId}>{item.name}{item.agentSessionId === state.activeSession ? ' · 正在运行' : ''}</option>)}</select></label><button disabled={working > 0 || locked} onClick={() => action(check)}>检查方案</button><button disabled={!state.canDeliver || round !== 5 || saving} onClick={() => { setTab('delivery'); action(async () => { await check(); setDialog('deliver'); }); }}>评测作品</button></div>
    </div>
    <div className={`session-tab-content session-tab-${tab}`}>
    {tab === 'lesson' && <div className="session-course">
      <h3>第 {round} 轮 · {copy.title}</h3>
      <section aria-label="这一轮学什么"><h4>这一轮学什么</h4>{copy.concept.map(line => <p key={line}>{line}</p>)}</section>
      <section aria-label="做完看什么"><h4>做完看什么</h4><p>{copy.observe}</p></section>
      {round >= 4 && <details className="session-format-reference"><summary>练习卷和自测卷的格式</summary>{FORMAT_SUMMARY.map(line => <p key={line}>{line}</p>)}{topics.map(topic => <details key={topic}><summary>发给模型的完整格式要求（{topicTitle(topic)}）</summary><RawText text={sessionArtifactFormat(topic)} label={topicTitle(topic) + ' 格式原文'} /></details>)}</details>}
      <div className="actions"><button onClick={() => setTab('kernel')}>去接线</button><button onClick={() => setTab('sessions')}>去会话</button>{round < 5 && <button className="primary" disabled={locked || !topics.every(observed) || !compilation?.ok} onClick={() => { save(d => { d.solution = (demo?.active ? sessionRoundReference : advanceSessionSolution)(exactSolution(d), (round + 1) as SessionRound); d.editorState.fieldValues.sessionRound = round + 1; }); setHint(0); setTab('kernel'); }}>进入第 {round + 1} 轮</button>}</div>
      {round < 5 && !(topics.every(observed) && compilation?.ok) && <p className="session-next-note">A 和 B 都做完这一轮、接线也没有问题后，才能进入下一轮。</p>}
      <details className="session-help" open={hint > 0} onToggle={event => setHint(event.currentTarget.open ? 1 : 0)}><summary>卡住了？看提示</summary><p>{copy.help}</p><ul>{GENERAL_HELP.map(line => <li key={line}>{line}</li>)}</ul>{dev && <details><summary>当前实际内核的完整接线参考（只读）</summary><pre>{JSON.stringify(sessionRoundReference(exactSolution(draft), round), null, 2)}</pre></details>}</details>
    </div>}
    {tab === 'kernel' && <div>{inspected && <section className="session-detail"><h3>这次运行用的方案{dev && ` · ${inspected.runId}`}</h3><button disabled={locked} onClick={() => action(async () => {
      const current = draftRef.current, next = structuredClone(current);
      next.solution = structuredClone(inspected.configuration.solution);
      next.editorState.fieldValues.budgetPolicy = sessionPolicyForLimits(inspected.configuration.limits);
      next.editorState.fieldValues.sessionBudget = inspected.configuration.limits.maxModelCalls;
      if (await persistConnection(current, budgetChoice(next, `${state.workspaceId}/${next.levelId}/${next.draftId}`), () => !tutorialBlockedRef.current)) { setInspected(undefined); setMessage('已改回这次运行用的方案和运行上限。'); }
    })}>改回这次运行用的方案</button><button onClick={() => setInspected(undefined)}>回到现在的方案</button><SessionKernelEditor solution={inspected.configuration.solution} definitions={definitions} scope={sessionRoundScope(inspected.configuration.solution, round)} round={round} diagnostics={[]} readOnly onCommand={() => {}} {...(location ? { location } : {})} {...(() => { const projection = renderCode(inspected.configuration.program, registry); return projection.ok ? { projection: projection.value } : {}; })()} /></section>}<div hidden={!!inspected}>{locked && <p className="session-readonly">正在运行或保存，方案暂时不能改。</p>}<p className="session-identity">这是你第四关通过的方案，没有带上第四关的对话。{dev && ` 来源：${draft.baseSnapshotId}`}</p><SessionKernelEditor decorationVisible={decoration} interactionSuspended={props.interactionSuspended ?? false} solution={draft.solution} definitions={definitions} scope={viewScope} round={round} hint={copy.wiring} diagnostics={checked?.diagnostics ?? compilation?.diagnostics ?? []} readOnly={locked} active={!state.canEdit} {...(observation && observation.trace.runId === run?.connection.runId && selectedId === run.connection.agentSessionId && state.configuration && JSON.stringify(state.configuration.solution) === JSON.stringify(exactSolution(draft)) && state.configuration.maxModelCalls === budget ? { observation: { runId: observation.trace.runId, scope: { workspaceId: state.workspaceId, documentId: props.level.id, sessionId: selectedId, methodId: run.connection.configurationFingerprint }, source: observation.source ?? 'live', ...(observation.report ? { status: observation.report.status, diagnostics: observation.report.diagnostics } : {}), connection: observation.connection === 'stopping' ? 'disconnected' : observation.connection ?? 'connected', gaps: observation.trace.gaps, events: observation.trace.events.flatMap(event => { const result = RunEventSchema.safeParse(event); return result.success ? [result.data] : []; }), calls: observation.report?.calls ?? [], ...(run ? { state: run } : {}) } } : {})} {...(location ? { location } : {})} onLocate={setLocation} editorState={wiring.success ? wiring.data : createLoopEditorState()} onEditorStateChange={value => { if (!locked) save(d => { d.editorState.fieldValues.sessionWiring = value; }); }} onCommand={command => save(d => { d.solution = applySessionEditorCommand(d.solution, { ...scope, definitions }, command, !controller.getSnapshot().canEdit); })} {...(compilation?.ok ? { projection: { code: compilation.code, sourceMap: compilation.sourceMap } } : {})} expandComposite={expandComposite} onConfigureModel={setModelNode} renderSettings={({ readOnly }) => <><fieldset disabled={readOnly}><p>要换模型连接，双击 LLM Call，或点上面的“连接模型”按钮。</p><div className="session-setting-row"><label className="field">每次运行最多调用模型<select aria-label="每次运行最多调用模型" value={budget} onChange={event => { const value = Number(event.target.value); save(d => { d.editorState.fieldValues.sessionBudget = value; }); }}>{Array.from({ length: SESSION_CONTROL_BOUNDS.maxModelCalls - SESSION_CONTROL_BOUNDS.minModelCalls + 1 }, (_, i) => i + SESSION_CONTROL_BOUNDS.minModelCalls).map(value => <option key={value} value={value}>{value} 次</option>)}</select></label><HelpTip topic="sessionModelCalls" /></div><p>改了运行设置或模型连接，A 和 B 的第 5 轮都要重做。以前的记录会保留。</p></fieldset>{dev && <details><summary>实际绑定与完整参数</summary><pre>{JSON.stringify(draft.solution.bindings, null, 2)}</pre></details>}</>} /><div className="actions"><button disabled={locked || !configurationUndo.current} onClick={() => action(async () => {
      const previous = configurationUndo.current, current = draftRef.current; if (!previous) return;
      if (await persistConnection(current, { ...previous, ...(current.outputBudgetMigration ? { outputBudgetMigration: current.outputBudgetMigration } : {}), revision: current.revision, updatedAt: current.updatedAt }, () => !tutorialBlockedRef.current, false)) { configurationUndo.current = null; setMessage('已撤销上次的修改，原来的设置都恢复了。'); }
    })}>撤销上次组件配置</button><button disabled={locked} onClick={() => action(check)}>检查方案</button><button onClick={() => setTab('sessions')}>去会话</button></div></div></div>}
    {tab === 'sessions' && <div className="session-stage"><aside className="session-list"><h3>会话</h3>{state.sessions.map(session => <button key={session.agentSessionId} aria-pressed={selectedId === session.agentSessionId} onClick={() => action(() => controller.select(session.agentSessionId), true)}>{session.name}<small> · {session.topic === 'arithmetic' ? '算术' : '条件分支'}{state.activeSession === session.agentSessionId ? ' · 正在运行' : ''}</small></button>)}<button disabled={tutorialBlocked} onClick={() => { if (tutorialBlockedRef.current) return; setName(''); setDialog('create'); }}>新建会话</button></aside><div className="session-main">{!selected ? <div className="empty"><h3>先新建 A 和 B 两个会话</h3><p>每个会话都从空白开始，各自保存自己的对话。切换会话只是换个窗口看，正在进行的运行会照常继续。</p></div> : <><div className="session-toolbar"><h3>{selected.session.name}</h3><div className="actions"><button disabled={tutorialBlocked || state.activeSession === selectedId} onClick={() => { setName(selected.session.name); setDialog('rename'); }}>改名</button><button disabled={tutorialBlocked || state.activeSession === selectedId} onClick={() => setDialog('delete')}>删除会话</button><button onClick={() => setTab('kernel')}>去接线</button></div></div><p>已保存 {selected.history.groups.length} 段对话{dev && ` · revision ${selected.history.revision}`}</p>{selected.history.unverifiableGroupIds.length > 0 && <p role="alert">有几段对话的资料来源查不到了。可以照常阅读，做作品时请让模型重新读网页。</p>}<div className="session-chat" aria-label="已保存的对话">{selected.history.messages.length === 0 ? <p>这里还没有保存的对话。运行完成、保存好之后，对话会出现在这里。</p> : selected.history.messages.map((item, index) => <article key={item.messageId ?? index} data-role={item.role}><strong>{roleName[item.role] ?? item.role}</strong>{item.role === 'assistant' && typeof item.content === 'string' ? <ModelReply text={item.content} identity={item.messageId ?? String(index)} /> : typeof item.content === 'string' ? <RawText text={item.content} label={(roleName[item.role] ?? item.role) + ' 原文'} /> : dev ? <JsonInspector value={item} /> : null}{item.role === 'assistant' && 'tool_calls' in item && Array.isArray(item.tool_calls) && item.tool_calls.map((call, i) => <p key={i} className="detail-tool-request">请求工具 {call.function.name}：{toolArgument(call.function.arguments)}</p>)}{dev && item.role === 'assistant' && 'tool_calls' in item && <details><summary>助手工具调用协议</summary><JsonInspector value={item} /></details>}</article>)}</div>{observation && observation.trace.runId === run?.connection.runId && selectedId === run.connection.agentSessionId && state.configuration && JSON.stringify(state.configuration.solution) === JSON.stringify(exactSolution(draft)) && state.configuration.maxModelCalls === budget && <section className="session-detail" aria-label="当前 Run 实时观察"><p>{observation.message}。运行结束、保存好之后，才会出现在上面的对话里。</p><ModelCalls events={observation.trace.events} streaming={Boolean(observation.active)} /></section>}<div className="session-inputs">{(['initial', 'supplement', 'followUp'] as const).filter(kind => kind === 'initial' || round >= (kind === 'supplement' ? 4 : 5)).map(kind => <section className="session-detail" key={kind}><label className="field">{({ initial: '当前任务', supplement: '补充', followUp: '下一任务' })[kind]}<textarea disabled={tutorialBlocked} aria-label={kind === 'initial' ? '当前任务文本' : kind === 'supplement' ? '补充文本' : '后续任务文本'} placeholder={kind === 'initial' ? '写下要它做的事，或点“使用示例文字”' : kind === 'supplement' ? '运行开始后，在这里写要追加的要求' : '运行开始后，在这里写做完后接着做的事'} value={text(kind)} onChange={event => changeText(kind, event.target.value)} /></label><button aria-label={`使用示例文字：${({ initial: '当前任务', supplement: '补充', followUp: '下一任务' })[kind]}`} disabled={tutorialBlocked} onClick={() => { if (tutorialBlockedRef.current) return; setTemplate({ sessionId: selectedId, round, kind, value: presets[kind] }); }}>使用示例文字</button><small>{[...text(kind)].length} / {SESSION_CONTROL_BOUNDS.maxInputCodePoints} 字</small><div className="actions"><button disabled={tutorialBlocked || working > 0 || state.hasUnsavedResults || !text(kind).trim() || [...text(kind)].length > SESSION_CONTROL_BOUNDS.maxInputCodePoints || (kind !== 'initial' && !activeHere)} onClick={() => action(() => submit(kind))}>{kind === 'initial' ? '保存输入，先不运行' : kind === 'supplement' ? '发送补充' : '加入下一任务'}</button>{kind === 'initial' && round > 1 && <button className="primary" disabled={tutorialBlocked || working > 0 || !state.canStart || saving || !text(kind).trim() || [...text(kind)].length > SESSION_CONTROL_BOUNDS.maxInputCodePoints || !compilation?.ok} onClick={() => action(() => start())}>开始运行</button>}</div>{kind !== 'initial' && !activeHere && <small>这个会话开始运行后才能发送。</small>}</section>)}</div>{round >= 4 && <div className="session-setting-row"><label><input type="checkbox" checked={presetEnabled} disabled={tutorialBlocked || !state.canStart} onChange={event => { if (!tutorialBlockedRef.current) setPresetEnabled(event.target.checked); }} />自动帮我发送：第一次调用模型后，自动发出写好的{round === 4 ? '补充' : '下一任务'}</label><HelpTip topic="sessionAutoSend" /></div>}<p>每个会话最多同时等着 {SESSION_CONTROL_BOUNDS.maxPendingSupplements} 条补充、{SESSION_CONTROL_BOUNDS.maxPendingTasks} 个下一任务。点一次“开始运行”，后面最多自动接着做 {SESSION_CONTROL_BOUNDS.maxAutomaticTasks} 个下一任务。</p><SessionInputLedger readOnly={tutorialBlocked} state={state} controller={controller} working={working > 0} round={round} onAction={action} onContinue={inputId => { if (tutorialBlockedRef.current) return; setPreviewInput(inputId); setDialog('continue'); }} /><LazyDetails className="session-detail" title="查看每次发给模型的消息">{() => <>{dev && selected.history.groups.map(group => <details key={group.messageGroupId}><summary>{group.kind === 'toolBatch' ? '完整工具组' : '完整回答'} · {group.runId}</summary><JsonInspector value={group} label="完整历史组协议" /></details>)}{selected.evidence.filter(item => item.envelope.payload.kind === 'request').map((item, index) => <LazyDetails key={item.envelope.payload.envelopeId} title={`第 ${index + 1} 次调用模型${dev ? ` · ${item.envelope.payload.callId}` : ''}`}>{() => <><CapturedRequest content={item.content} callId={item.envelope.payload.callId ?? item.envelope.payload.envelopeId} /><button onClick={() => { const parsed = SessionConfigurationSnapshotSchema.safeParse(evidenceConfiguration(selected, item)); if (!parsed.success) { setMessage('这条旧记录里没有当时用的方案。'); return; } setLocation(undefined); setInspected({ configuration: parsed.data, runId: item.envelope.payload.runId }); action(async () => { const trace = await services.store.trace(item.envelope.payload.runId); const record = item.content.record; const activation = record && typeof record === 'object' && !Array.isArray(record) ? record.activationId : null; const event = trace.events.find(event => event.activationId === activation && event.nodeId); const node = parsed.data.program.sourceMap.entries.find(entry => entry.nodeId === event?.nodeId); if (node) setLocation({ nodeId: node.userNodeId }); }); setTab('kernel'); }}>在“接线”里看这次用的方案</button></>}</LazyDetails>)}{dev && selected.reports.map(report => <details key={report.runId}><summary>实际 Run / 未完成记录 · {report.status}</summary><JsonInspector value={report} label="实际 Run 协议" /></details>)}</>}</LazyDetails></> }</div></div>}
    {tab === 'delivery' && <div className="session-work"><h3>作品与评测</h3><p>第 5 轮做好的练习卷和自测卷会显示在这里。评测只检查已经做好的作品，不会再调用模型。</p><button className="primary" disabled={!state.canDeliver || round !== 5 || saving} onClick={() => action(async () => { await check(); setDialog('deliver'); })}>选择作品并评测</button>{round !== 5 && <small>到第 5 轮才能评测。</small>}{artifacts.map(value => <div id={'artifact-' + value.runId} key={value.runId}><SessionArtifact value={value} preferred={value.kind === 'self-test' && !!value.session && chosen(value.session.topic, 'self-test')?.runId === value.runId} /></div>)}{displayed && <section aria-label="双作品交付报告"><h3>{displayed.report.status === 'passed' ? '两份作品都通过了' : displayed.report.status === 'incomplete' ? '作品不全，还评不了' : '还没通过'}</h3>{dev && <p>版本 {displayed.snapshot.submissionId} · 指纹 {displayed.snapshot.configurationFingerprint}</p>}{topics.map(topic => <div key={topic}><strong>{topicTitle(topic)}：{reportStatus[displayed.report[topic].status] ?? displayed.report[topic].status}</strong>{displayed.report[topic].diagnostics.map((d, i) => <p key={i}>{dev && `${d.code}：`}{/[一-鿿]/.test(d.message) ? d.message : '这份作品有问题。打开“显示开发信息”可以看到原始说明。'}</p>)}{displayed.report[topic].status !== 'passed' && <button onClick={() => action(async () => { await controller.select(displayed.snapshot[topic].agentSessionId); setTab('sessions'); })}>去这个会话修改</button>}</div>)}{displayed.report.status !== 'passed' && <p>没改方案的话，只要重做没通过的那个会话。改了方案，A 和 B 的第 5 轮都要重做。</p>}{dev && <LazyDetails title="不可变交付快照与来源">{() => <JsonInspector value={displayed} label="不可变交付快照原始 JSON" />}</LazyDetails>}{displayed.evaluationReport?.conclusion === 'passed' && <><CompletionReward fresh={!!submission} identity={displayed.snapshot.submissionId} finalLevel rewards={['会话与运行控制']} onContinue={() => setTab('kernel')} onLog={() => setTab('sessions')} onNavigation={props.onNavigation} onAnimationEnd={() => {}} /><details><summary>查看你通过的方案</summary><SessionKernelEditor solution={sessionControlRewardTemplate(displayed.snapshot.solution)} definitions={definitions} scope={sessionRoundScope(sessionControlRewardTemplate(displayed.snapshot.solution), 5)} round={5} diagnostics={[]} readOnly onCommand={() => {}} expandComposite={expandComposite} /><p>后面的关卡还没开放。你通过的方案和两份作品都保存好了。</p></details><button onClick={() => action(async () => { const result = await services.store.applyCompletion(displayed.evaluationReport!, props.level.rewards); if (!result.ok) throw new Error('通关记录还是没保存上，请再试一次。'); props.onCompletion(); setMessage('通关记录已保存。'); })}>重新保存通关记录</button></>}</section>}{state.submissions.length > 0 && <details><summary>以前的评测记录</summary>{state.submissions.map(item => <button key={item.snapshot.submissionId} onClick={() => setSubmission(item)}>{reportStatus[item.report.status] ?? item.report.status} · {new Date(item.snapshot.createdAt).toLocaleString()}</button>)}</details>}</div>}
    </div></main><SessionTaskCard state={state} round={round} level={props.level} text={text} next={nextStep} progress={progress} onInput={() => setTab('sessions')} {...(props.onTutorial ? { onTutorial: () => props.onTutorial?.(taskTopic) } : {})} /></div>
    {template && <SessionDialog title="示例文字" close={() => setTemplate(undefined)}><p>可以先改一改。点“填入输入框”后，还要你自己点发送或开始运行。</p><label className="field">示例文字<textarea aria-label="可编辑模板文本" value={template.value} onChange={event => setTemplate({ ...template, value: event.target.value })} /></label><p>{[...template.value].length} / {SESSION_CONTROL_BOUNDS.maxInputCodePoints} 字</p>{text(template.kind) && <p role="status">输入框里已经有文字。先清空输入框，才能填入示例。</p>}<button disabled={tutorialBlocked || template.sessionId !== selectedId || template.round !== round || !!text(template.kind) || !template.value.trim() || [...template.value].length > SESSION_CONTROL_BOUNDS.maxInputCodePoints} onClick={() => { if (template.sessionId !== selectedId || template.round !== round || text(template.kind)) return; changeText(template.kind, template.value); setTemplate(undefined); }}>填入输入框</button><button onClick={() => setTemplate(undefined)}>取消</button></SessionDialog>}
    {dialog && <SessionDialog title={{ create: '新建会话', rename: '会话改名', delete: '删除会话', continue: '继续运行', deliver: '选择作品并评测' }[dialog]} close={() => setDialog(null)}>{(dialog === 'create' || dialog === 'rename') && <><label className="field">会话名称<input autoFocus value={name} onChange={event => setName(event.target.value)} /></label>{dialog === 'create' && <label className="field">主题<select value={topic} onChange={event => setTopic(event.target.value as Topic)}>{topics.map(topic => <option key={topic} value={topic}>{topicTitle(topic)}</option>)}</select></label>}<button disabled={tutorialBlocked || !name.trim()} onClick={() => action(async () => { if (dialog === 'create') await controller.create(name.trim(), topic); else await controller.rename(selectedId, name.trim()); setDialog(null); })}>确定</button></>}{dialog === 'delete' && <><p>会删掉“{selected?.session.name}”的对话、还没处理的输入和作品。已经通关的记录会保留。</p><button className="danger" onClick={() => action(async () => { await controller.delete(selectedId, true); setDialog(null); })}>删除</button></>}{dialog === 'continue' && <><p>会用现在的方案开始新的一次运行，接着处理下面这段输入。</p><pre>{selected?.inputs.find(input => input.inputId === previewInput)?.text}</pre><p>每次运行最多调用模型 {budget} 次。</p>{dev && <pre>{JSON.stringify({ bindings: draft.solution.bindings, maxModelCalls: budget }, null, 2)}</pre>}<button disabled={tutorialBlocked || working > 0 || !state.canStart} onClick={() => action(async () => { await start(previewInput); setPreviewInput(undefined); setDialog(null); })}>开始运行</button></>}{dialog === 'deliver' && <><p>给 A 和 B 各选一份练习卷和一份自测卷。只能选用现在的方案做的作品。</p>{dev && <p>共同配置指纹：{configuration?.configurationFingerprint}</p>}{topics.map(topic => <section key={topic}><h3>{topicTitle(topic)}</h3>{(['exercise', 'self-test'] as const).map(kind => <label className="field" key={kind}>{kind === 'exercise' ? '练习卷' : '自测卷'}<select value={chosen(topic, kind)?.runId ?? ''} onChange={event => setChoices(previous => ({ ...previous, [topic + kind]: event.target.value }))}><option value="">请选择</option>{candidates.filter(value => value.session.topic === topic && value.kind === kind).map(value => <option key={value.runId} value={value.runId}>{artifactVersionLabel(value)}{dev ? ` · ${value.runId}` : ''}{value.fingerprint === configuration?.configurationFingerprint ? '' : '（旧方案做的，不能用）'}</option>)}</select>{dev && <small>Run {chosen(topic, kind)?.runId}</small>}</label>)}{chosen(topic, 'self-test') && <LazyDetails title="预览自测卷">{() => <SessionArtifact value={chosen(topic, 'self-test')!} preferred />}</LazyDetails>}</section>)}<button disabled={tutorialBlocked || working > 0 || !state.canDeliver} onClick={() => action(deliver)}>开始评测</button>{working > 0 && <p role="status">正在评测，不会再调用模型。</p>}</>}</SessionDialog>}
  </section>;
}
