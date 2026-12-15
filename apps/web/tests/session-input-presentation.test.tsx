// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { SessionInput } from '@agent-learning/contracts';
import { sessionInputState } from '../src/workspace/session-input-state';
import { sessionFeedback } from '../src/api/session-feedback';
import { SessionFault } from '../src/local-backend/session-control';
import { SessionErrorNotice } from '../src/levels/session/SessionErrorNotice';
import { SessionInputLedger } from '../src/levels/session/SessionInputLedger';
import type { SessionControl, SessionControlState } from '../src/local-backend/session-control';
import { makeInput, makeSession } from './session-material';
import { setShowDevInfo } from '../src/ui/dev-info';
afterEach(() => { cleanup(); setShowDevInfo(false); });
const session = makeSession(), accepted = makeInput(session);
const input = (patch: Partial<SessionInput> = {}): SessionInput => ({ ...accepted, ...patch });
// 能做的事：编辑、撤回、手动继续
const matrix: { label: string; input: SessionInput; text: string; actions: boolean[] }[] = [
  { label: 'saving', input: input({ state: 'pendingSubmit', acceptedAt: null }), text: '正在保存', actions: [false, false, false] },
  { label: 'accepted', input: accepted, text: '已收到，等着处理', actions: [true, true, true] },
  { label: 'accepted', input: input({ state: 'paused' }), text: '已暂停，要你手动继续', actions: [true, true, true] },
  { label: 'accepted', input: input({ kind: 'supplement', runId: 'run-a' }), text: '已收到，等着处理', actions: [true, true, false] },
  { label: 'consumed', input: input({ state: 'consumed', consumedByRunId: 'run-a' }), text: '已读取，还没发给模型', actions: [false, false, false] },
  { label: 'consumed', input: input({ state: 'consumed', consumedByRunId: 'run-a', effectiveCallId: 'call-a' }), text: '已生效', actions: [false, false, false] },
  { label: 'withdrawn', input: input({ state: 'withdrawn' }), text: '已撤回', actions: [false, false, false] },
];
const stateWith = (value: SessionInput): SessionControlState => ({ workspaceId: session.workspaceId, levelId: session.levelId, selectedSession: session.agentSessionId, activeSession: null, sessions: [session], archives: [], archive: { schemaVersion: '1.0.0', session, history: { workspaceId: session.workspaceId, agentSessionId: session.agentSessionId, revision: 0, groups: [], messages: [], unverifiableGroupIds: [] }, inputs: [value], consumptions: [], evidence: [], reports: [] }, run: null, configuration: null, submissions: [], phase: 'idle', queuePaused: true, hasUnsavedResults: false, canEdit: true, canStart: true, canDeliver: true, error: null, otherTab: false });
const ledger = (value: SessionInput, controller: Partial<SessionControl> = {}, patch: Partial<SessionControlState> = {}) => <SessionInputLedger state={{ ...stateWith(value), ...patch }} controller={controller as SessionControl} working={false} round={5} onAction={operation => { void operation().catch(() => undefined); }} onContinue={vi.fn()} />;
it.each(matrix)('$label（$text）：说法和能做的事对得上', row => {
  const state = sessionInputState(row.input); expect(state).toMatchObject({ state: row.label, label: row.text }); expect([state.canEdit, state.canWithdraw, state.canContinue]).toEqual(row.actions);
  render(ledger(row.input)); expect(screen.getByText(new RegExp(row.text))).toBeTruthy();
  ['编辑此输入', '撤回', '查看并继续运行'].forEach((name, index) => expect(!!screen.queryByRole('button', { name })).toBe(row.actions[index]));
});
it('有没存上的结果时，所有操作都不能点', () => { render(ledger(accepted, {}, { hasUnsavedResults: true })); expect(screen.getAllByRole('button').every(button => (button as HTMLButtonElement).disabled)).toBe(true); });
it('改到一半输入被读取了：不能再改，改的文字还留着', () => {
  const view = render(ledger(accepted)); fireEvent.click(screen.getByRole('button', { name: '编辑此输入' })); fireEvent.change(screen.getByLabelText('编辑待处理输入'), { target: { value: '没用上的修改' } });
  view.rerender(ledger(input({ state: 'consumed', consumedByRunId: 'run-a' })));
  expect((screen.getByLabelText('编辑待处理输入') as HTMLTextAreaElement).value).toBe('没用上的修改'); expect(screen.getByText(/已经不能改了/)).toBeTruthy(); expect((screen.getByRole('button', { name: '保存输入修改' }) as HTMLButtonElement).disabled).toBe(true);
});
it.each([
  ['SESSION_QUEUE_FULL', 'organize'], ['SESSION_SCOPE', 'recover'], ['SESSION_RUN_ENDED', 'recover'], ['SESSION_INPUT_CONSUMED', 'organize'], ['SESSION_EVIDENCE_INVALID', 'organize'], ['SESSION_SAVE_FAILED', 'retrySave'], ['SESSION_WORKSPACE_ACTIVE', 'recover'], ['Existing credential binding generation has changed.', 'rebind'],
] as const)('maps %s to Chinese reason, next action and collapsed technical details', (code, action) => {
  const feedback = sessionFeedback(new Error(code)); expect(feedback.action).toBe(action); expect(feedback.reason).toMatch(/[㐀-鿿]/); expect(feedback.next).toMatch(/[㐀-鿿]/);
  // Technical details are developer information; learners see the reason, the next step and one button.
  const onAction = vi.fn(); const view = render(<SessionErrorNotice feedback={feedback} saveFailed={action === 'retrySave'} busy={false} onAction={onAction} />);
  expect(screen.queryByText('查看技术详情')).toBeNull(); view.unmount(); setShowDevInfo(true);
  render(<SessionErrorNotice feedback={feedback} saveFailed={action === 'retrySave'} busy={false} onAction={onAction} />);
  const details = screen.getByText('查看技术详情').closest('details')!; expect(details.open).toBe(false); expect(details.textContent).toContain(code);
  fireEvent.click(screen.getByRole('button')); expect(onAction).toHaveBeenCalledWith(action);
});
it('模型连接换过了：提示重新连接，而不是刷新；技术详情里有诊断', () => {
  const feedback = sessionFeedback(new SessionFault('SESSION_SCOPE', 400, 'Existing credential binding generation has changed.'));
  expect(feedback.action).toBe('rebind'); expect(feedback.technical).toContain('SESSION_SCOPE'); expect(feedback.technical).toContain('generation has changed');
  const onAction = vi.fn(); render(<SessionErrorNotice feedback={feedback} saveFailed={true} busy={false} onAction={onAction} />); fireEvent.click(screen.getByRole('button')); expect(onAction).toHaveBeenCalledWith('retrySave'); expect(screen.getAllByRole('button')).toHaveLength(1);
});
