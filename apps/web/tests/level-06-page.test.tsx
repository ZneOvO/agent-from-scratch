// @vitest-environment jsdom
// 第六关的页面：每一步该提示什么、员工说哪句话、上下文面板上能做什么。状态来自真的本地后端，只有模型是假线路。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SolutionSpec, SubmissionReport } from '@agent-learning/contracts';
import { compactionOptions, withCompactionOptions } from '../../../packages/authoring/src';
import { COMPACTION_TRIALS, contextReference, nextRainInput } from '../../../packages/levels/src/context-management';
import { RAIN_NIGHT_MATERIALS } from '../../../packages/levels/src/rain-night';
import { sessionPage, sessionSolution, sessionWire } from '../../../tests/fixtures/level05/page';
import type { SessionPage, WireStep } from '../../../tests/fixtures/level05/page';
import { runFailure } from '../src/api/run-failure';
import { CompactionSettingsForm, ContextPanel } from '../src/levels/session/ContextPanel';
import { nextStep, reaction } from '../src/levels/session/level-06/progress';
import { levelSixPage, readNotices } from '../src/levels/session/level-06/page';
import { NoticeView } from '../src/levels/session/level-06/Notice';
import { getSessionPage } from '../src/levels/session/pages';

const pages: SessionPage[] = [];
afterEach(async () => { cleanup(); for (const page of pages.splice(0)) await page.close(); });
const { log, letters, lines } = RAIN_NIGHT_MATERIALS, solution = (round: number) => contextReference(sessionSolution(5), round);
const say = (text: string, input: number, output = 300): WireStep => ({ text, usage: { input, output } }), read = (urls: string[], input: number): WireStep => ({ urls, usage: { input, output: 40 } });
async function open(steps: WireStep[]) {
  const page = await sessionPage({ wire: sessionWire({ steps }), levelId: 'context-management', solution: solution(2) }); pages.push(page); await page.control.create('暴雨夜', 'rain-night');
  const at = (round: number, options: { wiringDone?: boolean; report?: SubmissionReport | null } = {}) => ({ round, archive: page.archive(), state: page.control.getSnapshot(), status: page.control.contextStatus(solution(round)), wiringDone: true, report: null, ...options });
  return { page, at, run: async (round: number) => { await page.runTask(await page.configure(solution(round)), nextRainInput(round, page.archive())); }, compact: async (kind: 'compact' | 'tryCompaction', value: SolutionSpec) => { await page.control[kind](await page.configure(value)); await page.settle(); } };
}
const panel = (page: SessionPage, round: number, patch: Partial<Parameters<typeof ContextPanel>[0]> = {}) => {
  const actions = { onCompact: vi.fn(), onUndo: vi.fn(), onTry: vi.fn(), onChoose: vi.fn() };
  const view = render(<ContextPanel archive={page.archive()} calls={[]} status={page.control.contextStatus(solution(round))!} attempt={page.control.getSnapshot().compaction} lesson={levelSixPage.context!} round={round} disabled={false} {...actions} {...patch} />);
  return { ...actions, view, text: () => screen.getByRole('region', { name: '上下文' }).textContent };
};

it('登记好了：能按关卡找到页面，图解、剧情、下一步都有', () => {
  expect(getSessionPage('context-management')).toBe(levelSixPage); expect(Object.keys(levelSixPage.rounds)).toEqual(['1', '2', '3', '4', '5']); expect(levelSixPage.story).toMatchObject({ opening: 'level-06/opening', closing: 'level-06/closing' });
});
describe('跟着五轮走', () => {
  it('每一步的提示和员工的反应都对得上，面板上该有的都有', async () => {
    const { page, at, run, compact } = await open([
      read([log.url], 440), say('日志整理', 3040), say('提纲', 3480), read([letters.url, lines.url], 3920), say('会被丢掉', 15_540), { text: '一段摘要', usage: { input: 15_290, output: 400 } }, say('新提纲', 1240),
      { text: '一句话', usage: { input: 15_600 } }, { text: '稳的摘要', usage: { input: 15_600 } }, read([letters.url, lines.url], 1700), say('核对过了', 12_600), { text: '自动写的摘要', usage: { input: 13_100 } }, say('草稿', 1700),
    ]);
    expect(reaction(at(1))).toBeNull(); expect(nextStep(at(1))).toContain('让它读《值班日志》');
    await run(1); expect(reaction(at(1))).toBe('level-06/log-read'); expect(nextStep(at(1))).toContain('这次不读资料');
    const first = panel(page, 1); expect(first.text()).toContain('已用 24%'); expect(first.text()).toContain('3,340 / 14,000 token'); expect(first.text()).toContain('空闲'); expect(screen.queryByRole('button', { name: '压缩' })).toBeNull(); cleanup();
    await run(1); expect(reaction(at(1))).toBe('level-06/second-run');

    expect(nextStep(at(2, { wiringDone: false }))).toContain('再读两份资料'); await run(2); expect(reaction(at(2))).toBe('level-06/overflow');
    expect(nextStep(at(2, { wiringDone: false }))).toContain('把压缩组件群接好'); expect(nextStep(at(2))).toContain('点“压缩”');
    const full = panel(page, 2); expect(full.text()).toContain('超出窗口'); expect(full.text()).toContain('放不下了'); fireEvent.click(screen.getByRole('button', { name: '压缩' })); expect(full.onCompact).toHaveBeenCalledOnce(); expect((screen.getByRole('button', { name: '撤销这次压缩' }) as HTMLButtonElement).disabled).toBe(true); cleanup();
    await compact('compact', solution(2)); expect(reaction(at(2))).toBe('level-06/compacted'); expect(nextStep(at(2))).toContain('接着干');
    const tidy = panel(page, 2); expect(tidy.text()).toContain('摘要'); expect(tidy.text()).toMatch(/已整理：约 [\d,]+ → 约 \d+ token/); expect(tidy.text()).toContain('一段摘要'); fireEvent.click(screen.getByRole('button', { name: '撤销这次压缩' })); expect(tidy.onUndo).toHaveBeenCalledOnce(); cleanup();
    await run(2); expect(reaction(at(2))).toBeNull();

    expect(nextStep(at(3))).toContain('撤销这次压缩'); expect(panel(page, 3).text()).toContain('先点“撤销这次压缩”'); cleanup();
    await page.control.undoCompaction(); expect(nextStep(at(3))).toContain('各试一次');
    await compact('tryCompaction', withCompactionOptions(solution(2), COMPACTION_TRIALS[0]!.options)); expect(reaction(at(3))).toBe('level-06/short-summary'); expect(nextStep(at(3))).toContain('各试一次');
    await compact('tryCompaction', withCompactionOptions(solution(2), COMPACTION_TRIALS[1]!.options)); expect(reaction(at(3))).toBe('level-06/compacted'); expect(nextStep(at(3))).toContain('用这份');
    const trials = panel(page, 3), short = within(screen.getByRole('region', { name: '甲：尽量短' })), steady = within(screen.getByRole('region', { name: '乙：尽量稳' }));
    expect(short.getByText(/阿桂要匿名/).textContent).toContain('丢了'); expect(steady.getByText(/阿桂要匿名/).textContent).not.toContain('丢了'); expect(steady.getByText(/补偿改成 5 天/).textContent).not.toContain('丢了');
    fireEvent.click(steady.getByRole('button', { name: '用这份' })); expect(trials.onChoose).toHaveBeenCalledWith(expect.objectContaining({ summary: '稳的摘要' }));
    // 改了设置就是另一种，可以再试；原来那份结果不再算它的。
    fireEvent.click(short.getByRole('checkbox', { name: '甲：尽量短：保留用户原话' })); fireEvent.click(short.getByRole('button', { name: '试一次' })); expect(trials.onTry).toHaveBeenCalledWith({ ...COMPACTION_TRIALS[0]!.options, keepUserMessages: true }); cleanup();
    await page.control.chooseCompaction(page.control.contextStatus(solution(2))!.trials[1]!.compactionId);

    expect(nextStep(at(4, { wiringDone: false }))).toContain('检查用量'); expect(nextStep(at(4))).toContain('重读两份资料'); await run(4); expect(nextStep(at(4))).toContain('会先自动压缩');
    const near = panel(page, 4); expect(near.text()).toContain('下次运行：会先自动压缩（上次用了 12,900 token，超过 11,200）'); expect(near.text()).toContain('80% 自动压缩'); cleanup();
    await run(4); expect(page.control.getSnapshot().compaction).toMatchObject({ trigger: 'automatic', status: 'completed' }); expect(panel(page, 4).text()).toContain('下次运行：不会自动压缩（离阈值还差 9,200 token）'); cleanup();
    expect(nextStep(at(5))).toContain('一个字都不改');
    // 评测结果最优先。
    const report = (status: 'passed' | 'not_passed') => ({ status }) as SubmissionReport; expect(reaction(at(5, { report: report('passed') }))).toBe('level-06/passed'); expect(reaction(at(5, { report: report('not_passed') }))).toBe('level-06/rejected');
  }, 120_000);
  // 2026-12-21 去掉了每次回复的工具请求上限：一次重读三份不再让运行失败。“换一份留得多的”那句提示临时改成对要求清单（第六关新细案第十四节第 6 件）。
  it('选了甲以后资料都丢了，模型一次重读三份：三份都读到，运行照常完成；换成乙以后也接得上', async () => {
    const { page, at, run, compact } = await open([read([log.url], 440), say('日志整理', 3040), say('提纲', 3480), read([letters.url, lines.url], 3920), say('会被丢掉', 15_540), { text: '一句话', usage: { input: 15_600 } }, { text: '稳的摘要', usage: { input: 15_600 } }, read([log.url, letters.url, lines.url], 548), say('重读完了', 1500), say('接上了', 1500)]);
    await run(1); await run(1); await run(2); for (const { options } of COMPACTION_TRIALS) await compact('tryCompaction', withCompactionOptions(solution(2), options));
    const [short, steady] = page.control.contextStatus(solution(5))!.trials; await page.control.chooseCompaction(short!.compactionId); await run(5);
    const reread = page.archive().reports.at(-1)!; expect(reread).toMatchObject({ status: 'completed', budget: { toolCalls: 3 } }); expect(nextStep(at(5))).toContain('一个字都不改');
    // 交付没通过：列出现在的上下文里不在的要求。
    const rejected = (round = 5) => nextStep(at(round, { report: { status: 'not_passed' } as SubmissionReport }))!; expect(rejected()).toContain('现在的桌上没有这几条：写给普通客人看、时间线 6 条、补偿改成 5 天、署名写站长、最先断的是山脚线。'); expect(rejected()).toContain('换一份留得多的');
    await page.control.chooseCompaction(steady!.compactionId); expect(page.control.contextStatus(solution(5))!.compaction).toMatchObject({ summary: '稳的摘要' });
    await run(5); expect(page.run()!.status).toBe('completed'); expect(nextStep(at(5))).toContain('一个字都不改');
    // 换成乙，留下的多了，缺的就少了；没出评测结果时不提。
    expect(rejected()).toContain('现在的桌上没有这几条：补偿改成 5 天、最先断的是山脚线。'); expect(rejected()).not.toContain('署名写站长');
  }, 60_000);
  it('摘要没写成：说清原因，上下文没有变', async () => {
    const { page, at, run, compact } = await open([read([log.url], 440), say('日志整理', 3040), { text: '写到一半', finishReason: 'length' }]);
    await run(1); const before = page.control.contextStatus(solution(2))!.messages; await compact('compact', solution(2));
    expect(reaction(at(2))).toBe('level-06/compact-failed'); expect(panel(page, 2).text()).toContain('没写完。思考也算在里面，可以把思考强度调低。上下文没有变，可以再试一次'); expect(page.control.contextStatus(solution(2))!.messages).toEqual(before);
  }, 60_000);
});
it('运行失败的原因都是中文；模型服务自己的说明照用，不认识的不把英文给学习者看', () => {
  const item = (code: string, message: string) => ({ code, message, source: 'limit' as const, severity: 'error' as const, path: [], retryable: false });
  expect(runFailure([item('CONTEXT_WINDOW_EXCEEDED', '这次发给模型 15614 token，超过了教学窗口 14000 token。')])).toMatchObject({ reason: expect.stringContaining('15614'), next: '' });
  expect(runFailure([item('CREDENTIAL_INVALID', '服务拒绝了密钥，请检查 API key。')]).reason).toBe('服务拒绝了密钥，请检查 API key。');
  for (const value of [runFailure([item('STEP_LIMIT', 'The run exhausted its node activation budget.')]), runFailure([])]) expect(value.reason + value.next).not.toMatch(/[A-Za-z]{3}/);
});
it('“接线”里的压缩设置：改完点保存才写进方案', () => {
  const save = vi.fn(), options = compactionOptions(solution(4))!; render(<CompactionSettingsForm options={options} threshold={80} disabled={false} onSave={save} />);
  const button = screen.getByRole('button', { name: '保存设置' }) as HTMLButtonElement; expect(button.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('保留最近多少 token'), { target: { value: '99999' } }); fireEvent.change(screen.getByLabelText('自动压缩阈值'), { target: { value: '65' } }); expect(save).not.toHaveBeenCalled(); fireEvent.click(button);
  expect(save).toHaveBeenCalledWith({ ...options, keepRecentTokens: 3000 }, 65);
});
it('公告：格式对就排成公告，不对就说哪里不对；笔记和提纲不算作品', async () => {
  const work = (raw: string) => ({ runId: 'r', raw, role: 'notice', session: { name: '暴雨夜' }, report: { createdAt: '2026-01-01T00:00:00.000Z' } }) as unknown as Parameters<typeof NoticeView>[0]['value'];
  render(<NoticeView value={work('不是 JSON')} />); expect(screen.getByText('这份公告的格式不对')).toBeTruthy(); expect(screen.getByText(/要是一个 JSON 对象/)).toBeTruthy();
  const { page, run } = await open([read([log.url], 440), say('日志整理', 3040)]); await run(1); expect(readNotices(page.archive())).toEqual([]);
});
