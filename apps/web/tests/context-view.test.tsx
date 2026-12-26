// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Message, ModelRequest, ModelResponse } from '@agent-learning/contracts';
import { ContextView, UsageLine } from '../src/context/ContextView';
import type { ContextCall } from '../src/context/ContextView';
import { SHORT_LETTER_TOKENS } from '../src/levels/canvas/lookup';

afterEach(cleanup);
const request = (messages: Message[]): ModelRequest => ({ bindingId: 'model', messages, maxOutputTokens: 100, tools: [], requiredCapabilities: [] });
const user: Message = { role: 'user', content: '读这一页' }, page: Message = { role: 'tool', tool_call_id: 'x', content: '网页正文'.repeat(50) };
const usage = (inputTokens: number, outputTokens: number): ModelResponse['usage'] => ({ inputTokens, outputTokens, totalTokens: null });
const call = (id: string, messages: Message[], value: ModelResponse['usage'], run?: number): ContextCall => ({ id, ...(run ? { run } : {}), read: vi.fn(() => ({ request: request(messages), usage: value, firstRequest: request([user]) })) });

describe('上下文页', () => {
  it('默认停在最新一次，可以往前翻', () => {
    render(<ContextView calls={[call('a', [user], usage(440, 20)), call('b', [user, page], usage(4857, 400))]} />);
    const view = screen.getByRole('region', { name: '上下文' });
    expect(view.textContent).toContain('第 2 次调用，共 2 次'); expect(view.textContent).toContain('4,857 token'); expect(view.textContent).toContain('收到 400 token');
    expect(within(view).getByRole('img').getAttribute('aria-label')).toMatch(/用户消息 .+，工具结果 .+/);
    expect(screen.getByRole('button', { name: '下一次' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '上一次' }));
    expect(view.textContent).toContain('第 1 次调用，共 2 次'); expect(view.textContent).toContain('440 token'); expect(view.textContent).not.toContain('工具结果');
  });
  it('“看这里”指着顶上整块：气泡贴在它外面，不挡“第几次”和前后翻的按钮', () => {
    render(<ContextView calls={[call('a', [user], usage(440, 20)), call('b', [user, page], usage(4857, 400))]} />); const spots = document.querySelectorAll('[data-look="turns"]');
    expect(spots).toHaveLength(1); expect(spots[0]!.textContent).toContain('第 2 次调用，共 2 次'); expect(within(spots[0] as HTMLElement).getByRole('button', { name: '上一次' })).toBeTruthy();
  });
  it('跨多次运行时写明是第几次运行', () => {
    render(<ContextView calls={[call('a', [user], usage(1, 1), 1), call('b', [user], usage(1, 1), 1), call('c', [user], usage(1, 1), 2)]} />);
    expect(screen.getByRole('region').textContent).toContain('第 2 次运行，第 1 次调用，共 1 次');
    fireEvent.click(screen.getByRole('button', { name: '上一次' }));
    expect(screen.getByRole('region').textContent).toContain('第 1 次运行，第 2 次调用，共 2 次');
  });
  it('没翻到的调用不读内容；多了新的一次，没翻过就跟到最新', () => {
    const first = call('a', [user], usage(440, 20)), second = call('b', [user, page], usage(900, 20));
    const { rerender } = render(<ContextView calls={[first]} />); expect(second.read).not.toHaveBeenCalled();
    rerender(<ContextView calls={[first, second]} />); expect(screen.getByRole('region').textContent).toContain('900 token');
  });
  it('翻到以前的一次停在那里；一开跑，就回到最新的，跑着、跑完都跟着最新的走', () => {
    const calls = ['a', 'b', 'c', 'd'].map((id, index) => call(id, [user], usage((index + 1) * 100, 20))), show = (count: number, run: string | null) => <ContextView calls={calls.slice(0, count)} run={run} />, text = () => screen.getByRole('region').textContent;
    const { rerender } = render(show(2, 'run-1')); fireEvent.click(screen.getByRole('button', { name: '上一次' })); expect(text()).toContain('100 token'); rerender(show(3, 'run-1')); expect(text()).toContain('100 token');
    rerender(show(3, 'run-2')); expect(text()).toContain('300 token'); rerender(show(4, 'run-2')); expect(text()).toContain('400 token');
    // 跑着的时候自己又翻回去看，不抢。
    fireEvent.click(screen.getByRole('button', { name: '上一次' })); rerender(show(4, 'run-2')); expect(text()).toContain('300 token');
  });
  it('点一部分，展开它的原文', () => {
    render(<ContextView calls={[call('a', [user, page], usage(900, 20))]} />);
    expect(screen.queryByText(/网页正文/)).toBeNull();
    const part = screen.getByText('工具结果').closest('details')!; part.open = true; fireEvent(part, new Event('toggle'));
    expect(screen.getByText(/网页正文/)).toBeTruthy();
  });
  it('读不出消息的旧记录照实说；没有调用就不显示', () => {
    const { rerender } = render(<ContextView calls={[{ id: 'old', read: () => null }]} />); expect(screen.getByRole('alert').textContent).toContain('旧记录');
    rerender(<ContextView calls={[]} />); expect(screen.queryByRole('region')).toBeNull();
  });
});
describe('用量一行', () => {
  const response = (value: ModelResponse['usage']): ModelResponse => ({ callId: 'c', message: { role: 'assistant', content: '好' }, completion: 'complete', finishReason: 'stop', usage: value });
  it('真实用量直接写，多次调用时写明次数', () => {
    const { rerender } = render(<UsageLine calls={[{ request: request([user]), response: response(usage(350, 51)) }]} />);
    expect(screen.getByTestId('usage-line').textContent).toContain('输入 350 token · 输出 51 token'); expect(screen.getByTestId('usage-line').textContent).not.toContain('次调用');
    rerender(<UsageLine calls={[{ request: request([user]), response: response(usage(350, 51)) }, { request: request([user]), response: response(usage(650, 9)) }]} />);
    expect(screen.getByTestId('usage-line').textContent).toContain('输入 1,000 token · 输出 60 token（2 次调用）');
  });
  it('服务没返回用量时写“约”，并说明是估的', () => {
    render(<UsageLine calls={[{ request: request([user]), response: response(null) }]} />);
    expect(screen.getByTestId('usage-line').textContent).toMatch(/输入 约 3 token.*按字数估的/);
  });
});

describe('“token 用量”的问号', () => {
  const line = () => { HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; }; render(<UsageLine calls={[{ request: request([user]), response: { message: { role: 'assistant', content: '好' }, finishReason: 'stop', usage: usage(47, 202) } as unknown as ModelResponse }]} />); return screen.getByRole('button', { name: '说明：token 用量' }); };
  const more = () => screen.queryByRole('button', { name: SHORT_LETTER_TOKENS.title }), answer = () => screen.queryByRole('dialog', { name: SHORT_LETTER_TOKENS.title });
  it('底下的链接点开“信很短，怎么算几十个 token”，关掉以后说明不会又自己弹出来', () => {
    const mark = line(); expect(more()).toBeNull(); fireEvent.click(mark); fireEvent.click(more()!);
    expect(screen.queryByRole('tooltip')).toBeNull(); for (const words of [SHORT_LETTER_TOKENS.text, ...SHORT_LETTER_TOKENS.more!]) expect(answer()!.textContent).toContain(words);
    fireEvent.click(within(answer()!).getByRole('button', { name: '知道了' })); expect(answer()).toBeNull(); expect(document.activeElement).toBe(mark); expect(screen.queryByRole('tooltip')).toBeNull();
  });
  it('只用键盘也走得到：焦点移到链接上，说明不收；回车点开；按 Esc 收起说明', () => {
    const mark = line(); act(() => mark.focus()); expect(screen.getByRole('tooltip').textContent).toContain('输入也常有几十个'); act(() => more()!.focus()); expect(more()).toBeTruthy();
    fireEvent.keyDown(more()!, { key: 'Escape' }); expect(more()).toBeNull(); expect(document.activeElement).toBe(mark);
    act(() => mark.blur()); act(() => mark.focus()); fireEvent.keyDown(more()!, { key: 'Enter' }); expect(answer()).toBeTruthy();
  });
});
