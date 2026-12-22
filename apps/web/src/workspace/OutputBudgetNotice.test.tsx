// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { OutputBudgetNotice } from './OutputBudgetNotice';

afterEach(cleanup);

it('自动调整做成了不通知，没做成才出现，带一个重试', () => {
  const retry = vi.fn(), view = render(<OutputBudgetNotice pending={false} busy={false} error="" retry={retry} />);
  expect(view.queryByRole('status')).toBeNull();
  view.rerender(<OutputBudgetNotice pending={false} busy={false} error="预算保存失败" retry={retry} />);
  expect(view.getByRole('alert').textContent).toContain('预算保存失败');
  fireEvent.click(view.getByRole('button', { name: '重试调整回复上限' })); expect(retry).toHaveBeenCalledTimes(1);
  // 正在保存或者被别的事挡着的时候，重试先不能点。
  view.rerender(<OutputBudgetNotice pending busy={false} error="预算保存失败" retry={retry} />);
  expect(view.getByRole('button', { name: '重试调整回复上限' }).hasAttribute('disabled')).toBe(true);
});
