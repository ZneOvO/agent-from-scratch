// @vitest-environment jsdom
import type { PageBridge } from '../src/workspace/page-bridge';
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VERSIONS } from '@agent-learning/contracts';
import { fixtureSessionResponse } from '../../../packages/contracts/fixtures';
import { getCourse, getLevel } from '../../../packages/levels/src';
import { WorkspaceApp, createBrowserWorkspace } from '../src/WorkspaceApp';
import { ApiFailure, HttpApiClient } from '../src/api/client';
import { initializeCourseDraft } from '../src/levels/course';
import { getLevelTutorial, TutorialProgressStore } from '../src/tutorials';
import { canvasApi } from '../src/workspace/canvas-api';
import { LEARNER_SELECTED_LEVEL } from '../src/demo/entry';
import { getCanvasTaskSet } from '../../../packages/levels/src/canvas-tasks';
const authority = vi.hoisted(() => ({ state: { phase: 'unknown', sessions: [], activeSession: null, canEdit: false, canStart: false, canDeliver: false, error: 'controlled test recovery pending' }, recover: vi.fn(async (): Promise<void> => undefined), flush: vi.fn(async () => undefined) }));
// 第一到第四关没有入场教学。门禁和阅读进度的保存用样例教学来测：第四关借用它，不另造教学文件。
vi.mock('../src/tutorials/catalog', async importOriginal => {
  const actual = await importOriginal<typeof import('../src/tutorials/catalog')>();
  const { fixtureTutorial } = await import('../src/tutorials/harness/fixture');
  return { ...actual, getLevelTutorial: (levelId: string) => levelId === 'build-loop' ? fixtureTutorial : actual.getLevelTutorial(levelId) };
});
vi.mock('../src/levels/session/lifetime', () => ({ sessionControlFor: async () => ({ recover: authority.recover, flush: authority.flush }), useSessionStates: () => new Map([['session-control', authority.state]]), anniversaryBoardFor: () => { throw new Error('这个测试不开第十一关'); } }));
const closes: (() => Promise<void>)[] = [];
afterEach(async () => { cleanup(); await Promise.all(closes.splice(0).map(close => close())); localStorage.clear(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
it('platform initialization never grants editor permissions over controller recovery, cleanup or save barriers', async () => {
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([new DOMRect(0,0,800,600)] as unknown as DOMRectList);
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  // 样例教学里有录像页，jsdom 不会播放。
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ workspaceId: 'a856331e-4904-4d23-a975-724ea947c761' })));
  vi.spyOn(canvasApi, 'workspace').mockResolvedValue({ workspaceId: 'a856331e-4904-4d23-a975-724ea947c761', origin: 'test' });
  vi.spyOn(canvasApi, 'catalog').mockImplementation(async id => ({ taskSet: getCanvasTaskSet(id)!, available: id === 'connect-model' || id === 'compose-messages' || id === 'call-tools' || id === 'build-loop', passed: false, lockedReason: null, teaching: { completedRounds: 0, totalRounds: 1, currentRound: 1, readyForCases: false } }));
  vi.spyOn(canvasApi, 'lastPassed').mockResolvedValue({ completion: null, execution: null });
  vi.spyOn(canvasApi, 'latest').mockResolvedValue({ result: { ok: false, diagnostics: [], inputIdentity: undefined }, run: null });
  // 从借用了样例教学的第四关打开。
  localStorage.setItem(LEARNER_SELECTED_LEVEL, 'build-loop');
  const api = new HttpApiClient();
  vi.spyOn(api, 'getSession').mockRejectedValueOnce(new ApiFailure('SESSION_EXPIRED', 'missing', [], 'missing'));
  const create = vi.spyOn(api, 'createSession').mockResolvedValue(fixtureSessionResponse);
  vi.spyOn(api, 'getCourse').mockResolvedValue({ protocolVersion: VERSIONS.api, course: getCourse(VERSIONS.course)! });
  vi.spyOn(api, 'getLevel').mockImplementation(async (id, version) => ({ protocolVersion: VERSIONS.api, level: getLevel(id, version)! }));
  const services = createBrowserWorkspace({ api, databaseName: crypto.randomUUID() }); closes.push(() => services.store.close());
  let releaseRecovery = () => {}; const recovery = new Promise<void>(resolve => { releaseRecovery = resolve; });
  // 会话存档在后台读。页面不等它，但离开页面前要等它读完。
  authority.flush.mockImplementationOnce(() => recovery.then(() => undefined));
  let writeFails = true; services.tutorialStore = new TutorialProgressStore({read:async()=>undefined,write:async()=>{if(writeFails)throw Error('quota');}});
  // 离开页面前的保存：页面把要写完的事登记给桥接，这里由测试来触发。
  let flush: (() => Promise<void>) | undefined; const departures: Record<string, boolean | undefined> = {};
  const leave = (name: string) => { void flush!().then(() => { departures[name] = true; }, () => { departures[name] = false; }); };
  services.bridge = { getTutorialVisibility: () => true, subscribeTutorialVisibility: () => () => undefined, workspaceId: async () => 'a856331e-4904-4d23-a975-724ea947c761', listConnections: async () => [], registerFlush: (callback: () => Promise<void>) => { flush = callback; return () => { flush = undefined; }; }, dispose: () => undefined } as unknown as PageBridge;
  const props = { services, initializeDraft: initializeCourseDraft };
  const ui = render(<WorkspaceApp {...props} />);
  await waitFor(() => expect(screen.getByRole('button', { name: '打开目录' }).hasAttribute('disabled')).toBe(false));
  expect(create).toHaveBeenCalledOnce();
  await screen.findByRole('dialog');
  act(()=>leave('initial-close'));
  await act(async()=>{await new Promise(resolve=>setTimeout(resolve,30));}); expect(departures['initial-close']).toBeUndefined();
  await act(async()=>releaseRecovery()); await waitFor(()=>expect(departures['initial-close']).toBe(true));
  expect(authority.flush).toHaveBeenCalled(); // L5 is not mounted, yet its initial recovery participates in close.
  const tutorial = getLevelTutorial('build-loop')!;
  for (const [index, page] of tutorial.intro.entries()) {
    expect(document.querySelector('.tutorial-page')?.getAttribute('data-page-id')).toBe(page.id);
    const video = document.querySelector('.tutorial-player video'); if (video) fireEvent.error(video);
    for (const image of document.querySelectorAll('.tutorial-player img')) fireEvent.load(image);
    const label = index === tutorial.intro.length - 1 ? '开始搭建' : '下一页 →';
    await waitFor(() => expect(screen.getByRole('button', {name:label}).hasAttribute('disabled')).toBe(false));
    fireEvent.click(screen.getByRole('button', {name:label}));
  }
  await screen.findByRole('region', { name: '搭建循环工作台' });
  await screen.findByRole('button',{name:'重试保存阅读进度'}); act(()=>leave('failed-close'));
  await waitFor(()=>expect(departures['failed-close']).toBe(false));
  writeFails=false; fireEvent.click(screen.getByRole('button',{name:'重试保存阅读进度'})); await waitFor(()=>expect(screen.queryByRole('button',{name:'重试保存阅读进度'})).toBeNull());
  act(()=>leave('retried-close')); await waitFor(()=>expect(departures['retried-close']).toBe(true));
  fireEvent.click(screen.getByRole('button', { name: '运行设置' }));
  const budget = screen.getByLabelText('模型调用次数', { exact: true });
  for (const phase of ['unknown', 'running', 'stopping', 'confirming', 'saveFailed']) {
    authority.state = { ...authority.state, phase, canEdit: false, canStart: false, canDeliver: false };
    await act(async () => ui.rerender(<WorkspaceApp {...props} />));
    expect(budget.hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: /^LLM Call/ }).hasAttribute('disabled')).toBe(true);
  }
  authority.state = { ...authority.state, phase: 'paused', canEdit: true, canStart: true, canDeliver: true };
  await act(async () => ui.rerender(<WorkspaceApp {...props} />));
  expect(budget.hasAttribute('disabled')).toBe(false);
  expect(screen.getByRole('button', { name: /^LLM Call/ }).hasAttribute('disabled')).toBe(false);
  expect(create).toHaveBeenCalledOnce();
});
