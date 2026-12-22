// @vitest-environment jsdom
// 不默认填 DeepSeek，和模型连接的逐栏介绍（docs/plans/browser-only/guide-popups-spec.md 第四节）。
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CanvasCredentialPanel } from '../src/components/CanvasCredentialPanel';
import type { CanvasCredentialPanelProps } from '../src/components/CanvasCredentialPanel';
import { officialConnection, unsetConnection } from '../src/credentials/connection-controller';
import { DemoContext, demoEntry } from '../src/demo/entry';
import { API_DOCS } from '../src/levels/canvas/lookup';
import { COACH_SEEN_KEY, DEMO_COACH_SEEN_KEY } from '../src/ui/coach-tour';
import { connectionFixture, dummy, workspaceId } from './connection-fixture';

beforeEach(() => { localStorage.clear(); HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; }; });
afterEach(cleanup);

async function open({ chosen = false, demo = false } = {}) {
  const initial = chosen ? officialConnection('mine') : unsetConnection('mine'), h = connectionFixture(initial, []);
  await h.registry.activate({ workspaceId, sessionId: h.session.sessionId, documentKey: 'tour' });
  const controller = h.registry.get('node-a', initial, { savedConnectionId: null, autoRestore: false }); await controller.initialize(h.session.sessionId);
  const commit = vi.fn<CanvasCredentialPanelProps['commit']>(async () => ({ ok: true, controller, isCurrent: () => true }));
  const props: CanvasCredentialPanelProps = { controller, registry: h.registry, commit, prepareImport: async () => controller, releaseImport: async () => {} };
  const page = () => <DemoContext.Provider value={demoEntry(demo, '/learn/')}><div onKeyDown={onKeyDown}><CanvasCredentialPanel {...props} /></div></DemoContext.Provider>, onKeyDown = vi.fn();
  const view = render(page());
  return { controller, commit, onKeyDown, close: view.unmount, reopen: () => render(page()) };
}
const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const type = (label: string, value: string) => fireEvent.change(field(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const bubble = () => document.querySelector('.coach-bubble');
const seen = (key: string) => JSON.parse(localStorage.getItem(key) ?? '[]') as string[];

it('正式模式里一家都没选：三栏空着，没选就保存会说先选哪家', async () => {
  const { commit } = await open();
  expect([field('模型服务').value, field('模型名称').value, field('服务地址').value]).toEqual(['', '', '']);
  expect(screen.getByRole('option', { name: '请选一家' })).toBeTruthy(); expect(field('模型名称').placeholder).toBe('先选模型服务');
  expect(document.body.textContent).toContain('先选一家模型服务，再填 key。'); expect(document.body.textContent).not.toContain('unset'); expect(screen.queryByRole('region', { name: '信任服务地址' })).toBeNull();
  fireEvent.click(screen.getByText('还没有 API key？')); expect(document.body.textContent).toContain('先选一家模型服务，再到它的开放平台登录');
  type('API key', dummy); press('保存并连接'); await screen.findByText('没有保存：先选一家模型服务。'); expect(commit).not.toHaveBeenCalled();
});
it('选 DeepSeek 自动填好地址和型号，选别家只填地址；选好以后不再有“请选一家”', async () => {
  const { controller, commit } = await open();
  type('模型服务', 'Kimi'); expect(screen.getByRole('status').textContent).toBe('填好 key，点“保存并连接”。'); expect([field('模型名称').value, field('服务地址').value]).toEqual(['', 'https://api.moonshot.cn/v1']); expect(screen.queryByRole('option', { name: '请选一家' })).toBeNull();
  fireEvent.click(screen.getByText('还没有 API key？')); expect(document.body.textContent).toContain('到 Kimi 的开放平台登录');
  type('模型服务', 'deepseek'); expect([field('模型名称').value, field('服务地址').value]).toEqual(['deepseek-flash', 'https://api.deepseek.com']);
  type('API key', dummy); press('保存并连接'); await waitFor(() => expect(controller.snapshot().ready).toBe(true));
  expect(commit.mock.lastCall![0].connection).toMatchObject({ provider: 'deepseek', endpoint: 'https://api.deepseek.com', model: 'deepseek-flash' });
});
it('没选服务、直接手填地址，算“其他”', async () => {
  await open(); type('服务地址', 'https://models.example/v1'); expect(field('模型服务').value).toBe('custom');
});
it('“清空，重新选”回到一家都没选', async () => {
  await open({ chosen: true }); expect(field('模型服务').value).toBe('deepseek');
  press('清空，重新选'); expect([field('模型服务').value, field('模型名称').value, field('服务地址').value]).toEqual(['', '', '']);
});
it('第一次打开自动出，不抢焦点；一栏一栏往下翻，指到哪描哪；看完就记住，再打开不出', async () => {
  const panel = await open(), lit = () => document.querySelector('[data-coached]')?.getAttribute('data-coach');
  expect(bubble()?.textContent).toContain('1 / 5'); expect(bubble()?.textContent).toContain('选您有账号的那家'); expect(bubble()?.contains(document.activeElement)).toBe(false); expect(lit()).toBe('service');
  expect(screen.queryByRole('button', { name: '上一栏' })).toBeNull();
  for (const [title, key] of [['模型名称', 'model'], ['服务地址', 'endpoint'], ['API key', 'key'], ['保存并连接', 'save']] as const) { press('下一栏'); expect(bubble()?.querySelector('h4')?.textContent).toBe(title); expect(lit()).toBe(key); }
  press('上一栏'); expect(lit()).toBe('key'); press('下一栏');
  // 中途没看完就关掉，不算看过。
  expect(seen(COACH_SEEN_KEY)).toEqual([]);
  press('知道了'); expect(bubble()).toBeNull(); expect(lit()).toBeUndefined(); expect(seen(COACH_SEEN_KEY)).toEqual(['connection']);
  panel.close(); panel.reopen(); expect(bubble()).toBeNull();
  press('逐栏介绍'); expect(bubble()?.textContent).toContain('1 / 5'); expect(document.activeElement?.textContent).toBe('下一栏');
});
it('没看完就关掉设置，下次从头再出；“不看了”就不再出', async () => {
  const panel = await open(); press('下一栏'); panel.close(); expect(bubble()).toBeNull(); expect(document.querySelector('[data-coached]')).toBeNull();
  const again = panel.reopen(); expect(bubble()?.textContent).toContain('1 / 5'); press('不看了'); expect(bubble()).toBeNull();
  again.unmount(); panel.reopen(); expect(bubble()).toBeNull();
});
it('按 Esc 先收气泡，不传给外面的设置面板；再按才轮到它', async () => {
  const { onKeyDown } = await open();
  fireEvent.keyDown(field('API key'), { key: 'Escape' }); expect(bubble()).toBeNull(); expect(onKeyDown).not.toHaveBeenCalled();
  fireEvent.keyDown(field('API key'), { key: 'Escape' }); expect(onKeyDown).toHaveBeenCalledOnce();
});
it('“模型名称”的气泡和问号底下都能点开“API 文档在哪看”：在中间看，关掉回到原来那一栏，填了一半的还在；按 Esc 只关这一层', async () => {
  const { onKeyDown } = await open(), docs = () => screen.queryByRole('dialog', { name: 'API 文档在哪看' }); type('模型服务', 'Kimi'); type('模型名称', 'kimi-');
  expect(screen.queryByRole('button', { name: 'API 文档在哪看' })).toBeNull(); press('下一栏'); press('API 文档在哪看');
  expect([...docs()!.querySelectorAll('a')].map(link => [link.getAttribute('href'), link.target])).toEqual(API_DOCS.map(link => [link.href, '_blank'])); await waitFor(() => expect(bubble()).toBeNull());
  fireEvent.keyDown(docs()!, { key: 'Escape' }); expect(onKeyDown).not.toHaveBeenCalled(); press('知道了'); expect(docs()).toBeNull();
  await waitFor(() => expect(bubble()?.textContent).toContain('2 / 5')); expect(field('模型名称').value).toBe('kimi-'); expect(seen(COACH_SEEN_KEY)).toEqual([]);
  press('不看了'); fireEvent.click(screen.getByRole('button', { name: '说明：模型名称' })); press('API 文档在哪看'); expect(docs()).toBeTruthy(); expect(screen.queryByRole('tooltip')).toBeNull(); press('关闭'); expect(docs()).toBeNull();
});
it('介绍到一半就连上了，气泡自己收起来，也算看过；已经连着的人不自动出', async () => {
  const panel = await open({ chosen: true }); expect(bubble()).toBeTruthy();
  type('API key', dummy); press('保存并连接'); await waitFor(() => expect(panel.controller.snapshot().ready).toBe(true)); await waitFor(() => expect(bubble()).toBeNull()); expect(seen(COACH_SEEN_KEY)).toEqual(['connection']);
  panel.close(); localStorage.clear(); panel.reopen(); expect(bubble()).toBeNull();
});
it('上面开着别的弹窗时气泡先收着，关了再出来', async () => {
  await open(); const other = document.createElement('dialog'); other.setAttribute('open', ''); document.body.append(other);
  await waitFor(() => expect(bubble()).toBeNull()); act(() => { other.remove(); }); await waitFor(() => expect(bubble()).toBeTruthy());
});
it('演示照旧填好 DeepSeek，气泡说明已经填好；演示里看过，正式模式还出一次；正式模式里看过，演示不再出', async () => {
  const demo = await open({ demo: true }); expect([field('模型服务').value, field('模型名称').value]).toEqual(['deepseek', 'deepseek-flash']);
  expect(bubble()?.textContent).toContain('演示里已经填好。'); expect(document.body.textContent).toContain('演示里不调用真模型，不花钱。'); press('不看了'); expect(seen(DEMO_COACH_SEEN_KEY)).toEqual(['connection']); expect(seen(COACH_SEEN_KEY)).toEqual([]); demo.close();
  const real = await open(); expect(bubble()).toBeTruthy(); press('不看了'); real.close();
  localStorage.removeItem(DEMO_COACH_SEEN_KEY); await open({ demo: true }); expect(bubble()).toBeNull();
});
