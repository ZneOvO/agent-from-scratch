// @vitest-environment jsdom
// 第九关任务 4 跳过先跑的那次：程序还停在前一个任务的底稿上，就换成这个任务的底稿，“改动”里不会把两份底稿差的几行算成她改的；
// 已经是这个任务的底稿，后来改过的都留着。跳过以后“看看哪些文件被动了”“和第 1 步那次比一比”跟着打勾，“对照”也不给。真的页面和存储，不跑模型。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DraftSchema, SESSION_CURRENT_BUDGET, skillSnapshot, VERSIONS } from '@agent-learning/contracts';
import type { ProjectDraftId } from '@agent-learning/contracts';
import { codingReference } from '../../../packages/levels/src/coding-level';
import { contextReference } from '../../../packages/levels/src/context-management';
import { DISPATCH_DRAFTS } from '../../../packages/levels/src/dispatch-program';
import { EXAMPLE_SKILLS } from '../../../packages/levels/src/example-skills';
import { memoryReference } from '../../../packages/levels/src/memory-level';
import { skillsReference } from '../../../packages/levels/src/skills-level';
import { SessionWorkspace } from '../src/levels/session/SessionWorkspace';
import { projectStoreFor } from '../src/levels/session/lifetime';
import { levelNinePage } from '../src/levels/session/level-09/page';
import { createBrowserWorkspace } from '../src/WorkspaceApp';
import { sessionMemory, sessionPage, sessionSolution, sessionWire } from '../../../tests/fixtures/level05/page';
import { COMPONENTS_MET_KEY, INTRODUCED_KINDS } from '../src/levels/guide/component-intros';
import { markStorySeen } from './story-seen';

const closes: (() => Promise<void>)[] = [];
beforeEach(() => {
  markStorySeen(); localStorage.setItem(COMPONENTS_MET_KEY, JSON.stringify(INTRODUCED_KINDS)); vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(async () => { cleanup(); localStorage.clear(); for (const close of closes.splice(0)) await close(); vi.unstubAllGlobals(); });

/** 停在“先问站长”第 1 步，程序是从 draft 这份底稿来的，后来改过一处。 */
async function open(draft: ProjectDraftId) {
  const level = levelNinePage.definition.level, solution = codingReference(memoryReference(skillsReference(contextReference(sessionSolution(5), 5), 3), 4), 3), { story: _story, ...rest } = levelNinePage;
  const page = await sessionPage({ wire: sessionWire({}), levelId: level.id, solution, skills: async () => skillSnapshot(EXAMPLE_SKILLS.map(item => item.skill)), memory: sessionMemory() });
  const browser = createBrowserWorkspace({ databaseName: crypto.randomUUID() }); closes.push(async () => { await page.close(); await browser.store.close(); }); await page.control.create('修程序', 'dispatch-program');
  const services = { ...browser, store: page.workspace, sessions: page.backend.sessions }, workspaceId = page.control.getSnapshot().workspaceId, store = projectStoreFor(services);
  await store.restore(workspaceId, draft); const changed = await store.apply(workspaceId, { kind: 'edit', path: 'src/dispatch.py', oldText: 'range(6)', newText: 'range(7)' }); expect(changed.outcome.ok).toBe(true);
  const saved = DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: 'skip', levelId: level.id, levelVersion: level.version, solution, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: new Date().toISOString(), editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, fieldValues: { sessionRound: 4, sessionAdvanced: 4, sessionBudget: 9, budgetPolicy: SESSION_CURRENT_BUDGET, sessionGuide: { task: 5, looked: [], skipped: [], finished: false } }, autoHistoryEnabled: false } });
  render(<SessionWorkspace page={rest} level={level} services={services} sessionId="s" initialDraft={saved} controller={page.control} onCompletion={vi.fn()} onNavigation={vi.fn()} preflight={async () => ({ result: { ok: false, diagnostics: [] }, configuration: null })} />);
  return { read: () => store.read(workspaceId), changed: changed.state.files };
}
const steps = () => [...document.querySelectorAll<HTMLElement>('.guide-steps > li')];
const skip = async () => {
  await waitFor(() => expect(steps()[0]?.dataset.state).toBe('now'), { timeout: 20_000 }); await waitFor(() => { const button = screen.getByRole('button', { name: '跳过这一步' }); expect(button.hasAttribute('disabled')).toBe(false); fireEvent.click(button); }, { timeout: 20_000 });
  await waitFor(() => expect(steps().map(item => item.dataset.state)).toEqual(['done', 'done', 'now', 'later', 'done']), { timeout: 20_000 });
};

it('程序还是前一个任务的底稿：跳过就换成这个任务的，“改动”里一处也没有；看改动那步和“比一比”跟着跳过，不再叫他去找 data/parcels.csv', async () => {
  const { read } = await open('draft-1'); await skip();
  await waitFor(async () => expect((await read()).baseline).toBe('draft-2')); expect((await read()).files).toEqual(DISPATCH_DRAFTS['draft-2']);
  expect(steps()[1]!.textContent).toContain('先跑的那次跳过了，没有可看的，这一步也跳过。'); expect(steps()[4]!.textContent).toContain('先跑的那次跳过了，没有可比的，这一步也跳过。'); expect(document.querySelector('.session-guide-compare')).toBeNull();
  fireEvent.click(screen.getByRole('tab', { name: '项目' })); fireEvent.click(await screen.findByRole('tab', { name: /^改动/ })); await waitFor(() => expect(document.querySelector('.project-view')!.textContent).toContain('还没改过')); expect(document.body.textContent).not.toContain('找 data/parcels.csv');
}, 60_000);

it('已经是这个任务的底稿、后来又改过：跳过不动它', async () => {
  const { read, changed } = await open('draft-2'); await skip(); await new Promise(resolve => { setTimeout(resolve, 200); });
  expect(await read()).toMatchObject({ baseline: 'draft-2', files: changed });
}, 60_000);
