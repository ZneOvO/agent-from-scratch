// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CanvasCredentialPanel } from '../src/components/CanvasCredentialPanel';
import { connectionFixture, dummy, workspaceId } from './connection-fixture';
import { officialConnection } from '../src/credentials/connection-controller';
import type { CanvasCredentialPanelProps } from '../src/components/CanvasCredentialPanel';
import { GREETING } from '../src/credentials/greeting';
import type { Greeting } from '../src/credentials/greeting';
import { useGreeting } from '../src/levels/canvas/use-greeting';
import { useState } from 'react';
afterEach(cleanup);
async function fixture(saved = false) {
  const initial = officialConnection('account-a'), h = connectionFixture(initial, saved ? [initial] : []);
  await h.registry.activate({ workspaceId, sessionId: h.session.sessionId, documentKey: 'ui-test' });
  const controller = h.registry.get('node-a', initial, { savedConnectionId: saved ? initial.id : null, autoRestore: false }); await controller.initialize(h.session.sessionId);
  const commit = vi.fn<CanvasCredentialPanelProps['commit']>(async () => ({ ok: true, controller, isCurrent: () => true }));
  const props: CanvasCredentialPanelProps = { controller, registry: h.registry, commit, prepareImport: async () => controller, releaseImport: async target => { await target.cancelImport(); } };
  return { ...h, controller, props, commit };
}
it('keeps the full form and save in the instance, persists before bind, clears key and preserves other saved files', async () => {
  const h = await fixture(); render(<CanvasCredentialPanel {...h.props} />);
  expect(screen.getByRole('button', { name: '已保存连接' })).toBeTruthy();
  expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false);
  fireEvent.change(screen.getByLabelText('API key'), { target: { value: dummy } }); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: '保存并连接' }));
  await waitFor(() => expect(h.controller.snapshot().ready).toBe(true));
  await waitFor(() => expect(h.bridge.saveConnection).toHaveBeenCalledOnce());
  expect(h.commit).toHaveBeenCalledOnce(); expect((screen.getByLabelText('API key') as HTMLInputElement).value).toBe('');
  expect(document.body.textContent).not.toContain(dummy); expect(h.calls.some(path => path.includes('/runs'))).toBe(false);
});
it('只有这次保存连上了才打对勾；打开一个早就连好的面板、或者保存失败，都不打', async () => {
  const h = await fixture(), done = () => document.querySelector('.ui-done'); const view = render(<CanvasCredentialPanel {...h.props} />);
  expect(done()).toBeNull();
  fireEvent.change(screen.getByLabelText('API key'), { target: { value: dummy } }); fireEvent.click(screen.getByRole('button', { name: '保存并连接' }));
  await waitFor(() => expect(done()?.textContent).toBe('已连接。这里只保存，没有发消息。key 对不对，下次运行就知道。'));
  view.unmount(); render(<CanvasCredentialPanel {...h.props} />); expect(document.querySelector('.connection-phase')!.textContent).toBe('已连接'); expect(done()).toBeNull();
  h.commit.mockResolvedValue({ ok: false, message: 'fixture 保存失败' }); fireEvent.click(screen.getByRole('button', { name: '保存并连接' }));
  await screen.findByText('fixture 保存失败'); expect(done()).toBeNull();
});
it('a failed persistence barrier has no configure/bind/restore authorization side effects', async () => {
  const h = await fixture(); h.commit.mockResolvedValue({ ok: false, message: 'fixture 保存失败' }); render(<CanvasCredentialPanel {...h.props} />);
  const before = [...h.calls]; fireEvent.change(screen.getByLabelText('API key'), { target: { value: dummy } }); fireEvent.click(screen.getByRole('button', { name: '保存并连接' }));
  await screen.findByText('fixture 保存失败'); expect(h.calls).toEqual(before); expect(h.controller.snapshot().ready).toBe(false);
});
it('imports metadata then confirms the original token without configure cancelling it', async () => {
  const h = await fixture(); const view = render(<CanvasCredentialPanel {...h.props} />);
  fireEvent.click(screen.getByText('导入凭据文件')); await screen.findByRole('region', { name: '确认导入' });
  expect(h.bridge.confirmImport).not.toHaveBeenCalled(); expect(h.commit).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('确认导入并连接')); await waitFor(() => expect(h.controller.snapshot().ready).toBe(true));
  expect(h.bridge.cancelImport).not.toHaveBeenCalled(); expect(h.controller.snapshot().connection.endpoint).toBe(h.imported.endpoint); expect(h.commit).toHaveBeenCalledOnce();
  await waitFor(() => expect(screen.queryByRole('region', { name: '确认导入' })).toBeNull());
  const snapshot = h.controller.snapshot(), refs = [...h.references.entries()], calls = [...h.calls]; view.unmount();
  expect(h.controller.snapshot()).toBe(snapshot); expect([...h.references.entries()]).toEqual(refs); expect(h.calls).toEqual(calls);
  render(<CanvasCredentialPanel {...h.props} />); expect(screen.getByRole('status').textContent).not.toContain('取消');
  await act(() => h.controller.exportFile()); expect(h.bridge.exportConnection).toHaveBeenCalledWith(expect.objectContaining({ token: refs[0]![0] }));
});
it('the remember checkbox reads autoRestore even when the file still exists, and unbind persists false first', async () => {
  const h = await fixture(true); await h.registry.list(); render(<CanvasCredentialPanel {...h.props} />);
  expect(h.controller.snapshot().remembered).toBe(false); expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false);
  fireEvent.change(screen.getByLabelText('选择已保存连接'), { target: { value: 'account-a' } }); fireEvent.click(screen.getByRole('button', { name: '保存并连接' }));
  await waitFor(() => expect(h.controller.snapshot().ready).toBe(true));
  await act(() => h.controller.remember(false)); expect(h.controller.snapshot().remembered).toBe(true); expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: '断开这个组件' })); await waitFor(() => expect(h.controller.snapshot().ready).toBe(false));
  expect(h.commit.mock.lastCall?.[0].preference.autoRestore).toBe(false); expect(h.savedItems.has('account-a')).toBe(true);
});
it('does not discard an unsubmitted endpoint on polling and closes with the shared handle still alive', async () => {
  const h = await fixture(), view = render(<CanvasCredentialPanel {...h.props} />);
  fireEvent.change(screen.getByLabelText('服务地址'), { target: { value: 'https://unfinished.example' } }); await act(() => h.controller.refreshBinding());
  expect((screen.getByLabelText('服务地址') as HTMLInputElement).value).toBe('https://unfinished.example'); view.unmount(); await waitFor(() => expect(h.controller.snapshot().busy).toBe(false)); await act(() => h.controller.bind(dummy, false)); expect(h.controller.snapshot().ready).toBe(true);
});
const field = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;
const choose = (service: string) => fireEvent.change(screen.getByLabelText('模型服务'), { target: { value: service } });
it('choosing a service fills in its address, asks for the model name and drops a key typed for another service', async () => {
  const h = await fixture(); render(<CanvasCredentialPanel {...h.props} />);
  expect(field('模型服务')).toBe('deepseek'); expect(screen.queryByText(/这个服务还没有试过/)).toBeNull();
  fireEvent.change(screen.getByLabelText('API key'), { target: { value: dummy } });
  choose('Kimi');
  expect([field('服务地址'), field('模型名称'), field('API key')]).toEqual(['https://api.moonshot.cn/v1', '', '']);
  expect(screen.getByText(/这个服务还没有试过/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText('API key'), { target: { value: dummy } }); fireEvent.click(screen.getByRole('button', { name: '保存并连接' }));
  await screen.findByText(/还没有填模型名称/); expect(h.commit).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('模型名称'), { target: { value: 'kimi-model' } }); fireEvent.change(screen.getByLabelText('API key'), { target: { value: dummy } }); fireEvent.click(screen.getByRole('button', { name: '保存并连接' }));
  await waitFor(() => expect(h.controller.snapshot().ready).toBe(true));
  expect(h.commit.mock.lastCall![0].connection).toMatchObject({ provider: 'Kimi', endpoint: 'https://api.moonshot.cn/v1', model: 'kimi-model', options: {} });
});
it('picks a thinking mode and effort for any service; turning thinking off or changing service clears the effort', async () => {
  const h = await fixture(); render(<CanvasCredentialPanel {...h.props} />);
  const effort = () => screen.getByLabelText('思考强度') as HTMLSelectElement, pick = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  expect([field('思考模式'), field('思考强度')]).toEqual(['', '']); expect([...effort().options].map(option => option.value)).toEqual(['', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']);
  pick('思考强度', 'high'); pick('思考模式', 'disabled'); expect(effort().value).toBe(''); expect(effort().disabled).toBe(true);
  pick('思考模式', 'enabled'); pick('思考强度', 'max'); choose('OpenAI'); expect([field('思考模式'), field('思考强度')]).toEqual(['', '']);
  // OpenAI 有一条自己的提醒。
  expect(screen.getByText(/只给摘要/)).toBeTruthy();
  choose('Kimi'); expect(screen.queryByText(/只给摘要/)).toBeNull(); pick('思考模式', 'enabled'); pick('思考强度', 'high');
  pick('模型名称', 'kimi-model'); pick('API key', dummy); fireEvent.click(screen.getByRole('button', { name: '保存并连接' }));
  await waitFor(() => expect(h.controller.snapshot().ready).toBe(true));
  expect(h.commit.mock.lastCall![0].connection.options).toEqual({ thinking: 'enabled', reasoningEffort: 'high' });
});
it('both verified services come back complete, and going back to DeepSeek is the same connection as before', async () => {
  const h = await fixture(); render(<CanvasCredentialPanel {...h.props} />);
  choose('commandcode');
  expect([field('服务地址'), field('模型名称'), field('思考模式')]).toEqual(['https://api.commandcode.ai/provider/v1', 'deepseek/deepseek-v4.1-flash', '']);
  choose('Kimi'); choose('deepseek');
  fireEvent.change(screen.getByLabelText('API key'), { target: { value: dummy } }); fireEvent.click(screen.getByRole('button', { name: '保存并连接' }));
  await waitFor(() => expect(h.controller.snapshot().ready).toBe(true));
  expect(h.commit.mock.lastCall![0].connection).toEqual(officialConnection('account-a'));
});
it('the chosen service follows a typed address, and “其他” leaves the address to the learner', async () => {
  const h = await fixture(); render(<CanvasCredentialPanel {...h.props} />);
  const type = (value: string) => fireEvent.change(screen.getByLabelText('服务地址'), { target: { value } });
  type('https://api.deepseek.com/v1'); expect(field('模型服务')).toBe('deepseek');
  type('https://models.example/v1'); expect(field('模型服务')).toBe('custom');
  type('https://api.openai.com/v1'); expect(field('模型服务')).toBe('OpenAI');
  choose('custom'); expect([field('模型服务'), field('服务地址'), field('模型名称')]).toEqual(['custom', '', '']);
});
it('retries only encrypted persistence in the same open form, replacing failure with the latest outcome', async () => {
  const h = await fixture();
  vi.mocked(h.bridge.saveConnection).mockRejectedValueOnce(new Error(dummy)).mockRejectedValueOnce(new Error(dummy));
  render(<CanvasCredentialPanel {...h.props} />);
  fireEvent.change(screen.getByLabelText('API key'), { target: { value: dummy } }); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: '保存并连接' }));
  await screen.findByText('已连接，但“记住连接”没保存成功。可以点“重试记住连接”。');
  const binding = h.controller.snapshot().binding, connection = h.controller.snapshot().connection;
  const selects = h.calls.filter(path => path.endsWith('/connection')).length;
  fireEvent.click(screen.getByText('重试记住连接'));
  await waitFor(() => expect(h.bridge.saveConnection).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.getByText('重试记住连接').hasAttribute('disabled')).toBe(false));
  expect(screen.getByRole('status').textContent).toContain('没保存成功');
  fireEvent.click(screen.getByText('重试记住连接'));
  await waitFor(() => expect(h.controller.snapshot().remembered).toBe(true));
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('已记住连接'));
  expect(screen.queryByText('重试记住连接')).toBeNull(); expect(screen.getByRole('status').textContent).not.toContain('没保存成功');
  expect(h.controller.snapshot().binding).toEqual(binding);
  expect(h.controller.snapshot().connection).toEqual({ ...connection, id: expect.stringMatching(/^saved-/) });
  expect(h.calls.filter(path => path.endsWith('/connection')).length).toBe(selects); expect(h.commit).toHaveBeenCalledOnce();
});
it('closing and reopening borrowed A/B handles preserves messages and authorizations without cancelling imports', async () => {
  const h = await fixture(); const b = h.registry.get('node-b', officialConnection('account-b'), { savedConnectionId: null, autoRestore: false });
  await b.initialize(h.session.sessionId); await h.controller.bind(dummy, false); await b.bind(dummy + '-b', false);
  const aState = h.controller.snapshot(), bState = b.snapshot(), calls = [...h.calls];
  const aView = render(<CanvasCredentialPanel {...h.props} />); aView.unmount();
  const bView = render(<CanvasCredentialPanel {...h.props} controller={b} />); bView.unmount();
  render(<CanvasCredentialPanel {...h.props} />);
  await waitFor(() => expect(h.bridge.listConnections).toHaveBeenCalled());
  expect(screen.getByRole('status').textContent).not.toContain('取消');
  expect(h.controller.snapshot()).toBe(aState); expect(b.snapshot()).toBe(bState); expect(h.calls).toEqual(calls);
  expect(h.bridge.cancelImport).not.toHaveBeenCalled();
});
it('closing while preparing an import never opens a picker after the form is gone', async () => {
  const h = await fixture(); let release!: () => void; const gate = new Promise<void>(done => { release = done; });
  h.props.prepareImport = vi.fn(async () => { await gate; return h.controller; });
  const view = render(<CanvasCredentialPanel {...h.props} />); fireEvent.click(screen.getByText('导入凭据文件')); view.unmount();
  await act(async () => { release(); await gate; });
  expect(h.bridge.importConnection).not.toHaveBeenCalled(); expect(h.controller.snapshot().message).not.toContain('取消');
});
it('closing the form while an ordinary binding is in flight does not cancel it', async () => {
  const h = await fixture(); let release!: () => void; const gate = new Promise<void>(done => { release = done; }); const bind = h.canvas.bind;
  vi.spyOn(h.canvas, 'bind').mockImplementationOnce(async (...args) => { await gate; return bind(...args); });
  const view = render(<CanvasCredentialPanel {...h.props} />);
  fireEvent.change(screen.getByLabelText('API key'), { target: { value: dummy } }); fireEvent.click(screen.getByRole('button', { name: '保存并连接' }));
  await waitFor(() => expect(h.canvas.bind).toHaveBeenCalledOnce()); view.unmount();
  await act(async () => { release(); await gate; }); await waitFor(() => expect(h.controller.snapshot().ready).toBe(true));
  expect(h.controller.snapshot().message).not.toContain('取消'); expect(h.bridge.cancelImport).not.toHaveBeenCalled();
});

// 第一关任务 1：“保存并连接”接着打一次招呼（level-01-redesign-spec.md 第四节）。别的任务、别的关只保存。
describe('接电话线时打一次招呼', () => {
  const trouble = (code: string) => ({ ok: false as const, diagnostics: [{ code, message: '服务商的说明', source: 'provider' as const, severity: 'error' as const, path: [], retryable: false }] });
  async function desk(on = true) {
    const h = await fixture(), saved: (Greeting | null)[] = [];
    function Page() {
      const [said, setSaid] = useState<Greeting | null>(null), { desk, missed, reading } = useGreeting({ on, said, demo: false, save: value => { saved.push(value); setSaid(value); } });
      return <><CanvasCredentialPanel {...h.props} greeting={desk} /><p data-testid="missed">{missed ? `${missed.diagnostics[0]!.code}${missed.again ? ' 又一次' : ''}` : reading ? '在读回复' : ''}</p></>;
    }
    render(<Page />);
    return { ...h, saved, phase: () => document.querySelector('.connection-phase')!.textContent, status: () => screen.getByRole('status').textContent, missed: () => screen.getByTestId('missed').textContent, calls: (path: string) => h.calls.filter(item => item.endsWith(path)).length };
  }
  const key = (value = dummy) => fireEvent.change(screen.getByLabelText('API key'), { target: { value } }), press = () => fireEvent.click(screen.getByRole('button', { name: '保存并连接' }));

  it('点之前就说会打招呼、花一点点话费；打通了才算接通，显示模型真的回的话和是哪个型号', async () => {
    const h = await desk(); expect(document.querySelector('.connection-actions')!.textContent).toContain(`点下去会打一次招呼：“${GREETING}”，花一点点话费。`);
    key(); press(); await waitFor(() => expect(h.status()).toBe('打通了，对方回话了。'));
    expect(h.calls('/connection-greet')).toBe(1); expect(h.phase()).toBe('已连接'); expect(document.querySelector('.ui-done')).toBeTruthy(); expect(h.missed()).toBe('在读回复');
    expect(document.body.textContent).toContain('听得到，您请说。'); expect(document.body.textContent).toContain('这是 fixture-model 回的。'); expect(h.saved).toEqual([{ reply: '听得到，您请说。', model: 'fixture-model' }]);
  });
  it('key 不对：不说已连接，也不打对勾；重新填好再点一次，红的先收掉，再打一次', async () => {
    const h = await desk(); h.phone.answer = trouble('CREDENTIAL_INVALID'); key(); press();
    await waitFor(() => expect(h.phase()).toBe('key 不对')); expect(h.status()).toContain('没打通'); expect(document.querySelector('.ui-done')).toBeNull(); expect(document.body.textContent).not.toContain('已连接'); expect(h.missed()).toBe('CREDENTIAL_INVALID'); expect(h.saved).toEqual([]);
    // 同样的毛病第二次，说一声“又一次”。
    key('wrong-again'); press(); await waitFor(() => expect(h.missed()).toBe('CREDENTIAL_INVALID 又一次'));
    let ring = () => {}; const gate = new Promise<void>(resolve => { ring = resolve; }), dial = h.canvas.greet; vi.spyOn(h.canvas, 'greet').mockImplementation(async target => { await gate; return dial(target); });
    h.phone.answer = { ok: true, reply: '在的。', model: 'fixture-model' }; key('right-one'); press();
    await waitFor(() => expect(h.status()).toBe('正在打招呼，等对方回话…')); expect(h.missed()).toBe(''); expect(h.phase()).toBe('处理中');
    await act(async () => { ring(); }); await waitFor(() => expect(h.phase()).toBe('已连接')); expect(h.missed()).toBe('在读回复'); expect(document.body.textContent).toContain('在的。');
  });
  it('余额不够、忙、连不上：key 不用重新填，再点一次就再打一次；回过话以后重新保存，旧的回复先收掉', async () => {
    const h = await desk(); h.phone.answer = trouble('BALANCE_INSUFFICIENT'); key(); press(); await waitFor(() => expect(h.phase()).toBe('没打通')); expect(h.calls('/connection-bind')).toBe(1);
    h.phone.answer = { ok: true, reply: '在的。', model: 'fixture-model' }; press(); await waitFor(() => expect(h.phase()).toBe('已连接')); expect(h.calls('/connection-bind')).toBe(1); expect(h.calls('/connection-greet')).toBe(2);
    h.phone.answer = trouble('PROVIDER_RATE_LIMIT'); press(); await waitFor(() => expect(h.phase()).toBe('没打通')); expect(document.body.textContent).not.toContain('在的。'); expect(h.saved).toEqual([{ reply: '在的。', model: 'fixture-model' }, null]);
  });
  it('过了任务 1 再重新连接：只保存，不发消息', async () => {
    const h = await desk(false); expect(document.querySelector('.connection-actions')!.textContent).toContain('这里只保存，不发消息。'); key(); press();
    await waitFor(() => expect(h.phase()).toBe('已连接')); expect(h.calls('/connection-greet')).toBe(0); expect(h.saved).toEqual([]);
  });
});
