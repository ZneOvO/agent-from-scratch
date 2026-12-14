// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useRef } from 'react';
import { createDesktopBridge } from '../src/desktop/bridge';
import type { DesktopBridge } from '../src/desktop/bridge';
import { getLevelTutorial, TutorialProgressStore } from '../src/tutorials';
import type { LevelTutorial } from '../src/tutorials';
import { TutorialGate, useWorkspaceTutorial } from '../src/tutorials/TutorialGate';

const bridges: DesktopBridge[] = [];
function host() {
  const listeners = new Set<(event: MessageEvent) => void>();
  const requests: { id: string; method: string }[] = [];
  const scope = { chrome: { webview: {
    addEventListener: (_: string, listener: (event: MessageEvent) => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: (event: MessageEvent) => void) => listeners.delete(listener),
    postMessage: (message: { id: string; method: string }) => requests.push(message),
  } } } as unknown as Window;
  const bridge = createDesktopBridge(scope)!; bridges.push(bridge);
  const receive = (data: unknown) => { for (const listener of listeners) listener(new MessageEvent('message', { data })); };
  return { bridge, requests, listeners, receive,
    snapshot: (visible: boolean) => receive({ v: 1, type: 'result', id: requests[0]!.id, ok: true, value: { visible } }),
    visibility: (visible: boolean) => receive({ v: 1, type: 'tutorial.visibility', id: 'tutorial-visibility', visible }),
  };
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([new DOMRect(0, 0, 800, 600)] as unknown as DOMRectList);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) { fireEvent.playing(this); return Promise.resolve(); });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) { fireEvent.pause(this); });
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
});
afterEach(() => { cleanup(); for (const bridge of bridges.splice(0)) bridge.dispose(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const advance = async (ms = 50) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
function Surface({ bridge, level, store }: { bridge?: DesktopBridge; level: string; store: TutorialProgressStore }) {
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

it('accepts only valid host notifications, preserves newer events over late snapshots and disposes subscriptions', async () => {
  const h = host(), changed = vi.fn(); h.bridge.subscribeTutorialVisibility(changed);
  expect(h.bridge.getTutorialVisibility()).toBe(false);
  h.receive({ v: 1, type: 'tutorial.visibility', id: 'bad', visible: 'true' });
  h.receive({ v: 2, type: 'tutorial.visibility', id: 'bad', visible: true });
  expect(changed).not.toHaveBeenCalled();
  h.visibility(true); h.visibility(true); expect(changed).toHaveBeenCalledTimes(1);
  h.visibility(false); h.snapshot(true); await advance();
  expect(h.bridge.getTutorialVisibility()).toBe(false);
  expect(h.requests.map(r => r.method)).toEqual(['tutorial.visibility']);
  h.bridge.dispose(); expect(h.listeners.size).toBe(0);
});

it('uses the real host snapshot for a late subscriber without needing a resize', async () => {
  const h = host(); h.snapshot(true); await advance();
  expect(h.bridge.getTutorialVisibility()).toBe(true);
  const changed = vi.fn(), unsubscribe = h.bridge.subscribeTutorialVisibility(changed);
  h.visibility(false); expect(changed).toHaveBeenCalledOnce(); unsubscribe();
  h.visibility(true); expect(changed).toHaveBeenCalledOnce();
});

it('pauses the same video on host minimize, resumes only allowed motion, and gives no hidden page credit', async () => {
  const h = host(), progress = store(), level = 'connect-model', tutorial = getLevelTutorial(level)!;
  render(<Surface bridge={h.bridge} store={progress} level={level} />); await advance();
  for (const image of document.querySelectorAll('.tutorial-player img')) fireEvent.load(image);
  await advance();
  const scope = { workspaceId: 'host-visibility', origin: 'test', levelId: level, introRevision: tutorial.introRevision };
  expect(progress.getSnapshot(scope)!.progress.visitedPageIds).toEqual([]);
  expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  await act(async () => h.snapshot(true)); await advance();
  expect(progress.getSnapshot(scope)!.progress.visitedPageIds).toEqual([tutorial.intro[0]!.id]);
  await readIntro(tutorial);
  expect(progress.getSnapshot(scope)!.progress.visitedPageIds).toEqual(tutorial.intro.map(page => page.id));
  expect(progress.getSnapshot(scope)!.progress.completedAt).not.toBeNull();
  act(() => h.visibility(false)); await advance();
  const page = await openMorePage(tutorial, 'l1-connection-fields');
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
  expect(h.requests.map(r => r.method)).toEqual(['tutorial.visibility']);
});

it('freezes and resumes the same motion frame without resetting pause or reduced-motion preferences', async () => {
  const h = host(), level = 'compose-messages', tutorial = getLevelTutorial(level)!;
  h.snapshot(true);
  render(<Surface bridge={h.bridge} store={store()} level={level} />); await advance();
  await readIntro(tutorial);
  act(() => h.visibility(false)); await advance();
  const { media } = await openMorePage(tutorial, 'l2-roles-wires');
  if (media.kind !== 'motion') throw Error('The message wiring page must demonstrate motion');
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
  render(<Surface store={store()} level="connect-model" />); await advance();
  const tutorial = getLevelTutorial('connect-model')!;
  await readIntro(tutorial);
  expect((await openMorePage(tutorial, 'l1-connection-fields')).media.kind).toBe('video');
  expect(HTMLMediaElement.prototype.play).toHaveBeenCalledOnce();
});
