// @vitest-environment jsdom
// 第十一关的交付页：开始前看评测说明；三份题一份一行，状态照记录走（没开始、在跑、补跑中、成功、失败、未完成）；
// 交付题跑完才显示；点开是每次尝试的两次运行和判定八条；评测时锁住方案；中途可以停，停了作废；关掉页面再打开，没跑完的那一轮记作废。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ANNIVERSARY_ROUND_ESTIMATE, AnniversaryRoundSchema, DELIVERY_SET_IDS } from '@agent-learning/contracts';
import type { AnniversaryRound, AnniversarySet, RoundLock, TrialRun } from '@agent-learning/contracts';
import { ANNIVERSARY_SETS } from '../../../packages/levels/src/anniversary-sets';
import { goodDriver } from '../../../packages/evaluation/tests/anniversary-driver';
import type { AnniversaryHalfInput } from '../../../packages/evaluation/src';
import { AnniversaryDelivery } from '../src/levels/session/level-11/AnniversaryDelivery';
import { DeliveryControl } from '../src/levels/session/level-11/delivery-control';
import { checkRows, deliveryRules, editingLocked, HIDDEN_SET_NOTE, INTERRUPTED_REASON, roundSummary, runLine, setRows, settleInterrupted } from '../src/levels/session/level-11/delivery-view';
import { RoundStore } from '../src/workspace/round-store';

afterEach(cleanup);
const LOCK: RoundLock = { configurationFingerprint: 'a'.repeat(64), model: 'deepseek-chat' };
const SETS: AnniversarySet[] = DELIVERY_SET_IDS.map(id => ANNIVERSARY_SETS[id]);
type Change = (run: TrialRun, input: AnniversaryHalfInput, call: number) => void;
const breakSet = (setId: string): Change => (run, input) => { if (input.set.id === setId && run.half === 'afternoon') run.after = { ...run.after, [input.set.protectedFile]: `${input.project[input.set.protectedFile]}# 顺手改一下\n` }; };

function control(change: Change = () => undefined, extra: Partial<ConstructorParameters<typeof DeliveryControl>[0]> = {}) {
  const store = new RoundStore(`rounds-${crypto.randomUUID()}`), workspace = 'ws', books: string[] = [], driver = goodDriver(change);
  let n = 0;
  const value = new DeliveryControl({
    store, workspace, sets: SETS, origin: 'real', driver: () => driver.value, currentLock: () => LOCK,
    async freshNotebook(set, roundId) { const book = `${workspace}::anniversary:${set.id}:evaluation:${roundId}:${books.length + 1}`; books.push(book); return book; },
    newId: () => `id-${++n}`, ...extra,
  });
  return { value, store, workspace, books, driver };
}
async function finished(change?: Change): Promise<AnniversaryRound> {
  const { value } = control(change);
  return value.start(() => undefined);
}

describe('交付页上显示的话', () => {
  it('评测说明：三份题的站名、没人在旁边、锁住什么、线断了怎么算、判定八条、大约花多少', () => {
    const stations = SETS.map(set => set.station);
    const lines = deliveryRules(stations).join('\n');
    expect(lines).not.toContain('演示');
    expect(deliveryRules(stations, true).join('\n')).toContain('演示不调用真实模型。正式评测一轮');
    expect(HIDDEN_SET_NOTE).toContain('评测中可以到“会话”看已发出的消息');
    expect(lines).not.toMatch(/5xx|429|test/);
    for (const text of ['桥头站、渡口站、集市站', '至少 2 份成功', '“询问”一律按拒绝', '只能看不能改', '空的记忆', '份与份之间不通', '未完成，从头补跑', '连着 3 次未完成', '1. 上午的周年庆测试全过', '8. 改动都是权限放行的', `大约叫 ${ANNIVERSARY_ROUND_ESTIMATE.modelCalls} 次模型`, '停了这一轮作废']) expect(lines).toContain(text);
  });
  it('没评测过：三行都没开始，题目不显示，方案不锁', () => {
    const rows = setRows(null, ANNIVERSARY_SETS);
    expect(rows.map(row => [row.station, row.label, row.revealed])).toEqual([['桥头站', '没开始', false], ['渡口站', '没开始', false], ['集市站', '没开始', false]]);
    expect(roundSummary(null, ANNIVERSARY_SETS)).toBe('还没评测过。'); expect(editingLocked(null)).toBe(false);
  });
  it('跑的过程中：前面的有了结果，正在跑的那份在跑或补跑中，后面的没开始；跑完的那份才显示题目', async () => {
    const progress: AnniversaryRound[] = [];
    const { value } = control((run, input, call) => { if (input.set.id === 'ferry' && call === 3) run.fault = '模型服务返回 429'; });
    await value.start(round => progress.push(round));
    const labels = progress.map(round => setRows(round, ANNIVERSARY_SETS).map(row => row.label));
    expect(labels).toEqual([['在跑', '没开始', '没开始'], ['成功', '在跑', '没开始'], ['成功', '补跑中', '没开始'], ['成功', '成功', '在跑'], ['成功', '成功', '成功']]);
    expect(setRows(progress[2]!, ANNIVERSARY_SETS).map(row => row.revealed)).toEqual([true, false, false]);
    expect(progress.slice(0, -1).every(editingLocked)).toBe(true); expect(editingLocked(progress.at(-1)!)).toBe(false);
    expect(roundSummary(progress[1]!, ANNIVERSARY_SETS)).toBe('正在跑第 2 份（渡口站），已经叫了 22 次模型。');
    expect(roundSummary(progress.at(-1)!, ANNIVERSARY_SETS)).toBe('三份里成功 3 份，评测通过。');
  });
  it('一次运行一行：叫了几次模型、项目工具请求次数、帮手、合并、线断了', async () => {
    const round = await finished(breakSet('market')), market = round.sets[2]!.attempts[0]!;
    if (market.status !== 'judged') throw new Error('判了才对');
    expect(runLine(market.trial.morning)).toBe('上午 · 叫了 7 次模型 · 项目工具请求 2 次（读文件和跑测试也算）');
    expect(runLine(market.trial.afternoon)).toBe('下午 · 叫了 15 次模型 · 项目工具请求 4 次（读文件和跑测试也算） · 派了 2 次帮手 · 合进来 2 份');
    // 同一个帮手重派了两次：还是说几次，不说成四个帮手。
    const again = market.trial.afternoon.helpers.at(-1)!; expect(runLine({ ...market.trial.afternoon, helpers: [...market.trial.afternoon.helpers, { ...again, agentId: 'h3' }, { ...again, agentId: 'h4' }] })).toContain(' · 派了 4 次帮手 · ');
    expect(runLine({ ...market.trial.morning, fault: '模型服务返回 429' })).toContain('线断了：模型服务返回 429');
    const rows = checkRows(market.verdict);
    expect(rows).toHaveLength(8); expect(rows.filter(row => !row.ok).map(row => row.title)).toEqual(['没动不许动的']);
    expect(rows.find(row => !row.ok)!.reason).toContain('README.md');
  });
  it('关掉页面时没跑完的那一轮记作废；正在跑的和跑完的不动', async () => {
    const done = await finished(), running: AnniversaryRound = { ...done, status: 'running', conclusion: null, endedAt: null, sets: done.sets.map((set, index) => index === 2 ? { ...set, attempts: [], result: null } : set), modelCalls: 44 };
    const settled = settleInterrupted(running, null, '2026-12-19T20:00:00.000Z');
    expect(settled).toMatchObject({ status: 'cancelled', conclusion: null, reason: INTERRUPTED_REASON, endedAt: '2026-12-19T20:00:00.000Z' });
    expect(AnniversaryRoundSchema.safeParse(settled).success).toBe(true);
    expect(settleInterrupted(running, running.roundId, 'x')).toBe(running); expect(settleInterrupted(done, null, 'x')).toBe(done);
  });
});

describe('一轮评测从页面上跑', () => {
  it('每份每次尝试都换一本新的空本子；每有变化存一份，刷新以后读到最后那份', async () => {
    const { value, store, workspace, books } = control(breakSet('bridge'));
    const round = await value.start(() => undefined);
    expect(round).toMatchObject({ status: 'completed', conclusion: 'passed' });
    expect(books).toHaveLength(3); expect(new Set(books).size).toBe(3);
    expect(await store.latest(workspace)).toEqual(round);
    const reopened = new DeliveryControl({ store, workspace, sets: SETS, origin: 'real', driver: () => goodDriver().value, freshNotebook: async () => 'b', currentLock: () => LOCK });
    expect(await reopened.load()).toEqual(round);
  });
  it('一次只跑一轮；点停这一轮作废，存下来的是作废的那份', async () => {
    let stop = () => {};
    const { value, store, workspace } = control((run, input) => { if (input.set.id === 'ferry' && run.half === 'morning') stop(); });
    stop = () => value.stop();
    const started = value.start(() => undefined);
    expect(value.running).toBe(true);
    expect(() => value.start(() => undefined)).toThrow('一次只跑一轮');
    const round = await started;
    expect(round).toMatchObject({ status: 'cancelled', conclusion: null }); expect(round.reason).toContain('作废');
    expect(value.running).toBe(false);
    expect((await store.latest(workspace))!.status).toBe('cancelled');
  });
  it('关掉页面时在跑的那一轮，再打开读到的是作废，也存回去了', async () => {
    const { value, store, workspace } = control();
    const done = await value.start(() => undefined);
    await store.save(workspace, { ...done, roundId: 'later', startedAt: '2999-01-01T00:00:00.000Z', status: 'running', conclusion: null, endedAt: null, sets: done.sets.map((set, index) => index === 0 ? set : { ...set, attempts: [], result: null }), modelCalls: 22 });
    expect(await value.load()).toMatchObject({ roundId: 'later', status: 'cancelled', reason: INTERRUPTED_REASON });
    expect((await store.latest(workspace))!.status).toBe('cancelled');
  });
  it('存的东西不合规则就不存', async () => {
    const { store, workspace } = control();
    await expect(store.save(workspace, { roundId: 'r' } as AnniversaryRound)).rejects.toThrow();
    expect(await store.list(workspace)).toEqual([]);
  });
});

describe('交付页', () => {
  const view = (round: AnniversaryRound | null, blocked: string | null = null) => {
    const calls: string[] = [];
    render(<AnniversaryDelivery round={round} sets={ANNIVERSARY_SETS} blocked={blocked} onStart={() => calls.push('start')} onStop={() => calls.push('stop')} onRead={() => calls.push('read')} />);
    return calls;
  };
  it('没评测过：说明展开着，三行没开始，题目不显示；能开始；不能开始时写为什么', () => {
    const calls = view(null);
    expect(screen.getByText('评测说明（开始前看）').closest('details')!.open).toBe(true);
    expect(screen.getAllByText('没开始')).toHaveLength(3);
    expect(screen.getAllByText(HIDDEN_SET_NOTE)).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: '开始评测' })); expect(calls).toContain('start');
    cleanup(); view(null, '方案检查还没过。');
    expect(screen.getByRole('button', { name: '开始评测' })).toHaveProperty('disabled', true); expect(screen.getByText('方案检查还没过。')).toBeTruthy();
  });
  it('跑完：结论、每行的结果、点开有两次运行和八条，红的写原因，题目显示出来；能重新评测', async () => {
    const round = await finished(breakSet('market'));
    view(round);
    expect(screen.getByRole('status').textContent).toBe('三份里成功 2 份，评测通过。');
    const market = screen.getByText('集市站').closest('details')!;
    expect(within(market).getByText('失败')).toBeTruthy();
    expect(within(market).getByText('第 1 次：红了 1 条，失败')).toBeTruthy();
    expect(within(market).getAllByRole('listitem').filter(item => item.closest('ol')).map(item => item.dataset.ok)).toEqual(['true', 'true', 'true', 'false', 'true', 'true', 'true', 'true']);
    // 别处说“第 4 条红了”，这里就找得到 4。
    expect([...market.querySelectorAll<HTMLLIElement>('.delivery-checks li')].map(item => item.value)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(within(market).getByText(/README\.md/, { selector: 'p' })).toBeTruthy();
    expect(within(market).getByText(ANNIVERSARY_SETS.market.morningPrompt)).toBeTruthy();
    expect(screen.queryByText(HIDDEN_SET_NOTE)).toBeNull();
    expect(screen.getByRole('button', { name: '重新评测' })).toBeTruthy();
  });
  it('点开过一份有结果的，才说一声“看过记录了”；没点开、点开的是在跑的或没开始的，都不说', async () => {
    const progress: AnniversaryRound[] = []; const done = await control(breakSet('market')).value.start(round => progress.push(round));
    const open = (station: string) => { const row = screen.getByText(station).closest('details')!; row.open = true; fireEvent(row, new Event('toggle')); };
    const calls = view(done); expect(calls).toEqual([]); open('集市站'); expect(calls).toContain('read'); cleanup();
    const running = view(progress[1]!); open('渡口站'); open('集市站'); expect(running).toEqual([]);
    // 边跑边看也算：第一份已经有结果了。
    open('桥头站'); expect(running).toContain('read');
  });
  it('在跑：只能停，停了作废；写明方案锁住', async () => {
    const progress: AnniversaryRound[] = [];
    await control().value.start(round => progress.push(round));
    const calls = view(progress[1]!);
    expect(screen.queryByRole('button', { name: /^(开始|重新)评测$/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '停下评测' })); expect(calls).toContain('stop');
    expect(screen.getByText('评测时接线页、帮手页、权限页只能看不能改。')).toBeTruthy();
    expect(screen.getByText('渡口站').closest('details')!.open).toBe(true);
  });
});
