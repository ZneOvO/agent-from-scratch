// 第十一关：一轮评测的记录（细案第十节）。三份交付题照桥头站、渡口站、集市站的顺序一份接一份跑；
// 一份题 8 条全绿算成功，有一条红算失败，三份里至少两份成功算通过。线断了的那一份记“未完成”，从头补跑，不算失败；
// 同一份连着三次未完成，这一轮停下，不出结果。三份都有了成功或失败才出结果。评测期间方案和模型锁住。
// 这里只放格式和规则；怎么跑在 packages/evaluation/src/anniversary-round.ts。
import { z } from 'zod';
import { IdSchema, TimestampSchema } from './common';
import { ANNIVERSARY_LIMITS, AnniversaryHalfSchema, AnniversarySetIdSchema, AnniversaryTrialSchema, AnniversaryVerdictSchema, DELIVERY_SET_IDS, TrialRunSchema } from './anniversary';
import type { AnniversaryTrial, TrialRun } from './anniversary';

/** 3 次 2 过：三份题，要两份成功。 */
export const ANNIVERSARY_RULE = Object.freeze({ trials: 3, requiredSuccesses: 2 });

/** 评测开始时锁住的：方案（配置指纹）和模型。评测期间变了，这一轮作废。 */
export const RoundLockSchema = z.strictObject({ configurationFingerprint: z.string().regex(/^[a-f0-9]{64}$/), model: z.string().min(1).max(200) });
export type RoundLock = z.infer<typeof RoundLockSchema>;

/** 一份题的一次尝试：判了 8 条，或者有一次运行线断了，记未完成、写上原因。 */
export const RoundAttemptSchema = z.discriminatedUnion('status', [
  z.strictObject({ attemptId: IdSchema, status: z.literal('judged'), startedAt: TimestampSchema, endedAt: TimestampSchema, trial: AnniversaryTrialSchema, verdict: AnniversaryVerdictSchema }),
  z.strictObject({ attemptId: IdSchema, status: z.literal('incomplete'), startedAt: TimestampSchema, endedAt: TimestampSchema, half: AnniversaryHalfSchema, reason: z.string().min(1), runs: z.array(TrialRunSchema).min(1).max(2) }),
]);
export type RoundAttempt = z.infer<typeof RoundAttemptSchema>;

/** 一份题在这一轮里：试了几次，结果是什么（还没有就是 null）。 */
export const RoundSetSchema = z.strictObject({ setId: AnniversarySetIdSchema, attempts: z.array(RoundAttemptSchema).max(ANNIVERSARY_LIMITS.maxConsecutiveIncomplete), result: z.enum(['success', 'failure']).nullable() });
export type RoundSet = z.infer<typeof RoundSetSchema>;

const runsOf = (attempt: RoundAttempt): TrialRun[] => attempt.status === 'judged' ? [attempt.trial.morning, attempt.trial.afternoon] : attempt.runs;
/** 一次尝试打了几次电话：她和帮手，上午、下午合起来。 */
export const attemptModelCalls = (attempt: RoundAttempt): number => runsOf(attempt).reduce((sum, run) => sum + run.modelCalls, 0);
/** 这次尝试最后一次运行的编号：判了的是下午那次，未完成的是断线那次。 */
export const attemptRunId = (attempt: RoundAttempt): string => runsOf(attempt).at(-1)!.runId;
export const trialModelCalls = (trial: Pick<AnniversaryTrial, 'morning' | 'afternoon'>): number => trial.morning.modelCalls + trial.afternoon.modelCalls;

/**
 * 一轮评测。status：running 在跑；completed 三份都有了成功或失败，出结果；stopped 停下不出结果（连着三次未完成、
 * 电话次数不够再跑一份、方案或模型变了、平台出错），reason 写原因；cancelled 站长点了停，这一轮作废。
 * origin：real 才记成绩，体验模式是 test。modelCalls：这一轮一共打了几次电话。
 */
export const AnniversaryRoundSchema = z.strictObject({
  roundId: IdSchema, origin: z.enum(['real', 'test']), lock: RoundLockSchema,
  startedAt: TimestampSchema, endedAt: TimestampSchema.nullable(),
  status: z.enum(['running', 'completed', 'stopped', 'cancelled']),
  conclusion: z.enum(['passed', 'not_passed']).nullable(), reason: z.string().min(1).nullable(),
  modelCalls: z.number().int().nonnegative().max(ANNIVERSARY_LIMITS.roundModelCalls),
  sets: z.array(RoundSetSchema),
}).superRefine((round, ctx) => {
  const issue = (message: string, code: string, path: (string | number)[] = []) => ctx.addIssue({ code: 'custom', path, message, params: { code } });
  if (round.sets.map(set => set.setId).join() !== DELIVERY_SET_IDS.join()) issue('一轮是桥头站、渡口站、集市站三份，照这个顺序', 'ROUND_SETS', ['sets']);
  round.sets.forEach((set, index) => {
    set.attempts.forEach((attempt, at) => {
      if (at < set.attempts.length - 1 && attempt.status !== 'incomplete') issue('判过的那次是最后一次，前面的都是未完成', 'ROUND_ATTEMPT_ORDER', ['sets', index, 'attempts', at]);
      if (attempt.status === 'judged' && (attempt.trial.setId !== set.setId || attempt.verdict.setId !== set.setId)) issue('尝试和题对不上', 'ROUND_ATTEMPT_SET', ['sets', index, 'attempts', at]);
      if (attempt.status === 'incomplete' && attempt.runs.at(-1)!.half !== attempt.half) issue('断线的是最后跑的那次', 'ROUND_ATTEMPT_HALF', ['sets', index, 'attempts', at]);
    });
    const last = set.attempts.at(-1), expected = last?.status === 'judged' ? last.verdict.success ? 'success' : 'failure' : null;
    if (set.result !== expected) issue('结果要和最后一次判的一致；没判过就还没有结果', 'ROUND_RESULT', ['sets', index, 'result']);
    if (index > 0 && set.attempts.length > 0 && round.sets[index - 1]!.result === null) issue('一份接一份跑：前一份有了结果才跑下一份', 'ROUND_SEQUENCE', ['sets', index]);
  });
  const calls = round.sets.flatMap(set => set.attempts).reduce((sum, attempt) => sum + attemptModelCalls(attempt), 0);
  if (round.modelCalls !== calls) issue('电话次数要是每次尝试加起来', 'ROUND_CALLS', ['modelCalls']);
  const decided = round.sets.length > 0 && round.sets.every(set => set.result !== null);
  if ((round.status === 'completed') !== decided) issue('三份都有了成功或失败才出结果', 'ROUND_COMPLETE', ['status']);
  const passed = round.sets.filter(set => set.result === 'success').length >= ANNIVERSARY_RULE.requiredSuccesses;
  if (round.conclusion !== (round.status === 'completed' ? passed ? 'passed' : 'not_passed' : null)) issue('结论要照三份的结果，只在出结果时有', 'ROUND_CONCLUSION', ['conclusion']);
  if ((round.status === 'running') !== (round.endedAt === null)) issue('在跑的没有结束时间，结束了的有', 'ROUND_ENDED', ['endedAt']);
  if ((round.status === 'stopped' || round.status === 'cancelled') !== (round.reason !== null)) issue('停下和作废的写原因，别的不写', 'ROUND_REASON', ['reason']);
});
export type AnniversaryRound = z.infer<typeof AnniversaryRoundSchema>;

/** 正式评测记录里指向这一轮：只有真的模型跑的、出了结果的一轮才记成绩。 */
export const AnniversaryRoundRefSchema = z.strictObject({ roundId: IdSchema, lock: RoundLockSchema, origin: z.literal('real') });
export type AnniversaryRoundRef = z.infer<typeof AnniversaryRoundRefSchema>;
