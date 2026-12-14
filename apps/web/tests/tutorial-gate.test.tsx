// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useRef } from 'react';
import { TutorialProgressStore } from '../src/tutorials';
import type { TutorialProgress } from '../src/tutorials';
import { sessionTutorialReady, TutorialGate, useWorkspaceTutorial } from '../src/tutorials/TutorialGate';
import type { SessionControllerState } from '../src/workspace/session-controller';
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([new DOMRect(0, 0, 800, 600)] as unknown as DOMRectList);
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
function Surface({ store, workspace = 'A' }: { store: TutorialProgressStore; workspace?: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const gate = useWorkspaceTutorial(store, { workspaceId: workspace, origin: 'test' }, 'compose-messages', 0, false, () => {});
  return <><button ref={ref}>目录</button><button disabled={gate.suspended}>编辑图</button><TutorialGate gate={gate} directoryRef={ref} /></>;
}
async function read() {
  await screen.findByRole('dialog');
  const pages = document.querySelectorAll('.tutorial-dots button').length;
  for (let index = 0; index < pages; index++) {
    for (const image of document.querySelectorAll('.tutorial-player img')) fireEvent.load(image);
    const label = index === pages - 1 ? '开始搭建' : '下一页 →';
    await waitFor(() => expect(screen.getByRole('button', { name: label }).hasAttribute('disabled')).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: label }));
  }
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
}
it('scope changes stay closed during slow load, without reusing old completion', async () => {
  let release: (value: unknown) => void = () => {};
  const pending = new Promise(resolve => { release = resolve; });
  const store = new TutorialProgressStore({ read: key => key.includes('"B"') ? pending : Promise.resolve(undefined), write: async () => {} });
  const view = render(<Surface store={store} />);
  await read(); expect(screen.getByRole('button', { name: '编辑图' }).hasAttribute('disabled')).toBe(false);
  view.rerender(<Surface store={store} workspace="B" />);
  expect(screen.getByRole('button', { name: '编辑图' }).hasAttribute('disabled')).toBe(true);
  expect(screen.queryByRole('dialog')).toBeNull();
  await act(async () => { release(undefined); }); await read();
  view.rerender(<Surface store={store} workspace="A" />);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByRole('button', { name: '编辑图' }).hasAttribute('disabled')).toBe(false);
});
it('failed reading writes keep the session completion and outer retry; flush reports real failure', async () => {
  let failing = true; const saved = new Map<string, TutorialProgress>();
  const store = new TutorialProgressStore({ read: async key => saved.get(key), write: async (key, value) => { if (failing) throw Error('quota'); saved.set(key, value); } });
  render(<Surface store={store} />); await read();
  await screen.findByRole('button', { name: '重试保存阅读进度' });
  expect(screen.getByRole('button', { name: '编辑图' }).hasAttribute('disabled')).toBe(false);
  expect((await store.flush()).ok).toBe(false);
  failing = false; fireEvent.click(screen.getByRole('button', { name: '重试保存阅读进度' }));
  await waitFor(() => expect(screen.queryByRole('button', { name: '重试保存阅读进度' })).toBeNull());
  expect((await store.flush()).ok).toBe(true); expect(saved.size).toBe(1);
});
it('L5 only requests reading after initialization and genuine recovery settlement', () => {
  const settled = { phase: 'paused', canEdit: true, activeSession: null, hasUnsavedResults: false } as SessionControllerState;
  expect(sessionTutorialReady(undefined, false)).toBe(false);
  expect(sessionTutorialReady(settled, true)).toBe(false);
  for (const phase of ['starting', 'running', 'unknown', 'confirming', 'reconnecting', 'saveFailed', 'stopping'] as const) expect(sessionTutorialReady({ ...settled, phase }, false)).toBe(false);
  expect(sessionTutorialReady({ ...settled, recoveryStage: 'settle' }, false)).toBe(false);
  expect(sessionTutorialReady({ ...settled, hasUnsavedResults: true }, false)).toBe(false);
  expect(sessionTutorialReady(settled, false)).toBe(true);
});
