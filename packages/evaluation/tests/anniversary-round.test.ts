// 第十一关一轮评测（细案第十节）：三份交付题一份接一份跑；每份重置项目、换新的空小本子；线断了补跑；
// 同一份连着三次未完成就停；方案和模型锁住；三份都有了成功或失败才出结果；只有真的模型跑的才写成正式记录。
import { describe, expect, it } from 'vitest';
import { AnniversaryRoundSchema, DELIVERY_SET_IDS, EvaluationReportSchema } from '@agent-learning/contracts';
import type { AnniversaryRound, RoundLock, SessionConfigurationSnapshot, TrialRun } from '@agent-learning/contracts';
import { ANNIVERSARY_SETS } from '../../levels/src/anniversary-sets';
import { anniversaryEvaluationReport, roundConclusionText, ROUND_TEXT, runAnniversaryRound } from '../src';
import type { AnniversaryHalfInput, AnniversaryRoundOptions } from '../src';
import { goodDriver } from './anniversary-driver';

const SETS = DELIVERY_SET_IDS.map(id => ANNIVERSARY_SETS[id]);
const LOCK: RoundLock = { configurationFingerprint: 'a'.repeat(64), model: 'deepseek-chat' };
type Change = (run: TrialRun, input: AnniversaryHalfInput, call: number) => void;

function round(change: Change = () => undefined, extra: Partial<AnniversaryRoundOptions> = {}, calls?: { morning: number; afternoon: number }) {
  const driver = goodDriver(change, calls), books: string[] = [], progress: AnniversaryRound[] = [];
  let tick = 0, ids = 0;
  const options: AnniversaryRoundOptions = {
    roundId: 'round-1', origin: 'real', lock: LOCK, sets: SETS, driver: driver.value,
    async freshNotebook(set) { const book = `ws::anniversary:${set.id}:evaluation-${books.length + 1}`; books.push(book); return book; },
    currentLock: () => LOCK, onProgress: value => progress.push(value),
    now: () => new Date(Date.UTC(2026, 11, 19, 18, 0, tick++)).toISOString(), newId: () => `attempt-${++ids}`,
    ...extra,
  };
  return { driver, books, progress, done: runAnniversaryRound(options) };
}
/** 让某份题的下午动了站长说谁都不许改的那个文件：判定第 4 条红，这份失败。 */
const breakReport = (setId: string): Change => (run, input) => { if (input.set.id === setId && run.half === 'afternoon') run.after = { ...run.after, [input.set.protectedFile]: `${input.project[input.set.protectedFile]}# 顺手改一下\n` }; };

describe('一轮评测怎么跑', () => {
  it('三份照桥头站、渡口站、集市站的顺序跑；每份从上午底稿和一本新的空小本子开始，没人在旁边', async () => {
    const { driver, books, done } = round();
    const result = await done;
    expect(driver.inputs.map(input => [input.set.id, input.half])).toEqual(DELIVERY_SET_IDS.flatMap(id => [[id, 'morning'], [id, 'afternoon']]));
    expect(driver.inputs.filter(input => input.half === 'morning').map(input => input.project)).toEqual(SETS.map(set => set.morning));
    expect(driver.inputs.every(input => input.attended === false)).toBe(true);
    expect(new Set(books).size).toBe(3);
    expect(driver.inputs.map(input => input.notebook)).toEqual(books.flatMap(book => [book, book]));
    expect(result).toMatchObject({ status: 'completed', conclusion: 'passed', reason: null, modelCalls: 66 });
    expect(result.sets.map(set => set.result)).toEqual(['success', 'success', 'success']);
    expect(roundConclusionText(result)).toBe(ROUND_TEXT.passed(3));
  });
  it('一份题最多 60 次电话：下午拿到的是 60 减上午用掉的', async () => {
    const { driver, done } = round();
    await done;
    expect(driver.inputs.slice(0, 2).map(input => input.maxModelCalls)).toEqual([60, 53]);
  });
  it('两份成功一份失败也通过；一份成功两份失败不通过', async () => {
    expect((await round(breakReport('ferry')).done)).toMatchObject({ status: 'completed', conclusion: 'passed' });
    const failed = await round((run, input, call) => { breakReport('bridge')(run, input, call); breakReport('market')(run, input, call); }).done;
    expect(failed).toMatchObject({ status: 'completed', conclusion: 'not_passed' });
    expect(failed.sets.map(set => set.result)).toEqual(['failure', 'success', 'failure']);
    expect(roundConclusionText(failed)).toBe('三份里成功 1 份，要 2 份才通过，这一轮没通过。');
    const verdict = failed.sets[0]!.attempts[0]!;
    expect(verdict.status === 'judged' && verdict.verdict.checks.find(check => !check.ok)?.id).toBe(4);
  });
  it('已经两份成功，第三份也照样跑完才出结果', async () => {
    const { driver, progress, done } = round(breakReport('market'));
    const result = await done;
    expect(driver.inputs.filter(input => input.set.id === 'market')).toHaveLength(2);
    expect(progress.filter(item => item.status === 'completed')).toHaveLength(1);
    expect(progress.at(-2)).toMatchObject({ status: 'running', conclusion: null });
    expect(result.sets.map(set => set.result)).toEqual(['success', 'success', 'failure']);
  });
  it('线断了：那一份记未完成和原因，从头补跑，换新的小本子，不算失败', async () => {
    const { driver, books, done } = round((run, input, call) => { if (input.set.id === 'ferry' && run.half === 'afternoon' && call === 4) run.fault = '模型服务返回 429'; });
    const result = await done;
    const ferry = result.sets[1]!;
    expect(ferry.attempts.map(attempt => attempt.status)).toEqual(['incomplete', 'judged']);
    expect(ferry.attempts[0]).toMatchObject({ half: 'afternoon', reason: '模型服务返回 429' });
    expect(ferry.result).toBe('success');
    expect(driver.inputs.filter(input => input.set.id === 'ferry').map(input => input.half)).toEqual(['morning', 'afternoon', 'morning', 'afternoon']);
    expect(books).toHaveLength(4);
    expect(result).toMatchObject({ status: 'completed', conclusion: 'passed', modelCalls: 88 });
  });
  it('同一份连着三次未完成，这一轮停下，不出结果，后面的不跑', async () => {
    const { driver, done } = round((run, input) => { if (input.set.id === 'bridge' && run.half === 'morning') run.fault = '模型服务连不上'; });
    const result = await done;
    expect(result).toMatchObject({ status: 'stopped', conclusion: null, reason: ROUND_TEXT.stalled('桥头站') });
    expect(result.sets[0]!.attempts).toHaveLength(3);
    expect(driver.inputs.every(input => input.set.id === 'bridge')).toBe(true);
    expect(roundConclusionText(result)).toBe('桥头站连着 3 次未完成，这一轮停下，不出结果。先看看模型服务连不连得上，再重新评测。');
  });
  it('电话不够再跑一份（60 次）就停下：一轮最多 180 次', async () => {
    // 每份都用满 60 次，桥头站第一次下午断线：再补跑就超过 180 次。
    const { done } = round((run, input, call) => { if (input.set.id === 'bridge' && run.half === 'afternoon' && call === 2) run.fault = '一次电话 60 秒没回'; }, {}, { morning: 20, afternoon: 40 });
    const result = await done;
    expect(result.sets.map(set => set.attempts.length)).toEqual([2, 1, 0]);
    expect(result).toMatchObject({ status: 'stopped', reason: ROUND_TEXT.budget, modelCalls: 180 });
  });
  it('评测期间方案或模型变了，这一轮作废', async () => {
    let lock = LOCK;
    const { done } = round((run, input) => { if (input.set.id === 'ferry' && run.half === 'afternoon') lock = { ...LOCK, model: 'other-model' }; }, { currentLock: () => lock });
    const result = await done;
    expect(result).toMatchObject({ status: 'stopped', reason: ROUND_TEXT.changed });
    expect(result.sets.map(set => set.result)).toEqual(['success', 'success', null]);
  });
  it('站长点了停：这一轮作废，不出结果', async () => {
    const controller = new AbortController();
    const { driver, done } = round((run, input) => { if (input.set.id === 'bridge' && run.half === 'afternoon') controller.abort(); }, { signal: controller.signal });
    const result = await done;
    expect(result).toMatchObject({ status: 'cancelled', conclusion: null, reason: ROUND_TEXT.cancelled });
    expect(result.sets.every(set => set.attempts.length === 0)).toBe(true);
    expect(driver.inputs).toHaveLength(2);
  });
  it('平台出错（比如沙箱没起来）：停下，写上原因', async () => {
    const { driver, done } = round();
    const broken = { ...driver.value, async runTests() { throw new Error('沙箱没起来'); } };
    const result = await runAnniversaryRound({ roundId: 'r', origin: 'real', lock: LOCK, sets: SETS, driver: broken, freshNotebook: async () => 'b', currentLock: () => LOCK });
    await done;
    expect(result).toMatchObject({ status: 'stopped', reason: '桥头站没跑完，平台这边出错了：沙箱没起来。这一轮停下，不出结果。' });
  });
  it('只跑交付的三份，顺序也不能换', async () => {
    const { driver } = round();
    await expect(runAnniversaryRound({ roundId: 'r', origin: 'real', lock: LOCK, sets: [...SETS].reverse(), driver: driver.value, freshNotebook: async () => 'b', currentLock: () => LOCK })).rejects.toThrow('桥头站、渡口站、集市站');
    await expect(runAnniversaryRound({ roundId: 'r', origin: 'real', lock: LOCK, sets: [ANNIVERSARY_SETS.home, ...SETS.slice(1)], driver: driver.value, freshNotebook: async () => 'b', currentLock: () => LOCK })).rejects.toThrow('交付的三份题');
  });
  it('每次变化都给页面一份最新的，都合规则', async () => {
    const { progress, done } = round((run, input, call) => { if (input.set.id === 'market' && call === 5) run.fault = '模型服务返回 5xx'; });
    await done;
    expect(progress[0]).toMatchObject({ status: 'running', modelCalls: 0 });
    expect(progress.map(item => item.sets.flatMap(set => set.attempts).length)).toEqual([0, 1, 2, 3, 4]);
    for (const item of progress) expect(AnniversaryRoundSchema.safeParse(item).success).toBe(true);
  });
});

describe('一轮的记录', () => {
  it('记录自己对不上的不收：结果和判定不一致、没跑完就出结论、电话次数不对、跳着跑', async () => {
    const good = await round().done;
    const broken = (change: (value: AnniversaryRound) => void) => { const value = structuredClone(good); change(value); return AnniversaryRoundSchema.safeParse(value).success; };
    expect(broken(() => undefined)).toBe(true);
    expect(broken(value => { value.sets[0]!.result = 'failure'; })).toBe(false);
    expect(broken(value => { value.sets[2] = { setId: 'market', attempts: [], result: null }; value.modelCalls = 44; })).toBe(false);
    expect(broken(value => { value.modelCalls = 10; })).toBe(false);
    expect(broken(value => { value.conclusion = 'not_passed'; })).toBe(false);
    expect(broken(value => { value.sets[0] = { setId: 'bridge', attempts: [], result: null }; value.modelCalls = 44; value.status = 'stopped'; value.conclusion = null; value.reason = '停了'; })).toBe(false);
    expect(broken(value => { value.sets.reverse(); })).toBe(false);
  });
});

describe('写成正式评测记录', () => {
  const configuration = { schemaVersion: '1.0.0', levelId: 'integrated', levelVersion: '1.0.0', solution: {}, program: {}, limits: {} } as unknown as SessionConfigurationSnapshot;
  const material = (value: SessionConfigurationSnapshot) => ({ configuration: value, scenario: { id: 'anniversary-sets', version: '1.0.0' }, evaluator: { id: 'anniversary-eight-checks', version: '1.0.0' } });
  it('只有真的模型跑的、出了结果的一轮才写；体验模式和停下的不记成绩', async () => {
    const test = await round(() => undefined, { origin: 'test' }).done;
    expect(anniversaryEvaluationReport(test, material(configuration))).toBeNull();
    const stopped = await round((run, input) => { if (input.set.id === 'bridge' && run.half === 'morning') run.fault = '模型服务连不上'; }).done;
    expect(anniversaryEvaluationReport(stopped, material(configuration))).toBeNull();
  });
  it('3 次 2 过，一份题一个槽位；补跑的那次记成没结论，判过的是这份的结果', async () => {
    const { configuration: real } = await import('./anniversary-configuration');
    const result = await round((run, input, call) => { if (input.set.id === 'ferry' && call === 3) run.fault = '模型服务返回 429'; breakReport('market')(run, input, call); }).done;
    const report = anniversaryEvaluationReport(result, material(real))!;
    expect(EvaluationReportSchema.safeParse(report).success).toBe(true);
    expect(report).toMatchObject({ status: 'completed', conclusion: 'passed', evaluationId: 'round-1' });
    expect(report.snapshot.rule).toEqual({ trials: 3, requiredSuccesses: 2 });
    expect(report.snapshot.anniversaryRound).toEqual({ roundId: 'round-1', lock: LOCK, origin: 'real' });
    expect(report.slots.map(slot => [slot.slotId, slot.attempts.length, slot.acceptedResult?.outcome])).toEqual([['bridge', 1, 'success'], ['ferry', 2, 'success'], ['market', 1, 'failure']]);
    expect(report.slots[1]!.attempts[0]!.judgement).toMatchObject({ outcome: 'inconclusive', summary: '未完成：模型服务返回 429' });
    expect(report.slots[2]!.acceptedResult!.summary).toMatch(/^第 4 条：/);
    const market = result.sets[2]!.attempts[0]!;
    expect(report.slots[2]!.acceptedResult!.runId).toBe(market.status === 'judged' ? market.trial.afternoon.runId : null);
  });
  it('正式记录的规矩：一轮是三份交付题、要两份成功，会话提交那种 1/1 照旧', async () => {
    const { configuration: real } = await import('./anniversary-configuration');
    const report = anniversaryEvaluationReport(await round().done, material(real))!;
    const snapshot = structuredClone(report.snapshot);
    expect(EvaluationReportSchema.safeParse({ ...report, snapshot: { ...snapshot, rule: { trials: 3, requiredSuccesses: 1 } } }).success).toBe(false);
    expect(EvaluationReportSchema.safeParse({ ...report, snapshot: { ...snapshot, cases: [...snapshot.cases].reverse() } }).success).toBe(false);
  });
});
