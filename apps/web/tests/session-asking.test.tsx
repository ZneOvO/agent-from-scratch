// @vitest-environment jsdom
// 她要等您决定的时候（docs/plans/learner-experience/session-page-spec.md 第三节）：在会话页，卡贴在输入框上面；在别的页，不拽人，只亮一个点、浮一句能点的话。
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DraftSchema, SESSION_CURRENT_BUDGET, VERSIONS, skillSnapshot } from '@agent-learning/contracts';
import type { PermissionQuestion } from '@agent-learning/contracts';
import { codingReference } from '../../../packages/levels/src/coding-level';
import { contextReference } from '../../../packages/levels/src/context-management';
import { EXAMPLE_SKILLS } from '../../../packages/levels/src/example-skills';
import { memoryReference } from '../../../packages/levels/src/memory-level';
import { skillsReference } from '../../../packages/levels/src/skills-level';
import { SessionWorkspace } from '../src/levels/session/SessionWorkspace';
import { permissionPromptsFor } from '../src/levels/session/lifetime';
import { levelNinePage } from '../src/levels/session/level-09/page';
import { createBrowserWorkspace } from '../src/WorkspaceApp';
import { COMPONENTS_MET_KEY, INTRODUCED_KINDS } from '../src/levels/guide/component-intros';
import { sessionMemory, sessionPage, sessionSolution, sessionWire } from '../../../tests/fixtures/level05/page';
import { markStorySeen } from './story-seen';

const closes: (() => Promise<void>)[] = [];
beforeEach(() => {
  markStorySeen(); localStorage.setItem(COMPONENTS_MET_KEY, JSON.stringify(INTRODUCED_KINDS));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); vi.stubGlobal('DOMMatrixReadOnly', class { m22 = 1; });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(async () => { cleanup(); localStorage.clear(); for (const close of closes.splice(0)) await close(); vi.unstubAllGlobals(); });
const DELETE: PermissionQuestion = { runId: 'run-1', toolCallId: 'call-1', tool: 'delete_file', kind: 'delete', path: 'data/parcels.csv', text: '她要删 data/parcels.csv。', rule: null, alwaysRule: { kinds: ['delete'], path: 'data/parcels.csv', effect: 'allow' } };

it('她来问的时候在别的页：不翻页，“会话”旁边亮一个点，浮一句“她在等您决定”；点了才过去，卡在输入框上面，答完就撤', async () => {
  const solution = codingReference(memoryReference(skillsReference(contextReference(sessionSolution(5), 5), 3), 4), 5);
  const page = await sessionPage({ wire: sessionWire({}), levelId: 'coding-permissions', solution, skills: async () => skillSnapshot(EXAMPLE_SKILLS.map(item => item.skill)), memory: sessionMemory() });
  const browser = createBrowserWorkspace({ databaseName: crypto.randomUUID() }); closes.push(async () => { await page.close(); await browser.store.close(); });
  await page.control.create('修程序', 'dispatch-program');
  const level = levelNinePage.definition.level, services = { ...browser, store: page.workspace, sessions: page.backend.sessions };
  const draft = DraftSchema.parse({ storageVersion: VERSIONS.storage, draftId: 'asking', levelId: level.id, levelVersion: level.version, solution, revision: 0, baseSnapshotId: null, teachingStateRef: null, updatedAt: new Date().toISOString(), editorState: { view: 'form', selectedNodeId: null, collapsedNodeIds: [], positions: {}, fieldValues: { sessionRound: 5, sessionBudget: 9, budgetPolicy: SESSION_CURRENT_BUDGET }, autoHistoryEnabled: false } });
  render(<SessionWorkspace page={levelNinePage} level={level} services={services} sessionId="s" initialDraft={draft} controller={page.control} onCompletion={vi.fn()} onNavigation={vi.fn()} preflight={async () => ({ result: { ok: false, diagnostics: [] }, configuration: null })} />);
  const wiring = await screen.findByRole('tab', { name: /^接线/ }); await act(async () => { fireEvent.click(wiring); });
  const answers: Promise<string>[] = []; await act(async () => { answers.push(permissionPromptsFor(services, level.id).ask(DELETE, new AbortController().signal)); });
  const toast = await screen.findByRole('button', { name: '她在等您决定' }); expect(wiring.getAttribute('aria-selected')).toBe('true'); expect(screen.queryByText('她要删 data/parcels.csv。')).toBeNull();
  expect(screen.getByRole('tab', { name: /^会话/ }).querySelector('[aria-label="她在等您决定"]')).toBeTruthy();
  await act(async () => { fireEvent.click(toast); }); expect(screen.getByRole('tab', { name: /^会话/ }).getAttribute('aria-selected')).toBe('true');
  expect(await screen.findByText('她要删 data/parcels.csv。')).toBeTruthy(); expect(screen.queryByRole('button', { name: '她在等您决定' })).toBeNull();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^不允许|^不许|^拒绝/ })); }); await expect(answers[0]).resolves.toBe('deny'); await waitFor(() => expect(screen.queryByText('她要删 data/parcels.csv。')).toBeNull());
}, 60_000);
