// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useRef } from 'react';
import type { PageBridge } from '../src/workspace/page-bridge';
import { getLevelTutorial, TutorialProgressStore } from '../src/tutorials';
import type { LevelTutorial } from '../src/tutorials';
import { TutorialGate, useWorkspaceTutorial } from '../src/tutorials/TutorialGate';
import { setReduceMotion } from '../src/ui/motion';
import { fixtureTutorial } from '../src/tutorials/harness/fixture';
// 门禁只认目录里有的关卡。用样例教学：它有录像页和动态图解页，不依赖正式目录里还剩哪一关。
vi.mock('../src/tutorials/catalog', async importOriginal => {
  const actual = await importOriginal<typeof import('../src/tutorials/catalog')>();
  const { fixtureTutorial } = await import('../src/tutorials/harness/fixture');
  return { ...actual, getLevelTutorial: (levelId: string) => levelId === fixtureTutorial.levelId ? fixtureTutorial : actual.getLevelTutorial(levelId) };
});

/** 假的桥接，只有"页面看得见吗"这一项。 */
function host(initial = false) {
  let visible = initial; const listeners = new Set<() => void>();
  const bridge = { getTutorialVisibility: () => visible, subscribeTutorialVisibility: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; } } as unknown as PageBridge;
  return { bridge, visibility(value: boolean) { if (value === visible) return; visible = value; for (const listener of listeners) listener(); } };
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([new DOMRect(0, 0, 800, 600)] as unknown as DOMRectList);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  // 播放状态事件异步到达，避免在播放器的 effect 里同步触发嵌套的 act。
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) { queueMicrotask(() => fireEvent.playing(this)); return Promise.resolve(); });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) { queueMicrotask(() => fireEvent.pause(this)); });
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
});
// “减少动态效果”的勾选管整个页面，不随教学窗口关掉，所以每个用例之后要放回去。
afterEach(() => { cleanup(); setReduceMotion(null); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const advance = async (ms = 50) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
function Surface({ bridge, level, store }: { bridge?: PageBridge; level: string; store: TutorialProgressStore }) {
  const directory = useRef<HTMLButtonElement>(null);
  const gate = useWorkspaceTutorial(store, { workspaceId: 'host-visibility', origin: 'test' }, level, 0, false, () => {});
  return <><button ref={directory}>目录</button><TutorialGate gate={gate} directoryRef={directory} {...(bridge ? { bridge } : {})} /></>;
}
const store = () => new TutorialProgressStore({ read: async () => undefined, write: async () => {} });

async function readIntro(tutorial: LevelTutorial) {
  for (const [index, page] of tutorial.intro.entries()) {
    expect(document.querySelector('.tutorial-page')?.getAttribute('data-page-id')).toBe(page.id);
    for (const image of document.querySelectorAll('.tutorial-player img')) fireEvent.load(image);
    const video = document.querySelector('.tutorial-player video'); if (video) fireEvent.loadedData(video);
    await advance();
    const next = screen.getByRole('button', { name: index === tutorial.intro.length - 1 ? '开始搭建' : '下一页 →' });
    expect(next.hasAttribute('disabled')).toBe(false);
    fireEvent.click(next); await advance();
  }
  expect(screen.queryByRole('dialog')).toBeNull();
}

async function openMorePage(tutorial: LevelTutorial, pageId: string) {
  const topic = tutorial.topics.find(value => value.slides.some(page => page.id === pageId));
  if (!topic) throw Error(`Missing current tutorial page: ${pageId}`);
  fireEvent.click(screen.getByRole('button', { name: '更多教学' })); await advance();
  const switchTopic = screen.queryByText('切换教学主题'); if (switchTopic) fireEvent.click(switchTopic);
  fireEvent.click(screen.getByRole('tab', { name: name => name.endsWith(topic.title) }));
  const index = topic.slides.findIndex(page => page.id === pageId), page = topic.slides[index]!;
  fireEvent.click(screen.getByRole('button', { name: `第 ${index + 1} 页：${page.title}` })); await advance();
  expect(document.querySelector('.tutorial-page')?.getAttribute('data-page-id')).toBe(pageId);
  return page;
}



it('pauses the same video on host minimize, resumes only allowed motion, and gives no hidden page credit', async () => {
  const h = host(), progress = store(), level = fixtureTutorial.levelId, tutorial = getLevelTutorial(level)!;
  render(<Surface bridge={h.bridge} store={progress} level={level} />); await advance();
  for (const image of document.querySelectorAll('.tutorial-player img')) fireEvent.load(image);
  await advance();
  const scope = { workspaceId: 'host-visibility', origin: 'test', levelId: level, introRevision: tutorial.introRevision };
  expect(progress.getSnapshot(scope)!.progress.visitedPageIds).toEqual([]);
  expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  await act(async () => h.visibility(true)); await advance();
  expect(progress.getSnapshot(scope)!.progress.visitedPageIds).toEqual([tutorial.intro[0]!.id]);
  await readIntro(tutorial);
  expect(progress.getSnapshot(scope)!.progress.visitedPageIds).toEqual(tutorial.intro.map(page => page.id));
  expect(progress.getSnapshot(scope)!.progress.completedAt).not.toBeNull();
  // 入场教学里也有录像页，那次播放不算在下面的次数里。
  vi.mocked(HTMLMediaElement.prototype.play).mockClear();
  act(() => h.visibility(false)); await advance();
  const page = await openMorePage(tutorial, 'messages-flow');
  expect(page.media.kind).toBe('video');
  const video = document.querySelector('video')!;
  fireEvent.loadedData(video); await advance();
  expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  act(() => h.visibility(true)); await advance();
  expect(HTMLMediaElement.prototype.play).toHaveBeenCalledOnce(); video.currentTime = 4;
  const focused = document.activeElement;
  const pauses = vi.mocked(HTMLMediaElement.prototype.pause).mock.calls.length;
  act(() => h.visibility(false)); await advance(1800);
  expect(document.querySelector('.tutorial-media')!.getAttribute('data-media-state')).toBe('inactive');
  expect(vi.mocked(HTMLMediaElement.prototype.pause).mock.calls.length).toBeGreaterThan(pauses);
  act(() => h.visibility(true)); await advance();
  expect(document.querySelector('video')).toBe(video); expect(video.currentTime).toBe(4); expect(document.activeElement).toBe(focused);
  expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole('button', { name: '暂停演示' }));
  act(() => h.visibility(false)); act(() => h.visibility(true)); await advance();
  expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole('button', { name: '继续演示' }));
  fireEvent.click(screen.getByRole('checkbox', { name: '减少动态效果' }));
  const calls = vi.mocked(HTMLMediaElement.prototype.play).mock.calls.length;
  act(() => h.visibility(false)); act(() => h.visibility(true)); await advance();
  expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(calls);
  expect(screen.getByRole('checkbox', { name: '减少动态效果' })).toHaveProperty('checked', true);
  expect(document.documentElement.hasAttribute('data-reduce-motion')).toBe(true);
});

it('freezes and resumes the same motion frame without resetting pause or reduced-motion preferences', async () => {
  const h = host(), level = fixtureTutorial.levelId, tutorial = getLevelTutorial(level)!;
  h.visibility(true);
  render(<Surface bridge={h.bridge} store={store()} level={level} />); await advance();
  await readIntro(tutorial);
  act(() => h.visibility(false)); await advance();
  const { media } = await openMorePage(tutorial, 'messages-source');
  if (media.kind !== 'motion') throw Error('The message-source page must demonstrate motion');
  const image = document.querySelector('.tutorial-media-stage img')!;
  fireEvent.load(image); const first = image.getAttribute('src'); await advance(4000);
  expect(image.getAttribute('src')).toBe(first);
  act(() => h.visibility(true)); await advance(media.frames[0]!.durationMs + 50);
  expect(image.getAttribute('src')).toBe(media.frames[1]!.src); fireEvent.load(image);
  act(() => h.visibility(false)); await advance(4000); expect(image.getAttribute('src')).toBe(media.frames[1]!.src);
  act(() => h.visibility(true)); await advance(media.frames[1]!.durationMs + 50); expect(image.getAttribute('src')).toBe(media.frames[2]!.src);
  fireEvent.load(image); fireEvent.click(screen.getByRole('button', { name: '暂停演示' }));
  act(() => h.visibility(false)); act(() => h.visibility(true)); await advance(4000); expect(image.getAttribute('src')).toBe(media.frames[2]!.src);
  fireEvent.click(screen.getByRole('checkbox', { name: '减少动态效果' }));
  act(() => h.visibility(false)); act(() => h.visibility(true)); await advance(4000);
  expect(document.querySelector('.tutorial-media-stage img')).toBe(image); expect(image.getAttribute('src')).toBe(media.poster);
});

it('leaves ordinary browser media active without a native bridge', async () => {
  render(<Surface store={store()} level={fixtureTutorial.levelId} />); await advance();
  const tutorial = getLevelTutorial(fixtureTutorial.levelId)!;
  await readIntro(tutorial);
  vi.mocked(HTMLMediaElement.prototype.play).mockClear();
  expect((await openMorePage(tutorial, 'messages-flow')).media.kind).toBe('video');
  expect(HTMLMediaElement.prototype.play).toHaveBeenCalledOnce();
});
