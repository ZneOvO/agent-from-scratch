// 把工作台的真实状态变成引导要的样子：做到哪一步、哪里卡住了、员工该说哪句。不发请求，也不碰画布。
import { useEffect, useRef, useState } from 'react';
import type { CanvasGraph, Diagnostic, EditorGroup, ExecutionEvidence, JsonObject } from '@agent-learning/contracts';
import type { ReactionKey } from '../../story';
import { useEmployee, useStaff } from '../../story';
import type { CanvasRunView } from '../../workspace/canvas-api';
import { GUIDE_START, guideProgress, guideView, peeked, systemText } from './guide';
import type { GuideProgress, GuideView, GuidedLevel } from './guide';
import { greetingTrouble, rejectedTrouble, runTrouble, uncheckedTrouble } from './trouble';
import type { MissedGreeting } from './use-greeting';
import { readTrials } from '../guide/trials';
import type { Trouble, TroubleKind } from './trouble';

export interface CanvasGuideInput {
  level: GuidedLevel | undefined;
  graph: CanvasGraph; teachingState: JsonObject;
  /** 画布上的组，在编辑状态里。 */
  groups: readonly EditorGroup[];
  /** 聊天记录里有几条消息。 */
  history: number;
  /** “本轮用户消息”里现在装着的信。 */
  letter: string;
  /** 工具定义填好、确认过了。 */
  tool: boolean;
  connected: boolean;
  /** 打招呼没打通。只有第一关任务 1 会有，这时还没运行过。 */
  missed?: MissedGreeting | null;
  /** 正在用的模型服务，例如 DeepSeek。 */
  service: string;
  /** 现在这次授权是第几代。重新填一次 key 就会变。 */
  authorization: string;
  /** 开着的组件详情是哪种组件。 */
  inspected: string | null;
  /** run 的执行记录。没读到是 null。 */
  record?: ExecutionEvidence | null;
  /** 运行设置里的模型调用次数。 */
  maxModelCalls?: number;
  /** 通过了几轮练习；这一关通关过没有。 */
  completedRounds: number; cleared: boolean;
  running: boolean; run: CanvasRunView | null;
  /** run 的结果还对得上现在的方案。 */
  current: boolean;
  /** 自动核对没有做成。 */
  unchecked: boolean;
  /** 刚才点“运行”，编译说先后得学习者来定（有了判断和转圈，还没接执行线）。 */
  refused: boolean;
  explain(diagnostic: Diagnostic): string;
  /** 这次运行失败时停在哪个组件：画布上的名字。找不到就是空的。 */
  broken: string;
  save(progress: GuideProgress): void;
}
export interface CanvasGuide { level: GuidedLevel; progress: GuideProgress; view: GuideView; trouble: Trouble | null; reaction: ReactionKey | null; passed: boolean }
interface Failure { runId: string; kind: TroubleKind; authorization: string; again: boolean }
const ENDED = ['completed', 'failed', 'cancelled', 'interrupted'];

export function useCanvasGuide(input: CanvasGuideInput): CanvasGuide | null {
  const { level, run, running } = input, hired = useStaff() !== null, staff = useEmployee(false);
  const progress = level ? guideProgress(input.teachingState, level.tasks.length) : GUIDE_START;
  // 只认这次打开期间亲眼看着失败的运行。刷新以后 key 没了，再说“key 不对”就是乱说。
  const [failure, setFailure] = useState<Failure | null>(null), watching = useRef(false), diagnostics = run?.report?.diagnostics ?? [];
  const own = level?.failures?.(progress.task, input.maxModelCalls ?? 0) ?? {};
  useEffect(() => {
    if (running) { watching.current = true; return; }
    if (!run || !ENDED.includes(run.status) || !watching.current) return;
    // 服务商拒绝、断网这类外面的毛病记成 interrupted，不是 failed。两种都要说清楚。
    if (run.status !== 'failed' && run.status !== 'interrupted') { watching.current = false; if (run.status === 'completed') setFailure(null); return; }
    if (!run.report) return;
    watching.current = false;
    const { kind } = runTrouble(diagnostics, input.service, false, input.explain, input.broken, own);
    setFailure(old => ({ runId: run.runId, kind, authorization: input.authorization, again: old?.kind === kind }));
  }, [running, run?.runId, run?.status, Boolean(run?.report)]);

  const task = level?.tasks[progress.task - 1], passed = task?.run === 'final' ? input.cleared : typeof task?.run === 'number' && input.completedRounds >= task.run;
  const trials = readTrials(input.teachingState);
  const view = level ? guideView(level, progress, { groups: input.groups, grouped: progress.grouped === true, graph: input.graph, connected: input.connected, greeting: progress.greeting ?? null, hired, inspected: input.inspected, passed, finished: progress.finished, refused: progress.refused === true, system: systemText(input.graph), staff: staff.id ? staff.name : '', history: input.history, letter: input.letter, tried: Object.keys(trials), tool: input.tool, seen: progress.seen ?? [], record: input.record ?? null }) : null;
  const step = view?.steps[view.at]?.step;
  // 走到“先点运行试试”这一步时，看到编译说“先后得您来定”就算做到。只编译，不调用模型。
  const refusing = step?.id === 'refuse' && input.refused;
  useEffect(() => { if (level && refusing && !progress.refused) input.save({ ...progress, refused: true }); }, [refusing, progress.refused, progress.task]);
  // 带着合的那一组合好、展开看过、又收起来，就记下合过了。以后拆了也不再插那两步。
  const grouping = Boolean(level?.grouping && peeked(input.graph, input.groups, level.grouping));
  useEffect(() => { if (level && grouping && !progress.grouped) input.save({ ...progress, grouped: true }); }, [grouping, progress.grouped, progress.task]);
  if (!level || !view) return null;

  const failed = !running && failure && failure.runId === run?.runId ? failure : null;
  const fixed = Boolean(failed && (failed.kind === 'credential' || failed.kind === 'address') && failed.authorization !== input.authorization);
  // 先照现在的样子跑的那几次不核对：没通过也不说，等补好了再跑。
  const trying = Boolean(step?.trial) || Object.values(trials).some(trial => 'runId' in trial && trial.runId === run?.runId);
  const judgment = !running && input.current && !trying ? run?.evaluation : null;
  const trouble = running ? null
    : input.missed ? greetingTrouble(input.missed.diagnostics, input.service, input.missed.again, input.explain)
    : failed && !fixed ? runTrouble(diagnostics, input.service, failed.again, input.explain, input.broken, own)
    : judgment?.outcome === 'failure' ? rejectedTrouble(judgment.summary, task?.stuck)
    : judgment?.outcome === 'inconclusive' ? { ...rejectedTrouble(judgment.summary), kind: 'unchecked' as const, title: uncheckedTrouble.title }
    : input.unchecked && !trying ? uncheckedTrouble : null;
  return { level, progress, view, trouble, passed, reaction: level.reaction({ task: progress.task, running, trouble: trouble?.kind ?? null, again: failed?.again ?? false, fixed, passed, finished: progress.finished, done: view.at < 0 }) };
}
