// @vitest-environment jsdom
// 第十关的帮手页和会话页上的帮手：能用的工具只列她有的，派活灰着；卡写错不存，说清为什么；写好的卡点一下加进来；权限比她松时提示以她为准；
// 三列预演不调用模型；时间线她一行、帮手一行，点帮手那一行看派活单和交回；次数条分开记；帮手的确认卡说清规则写进哪张卡。
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PERMISSION_SETTINGS, DELEGATE_TOOL, SUBAGENT_LIMITS } from '@agent-learning/contracts';
import type { HelperRun, PermissionQuestion, PermissionSettings, Roster, RunReport, SessionArchive } from '@agent-learning/contracts';
import type { RosterPlacement } from '../../../packages/levels/src/roster-settings';
import { HELPER_EXAMPLES } from '../../../packages/levels/src/roster-settings';
import { PermissionCard } from '../src/levels/session/level-09/PermissionCard';
import { HelperRuns, LiveHelpers, DelegateReturnView, DelegateSlipView } from '../src/levels/session/level-10/HelperRuns';
import { HelpersPanel as Panel } from '../src/levels/session/level-10/HelpersPanel';
import type { HelpersPanelProps } from '../src/levels/session/level-10/HelpersPanel';
import { helpersUnsaved, NO_EDITS, savedRoster, shownCard, shownConcurrency, shownDraft, withCardEdit, withConcurrencyEdit } from '../src/levels/session/level-10/helper-edits';
import { Clamp, DelegateCard } from '../src/levels/session/page/ChatParts';
import { toolLine } from '../src/levels/session/page/tool-lines';
import { CopiesView } from '../src/levels/session/level-10/CopiesView';
import { copyRuns } from '../src/levels/session/level-10/copy-view';
import { delegateReturn, helperRowNames, runBudget, runTimeline } from '../src/levels/session/level-10/helper-runs';
import { helperDraft, keyOptions, LOOSER_NOTE, NEW_HELPER, STACK_NOTE, stackedPreview, UNPLACED_NOTE, withExamples } from '../src/levels/session/level-10/helpers-view';

afterEach(cleanup);
const PROJECT_TOOLS = ['list_files', 'read_file', 'run_tests', 'edit_file', 'delete_file'];
const FILES = ['src/fees.py', 'src/report.py', 'tests/test_station.py'];
const EMPTY: Roster = { concurrency: 2, helpers: [] };
const placed = (roster: Roster = EMPTY, change: Partial<RosterPlacement> = {}): RosterPlacement => ({ nodeId: 'tool-use', roster, invalid: false, tools: PROJECT_TOOLS, ...change });
const READ_ONLY: PermissionSettings = { mode: 'readOnly', rules: [] };
/** 没保存的由工作区拿着：单独画这一页时，这里替它拿着。 */
function HelpersPanel(props: Omit<HelpersPanelProps, 'edits' | 'onEdit'>) { const [edits, setEdits] = useState(NO_EDITS); return <Panel {...props} edits={edits} onEdit={setEdits} />; }

describe('帮手页上显示的话', () => {
  it('能用的工具只列她有的，派活和记忆的工具灰着写为什么', () => {
    const options = keyOptions(['read_webpage', 'remember', 'read_file']);
    expect(options.map(option => option.key)).toEqual(['read_webpage', 'remember', 'read_file', DELEGATE_TOOL]);
    expect(options.find(option => option.key === DELEGATE_TOOL)!.reason).toBe('帮手不能再派帮手。');
    expect(options.find(option => option.key === 'remember')!.reason).toBe('记忆只记站长亲口说的，帮手不能记。');
    expect(options.find(option => option.key === 'read_file')!.reason).toBeNull();
  });
  it('卡写错不存：名字空着、工具她没有、名字重复、超过 6 个；写对了照她的工具顺序排', () => {
    const added = (roster: Roster, fresh: typeof NEW_HELPER) => savedRoster(roster, { at: null, fresh }, PROJECT_TOOLS);
    expect(added(EMPTY, { ...NEW_HELPER, when: '读书', badge: '工牌', keys: ['read_file'] })).toEqual({ ok: false, at: null, problems: ['名字不能空着'] });
    const missingKey = added(EMPTY, { ...NEW_HELPER, name: '读书的', when: '读书', badge: '工牌', keys: ['read_webpage'] });
    expect(missingKey).toEqual({ ok: false, at: null, problems: ['帮手「读书的」能用的工具里有 read_webpage，可她自己没有这样工具。'] });
    const saved = added(EMPTY, { ...helperDraft(HELPER_EXAMPLES.fees), keys: ['edit_file', 'read_file'] });
    expect(saved.ok && saved.roster.helpers[0]!.keys).toEqual(['read_file', 'edit_file']);
    const one = saved.ok ? saved.roster : EMPTY;
    expect(added(one, helperDraft(HELPER_EXAMPLES.fees)).ok).toBe(false);
    const full: Roster = { concurrency: 2, helpers: Array.from({ length: SUBAGENT_LIMITS.maxHelpers }, (_, i) => ({ ...HELPER_EXAMPLES.fees, name: `帮手${i}` })) };
    expect(added(full, helperDraft(HELPER_EXAMPLES.report))).toEqual({ ok: false, at: null, problems: [`最多 ${SUBAGENT_LIMITS.maxHelpers} 个帮手。`] });
    expect(added(EMPTY, { ...helperDraft(HELPER_EXAMPLES.fees), rules: [{ kinds: [], path: 'src/fees.py', effect: 'allow' }] })).toEqual({ ok: false, at: null, problems: ['第 1 条规则：至少勾一种工具。'] });
  });
  it('没保存的：几张卡一起存，有一处存不了就都不存，说是哪张；两张对换名字也存得下', () => {
    const { fees, report } = HELPER_EXAMPLES, two: Roster = { concurrency: 1, helpers: [fees, report] }; let edits = withConcurrencyEdit(two, NO_EDITS, 3);
    expect([helpersUnsaved(two, NO_EDITS), helpersUnsaved(two, edits), helpersUnsaved(two, withConcurrencyEdit(two, edits, 1))]).toEqual([false, true, false]);
    edits = withCardEdit(two, withCardEdit(two, edits, fees.name, { name: report.name }), report.name, { name: fees.name }); const swapped = savedRoster(two, edits, PROJECT_TOOLS);
    expect(swapped.ok && [swapped.roster.concurrency, swapped.roster.helpers.map(card => [card.name, card.when])]).toEqual([3, [[report.name, fees.when], [fees.name, report.when]]]);
    const broken = withCardEdit(two, edits, report.name, { badge: '' }); expect(savedRoster(two, broken, PROJECT_TOOLS)).toMatchObject({ ok: false, at: report.name });
    // 只改了一张，存好以后还看着它，名字换了也认得。
    const renamed = savedRoster(two, { ...withCardEdit(two, NO_EDITS, report.name, { name: '写周报的' }), at: report.name }, PROJECT_TOOLS); expect(renamed).toMatchObject({ ok: true, at: '写周报的', roster: { helpers: [fees, { ...report, name: '写周报的' }] } });
  });
  it('改到一半，存着的那份被换了：换了的那几栏照换了的，他改的别的栏还在；正看着的那张没了，就看第一张', () => {
    const { reader, fees } = HELPER_EXAMPLES, two: Roster = { concurrency: 1, helpers: [reader, fees] }, edits = withCardEdit(two, withConcurrencyEdit(two, { at: reader.name }, 2), reader.name, { badge: '你是读书的。', maxModelCalls: 3 });
    const helped: Roster = { concurrency: 3, helpers: [{ ...reader, maxModelCalls: 1 }, fees] };
    expect([shownConcurrency(helped, edits), shownDraft(helped, edits, reader.name)]).toEqual([3, { ...helperDraft(reader), badge: '你是读书的。', maxModelCalls: 1 }]);
    expect([shownCard(helped, edits), shownCard({ concurrency: 1, helpers: [fees] }, edits), shownCard(EMPTY, edits), shownCard(two, { at: null })]).toEqual([reader.name, fees.name, null, null]);
    // 名字怎么写都不会认错成别的东西。
    const odd: Roster = { concurrency: 1, helpers: [{ ...reader, name: 'constructor' }] }; expect(helpersUnsaved(odd, { cards: edits.cards! })).toBe(false);
  });
  it('加进来：同名的不再加，满 6 个不加', () => {
    const once = withExamples(EMPTY, [HELPER_EXAMPLES.fees, HELPER_EXAMPLES.report]);
    expect(once.helpers.map(card => card.name)).toEqual(['修保管费的', '修周报的']);
    expect(withExamples(once, [HELPER_EXAMPLES.fees]).helpers).toHaveLength(2);
  });
  it('三列预演：没给的工具用不了；项目外是平台边界；哪边更严以哪边为准', () => {
    const fees = HELPER_EXAMPLES.fees;
    expect(stackedPreview(DEFAULT_PERMISSION_SETTINGS, { ...fees, keys: ['read_file'] }, 'edit_file', 'src/fees.py')).toMatchObject({ effect: 'none', final: '用不了 · 帮手卡没给它改文件' });
    expect(stackedPreview(DEFAULT_PERMISSION_SETTINGS, fees, 'edit_file', '../公告栏/周报.txt')).toMatchObject({ effect: 'deny', final: '拒绝 · 平台边界：在项目外面' });
    // 她完全放行，帮手卡只许改 src/fees.py：改 src/report.py 以帮手卡为准。
    expect(stackedPreview(DEFAULT_PERMISSION_SETTINGS, fees, 'edit_file', 'src/report.py')).toMatchObject({ effect: 'deny', final: '拒绝 · 以帮手卡为准' });
    expect(stackedPreview(DEFAULT_PERMISSION_SETTINGS, fees, 'edit_file', 'src/fees.py')).toMatchObject({ effect: 'allow' });
    // 她只读：帮手卡写了允许也改不了，以她的权限为准。
    expect(stackedPreview(READ_ONLY, fees, 'edit_file', 'src/fees.py')).toMatchObject({ effect: 'deny', final: '拒绝 · 以她的权限为准' });
  });
});

describe('帮手页', () => {
  it('写好的卡一张一张加，也能一起加；派活灰着；权限说明写明先查她的', () => {
    const onChange = vi.fn();
    render(<HelpersPanel placement={placed()} her={DEFAULT_PERMISSION_SETTINGS} files={FILES} examples={[HELPER_EXAMPLES.fees, HELPER_EXAMPLES.report]} locked={false} onChange={onChange} />);
    expect(screen.getByText('还没有帮手。')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '填入示例' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '都加进来' }));
    expect(onChange).toHaveBeenLastCalledWith({ concurrency: 2, helpers: [HELPER_EXAMPLES.fees, HELPER_EXAMPLES.report] });
    expect(screen.getByText(STACK_NOTE)).toBeTruthy();
    const delegate = screen.getByText(DELEGATE_TOOL).closest('label')!;
    expect(within(delegate).getByRole('checkbox')).toHaveProperty('disabled', true);
    expect(within(delegate).getByText('帮手不能再派帮手。')).toBeTruthy();
  });
  it('第一张卡自己写：旁边有能照着抄的，没有替他填好的按钮；写好存下就收起来', () => {
    const onChange = vi.fn(), panel = (roster: Roster) => <HelpersPanel placement={placed(roster, { tools: ['read_webpage', ...PROJECT_TOOLS] })} her={DEFAULT_PERMISSION_SETTINGS} files={FILES} examples={[HELPER_EXAMPLES.reader]} sample={HELPER_EXAMPLES.reader} locked={false} onChange={onChange} />;
    const { rerender } = render(panel(EMPTY));
    const sample = screen.getByRole('note', { name: '可以照着写' }), { reader } = HELPER_EXAMPLES;
    for (const said of [reader.name, reader.when, reader.badge, '读网页', '只读', '最多叫它几次不限']) expect(sample.textContent).toContain(said);
    expect(screen.queryByRole('button', { name: /加进来/ })).toBeNull();
    fireEvent.change(screen.getByLabelText('名字'), { target: { value: reader.name } });
    fireEvent.change(screen.getByLabelText('什么时候找它'), { target: { value: reader.when } });
    fireEvent.change(screen.getByLabelText('工牌'), { target: { value: reader.badge } });
    fireEvent.click(within(screen.getByText('read_webpage').closest('label')!).getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    // 照着抄出来的，和示例那张一模一样。
    expect(onChange).toHaveBeenLastCalledWith({ concurrency: 2, helpers: [reader] });
    rerender(panel({ concurrency: 2, helpers: [reader] }));
    expect(screen.queryByRole('note', { name: '可以照着写' })).toBeNull();
  });
  it('“可以照着写”里只有工牌那行能复制：点了写“已复制”，不替他填；浏览器不让复制，照旧写“复制”', async () => {
    const { reader } = HELPER_EXAMPLES, writeText = vi.fn<(text: string) => Promise<void>>(async () => {}); vi.stubGlobal('navigator', { clipboard: { writeText } });
    const panel = () => render(<HelpersPanel placement={placed(EMPTY, { tools: ['read_webpage', ...PROJECT_TOOLS] })} her={DEFAULT_PERMISSION_SETTINGS} files={FILES} examples={[reader]} sample={reader} locked={false} onChange={vi.fn()} />);
    try {
      const shown = panel(), sample = within(screen.getByRole('note', { name: '可以照着写' })), buttons = sample.getAllByRole('button'); expect(buttons.map(button => button.textContent)).toEqual(['复制']); expect(buttons[0]!.closest('dd')!.previousElementSibling!.textContent).toBe('工牌');
      fireEvent.click(buttons[0]!); await sample.findByRole('button', { name: '已复制' }); expect(writeText.mock.calls).toEqual([[reader.badge]]); expect(screen.getByLabelText<HTMLTextAreaElement>('工牌').value).toBe('');
      shown.unmount(); writeText.mockRejectedValueOnce(new Error('不让')); panel(); fireEvent.click(screen.getByRole('button', { name: '复制' })); await writeText.mock.results.at(-1)!.value.catch(() => {}); expect(screen.getByRole('button', { name: '复制' })).toBeTruthy();
    } finally { vi.unstubAllGlobals(); }
  });
  it('后面两张点一下加进来：加完那块就收起来', () => {
    const cards = [HELPER_EXAMPLES.reader, HELPER_EXAMPLES.fees, HELPER_EXAMPLES.report], panel = (roster: Roster) => <HelpersPanel placement={placed(roster)} her={DEFAULT_PERMISSION_SETTINGS} files={FILES} examples={cards} sample={HELPER_EXAMPLES.reader} locked={false} onChange={vi.fn()} />;
    const { rerender } = render(panel({ concurrency: 3, helpers: [HELPER_EXAMPLES.reader, HELPER_EXAMPLES.fees] }));
    expect(screen.getByRole('button', { name: '加进来' })).toBeTruthy();
    rerender(panel({ concurrency: 3, helpers: cards }));
    expect(screen.queryByRole('button', { name: /加进来/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /「修保管费的」/ }));
    expect(screen.getByText('权限 · 帮手卡「修保管费的」')).toBeTruthy();
    expect((screen.getByLabelText('预演哪个帮手') as HTMLSelectElement).value).toBe(HELPER_EXAMPLES.reader.name);
    expect(screen.getByText(/在这里单独选一位帮手/)).toBeTruthy();
    fireEvent.click(screen.getByText('看帮手怎么干活'));
    expect(screen.getByText(/工牌里的字数是您给帮手的要求/).textContent).toContain('超过 1,500 字，平台会截掉多出的部分');
  });
  it('存一张写错的卡说清为什么，写对了就存下', () => {
    const onChange = vi.fn();
    render(<HelpersPanel placement={placed()} her={DEFAULT_PERMISSION_SETTINGS} files={FILES} examples={[]} locked={false} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    expect(screen.getByRole('alert').textContent).toContain('名字不能空着');
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('名字'), { target: { value: '看代码的' } });
    fireEvent.change(screen.getByLabelText('什么时候找它'), { target: { value: '读代码，说说哪里算错了。' } });
    fireEvent.change(screen.getByLabelText('工牌'), { target: { value: '你是驿站的帮手，只读代码。' } });
    fireEvent.click(within(screen.getByText('read_file').closest('label')!).getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    expect(onChange).toHaveBeenCalledWith({ concurrency: 2, helpers: [{ name: '看代码的', when: '读代码，说说哪里算错了。', badge: '你是驿站的帮手，只读代码。', keys: ['read_file'], permissions: { mode: 'readOnly', rules: [] }, maxModelCalls: null }] });
    expect(screen.getByText('存好了。')).toBeTruthy();
  });
  it('存不了的是另一张：翻到那一张，说清为什么；别的改动一处也不存，也一处不丢；“保存”总在最底下那一条里', () => {
    const onChange = vi.fn(), { reader, fees } = HELPER_EXAMPLES; render(<HelpersPanel placement={placed({ concurrency: 1, helpers: [fees, { ...reader, keys: ['read_file'] }] })} her={DEFAULT_PERMISSION_SETTINGS} files={FILES} examples={[]} locked={false} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('工牌'), { target: { value: '' } }); fireEvent.click(screen.getByRole('button', { name: new RegExp(`^「${reader.name}」`) })); fireEvent.change(screen.getByLabelText('工牌'), { target: { value: '你是读书的。' } });
    const bar = document.querySelector<HTMLElement>('.helpers-page > .helpers-save:last-child')!; fireEvent.click(within(bar).getByRole('button', { name: '保存' })); expect(onChange).not.toHaveBeenCalled(); expect(within(bar).getByRole('alert').textContent).toContain('工牌'); expect(screen.getByRole('heading', { name: `帮手卡「${fees.name}」` })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('工牌'), { target: { value: fees.badge } }); fireEvent.click(within(bar).getByRole('button', { name: '保存' })); expect(onChange).toHaveBeenCalledWith({ concurrency: 1, helpers: [fees, { ...reader, keys: ['read_file'], badge: '你是读书的。' }] });
  });
  it('新卡写到一半去看别的卡：名单里多一行，点它接着写；“不加了”就没有了', () => {
    render(<HelpersPanel placement={placed({ concurrency: 1, helpers: [HELPER_EXAMPLES.fees] })} her={DEFAULT_PERMISSION_SETTINGS} files={FILES} examples={[]} locked={false} onChange={vi.fn()} />); const list = screen.getByRole('complementary', { name: '帮手卡' }), half = () => within(list).queryByRole('button', { name: /^新的帮手卡/ });
    fireEvent.click(within(list).getByRole('button', { name: '加一个帮手' })); fireEvent.change(screen.getByLabelText('名字'), { target: { value: '看代码的' } }); expect(half()).toBeNull(); fireEvent.click(within(list).getByRole('button', { name: /^「修保管费的」/ })); fireEvent.click(half()!); expect(screen.getByLabelText<HTMLInputElement>('名字').value).toBe('看代码的');
    fireEvent.click(screen.getByRole('button', { name: '不加了' })); expect(half()).toBeNull(); expect(screen.getByLabelText<HTMLInputElement>('名字').value).toBe('修保管费的'); expect(screen.queryByRole('button', { name: '不改了' })).toBeNull();
  });
  it('“最多叫它几次”：不限在第一个，新卡就是它；能改成几次，也能改回不限；以前存着 6 次的照样显示 6 次', () => {
    const onChange = vi.fn(), panel = (roster: Roster) => <HelpersPanel placement={placed(roster)} her={DEFAULT_PERMISSION_SETTINGS} files={FILES} examples={[]} locked={false} onChange={onChange} />;
    render(panel(EMPTY)); const calls = () => screen.getByLabelText<HTMLSelectElement>('最多叫它几次'), chosen = () => calls().selectedOptions[0]!.textContent;
    expect([...calls().options].map(option => option.textContent)).toEqual(['不限', ...Array.from({ length: 10 }, (_, index) => `${index + 1} 次`)]); expect(chosen()).toBe('不限');
    const saved = (option: string) => { fireEvent.change(calls(), { target: { value: [...calls().options].find(item => item.textContent === option)!.value } }); fireEvent.click(screen.getByRole('button', { name: '保存' })); return (onChange.mock.lastCall![0] as Roster).helpers[0]!.maxModelCalls; };
    cleanup(); render(panel({ concurrency: 2, helpers: [{ ...HELPER_EXAMPLES.fees, maxModelCalls: 6 }] })); expect(chosen()).toBe('6 次');
    expect(saved('1 次')).toBe(1); expect(saved('不限')).toBeNull();
  });
  it('运行中写叫了几次模型：不限的只写用了几次，写着几次的还写上最多几次', () => {
    const event = (run: HelperRun) => ({ type: 'helper.updated', payload: run }) as unknown as Parameters<typeof LiveHelpers>[0]['events'][number];
    render(<LiveHelpers events={[event(helperRun('helper-a', '读书的', { status: 'running', maxModelCalls: null })), event(helperRun('helper-b', '修周报的', { status: 'running', maxModelCalls: 6 }))]} />);
    expect(screen.getAllByRole('listitem').map(item => item.textContent)).toEqual(['帮手「读书的」在干活 · 叫模型 2 次、请求用工具 1 次', '帮手「修周报的」在干活 · 叫模型 2 / 6 次、请求用工具 1 次']);
  });
  it('帮手卡的档位比她松时提示以她为准；预演三列', () => {
    const roster: Roster = { concurrency: 2, helpers: [{ ...HELPER_EXAMPLES.fees, permissions: { mode: 'bypass', rules: [] } }] };
    render(<HelpersPanel placement={placed(roster)} her={READ_ONLY} files={FILES} examples={[]} locked={false} onChange={vi.fn()} />);
    expect(screen.getByText(LOOSER_NOTE)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('预演哪样工具'), { target: { value: 'edit_file' } });
    fireEvent.change(screen.getByLabelText('预演哪个文件'), { target: { value: 'src/fees.py' } });
    const preview = screen.getByRole('table', { name: '预演结果' });
    expect(within(preview).getByRole('status').textContent).toBe('拒绝 · 以她的权限为准');
    expect(within(preview).getAllByRole('cell').map(cell => cell.textContent)).toEqual([expect.stringContaining('拒绝'), expect.stringContaining('允许')]);
  });
  it('画布上没有 Tool Use 就没地方存，说一声；正在运行不能改', () => {
    const { rerender } = render(<HelpersPanel placement={placed(EMPTY, { nodeId: null })} her={null} files={FILES} examples={[]} locked={false} onChange={vi.fn()} />);
    expect(screen.getByRole('status').textContent).toContain(UNPLACED_NOTE);
    rerender(<HelpersPanel placement={placed({ concurrency: 2, helpers: [HELPER_EXAMPLES.fees] })} her={null} files={FILES} examples={[]} locked onChange={vi.fn()} />);
    expect(screen.getByText('正在运行，帮手卡暂时不能动。这次运行用的是开始时的帮手卡。')).toBeTruthy();
    expect(screen.getByRole('button', { name: '保存' })).toHaveProperty('disabled', true);
  });
});

// ---- 会话页上的帮手 ----

const START = '2026-12-19T10:00:00.000Z', at = (ms: number) => new Date(Date.parse(START) + ms).toISOString();
const call = (agentId: string, kind: 'model' | 'tool', from: number, to: number, bindingId = kind === 'model' ? 'model' : 'read_file') => ({
  callId: crypto.randomUUID(), runId: 'run-1', agentId, activationId: 'a', bindingId, kind, origin: 'test', requestedAt: at(from), completedAt: at(to), requestRef: null, resultRef: null, status: 'completed', finishReason: null, error: null,
});
const helperRun = (agentId: string, helper: string, change: Partial<HelperRun> = {}): HelperRun => ({
  agentId, parentAgentId: 'main', parentActivationId: 'p', toolCallId: `t-${agentId}`, responseCallId: 'r', helper, task: `读一本${helper}`, memories: [], status: 'done', reason: null,
  queuedAt: 1000, startedAt: 1000, endedAt: 5000, usedModelCalls: 2, usedToolCalls: 1, maxModelCalls: 6, maxInputTokens: 4200, windowTokens: 20_000, done: [],
  result: JSON.stringify({ 帮手: helper, 状态: '办完', 交回: `${helper}看完了。`, 用了: { 叫模型: 2, 工具: 1 } }), addedRules: [], ...change,
});
const REPORT = {
  runId: 'run-1', status: 'succeeded', createdAt: START, startedAt: START, endedAt: at(8000), diagnostics: [],
  calls: [call('main', 'model', 0, 900, 'model'), call('main', 'tool', 900, 6000, DELEGATE_TOOL), call('helper-a', 'model', 1000, 2000), call('helper-a', 'tool', 2000, 2500), call('helper-a', 'model', 2500, 5000),
    call('helper-b', 'model', 3000, 4000), call('main', 'model', 6000, 8000, 'model')],
  helpers: [helperRun('helper-a', '读书的'), helperRun('helper-b', '读书的', { queuedAt: 1000, startedAt: 3000, endedAt: 6000, status: 'stopped', reason: '超时', usedModelCalls: 1, usedToolCalls: 0, result: null })],
} as unknown as RunReport;
const ARCHIVE = { evidence: [], reports: [REPORT], configurations: [] } as unknown as SessionArchive;

describe('会话页上的帮手', () => {
  it('对照弹窗里先收起的长回报，显示后能展开和收起，行数变少后收回按钮', () => {
    let resize = () => {};
    const disconnect = vi.fn();
    vi.stubGlobal('ResizeObserver', class {
      constructor(notify: () => void) { resize = notify; }
      observe() {}
      disconnect = disconnect;
    });
    try {
      const view = render(<Clamp>派活后交回的说明</Clamp>);
      const box = view.container.querySelector('.chat-clamp')!;
      expect(screen.queryByRole('button')).toBeNull();
      let height = 250;
      Object.defineProperties(box, { clientHeight: { value: 168 }, scrollHeight: { get: () => height } });
      act(() => resize());
      fireEvent.click(screen.getByRole('button', { name: '看完整的' }));
      expect(box.getAttribute('data-open')).toBe('true');
      fireEvent.click(screen.getByRole('button', { name: '收起来' }));
      expect(box.getAttribute('data-open')).toBe('false');
      height = 150;
      act(() => resize());
      expect(screen.queryByRole('button')).toBeNull();
      view.unmount();
      expect(disconnect).toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });
  it('时间线：她一行，每个帮手一行；同名重派写第 2 次；排队、被停下标出来', () => {
    expect(helperRowNames(REPORT.helpers!)).toEqual(['「读书的」', '「读书的」第 2 次']);
    const timeline = runTimeline(REPORT)!;
    expect(timeline.total).toBe(8000);
    expect(timeline.rows.map(row => [row.name, row.bars.map(bar => bar.kind).join(','), row.stopped])).toEqual([
      ['她', 'model,tool,model', false], ['帮手「读书的」', 'model,tool,model', false], ['帮手「读书的」第 2 次', 'queued,model', true],
    ]);
    expect(timeline.rows[2]!.bars[0]).toMatchObject({ kind: 'queued', start: 1000, end: 3000 });
  });
  it('停下来等您点头的那一段单独画，不算进一共多少秒；帮手的排队、交回也跟着对上', () => {
    // 「修周报的」第 3 秒来问，您过了 40 秒才点。这时「修保管费的」还在干。运行时长没算这 40 秒，帮手的开始、交回记的也是运行时长。
    const calls = [call('main', 'model', 0, 1000, 'model'), call('helper-a', 'model', 1000, 2000), call('helper-a', 'tool', 2000, 3000), call('helper-a', 'model', 3000, 6000), call('helper-b', 'model', 1000, 3000), call('helper-b', 'tool', 43_000, 43_500, 'edit_file'), call('helper-b', 'model', 43_500, 45_000), call('helper-c', 'model', 45_000, 46_000), call('main', 'model', 46_000, 47_000, 'model')];
    // 合并副本、存记录空出来的一两秒不是在等您。
    const slow = runTimeline({ ...REPORT, status: 'completed', endedAt: at(49_000), budget: { elapsedMs: 9000 }, calls: [...calls.slice(0, -1), call('main', 'model', 48_000, 49_000, 'model')], helpers: [helperRun('helper-b', '修周报的')] } as unknown as RunReport)!; expect(slow.rows[0]!.bars.map(bar => bar.kind)).toEqual(['model', 'model']); expect(slow.rows[1]!.bars.filter(bar => bar.kind === 'asked')).toHaveLength(1);
    const report = { ...REPORT, status: 'completed', endedAt: at(47_000), budget: { elapsedMs: 7000 }, calls, helpers: [helperRun('helper-a', '修保管费的', { endedAt: 3000 }), helperRun('helper-b', '修周报的'), helperRun('helper-c', '读书的', { startedAt: 5000, endedAt: 6000 })] } as unknown as RunReport, timeline = runTimeline(report)!;
    expect(timeline).toMatchObject({ total: 47_000, ran: 7000, waited: 40_000 }); expect(timeline.rows.map(row => row.end)).toEqual([47_000, 6000, 45_000, 46_000]);
    expect(timeline.rows.map(row => row.bars.filter(bar => bar.kind === 'asked' || bar.kind === 'queued').map(bar => [bar.label, bar.start, bar.end]))).toEqual([[], [], [['等您点头', 3000, 43_000]], [['排队', 1000, 45_000]]]);
    render(<HelperRuns archive={{ ...ARCHIVE, reports: [report] } as unknown as SessionArchive} />); const shown = screen.getByRole('region', { name: '时间线' });
    expect(shown.querySelector('.helper-legend')!.textContent).toBe('叫模型用工具排队等您点头✕被停下一共 7.0 秒，等您点头的 40 秒不算'); expect(shown.querySelector('i[data-kind="asked"]')!.getAttribute('title')).toBe('等您点头 · 40 秒，不算进运行时长');
    expect([...shown.querySelectorAll('i[data-kind="tool"]')].map(item => item.getAttribute('title'))).toEqual(['读文件 · 1.0 秒', '改文件 · 0.5 秒']);
    // 您没点，直接停下：等到停下为止，叉也画在停下的地方。
    const cut = runTimeline({ ...report, status: 'cancelled', endedAt: at(13_000), budget: { elapsedMs: 3000 }, calls: calls.slice(0, 5), helpers: [helperRun('helper-a', '修保管费的', { endedAt: 3000 }), helperRun('helper-b', '修周报的', { status: 'stopped', endedAt: 3000, result: null })] } as unknown as RunReport)!;
    expect(cut).toMatchObject({ total: 13_000, ran: 3000, waited: 10_000 }); expect(cut.rows[2]).toMatchObject({ end: 13_000, stopped: true, bars: [{ kind: 'model' }, { kind: 'asked', start: 3000, end: 13_000 }] });
    // 没等过您的，照旧：没有这一段，也不多说一句。
    cleanup(); render(<HelperRuns archive={ARCHIVE} />); expect(document.querySelector('.helper-legend')!.textContent).toBe('叫模型用工具排队✕被停下一共 8.0 秒');
  });
  it('点了停止、出了错：帮手算到这次运行结束为止，一共多少秒还是对的', () => {
    // 以前存下的，停下的帮手结束时间记成了 1970 年起的毫秒数。
    const helpers = [helperRun('helper-a', '读书的', { status: 'stopped', endedAt: Date.parse(at(8000)), result: null }), helperRun('helper-b', '读书的', { status: 'stopped', startedAt: null, endedAt: Date.parse(at(8000)), result: null })];
    for (const status of ['cancelled', 'failed']) {
      const timeline = runTimeline({ ...REPORT, status, helpers } as unknown as RunReport)!; expect(timeline.total).toBe(8000); expect(timeline.rows.map(row => [row.end, row.stopped])).toEqual([[8000, status === 'cancelled'], [8000, true], [8000, true]]);
      expect(timeline.rows[2]!.bars[0]).toEqual({ kind: 'queued', start: 1000, end: 8000, label: '排队' });
    }
  });
  it('刷新断掉的：没有结束时间的算到最后记下的那一刻，不算到下次打开页面', () => {
    const calls = [call('main', 'model', 0, 900, 'model'), { ...call('main', 'tool', 900, 0, DELEGATE_TOOL), completedAt: null, status: 'sent' }, call('helper-a', 'model', 1000, 2000), { ...call('helper-a', 'tool', 2500, 0), completedAt: null, status: 'sent' }];
    const report = { ...REPORT, status: 'interrupted', endedAt: at(3_600_000), calls, helpers: [helperRun('helper-a', '读书的', { status: 'running', endedAt: null, result: null }), helperRun('helper-b', '修周报的', { status: 'queued', startedAt: null, endedAt: null, result: null })] } as unknown as RunReport, timeline = runTimeline(report)!;
    expect(timeline.total).toBe(2500); expect(timeline.rows.map(row => [row.statusLabel, row.end])).toEqual([['', 2500], ['停在半路', 2500], ['没开始', 2500]]);
    expect(timeline.rows.flatMap(row => row.bars.map(bar => [bar.kind, bar.start, bar.end]))).toEqual([['model', 0, 900], ['tool', 900, 2500], ['model', 1000, 2000], ['tool', 2500, 2500], ['queued', 1000, 2500]]);
  });
  it('主会话和帮手各有一次请求被拦，次数条和交回的用量也要算进去', () => {
    const report = { ...REPORT, budget: { ...REPORT.budget, toolCalls: 4 },
      helpers: [helperRun('helper-a', '读书的', { usedToolCalls: 2 }), REPORT.helpers![1]!] };
    const budget = runBudget(report, null);
    expect(budget.segments.map(item => item.toolCalls)).toEqual([2, 2, 0]);
    expect(budget.usedToolCalls).toBe(4);
  });
  it('次数条：她和每个帮手分开记，最后 2 次留给她', () => {
    expect(runBudget(REPORT, { maxModelCalls: 12, maxToolCalls: 20 })).toMatchObject({ limit: 12, toolLimit: 20, reserved: 2, usedModelCalls: 5, usedToolCalls: 2, segments: [{ name: '她', modelCalls: 2, toolCalls: 1 }, { name: '「读书的」', modelCalls: 2, toolCalls: 1 }, { name: '「读书的」第 2 次', modelCalls: 1, toolCalls: 0 }] });
  });
  it('交回读得出来：办完、没办成和做过；以前存的写着“电话”“工作台最多”，照样读得出来', () => {
    expect(delegateReturn(JSON.stringify({ 帮手: '修周报的', 状态: '没办成', 原因: '次数用完了（最多叫它 6 次）', 做过: [], 用了: { 叫模型: 6, 工具: 3 }, 上下文最多: 4200 }))).toMatchObject({ used: { calls: 6, tools: 3 }, maxInputTokens: 4200 });
    expect(delegateReturn(JSON.stringify({ 帮手: '修周报的', 状态: '办完', 交回: '好了', 用了: { 电话: 6, 工具: 3 }, 工作台最多: 4200 }))).toMatchObject({ used: { calls: 6, tools: 3 }, maxInputTokens: 4200 });
    expect(delegateReturn(JSON.stringify({ 帮手: '修周报的', 状态: '没办成', 原因: '电话次数用完', 做过: ['读了 src/report.py'], 用了: { 电话: 6, 工具: 3 } }))).toEqual({ helper: '修周报的', done: false, text: '电话次数用完', did: ['读了 src/report.py'], used: { calls: 6, tools: 3 }, maxInputTokens: null, changed: [], merge: null });
    expect(delegateReturn(JSON.stringify({ 帮手: '修周报的', 状态: '没办成', 原因: '超时', 做过: [], 用了: { 电话: 2, 工具: 1 }, 改过: ['src/report.py'] }))).toMatchObject({ changed: ['src/report.py'], merge: null });
    expect(delegateReturn('{"ok":true}')).toBeNull();
    expect(delegateReturn('不是 JSON')).toBeNull();
  });
  it('点帮手那一行看它的派活单和交回；次数条和上下文分人', () => {
    render(<HelperRuns archive={ARCHIVE} />);
    const timeline = screen.getByRole('region', { name: '时间线' });
    expect(within(timeline).getByText('她')).toBeTruthy();
    expect(within(timeline).getByLabelText('被停下')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '看帮手「读书的」的消息' }));
    const messages = screen.getByRole('region', { name: '帮手「读书的」的消息' });
    expect(within(messages).getByRole('group', { name: '派活单：给「读书的」' })).toBeTruthy();
    expect(within(messages).getByRole('group', { name: '「读书的」已交回' }).textContent).toContain('读书的看完了。');
    expect(messages.textContent).toContain('叫了 2 次模型。每次递给它的消息没有留下明细。'); expect(messages.textContent).not.toContain('还没叫过模型');
    // 在居中的窗里看，关掉就回到时间线。
    expect(messages.closest('dialog')).toBeTruthy(); fireEvent.click(screen.getByRole('button', { name: '关闭' }));
    expect(screen.queryByRole('region', { name: '帮手「读书的」的消息' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '看帮手「读书的」第 2 次的消息' }));
    expect(screen.getByRole('region', { name: '帮手「读书的」第 2 次的消息' }).textContent).toContain('被停下：超时');
    fireEvent.click(screen.getByRole('button', { name: '关闭' }));
    const budget = screen.getByRole('region', { name: '次数条' });
    expect(within(budget).getByText('「读书的」第 2 次：叫模型 1 次、请求用工具 0 次')).toBeTruthy();
    const workbench = screen.getByRole('table');
    expect(within(workbench).getAllByRole('row').map(row => row.textContent)).toEqual(['谁一次最多递了窗口', '她没记下—', '「读书的」4,200 token20,000 token', '「读书的」第 2 次4,200 token20,000 token']);
  });
  it('帮手交回的话照 Markdown 排好，不露出 ## 和 **：帮手的消息里、对话里都是', () => {
    const text = '## 码头线\n\n1. **晚到**：9 次\n2. 价钱：4 次', result = JSON.stringify({ 帮手: '读书的', 状态: '办完', 交回: text, 用了: { 叫模型: 2, 工具: 1 } });
    render(<DelegateReturnView value={delegateReturn(result)!} />); render(<DelegateCard line={toolLine({ id: 'c1', function: { name: 'delegate', arguments: JSON.stringify({ helper: '读书的', task: '读第一本' }) } }, result)} />);
    for (const box of [screen.getByRole('group', { name: '「读书的」已交回' }), screen.getByRole('article', { name: '派给「读书的」的活' })]) {
      expect(within(box).getByRole('heading', { name: '码头线' })).toBeTruthy(); expect(box.querySelector('li strong')!.textContent).toBe('晚到'); expect(box.textContent).not.toMatch(/##|\*\*/);
    }
  });
  it('时间线：帮手的名字和“已交回”分开放，换行也不多一个点；“留给她”写在次数条底下，不挤在条里', () => {
    render(<HelperRuns archive={ARCHIVE} />);
    const names = [...document.querySelectorAll('.helper-timeline-name')].map(item => item.textContent); expect(names[1]).toContain('已交回'); for (const name of names) expect(name).not.toContain('·');
    const budget = screen.getByRole('region', { name: '次数条' }); expect(budget.querySelector('.helper-budget')!.textContent).toBe(''); expect(within(budget).getAllByRole('listitem').at(-1)!.textContent).toBe('留给她：最后 2 次');
  });
  it('派活单和交回写成一栏一栏的，不是一串 JSON', () => {
    render(<DelegateSlipView slip={{ helper: '读书的', task: '读第一本', memories: ['站长不爱看长段'] }} />);
    const slip = screen.getByRole('group', { name: '派活单：给「读书的」' });
    expect(slip.textContent).toContain('读第一本'); expect(slip.querySelector('.raw-text-wrap pre')!.textContent).toBe('读第一本');
    expect(slip.textContent).toContain('带上的记忆：站长不爱看长段');
    render(<DelegateReturnView value={{ helper: '修周报的', done: false, text: '超时', did: ['读了 src/report.py'], used: null, maxInputTokens: null, changed: ['src/report.py'], merge: null }} />);
    const failed = screen.getByRole('group', { name: '「修周报的」交回：没办成' }).textContent;
    expect(failed).toContain('做过：读了 src/report.py');
    expect(failed).toContain('在副本里改过：src/report.py（副本丢掉了，没合并）');
    render(<DelegateReturnView value={delegateReturn(JSON.stringify({ 帮手: '修保管费的', 状态: '办完', 交回: '好了', 用了: { 电话: 2, 工具: 1 }, 改了: ['src/fees.py'], 合并: '已合并' }))!} />);
    expect(screen.getByRole('group', { name: '「修保管费的」已交回' }).textContent).toContain('改了：src/fees.py · 合并：已合并');
  });
});

describe('项目页的副本和合并', () => {
  const change = (path: string, lines: [number, number] | null, after: string | null = 'x') => ({ path, before: 'a', after, lines });
  const COPIES = { ...REPORT, runId: 'run-2', createdAt: at(60_000), helpers: [
    helperRun('helper-c', '修保管费的', { copy: { takenAt: 1200, mergedAt: 5000, merge: 'merged', changes: [change('src/fees.py', [15, 18])], conflicts: [] } }),
    helperRun('helper-d', '修周报的', { copy: { takenAt: 1250, mergedAt: 6000, merge: 'conflict', changes: [change('src/fees.py', [15, 15]), change('src/report.py', [9, 9])], conflicts: [{ path: 'src/fees.py', lines: [15, 18], ours: '    return total\n', theirs: '    return sum(...)\n' }] } }),
    helperRun('helper-e', '读书的'),
  ] } as unknown as RunReport;
  it('每个改程序的帮手一行：哪一刻拷的、改了哪些行、合进来没有；冲突并排显示两边', () => {
    const runs = copyRuns([REPORT, COPIES]);
    expect(runs.map(run => [run.runId, run.rows.map(row => [row.helper, row.taken, row.label])])).toEqual([['run-2', [['修保管费的', '运行开始后 1.2 秒拷的', '已合并'], ['修周报的', '运行开始后 1.3 秒拷的', '冲突，一处也没合']]]]);
    render(<CopiesView runs={runs} />);
    expect(screen.getByRole('article', { name: '「修保管费的」的副本' }).textContent).toContain('src/fees.py 改了第 15–18 行');
    const conflict = screen.getByRole('group', { name: '冲突：src/fees.py 第 15–18 行' });
    expect(within(conflict).getByText('她这边')).toBeTruthy();
    expect(within(conflict).getByText('「修周报的」的副本')).toBeTruthy();
    expect(conflict.textContent).toContain('return sum(...)');
  });
  it('没有改程序的帮手：说明副本是怎么来的', () => {
    render(<CopiesView runs={copyRuns([REPORT])} />);
    expect(screen.getByText(/还没有帮手改过程序/)).toBeTruthy();
  });
  it('删掉文件的写“删掉了这个文件”', () => {
    const runs = copyRuns([{ ...COPIES, helpers: [helperRun('helper-f', '清理的', { copy: { takenAt: 0, mergedAt: null, merge: 'discarded', changes: [change('src/old.py', null, null)], conflicts: [] } })] } as unknown as RunReport]);
    expect(runs[0]!.rows[0]).toMatchObject({ label: '副本丢掉了', changes: [{ path: 'src/old.py', text: '删掉了这个文件' }] });
  });
});

describe('帮手的确认卡', () => {
  const QUESTION: PermissionQuestion = { runId: 'run-1', toolCallId: 'call-1', tool: 'edit_file', kind: 'edit', path: 'src/report.py', text: '帮手「修周报的」想改 src/report.py。', rule: { kinds: ['edit'], path: 'src/report.py', effect: 'ask' }, alwaysRule: { kinds: ['edit'], path: 'src/report.py', effect: 'allow' }, helper: '修周报的', helperRule: true };
  it('写明是哪个帮手、规则在帮手卡上、以后都允许写进帮手卡，她的权限策略不变', () => {
    render(<PermissionCard question={QUESTION} onAnswer={vi.fn()} />);
    const card = screen.getByRole('alertdialog', { name: '帮手「修周报的」在等您决定' });
    expect(card.textContent).toContain('这是帮手「修周报的」卡上的规则');
    expect(card.textContent).toContain('去帮手页改这条规则');
    expect(card.textContent).toContain('会给帮手「修周报的」的卡加一条规则');
    expect(card.textContent).toContain('她的权限策略不变');
    expect(card.textContent).toContain('别的帮手接着干');
  });
  it('规则在她的权限策略上时，照第九关的说法', () => {
    render(<PermissionCard question={{ ...QUESTION, helperRule: undefined, alwaysRule: null }} onAnswer={vi.fn()} />);
    const card = screen.getByRole('alertdialog', { name: '帮手「修周报的」在等您决定' });
    expect(card.textContent).not.toContain('卡上的规则');
  });
});
