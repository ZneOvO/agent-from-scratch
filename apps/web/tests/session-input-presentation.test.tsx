// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { SessionInput } from '@agent-learning/contracts';
import { sessionInputState } from '../src/workspace/session-input-state';
import type { InputRun } from '../src/workspace/session-input-state';
import { sessionFeedback } from '../src/api/session-feedback';
import { SessionFault } from '../src/local-backend/session-control';
import { SessionErrorNotice } from '../src/levels/session/SessionErrorNotice';
import { SessionComposer } from '../src/levels/session/page/SessionComposer';
import type { SessionComposerProps } from '../src/levels/session/page/SessionComposer';
import type { WaitingRow } from '../src/levels/session/page/waiting-rows';
import { makeInput, makeSession } from './session-material';
import { setShowDevInfo } from '../src/ui/dev-info';
afterEach(() => { cleanup(); setShowDevInfo(false); });
const session = makeSession(), accepted = makeInput(session);
const input = (patch: Partial<SessionInput> = {}): SessionInput => ({ ...accepted, ...patch });
const going = { runId: 'run-a', ended: null }, stopped = { runId: null, ended: 'cancelled' }, over = { runId: null, ended: 'completed' };
// 能做的事：改、撤回、自己点“开始运行”
const matrix: { state: string; input: SessionInput; run: InputRun; text: string; actions: boolean[] }[] = [
  { state: 'saving', input: input({ state: 'pendingSubmit', acceptedAt: null }), run: over, text: '正在存', actions: [false, false, false] },
  { state: 'accepted', input: accepted, run: over, text: '存下的输入', actions: [true, true, true] },
  { state: 'accepted', input: input({ kind: 'supplement', runId: 'run-a' }), run: going, text: '补充，等她看', actions: [true, true, false] },
  { state: 'accepted', input: input({ kind: 'supplement', runId: 'run-a' }), run: over, text: '补充，她没看到', actions: [true, true, false] },
  { state: 'consumed', input: input({ kind: 'supplement', state: 'consumed', consumedByRunId: 'run-a' }), run: over, text: '补充，看到了，没递给她', actions: [false, false, false] },
  { state: 'consumed', input: input({ kind: 'supplement', state: 'consumed', consumedByRunId: 'run-a', effectiveCallId: 'call-a' }), run: over, text: '用上了', actions: [false, false, false] },
  { state: 'accepted', input: input({ kind: 'followUp' }), run: going, text: '排队中', actions: [true, true, true] },
  { state: 'accepted', input: input({ kind: 'followUp' }), run: over, text: '还在排队，没开始', actions: [true, true, true] },
  { state: 'accepted', input: input({ kind: 'followUp', state: 'paused' }), run: stopped, text: '停了，要您点开始', actions: [true, true, true] },
  { state: 'consumed', input: input({ state: 'consumed', consumedByRunId: 'run-a', effectiveCallId: 'call-a' }), run: over, text: '用上了', actions: [false, false, false] },
  { state: 'withdrawn', input: input({ state: 'withdrawn' }), run: over, text: '撤回了', actions: [false, false, false] },
];
it.each(matrix)('$state（$text）：说法和能做的事对得上', row => {
  const state = sessionInputState(row.input, row.run); expect(state).toMatchObject({ state: row.state, label: row.text }); expect([state.canEdit, state.canWithdraw, state.canContinue]).toEqual(row.actions);
});
/** 输入框和它上面那几行。底下那个“开始运行”跑的不是它们。 */
const row = (value: SessionInput, patch: Partial<WaitingRow> = {}): WaitingRow => { const state = sessionInputState(value, stopped); return { input: value, label: state.label, canEdit: state.canEdit, canWithdraw: state.canWithdraw, canStart: state.canContinue, byMainButton: false, ...patch }; };
const composer = (rows: readonly WaitingRow[], patch: Partial<SessionComposerProps> = {}) => <SessionComposer sessionId="session-a" rows={rows} actions={{ edit: vi.fn(async () => undefined), withdraw: vi.fn(), start: vi.fn() }} act={operation => { void operation().catch(() => undefined); }} blocked={false} locked={false} task={{ value: '', change: vi.fn() }} start={{ go: vi.fn(), disabled: true, why: null }} startBlocked={false} {...patch} />;
const names = () => [...document.querySelectorAll('.session-waiting button')].map(button => button.textContent);
it('还没用上的排在框上面：停下的自己有“开始运行”；大按钮要跑的那条说明白，不重复放一个；她看过没递到的不能改', () => {
  const paused = input({ inputId: 'q', kind: 'followUp', state: 'paused', text: '自测卷' }), view = render(composer([row(paused)])); expect(screen.getByRole('region', { name: '还没用上的' }).textContent).toContain('停了，要您点开始自测卷'); expect(names()).toEqual(['开始运行', '改', '撤回']);
  view.rerender(composer([row(accepted, { canStart: false, byMainButton: true })])); expect(document.querySelector('.session-waiting')!.textContent).toContain('点“开始运行”就跑这条'); expect(names()).toEqual(['改', '撤回']);
  view.rerender(composer([row(input({ kind: 'supplement', state: 'consumed', consumedByRunId: 'run-a' }))])); expect(names()).toEqual([]);
  // 多了收起来，点开都在。
  view.rerender(composer(['一', '二', '三', '四'].map((text, index) => row(input({ inputId: `i${index}`, text }))))); expect(document.querySelectorAll('.session-waiting-row')).toHaveLength(2); fireEvent.click(screen.getByRole('button', { name: '还有 2 条' })); expect(document.querySelectorAll('.session-waiting-row')).toHaveLength(4);
  // 这一步还不能运行（第五关任务 1）：一个“开始运行”都没有。
  view.rerender(composer([row(accepted)], { start: undefined, keep: vi.fn() })); expect(screen.queryByRole('button', { name: '开始运行' })).toBeNull(); expect(screen.getByRole('button', { name: '先存着，不运行' })).toBeTruthy();
});
it('有没存上的结果时，所有操作都不能点', () => { render(composer([row(accepted)], { blocked: true, keep: vi.fn(), task: { value: '写好了', change: vi.fn() } })); expect(screen.getAllByRole('button').every(button => (button as HTMLButtonElement).disabled)).toBe(true); });
it('改到一半输入被读取了：不能再改，改的文字还留着', () => {
  const view = render(composer([row(accepted)])); fireEvent.click(screen.getByRole('button', { name: '改' })); fireEvent.change(screen.getByLabelText('编辑待处理输入'), { target: { value: '没用上的修改' } });
  view.rerender(composer([]));
  expect((screen.getByLabelText('编辑待处理输入') as HTMLTextAreaElement).value).toBe('没用上的修改'); expect(screen.getByText(/这条改不了了/)).toBeTruthy(); expect((screen.getByRole('button', { name: '改好了' }) as HTMLButtonElement).disabled).toBe(true);
});
it('在 A 里改到一半，切去 B：A 的字不跑过去；切回来还在', () => {
  const view = render(composer([row(accepted)])); fireEvent.click(screen.getByRole('button', { name: '改' })); fireEvent.change(screen.getByLabelText('编辑待处理输入'), { target: { value: 'A 改了一半' } });
  view.rerender(composer([], { sessionId: 'session-b' })); expect(screen.queryByLabelText('编辑待处理输入')).toBeNull(); expect(screen.queryByText(/她已经拿走了/)).toBeNull();
  // B 也能自己改，两边各改各的。
  view.rerender(composer([row(input({ inputId: 'b', text: 'B 存着的' }))], { sessionId: 'session-b' })); fireEvent.click(screen.getByRole('button', { name: '改' })); expect((screen.getByLabelText('编辑待处理输入') as HTMLTextAreaElement).value).toBe('B 存着的');
  view.rerender(composer([row(accepted)])); expect((screen.getByLabelText('编辑待处理输入') as HTMLTextAreaElement).value).toBe('A 改了一半');
});
it('框里只放话，格式收在底下，发的时候接回去；话删空了，格式也不剩', () => {
  const formatOf = (text: string) => { const at = text.indexOf('【格式】'); return [at < 0 ? text : text.slice(0, at), at < 0 ? '' : text.slice(at)] as const; }, change = vi.fn();
  render(composer([], { formatOf, task: { value: '做一份练习卷【格式】JSON', change } })); const box = screen.getByLabelText('当前任务文本') as HTMLTextAreaElement; expect(box.value).toBe('做一份练习卷');
  fireEvent.change(box, { target: { value: '做两份' } }); expect(change).toHaveBeenLastCalledWith('做两份【格式】JSON'); fireEvent.change(box, { target: { value: '  ' } }); expect(change).toHaveBeenLastCalledWith('  ');
});
it('跑着的时候：框里写补充、写下一件，“停止”在原来“开始运行”的地方；满了说为什么；没有可发的，框灰着', () => {
  const send = vi.fn(), go = vi.fn(), text = { value: '只留四道题', change: vi.fn() }, button = (why: string | null) => ({ kind: 'supplement', label: '补充', disabled: !!why, why, send });
  const running = (why: string | null) => ({ text, label: '补充文本', placeholder: '', buttons: [button(why)], stop: { go, disabled: false } }), view = render(composer([], { running: running(null) }));
  expect(screen.queryByRole('button', { name: '开始运行' })).toBeNull(); fireEvent.click(screen.getByRole('button', { name: '补充' })); expect(send).toHaveBeenCalledTimes(1); fireEvent.click(screen.getByRole('button', { name: '停止' })); expect(go).toHaveBeenCalledTimes(1);
  view.rerender(composer([], { running: running('已经有 3 条补充在等了') })); expect((screen.getByRole('button', { name: '补充' }) as HTMLButtonElement).disabled).toBe(true); expect(document.querySelector('.session-write')!.textContent).toContain('已经有 3 条补充在等了');
  view.rerender(composer([], { running: { ...running(null), text: null, buttons: [] } })); const box = screen.getByLabelText('当前任务文本') as HTMLTextAreaElement; expect(box.disabled).toBe(true); expect(box.placeholder).toBe('她正在忙，等这次跑完'); expect(screen.getByRole('button', { name: '停止' })).toBeTruthy();
});
it.each([
  ['SESSION_QUEUE_FULL', 'organize'], ['SESSION_SCOPE', 'recover'], ['SESSION_RUN_ENDED', 'recover'], ['SESSION_INPUT_CONSUMED', 'organize'], ['SESSION_EVIDENCE_INVALID', 'organize'], ['SESSION_SAVE_FAILED', 'retrySave'], ['SESSION_WORKSPACE_ACTIVE', 'recover'], ['Existing credential binding generation has changed.', 'rebind'],
] as const)('maps %s to Chinese reason, next action and collapsed technical details', (code, action) => {
  const feedback = sessionFeedback(new Error(code)); expect(feedback.action).toBe(action); expect(feedback.reason).toMatch(/[㐀-鿿]/); expect(feedback.next).toMatch(/[㐀-鿿]/);
  // Technical details are developer information; learners see the reason, the next step and one button.
  const onAction = vi.fn(); const view = render(<SessionErrorNotice feedback={feedback} here={false} saveFailed={action === 'retrySave'} busy={false} onAction={onAction} />);
  expect(screen.queryByText('查看技术详情')).toBeNull(); view.unmount(); setShowDevInfo(true);
  render(<SessionErrorNotice feedback={feedback} here={false} saveFailed={action === 'retrySave'} busy={false} onAction={onAction} />);
  const details = screen.getByText('查看技术详情').closest('details')!; expect(details.open).toBe(false); expect(details.textContent).toContain(code);
  fireEvent.click(screen.getByRole('button')); expect(onAction).toHaveBeenCalledWith(action);
});
it('模型连接换过了：提示重新连接，而不是刷新；技术详情里有诊断', () => {
  const feedback = sessionFeedback(new SessionFault('SESSION_SCOPE', 400, 'Existing credential binding generation has changed.'));
  expect(feedback.action).toBe('rebind'); expect(feedback.technical).toContain('SESSION_SCOPE'); expect(feedback.technical).toContain('generation has changed');
  const onAction = vi.fn(); render(<SessionErrorNotice feedback={feedback} here={false} saveFailed={true} busy={false} onAction={onAction} />); fireEvent.click(screen.getByRole('button')); expect(onAction).toHaveBeenCalledWith('retrySave'); expect(screen.getAllByRole('button')).toHaveLength(1);
});
it('“去会话”只在别的页放：已经在会话页了，点了没动静', () => {
  const feedback = sessionFeedback(new Error('SESSION_QUEUE_FULL')), view = render(<SessionErrorNotice feedback={feedback} here={false} saveFailed={false} busy={false} onAction={vi.fn()} />); expect(screen.getByRole('button', { name: '去会话' })).toBeTruthy();
  view.rerender(<SessionErrorNotice feedback={feedback} here saveFailed={false} busy={false} onAction={vi.fn()} />); expect(screen.queryByRole('button')).toBeNull();
});
