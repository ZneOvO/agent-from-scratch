// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { SessionInput } from '@agent-learning/contracts';
import { sessionInputState } from '../src/workspace/session-input-state';
import { sessionFeedback } from '../src/api/session-feedback';
import { SessionApiFailure } from '../src/api/session-client';
import { SessionErrorNotice } from '../src/levels/session/SessionErrorNotice';
import { SessionInputLedger } from '../src/levels/session/SessionInputLedger';
import type { SessionController, SessionControllerState } from '../src/workspace/session-controller';
import type { StoredCommand } from '../src/workspace/session-db';
import { makeInput, makeSession } from './session-protocol-fixture';
import { setShowDevInfo } from '../src/ui/dev-info';
afterEach(() => { cleanup(); setShowDevInfo(false); });
const session = makeSession(), accepted = makeInput(session);
const input = (patch: Partial<SessionInput> = {}) => ({ ...accepted, ...patch });
const command = (patch: Partial<StoredCommand> = {}): StoredCommand => ({ commandId: accepted.commandId, workspaceId: session.workspaceId, agentSessionId: session.agentSessionId, operation: 'submitInput', request: { inputId: accepted.inputId }, originalText: accepted.text, result: null, ...patch });
const local = input({ state: 'pendingSubmit', acceptedAt: null, sequence: 0 });
const matrix = [
  { label: 'draft', input: local, commands: [command({ dispatch: 'unsent' })], actions: [true, true, true, false, false, false] },
  { label: 'rejected', input: local, commands: [command({ result: { commandId: accepted.commandId, state: 'rejected', input: null, diagnostics: [] } })], actions: [true, true, true, false, false, false] },
  { label: 'unknown', input: local, commands: [command()], actions: [false, false, false, false, false, true] },
  { label: 'awaitingPersistence', input: input({ state: 'pendingSubmit', acceptedAt: null }), commands: [command({ result: { commandId: accepted.commandId, state: 'awaitingPersistence', input: accepted, diagnostics: [] } })], actions: [false, false, false, true, false, true] },
  { label: 'accepted', input: accepted, commands: [], actions: [true, false, false, true, true, false] },
  { label: 'consumed', input: input({ state: 'consumed', consumedByRunId: 'run-a' }), commands: [command()], actions: [false, false, false, false, false, false] },
  { label: 'withdrawn', input: input({ state: 'withdrawn' }), commands: [], actions: [false, false, false, false, false, false] },
];
it.each(matrix)('ledger authority exposes the $label operation matrix', row => {
  const state = sessionInputState(row.input, row.commands);
  expect(state.state).toBe(row.label);
  expect([state.canEdit, state.canRemove, state.canResubmit, state.canWithdraw, state.canContinue, !!state.queryCommandId]).toEqual(row.actions);
});
const baseState = (row: typeof matrix[number]): SessionControllerState => ({ workspaceId: session.workspaceId, selectedSession: session.agentSessionId, activeSession: null, observedRun: null, sessions: [session], archive: { schemaVersion: '1.0.0', session, history: { workspaceId: session.workspaceId, agentSessionId: session.agentSessionId, revision: 0, groups: [], messages: [], unverifiableGroupIds: [] }, inputs: [row.input], consumptions: [], evidence: [], reports: [] }, commands: row.commands, run: null, configuration: null, submissions: [], phase: 'idle', queuePaused: true, hasUnsavedResults: false, canEdit: true, canStart: true, canDeliver: true, error: null, preservedEdits: {} });
it.each(matrix)('renders only safe actions for $label', row => {
  const controller = {} as SessionController;
  render(<SessionInputLedger state={baseState(row)} controller={controller} working={false} round={5} onAction={vi.fn()} onContinue={vi.fn()} />);
  const expected = ['编辑草稿', '移除草稿', '重新提交草稿', '撤回', '查看并继续运行', '查一下有没有发出去'];
  if (row.label === 'accepted') expected[0] = '编辑此输入';
  expected.forEach((name, n) => expect(!!screen.queryByRole('button', { name })).toBe(row.actions[n]));
});
it('rejected remove delegates to local operation and saveFailed disables all input actions', () => {
  const row = matrix[1]!, removeDraft = vi.fn().mockResolvedValue(undefined), controller = { removeDraft } as unknown as SessionController;
  const { rerender } = render(<SessionInputLedger state={baseState(row)} controller={controller} working={false} round={5} onAction={operation => { void operation(); }} onContinue={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: '移除草稿' })); expect(removeDraft).toHaveBeenCalledWith(accepted.inputId);
  rerender(<SessionInputLedger state={{ ...baseState(row), hasUnsavedResults: true }} controller={controller} working={false} round={5} onAction={vi.fn()} onContinue={vi.fn()} />);
  expect(screen.getAllByRole('button').every(button => (button as HTMLButtonElement).disabled)).toBe(true);
});
it('consumed row retains unapplied CAS text while refusing edit and withdraw', () => {
  render(<SessionInputLedger state={{ ...baseState(matrix[5]!), preservedEdits: { [accepted.inputId]: '未应用的修改' } }} controller={{} as SessionController} working={false} round={5} onAction={vi.fn()} onContinue={vi.fn()} />);
  expect((screen.getByRole('textbox', { name: '未应用的修改文字' }) as HTMLTextAreaElement).value).toBe('未应用的修改'); expect(screen.queryAllByRole('button')).toHaveLength(0);
});
it.each([
  ['SESSION_QUEUE_FULL', 'organize'], ['SESSION_SCOPE', 'recover'], ['SESSION_RUN_ENDED', 'recover'], ['SESSION_INPUT_CONSUMED', 'organize'], ['SESSION_INPUT_UNCONFIRMED', 'query'], ['SESSION_EVIDENCE_INVALID', 'organize'], ['SESSION_SAVE_TIMEOUT', 'retrySave'], ['SESSION_REQUEST_TIMEOUT: lost', 'recover'], ['Existing credential binding generation has changed.', 'rebind'],
] as const)('maps %s to Chinese reason, next action and collapsed technical details', (code, action) => {
  const feedback = sessionFeedback(new Error(code)); expect(feedback.action).toBe(action); expect(feedback.reason).toMatch(/[㐀-鿿]/); expect(feedback.next).toMatch(/[㐀-鿿]/);
  // Technical details are developer information; learners see the reason, the next step and one button.
  const onAction = vi.fn(); const view = render(<SessionErrorNotice feedback={feedback} saveFailed={action === 'retrySave'} busy={false} onAction={onAction} />);
  expect(screen.queryByText('查看技术详情')).toBeNull(); view.unmount(); setShowDevInfo(true);
  render(<SessionErrorNotice feedback={feedback} saveFailed={action === 'retrySave'} busy={false} onAction={onAction} />);
  const details = screen.getByText('查看技术详情').closest('details')!; expect(details.open).toBe(false); expect(details.textContent).toContain(code);
  fireEvent.click(screen.getByRole('button')); expect(onAction).toHaveBeenCalledWith(action);
});
it('structured generation failure preserves code/status diagnostics but chooses rebind instead of scope refresh', () => {
  const feedback = sessionFeedback(new SessionApiFailure({ code: 'SESSION_SCOPE', commandId: 'original', currentInput: null, diagnostics: [{ code: 'SESSION_SCOPE', message: 'Existing credential binding generation has changed.', severity: 'error', source: 'configuration', path: [], retryable: false }] }, 400));
  expect(feedback.action).toBe('rebind'); expect(feedback.technical).toContain('400'); expect(feedback.technical).toContain('original');
  const onAction = vi.fn(); render(<SessionErrorNotice feedback={feedback} saveFailed={true} busy={false} onAction={onAction} />); fireEvent.click(screen.getByRole('button')); expect(onAction).toHaveBeenCalledWith('retrySave'); expect(screen.getAllByRole('button')).toHaveLength(1);
});
