// @vitest-environment jsdom
// 第九轮走查改的第十一关：评测跑着的时候“已经叫了几次模型”跟着加；点“毕业”，说完台词直接是毕业页，不再弹完成页；
// 演示里“帮我做这一步”真的替他在“预演”里选上那一件；上午、下午跑完还在判的时候，它灰着。
// 页面用真的本地后端和真的存储，练习、评测的记录是摆好的一块板，不调用模型。
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DELIVERY_SET_IDS, DraftSchema, SESSION_CURRENT_BUDGET, VERSIONS } from '@agent-learning/contracts';
import type { AnniversaryRound, JsonObject, RunReport, SessionArchive, SolutionSpec } from '@agent-learning/contracts';
import { goodDriver } from '../../../packages/evaluation/tests/anniversary-driver';
import { ANNIVERSARY_SETS, codingReference, contextReference, integratedDefinition, integratedReference, memoryReference, skillsReference, subagentsReference } from '../../../packages/levels/src';
import { INTEGRATED_TOPICS } from '../../../packages/levels/src/integrated-level';
import { DemoContext, demoEntry } from '../src/demo/entry';
import type { SessionGuideProgress } from '../src/levels/session/guide';
import { AnniversaryDeliveryPage } from '../src/levels/session/level-11/AnniversaryLesson';
import type { BoardState } from '../src/levels/session/level-11/board';
import { DeliveryControl } from '../src/levels/session/level-11/delivery-control';
import { roundSummary, unrecordedCalls } from '../src/levels/session/level-11/delivery-view';
import { levelElevenPage } from '../src/levels/session/level-11/page';
import type { AnniversaryHost } from '../src/levels/session/page';
import { SessionWorkspace } from '../src/levels/session/SessionWorkspace';
import { createBrowserWorkspace } from '../src/WorkspaceApp';
import { RoundStore } from '../src/workspace/round-store';
import { sessionPage, sessionSolution, sessionWire } from '../../../tests/fixtures/level05/page';
import { announce } from './demo-walk';
import { markStorySeen } from './story-seen';

/** 跑一轮三份都成功的评测，每有变化记一份：没开始、桥头站完了、渡口站完了、都完了。 */
async function evaluated(origin: 'real' | 'test' = 'real'): Promise<AnniversaryRound[]> {
  const progress: AnniversaryRound[] = [];
  await new DeliveryControl({ store: new RoundStore(crypto.randomUUID()), workspace: 'ws', sets: DELIVERY_SET_IDS.map(id => ANNIVERSARY_SETS[id]), origin, driver: () => goodDriver().value, currentLock: () => ({ configurationFingerprint: 'a'.repeat(64), model: 'deepseek-chat' }), freshNotebook: async () => crypto.randomUUID() }).start(round => progress.push(round));
  return progress;
}

describe('评测跑着的时候，“已经叫了几次模型”', () => {
  afterEach(() => { cleanup(); vi.useRealTimers(); });
  const later = (round: AnniversaryRound, ms = 1000) => new Date(Date.parse(round.startedAt) + ms).toISOString();
  const report = (runId: string, models: number, createdAt: string) => ({ runId, createdAt, calls: [...Array.from({ length: models }, () => ({ kind: 'model' })), { kind: 'tool' }] }) as unknown as RunReport;
  const archive = (report: RunReport, topic: string = INTEGRATED_TOPICS.evaluation) => ({ session: { topic }, reports: [report] }) as unknown as SessionArchive;

  it('跑完的上午、正在跑的下午都算；记进这一轮的不数两遍；练习的、上一轮的不算；没在跑就不加', async () => {
    const progress = await evaluated(), round = progress[1]!, bridge = round.sets[0]!.attempts[0]!; if (bridge.status !== 'judged') throw Error('判过了才对');
    const { morning, afternoon } = bridge.trial, kept = [morning, afternoon].map(run => archive(report(run.runId, run.modelCalls, later(round))));
    const others = [archive(report('practice', 9, later(round)), 'home-morning'), archive(report('last-round', 9, later(round, -60_000)))];
    expect(round.modelCalls).toBe(22); expect(unrecordedCalls(round, [...kept, ...others], null)).toBe(0);
    const ferry = archive(report('ferry-morning', 7, later(round))), all = [...kept, ...others, ferry];
    expect(unrecordedCalls(round, all, null)).toBe(7); expect(unrecordedCalls(round, all, { runId: 'ferry-afternoon', calls: 5 })).toBe(12);
    // 刚跑完，报告已经存下了：照报告数，不再加一遍。
    expect(unrecordedCalls(round, all, { runId: 'ferry-morning', calls: 6 })).toBe(7); expect(unrecordedCalls(round, all, { runId: afternoon.runId, calls: 6 })).toBe(7);
    expect(roundSummary(round, ANNIVERSARY_SETS, 12)).toBe('正在跑第 2 份（渡口站），已经叫了 34 次模型。');
    expect(unrecordedCalls(progress.at(-1)!, all, { runId: 'x', calls: 5 })).toBe(0); expect(unrecordedCalls(null, all, null)).toBe(0);
  });

  it('交付页自己隔一秒看一次正在跑的那次，数跟着往上走；跑完换成报告里的，不倒回去；评测记录一个字没变', async () => {
    const round = (await evaluated())[0]!, before = JSON.stringify(round), listeners = new Set<() => void>();
    vi.useFakeTimers();
    let calls = 3, state: { activeSession: string | null; run: unknown } = { activeSession: 's1', run: { status: 'running', connection: { runId: 'bridge-morning' } } };
    const getRun = vi.fn(async (runId: string) => ({ report: report(runId, calls, later(round)) })), services = { api: { getRun } };
    const control = { getSnapshot: () => state, subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; } };
    const host = (archives: readonly SessionArchive[]) => ({ now: { round, busy: true, rehearsing: null }, archives, board: {}, demo: false, locked: true, running: false, look() {}, act() {}, services, control }) as unknown as AnniversaryHost;
    const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); }), said = () => screen.getByRole('status').textContent;
    const page = render(<AnniversaryDeliveryPage host={host([])} />); await tick(0); expect(said()).toBe('正在跑第 1 份（桥头站），已经叫了 3 次模型。');
    calls = 6; await tick(1000); expect(said()).toContain('已经叫了 6 次模型');
    // 上午跑完存下了，下午刚要开始：编号还没定，先不问。
    const done = [archive(report('bridge-morning', 7, later(round)))]; state = { activeSession: 's2', run: { status: 'starting', connection: { runId: 'starting-1' } } }; await act(async () => { for (const listener of listeners) listener(); }); page.rerender(<AnniversaryDeliveryPage host={host(done)} />); expect(said()).toContain('已经叫了 7 次模型');
    calls = 2; state = { activeSession: 's2', run: { status: 'running', connection: { runId: 'bridge-afternoon' } } }; await act(async () => { for (const listener of listeners) listener(); }); await tick(0); expect(said()).toContain('已经叫了 9 次模型');
    expect(getRun.mock.calls.map(([runId]) => runId)).not.toContain('starting-1'); expect(JSON.stringify(round)).toBe(before);
    // 离开这一页就不再问；回来先接着上次的数，不闪回去。
    page.unmount(); const asked = getRun.mock.calls.length; await tick(5000); expect(getRun.mock.calls.length).toBe(asked); render(<AnniversaryDeliveryPage host={host(done)} />); expect(said()).toContain('已经叫了 9 次模型');
  });
});

describe('第十一关的页面', () => {
  const closes: (() => Promise<void>)[] = [];
  beforeEach(() => {
    markStorySeen(); localStorage.setItem('agent-learning-story-seen', JSON.stringify(['level-11/opening']));
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
    HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; };
  });
  afterEach(async () => { cleanup(); for (const close of closes.splice(0)) await close(); localStorage.clear(); vi.unstubAllGlobals(); });
  const solution = (round: number): SolutionSpec => integratedReference(subagentsReference(codingReference(memoryReference(skillsReference(contextReference(sessionSolution(5), 5), 3), 4), 5), 5), round);

  /** 打开第十一关，停在第 guide.task 个任务（导入是 1）。返回换板上记录的办法。 */
  async function open({ demo, round, guide, board }: { demo: boolean; round: number; guide: SessionGuideProgress; board?: Partial<BoardState> }) {
    const value = solution(Math.min(round, 1)), page = await sessionPage({ wire: sessionWire({ steps: [] }), levelId: 'integrated', solution: value }), browser = createBrowserWorkspace({ databaseName: crypto.randomUUID() }); closes.push(async () => { await page.close(); await browser.store.close(); });
    const fieldValues = { sessionRound: round, sessionAdvanced: round, sessionBudget: 30, budgetPolicy: SESSION_CURRENT_BUDGET, sessionGuide: guide as unknown as JsonObject };
    const draft = DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: 'integrated', levelId: 'integrated', levelVersion: VERSIONS.level, solution: value, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: new Date().toISOString(), editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, fieldValues, autoHistoryEnabled: false } });
    let state = { practice: [], rehearsals: [], round: null, busy: false, books: {}, setId: 'home', rehearsing: null, judging: [], loaded: true, stage: null, fixed: null, ...board } as BoardState;
    const listeners = new Set<() => void>(), value2 = { getSnapshot: () => state, subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, load: async () => {}, sync: async () => {}, clearFixed() {}, graduationRound: async () => state.round };
    const view = <SessionWorkspace page={{ ...levelElevenPage, anniversary: { ...levelElevenPage.anniversary!, board: () => value2 as never } }} level={integratedDefinition.level} services={{ ...browser, store: page.workspace, sessions: page.backend.sessions, projectTests: null }} initialDraft={draft} controller={page.control} onCompletion={vi.fn()} onNavigation={vi.fn()} preflight={async () => ({ result: { ok: false, diagnostics: [] }, configuration: null })} />;
    render(demo ? <DemoContext.Provider value={demoEntry(true, '/learn/')}>{view}</DemoContext.Provider> : view);
    return { change: (next: Partial<BoardState>) => act(() => { state = { ...state, ...next }; for (const listener of listeners) listener(); }) };
  }
  const rail = () => within(document.querySelector<HTMLElement>('.session-guide')!), dialogs = () => [...document.querySelectorAll('dialog[open]')].map(item => item.textContent);

  it.each([false, true])('点“毕业”（演示：%s）：说完那句台词直接是毕业页，不弹完成页；绿卡留着“学到了”，没有“再看一遍完成页”；到别的页还有“去看毕业页”', async demo => {
    const progress = await evaluated(demo ? 'test' : 'real');
    await open({ demo, round: 4, guide: { task: 5, looked: ['rules', 'history'], finished: false }, board: { round: progress.at(-1)! } });
    await waitFor(() => expect(announce()).toContain('毕业，结束这一关')); const finish = rail().getByRole('button', { name: '毕业' }); await waitFor(() => expect(finish.hasAttribute('disabled')).toBe(false)); fireEvent.click(finish);
    // 台词照旧先说。
    const story = await screen.findByRole('dialog', { name: /第十一关/ }); expect(story.textContent).toContain('周年庆办完了。站长，以后的活您尽管派。'); fireEvent.click(within(story).getByRole('button', { name: '毕业' }));
    expect(await screen.findByRole('heading', { name: demo ? '演示走完了' : '毕业了' })).toBeTruthy(); await waitFor(() => expect(announce()).toContain('任务 4 完成'));
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 300)); }); expect(dialogs()).toEqual([]);
    const card = () => document.querySelector('.guide-finished')!.textContent; expect(card()).toContain('这一关通关了'); expect(card()).toContain('学到了'); expect(rail().queryByRole('button', { name: '再看一遍完成页' })).toBeNull(); expect(rail().queryByRole('button', { name: '去看毕业页' })).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: '题目' })); fireEvent.click(rail().getByRole('button', { name: '去看毕业页' })); expect(screen.getByRole('heading', { name: demo ? '演示走完了' : '毕业了' })).toBeTruthy(); expect(dialogs()).toEqual([]);
  }, 60_000);

  it('演示里任务 2 第 1 步点“帮我做这一步”：真的选上「修周报的」、勾上“没人在旁边”，表里写着拒绝，这一步打勾', async () => {
    await open({ demo: true, round: 2, guide: { task: 3, looked: [], finished: false } });
    await waitFor(() => expect(announce()).toContain('在“帮手”页的“预演”里')); const who = () => screen.getByLabelText<HTMLSelectElement>('预演哪个帮手'), alone = () => screen.getByLabelText<HTMLInputElement>('没人在旁边', { exact: true }), last = () => screen.getByRole('table', { name: '预演结果' }).querySelector('td:last-child')!.textContent;
    expect(who().value).toBe('读书的'); expect(alone().checked).toBe(false);
    // 他自己先选过别的，也照样换成要试的那一件。
    fireEvent.change(screen.getByLabelText('预演哪个文件'), { target: { value: 'src/fees.py' } }); fireEvent.change(screen.getByLabelText('预演哪样工具'), { target: { value: 'delete_file' } });
    const help = () => rail().getByRole('button', { name: '帮我做这一步' }); await waitFor(() => expect(help().hasAttribute('disabled')).toBe(false)); fireEvent.click(help());
    expect([who().value, screen.getByLabelText<HTMLSelectElement>('预演哪样工具').value, screen.getByLabelText<HTMLSelectElement>('预演哪个文件').value, alone().checked]).toEqual(['修周报的', 'edit_file', 'src/report.py', true]);
    expect(last()).toBe('拒绝 · 没人在旁边'); await waitFor(() => expect(announce()).toContain('六件都改对')); expect(last()).toBe('拒绝 · 没人在旁边');
  }, 60_000);

  it('上午、下午跑完还在判：“帮我做这一步”灰着，判完才能点，不会把上午重跑一遍', async () => {
    const board = await open({ demo: true, round: 1, guide: { task: 2, looked: ['opening'], finished: false } });
    const help = () => rail().getByRole('button', { name: '帮我做这一步' }).hasAttribute('disabled'); await waitFor(() => expect(announce()).toContain('开上午的对话')); await waitFor(() => expect(help()).toBe(false));
    board.change({ judging: ['morning-run'] }); expect(help()).toBe(true); board.change({ judging: [] }); expect(help()).toBe(false);
  }, 60_000);
});
