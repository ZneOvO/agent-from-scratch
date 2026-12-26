// @vitest-environment jsdom
// 会话关双击一张卡改设置：关掉就存，再打开还是改过的，下一次运行用的也是它。真的第六关页面、后端和存储。
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DraftSchema, SESSION_CURRENT_BUDGET, VERSIONS } from '@agent-learning/contracts';
import type { Draft } from '@agent-learning/contracts';
import { contextReference, getSessionLevel, sessionRoundReference } from '../../../packages/levels/src';
import { SessionWorkspace } from '../src/levels/session/SessionWorkspace';
import { levelSixPage } from '../src/levels/session/level-06/page';
import { COMPONENTS_MET_KEY, INTRODUCED_KINDS } from '../src/levels/guide/component-intros';
import { createBrowserWorkspace } from '../src/WorkspaceApp';
import { levelFourCanvas, passedLevelFour } from '../src/editor/session-canvas/harness/fixture';
import { sessionPage, sessionWire } from '../../../tests/fixtures/level05/page';
import { budgetChoice } from '../src/workspace/output-budget-migration';
import { markStorySeen } from './story-seen';

const closes: (() => Promise<void>)[] = [], levelId = 'context-management';
beforeEach(() => {
  markStorySeen(); localStorage.setItem(COMPONENTS_MET_KEY, JSON.stringify(INTRODUCED_KINDS));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(async () => { cleanup(); localStorage.clear(); for (const close of closes.splice(0)) await close(); vi.unstubAllGlobals(); });

/** 停在任务 4 的“接线”页，线都接好了。running 是正在跑。 */
async function open({ running = false } = {}) {
  const { level } = getSessionLevel(levelId)!, solution = contextReference(sessionRoundReference(passedLevelFour(), 5), 5), page = await sessionPage({ levelId, solution, wire: sessionWire() }); await page.control.create('暴雨夜', 'rain-night');
  const browser = createBrowserWorkspace({ databaseName: crypto.randomUUID() }); closes.push(async () => { await page.close(); await browser.store.close(); });
  const saved = await page.workspace.saveDraft(budgetChoice(DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: 'settings', levelId, levelVersion: level.version, solution, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: new Date().toISOString(), editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, autoHistoryEnabled: false, fieldValues: { sessionRound: 4, sessionAdvanced: 4, sessionBudget: 20, budgetPolicy: SESSION_CURRENT_BUDGET, canvasV2: JSON.parse(JSON.stringify(levelFourCanvas())), trials: { full: { skipped: true } }, sessionGuide: { task: 4, looked: [], skipped: [], finished: false } } } }), `w/${levelId}/settings`), 0); if (saved.status !== 'saved') throw Error('draft');
  if (running) { const snapshot = page.control.getSnapshot.bind(page.control), given = new WeakMap<object, ReturnType<typeof snapshot>>(); vi.spyOn(page.control, 'getSnapshot').mockImplementation(() => { const now = snapshot(); if (!given.has(now)) given.set(now, { ...now, canEdit: false }); return given.get(now)!; }); }
  const writes = vi.spyOn(page.workspace, 'saveDraft'), checked: Draft[] = [];
  render(<SessionWorkspace page={levelSixPage} level={level} services={{ ...browser, store: page.workspace, sessions: page.backend.sessions }} initialDraft={saved.draft} controller={page.control} onCompletion={vi.fn()} onNavigation={vi.fn()} preflight={async draft => { checked.push(draft); return { result: { ok: false, diagnostics: [] }, configuration: null }; }} />);
  fireEvent.click(screen.getByRole('tab', { name: /^接线/ })); await waitFor(() => expect(document.querySelector('.session-wiring .canvas-node')).toBeTruthy());
  const idOf = (kind: string) => solution.agents[0]!.flow.nodes.find(node => node.kind === kind)!.id;
  return {
    solution, writes, checked, read: async () => (await (await page.workspace.db).get('drafts', 'settings'))!,
    /** 双击这张卡，拿到它的窗口。 */
    card: async (kind: string, name: string) => { fireEvent.doubleClick(document.querySelector(`.react-flow__node[data-id="${idOf(kind)}"]`)!); return within(await screen.findByRole('dialog', { name })); },
    /** 把方案里这一种卡的设置换成 config，别的一样不动。 */
    changed: (kind: string, config: object) => { const next = structuredClone(solution), node = next.agents[0]!.flow.nodes.find(item => item.kind === kind)!; node.config = { ...node.config, ...config }; return next; },
  };
}
type Card = Awaited<ReturnType<Awaited<ReturnType<typeof open>>['card']>>;
const close = (card: Card) => act(async () => { fireEvent.click(card.getByRole('button', { name: '关闭' })); }), threshold = (card: Card) => card.getByRole<HTMLSelectElement>('combobox', { name: '阈值：用到多少就压缩' });

it('双击“检查用量”把阈值调低，关掉就存：别的一样没动，再打开还是调低的，点“开始运行”查的也是它', async () => {
  const page = await open(), card = await page.card('context.check', '检查用量'); expect(threshold(card).value).toBe('80'); fireEvent.change(threshold(card), { target: { value: '60' } }); await close(card);
  await waitFor(async () => expect((await page.read()).solution).toEqual(page.changed('context.check', { thresholdPercent: 60 }))); expect(threshold(await page.card('context.check', '检查用量')).value).toBe('60'); await close(within(screen.getByRole('dialog', { name: '检查用量' })));
  fireEvent.click(screen.getByRole('tab', { name: '会话' })); fireEvent.change(await screen.findByLabelText('当前任务文本'), { target: { value: '接着读' } }); await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: '开始运行' }).disabled).toBe(false));
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: '开始运行' })); }); await waitFor(() => expect(page.checked.at(-1)?.solution).toEqual(page.changed('context.check', { thresholdPercent: 60 })));
}, 30_000);

it('双击“划分历史”改三样，关掉都存下', async () => {
  const page = await open(), card = await page.card('context.split', '划分历史'), kept = card.getByRole<HTMLInputElement>('checkbox', { name: '留下您说过的原话' }), wanted = { instructions: '只留时间和地点。', keepRecentTokens: 1200, keepUserMessages: !kept.checked };
  fireEvent.change(card.getByRole('textbox', { name: '压缩要求' }), { target: { value: wanted.instructions } }); fireEvent.change(card.getByRole('spinbutton', { name: '近期内容留多少 token' }), { target: { value: '1200' } }); fireEvent.click(kept); await close(card);
  await waitFor(async () => expect((await page.read()).solution).toEqual(page.changed('context.split', wanted)));
}, 30_000);

it('打开看看、没改就关：不存；正在运行：只能看', async () => {
  const page = await open(); await close(await page.card('context.check', '检查用量')); await act(async () => { await new Promise(resolve => setTimeout(resolve, 100)); }); expect(page.writes).not.toHaveBeenCalled(); expect((await page.read()).solution).toEqual(page.solution); cleanup();
  const busy = await open({ running: true }); expect(threshold(await busy.card('context.check', '检查用量')).disabled).toBe(true);
}, 30_000);
