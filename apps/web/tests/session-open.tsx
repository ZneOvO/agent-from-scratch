// 会话页的测试共用：第五关的页面配真的后端、假的模型，停在会话页、选中 A。session-finish、session-page 用。
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, vi } from 'vitest';
import { DraftSchema, SESSION_CURRENT_BUDGET, VERSIONS } from '@agent-learning/contracts';
import type { Draft, SessionSubmissionResponse, SolutionSpec } from '@agent-learning/contracts';
import { sessionControlLevel, sessionRoundReference } from '../../../packages/levels/src';
import { SessionWorkspace } from '../src/levels/session/SessionWorkspace';
import { levelFivePage } from '../src/levels/session/level-05/page';
import { compileSessionDraft, runnableSolution } from '../src/levels/session/presentation';
import { createBrowserWorkspace } from '../src/WorkspaceApp';
import { HttpApiClient } from '../src/api/client';
import { DemoContext, demoEntry } from '../src/demo/entry';
import { levelFourCanvas, passedLevelFour } from '../src/editor/session-canvas/harness/fixture';
import { sessionPage, sessionWire } from '../../../tests/fixtures/level05/page';
import type { WireOptions } from '../../../tests/fixtures/level05/page';
import { COMPONENTS_MET_KEY, INTRODUCED_KINDS } from '../src/levels/guide/component-intros';
import { budgetChoice } from '../src/workspace/output-budget-migration';
import { connectionFixture } from './connection-fixture';
import { markStorySeen } from './story-seen';

const closes: (() => Promise<void>)[] = [];
/** 只测评测结果的展示。与真实第五关相同，快照记下两份作品各自选用的两次运行。 */
export const submittedWorks = (id: string) => ['mailing', 'timetable'].map((topic, i) => ({
  topic, agentSessionId: i ? 'b' : 'a',
  runs: ['exercise', 'self-test'].map(role => ({ role, runId: `${id}-${topic}-${role}` })),
}));
export const READ = { urls: ['https://yizhan.example/cabinet/mailing-rules'] };
beforeEach(() => {
  markStorySeen(); localStorage.setItem(COMPONENTS_MET_KEY, JSON.stringify(INTRODUCED_KINDS));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(async () => { cleanup(); localStorage.clear(); for (const close of closes.splice(0)) await close(); vi.unstubAllGlobals(); });
export const at = (round: 1 | 2 | 3 | 4 | 5) => sessionRoundReference(passedLevelFour(), round);
export interface Extra { /** 在演示里。 */ demo?: true; /** 草稿里另外记着的，例如做到第几个任务。 */ fields?: Record<string, unknown>; /** 手上已经有的评测结果。 */ results?: SessionSubmissionResponse[]; onNext?: () => void }
/** 停在会话页，选中 A。connected：平台会话给一个，模型还没接。 */
export async function open(solution: SolutionSpec, round: number, wire: WireOptions = {}, connection?: ReturnType<typeof connectionFixture>, extra: Extra = {}) {
  const page = await sessionPage({ wire: sessionWire(wire), solution }), browser = createBrowserWorkspace({ databaseName: crypto.randomUUID(), ...connection ? { api: Object.assign(new HttpApiClient(), connection.api) } : {} }); closes.push(async () => { await page.close(); await browser.store.close(); });
  await page.control.create('B', 'timetable'); await page.control.create('A', 'mailing');
  const keys = ['save', 'load', 'supplement', 'next'];
  const raw = budgetChoice(DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: 'finish', levelId: 'session-control', levelVersion: sessionControlLevel.version, solution, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: new Date().toISOString(), editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, autoHistoryEnabled: false, fieldValues: { sessionRound: round, sessionAdvanced: round, sessionBudget: 6, budgetPolicy: SESSION_CURRENT_BUDGET, canvasV2: JSON.parse(JSON.stringify(levelFourCanvas())), trials: Object.fromEntries(keys.map(key => [key, { runId: 'before', text: '' }])), ...extra.fields } } }), page.workspaceId);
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
/** 对话末尾那句“这次没跑完”。 */
export const failure = () => document.querySelector('.chat-stopped')?.textContent ?? null;
