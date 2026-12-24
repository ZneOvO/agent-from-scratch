// @vitest-environment jsdom
// 第五关收尾：会话页那几条毛病、跑到一半断了怎么说。真的第五关后端，假的模型。细案 session-canvas-spec.md 第四节末尾、附录三。
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DraftSchema, SESSION_CURRENT_BUDGET, VERSIONS } from '@agent-learning/contracts';
import type { Draft, SessionSubmissionResponse, SolutionSpec } from '@agent-learning/contracts';
import { sessionControlLevel, sessionRoundInput, sessionRoundReference } from '../../../packages/levels/src';
import { SessionWorkspace } from '../src/levels/session/SessionWorkspace';
import { levelFivePage } from '../src/levels/session/level-05/page';
import { compileSessionDraft, runnableSolution } from '../src/levels/session/presentation';
import { createBrowserWorkspace } from '../src/WorkspaceApp';
import { HttpApiClient } from '../src/api/client';
import { officialConnection } from '../src/credentials/connection-controller';
import { DemoContext, demoEntry } from '../src/demo/entry';
import { helpText } from '../src/ui/help-text';
import { levelFourCanvas, passedLevelFour } from '../src/editor/session-canvas/harness/fixture';
import { rewire } from '../../../tests/fixtures/round/loop';
import { gate, sessionPage, sessionWire } from '../../../tests/fixtures/level05/page';
import type { WireOptions } from '../../../tests/fixtures/level05/page';
import { COMPONENTS_MET_KEY, INTRODUCED_KINDS } from '../src/levels/guide/component-intros';
import { budgetChoice } from '../src/workspace/output-budget-migration';
import { connectionFixture } from './connection-fixture';
import { markStorySeen } from './story-seen';

const closes: (() => Promise<void>)[] = [], READ = { urls: ['https://yizhan.example/cabinet/mailing-rules'] };
beforeEach(() => {
  markStorySeen(); localStorage.setItem(COMPONENTS_MET_KEY, JSON.stringify(INTRODUCED_KINDS));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(async () => { cleanup(); localStorage.clear(); for (const close of closes.splice(0)) await close(); vi.unstubAllGlobals(); });
const at = (round: 1 | 2 | 3 | 4 | 5) => sessionRoundReference(passedLevelFour(), round);
interface Extra { /** 在演示里。 */ demo?: true; /** 草稿里另外记着的，例如做到第几个任务。 */ fields?: Record<string, unknown>; /** 手上已经有的评测结果。 */ results?: SessionSubmissionResponse[]; onNext?: () => void }
/** 停在会话页，选中 A。connected：平台会话给一个，模型还没接。 */
async function open(solution: SolutionSpec, round: number, wire: WireOptions = {}, connection?: ReturnType<typeof connectionFixture>, extra: Extra = {}) {
  const page = await sessionPage({ wire: sessionWire(wire), solution }), browser = createBrowserWorkspace({ databaseName: crypto.randomUUID(), ...connection ? { api: Object.assign(new HttpApiClient(), connection.api) } : {} }); closes.push(async () => { await page.close(); await browser.store.close(); });
  await page.control.create('B', 'timetable'); await page.control.create('A', 'mailing');
  const keys = ['save', 'load', 'supplement', 'next'];
  const raw = budgetChoice(DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: 'finish', levelId: 'session-control', levelVersion: sessionControlLevel.version, solution, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: new Date().toISOString(), editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, autoHistoryEnabled: false, fieldValues: { sessionRound: round, sessionAdvanced: round, sessionBudget: 6, budgetPolicy: SESSION_CURRENT_BUDGET, canvasV2: JSON.parse(JSON.stringify(levelFourCanvas())), trials: Object.fromEntries(keys.map(key => [key, { skipped: true }])), ...extra.fields } } }), page.workspaceId);
  const saved = await page.workspace.saveDraft(raw, 0); if (saved.status !== 'saved') throw Error('draft');
  const preflight = vi.fn(async (current: Draft) => { const result = compileSessionDraft(levelFivePage.definition, current); return { result, configuration: result.ok ? await page.configure(runnableSolution(levelFivePage.definition, current), { budgetPolicy: SESSION_CURRENT_BUDGET }) : null }; });
  if (extra.results) { const snapshot = page.control.getSnapshot.bind(page.control), given = new WeakMap<object, ReturnType<typeof snapshot>>(); vi.spyOn(page.control, 'getSnapshot').mockImplementation(() => { const now = snapshot(); if (!given.has(now)) given.set(now, { ...now, submissions: extra.results! }); return given.get(now)!; }); }
  render(<DemoContext.Provider value={extra.demo ? demoEntry(true, '/') : undefined}><SessionWorkspace page={levelFivePage} level={sessionControlLevel} services={{ ...browser, store: page.workspace, sessions: page.backend.sessions }} initialDraft={saved.draft} controller={page.control} onCompletion={vi.fn()} onNavigation={vi.fn()} preflight={preflight} {...connection ? { sessionId: connection.session.sessionId, bridge: connection.bridge } : {}} {...extra.onNext ? { onNext: extra.onNext } : {}} /></DemoContext.Provider>);
  fireEvent.click(screen.getByRole('tab', { name: /^会话/ })); await screen.findByLabelText('当前任务文本');
  // 底下那个大的“开始运行”；上面存着的几条，各自也可能有一个。
  const start = () => screen.findAllByRole('button', { name: '开始运行' }).then(buttons => buttons.at(-1) as HTMLButtonElement), run = async () => { await waitFor(async () => expect((await start()).disabled).toBe(false)); const button = await start(); await act(async () => { fireEvent.click(button); }); };
  const box = (name = '当前任务文本') => screen.getByLabelText(name) as HTMLTextAreaElement, write = (text: string, name?: string) => fireEvent.change(box(name), { target: { value: text } });
  return { page, run, box, write, archive: () => page.archive(), ended: (count: number) => waitFor(() => expect(page.archive().reports).toHaveLength(count), { timeout: 8000 }) };
}
const failure = () => document.querySelector('.chat-stopped')?.textContent ?? null;

describe('会话页', () => {
  it('存着一条没跑的：框里空着、写着一样的字，点“开始运行”都跑它，不出两条；写了别的才另存一条', async () => {
    const { page, run, write, box, archive, ended } = await open(at(2), 2); await act(async () => { await page.control.submit('整理一份笔记'); });
    const waiting = () => document.querySelector('.session-waiting')?.textContent ?? '';
    expect(box().value).toBe(''); expect(waiting()).toBe('存下的输入整理一份笔记点“开始运行”就跑这条改撤回'); await run(); await ended(1); await waitFor(() => expect(waiting()).toBe(''));
    expect(archive().inputs.map(input => `${input.text} ${input.state}`)).toEqual(['整理一份笔记 consumed']); expect((await screen.findByRole('button', { name: '开始运行' }) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => { await page.control.submit('再来一份'); }); write(' 再来一份 '); await run(); await ended(2); expect(archive().inputs).toHaveLength(2); expect(box().value).toBe('');
    await act(async () => { await page.control.submit('先放着'); }); write('换一件事'); await run(); await ended(3); expect(archive().inputs.map(input => `${input.text} ${input.state}`).slice(2)).toEqual(['先放着 paused', '换一件事 consumed']);
  }, 20_000);
  it('示例文字点一次就填进去，光标在框里能接着改；换掉了自己写的，能换回来', async () => {
    const { box, write } = await open(at(2), 2), sample = sessionRoundInput(2, 'mailing').initial, fill = () => fireEvent.click(screen.getByRole('button', { name: '示例文字：当前任务' }));
    fill(); expect(box().value).toBe(sample); expect(document.activeElement).toBe(box()); expect(screen.queryByRole('dialog')).toBeNull(); expect(screen.queryByRole('button', { name: '换回我写的' })).toBeNull();
    write('我自己写的'); fill(); expect(box().value).toBe(sample); fireEvent.click(screen.getByRole('button', { name: '换回我写的' })); expect(box().value).toBe('我自己写的'); expect(screen.queryByRole('button', { name: '换回我写的' })).toBeNull();
    fill(); write(`${sample}！`); expect(screen.queryByRole('button', { name: '换回我写的' })).toBeNull();
  });
  it('没接模型：“开始运行”灰着，就在这一页点开设置；关掉还在会话页', async () => {
    const connection = connectionFixture(officialConnection('A'), []); vi.stubGlobal('fetch', connection.transport);
    const { write } = await open(at(2), 2, {}, connection); write('整理一份笔记');
    expect((screen.getByRole('button', { name: '开始运行' }) as HTMLButtonElement).disabled).toBe(true); expect((screen.getByRole('button', { name: '先存着，不运行' }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: '先接上模型' })); const dialog = await screen.findByRole('dialog', { name: /^LLM Call/ }); expect(dialog.textContent).toContain('API key');
    fireEvent.click(within(dialog).getByRole('button', { name: '回到会话' })); await waitFor(() => expect(screen.queryByRole('dialog', { name: /^LLM Call/ })).toBeNull()); expect(screen.getByRole('tab', { name: /^会话/ }).getAttribute('aria-selected')).toBe('true');
  });
  it('“自动补充”：第一次见到自己说一遍为什么有它；框是空的就当没勾，不报错；写了才替您发', async () => {
    const hold = gate(), { run, write, archive, ended } = await open(at(4), 4, { steps: [READ, { text: '答一' }, READ, { text: '答二' }], beforeModel: () => hold.wait });
    // 没有排版，气泡靠位置才画得出来，这里只看说明的字和看过没有。
    for (const words of helpText.sessionAutoSend.lines) expect(words.length).toBeGreaterThan(10); fireEvent.focus(screen.getByRole('button', { name: '说明：自动补充' })); expect(screen.getByRole('tooltip').textContent).toBe(helpText.sessionAutoSend.lines.join(''));
    fireEvent.click(screen.getByRole('checkbox', { name: '自动补充' })); write('练习卷'); await run(); hold.release(); await ended(1); await waitFor(() => expect(document.querySelector('.session-status')!.textContent).toContain('运行完成'));
    expect(archive().inputs.map(input => input.kind)).toEqual(['initial']); expect(document.querySelector('.session-workspace > section.notice')).toBeNull(); expect(document.body.textContent).not.toContain('操作没完成');
    write('练习卷二'); write('只留四道题', '补充文本'); await run(); await ended(2); await waitFor(() => expect(archive().inputs.map(input => `${input.kind} ${input.source}`)).toEqual(['initial manual', 'initial manual', 'supplement teachingPreset']));
  }, 20_000);
});

describe('通关以后', () => {
  /** 两份都通过的评测结果。真的交付要跑六次，端到端里有；这里只看页面怎么摆。 */
  const passed = (id: string) => ({ snapshot: { submissionId: id, createdAt: '2026-12-24T00:00:00.000Z', configurationFingerprint: 'f', solution: at(5) }, report: { status: 'passed', works: [{ topic: 'mailing', status: 'passed', diagnostics: [], agentSessionId: 'a' }] }, evaluationReport: { status: 'completed', conclusion: 'passed' } }) as unknown as SessionSubmissionResponse;
  const top = vi.fn(); beforeEach(() => { top.mockClear(); HTMLElement.prototype.scrollTo = function (this: HTMLElement, ...args: unknown[]) { top(this.className, ...args); } as never; });
  it('“作品与评测”：进来先回到顶上，结果就在按钮下面、作品上面；翻以前的一份也回到顶上；说“任务 5”', async () => {
    const { run, write, ended } = await open(at(5), 5, { steps: [{ text: '一份练习卷' }] }, undefined, { fields: { sessionGuide: { task: 6, looked: [], skipped: [], finished: false } }, results: [passed('early'), passed('late')], onNext: vi.fn() }); write('练习卷'); await run(); await ended(1); top.mockClear();
    const tops = () => top.mock.calls.filter(call => String(call[0]).includes('session-tab-content')).map(call => call[1]); expect(tops()).toEqual([]);
    fireEvent.click(screen.getByRole('tab', { name: '作品与评测' })); expect(tops()).toEqual([{ top: 0 }]);
    const button = screen.getByRole('button', { name: '选择作品并评测' }), result = screen.getByRole('region', { name: '作品评测结果' }), work = document.querySelector('[id^=artifact-]')!;
    expect(button.nextElementSibling).toBe(result); expect(result.compareDocumentPosition(work) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.querySelector('.session-work > p')!.textContent).toBe('任务 5 做好的练习卷和自测卷会显示在这里。评测只检查已经做好的作品，不会再调用模型。'); expect(document.querySelector('.session-work')!.textContent).not.toContain('第 5 轮');
    fireEvent.click(document.querySelector('.session-work > details:last-of-type button')!); await waitFor(() => expect(tops()).toEqual([{ top: 0 }, { top: 0 }]));
  }, 20_000);
  it('收好信才算完：完成页写学到了什么，按钮是“进入第六关”，真的往下走；引导和通关奖励里也有。收信以前，奖励里不放', async () => {
    const onNext = vi.fn(); await open(at(5), 5, {}, undefined, { fields: { sessionGuide: { task: 6, looked: [], skipped: [], finished: false } }, results: [passed('one')], onNext }); fireEvent.click(screen.getByRole('tab', { name: '作品与评测' }));
    const reward = () => within(screen.getByRole('region', { name: '通关奖励' })); expect(reward().queryByRole('button', { name: /进入/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '收好信' })); const dialog = await screen.findByRole('dialog', { name: '这一关通关了' }); expect(dialog.textContent).toContain('有了会话，几位客人的事分开存，下次能接着办。'); expect(document.body.textContent).not.toContain('去作品与评测看通关奖励');
    fireEvent.click(within(dialog).getByRole('button', { name: '进入第六关' })); expect(onNext).toHaveBeenCalledTimes(1); expect(screen.queryByRole('dialog', { name: '这一关通关了' })).toBeNull();
    fireEvent.click(within(document.querySelector<HTMLElement>('.guide-finished')!).getByRole('button', { name: '进入第六关' })); fireEvent.click(reward().getByRole('button', { name: '进入第六关' })); expect(onNext).toHaveBeenCalledTimes(3);
  }, 20_000);
});

describe('演示里的示例文字', () => {
  const press = async (name: string) => { await waitFor(() => expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(false), { timeout: 8000 }); await act(async () => { fireEvent.click(screen.getByRole('button', { name })); }); };
  const now = (text: string) => waitFor(() => expect(document.querySelector('.guide-steps > li[data-state=now]')!.textContent).toContain(text), { timeout: 8000 });
  it('先跑的那次发出去，框就空着，接线的时候也空着；走到“再在 A 上跑一次”，示例又填好了；再发出去又空，不会马上再填一遍', async () => {
    const { box, ended, archive } = await open(at(1), 2, { steps: [READ, { text: '答一' }, READ, { text: '答二' }] }, undefined, { demo: true, fields: { trials: {} } }), sample = sessionRoundInput(2, 'mailing').initial;
    await now('先在 A 上跑一次'); expect(box().value).toBe(sample); await press('开始运行'); await waitFor(() => expect(box().value).toBe('')); await ended(1);
    await now('先记一笔'); expect(box().value).toBe(''); await press('帮我做这一步'); await now('也记一笔'); await press('帮我做这一步'); await now('再在 A 上跑一次');
    fireEvent.click(screen.getByRole('tab', { name: /^会话/ })); expect(box().value).toBe(sample); await press('开始运行'); await waitFor(() => expect(box().value).toBe('')); await ended(2); expect(archive().inputs.map(input => input.text)).toEqual([sample, sample]);
    // 轮到 B 了，A 的框还空着。
    await now('B 也跑一次'); expect(box().value).toBe('');
  }, 40_000);
  it('自己写着的字，走到要再跑的那一步也不换掉；正式模式一个字都不替他填', async () => {
    const { box, write, ended } = await open(at(1), 2, { steps: [READ, { text: '答一' }] }, undefined, { demo: true, fields: { trials: {} } });
    await now('先在 A 上跑一次'); await press('开始运行'); await ended(1); await now('先记一笔'); write('我自己写的'); await press('帮我做这一步'); await now('也记一笔'); await press('帮我做这一步'); await now('再在 A 上跑一次');
    fireEvent.click(screen.getByRole('tab', { name: /^会话/ })); expect(box().value).toBe('我自己写的');
    cleanup(); expect((await open(at(2), 2)).box().value).toBe('');
  }, 40_000);
});

describe('跑到一半才断的，会话页说得出为什么', () => {
  const cases: [string, SolutionSpec, number, WireOptions, string, string][] = [
    ['没接工具结果就保存', rewire(at(2), ({ input }) => input('session-save-tool', 'results', null)), 2, { steps: [READ, { text: '答' }] }, '“保存会话”没收到工具结果，没法记。把 Tool Use 的“工具结果”接给它。', 'session-save-tool'],
    ['同一样加两遍', rewire(at(2), ({ copy, to }) => { copy('got', 'twice'); to('got', 'next', 'twice'); to('twice', 'next', 'session-save-tool'); }), 2, { steps: [READ, { text: '答' }] }, '这一样已经加过了。去掉一张“更新本轮上下文”。', 'twice'],
    ['工具结果没加进去', rewire(at(2), ({ to }) => to('tool', 'next', 'session-save-tool')), 2, { steps: [READ, { text: '答' }] }, '她要了资料，后面没跟着工具结果。Tool Use 后面少一张“更新本轮上下文”。', 'call'],
  ];
  it.each(cases)('%s', async (_name, solution, round, wire, words, card) => {
    // 没有线接进来的“更新”不要了。
    const flow = solution.agents[0]!.flow, reached = new Set(flow.edges.map(edge => edge.to)), gone = new Set(flow.nodes.filter(node => node.kind === 'round.append' && !reached.has(node.id)).map(node => node.id)); flow.nodes = flow.nodes.filter(node => !gone.has(node.id)); flow.edges = flow.edges.filter(edge => !gone.has(edge.from));
    const { run, write, ended, archive } = await open(solution, round, wire); write('整理一份笔记'); await run(); await ended(1); expect(archive().reports[0]!.diagnostics.at(-1)!.nodeId).toBe(card);
    await waitFor(() => expect(failure()).toContain(words)); expect(failure()).toContain('这次没跑完：'); expect(failure()).toContain('到“接线”改好，再运行一次。'); expect(failure()).not.toContain('需要修改'); await waitFor(() => expect(document.querySelector('.session-status')!.textContent).toContain('运行中断了'));
    fireEvent.click(screen.getByRole('button', { name: '看看是哪张卡' })); expect(screen.getByRole('tab', { name: '接线' }).getAttribute('aria-selected')).toBe('true'); expect(document.querySelector(`.canvas-node[data-node-id="${card}"]`)).toBeTruthy();
  }, 20_000);
  it('“有下一任务”接回循环历史：看到排着的下一件，又转一圈，就停在“检查下一任务”', async () => {
    const solution = rewire(at(5), ({ to }) => to('session-next', 'task', 'history/update')), hold = gate(), { page, run, write, archive } = await open(solution, 5, { steps: [{ text: '答一' }, { text: '答二' }], beforeModel: () => hold.wait });
    write('练习卷'); await run(); await waitFor(() => expect(page.run()?.status).toBe('running')); await act(async () => { await page.control.submit('自测卷', 'followUp'); }); hold.release();
    await waitFor(() => expect(archive().reports).toHaveLength(1), { timeout: 8000 }); await waitFor(() => expect(failure()).toContain('已经看到排着的下一件了，却又转了一圈。“有下一任务”也接“实际输出”')); expect(archive().reports[0]!.diagnostics.at(-1)).toMatchObject({ code: 'SESSION_NEXT_TASK_TAKEN', nodeId: 'session-next' });
  }, 20_000);
  it('先看下一任务再看补充，客人正好补了一句', async () => {
    const solution = rewire(at(5), ({ to }) => { to('session-save-answer', 'next', 'session-next'); to('session-next', 'task', 'session-read-answer'); to('session-next', 'empty', 'session-read-answer'); to('session-read-answer', 'empty', 'output'); }), hold = gate(), { page, run, write } = await open(solution, 5, { steps: [{ text: '答一' }], beforeModel: () => hold.wait });
    write('练习卷'); await run(); await waitFor(() => expect(page.run()?.status).toBe('running')); await act(async () => { await page.control.submit('补一句', 'supplement'); }); hold.release();
    await waitFor(() => expect(failure()).toContain('客人还有补充没看，就去看下一任务了。'), { timeout: 8000 });
  }, 20_000);
  it('模型服务那边断的，也说原因，不叫人去改接线', async () => {
    const { run, write, ended } = await open(at(2), 2, { steps: [{ status: 401 }] }); write('整理一份笔记'); await run(); await ended(1);
    await waitFor(() => expect(failure()).toMatch(/key|授权|密钥/)); expect(screen.queryByRole('button', { name: '看看是哪张卡' })).toBeNull();
  }, 20_000);
});
