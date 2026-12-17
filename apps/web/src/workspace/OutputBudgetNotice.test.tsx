// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import type { OutputBudgetMigration } from '@agent-learning/contracts';
import { OutputBudgetNotice } from './OutputBudgetNotice';

afterEach(() => { cleanup(); localStorage.clear(); });
const migration = (state: OutputBudgetMigration['state'], identity = 'workspace/connect-model'): OutputBudgetMigration => ({ version: 'working-output-32768-v1', identity, state, changes: [{ nodeId: 'call', tokens: 2048 }], previousPolicy: null, expectedSemantic: 'x' });
const props = { pending: false, busy: false, error: '', undo: vi.fn(), retry: vi.fn(), inspect: vi.fn() };

it('can be closed for good, per draft and per outcome, and never hides a failure', () => {
  const view = render(<OutputBudgetNotice {...props} migration={migration('upgraded')} />);
  expect(view.getByText(/单次回复上限已调到 32768/)).toBeTruthy();
  fireEvent.click(view.getByRole('button', { name: '关闭这条提示' }));
  expect(view.queryByRole('status')).toBeNull();
  // Reopening the same draft keeps it closed; no draft data was touched to remember that.
  view.unmount(); const again = render(<OutputBudgetNotice {...props} migration={migration('upgraded')} />);
  expect(again.queryByRole('status')).toBeNull();
  // Another draft, or another outcome for this draft, is a different message.
  again.rerender(<OutputBudgetNotice {...props} migration={migration('upgraded', 'workspace/call-tools')} />); expect(again.getByText(/单次回复上限已调到 32768/)).toBeTruthy();
  // An undo that later edits made impossible asks nothing of the learner, so nothing shows.
  again.rerender(<OutputBudgetNotice {...props} migration={migration('invalidated')} />); expect(again.queryByRole('status')).toBeNull();
  // A failure shows even where the report was closed, and cannot be closed.
  again.rerender(<OutputBudgetNotice {...props} migration={migration('upgraded')} error="预算保存失败" />);
  expect(again.getByRole('alert').textContent).toContain('预算保存失败'); expect(again.queryByRole('button', { name: '关闭这条提示' })).toBeNull();
});
it('the pending check before any migration stays quiet unless it fails, and a failure cannot be closed', () => {
  const view = render(<OutputBudgetNotice {...props} />);
  expect(view.queryByRole('status')).toBeNull();
  view.rerender(<OutputBudgetNotice {...props} error="预算保存失败" />);
  expect(view.getByRole('alert').textContent).toContain('预算保存失败'); expect(view.queryByRole('button', { name: '关闭这条提示' })).toBeNull();
});
