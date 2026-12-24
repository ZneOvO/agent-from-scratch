// @vitest-environment jsdom
// 三栏的会话页（docs/plans/learner-experience/session-page-spec.md）：跑着的时候说什么、一个在跑一个在看、看每次递给她什么、看那次走了哪几张。
import 'fake-indexeddb/auto';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { gate } from '../../../tests/fixtures/level05/page';
import { READ, at, failure, open } from './session-open';

const chat = () => screen.getByRole('region', { name: '对话' }).textContent ?? '', page = () => document.querySelector('.session-workspace')!.textContent ?? '';
const row = (name: string) => within(screen.getByRole('navigation', { name: '会话名单' })).getByRole('button', { name: new RegExp(`^${name}`) });
const press = async (name: string) => { const button = await screen.findByRole('button', { name }); await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false)); await act(async () => { fireEvent.click(button); }); };

describe('三栏的会话页', () => {
  it('跑完：您说的、她做的、她说的，一条一条排着；“看每次递给她什么”一次一次地看，哪里都没有 JSON、没有运行编号', async () => {
    const { run, write, ended, archive } = await open(at(2), 2, { steps: [READ, { text: '**寄信笔记**：先称重。' }] }); write('整理一份笔记'); await run(); await ended(1);
    await waitFor(() => expect(chat()).toContain('寄信笔记')); expect(chat()).toMatch(/整理一份笔记.*读了《Actual material》.*寄信笔记：先称重。/s); expect(document.querySelector('.chat-hers strong')).toBeTruthy();
    await press('看每次递给她什么'); const dialog = screen.getByRole('dialog', { name: '每次递给她什么' }), blocks = () => [...dialog.querySelectorAll('.request-blocks > li')].map(item => item.getAttribute('data-kind'));
    expect(within(dialog).getAllByRole('button', { name: /^第 \d 次/ }).map(item => item.textContent)).toEqual(['第 1 次', '第 2 次']); expect(blocks()).toEqual(['system', 'user']);
    fireEvent.click(within(dialog).getByRole('button', { name: '第 2 次' })); expect(blocks()).toEqual(['system', 'user', 'tool']);
    expect(page()).not.toContain('{"'); expect(page()).not.toContain(archive().reports[0]!.runId); expect(dialog.textContent).not.toContain('开发信息');
    fireEvent.click(within(dialog).getByRole('button', { name: '关闭' })); expect(screen.queryByRole('dialog')).toBeNull();
  }, 30_000);

  it('跑到一半存一段对话的时候，顶栏照写“正在运行”，对话底下也不说在存；跑完了才写“正在收尾”', async () => {
    const { run, write, ended, page: fixture } = await open(at(2), 2, { steps: [READ, { text: '答' }] }), seen = new Set<string>(); write('整理一份笔记');
    const watch = new MutationObserver(() => { const status = fixture.run()?.status ?? '', words = document.querySelector('.session-status strong')!.textContent, doing = document.querySelector('.chat-doing')?.textContent ?? ''; if (status === 'running') { if (words !== '正在运行') seen.add(words!); if (doing.includes('存好')) seen.add(doing); } }); watch.observe(document.body, { subtree: true, childList: true, characterData: true });
    await run(); await ended(1); watch.disconnect(); expect([...seen]).toEqual([]);
  }, 30_000);

  it('A 在跑、看着 B：说清楚在跑的是谁，B 还能写、能存，A 说的话不会串到 B 里；切回 A，她说的都在', async () => {
    const hold = gate(), { run, write, box, page: fixture, ended } = await open(at(2), 2, { steps: [{ text: 'A 的笔记写好了' }], beforeModel: () => hold.wait }); write('整理一份笔记'); await run();
    await waitFor(() => expect(within(row('A')).getByRole('img', { name: '正在运行' })).toBeTruthy());
    // 停在会话页，“接线”旁边亮一个点。
    expect(screen.getByRole('tab', { name: /^会话/ }).getAttribute('aria-selected')).toBe('true'); await waitFor(() => expect(within(screen.getByRole('tab', { name: /^接线/ })).getByRole('img', { name: '这次运行可以看亮灯' })).toBeTruthy());
    await waitFor(() => expect(chat()).toContain('她在想')); expect(screen.getByRole('button', { name: '停止' })).toBeTruthy(); expect(screen.queryByRole('button', { name: '开始运行' })).toBeNull();
    await act(async () => { fireEvent.click(row('B')); }); await waitFor(() => expect(row('B').getAttribute('aria-pressed')).toBe('true'));
    expect(chat()).not.toContain('整理一份笔记'); expect(page()).toContain('A 正在跑，等它跑完'); expect((screen.getByRole('button', { name: '开始运行' }) as HTMLButtonElement).disabled).toBe(true); expect(box().disabled).toBe(false);
    write('做一份时刻表'); await press('先存着，不运行'); await waitFor(() => expect(document.querySelector('.session-waiting')?.textContent).toContain('做一份时刻表'));
    hold.release(); await waitFor(() => expect(fixture.control.getSnapshot().archives.find(item => item.session.name === 'A')!.reports).toHaveLength(1)); expect(chat()).not.toContain('A 的笔记写好了'); expect(document.querySelector('.session-waiting')?.textContent).toContain('点“开始运行”就跑这条');
    await act(async () => { fireEvent.click(row('A')); }); await waitFor(() => expect(chat()).toContain('A 的笔记写好了')); expect(chat()).not.toContain('做一份时刻表'); await ended(1);
  }, 30_000);

  it('跑着的时候，同一个框写补充、写下一件，点哪个按钮就按哪种发', async () => {
    const hold = gate(), { run, write, box, archive, ended } = await open(at(5), 5, { steps: [{ text: '答一' }, { text: '答二' }, { text: '答三' }], beforeModel: () => hold.wait }); write('整理一份笔记'); await run();
    const running = async () => (await screen.findByLabelText('后续任务文本')) as HTMLTextAreaElement; await running(); expect(screen.queryByLabelText('补充文本')).toBeNull();
    write('只留四道题', '后续任务文本'); await press('补充'); await waitFor(async () => expect((await running()).value).toBe(''));
    write('再出一份自测卷', '后续任务文本'); await press('排队'); await waitFor(() => expect(archive().inputs.map(item => `${item.kind} ${item.text}`)).toEqual(['initial 整理一份笔记', 'supplement 只留四道题', 'followUp 再出一份自测卷']));
    await waitFor(() => expect([...document.querySelectorAll('.session-waiting-row')].map(item => item.textContent)).toEqual([expect.stringContaining('补充，等她看只留四道题'), expect.stringContaining('排队中再出一份自测卷')]));
    hold.release(); await ended(2); await waitFor(() => expect(document.querySelectorAll('.session-waiting-row')).toHaveLength(0)); expect(chat()).toMatch(/整理一份笔记.*只留四道题.*再出一份自测卷/s); await waitFor(() => expect(box()).toBeTruthy()); expect(failure()).toBeNull();
  }, 30_000);

  it('第一次叫她就失败：您说的那句一直在，刷新、再跑都在；点一下填回框里，框里原来写着的能换回来', async () => {
    const { run, write, box, ended, page: fixture } = await open(at(2), 2, { steps: [{ status: 401 }, { text: '答' }] }); write('整理一份笔记'); await run(); await ended(1); await waitFor(() => expect(failure()).toContain('这次没跑完'));
    // 最后的结果存完，对话底下那行“正在存”才收走。
    await waitFor(() => expect(chat()).toMatch(/^整理一份笔记填回输入框这次没跑完/)); expect(document.querySelectorAll('.chat-mine')).toHaveLength(1);
    // 和刷新一样：重新读一遍存档，最近那次运行也不在手边了。
    await act(async () => { await fixture.control.recover(); }); await waitFor(() => expect(chat()).toMatch(/^整理一份笔记/));
    // 上一关的页面还藏在底下，也有一个输入框：光标要落在这一关的。
    const earlier = document.createElement('div'); earlier.hidden = true; earlier.innerHTML = '<div class="session-write"><textarea></textarea></div>'; document.body.prepend(earlier);
    write('换一件事'); await press('填回输入框'); earlier.remove(); expect(box().value).toBe('整理一份笔记'); expect(document.activeElement).toBe(box()); fireEvent.click(screen.getByRole('button', { name: '换回我写的' })); expect(box().value).toBe('换一件事');
    await run(); await ended(2); await waitFor(() => expect(chat()).toMatch(/^整理一份笔记填回输入框这次没跑完.*换一件事.*答/s)); expect(document.querySelectorAll('.chat-mine')).toHaveLength(2);
  }, 30_000);

  it('跑过以后换了方案：“看这次走了哪几张”打开的是那次的方案，只能看；能回到现在的', async () => {
    const { run, write, ended } = await open(at(2), 2, { steps: [{ text: '答' }] }); write('整理一份笔记'); await run(); await ended(1); await waitFor(() => expect(chat()).toContain('答'));
    // 改一处设置，这次的方案就不是现在的了。
    fireEvent.click(await screen.findByRole('button', { name: '运行设置' })); fireEvent.change(screen.getByRole('combobox', { name: '模型调用次数' }), { target: { value: '5' } }); fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '关闭' }));
    fireEvent.click(screen.getByRole('tab', { name: '会话' })); await press('看这次走了哪几张'); expect(screen.getByRole('tab', { name: '接线' }).getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByRole('button', { name: '改回这个方案' })).toBeTruthy(); await press('回到现在的'); expect(screen.queryByRole('button', { name: '改回这个方案' })).toBeNull();
  }, 30_000);

  /** 跑一次，改一处设置，再打开那次的方案看。 */
  const seeOld = async ({ run, write, ended }: Awaited<ReturnType<typeof open>>) => {
    write('整理一份笔记'); await run(); await ended(1); await waitFor(() => expect(chat()).toContain('看这次走了哪几张'));
    fireEvent.click(await screen.findByRole('button', { name: '运行设置' })); fireEvent.change(screen.getByRole('combobox', { name: '模型调用次数' }), { target: { value: '5' } }); fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '关闭' }));
    await press('看这次走了哪几张'); expect(await screen.findByRole('button', { name: '改回这个方案' })).toBeTruthy();
  };
  const seesNow = () => { fireEvent.click(screen.getByRole('tab', { name: /^接线/ })); expect(screen.queryByRole('button', { name: '改回这个方案' })).toBeNull(); expect(document.querySelector('.session-wiring [data-add]')).toBeTruthy(); };
  it('看着旧方案就去再跑一次：接线页回到现在的', async () => {
    const now = await open(at(2), 2, { steps: [{ text: '答' }, { text: '答二' }] }); await seeOld(now); fireEvent.click(screen.getByRole('tab', { name: '会话' })); now.write('再来一份'); await now.run(); await now.ended(2); seesNow();
  }, 30_000);
  it('看着旧方案就进下一个任务：接线页回到现在的', async () => {
    const now = await open(at(2), 2, { steps: [{ text: '答' }] }, undefined, { fields: { sessionGuide: { task: 2, looked: [], skipped: [], did: true, finished: false } } }); await seeOld(now); await press('下一个任务：接着上次办'); seesNow();
  }, 30_000);
  it('看着旧方案就点“帮我做这一步”接线：接线页回到现在的，这一步真的接上了', async () => {
    const now = await open(at(1), 2, { steps: [{ text: '答' }] }, undefined, { demo: true, fields: { sessionGuide: { task: 2, looked: [], skipped: [], finished: false } } }); await seeOld(now); await press('帮我做这一步'); seesNow(); await waitFor(() => expect(document.querySelectorAll('.canvas-node[data-node-id]').length).toBeGreaterThan(0)); await waitFor(() => expect(document.querySelector('.guide-announce')!.textContent).toContain('回信寄出去之前，也记一笔'));
  }, 30_000);
});
