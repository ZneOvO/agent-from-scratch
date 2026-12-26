// @vitest-environment jsdom
// 第九关“权限”页写规则：打一个字就存一次，存的时候框不能锁。锁一下，浏览器里光标就没了，后面的字全丢（第七轮走查第 1 条）。
// 整张页面配真的后端，存草稿的那一下由测试扣着：前一次还没存完就接着打，存下来的也要和框里的一样。真的键盘、输入法在 tests/e2e/level-09.spec.ts。
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DraftSchema, SESSION_CURRENT_BUDGET, skillSnapshot, VERSIONS } from '@agent-learning/contracts';
import { codingReference } from '../../../packages/levels/src/coding-level';
import { contextReference } from '../../../packages/levels/src/context-management';
import { EXAMPLE_SKILLS } from '../../../packages/levels/src/example-skills';
import { memoryReference } from '../../../packages/levels/src/memory-level';
import { permissionPlacement } from '../../../packages/levels/src/permission-settings';
import { skillsReference } from '../../../packages/levels/src/skills-level';
import { exactSolution } from '../src/levels/session/presentation';
import { SessionWorkspace } from '../src/levels/session/SessionWorkspace';
import { levelNinePage } from '../src/levels/session/level-09/page';
import { createBrowserWorkspace } from '../src/WorkspaceApp';
import { budgetChoice } from '../src/workspace/output-budget-migration';
import { sessionMemory, sessionPage, sessionSolution, sessionWire } from '../../../tests/fixtures/level05/page';
import { markStorySeen } from './story-seen';

const closes: (() => Promise<void>)[] = [];
beforeEach(() => {
  markStorySeen(); vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(async () => { cleanup(); localStorage.clear(); for (const close of closes.splice(0)) await close(); vi.unstubAllGlobals(); });

/** 停在任务 5 的“权限”页：测试那条规则在，档位是“编辑前询问”。running 是正在跑。 */
async function open({ running = false } = {}) {
  const { level } = levelNinePage.definition, { story: _story, ...rest } = levelNinePage, solution = codingReference(memoryReference(skillsReference(contextReference(sessionSolution(5), 5), 3), 4), 4);
  const page = await sessionPage({ wire: sessionWire({}), levelId: level.id, solution, skills: async () => skillSnapshot(EXAMPLE_SKILLS.map(item => item.skill)), memory: sessionMemory() });
  const browser = createBrowserWorkspace({ databaseName: crypto.randomUUID() }); closes.push(async () => { await page.close(); await browser.store.close(); });
  const saved = await page.workspace.saveDraft(budgetChoice(DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: 'permission-typing', levelId: level.id, levelVersion: level.version, solution, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: new Date().toISOString(), editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, fieldValues: { sessionRound: 5, sessionBudget: 9, budgetPolicy: SESSION_CURRENT_BUDGET, sessionGuide: { task: 6, looked: [], skipped: [], finished: false } }, autoHistoryEnabled: false } }), page.workspaceId), 0);
  if (saved.status !== 'saved') throw Error('draft');
  // 扣着不放的那几次存。放一次，存一次。
  const held: (() => void)[] = [], save = page.workspace.saveDraft.bind(page.workspace); let holding = false;
  vi.spyOn(page.workspace, 'saveDraft').mockImplementation(async (draft, revision) => { if (holding) await new Promise<void>(resolve => { held.push(resolve); }); return save(draft, revision); });
  if (running) { const snapshot = page.control.getSnapshot.bind(page.control), given = new WeakMap<object, ReturnType<typeof snapshot>>(); vi.spyOn(page.control, 'getSnapshot').mockImplementation(() => { const now = snapshot(); if (!given.has(now)) given.set(now, { ...now, canEdit: false }); return given.get(now)!; }); }
  render(<SessionWorkspace page={rest} level={level} services={{ ...browser, store: page.workspace, sessions: page.backend.sessions }} initialDraft={saved.draft} controller={page.control} onCompletion={vi.fn()} onNavigation={vi.fn()} preflight={async () => ({ result: { ok: false, diagnostics: [] }, configuration: null })} />);
  fireEvent.click(await screen.findByRole('tab', { name: /^权限/ }));
  return {
    hold: () => { holding = true; },
    release: async () => { holding = false; await act(async () => { for (const go of held.splice(0)) go(); }); },
    waiting: () => held.length,
    /** 存下来的那份方案里，规则管哪些文件。 */
    stored: async () => permissionPlacement(exactSolution((await page.workspace.latestDraft(level.id, level.version))!)).settings.rules.map(rule => rule.path),
  };
}
const box = () => screen.getByLabelText<HTMLInputElement>('第 2 条规则的文件');
/** 像键盘那样一个字一个字打：框锁着，这个字就丢了。 */
async function type(text: string) { for (const letter of text) await act(async () => { if (!box().disabled) fireEvent.change(box(), { target: { value: box().value + letter } }); }); }

describe('权限页写规则', () => {
  it('一个字一个字打，前一次还没存完就接着打：一个字不丢，框一直能写，最后存下的和框里的一样', async () => {
    const page = await open(); fireEvent.click(screen.getByRole('button', { name: '加一条规则' })); page.hold();
    await type('data/**'); expect(page.waiting()).toBe(1); expect(box().disabled).toBe(false); expect(box().value).toBe('data/**');
    await page.release(); await waitFor(async () => expect(await page.stored()).toEqual(['tests/**', 'data/**'])); expect(box().value).toBe('data/**');
  }, 30_000);

  it('输入法打中文：拼到一半的字母、选出来的字，都不会被存的那一下打断', async () => {
    const page = await open(); fireEvent.click(screen.getByRole('button', { name: '加一条规则' })); page.hold(); await type('data/');
    fireEvent.compositionStart(box()); for (const value of ['data/b', 'data/bao', "data/bao'guo", 'data/包裹']) { await act(async () => { if (!box().disabled) fireEvent.change(box(), { target: { value } }); }); expect(box().value).toBe(value); } fireEvent.compositionEnd(box());
    await type('/**'); await page.release(); await waitFor(async () => expect(await page.stored()).toEqual(['tests/**', 'data/包裹/**'])); expect(box().value).toBe('data/包裹/**');
  }, 30_000);

  it('正在运行：照旧只能看', async () => {
    await open({ running: true }); expect(screen.getByText('正在运行，权限策略暂时不能动。这次运行用的是开始时的设置。')).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('第 1 条规则的文件').disabled).toBe(true); expect(screen.getByRole<HTMLButtonElement>('button', { name: '加一条规则' }).disabled).toBe(true);
  }, 30_000);
});
