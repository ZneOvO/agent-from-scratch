// @vitest-environment jsdom
// 第六关任务 3“试两种设置”：改过的、试过的关掉窗口都还在；设置 1 改了再试还是它；撤销了才清。真的页面和后端，假的模型。
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DraftSchema, SESSION_CURRENT_BUDGET, VERSIONS } from '@agent-learning/contracts';
import type { Draft } from '@agent-learning/contracts';
import { contextReference, getSessionLevel, sessionRoundReference } from '../../../packages/levels/src';
import { CONTEXT_MODEL_CALLS, nextRainInput } from '../../../packages/levels/src/context-management';
import { RAIN_NIGHT_PIECES } from '../../../packages/levels/src/rain-night';
import { SessionWorkspace } from '../src/levels/session/SessionWorkspace';
import { levelSixPage } from '../src/levels/session/level-06/page';
import { compileSessionDraft, runnableSolution } from '../src/levels/session/presentation';
import { createBrowserWorkspace } from '../src/WorkspaceApp';
import { DemoContext, demoEntry } from '../src/demo/entry';
import { levelFourCanvas, passedLevelFour } from '../src/editor/session-canvas/harness/fixture';
import { sessionPage, sessionWire } from '../../../tests/fixtures/level05/page';
import { COMPONENTS_MET_KEY, INTRODUCED_KINDS } from '../src/levels/guide/component-intros';
import { budgetChoice } from '../src/workspace/output-budget-migration';
import { markStorySeen } from './story-seen';

const closes: (() => Promise<void>)[] = [], levelId = 'context-management';
beforeEach(() => {
  markStorySeen(); for (const key of ['agent-learning-story-seen', 'agent-learning-demo-story-seen']) localStorage.setItem(key, JSON.stringify(['level-06/opening', 'level-06/closing'])); localStorage.setItem(COMPONENTS_MET_KEY, JSON.stringify(INTRODUCED_KINDS));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(async () => { cleanup(); localStorage.clear(); for (const close of closes.splice(0)) await close(); vi.unstubAllGlobals(); });

/** 停在任务 3：任务 2 压缩过一次。后面写的几份摘要依次是 summaries。 */
async function open(summaries: readonly string[], demo = false) {
  const level = getSessionLevel(levelId)!.level, solution = contextReference(sessionRoundReference(passedLevelFour(), 5), 3), usage = { input: 3000, output: 300 };
  const page = await sessionPage({ levelId, solution, wire: sessionWire({ steps: [{ urls: [RAIN_NIGHT_PIECES[0]!.url], usage }, { text: '第一份整理', usage }, { text: '长长的提纲。'.repeat(400), usage }, { text: '又一份长长的提纲。'.repeat(300), usage }, ...['任务 2 的摘要', '接着干的回答'.repeat(300), ...summaries].map(text => ({ text, usage }))] }) }), browser = createBrowserWorkspace({ databaseName: crypto.randomUUID() }); closes.push(async () => { await page.close(); await browser.store.close(); });
  await page.control.create('暴雨夜', 'rain-night'); const configuration = await page.configure(solution, { maxModelCalls: CONTEXT_MODEL_CALLS.default }); for (let count = 0; count < 3; count++) await page.runTask(configuration, nextRainInput(1, page.archive())); await page.control.compact(configuration); await page.settle(); await page.runTask(configuration, '接着写'); expect(page.archive().context!.applied).toHaveLength(1);
  const raw = budgetChoice(DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: 'trials', levelId, levelVersion: level.version, solution, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: new Date().toISOString(), editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, autoHistoryEnabled: false, fieldValues: { sessionRound: 3, sessionAdvanced: 3, sessionBudget: 20, budgetPolicy: SESSION_CURRENT_BUDGET, canvasV2: JSON.parse(JSON.stringify(levelFourCanvas())), trials: { full: { runId: 'before', text: '' } }, sessionGuide: { task: 3, looked: [], finished: false } } } }), `w/${levelId}/trials`);
  const saved = await page.workspace.saveDraft(raw, 0); if (saved.status !== 'saved') throw Error('draft');
  const preflight = vi.fn(async (current: Draft) => { const result = compileSessionDraft(levelSixPage.definition, current); return { result, configuration: result.ok ? await page.configure(runnableSolution(levelSixPage.definition, current), { budgetPolicy: SESSION_CURRENT_BUDGET }) : null }; });
  render(<DemoContext.Provider value={demo ? demoEntry(true, '/') : undefined}><SessionWorkspace page={levelSixPage} level={level} services={{ ...browser, store: page.workspace, sessions: page.backend.sessions }} initialDraft={saved.draft} controller={page.control} onCompletion={vi.fn()} onNavigation={vi.fn()} preflight={preflight} /></DemoContext.Provider>);
  const press = async (button: () => HTMLElement) => { await waitFor(() => expect((button() as HTMLButtonElement).disabled).toBe(false)); await act(async () => { fireEvent.click(button()); }); };
  const dialog = () => screen.getByRole('dialog', { name: '试两种设置' }), column = (name: string) => within(within(dialog()).getByRole('region', { name: new RegExp(`^${name}`) }));
  const tried = async (count: number) => { await waitFor(() => expect(page.archive().context!.compactions.filter(record => record.trigger === 'trial')).toHaveLength(count), { timeout: 8000 }); };
  /** 引导里每一步打勾没有。 */
  const steps = () => [...document.querySelectorAll('.guide-steps > li')].map(item => item.getAttribute('data-state'));
  return { page, press, dialog, column, tried, steps, side: (name: string) => press(() => screen.getByRole('button', { name })), close: () => fireEvent.click(within(dialog()).getByRole('button', { name: '关闭' })), help: () => press(() => screen.getByRole('button', { name: '帮我做这一步' })), closed: () => expect(screen.queryByRole('dialog', { name: '试两种设置' })).toBeNull() };
}

it('没撤销就试设置 1，“撤销”不打勾；撤销以后重新试：改过的设置 1 再试还是它，关掉窗口再打开，设置和结果都在', async () => {
  const { side, column, press, tried, steps, close, closed, page } = await open(['压过再压的', '一的第一份', '一改过的一份', '二的一份']);
  await waitFor(() => expect(steps()).toEqual(['now', 'later', 'later', 'later', 'later']));
  await side('试两种设置'); await press(() => column('设置 1').getByRole('button', { name: '试一次' })); await tried(1); await waitFor(() => expect(steps()[1]).toBe('done')); expect(steps()[0]).toBe('now'); close();
  // 撤销了：刚才那份压的不是同一段，不算了。
  await side('撤销'); await waitFor(() => expect(steps()).toEqual(['done', 'now', 'later', 'later', 'later']));
  await side('试两种设置'); expect(column('设置 1').queryByRole('button', { name: '用这份' })).toBeNull(); await press(() => column('设置 1').getByRole('button', { name: '试一次' })); await tried(2); await waitFor(() => expect(steps().slice(0, 3)).toEqual(['done', 'done', 'now']));
  // 设置 1 改一改再试：还是它，“再把设置 2 试一次”不打勾。
  fireEvent.change(column('设置 1').getByRole('textbox'), { target: { value: '只留时间和地点。' } }); expect(column('设置 1').queryByRole('button', { name: '用这份' })).toBeNull();
  await press(() => column('设置 1').getByRole('button', { name: '试一次' })); await tried(3); await waitFor(() => expect(column('设置 1').getByText('一改过的一份')).toBeTruthy()); expect(steps().slice(0, 3)).toEqual(['done', 'done', 'now']);
  // 关掉再打开：改过的字、试出来的那份都在；设置 2 改了还没试的也在。
  fireEvent.click(column('设置 2').getByRole('checkbox')); close(); await side('试两种设置');
  expect((column('设置 1').getByRole('textbox') as HTMLTextAreaElement).value).toBe('只留时间和地点。'); expect(column('设置 1').getByText('一改过的一份')).toBeTruthy(); expect((column('设置 2').getByRole('checkbox') as HTMLInputElement).checked).toBe(false);
  await press(() => column('设置 2').getByRole('button', { name: '试一次' })); await tried(4); await waitFor(() => expect(steps().slice(0, 3)).toEqual(['done', 'done', 'done'])); expect(column('设置 2').getByText('二的一份')).toBeTruthy();
  // 选定设置 1，再撤销：两栏都回到原来写好的，也没有结果。
  // 用了一份，窗口自己关；再打开，写着正在用哪份。
  await press(() => column('设置 1').getByRole('button', { name: '用这份' })); await waitFor(() => expect(page.archive().context!.applied).toHaveLength(1)); await waitFor(closed); await side('试两种设置'); expect(column('设置 1').getByRole('button', { name: '正在用这份' })).toBeTruthy(); close(); await side('撤销'); await waitFor(() => expect(page.archive().context!.applied).toHaveLength(0)); await side('试两种设置');
  expect((column('设置 1').getByRole('textbox') as HTMLTextAreaElement).value).toBe('用一句话概括上面的对话。'); expect((column('设置 2').getByRole('checkbox') as HTMLInputElement).checked).toBe(true); expect(screen.queryByRole('button', { name: '用这份' })).toBeNull();
}, 60_000);

it('“压缩还没接好”那条报错，接好以后自己收掉，不用再点一次压缩', async () => {
  const { page } = await open([]), without = contextReference(sessionRoundReference(passedLevelFour(), 5), 1); await screen.findByRole('button', { name: '压缩' });
  await act(async () => { await page.control.compact(await page.configure(without, { maxModelCalls: CONTEXT_MODEL_CALLS.default })).catch(() => undefined); }); await waitFor(() => expect(page.control.getSnapshot().errorFeedback?.code).toBe('SESSION_COMPACTION_UNWIRED'));
  expect(screen.queryByRole('alert', { name: '会话操作反馈' })).toBeNull(); expect((screen.getByRole('button', { name: '压缩' }) as HTMLButtonElement).disabled).toBe(false);
}, 60_000);

it('演示里一路替做：两种各试一次、比一比，窗口都开着给他看；用了一份，窗口自己关，完成页接着出来', async () => {
  const { help, column, tried, steps, close, closed } = await open(['一的一份', '二的一份'], true);
  await waitFor(() => expect(steps()[0]).toBe('now')); await help(); await waitFor(() => expect(steps()[1]).toBe('now')); closed();
  await help(); await tried(1); await waitFor(() => expect(column('设置 1').getByText('一的一份')).toBeTruthy()); await waitFor(() => expect(steps()[2]).toBe('now')); close();
  await help(); await tried(2); await waitFor(() => expect(column('设置 2').getByText('二的一份')).toBeTruthy()); expect(column('设置 1').getByText('一的一份')).toBeTruthy(); await waitFor(() => expect(steps()[3]).toBe('now')); close();
  // “比一比”：第一下打开给他看，还不打勾；关上以后，第二下才替他点“看完了”。
  await help(); expect(column('设置 1').getAllByRole('listitem').length).toBeGreaterThan(5); expect(steps()[3]).toBe('now'); close(); await help(); closed(); await waitFor(() => expect(steps()[4]).toBe('now'));
  await help(); await waitFor(() => expect(steps()).toEqual(['done', 'done', 'done', 'done', 'done'])); await waitFor(() => expect(document.querySelector('.task-done-dialog')).toBeTruthy()); closed();
}, 60_000);

it('右边的上下文翻到了以前的一次：一开跑，就回到最新的', async () => {
  const { side, press, page } = await open(['这次的回答']), position = () => screen.getByRole('region', { name: '上下文' }).querySelector('.context-position')!.textContent, before = page.archive().reports.length;
  expect(position()).toContain('现在'); await side('上一次'); await side('上一次'); expect(position()).toMatch(/^第 \d 次运行/);
  fireEvent.change(screen.getByLabelText('当前任务文本'), { target: { value: '再说一遍' } }); await press(() => screen.getAllByRole('button', { name: '开始运行' }).at(-1)!); await waitFor(() => expect(page.archive().reports).toHaveLength(before + 1), { timeout: 8000 });
  await waitFor(() => expect(position()).toContain('现在'));
}, 60_000);
