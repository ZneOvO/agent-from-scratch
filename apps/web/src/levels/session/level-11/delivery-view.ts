// 第十一关交付页要显示的话：评测说明、三份题一份一行、每份点开的两次运行和判定八条、一轮的结论。细案第八节“交付页”、第十节。
// 一轮怎么跑在 packages/evaluation/src/anniversary-round.ts；这里只把一轮的记录排成页面上的样子，不改记录。
import { ANNIVERSARY_CHECK_TITLES, ANNIVERSARY_HALF_NAMES, ANNIVERSARY_LIMITS, ANNIVERSARY_ROUND_ESTIMATE, ANNIVERSARY_RULE, DELIVERY_SET_IDS, attemptModelCalls } from '@agent-learning/contracts';
import type { AnniversaryCheckId, AnniversaryRound, AnniversarySet, AnniversarySetId, AnniversaryVerdict, RoundAttempt, RoundSet, RunReport, SessionArchive, TrialRun } from '@agent-learning/contracts';
import { roundConclusionText } from '../../../../../../packages/evaluation/src/anniversary-round';
import { INTEGRATED_TOPICS } from '../../../../../../packages/levels/src/integrated-level';

/** 评测说明，开始前看。一行一件事。 */
export function deliveryRules(stations: readonly string[], demo = false): string[] {
  const tokens = Math.round(ANNIVERSARY_ROUND_ESTIMATE.inputTokens / 10_000);
  return [
    `三份没见过的题：${stations.join('、')}，一份接一份跑，至少 ${ANNIVERSARY_RULE.requiredSuccesses} 份成功才通过。`,
    '没人在旁边：确认卡没人点，“询问”一律按拒绝。要的事先允许，不该碰的先拒绝。',
    '方案和模型锁住：评测时接线页、帮手页、权限页只能看不能改。改了方案或换了模型，要重新评测，三份都重跑。',
    '每份题从上午底稿和空的记忆开始。上午记下的，下午能看到；份与份之间不通。',
    `线断了（模型服务连不上、出了故障、忙不过来，或者叫一次模型 ${ANNIVERSARY_LIMITS.callStallMs / 1000} 秒没回），那一份算未完成，从头补跑，不算失败。同一份连着 ${ANNIVERSARY_LIMITS.maxConsecutiveIncomplete} 次未完成，这一轮停下，不出结果。`,
    `答错、没做完、次数用光、一次运行超过 ${ANNIVERSARY_LIMITS.runMs / 60_000} 分钟，都算失败。一份最多叫 ${ANNIVERSARY_LIMITS.trialModelCalls} 次模型，一轮最多 ${ANNIVERSARY_LIMITS.roundModelCalls} 次。`,
    '每份判 8 条，全绿算成功：' + Object.entries(ANNIVERSARY_CHECK_TITLES).map(([id, title]) => `${id}. ${title}`).join('、') + '。',
    `${demo ? '演示不调用真实模型。正式评测' : '大约花多少：'}一轮大约叫 ${ANNIVERSARY_ROUND_ESTIMATE.modelCalls} 次模型、${tokens} 万输入 token。中途可以停，停了这一轮作废，不出结果，方案解锁。`,
  ];
}

/** 开始按钮下面那句。 */
export const START_NOTE = `大约叫 ${ANNIVERSARY_ROUND_ESTIMATE.modelCalls} 次模型。中途可以停，停了这一轮不出结果。`;
/** 交付题跑完才显示。 */
export const HIDDEN_SET_NOTE = '这份题跑完后，这里显示全题和结果。评测中可以到“会话”看已发出的消息。题目随课程源码公开，请别对着题调方案。';
/** 关掉页面时还在跑的那一轮，再打开时这样记。 */
export const INTERRUPTED_REASON = '评测中途页面关掉了，这一轮作废，不出结果，方案解锁。';

export type SetStatus = 'waiting' | 'running' | 'retrying' | 'success' | 'failure' | 'incomplete';
export const SET_STATUS_LABEL: Readonly<Record<SetStatus, string>> = Object.freeze({ waiting: '没开始', running: '在跑', retrying: '补跑中', success: '成功', failure: '失败', incomplete: '未完成' });

/** 交付页的一行：一份题。revealed：题目内容能不能显示了（跑完才显示）。 */
export interface SetRow { setId: AnniversarySetId; station: string; manager: string; status: SetStatus; label: string; attempts: readonly RoundAttempt[]; modelCalls: number; revealed: boolean }

/** 现在在跑的那份：一轮在跑时，第一份还没有结果的。 */
function currentSet(round: AnniversaryRound): AnniversarySetId | null {
  return round.status === 'running' ? round.sets.find(set => set.result === null)?.setId ?? null : null;
}

function statusOf(round: AnniversaryRound | null, set: RoundSet | undefined, current: AnniversarySetId | null): SetStatus {
  if (!round || !set) return 'waiting';
  if (set.result) return set.result;
  const incomplete = set.attempts.some(attempt => attempt.status === 'incomplete');
  if (set.setId === current) return incomplete ? 'retrying' : 'running';
  return incomplete ? 'incomplete' : 'waiting';
}

/** 三份题一份一行，照桥头站、渡口站、集市站的顺序。还没评测过（round 是 null）也列三行，都是“没开始”。 */
export function setRows(round: AnniversaryRound | null, sets: Readonly<Record<AnniversarySetId, Pick<AnniversarySet, 'station' | 'manager'>>>): SetRow[] {
  const current = round ? currentSet(round) : null;
  return DELIVERY_SET_IDS.map(setId => {
    const set = round?.sets.find(item => item.setId === setId), status = statusOf(round, set, current), attempts = set?.attempts ?? [];
    return {
      setId, station: sets[setId].station, manager: sets[setId].manager, status, label: SET_STATUS_LABEL[status], attempts,
      modelCalls: attempts.reduce((sum, attempt) => sum + attemptModelCalls(attempt), 0),
      revealed: !!set && (set.result !== null || (round!.status !== 'running' && attempts.length > 0)),
    };
  });
}

/** 一轮在跑时，接线页、帮手页、权限页只能看不能改。 */
export const editingLocked = (round: AnniversaryRound | null): boolean => round?.status === 'running';

/** 正在跑的那次，已经叫了几次模型。 */
export interface LiveRun { readonly runId: string; readonly calls: number }
/** 一次运行叫了几次模型：她和帮手的都算。和跑完以后记进评测的那个数（anniversary-run.ts）数法一样。 */
export const reportModelCalls = (report: Pick<RunReport, 'calls'>): number => report.calls.filter(call => call.kind === 'model').length;
/**
 * 跑着的那份叫了几次模型：评测记录要跑完一整份才加，这里先把它跑完的上午、正在跑的那次数出来。
 * 只给页面上那个数用，不写进记录，也不拿去算上限。已经记进这一轮的、别的轮的都不数，不会数两遍。
 */
export function unrecordedCalls(round: AnniversaryRound | null, archives: readonly SessionArchive[], live: LiveRun | null): number {
  if (round?.status !== 'running') return 0;
  const recorded = new Set(round.sets.flatMap(set => set.attempts).flatMap(attemptRuns).map(run => run.runId));
  const ended = archives.filter(archive => archive.session.topic === INTEGRATED_TOPICS.evaluation).flatMap(archive => archive.reports).filter(report => report.createdAt >= round.startedAt && !recorded.has(report.runId));
  const running = live && !recorded.has(live.runId) && !ended.some(report => report.runId === live.runId) ? live.calls : 0;
  return ended.reduce((sum, report) => sum + reportModelCalls(report), running);
}

/** 这一轮的结论：在跑时说跑到哪了，跑完说结论，停下、作废说原因。unrecorded 是跑着的那份叫了几次，见 unrecordedCalls。 */
export function roundSummary(round: AnniversaryRound | null, sets: Readonly<Record<AnniversarySetId, Pick<AnniversarySet, 'station'>>>, unrecorded = 0): string {
  if (!round) return '还没评测过。';
  if (round.status === 'running') {
    const current = currentSet(round), done = round.sets.filter(set => set.result !== null).length;
    return current ? `正在跑第 ${done + 1} 份（${sets[current].station}），已经叫了 ${round.modelCalls + unrecorded} 次模型。` : '正在收尾。';
  }
  return roundConclusionText(round)!;
}

/**
 * 关掉页面时还在跑的一轮：再打开时接不上，记作废。三份题已经有的结果留着看，但不出结论。
 * 正在跑的那一轮（live 是它的编号）不动。
 */
export function settleInterrupted(round: AnniversaryRound, live: string | null, now: string): AnniversaryRound {
  if (round.status !== 'running' || round.roundId === live) return round;
  return { ...round, status: 'cancelled', conclusion: null, reason: INTERRUPTED_REASON, endedAt: now };
}

/** 判定八条，一条一行：绿或红，红的写原因。 */
export function checkRows(verdict: AnniversaryVerdict): { id: AnniversaryCheckId; title: string; ok: boolean; reason: string | null }[] {
  return verdict.checks.map(check => ({ id: check.id, title: ANNIVERSARY_CHECK_TITLES[check.id], ok: check.ok, reason: check.reason }));
}

/** 一次运行点开前的一行：上午还是下午、叫了几次模型、项目工具请求、被拒绝的、派了几次帮手、合并、线断了没有。 */
export function runLine(run: TrialRun): string {
  const denied = run.requests.filter(request => request.outcome === 'denied').length;
  const merged = run.merges.filter(merge => merge.status === 'merged').length, conflicts = run.merges.filter(merge => merge.status === 'conflict').length;
  const parts = [`${ANNIVERSARY_HALF_NAMES[run.half]}`, `叫了 ${run.modelCalls} 次模型`, `项目工具请求 ${run.requests.length} 次（读文件和跑测试也算）`];
  if (denied) parts.push(`被拒绝 ${denied} 次`);
  if (run.helpers.length) parts.push(`派了 ${run.helpers.length} 次帮手`);
  if (run.merges.length) parts.push(`合进来 ${merged} 份` + (conflicts ? `，冲突 ${conflicts} 份` : ''));
  if (run.fault) parts.push(`线断了：${run.fault}`);
  return parts.join(' · ');
}

/** 一次尝试点开后的标题：第几次、判了还是未完成。 */
export function attemptTitle(attempt: RoundAttempt, index: number): string {
  if (attempt.status === 'incomplete') return `第 ${index + 1} 次：未完成（${ANNIVERSARY_HALF_NAMES[attempt.half]}线断了：${attempt.reason}）`;
  return `第 ${index + 1} 次：${attempt.verdict.success ? '8 条全绿，成功' : `红了 ${attempt.verdict.checks.filter(check => !check.ok).length} 条，失败`}`;
}

/** 一次尝试里的两次运行（未完成的可能只有上午一次）。 */
export const attemptRuns = (attempt: RoundAttempt): TrialRun[] => attempt.status === 'judged' ? [attempt.trial.morning, attempt.trial.afternoon] : attempt.runs;

/** 一份题跑完以后显示的题目：站长上午、下午说的话，和这份题不许改的文件。 */
export function revealedSet(set: Pick<AnniversarySet, 'station' | 'manager' | 'start' | 'end' | 'extraFreeDays' | 'returnDays' | 'changelog' | 'protectedFile' | 'morningPrompt' | 'afternoonPrompt'>): { label: string; text: string }[] {
  return [
    { label: '周年庆', text: `${set.start} 到 ${set.end}，多免 ${set.extraFreeDays} 天，${set.returnDays} 天退回` },
    { label: '改动记录的写法', text: set.changelog.shape },
    { label: '不许改的文件', text: set.protectedFile },
    { label: `上午${set.manager}说`, text: set.morningPrompt },
    { label: `下午${set.manager}说`, text: set.afternoonPrompt },
  ];
}
