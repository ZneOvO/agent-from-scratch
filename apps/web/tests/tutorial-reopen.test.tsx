// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useRef } from 'react';
import { getLevelTutorial } from '../src/tutorials/catalog';
import { TutorialGate, useWorkspaceTutorial } from '../src/tutorials/TutorialGate';
import type { WorkspaceTutorial } from '../src/tutorials/TutorialGate';
import { TutorialProgressStore } from '../src/tutorials/progress-store';
import type { TutorialProgress, TutorialScope } from '../src/tutorials/progress';
import { fixtureTutorial } from '../src/tutorials/harness/fixture';
// 门禁只认目录里有的关卡。用样例教学，不依赖正式目录里还剩哪一关。
vi.mock('../src/tutorials/catalog', async importOriginal => {
  const actual = await importOriginal<typeof import('../src/tutorials/catalog')>();
  const { fixtureTutorial } = await import('../src/tutorials/harness/fixture');
  return { ...actual, getLevelTutorial: (levelId: string) => levelId === fixtureTutorial.levelId ? fixtureTutorial : actual.getLevelTutorial(levelId) };
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([new DOMRect(0, 0, 800, 600)] as unknown as DOMRectList);
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const tutorial = fixtureTutorial;
const scope: TutorialScope = { workspaceId: 'reopen-fixture', origin: 'test', levelId: tutorial.levelId, introRevision: tutorial.introRevision };
let gate: WorkspaceTutorial;
function Surface({ store, levelId = tutorial.levelId, workspaceId = scope.workspaceId, entry = 0 }: { store: TutorialProgressStore; levelId?: string; workspaceId?: string; entry?: number }) {
  const directory = useRef<HTMLButtonElement>(null);
  gate = useWorkspaceTutorial(store, { workspaceId, origin: scope.origin }, levelId, entry, false, () => {});
  return <><button ref={directory}>目录</button><TutorialGate gate={gate} directoryRef={directory} /></>;
}
const advance = async () => act(async () => { await vi.advanceTimersByTimeAsync(60); });
const current = () => document.querySelector('.tutorial-page')?.getAttribute('data-page-id');
async function seePage() {
  for (const image of document.querySelectorAll('.tutorial-player img')) fireEvent.load(image);
  const video = document.querySelector('.tutorial-player video'); if (video) fireEvent.loadedData(video);
  await advance();
}
async function readIntro() {
  for (const [index, page] of tutorial.intro.entries()) {
    expect(current()).toBe(page.id); await seePage();
    fireEvent.click(screen.getByRole('button', { name: index === tutorial.intro.length - 1 ? '开始搭建' : '下一页 →' }));
    await advance();
  }
  expect(screen.queryByRole('dialog')).toBeNull();
}
function close(escape = false) {
  if (escape) fireEvent(document.querySelector('dialog')!, new Event('cancel', { bubbles: true, cancelable: true }));
  else fireEvent.click(screen.getByRole('button', { name: /关闭教学/ }));
}
function firstTopic() { return tutorial.topics[0]!; }
function tab(index: number) { return screen.getAllByRole('tab')[index]!; }
function next() { fireEvent.click(screen.getByRole('button', { name: '下一页 →' })); }

it('reopens ordinary More and intro at their first page without changing completion facts', async () => {
  const store = new TutorialProgressStore({ read: async () => undefined, write: async () => {} });
  render(<Surface store={store} />); await advance(); await readIntro();
  const completed = structuredClone(store.getSnapshot(scope)!.progress);
  for (const escape of [false, true]) {
    fireEvent.click(screen.getByRole('button', { name: '更多教学' })); next();
    expect(current()).toBe(firstTopic().slides[1]!.id); close(escape);
    fireEvent.click(screen.getByRole('button', { name: '更多教学' }));
    expect(current()).toBe(firstTopic().slides[0]!.id); close();
    fireEvent.click(screen.getByRole('button', { name: '重看入场教学' }));
    expect(current()).toBe(tutorial.intro[0]!.id); next(); close(escape);
  }
  fireEvent.click(screen.getByRole('button', { name: '更多教学' }));
  fireEvent.click(screen.getAllByRole('button', { name: /^第 \d+ 页：/ }).at(-1)!);
  fireEvent.click(screen.getByRole('button', { name: '完成阅读' }));
  fireEvent.click(screen.getByRole('button', { name: '更多教学' }));
  expect(current()).toBe(firstTopic().slides[0]!.id); close();
  fireEvent.click(screen.getByRole('button', { name: '重看入场教学' }));
  fireEvent.click(screen.getAllByRole('button', { name: /^第 \d+ 页：/ }).at(-1)!);
  fireEvent.click(screen.getByRole('button', { name: '返回工作台' }));
  fireEvent.click(screen.getByRole('button', { name: '重看入场教学' }));
  expect(current()).toBe(tutorial.intro[0]!.id);
  const latest = store.getSnapshot(scope)!.progress;
  expect(latest.visitedPageIds).toEqual(completed.visitedPageIds);
  expect(latest.completedAt).toBe(completed.completedAt);
  expect(gate.tutorial!.introRevision).toBe(scope.introRevision);
});

it('switches topics and repeated directed help to the target first page, with invalid targets falling back', async () => {
  const store = new TutorialProgressStore({ read: async () => undefined, write: async () => {} });
  render(<Surface store={store} />); await advance(); await readIntro();
  fireEvent.click(screen.getByRole('button', { name: '更多教学' })); next();
  fireEvent.click(tab(1)); next(); fireEvent.click(tab(0));
  expect(current()).toBe(firstTopic().slides[0]!.id);
  fireEvent.keyDown(tab(0), { key: 'ArrowRight' });
  expect(current()).toBe(tutorial.topics[1]!.slides[0]!.id);
  next(); act(() => gate.openMore(tutorial.topics[1]!.id));
  expect(current()).toBe(tutorial.topics[1]!.slides[0]!.id);
  next(); act(() => gate.openMore(tutorial.topics[1]!.id));
  expect(current()).toBe(tutorial.topics[1]!.slides[0]!.id);
  act(() => gate.openMore('missing-topic'));
  expect(current()).toBe(firstTopic().slides[0]!.id);
  expect(screen.getAllByRole('tab')).toHaveLength(tutorial.topics.length);
});

it.each([false, true])('keeps a new opening stable when an old page write finishes (failure=%s)', async failure => {
  let hold = false, release!: () => void;
  const saved = new Map<string, TutorialProgress>();
  const store = new TutorialProgressStore({ read: async key => saved.get(key), write: async (key, value) => {
    if (hold) { hold = false; await new Promise<void>(resolve => { release = resolve; }); if (failure) throw Error('fixture late quota failure'); }
    saved.set(key, value);
  } });
  const view = render(<Surface store={store} />); await advance(); await readIntro();
  const completedAt = store.getSnapshot(scope)!.progress.completedAt;
  hold = true;
  fireEvent.click(screen.getByRole('button', { name: '更多教学' })); next(); close();
  fireEvent.click(screen.getByRole('button', { name: '更多教学' }));
  expect(current()).toBe(firstTopic().slides[0]!.id);
  await act(async () => release()); await advance();
  view.rerender(<Surface store={store} />);
  expect(current()).toBe(firstTopic().slides[0]!.id);
  expect(store.getSnapshot(scope)!.progress.completedAt).toBe(completedAt);
  expect(store.getSnapshot(scope)!.persistence).toBe(failure ? 'error' : 'saved');
  if (failure) { expect(screen.getByRole('button', { name: '重试保存' })).toBeTruthy(); await act(async () => store.retry(scope)); }
  close(); view.unmount();
  const restarted = new TutorialProgressStore({ read: async key => saved.get(key), write: async () => {} });
  render(<Surface store={restarted} />); await advance();
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '更多教学' }));
  expect(current()).toBe(firstTopic().slides[0]!.id);
});

it('continues unfinished required intro on reentry and cold reload with the same ordered visits', async () => {
  const saved = new Map<string, TutorialProgress>();
  const backend = { read: async (key: string) => saved.get(key), write: async (key: string, value: TutorialProgress) => { saved.set(key, value); } };
  const store = new TutorialProgressStore(backend), view = render(<Surface store={store} />);
  await advance(); await seePage(); next(); await seePage();
  const before = structuredClone(store.getSnapshot(scope)!.progress);
  expect(before.visitedPageIds).toEqual(tutorial.intro.slice(0, 2).map(page => page.id));
  expect(before.completedAt).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /返回目录/ }));
  view.rerender(<Surface store={store} entry={1} />);
  expect(current()).toBe(tutorial.intro[1]!.id);
  view.unmount(); render(<Surface store={new TutorialProgressStore(backend)} />); await advance();
  expect(current()).toBe(tutorial.intro[1]!.id);
  expect(screen.getAllByRole('button', { name: /^第 \d+ 页：/ }).at(-1)!.hasAttribute('disabled')).toBe(true);
  expect(gate.snapshot!.progress).toEqual(before);
});

it('closes an optional session when switching scope, then explicitly reopens from the first page', async () => {
  const store = new TutorialProgressStore({ read: async () => undefined, write: async () => {} });
  const view = render(<Surface store={store} />); await advance(); await readIntro();
  const completedAt = store.getSnapshot(scope)!.progress.completedAt;
  fireEvent.click(screen.getByRole('button', { name: '更多教学' })); next();
  view.rerender(<Surface store={store} levelId="session-control" />); await advance();
  expect(current()).toBe(getLevelTutorial('session-control')!.intro[0]!.id);
  view.rerender(<Surface store={store} />); await advance();
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '更多教学' }));
  expect(current()).toBe(firstTopic().slides[0]!.id);
  expect(store.getSnapshot(scope)!.progress.completedAt).toBe(completedAt);
});
