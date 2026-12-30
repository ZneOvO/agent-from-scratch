// @vitest-environment jsdom
// 第八关的记忆页：显示来源和状态，手改记来源，划掉收进“已作废”，全部清空要确认，运行中锁住。本子是真的浏览器存储。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { MemorySource } from '@agent-learning/contracts';
import { MemoryPanel, memorySourceText, memoryTime } from '../src/levels/session/level-08/MemoryPanel';
import { MemoryStore } from '../src/workspace/memory-store';

afterEach(cleanup);
const AT = new Date(2026, 11, 17, 14, 5).toISOString(), LATER = new Date(2026, 11, 17, 15, 30).toISOString();
const run = (quote: string): MemorySource => ({ by: 'run', sessionId: 's2', runId: 'r1', quote, at: AT });
async function fresh(...contents: string[]) {
  const store = new MemoryStore(`memory-${crypto.randomUUID()}`), workspaceId = crypto.randomUUID();
  for (const content of contents) await store.apply(workspaceId, { kind: 'remember', content, source: run(content) });
  return { store, workspaceId };
}
const label = (sessionId: string) => sessionId === 's2' ? '第 2 个对话' : null;

describe('来源写成一句话', () => {
  it('旧记忆带的是连接编号，来源和打开对话都能按当次运行查找', async () => {
    const { store, workspaceId } = await fresh('回信要短。');
    const opened: string[] = [];
    render(<MemoryPanel store={store} workspaceId={workspaceId} locked={false}
      sessionLabel={id => id === '原会话' ? '第 3 个对话' : null}
      sessionForRun={id => id === 'r1' ? '原会话' : undefined}
      onOpenSession={id => opened.push(id)} />);
    fireEvent.click(await screen.findByRole('button', { name: '去看那个对话' }));
    expect(opened).toEqual(['原会话']);
    expect(screen.getByText(/第 3 个对话/)).toBeTruthy();
  });
  it('对话确实被删时仍显示原话，不显示无效的跳转', async () => {
    const { store, workspaceId } = await fresh('回信要短。');
    render(<MemoryPanel store={store} workspaceId={workspaceId} locked={false}
      sessionLabel={() => null} sessionForRun={() => undefined} onOpenSession={() => {}} />);
    expect(await screen.findByText(/站长原话：回信要短/)).toBeTruthy();
    expect(screen.getByText(/原对话已不在这里/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: '去看那个对话' })).toBeNull();
  });
  it('运行里记的：对话、时间、站长原话；记忆页改的：写明是站长改的', () => {
    expect(memoryTime(AT)).toBe('12 月 17 日 14:05');
    expect(memorySourceText(run('一封回信不超过 80 个字'), label)).toBe('第 2 个对话，12 月 17 日 14:05，站长原话：一封回信不超过 80 个字');
    expect(memorySourceText(run('一封回信不超过 80 个字'))).toBe('一个对话，12 月 17 日 14:05，站长原话：一封回信不超过 80 个字');
    expect(memorySourceText({ by: 'panel', at: LATER })).toBe('站长在记忆页改的，12 月 17 日 15:30');
  });
});

describe('记忆页', () => {
  it('本子是空的：写“还没有记忆”，也没有清空按钮', async () => {
    const { store, workspaceId } = await fresh();
    render(<MemoryPanel store={store} workspaceId={workspaceId} locked={false} />);
    expect(await screen.findByText('还没有记忆。')).toBeTruthy();
    expect(screen.getByText('这里记着的，只有接上“长期记忆”以后才会发给模型。')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '全部清空' })).toBeNull();
  });
  it('每条显示内容、来源、状态；手改以后来源记成记忆页，旧的一版能展开看', async () => {
    const { store, workspaceId } = await fresh('回信开头写“您好”。');
    render(<MemoryPanel store={store} workspaceId={workspaceId} locked={false} sessionLabel={label} now={() => LATER} />);
    const card = within((await screen.findByText('回信开头写“您好”。')).closest('article')!);
    expect(card.getByText('有效')).toBeTruthy(); expect(card.getByText('第 2 个对话，12 月 17 日 14:05，站长原话：回信开头写“您好”。')).toBeTruthy();
    fireEvent.click(card.getByRole('button', { name: '改' }));
    fireEvent.change(card.getByLabelText('内容'), { target: { value: '回信开头先写客人的称呼，再写“您好”。' } });
    fireEvent.click(card.getByRole('button', { name: '保存' }));
    expect((await screen.findByRole('status')).textContent).toBe('改好了：m1');
    expect(screen.getByText('站长在记忆页改的，12 月 17 日 15:30')).toBeTruthy();
    expect(screen.getByText('以前的 1 版')).toBeTruthy();
    expect((await store.read(workspaceId)).entries[0]).toMatchObject({ content: '回信开头先写客人的称呼，再写“您好”。', source: { by: 'panel' }, history: [{ content: '回信开头写“您好”。' }] });
  });
  it('改得不对不收，照实说原因', async () => {
    const { store, workspaceId } = await fresh('回信开头写您好');
    render(<MemoryPanel store={store} workspaceId={workspaceId} locked={false} />);
    fireEvent.click(await screen.findByRole('button', { name: '改' }));
    fireEvent.change(screen.getByLabelText('内容'), { target: { value: '站长的密码是 1234' } });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    expect((await screen.findByRole('status')).textContent).toBe('这像是密码或 key，不记。');
    expect((await store.read(workspaceId)).entries[0]!.content).toBe('回信开头写您好');
  });
  it('划掉的收进“已作废”，写明谁划的', async () => {
    const { store, workspaceId } = await fresh('回信开头写您好', '信里别写收不收钱');
    render(<MemoryPanel store={store} workspaceId={workspaceId} locked={false} now={() => LATER} />);
    fireEvent.click(within((await screen.findByText('信里别写收不收钱')).closest('article')!).getByRole('button', { name: '划掉' }));
    expect((await screen.findByRole('status')).textContent).toBe('划掉了：m2');
    expect(screen.getByText('有效（1 / 20）')).toBeTruthy(); expect(screen.getByText('已作废（1）')).toBeTruthy();
    expect(screen.getByText('已划掉')).toBeTruthy(); expect(screen.getByText('划掉：站长在记忆页改的，12 月 17 日 15:30')).toBeTruthy();
  });
  it('全部清空要再点一次确认；点“不清空了”什么都不动', async () => {
    const { store, workspaceId } = await fresh('回信开头写您好', '一封不超过八十个字');
    render(<MemoryPanel store={store} workspaceId={workspaceId} locked={false} />);
    fireEvent.click(await screen.findByRole('button', { name: '全部清空' }));
    fireEvent.click(screen.getByRole('button', { name: '不清空了' }));
    expect((await store.read(workspaceId)).entries).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: '全部清空' }));
    fireEvent.click(screen.getByRole('button', { name: '确认清空 2 条' }));
    expect((await screen.findByRole('status')).textContent).toBe('清空了，原来有 2 条。');
    expect(await screen.findByText('还没有记忆。')).toBeTruthy();
    expect((await store.read(workspaceId)).log.at(-1)).toMatchObject({ action: 'clear', count: 2 });
  });
  it('运行中锁住：只能看，不能改、划、清空', async () => {
    const { store, workspaceId } = await fresh('回信开头写您好');
    render(<MemoryPanel store={store} workspaceId={workspaceId} locked />);
    await screen.findByText('回信开头写您好');
    expect(screen.getByText('正在运行，记忆暂时不能改。')).toBeTruthy();
    for (const name of ['改', '划掉', '全部清空']) expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(true);
  });
  it('存不进浏览器：照实说没存上', async () => {
    const { store, workspaceId } = await fresh('回信开头写您好');
    store.apply = () => Promise.reject(new Error('QuotaExceededError'));
    render(<MemoryPanel store={store} workspaceId={workspaceId} locked={false} />);
    fireEvent.click(await screen.findByRole('button', { name: '划掉' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('没存上：浏览器拒绝了写入。'));
  });
});
