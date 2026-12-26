// 第十一关：一轮评测怎么跑（细案第十节）。三份交付题照桥头站、渡口站、集市站一份接一份跑，没人在旁边；
// 每份开始前项目恢复成那份的上午底稿，小本子换一本新的空本子。线断了的那一份记“未完成”，从头补跑，不算失败；
// 同一份连着三次未完成，这一轮停下，不出结果。三份都有了成功或失败才出结果，已经两份成功也等第三份跑完。
// 方案和模型在开始时锁住，每份开始前核对一次，变了这一轮作废。一份最多 60 次电话，一轮最多 180 次：
// 剩下的不够再跑一份（60 次）就停下，不出结果。怎么开一次运行、怎么跑测试由调用的地方给，和彩排一样。
import { ANNIVERSARY_LIMITS, ANNIVERSARY_RULE, AnniversaryRoundSchema, DELIVERY_SET_IDS, EvaluationReportSchema, attemptRunId, trialModelCalls } from '@agent-learning/contracts';
import type { AnniversaryRound, AnniversarySet, CasePlan, Diagnostic, EvaluationReport, FixedInput, RoundAttempt, RoundLock, SessionConfigurationSnapshot, TrialRun, VersionedRef } from '@agent-learning/contracts';
import { AnniversaryIncompleteError, runAnniversaryTrial } from './anniversary-trial';
import type { AnniversaryTrialDriver } from './anniversary-trial';

export interface AnniversaryRoundOptions {
  roundId: string; origin: 'real' | 'test';
  /** 开始时的方案和模型。 */
  lock: RoundLock;
  /** 交付的三份题，照桥头站、渡口站、集市站的顺序。 */
  sets: readonly AnniversarySet[];
  driver: AnniversaryTrialDriver;
  /** 新拿一本空的小本子，返回存它的位置。每次尝试都换新的。 */
  freshNotebook(set: AnniversarySet): Promise<string>;
  /** 现在的方案和模型，每份开始前核对。 */
  currentLock(): RoundLock;
  /** 站长点了停。 */
  signal?: AbortSignal;
  /** 每有变化（开始、一次尝试结束、停下）给页面一份最新的。 */
  onProgress?(round: AnniversaryRound): void;
  now?(): string; newId?(): string;
}

/** 页面上照原样显示的几句话。 */
export const ROUND_TEXT = Object.freeze({
  cancelled: '停了，这一轮作废，不出结果，方案解锁。',
  changed: '评测期间方案或模型变了，这一轮作废，要重新评测，三份都重跑。',
  budget: `这一轮剩下的次数不够再跑一份了（一份最多叫 ${ANNIVERSARY_LIMITS.trialModelCalls} 次模型，一轮最多 ${ANNIVERSARY_LIMITS.roundModelCalls} 次），停下，不出结果。`,
  stalled: (station: string) => `${station}连着 ${ANNIVERSARY_LIMITS.maxConsecutiveIncomplete} 次未完成，这一轮停下，不出结果。先看看模型服务连不连得上，再重新评测。`,
  broken: (station: string, detail: string) => `${station}没跑完，平台这边出错了：${detail}。这一轮停下，不出结果。`,
  passed: (successes: number) => `三份里成功 ${successes} 份，评测通过。`,
  notPassed: (successes: number) => `三份里成功 ${successes} 份，要 ${ANNIVERSARY_RULE.requiredSuccesses} 份才通过，这一轮没通过。`,
});

const sameLock = (a: RoundLock, b: RoundLock) => a.configurationFingerprint === b.configurationFingerprint && a.model === b.model;
const detailOf = (error: unknown) => error instanceof Error && error.message ? error.message : '没有说明';

/** 跑一轮评测，返回这一轮的记录。不抛错：平台出错也记成“停下”，写上原因。 */
export async function runAnniversaryRound(options: AnniversaryRoundOptions): Promise<AnniversaryRound> {
  const now = options.now ?? (() => new Date().toISOString()), newId = options.newId ?? (() => crypto.randomUUID());
  if (options.sets.map(set => set.id).join() !== DELIVERY_SET_IDS.join()) throw new Error('一轮评测跑交付的三份题：桥头站、渡口站、集市站，照这个顺序。');
  let round: AnniversaryRound = { roundId: options.roundId, origin: options.origin, lock: structuredClone(options.lock), startedAt: now(), endedAt: null, status: 'running', conclusion: null, reason: null, modelCalls: 0, sets: options.sets.map(set => ({ setId: set.id, attempts: [], result: null })) };
  // 每次给出去之前照规则核一遍；给出去的是副本，这里接着改自己这份。
  const publish = () => { AnniversaryRoundSchema.parse(round); options.onProgress?.(structuredClone(round)); return structuredClone(round); };
  const end = (status: 'stopped' | 'cancelled', reason: string) => { round = { ...round, status, reason, endedAt: now() }; return publish(); };
  publish();
  for (const [index, set] of options.sets.entries()) {
    const entry = round.sets[index]!;
    while (entry.result === null) {
      if (options.signal?.aborted) return end('cancelled', ROUND_TEXT.cancelled);
      if (!sameLock(options.currentLock(), round.lock)) return end('stopped', ROUND_TEXT.changed);
      if (entry.attempts.length >= ANNIVERSARY_LIMITS.maxConsecutiveIncomplete) return end('stopped', ROUND_TEXT.stalled(set.station));
      const left = ANNIVERSARY_LIMITS.roundModelCalls - round.modelCalls;
      if (left < ANNIVERSARY_LIMITS.trialModelCalls) return end('stopped', ROUND_TEXT.budget);
      const startedAt = now(), attemptId = newId();
      let attempt: RoundAttempt;
      try {
        const notebook = await options.freshNotebook(set);
        const outcome = await runAnniversaryTrial(set, options.driver, { attended: false, notebook, maxModelCalls: left });
        attempt = { attemptId, status: 'judged', startedAt, endedAt: now(), trial: outcome.trial, verdict: outcome.verdict };
      } catch (error) {
        if (!(error instanceof AnniversaryIncompleteError)) {
          if (options.signal?.aborted) return end('cancelled', ROUND_TEXT.cancelled);
          return end('stopped', ROUND_TEXT.broken(set.station, detailOf(error)));
        }
        attempt = { attemptId, status: 'incomplete', startedAt, endedAt: now(), half: error.half, reason: error.reason, runs: structuredClone([...error.runs]) as TrialRun[] };
      }
      if (options.signal?.aborted) return end('cancelled', ROUND_TEXT.cancelled);
      entry.attempts.push(attempt);
      round.modelCalls += attempt.status === 'judged' ? trialModelCalls(attempt.trial) : attempt.runs.reduce((sum, run) => sum + run.modelCalls, 0);
      if (attempt.status === 'judged') entry.result = attempt.verdict.success ? 'success' : 'failure';
      // 最后一份判完就出结果，下面一起给。
      if (round.sets.some(set => set.result === null)) publish();
    }
  }
  const successes = round.sets.filter(set => set.result === 'success').length;
  round = { ...round, status: 'completed', conclusion: successes >= ANNIVERSARY_RULE.requiredSuccesses ? 'passed' : 'not_passed', endedAt: now() };
  return publish();
}

/** 一轮的结论那句话：出了结果的照成功几份说，停下和作废的照原因说，在跑的是 null。 */
export function roundConclusionText(round: AnniversaryRound): string | null {
  if (round.status === 'running') return null;
  if (round.status !== 'completed') return round.reason;
  const successes = round.sets.filter(set => set.result === 'success').length;
  return round.conclusion === 'passed' ? ROUND_TEXT.passed(successes) : ROUND_TEXT.notPassed(successes);
}

/** 写成正式评测记录要的：方案的固定内容，和这一关的题、判定的版本。 */
export interface AnniversaryReportMaterial { configuration: SessionConfigurationSnapshot; scenario: VersionedRef; evaluator: VersionedRef }

const checkDiagnostic = (setId: string, id: number, message: string): Diagnostic => ({ code: `ANNIVERSARY_CHECK_${id}`, source: 'solution', severity: 'error', message, path: [setId, `check-${id}`], retryable: false });

/**
 * 把出了结果的一轮写成正式评测记录（3 次 2 过），拿去存通关。只有真的模型跑的（origin real）才写：
 * 体验模式、停下和作废的一轮都返回 null，不记成绩。每份题一个槽位，未完成的尝试记成“没结论”，判过的那次是这份的结果。
 */
export function anniversaryEvaluationReport(round: AnniversaryRound, material: AnniversaryReportMaterial): EvaluationReport | null {
  const checked = AnniversaryRoundSchema.parse(round);
  if (checked.origin !== 'real' || checked.status !== 'completed') return null;
  const { configuration } = material;
  const input = (setId: string): FixedInput => ({ inputVersion: '1.0.0', task: { roundId: checked.roundId, setId }, messages: [], conversationRevisionId: null, conversationGeneration: null });
  const cases: CasePlan[] = checked.sets.map(set => ({ caseId: set.setId, slotId: set.setId, seed: 'anniversary-delivery', input: input(set.setId), scenarioConfig: {} }));
  const slots = checked.sets.map(set => {
    const attempts = set.attempts.map(attempt => {
      const judgement = attempt.status === 'judged'
        ? { outcome: attempt.verdict.success ? 'success' as const : 'failure' as const, summary: attempt.verdict.success ? '8 条全绿' : attempt.verdict.checks.filter(check => !check.ok).map(check => `第 ${check.id} 条：${check.reason}`).join('\n'), diagnostics: attempt.verdict.checks.filter(check => !check.ok).map(check => checkDiagnostic(set.setId, check.id, check.reason!)), evidenceRefs: [] }
        : { outcome: 'inconclusive' as const, summary: `未完成：${attempt.reason}`, diagnostics: [{ code: 'ANNIVERSARY_INCOMPLETE', source: 'network' as const, severity: 'warning' as const, message: attempt.reason, path: [set.setId], retryable: true }], evidenceRefs: [] };
      return { attemptId: attempt.attemptId, runId: attemptRunId(attempt), startedAt: attempt.startedAt, endedAt: attempt.endedAt, judgement, evidence: null, cleanup: null, diagnostics: judgement.diagnostics };
    });
    const judged = set.attempts.at(-1)!;
    if (judged.status !== 'judged') throw new Error('出了结果的一轮，每份最后一次都判过');
    const accepted = { evaluationId: checked.roundId, slotId: set.setId, attemptId: judged.attemptId, runId: attemptRunId(judged), outcome: set.result!, summary: attempts.at(-1)!.judgement.summary, evidenceId: checked.roundId, acceptedAt: judged.endedAt };
    return { slotId: set.setId, caseId: set.setId, input: input(set.setId), seed: 'anniversary-delivery', attempts, acceptedResult: accepted };
  });
  return EvaluationReportSchema.parse({
    evaluationId: checked.roundId, status: 'completed', conclusion: checked.conclusion,
    snapshot: {
      snapshotId: checked.roundId, createdAt: checked.startedAt, levelId: configuration.levelId, levelVersion: configuration.levelVersion,
      solution: configuration.solution, program: configuration.program, sourceMap: configuration.program.sourceMap, bindings: configuration.solution.bindings,
      dependencies: configuration.program.dependencies, fixedInput: input('round'), cases, scenario: material.scenario, evaluator: material.evaluator,
      rule: { ...ANNIVERSARY_RULE }, anniversaryRound: { roundId: checked.roundId, lock: checked.lock, origin: 'real' },
    },
    slots, diagnostics: [], createdAt: checked.startedAt, updatedAt: checked.endedAt!,
  });
}
