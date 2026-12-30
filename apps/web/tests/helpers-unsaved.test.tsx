// @vitest-environment jsdom
// 第十关“帮手”页：“同时几个”和帮手卡都要点“保存”才算数（第八轮走查第 16 条）。
// 整张页面画出来，照学习者的做法点。改了没保存的：换一张卡、换一页都还在，“帮手”两个字旁边亮一个点；点“开始运行”先不跑，翻回来说一声；
// 刷新、关页面，浏览器先问一句；演示里点“帮我做这一步”，先替他存上，再动手。
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DraftSchema, SESSION_CURRENT_BUDGET, skillSnapshot, VERSIONS } from '@agent-learning/contracts';
import type { Draft, Roster, SolutionSpec } from '@agent-learning/contracts';
import { codingReference } from '../../../packages/levels/src/coding-level';
import { contextReference } from '../../../packages/levels/src/context-management';
import { EXAMPLE_SKILLS } from '../../../packages/levels/src/example-skills';
import { memoryReference } from '../../../packages/levels/src/memory-level';
import { HELPER_EXAMPLES, rosterPlacement, withRosterSettings } from '../../../packages/levels/src/roster-settings';
import { skillsReference } from '../../../packages/levels/src/skills-level';
import { subagentsReference } from '../../../packages/levels/src/subagents-level';
import { DemoContext, demoEntry } from '../src/demo/entry';
import { levelTenPage } from '../src/levels/session/level-10/page';
import { compileSessionDraft, runnableSolution } from '../src/levels/session/presentation';
import { SessionWorkspace } from '../src/levels/session/SessionWorkspace';
import { createBrowserWorkspace } from '../src/WorkspaceApp';
import { sessionMemory, sessionPage, sessionSolution, sessionWire } from '../../../tests/fixtures/level05/page';
import { markStorySeen } from './story-seen';

const closes: (() => Promise<void>)[] = [];
beforeEach(() => {
  markStorySeen(); vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(async () => { cleanup(); localStorage.clear(); for (const close of closes.splice(0)) await close(); vi.unstubAllGlobals(); });

const { reader: READER, fees: FEES, report: REPORT } = HELPER_EXAMPLES;
const passed = (): SolutionSpec => codingReference(memoryReference(skillsReference(contextReference(sessionSolution(5), 5), 3), 4), 5);
/** 打开第十关，停在第几个任务（从 1 数，导入也算）的“帮手”页，方案里的帮手卡先是 roster 这样。 */
async function open(task: number, roster: Roster, demo = false) {
  const { level } = levelTenPage.definition, round = Math.max(1, task - 1), solution = withRosterSettings(subagentsReference(passed(), round), roster);
  const page = await sessionPage({ wire: sessionWire({}), levelId: level.id, solution, skills: async () => skillSnapshot(EXAMPLE_SKILLS.map(item => item.skill)), memory: sessionMemory() });
  const browser = createBrowserWorkspace({ databaseName: crypto.randomUUID() }); closes.push(async () => { await page.close(); await browser.store.close(); }); await page.control.create('年底的活', 'year-end');
  const draft = DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: 'unsaved', levelId: level.id, levelVersion: level.version, solution, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: new Date().toISOString(), editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, autoHistoryEnabled: false, fieldValues: { sessionRound: round, sessionAdvanced: round, sessionBudget: levelTenPage.definition.modelCalls.default, budgetPolicy: SESSION_CURRENT_BUDGET, trials: { alone: { runId: 'before', text: '' } }, sessionGuide: { task, looked: [], finished: false } } } });
  const saved = await page.workspace.saveDraft(draft, 0); if (saved.status !== 'saved') throw Error('draft');
  const preflight = async (current: Draft) => { const result = compileSessionDraft(levelTenPage.definition, current); return { result, configuration: result.ok ? await page.configure(runnableSolution(levelTenPage.definition, current), { budgetPolicy: SESSION_CURRENT_BUDGET }) : null }; };
  const workspace = <SessionWorkspace page={levelTenPage} level={level} services={{ ...browser, store: page.workspace, sessions: page.backend.sessions }} initialDraft={saved.draft} controller={page.control} onCompletion={vi.fn()} onNavigation={vi.fn()} preflight={preflight} />;
  render(demo ? <DemoContext.Provider value={demoEntry(true, '/')}>{workspace}</DemoContext.Provider> : workspace);
  tab('帮手'); await waitFor(() => expect(count().disabled).toBe(false), { timeout: 20_000 });
  /** 存进方案里的那一份。 */
  const stored = async () => rosterPlacement((await (await page.workspace.db).get('drafts', 'unsaved'))!.solution as SolutionSpec).roster;
  return { stored, control: page.control };
}
const tabs = () => screen.getByRole('tablist', { name: '第十关入口' });
const tab = (name: string) => fireEvent.click(within(tabs()).getByRole('tab', { name: new RegExp(`^${name}`) }));
const isOn = (name: string) => within(tabs()).getByRole('tab', { name: new RegExp(`^${name}`) }).getAttribute('aria-selected') === 'true';
const dot = () => within(tabs()).queryByRole('img', { name: '改了还没保存' });
const count = () => screen.getByLabelText<HTMLSelectElement>('同时几个'), badge = () => screen.getByLabelText<HTMLTextAreaElement>('工牌'), name = () => screen.getByLabelText<HTMLInputElement>('名字');
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
const press = (label: string) => act(async () => { fireEvent.click(screen.getByRole('button', { name: label })); });
const card = (label: string) => fireEvent.click(within(screen.getByRole('complementary', { name: '帮手卡' })).getByRole('button', { name: new RegExp(`^${label}`) }));
const UNSAVED = '改了，还没保存。保存了才算数。', BLOCKED = '“帮手”页改了还没保存。先点“保存”，不想要就点“不改了”。';
const step = (text: string) => [...document.querySelectorAll('.guide-steps > li')].find(item => item.textContent!.includes(text))!.getAttribute('data-state');
const help = () => waitFor(() => { const button = screen.getByRole('button', { name: '帮我做这一步' }); expect(button.hasAttribute('disabled')).toBe(false); fireEvent.click(button); }, { timeout: 20_000 });

it('“同时几个”改了不当场存：旁边写着还没保存，点“保存”才进方案、才打勾；点“不改了”就回到存着的', async () => {
  const { stored } = await open(3, { concurrency: 1, helpers: [READER] }); expect(screen.queryByText(UNSAVED)).toBeNull(); expect(screen.queryByRole('button', { name: '不改了' })).toBeNull();
  type(count(), '3'); expect(screen.getByText(UNSAVED)).toBeTruthy(); expect(document.querySelector('.session-status')?.textContent).toContain('帮手设置还没保存'); expect((await stored()).concurrency).toBe(1); expect(step('把“同时几个”改成 3')).toBe('now');
  await press('不改了'); expect(count().value).toBe('1'); expect(screen.queryByText(UNSAVED)).toBeNull(); expect(document.querySelector('.session-status')?.textContent).toContain('方案已保存');
  type(count(), '3'); await press('保存'); await waitFor(async () => expect((await stored()).concurrency).toBe(3)); expect(screen.getByText('存好了。')).toBeTruthy(); expect(screen.queryByText(UNSAVED)).toBeNull(); expect(step('把“同时几个”改成 3')).toBe('done');
}, 60_000);

it('改了没保存，换一张卡、换一页再回来都还在；“帮手”旁边亮一个点；一次“保存”全存下', async () => {
  const { stored } = await open(5, { concurrency: 2, helpers: [READER, FEES, REPORT] });
  type(count(), '3'); type(badge(), '你是读书的。'); card('「修保管费的」'); expect(badge().value).toBe(FEES.badge); type(badge(), '你只管保管费。'); card('「读书的」'); expect(badge().value).toBe('你是读书的。'); expect(dot()).toBeNull();
  tab('接线'); expect(dot()).toBeTruthy(); tab('帮手'); expect([count().value, badge().value]).toEqual(['3', '你是读书的。']); card('「修保管费的」'); expect(badge().value).toBe('你只管保管费。');
  const list = screen.getByRole('complementary', { name: '帮手卡' }); expect(within(list).getAllByText('没保存')).toHaveLength(2);
  await press('保存'); await waitFor(async () => expect(await stored()).toEqual({ concurrency: 3, helpers: [{ ...READER, badge: '你是读书的。' }, { ...FEES, badge: '你只管保管费。' }, REPORT] })); expect(within(list).queryByText('没保存')).toBeNull(); tab('接线'); expect(dot()).toBeNull();
}, 60_000);

it('改了没保存就点“开始运行”：不跑，翻到“帮手”页说一声，改的还在；存好再点，用的是新的', async () => {
  const { stored, control } = await open(3, { concurrency: 1, helpers: [READER] }); type(count(), '3'); type(badge(), '你是读书的。');
  tab('会话'); type(screen.getByRole('textbox', { name: '当前任务文本' }), '替我读三本。'); await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: '开始运行' }).disabled).toBe(false)); await press('开始运行');
  await waitFor(() => expect(isOn('帮手')).toBe(true)); expect(screen.getByText(BLOCKED)).toBeTruthy(); expect(control.getSnapshot().run).toBeFalsy(); expect([count().value, badge().value]).toEqual(['3', '你是读书的。']); expect((await stored()).concurrency).toBe(1);
  await press('保存'); await waitFor(async () => expect((await stored()).concurrency).toBe(3)); tab('会话'); expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: '当前任务文本' }).value).toBe('替我读三本。');
  await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: '开始运行' }).disabled).toBe(false)); await press('开始运行');
  await waitFor(() => expect(control.getSnapshot().configuration?.solution).toBeTruthy(), { timeout: 20_000 }); expect(rosterPlacement(control.getSnapshot().configuration!.solution).roster).toEqual({ concurrency: 3, helpers: [{ ...READER, badge: '你是读书的。' }] });
}, 60_000);

it('改了没保存，刷新、关页面，浏览器先问一句；存好了就不问', async () => {
  await open(3, { concurrency: 1, helpers: [READER] }); const leaving = () => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; };
  expect(leaving()).toBe(false); type(count(), '3'); expect(leaving()).toBe(true); await press('不改了'); expect(leaving()).toBe(false);
}, 60_000);

it('演示里改了没保存，点“帮我做这一步”：先替他存上，再改这一步的', async () => {
  const { stored } = await open(3, { concurrency: 1, helpers: [READER] }, true); type(count(), '2'); type(badge(), '你是读书的。'); await help();
  await waitFor(async () => expect(await stored()).toEqual({ concurrency: 3, helpers: [{ ...READER, badge: '你是读书的。' }] }), { timeout: 20_000 }); expect(count().value).toBe('3'); expect(screen.queryByText(UNSAVED)).toBeNull(); expect(step('把“同时几个”改成 3')).toBe('done');
}, 60_000);

it('演示里新卡写了一半，点“帮我做这一步”：照示例写好一张，写了一半的不留，说一声；后面不会被它挡住', async () => {
  const { stored } = await open(2, { concurrency: 1, helpers: [] }, true); type(name(), '读'); expect(screen.getByText(UNSAVED)).toBeTruthy(); await help();
  await waitFor(async () => expect(await stored()).toEqual({ concurrency: 1, helpers: [READER] }), { timeout: 20_000 }); expect(screen.getByText('照示例写好了。您写了一半的那张没留。')).toBeTruthy(); expect(name().value).toBe(READER.name); expect(screen.queryByText(UNSAVED)).toBeNull();
}, 60_000);
