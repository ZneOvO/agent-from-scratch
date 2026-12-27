// @vitest-environment jsdom
// 演示第十一关任务 2：「修周报的」卡上那条“询问”留给他自己改，进任务时不替他换好；自己改走得通；点“帮我做这一步”，真的替他改好。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DraftSchema, SESSION_CURRENT_BUDGET, skillSnapshot, VERSIONS } from '@agent-learning/contracts';
import { codingReference, contextReference, EXAMPLE_SKILLS, integratedReference, memoryReference, skillsReference, subagentsReference } from '../../../packages/levels/src';
import { DemoContext, demoEntry } from '../src/demo/entry';
import { SessionWorkspace } from '../src/levels/session/SessionWorkspace';
import { levelElevenPage } from '../src/levels/session/level-11/page';
import { createBrowserWorkspace } from '../src/WorkspaceApp';
import { sessionMemory, sessionPage, sessionSolution, sessionWire } from '../../../tests/fixtures/level05/page';
import { markStorySeen } from './story-seen';

const closes: (() => Promise<void>)[] = [];
beforeEach(() => {
  markStorySeen(); vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(async () => { cleanup(); localStorage.clear(); for (const close of closes.splice(0)) await close(); vi.unstubAllGlobals(); });

const click = (name: string | RegExp) => waitFor(() => { const button = screen.getByRole<HTMLButtonElement>('button', { name }); expect(button.disabled).toBe(false); fireEvent.click(button); }, { timeout: 20_000 });
const announce = () => document.querySelector('.guide-announce')!.textContent!;
/** 「修周报的」卡上那条规则写的是什么。 */
const effect = async () => { fireEvent.click((await screen.findByRole('complementary', { name: '帮手卡' })).querySelectorAll('li button')[2]!); return screen.getByLabelText<HTMLSelectElement>('帮手卡第 1 条规则的结果'); };
const rows = () => within(screen.getByRole('table', { name: '没人在旁边那组' })).getAllByRole('row').slice(1).map(row => row.dataset.ok);

/** 演示里做完任务 1，自己点“下一个任务”进任务 2，再把“预演”那一步做掉。tryAll：再点一次“一键试”，看六件里哪件不对。 */
async function enter(tryAll = true, demo = true) {
  const solution = integratedReference(subagentsReference(codingReference(memoryReference(skillsReference(contextReference(sessionSolution(5), 5), 3), 4), 5), 5), 1), level = levelElevenPage.definition.level, { story: _story, ...rest } = levelElevenPage;
  const page = await sessionPage({ wire: sessionWire({}), levelId: level.id, solution, skills: async () => skillSnapshot(EXAMPLE_SKILLS.map(item => item.skill)), memory: sessionMemory() });
  const browser = createBrowserWorkspace({ databaseName: crypto.randomUUID() }); closes.push(async () => { await page.close(); await browser.store.close(); });
  const draft = DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: 'unattended', levelId: level.id, levelVersion: level.version, solution, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: new Date().toISOString(), editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, fieldValues: { sessionRound: 1, sessionAdvanced: 1, sessionBudget: 30, budgetPolicy: SESSION_CURRENT_BUDGET, sessionGuide: { task: 2, looked: [], did: true, finished: false } }, autoHistoryEnabled: false } });
  render(<DemoContext.Provider value={demoEntry(demo, '/')}><SessionWorkspace page={rest} level={level} services={{ ...browser, store: page.workspace, sessions: page.backend.sessions, projectTests: null }} sessionId="s" initialDraft={draft} controller={page.control} onCompletion={vi.fn()} onNavigation={vi.fn()} preflight={async (value: { solution: unknown }) => ({ result: { ok: true, diagnostics: [], solution: value.solution }, configuration: null }) as never} /></DemoContext.Provider>);
  await click('下一个任务：没人在旁边'); await waitFor(() => expect(announce()).toContain('预演'));
  expect((await effect()).value).toBe('ask'); if (!demo) return;
  await click('帮我做这一步'); await waitFor(() => expect(announce()).toContain('六件都改对'));
  if (!tryAll) return;
  fireEvent.click(screen.getByRole('button', { name: '一键试' })); expect(rows()).toEqual(['true', 'true', 'true', 'false', 'true', 'true']); expect(announce()).toContain('六件都改对');
}

it('进任务 2 还是“询问”，六件里有一件不对；自己改成“允许”、保存，这一步就打勾', async () => {
  await enter();
  const select = await effect(); await waitFor(() => expect(select.matches(':disabled')).toBe(false), { timeout: 20_000 }); fireEvent.change(select, { target: { value: 'allow' } }); await click('保存');
  // 出错了就先看是哪几条没存上。
  expect(document.querySelector('.helpers-problems')?.textContent ?? '').toBe('');
  await waitFor(() => expect(rows()).toEqual(Array(6).fill('true')), { timeout: 20_000 }); await waitFor(() => expect(announce()).toContain('点“彩排”'), { timeout: 20_000 });
}, 60_000);

it('正式模式不变：进任务 2 也是“询问”，没有“帮我做这一步”；六件要自己点“一键试”才看得到', async () => {
  await enter(false, false); expect(screen.queryByRole('button', { name: '帮我做这一步' })).toBeNull(); expect(screen.queryByRole('table', { name: '没人在旁边那组' })).toBeNull();
  const select = await effect(); await waitFor(() => expect(select.matches(':disabled')).toBe(false), { timeout: 20_000 }); fireEvent.change(select, { target: { value: 'allow' } }); await click('保存');
  expect(screen.queryByRole('table', { name: '没人在旁边那组' })).toBeNull(); fireEvent.click(screen.getByRole('button', { name: '一键试' })); await waitFor(() => expect(rows()).toEqual(Array(6).fill('true')), { timeout: 20_000 }); expect(screen.queryByText(/^刚替您改的/)).toBeNull();
}, 60_000);

it('不想动手，点“帮我做这一步”：真的替他改成“允许”，六件都对，这一步打勾，看得见改了哪条', async () => {
  await enter(false);
  // 逛到别的页去了也一样，一下就改好：翻回帮手页，那组摆开着，写着改了哪条。
  fireEvent.click(screen.getByRole('tab', { name: '权限' })); await click('帮我做这一步'); await waitFor(() => expect(screen.getByRole('tab', { name: '帮手' }).getAttribute('aria-selected')).toBe('true'));
  await waitFor(() => expect(screen.getByText(/^刚替您改的/).textContent).toBe('刚替您改的：「修周报的」卡上，“改 · src/report.py → 询问”改成了“改 · src/report.py → 允许”。'), { timeout: 20_000 });
  await waitFor(() => expect(rows()).toEqual(Array(6).fill('true')), { timeout: 20_000 }); await waitFor(() => expect(announce()).toContain('点“彩排”'), { timeout: 20_000 });
  expect((await effect()).value).toBe('allow');
  // 离开再回来，那组收起来，要看再点“一键试”。
  fireEvent.click(screen.getByRole('tab', { name: '权限' })); fireEvent.click(screen.getByRole('tab', { name: '帮手' })); expect(screen.queryByRole('table', { name: '没人在旁边那组' })).toBeNull(); expect(screen.queryByText(/^刚替您改的/)).toBeNull();
}, 60_000);
