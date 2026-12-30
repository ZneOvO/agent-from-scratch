// @vitest-environment jsdom
// 对话跟不跟着往下走。jsdom 不排版，高矮由测试给：box 是对话框现在的样子，滚过头就停在底下，和浏览器一样。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import type { SessionArchive } from '@agent-learning/contracts';
import { NoticeView } from '../level-06/Notice';
import { levelFivePage } from '../level-05/page';
import { saidBody } from './chat-items';
import { SaidView } from './ChatParts';
import { SessionChat } from './SessionChat';
import type { ChatRun } from './SessionChat';

it('第五关试写的卷子有几题就说几题。夹了说明或原因不明时不猜题数', () => {
  const say = (raw: string) => <SaidView body={saidBody(raw, levelFivePage.chat)} chat={levelFivePage.chat} />;
  const quiz = '{"questions":[{},{},{}],"answers":[{},{},{}]}', view = render(say(quiz));
  expect(view.container.querySelector('.chat-broken > p')?.textContent).toBe('这份有 3 道题。每份卷子都要有 4 道选择题，每题配一个答案。');
  view.rerender(say('好的，给您卷子。' + quiz)); expect(view.container.textContent).toContain('只发一份完整的 JSON');
  view.rerender(say('{"questions":[{},{},{},{}],"answers":[{}]}')); expect(view.container.textContent).toContain('这份有 1 个答案');
  view.rerender(say('{}')); expect(view.container.textContent).toContain('随手查');
  view.rerender(say('我给您记好了。')); expect(view.container.querySelector('.chat-broken')).toBeNull();
});

let box = { inside: 0, tall: 0, top: 0 }, resized: () => void = () => {};
const bottom = () => box.inside - box.tall, words = '资料已经读完，还差您说的那句补充。', format = '输出完整纯 JSON 对象，顶层只允许这几样。';
beforeEach(() => {
  box = { inside: 941, tall: 737, top: 0 };
  vi.stubGlobal('ResizeObserver', class { constructor(report: () => void) { resized = report; } observe() {} disconnect() {} });
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(() => box.inside); vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => box.tall);
  vi.spyOn(HTMLElement.prototype, 'scrollTop', 'get').mockImplementation(() => box.top); vi.spyOn(HTMLElement.prototype, 'scrollTop', 'set').mockImplementation(value => { box.top = Math.max(0, Math.min(value, bottom())); });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

/** 存着几次运行的会话，每次一问一答。 */
const archive = (runs: number) => ({
  session: { agentSessionId: 's', name: 'A', topic: 'mailing' }, evidence: [], consumptions: [],
  inputs: Array.from({ length: runs }, (_, at) => ({ inputId: `i${at}`, kind: 'initial', text: `第 ${at} 件${format}`, state: 'consumed', sequence: at, runId: null, consumedByRunId: `run${at}` })),
  reports: Array.from({ length: runs }, (_, at) => ({ runId: `run${at}`, status: 'completed', createdAt: `2026-12-27T00:00:0${at}Z`, diagnostics: [], calls: [] })),
  history: { messages: [], groups: Array.from({ length: runs }, (_, at) => ({ messageGroupId: `g${at}`, callId: `c${at}`, runId: `run${at}`, inputIds: [`i${at}`], kind: 'answer', messages: [{ role: 'user', content: `第 ${at} 件${format}` }, { role: 'assistant', content: words }] })) },
}) as unknown as SessionArchive;
const running = (runId: string, more: Partial<ChatRun> = {}): ChatRun => ({ runId, events: [], active: true, compacting: false, asking: false, stopping: false, saving: false, ...more });
const cutFormat = (text: string) => { const at = text.indexOf(format); return at < 0 ? [text, ''] as const : [text.slice(0, at), text.slice(at)] as const; };
const chat = (runs: number, run: ChatRun | null = null) => <SessionChat archive={archive(runs)} rules={{ formatOf: cutFormat }} name="小蓝" run={run} onRequests={() => {}} path={() => null} />;
function open(runs: number, run: ChatRun | null = null) {
  const view = render(chat(runs, run)), messages = view.getByRole('region', { name: '对话' });
  return { ...view, show: (next: number, now: ChatRun | null) => view.rerender(chat(next, now)), scrolled: () => { fireEvent.scroll(messages); }, newer: () => view.queryByRole('button', { name: '有新的' }) };
}

describe('停在底下，就一直跟着', () => {
  it('输入区变高、对话框变矮：还停在底下', () => {
    const view = open(2); expect(box.top).toBe(204);
    // 输入区自己变高（写长了一行）：这一页没有重画，只量得出来。
    box.tall = 598; act(() => resized()); expect(box.top).toBe(343); expect(view.newer()).toBeNull();
    // 跟着整页一起变的。
    box.tall = 561; view.show(2, null); expect(box.top).toBe(380);
  });
  it('自己滚到底的那一下，晚一步才报来，对话框又矮了一截：不当成是您往上翻的，她写的照样跟着', () => {
    const view = open(2); box.inside = 1000; view.show(3, null); expect(box.top).toBe(263);
    // 第五关进任务 4 就是这样：先冒出“自动补充”那一行，再填上示例文字。
    box.tall = 600; view.scrolled(); act(() => resized()); box.inside = 1200; view.show(3, running('run3')); view.scrolled();
    expect(box.top).toBe(600); expect(view.newer()).toBeNull();
  });
});

describe('自己往上翻的，不拽', () => {
  it('跑着的时候翻上去：停在原处，只说“有新的”；对话框变矮、自动接上排着的下一件，也不动', () => {
    const view = open(2, running('run2')); box.top = 50; view.scrolled(); expect(view.newer()).toBeNull();
    box.inside = 1200; view.show(3, running('run2', { saving: true })); expect(box.top).toBe(50); expect(view.newer()).toBeTruthy();
    box.tall = 600; act(() => resized()); expect(box.top).toBe(50);
    box.inside = 1300; view.show(3, running('run3')); expect(box.top).toBe(50); expect(view.newer()).toBeTruthy();
    fireEvent.click(view.newer()!); expect(box.top).toBe(700); expect(view.newer()).toBeNull();
  });
  it('翻在上面时自己点了开始运行：滚到底，接着跟；写摘要的那次不算', () => {
    const view = open(2); box.top = 50; view.scrolled();
    view.show(2, running('zip', { compacting: true })); expect(box.top).toBe(50); view.show(2, null); expect(box.top).toBe(50);
    view.show(2, running('run2')); expect(box.top).toBe(204); expect(view.newer()).toBeNull();
    box.inside = 1200; view.show(3, running('run2')); expect(box.top).toBe(463);
  });
});

it('长句子到边上自动换行：对话里“格式要求”的“看看”，第六关作品底下的“公告原文”', () => {
  const view = open(1); fireEvent.click(view.getByRole('button', { name: '看看' })); expect(view.getByRole('region', { name: '格式要求' }).closest('.raw-text-wrap')).toBeTruthy(); cleanup();
  const notice = render(<NoticeView value={{ runId: 'r', callId: 'c', raw: '一整段没有换行的公告', session: { name: 'A' }, report: {} } as never} />); expect(notice.getByLabelText('公告原文').closest('.raw-text-wrap')).toBeTruthy();
});
