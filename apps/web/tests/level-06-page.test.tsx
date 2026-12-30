// @vitest-environment jsdom
// 第六关的页面：每一步该提示什么、员工说哪句话、上下文面板上能做什么。状态来自真的本地后端，只有模型是假线路。
import 'fake-indexeddb/auto';
import { useState } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SessionArchive, SolutionSpec, SubmissionReport } from '@agent-learning/contracts';
import { compactionOptions, compactionOptionsOf, withCompactionOptions } from '../../../packages/authoring/src';
import { COMPACTION_TRIALS, contextManagementDefinition, contextReference, CONTEXT_MODEL_CALLS, nextRainInput } from '../../../packages/levels/src/context-management';
import { RAIN_NIGHT_PIECES } from '../../../packages/levels/src/rain-night';
import { sessionPage, sessionSolution, sessionWire } from '../../../tests/fixtures/level05/page';
import type { SessionPage, WireStep } from '../../../tests/fixtures/level05/page';
import { runFailure } from '../src/api/run-failure';
import { ContextPanel, TrialsDialog } from '../src/levels/session/ContextPanel';
import { sameCompactionOptions, trialColumns, trialKey } from '../src/levels/session/trial-columns';
import { nextStep, reaction } from '../src/levels/session/level-06/progress';
import { levelSixPage, readNotices } from '../src/levels/session/level-06/page';
import { runSentence } from '../src/levels/session/level-06/record';
import type { RunStep } from '../src/levels/session/run-steps';
import { levelSixGuide } from '../src/levels/session/level-06/tasks';
import { sessionGuideView } from '../src/levels/session/guide';
import type { SessionGuideNow } from '../src/levels/session/guide';
import { wiringGap } from '../src/levels/session/wiring-help';
import { gatherModules } from '../src/editor/modules';
import { foldSession, unfoldSession } from '../src/editor/session-canvas/fold';
import { NoticeView } from '../src/levels/session/level-06/Notice';
import { connectModuleWire } from '../../../packages/levels/src/module-wires';
import { getSessionPage } from '../src/levels/session/pages';

const pages: SessionPage[] = [];
afterEach(async () => { cleanup(); for (const page of pages.splice(0)) await page.close(); });
const solution = (round: number) => contextReference(sessionSolution(5), round), calls = { maxModelCalls: CONTEXT_MODEL_CALLS.default }, piece = (index: number) => RAIN_NIGHT_PIECES[index - 1]!;
const say = (text: string, input: number, output = 300): WireStep => ({ text, usage: { input, output } }), read = (index: number, input: number): WireStep => ({ urls: [piece(index).url], usage: { input, output: 40 } });
/** 从第 from 份读到第 to 份，一次读一份；第一次叫她递过去 start，每读一份多 1,300。 */
const readOn = (from: number, to: number, start: number): WireStep[] => Array.from({ length: to - from + 1 }, (_, i) => read(from + i, start + i * 1300));
const guideNow = (page: SessionPage, round: number, wired = round) => ({ definition: contextManagementDefinition, round, archive: page.archive(), archives: [page.archive()], solution: solution(wired), looked: [], trials: {}, passed: false, finished: false, groups: [] }) as unknown as SessionGuideNow;
/** 引导里的插步现在要不要插。wired：接线做到了第几个任务。 */
const repair = (id: string, page: SessionPage, round: number, wired = round) => levelSixGuide.repairs!.find(step => step.id === id)!.needed(guideNow(page, round, wired));
/** 插步现在写的提示。inside：检查用量收在“上下文压缩”里，还是拿在外面。 */
const told = (id: string, page: SessionPage, inside: boolean) => levelSixGuide.repairs!.find(step => step.id === id)!.hintNow!({ ...guideNow(page, 4), groups: inside ? [{ id: 'module-compaction', module: 'compaction', name: '上下文压缩', collapsed: true, nodeIds: solution(4).agents[0]!.flow.nodes.filter(node => node.kind === 'context.check').map(node => node.id) }] : [] });
async function open(steps: WireStep[]) {
  const page = await sessionPage({ wire: sessionWire({ steps }), levelId: 'context-management', solution: solution(2) }); pages.push(page); await page.control.create('暴雨夜', 'rain-night');
  const at = (round: number, options: { wiringDone?: boolean; report?: SubmissionReport | null } = {}) => ({ round, archive: page.archive(), state: page.control.getSnapshot(), status: page.control.contextStatus(solution(round)), wiringDone: true, report: null, ...options });
  return { page, at, run: async (round: number) => { await page.runTask(await page.configure(solution(round), calls), nextRainInput(round, page.archive())); }, compact: async (kind: 'compact' | 'tryCompaction', value: SolutionSpec) => { await page.control[kind](await page.configure(value, calls)); await page.settle(); } };
}
const panel = (page: SessionPage, round: number, patch: Partial<Parameters<typeof ContextPanel>[0]> = {}) => {
  const actions = { onCompact: vi.fn(), onUndo: vi.fn(), onTrials: vi.fn() };
  const view = render(<ContextPanel archive={page.archive()} calls={[]} status={page.control.contextStatus(solution(round))!} attempt={page.control.getSnapshot().compaction} lesson={levelSixPage.context!} round={round} disabled={false} {...actions} {...patch} />);
  return { ...actions, view, text: () => screen.getByRole('region', { name: '上下文' }).textContent };
};
/** “试两种设置”的窗口。两栏的设置和结果由页面拿着，这里照试过的设置认是哪一栏。 */
const trialsWindow = (page: SessionPage) => {
  const actions = { onTry: vi.fn(), onChoose: vi.fn() }, status = page.control.contextStatus(solution(2))!, tried = status.trials.map(record => trialKey(COMPACTION_TRIALS.findIndex(trial => sameCompactionOptions(trial.options, compactionOptionsOf(record))), record.compactionId));
  function Window() { const [edits, setEdits] = useState({}); return <TrialsDialog archive={page.archive()} status={status} attempt={page.control.getSnapshot().compaction} lesson={levelSixPage.context!} disabled={false} columns={trialColumns(COMPACTION_TRIALS, status.trials, tried, edits)} onChange={(index, value) => setEdits(previous => ({ ...previous, [index]: value }))} close={vi.fn()} {...actions} />; }
  render(<Window />); return actions;
};

it('登记好了：能按关卡找到页面，图解、剧情、下一步都有', () => {
  expect(getSessionPage('context-management')).toBe(levelSixPage); expect(Object.keys(levelSixPage.rounds)).toEqual(['1', '2', '3', '4', '5']); expect(levelSixPage.story).toMatchObject({ opening: 'level-06/opening', closing: 'level-06/closing' });
});
describe('跟着五个任务走', () => {
  it('每一步的提示和员工的反应都对得上，面板上该有的都有', async () => {
    const { page, at, run, compact } = await open([
      read(1, 440), say('第一份整理', 1740), say('提纲', 2180), ...readOn(2, 9, 2620), say('会被丢掉', 13_020), { text: '一段摘要', usage: { input: 12_800, output: 400 } }, say('新提纲', 1240),
      { text: '一句话', usage: { input: 13_000 } }, { text: '稳的摘要', usage: { input: 13_000 } }, ...readOn(1, 8, 1700), { text: '自动写的摘要', usage: { input: 11_000 } }, ...readOn(9, 13, 2000), say('核对过了', 8500),
    ]);
    expect(reaction(at(1))).toBeNull(); expect(nextStep(at(1))).toContain('让她读第一份资料');
    await run(1); expect(reaction(at(1))).toBe('level-06/log-read'); expect(nextStep(at(1))).toContain('这次不读资料');
    const first = panel(page, 1); expect(first.text()).toContain('已用 17%'); expect(first.text()).toContain('2,040 / 12,000 token'); expect(first.text()).toContain('空闲'); expect(screen.queryByRole('button', { name: '压缩' })).toBeNull();
    // 每次叫她递过去多少，读的是哪一份。还没满、没压缩过，下面不说话。
    const stairs = () => within(screen.getByRole('region', { name: '最近一次运行，每次递给她多少' })).getAllByRole('listitem').map(item => item.textContent);
    expect(stairs()).toEqual(['第 1 次440', '第 2 次1,740读了《值班日志（一）》']); expect(first.text()).not.toContain('放不下了'); cleanup();
    await run(1); expect(reaction(at(1))).toBe('level-06/second-run');

    expect(nextStep(at(2, { wiringDone: false }))).toContain('顺着往下读'); await run(2); expect(reaction(at(2))).toBe('level-06/overflow');
    expect(nextStep(at(2, { wiringDone: false }))).toContain('把写摘要的那一串接好'); expect(nextStep(at(2))).toContain('点“压缩”');
    const full = panel(page, 2); expect(full.text()).toContain('超出窗口'); expect(full.text()).toContain('放不下了'); expect(stairs().at(-1)).toBe(`第 9 次13,020读了《${piece(9).title}》放不下，停在这里`); expect(full.text()).toContain('这个模型读到第 9 份，放不下了。');
    expect(full.text()).toContain('上次输入 13,020，未保存的回复 300，共用 13,320 token。');
    fireEvent.click(screen.getByRole('button', { name: '压缩' })); expect(full.onCompact).toHaveBeenCalledOnce(); expect((screen.getByRole('button', { name: '撤销' }) as HTMLButtonElement).disabled).toBe(true); cleanup();
    await compact('compact', solution(2)); expect(reaction(at(2))).toBe('level-06/compacted'); expect(nextStep(at(2))).toContain('接着干');
    const tidy = panel(page, 2); expect(tidy.text()).not.toContain('未保存的回复'); expect(tidy.text()).toContain('摘要'); expect(tidy.text()).toMatch(/已压缩：约 [\d,]+ → 约 [\d,]+ token/); expect(tidy.text()).toContain('一段摘要'); fireEvent.click(screen.getByRole('button', { name: '撤销' })); expect(tidy.onUndo).toHaveBeenCalledOnce(); cleanup();
    // 读到第 9 份停的，该接着读的是第 10 份：说清是哪一份。摘要里写着别的份的地址也不算。
    const said = (summary: string) => { const archive = structuredClone(page.archive()); archive.context!.compactions.at(-1)!.summary = summary; return levelSixGuide.tasks[1]!.steps.find(step => step.id === 'compact')!.saidNow!({ ...guideNow(page, 2), archive }); };
    expect(said('一段摘要')).toBe('她读到第 9 份。第 10 份的地址，摘要里没写，留下的内容里也没有。接着读的时候，示例文字会替您补上。'); expect(said(`读到第 8 份。下一份是第 9 份，地址 ${piece(9).url}`)).toContain('第 10 份的地址，摘要里没写'); expect(said(`下一份的地址 ${piece(10).url}`)).toBe('她读到第 9 份。第 10 份的地址，摘要里留着。');
    await run(2); expect(reaction(at(2))).toBeNull();

    // 两种设置在居中的窗里试，点按钮才打开。
    expect(nextStep(at(3))).toContain('点“撤销”'); const opener = panel(page, 3); fireEvent.click(screen.getByRole('button', { name: '试两种设置' })); expect(opener.onTrials).toHaveBeenCalledOnce(); trialsWindow(page); expect(screen.getByRole('dialog').textContent).toContain('先点“撤销”'); cleanup();
    await page.control.undoCompaction(); expect(nextStep(at(3))).toContain('各试一次');
    await compact('tryCompaction', withCompactionOptions(solution(2), COMPACTION_TRIALS[0]!.options)); expect(reaction(at(3))).toBe('level-06/short-summary'); expect(nextStep(at(3))).toContain('各试一次');
    await compact('tryCompaction', withCompactionOptions(solution(2), COMPACTION_TRIALS[1]!.options)); expect(reaction(at(3))).toBe('level-06/compacted'); expect(nextStep(at(3))).toContain('用这份');
    const trials = trialsWindow(page); const short = within(screen.getByRole('region', { name: '设置 1：尽量短' })), steady = within(screen.getByRole('region', { name: '设置 2：尽量稳' }));
    expect(short.getByText(/阿桂要匿名/).textContent).toContain('丢了'); expect(steady.getByText(/阿桂要匿名/).textContent).not.toContain('丢了'); expect(steady.getByText(/补偿改成 5 天/, { selector: 'li' }).textContent).not.toContain('丢了');
    // 哪条线最先断，不说答案，也不说“丢了”：这时还没读到线路记录。
    expect(short.getByText(/最先断的是/).textContent).toBe('✗ 最先断的是哪条线，摘要里没写');
    // 要求清单第 7 条：下一份资料的地址。假线路的网页里没有地址，两份都丢了。
    expect(short.getAllByRole('listitem')).toHaveLength(7); expect(short.getByText(/下一份资料的地址/).textContent).toContain('丢了');
    fireEvent.click(steady.getByRole('button', { name: '用这份' })); expect(trials.onChoose).toHaveBeenCalledWith(expect.objectContaining({ summary: '稳的摘要' }));
    // 改了设置就是另一种，可以再试；原来那份结果不再算它的。
    fireEvent.click(short.getByRole('checkbox', { name: '设置 1：尽量短：留下您说过的原话' })); fireEvent.click(short.getByRole('button', { name: '试一次' })); expect(trials.onTry).toHaveBeenCalledWith(0); expect(short.queryByRole('button', { name: '用这份' })).toBeNull(); cleanup();
    await page.control.chooseCompaction(page.control.contextStatus(solution(2))!.trials[1]!.compactionId);

    expect(nextStep(at(4, { wiringDone: false }))).toContain('检查用量'); expect(nextStep(at(4))).toContain('重读一遍');
    const before = panel(page, 4); expect(before.text()).toContain('还没有新的用量，下一次叫她之前不用压缩'); expect(before.text()).toContain('80% 自动压缩'); cleanup();
    // 重读：读到第 8 份过了阈值，她自己压缩了一次，接着把十三份读完。
    await run(4); expect(page.run()!.status).toBe('completed'); expect(page.archive().context!.compactions.filter(record => record.trigger === 'automatic')).toHaveLength(1); expect(nextStep(at(4))).toContain('十三份都读完了');
    const after = panel(page, 4); expect(stairs().filter(text => text.includes('压缩：约 '))).toHaveLength(1); expect(stairs()[8]).toMatch(/^压缩：约 [\d,]+ → 约 [\d,]+$/); expect(stairs()[9]).toContain(`读了《${piece(8).title}》`); expect(stairs()).toHaveLength(15);
    expect(after.text()).toContain('这次读到第 8 份压缩了一次，读完了 13 份。'); expect(after.text()).toContain('用到 9,600 token（窗口的 80%）就先压缩，这条线叫阈值。'); expect(levelSixGuide.tasks[3]!.steps.at(-1)!.hintNow!(guideNow(page, 4))).toBe('比的是递给她的东西。那次读到第 9 份放不下，停了。这次读到第 8 份快满，她自己压缩了一次，十三份都读完了。'); expect(after.text()).toContain('还差 800 token 到阈值，下一次叫她之前不用压缩。'); cleanup();
    for (const id of ['lower-threshold', 'lower-threshold-idle', 'lost-way', 'read-rest']) expect(repair(id, page, 4), id).toBe(false);
    expect(nextStep(at(5))).toContain('一个字都不改');
    // 评测结果最优先。
    const report = (status: 'passed' | 'not_passed') => ({ status }) as SubmissionReport; expect(reaction(at(5, { report: report('passed') }))).toBe('level-06/passed'); expect(reaction(at(5, { report: report('not_passed') }))).toBe('level-06/rejected');
  }, 120_000);
  it('快满了：面板写明下一次叫她之前会先压缩；服务商不报用量就按字数估，标“约”', async () => {
    const { page, at, run } = await open([read(1, 440), say('第一份整理', 9500), read(2, 440), { text: '没报用量' }]);
    await run(1); const keepNone = withCompactionOptions(solution(4), { ...compactionOptions(solution(4))!, keepRecentTokens: 0 });
    const near = render(<ContextPanel archive={page.archive()} calls={[]} status={page.control.contextStatus(keepNone)!} attempt={undefined} lesson={levelSixPage.context!} round={4} disabled={false} onCompact={vi.fn()} onUndo={vi.fn()} onTrials={vi.fn()} />);
    expect(near.container.textContent).toContain('下一次叫她之前，会先压缩（上次用了 9,800 token，超过阈值 9,600）'); expect(reaction({ ...at(4), status: page.control.contextStatus(keepNone) })).toBeNull(); cleanup();
    await page.runTask(await page.configure(solution(2), calls), '再读一份'); const status = page.control.contextStatus(solution(4))!; expect(status.estimated).toBe(true);
    const guessed = panel(page, 4); expect(guessed.text()).toMatch(/还差约 [\d,]+ token 到阈值/); expect(within(screen.getByRole('region', { name: '最近一次运行，每次递给她多少' })).getAllByRole('listitem').at(-1)!.textContent).toMatch(/^第 2 次约 [\d,]+读了《值班日志（二）》$/);
  }, 60_000);
  it('线接错的那次不算：改对以后，不叫人去调阈值，叫他重读一遍', async () => {
    // “超过”也去叫她，从来不压缩：一次读到放不下，一次读完了没压缩。
    // 照画布上接：在“上下文压缩”里，把“超过”也接到输出块“没超过”。
    const graph = foldSession(solution(4)), board = connectModuleWire({ graph, groups: gatherModules(graph, []) }, { kind: 'control', from: { nodeId: 'context-check', port: 'over' }, to: { nodeId: 'module-compaction', port: 'under' } }, { fanIn: true, newId: () => 'new' }), wrong = unfoldSession(solution(4), board.graph) as SolutionSpec;
    const { page, run } = await open([read(1, 440), say('整理', 900), say('提纲', 1300), ...Array.from({ length: 13 }, (_, i) => read(i + 1, 1700 + i * 300)), say('都读完了', 5900), read(1, 9000), say('会被丢掉', 12_400)]);
    await run(1); await run(1); const reread = () => levelSixGuide.tasks[3]!.steps.find(step => step.id === 'reread')!.done!(guideNow(page, 4)), again = async () => { await page.runTask(await page.configure(wrong, calls), nextRainInput(4, page.archive())); return page.run()!.status; };
    expect(await again()).toBe('completed'); expect(repair('lower-threshold-idle', page, 4)).toBe(false); expect(reread()).toBe(false);
    expect(await again()).toBe('failed'); expect(repair('lower-threshold', page, 4)).toBe(false); expect(reread()).toBe(false);
    // 满了停下以后，线还没改：先指第 2 步，“卡住了”说得出是哪一根；改对了才轮到重读，中间不叫他调阈值。
    const given = (value: SolutionSpec) => ({ ...guideNow(page, 4), solution: value, groups: board.groups }), at = (value: SolutionSpec) => { const view = sessionGuideView(levelSixGuide, { task: 4, looked: [], finished: false }, given(value)); return view.steps[view.at]!.step; };
    expect(at(wrong)).toMatchObject({ id: 'wire-compact', text: '超过了，先压缩，再接着转' }); expect(wiringGap(wrong, 'compact', undefined, given(wrong).groups)!.wrong).toEqual([{ nodeId: 'context-check', kind: 'context.check', message: '“超过”接到了“没超过”，该接到“划分历史”的“进入”。' }]);
    expect(at(solution(4)).id).toBe('reread');
  }, 60_000);
  it('重读完了却没自动压缩：插一步“把阈值调低一些”；看过了还是放不下：插“把阈值调低”', async () => {
    const { page, at, run } = await open([read(1, 440), say('整理', 900), say('提纲', 1300), ...Array.from({ length: 13 }, (_, i) => read(i + 1, 1700 + i * 300)), say('都读完了', 5900), read(1, 9000), say('会被丢掉', 12_400)]);
    await run(1); await run(1); await run(4); expect(page.run()!.status).toBe('completed');
    expect(repair('lower-threshold-idle', page, 4)).toBe(true); expect(repair('lower-threshold', page, 4)).toBe(false); expect(nextStep(at(4))).toContain('读完了却没自动压缩');
    // 要调的那张收在模块里，先说在哪；拿在外面的，照原样说。
    expect(told('lower-threshold-idle', page, true)).toMatch(/所以没压缩。到“上下文压缩”里双击“检查用量”，调到 \d+% 再试。$/); expect(told('lower-threshold-idle', page, false)).toMatch(/所以没压缩。调到 \d+% 再试。$/);
    // 上一次 9,040，没到阈值 9,600，检查放行；这一步读进来的比留的余地 2,400 还多。
    await page.runTask(await page.configure(solution(4), calls), nextRainInput(4, page.archive())); expect(page.run()!.status).toBe('failed');
    expect(repair('lower-threshold', page, 4)).toBe(true); expect(nextStep(at(4))).toContain('看过了还是放不下');
    expect(told('lower-threshold', page, true)).toContain('放不下。到“上下文压缩”里双击“检查用量”调低'); expect(told('lower-threshold', page, false)).toContain('放不下。双击“检查用量”调低');
    // “检查用量”还没接的时候停了：该做的是接线，不叫人去调它的阈值。
    for (const id of ['lower-threshold', 'lower-threshold-idle', 'lost-way', 'read-rest']) expect(repair(id, page, 4, 3), id).toBe(false);
  }, 120_000);
  it('挑了设置 1：压缩完摘要里没有下一份的地址，接不上，插一步“换一份留得多的设置”；示例文字替她补上地址', async () => {
    const { page, run, compact } = await open([read(1, 440), say('整理', 900), say('提纲', 1300), ...readOn(2, 9, 2620), say('会被丢掉', 13_020), { text: '一句话', usage: { input: 13_000 } }, ...readOn(1, 8, 1700), { text: '只有一句的摘要', usage: { input: 11_000 } }, say('不知道下一份在哪，先停下', 900)]);
    await run(1); await run(1); await run(2); await compact('tryCompaction', withCompactionOptions(solution(2), COMPACTION_TRIALS[0]!.options));
    await page.control.chooseCompaction(page.control.contextStatus(solution(2))!.trials[0]!.compactionId);
    // 设置 1 不留原话：第一份的地址不在上下文里了，信里写着。
    expect(nextRainInput(4, page.archive())).toContain(`从第一份《${piece(1).title}》 ${piece(1).url} 起`);
    await page.runTask(await page.configure(withCompactionOptions(solution(4), COMPACTION_TRIALS[0]!.options), calls), nextRainInput(4, page.archive())); expect(page.run()!.status).toBe('completed');
    expect(repair('lost-way', page, 4)).toBe(true); expect(nextRainInput(4, page.archive())).toContain(`从第 9 份《${piece(9).title}》 ${piece(9).url} 接着读`);
  }, 120_000);
  it('摘要没写成：说清原因，上下文没有变', async () => {
    const { page, at, run, compact } = await open([read(1, 440), say('日志整理', 3040), { text: '写到一半', finishReason: 'length' }]);
    await run(1); const before = page.control.contextStatus(solution(2))!.messages; await compact('compact', withCompactionOptions(solution(2), { ...compactionOptions(solution(2))!, keepRecentTokens: 0 }));
    expect(reaction(at(2))).toBe('level-06/compact-failed'); expect(panel(page, 2).text()).toContain('没写完。思考也算在里面，可以把思考强度调低。上下文没有变，可以再试一次'); expect(page.control.contextStatus(solution(2))!.messages).toEqual(before);
  }, 60_000);
});
it('运行失败的原因都是中文；模型服务自己的说明照用，不认识的不把英文给学习者看', () => {
  const item = (code: string, message: string) => ({ code, message, source: 'limit' as const, severity: 'error' as const, path: [], retryable: false });
  expect(runFailure([item('CONTEXT_WINDOW_EXCEEDED', '这次发给模型 13020 token，超过了教学窗口 12000 token。')])).toMatchObject({ reason: expect.stringContaining('13020'), next: '' });
  // 每次运行最多用几次工具，每关不一样：照这一关的数写，不知道就不写。
  expect(runFailure([item('TOOL_REQUEST_LIMIT', 'limit')], { toolCalls: 16 }).reason).toBe('这次运行用工具的次数到上限了，每次运行最多 16 次。'); expect(runFailure([item('TOOL_REQUEST_LIMIT', 'limit')]).reason).toBe('这次运行用工具的次数到上限了。');
  expect(runFailure([item('CREDENTIAL_INVALID', '服务拒绝了密钥，请检查 API key。')]).reason).toBe('服务拒绝了密钥，请检查 API key。');
  for (const value of [runFailure([item('STEP_LIMIT', 'The run exhausted its node activation budget.')]), runFailure([])]) expect(value.reason + value.next).not.toMatch(/[A-Za-z]{3}/);
});
it('压缩前的数比窗口还大，那几行底下说清为什么：刚读回来的那一份还没递给她，也算在里面', () => {
  const call = (number: number, tokens: number, index?: number): RunStep => ({ kind: 'call', callId: `c${number}`, number, tokens, estimated: false, over: false, readUrls: index ? [piece(index).url] : [], parts: {} }), tidy = (before: number, after: number): RunStep => ({ kind: 'compaction', callId: 'k', before, after, readUrls: [] });
  const said = (...steps: RunStep[]) => runSentence({} as SessionArchive, steps);
  expect(said(call(1, 9_526, 6), call(2, 10_859, 7), tidy(12_095, 1_930), call(3, 2_034, 8))).toBe('这次读到第 8 份压缩了一次，读完了 3 份。第 2 次过了阈值，所以先压缩。压缩前约 12,095，连刚读回来、还没递给她的那一份也算在里面。');
  // 不比前一次多，或者一开头就压缩的，没什么要解释。
  expect(said(call(1, 9_700, 1), tidy(9_600, 1_900), call(2, 2_000))).toBe('这次读到第 1 份压缩了一次，读完了 1 份。'); expect(said(tidy(12_095, 1_930), call(1, 2_034, 8))).toBe('这次读到第 8 份压缩了一次，读完了 1 份。');
});
it('公告：格式对就排成公告，不对就说哪里不对；笔记和提纲不算作品', async () => {
  const work = (raw: string) => ({ runId: 'r', raw, role: 'notice', session: { name: '暴雨夜' }, report: { createdAt: '2026-01-01T00:00:00.000Z' } }) as unknown as Parameters<typeof NoticeView>[0]['value'];
  render(<NoticeView value={work('不是 JSON')} />); expect(screen.getByText('这份公告的格式不对')).toBeTruthy(); expect(screen.getByText(/要是一个 JSON 对象/)).toBeTruthy();
  const { page, run } = await open([read(1, 440), say('日志整理', 3040)]); await run(1); expect(readNotices(page.archive())).toEqual([]);
});
