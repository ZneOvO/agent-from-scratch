// @vitest-environment jsdom
// 第五关收尾：会话页那几条毛病、跑到一半断了怎么说。真的第五关后端，假的模型。细案 session-canvas-spec.md 第四节末尾、附录三。
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DraftSchema, SESSION_CURRENT_BUDGET, VERSIONS } from '@agent-learning/contracts';
import type { Draft, SolutionSpec } from '@agent-learning/contracts';
import { sessionControlLevel, sessionRoundInput, sessionRoundReference } from '../../../packages/levels/src';
import { SessionWorkspace } from '../src/levels/session/SessionWorkspace';
import { levelFivePage } from '../src/levels/session/level-05/page';
import { compileSessionDraft, runnableSolution } from '../src/levels/session/presentation';
import { createBrowserWorkspace } from '../src/WorkspaceApp';
import { HttpApiClient } from '../src/api/client';
import { officialConnection } from '../src/credentials/connection-controller';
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
/** 停在会话页，选中 A。connected：平台会话给一个，模型还没接。 */
async function open(solution: SolutionSpec, round: number, wire: WireOptions = {}, connection?: ReturnType<typeof connectionFixture>) {
  const page = await sessionPage({ wire: sessionWire(wire), solution }), browser = createBrowserWorkspace({ databaseName: crypto.randomUUID(), ...connection ? { api: Object.assign(new HttpApiClient(), connection.api) } : {} }); closes.push(async () => { await page.close(); await browser.store.close(); });
  await page.control.create('B', 'timetable'); await page.control.create('A', 'mailing');
  const keys = ['save', 'load', 'supplement', 'next'];
  const raw = budgetChoice(DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: 'finish', levelId: 'session-control', levelVersion: sessionControlLevel.version, solution, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: new Date().toISOString(), editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, autoHistoryEnabled: false, fieldValues: { sessionRound: round, sessionAdvanced: round, sessionBudget: 6, budgetPolicy: SESSION_CURRENT_BUDGET, canvasV2: JSON.parse(JSON.stringify(levelFourCanvas())), trials: Object.fromEntries(keys.map(key => [key, { skipped: true }])) } } }), page.workspaceId);
  const saved = await page.workspace.saveDraft(raw, 0); if (saved.status !== 'saved') throw Error('draft');
  const preflight = vi.fn(async (current: Draft) => { const result = compileSessionDraft(levelFivePage.definition, current); return { result, configuration: result.ok ? await page.configure(runnableSolution(levelFivePage.definition, current), { budgetPolicy: SESSION_CURRENT_BUDGET }) : null }; });
  render(<SessionWorkspace page={levelFivePage} level={sessionControlLevel} services={{ ...browser, store: page.workspace, sessions: page.backend.sessions }} initialDraft={saved.draft} controller={page.control} onCompletion={vi.fn()} onNavigation={vi.fn()} preflight={preflight} {...connection ? { sessionId: connection.session.sessionId, bridge: connection.bridge } : {}} />);
  fireEvent.click(screen.getByRole('tab', { name: /^会话/ })); await screen.findByLabelText('当前任务文本');
  const run = async () => { await waitFor(() => expect((screen.getByRole('button', { name: '开始运行' }) as HTMLButtonElement).disabled).toBe(false)); await act(async () => { fireEvent.click(screen.getByRole('button', { name: '开始运行' })); }); };
  const box = (name = '当前任务文本') => screen.getByLabelText(name) as HTMLTextAreaElement, write = (text: string, name?: string) => fireEvent.change(box(name), { target: { value: text } });
  return { page, run, box, write, archive: () => page.archive(), ended: (count: number) => waitFor(() => expect(page.archive().reports).toHaveLength(count), { timeout: 8000 }) };
}
const failure = () => document.querySelector('.session-failure')?.textContent ?? null;

describe('会话页', () => {
  it('存着一条没跑的：框里空着、写着一样的字，点“开始运行”都跑它，不出两条；写了别的才另存一条', async () => {
    const { page, run, write, box, archive, ended } = await open(at(2), 2); await act(async () => { await page.control.submit('整理一份笔记'); });
    expect(screen.getByRole('region', { name: '存下的输入' })).toBeTruthy(); expect(document.body.textContent).not.toContain('已发送的输入');
    expect(box().value).toBe(''); expect(screen.getByText('存着一条没跑过的，点“开始运行”就跑它：整理一份笔记')).toBeTruthy(); await run(); await ended(1);
    expect(archive().inputs.map(input => `${input.text} ${input.state}`)).toEqual(['整理一份笔记 consumed']); expect((screen.getByRole('button', { name: '开始运行' }) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => { await page.control.submit('再来一份'); }); write(' 再来一份 '); await run(); await ended(2); expect(archive().inputs).toHaveLength(2); expect(box().value).toBe('');
    await act(async () => { await page.control.submit('先放着'); }); write('换一件事'); await run(); await ended(3); expect(archive().inputs.map(input => `${input.text} ${input.state}`).slice(2)).toEqual(['先放着 paused', '换一件事 consumed']);
  }, 20_000);
  it('示例文字点一次就填进去，光标在框里能接着改；换掉了自己写的，能换回来', async () => {
    const { box, write } = await open(at(2), 2), sample = sessionRoundInput(2, 'mailing').initial, fill = () => fireEvent.click(screen.getByRole('button', { name: '使用示例文字：当前任务' }));
    fill(); expect(box().value).toBe(sample); expect(document.activeElement).toBe(box()); expect(screen.queryByRole('dialog')).toBeNull(); expect(screen.queryByRole('button', { name: '换回我写的' })).toBeNull();
    write('我自己写的'); fill(); expect(box().value).toBe(sample); fireEvent.click(screen.getByRole('button', { name: '换回我写的' })); expect(box().value).toBe('我自己写的'); expect(screen.queryByRole('button', { name: '换回我写的' })).toBeNull();
    fill(); write(`${sample}！`); expect(screen.queryByRole('button', { name: '换回我写的' })).toBeNull();
  });
  it('没接模型：“开始运行”灰着，就在这一页点开设置；关掉还在会话页', async () => {
    const connection = connectionFixture(officialConnection('A'), []); vi.stubGlobal('fetch', connection.transport);
    const { write } = await open(at(2), 2, {}, connection); write('整理一份笔记');
    expect((screen.getByRole('button', { name: '开始运行' }) as HTMLButtonElement).disabled).toBe(true); expect((screen.getByRole('button', { name: '保存输入，先不运行' }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: '先接上模型' })); const dialog = await screen.findByRole('dialog', { name: /^LLM Call/ }); expect(dialog.textContent).toContain('API key');
    fireEvent.click(within(dialog).getByRole('button', { name: '回到会话' })); await waitFor(() => expect(screen.queryByRole('dialog', { name: /^LLM Call/ })).toBeNull()); expect(screen.getByRole('tab', { name: /^会话/ }).getAttribute('aria-selected')).toBe('true');
  });
  it('“自动帮我发送”：第一次见到自己说一遍为什么有它；框是空的就当没勾，不报错；写了才替您发', async () => {
    const hold = gate(), { run, write, archive, ended } = await open(at(4), 4, { steps: [READ, { text: '答一' }, READ, { text: '答二' }], beforeModel: () => hold.wait });
    // 没有排版，气泡靠位置才画得出来，这里只看说明的字和看过没有。
    for (const words of helpText.sessionAutoSend.lines) expect(words.length).toBeGreaterThan(10); fireEvent.focus(screen.getByRole('button', { name: '说明：自动帮我发送' })); expect(screen.getByRole('tooltip').textContent).toBe(helpText.sessionAutoSend.lines.join(''));
    fireEvent.click(screen.getByRole('checkbox', { name: /自动帮我发送/ })); write('练习卷'); await run(); hold.release(); await ended(1); await waitFor(() => expect(document.querySelector('.session-status')!.textContent).toContain('运行完成'));
    expect(archive().inputs.map(input => input.kind)).toEqual(['initial']); expect(document.querySelector('.session-workspace > section.notice')).toBeNull(); expect(document.body.textContent).not.toContain('操作没完成');
    write('练习卷二'); write('只留四道题', '补充文本'); await run(); await ended(2); await waitFor(() => expect(archive().inputs.map(input => `${input.kind} ${input.source}`)).toEqual(['initial manual', 'initial manual', 'supplement teachingPreset']));
  }, 20_000);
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
    await waitFor(() => expect(failure()).toContain(words)); expect(failure()).toContain('到“接线”改好，再运行一次。'); expect(failure()).not.toContain('需要修改'); expect(document.querySelector('.session-status')!.textContent).toContain('运行中断了');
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
