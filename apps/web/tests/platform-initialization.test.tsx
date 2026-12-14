// @vitest-environment jsdom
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
import { getCanvasTaskSet } from '../../../packages/levels/src/canvas-tasks';
const authority = vi.hoisted(() => ({ state: { phase: 'unknown', canEdit: false, canStart: false, canDeliver: false, recoveryStage: 'query', error: 'controlled test recovery pending' }, recover: vi.fn(async (): Promise<void> => undefined), flush: vi.fn(async () => undefined) }));
vi.mock('../src/levels/session/lifetime', () => ({ sessionControllerFor: async () => ({ recover: authority.recover, flush: authority.flush, observe() {} }), useSessionState: () => authority.state }));
const closes: (() => Promise<void>)[] = [];
afterEach(async () => { cleanup(); await Promise.all(closes.splice(0).map(close => close())); localStorage.clear(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
it('platform initialization never grants editor permissions over controller recovery, cleanup or save barriers', async () => {
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([new DOMRect(0,0,800,600)] as unknown as DOMRectList);
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ workspaceId: 'a856331e-4904-4d23-a975-724ea947c761' })));
  vi.spyOn(canvasApi, 'workspace').mockResolvedValue({ workspaceId: 'a856331e-4904-4d23-a975-724ea947c761', origin: 'test' });
  vi.spyOn(canvasApi, 'catalog').mockImplementation(async id => ({ taskSet: getCanvasTaskSet(id)!, available: id === 'connect-model', lockedReason: null, teaching: { completedRounds: 0, totalRounds: 1, currentRound: 1, readyForCases: false } }));
  vi.spyOn(canvasApi, 'lastPassed').mockResolvedValue({ completion: null, execution: null });
  vi.spyOn(canvasApi, 'latest').mockResolvedValue({ result: { ok: false, diagnostics: [], inputIdentity: undefined }, run: null });
  const api = new HttpApiClient();
  vi.spyOn(api, 'getSession').mockRejectedValueOnce(new ApiFailure('SESSION_EXPIRED', 'missing', [], 'missing'));
  const create = vi.spyOn(api, 'createSession').mockResolvedValue(fixtureSessionResponse);
  vi.spyOn(api, 'getCourse').mockResolvedValue({ protocolVersion: VERSIONS.api, course: getCourse(VERSIONS.course)! });
  vi.spyOn(api, 'getLevel').mockImplementation(async (id, version) => ({ protocolVersion: VERSIONS.api, level: getLevel(id, version)! }));
  const services = createBrowserWorkspace({ api, databaseName: crypto.randomUUID(), fileAccess: { supported: false, pickOpen: async () => { throw Error('must not read'); }, pickSave: async () => { throw Error('must not save'); } } }); closes.push(() => services.store.close());
  let releaseRecovery = () => {}; const recovery = new Promise<void>(resolve => { releaseRecovery = resolve; });
  authority.recover.mockImplementationOnce(() => recovery);
  let writeFails = true; services.tutorialStore = new TutorialProgressStore({read:async()=>undefined,write:async()=>{if(writeFails)throw Error('quota');}});
  const listeners = new Set<(event: MessageEvent) => void>(), acknowledgements: {requestId:string;ok:boolean}[] = [];
  const receive = (data:unknown) => {for(const listener of listeners) listener(new MessageEvent('message',{data}));};
  vi.stubGlobal('chrome',{webview:{addEventListener:(_type:string,listener:(event:MessageEvent)=>void)=>listeners.add(listener),removeEventListener:(_type:string,listener:(event:MessageEvent)=>void)=>listeners.delete(listener),postMessage:(message:{id:string;method:string;payload:{requestId:string;ok:boolean}})=>{if(message.method==='flush.ack')acknowledgements.push(message.payload);queueMicrotask(()=>receive({v:1,id:message.id,type:'result',ok:true,value:message.method==='tutorial.visibility'?{visible:true}:message.method==='hello'?{workspaceId:'a856331e-4904-4d23-a975-724ea947c761'}:[]}));}}});
  const props = { services, initializeDraft: initializeCourseDraft };
  const ui = render(<WorkspaceApp {...props} />);
  await waitFor(() => expect(screen.getByRole('button', { name: '打开目录' }).hasAttribute('disabled')).toBe(false));
  expect(create).toHaveBeenCalledOnce();
  await screen.findByRole('dialog');
  act(()=>receive({v:1,id:'initial-close',type:'flush'}));
  await act(async()=>{await new Promise(resolve=>setTimeout(resolve,30));}); expect(acknowledgements).toEqual([]);
  await act(async()=>releaseRecovery()); await waitFor(()=>expect(acknowledgements).toContainEqual({requestId:'initial-close',ok:true}));
  expect(authority.flush).toHaveBeenCalled(); // L5 is not mounted, yet its initial recovery participates in close.
  const tutorial = getLevelTutorial('connect-model')!;
  for (const [index, page] of tutorial.intro.entries()) {
    expect(document.querySelector('.tutorial-page')?.getAttribute('data-page-id')).toBe(page.id);
    const video = document.querySelector('.tutorial-player video'); if (video) fireEvent.error(video);
    for (const image of document.querySelectorAll('.tutorial-player img')) fireEvent.load(image);
    const label = index === tutorial.intro.length - 1 ? '开始搭建' : '下一页 →';
    await waitFor(() => expect(screen.getByRole('button', {name:label}).hasAttribute('disabled')).toBe(false));
    fireEvent.click(screen.getByRole('button', {name:label}));
  }
  await screen.findByRole('region', { name: '连接模型工作台' });
  await screen.findByRole('button',{name:'重试保存阅读进度'}); act(()=>receive({v:1,id:'failed-close',type:'flush'}));
  await waitFor(()=>expect(acknowledgements).toContainEqual({requestId:'failed-close',ok:false}));
  writeFails=false; fireEvent.click(screen.getByRole('button',{name:'重试保存阅读进度'})); await waitFor(()=>expect(screen.queryByRole('button',{name:'重试保存阅读进度'})).toBeNull());
  act(()=>receive({v:1,id:'retried-close',type:'flush'})); await waitFor(()=>expect(acknowledgements).toContainEqual({requestId:'retried-close',ok:true}));
  fireEvent.click(screen.getByRole('button', { name: '运行设置' }));
  const budget = screen.getByLabelText('模型调用次数', { exact: true });
  for (const phase of ['unknown', 'running', 'stopping', 'confirming', 'saveFailed']) {
    authority.state = { ...authority.state, phase, canEdit: false, canStart: false, canDeliver: false };
    await act(async () => ui.rerender(<WorkspaceApp {...props} />));
    expect(budget.hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: /^LLM Call/ }).hasAttribute('disabled')).toBe(true);
  }
  authority.state = { ...authority.state, phase: 'paused', canEdit: true, canStart: true, canDeliver: true, recoveryStage: '' };
  await act(async () => ui.rerender(<WorkspaceApp {...props} />));
  expect(budget.hasAttribute('disabled')).toBe(false);
  expect(screen.getByRole('button', { name: /^LLM Call/ }).hasAttribute('disabled')).toBe(false);
  expect(create).toHaveBeenCalledOnce();
});
