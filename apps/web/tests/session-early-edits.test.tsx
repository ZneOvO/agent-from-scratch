// @vitest-environment jsdom
// 会话关刚打开的一两秒，页面自己在调一次回复上限。这时候拿的卡、接的线都要留下：画布和引导当场照着走，调完了一起存进方案，新的上限也在。
// 真的页面、真的后端和存储，存草稿的那一下由测试扣着。慢慢接的在 session-wiring-page.test.tsx。
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DraftSchema, SESSION_CURRENT_BUDGET, SESSION_LEGACY_BUDGET, VERSIONS } from '@agent-learning/contracts';
import type { CanvasModule, Draft, JsonObject, SolutionSpec } from '@agent-learning/contracts';
import { contextReference, getSessionLevel, sessionRoundReference } from '../../../packages/levels/src';
import { SessionWorkspace } from '../src/levels/session/SessionWorkspace';
import { levelFivePage } from '../src/levels/session/level-05/page';
import { levelSixPage } from '../src/levels/session/level-06/page';
import { COMPONENTS_MET_KEY, INTRODUCED_KINDS } from '../src/levels/guide/component-intros';
import { createBrowserWorkspace } from '../src/WorkspaceApp';
import { levelFourCanvas, passedLevelFour } from '../src/editor/session-canvas/harness/fixture';
import { sessionPage, sessionWire } from '../../../tests/fixtures/level05/page';
import { markStorySeen } from './story-seen';

const closes: (() => Promise<void>)[] = [], LIMIT = 32768;
beforeEach(() => {
  markStorySeen(); localStorage.setItem(COMPONENTS_MET_KEY, JSON.stringify(INTRODUCED_KINDS));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(async () => { cleanup(); localStorage.clear(); for (const close of closes.splice(0)) await close(); vi.unstubAllGlobals(); });

const skipped = (...keys: string[]) => ({ trials: Object.fromEntries(keys.map(key => [key, { skipped: true }])) });
const old = (solution: SolutionSpec) => { const copy = structuredClone(solution); for (const node of copy.agents[0]!.flow.nodes) if (node.kind === 'llm.call') node.config.maxOutputTokens = 4096; return copy; };
/** 打开一份上限还是旧的草稿，停在“接线”页，调上限的那一次存扣着不放。 */
async function open(shown: typeof levelFivePage | typeof levelSixPage, solution: SolutionSpec, fields: JsonObject) {
  const levelId = shown.definition.level.id, { level } = getSessionLevel(levelId)!, before = old(solution), page = await sessionPage({ wire: sessionWire(), levelId, solution: before });
  if (shown === levelFivePage) { await page.control.create('B', 'timetable'); await page.control.create('A', 'mailing'); } else await page.control.create('暴雨夜', 'rain-night');
  const browser = createBrowserWorkspace({ databaseName: crypto.randomUUID() }); closes.push(async () => { await page.close(); await browser.store.close(); });
  const saved = await page.workspace.saveDraft(DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: 'early', levelId, levelVersion: level.version, solution: before, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: new Date().toISOString(), editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, autoHistoryEnabled: false, fieldValues: { budgetPolicy: SESSION_LEGACY_BUDGET, canvasV2: JSON.parse(JSON.stringify(levelFourCanvas())), ...fields } } }), 0); if (saved.status !== 'saved') throw Error('draft');
  // 扣着的几次存。answers 里有的，照它答，不真的存。
  const held: (() => void)[] = [], answers: 'failed'[] = [], save = page.workspace.saveDraft.bind(page.workspace); let holding = true;
  vi.spyOn(page.workspace, 'saveDraft').mockImplementation(async (draft, revision) => { if (holding) await new Promise<void>(resolve => { held.push(resolve); }); return answers.shift() ? { status: 'failed', diagnostics: [] } : save(draft, revision); });
  const element = (active: boolean) => <SessionWorkspace active={active} page={shown} level={level} services={{ ...browser, store: page.workspace, sessions: page.backend.sessions }} initialDraft={saved.draft} controller={page.control} onCompletion={vi.fn()} onNavigation={vi.fn()} preflight={async () => ({ result: { ok: false, diagnostics: [] }, configuration: null })} />, view = render(element(true));
  fireEvent.click(screen.getByRole('tab', { name: /^接线/ })); await waitFor(() => expect(document.querySelector('.session-wiring .canvas-node')).toBeTruthy()); await waitFor(() => expect(held).toHaveLength(1));
  const read = async () => (await (await page.workspace.db).get('drafts', 'early'))!, press = (name: string) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
  const ids = () => [...document.querySelectorAll<HTMLElement>('.canvas-node[data-node-id]')].map(node => node.dataset.nodeId!);
  const add = async (kind: string) => { const had = ids(); await act(async () => { fireEvent.click(document.querySelector(`[data-add="${kind}"]`)!); }); return ids().find(id => !had.includes(id))!; };
  const connect = async (from: string, to: string) => { const [a, out] = from.split('.'), [b, into] = to.split('.'); await act(async () => { fireEvent.click(screen.getByLabelText(`${a} 输出 ${out}`)); }); await act(async () => { fireEvent.click(screen.getByLabelText(`${b} 输入 ${into}`)); }); };
  return {
    read, press, ids, add, connect, flushers: browser.flushers!,
    /** 换到别的关：这一关还在，只是不在眼前。 */
    leave: () => act(async () => { view.rerender(element(false)); }),
    remove: (id: string) => act(async () => { fireEvent.click(document.querySelector(`[data-node-id="${id}"] .canvas-node-delete`)!); }),
    /** 接着的几次存，不成。 */
    refuse: (times: number) => { answers.push(...Array.from({ length: times }, () => 'failed' as const)); },
    release: async () => { holding = false; await act(async () => { for (const go of held.splice(0)) go(); await new Promise(resolve => setTimeout(resolve, 50)); }); },
    /** 引导里做完了几步。 */
    done: () => [...document.querySelectorAll('.guide-steps > li[data-state=done]')].map(item => item.querySelector('strong')!.textContent),
  };
}
const flowOf = (draft: Draft) => draft.solution.agents[0]!.flow, limits = (draft: Draft) => flowOf(draft).nodes.filter(node => node.kind === 'llm.call').map(node => node.config.maxOutputTokens);
const wired = (draft: Draft, id: string) => ({ from: flowOf(draft).edges.filter(edge => edge.to === id).map(edge => edge.from), to: flowOf(draft).edges.filter(edge => edge.from === id).map(edge => edge.to), inputs: Object.keys(flowOf(draft).nodes.find(node => node.id === id)?.inputs ?? {}).sort() });
const taskTwo = () => open(levelFivePage, sessionRoundReference(passedLevelFour(), 1), { sessionRound: 2, sessionBudget: 6, sessionAdvanced: 2, ...skipped('save') });
/** 任务 2 第一处：拿一张“保存会话”，里外四根线接好。 */
async function firstSave({ add, connect }: Pick<Awaited<ReturnType<typeof open>>, 'add' | 'connect'>) {
  const mine = await add('session.save'); expect(mine).toBeTruthy();
  await connect('got.next', `${mine}.enter`); await connect('call.response', `${mine}.response`); await connect('tool.results', `${mine}.results`); await connect(`${mine}.next`, 'history.repeat'); return mine;
}
const FIRST = '资料取回来，先记一笔，再转下一圈', whole = { from: ['got'], to: ['history/update'], inputs: ['response', 'results'] };

it('上限还没调完就拿卡、接线：画布、引导当场照着走；调完了，方案里有卡有线，也有新的上限；撤销退得回去', async () => {
  const page = await taskTwo(), before = await page.read(), mine = await firstSave(page);
  expect(page.ids()).toContain(mine); expect(page.done()).toContain(FIRST); expect(await page.read()).toEqual(before);
  await page.release(); await waitFor(async () => expect(wired(await page.read(), mine)).toEqual(whole));
  const saved = await page.read(); expect(limits(saved)).toEqual([LIMIT]); expect(saved.editorState.fieldValues.budgetPolicy).toBe(SESSION_CURRENT_BUDGET); expect(saved.outputBudgetMigration?.state).toBe('upgraded');
  expect(Object.keys((saved.editorState.fieldValues.sessionCanvas as { positions: object }).positions)).toContain(mine); expect(page.ids()).toContain(mine); expect(page.done()).toContain(FIRST); expect(screen.queryByRole('alert')).toBeNull();
  for (let times = 0; times < 5; times++) await page.press('撤销'); await waitFor(async () => expect(flowOf(await page.read()).nodes.some(node => node.id === mine)).toBe(false)); expect(limits(await page.read())).toEqual([LIMIT]);
}, 30_000);

it('连着改几样，先后不乱：拿一张、接好、删掉，再拿一张接好，只留后面这张；调完了接着改，也接得上', async () => {
  const page = await taskTwo(), gone = await firstSave(page); await page.remove(gone); expect(page.ids()).not.toContain(gone); expect(page.done()).not.toContain(FIRST);
  await page.connect('got.next', 'history.repeat'); const mine = await firstSave(page);
  await page.release(); await waitFor(async () => expect(wired(await page.read(), mine)).toEqual(whole)); expect(flowOf(await page.read()).nodes.filter(node => node.kind === 'session.save').map(node => node.id)).toEqual([mine]); expect(limits(await page.read())).toEqual([LIMIT]);
  const second = await page.add('session.save'); await page.connect('predicate.false', `${second}.enter`); await page.connect('call.response', `${second}.response`); await page.connect(`${second}.next`, 'output.enter');
  await waitFor(async () => expect(wired(await page.read(), second)).toEqual({ from: ['predicate'], to: ['output'], inputs: ['response'] })); expect(wired(await page.read(), mine)).toEqual(whole); expect(page.done()).toHaveLength(3);
}, 30_000);

it('这时候新拿一张 LLM Call、双击“划分历史”改设置：都留得下，新拿的和主流程那张一样是新的上限', async () => {
  const solution = contextReference(sessionRoundReference(passedLevelFour(), 5), 3), flow = solution.agents[0]!.flow, writer = flow.nodes.filter(node => node.kind === 'llm.call').find(node => node.id !== 'call')!;
  flow.nodes = flow.nodes.filter(node => node !== writer).map(node => ({ ...node, inputs: Object.fromEntries(Object.entries(node.inputs).filter(([, ref]) => !(ref.kind === 'output' && ref.nodeId === writer.id))) })); flow.edges = flow.edges.filter(edge => edge.from !== writer.id && edge.to !== writer.id);
  const page = await open(levelSixPage, solution, { sessionRound: 3, sessionAdvanced: 3, sessionBudget: 20, ...skipped('full') }), split = flow.nodes.find(node => node.kind === 'context.split')!;
  await page.add('llm.call'); fireEvent.doubleClick(document.querySelector(`.react-flow__node[data-id="${split.id}"]`)!); fireEvent.change(await screen.findByRole('textbox', { name: '压缩要求' }), { target: { value: '只留时间和地点。' } }); await page.press('关闭');
  await page.release(); await waitFor(async () => expect(limits(await page.read())).toEqual([LIMIT, LIMIT])); expect(flowOf(await page.read()).nodes.find(node => node.id === split.id)!.config.instructions).toBe('只留时间和地点。');
}, 30_000);

it('上限没调成：接的线照样存下；点了重试，上限换上，线还在', async () => {
  const page = await taskTwo(); page.refuse(1); const mine = await firstSave(page); await page.release();
  await screen.findByText('回复上限的调整没保存上，原来的设置没变。请重试。'); await waitFor(async () => expect(wired(await page.read(), mine)).toEqual(whole)); expect(limits(await page.read())).toEqual([4096]); expect(page.done()).toContain(FIRST);
  await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: '重试调整回复上限' }).disabled).toBe(false)); await page.press('重试调整回复上限');
  await waitFor(async () => expect(limits(await page.read())).toEqual([LIMIT])); expect(wired(await page.read(), mine)).toEqual(whole); expect(page.done()).toContain(FIRST); expect(screen.queryByRole('alert')).toBeNull();
}, 30_000);

it('上限没调成，线也没存上：线还在画布上，说没保存上；两个都重试，都在', async () => {
  const page = await taskTwo(); page.refuse(2); const mine = await firstSave(page); await page.release();
  await screen.findByText('方案没保存上。', { selector: '[role=alert]' }); expect(page.ids()).toContain(mine); expect(page.done()).toContain(FIRST); expect(flowOf(await page.read()).nodes.some(node => node.id === mine)).toBe(false);
  await page.press('重试保存'); await waitFor(async () => expect(wired(await page.read(), mine)).toEqual(whole)); await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: '重试调整回复上限' }).disabled).toBe(false));
  await page.press('重试调整回复上限'); await waitFor(async () => expect(limits(await page.read())).toEqual([LIMIT])); expect(wired(await page.read(), mine)).toEqual(whole);
}, 30_000);

it('页面要走，先等手上的都存完：上限还没调完时接的线，也等', async () => {
  const page = await taskTwo(), mine = await firstSave(page); let left = false; const leaving = Promise.all([...page.flushers].map(flush => flush())).then(() => { left = true; });
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); }); expect(left).toBe(false);
  await page.release(); await act(async () => { await leaving; }); expect(wired(await page.read(), mine)).toEqual(whole);
}, 30_000);

it('刚接完就换到别的关，上限还没调完：线照样存下', async () => {
  const page = await taskTwo(), mine = await firstSave(page); await page.leave(); await page.release(); await waitFor(async () => expect(wired(await page.read(), mine)).toEqual(whole));
}, 30_000);

it('这时候收成模块：调完了，收着的也存下', async () => {
  const page = await open(levelFivePage, sessionRoundReference(passedLevelFour(), 5), { sessionRound: 5, sessionBudget: 6, sessionAdvanced: 5, ...skipped('queue') });
  const answer = ['session-save-answer', 'session-read-answer', 'round-append-answer', 'session-next'];
  fireEvent.keyDown(document, { key: 'Shift', code: 'ShiftLeft', shiftKey: true }); for (const id of answer) fireEvent.click(document.querySelector(`.canvas-node[data-node-id="${id}"]`)!, { shiftKey: true }); fireEvent.keyUp(document, { key: 'Shift', code: 'ShiftLeft' });
  await act(async () => { fireEvent.click(document.querySelector('.canvas-module-collect')!); }); expect(document.querySelector('.canvas-notice')!.textContent).toContain('已收成“答复处理”'); await page.release();
  await waitFor(async () => expect(((await page.read()).editorState.fieldValues.sessionCanvas as { groups?: CanvasModule[] } | undefined)?.groups?.map(group => group.name)).toContain('答复处理')); expect(limits(await page.read())).toEqual([LIMIT]);
}, 30_000);
