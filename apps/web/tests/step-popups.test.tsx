// @vitest-environment jsdom
// 步骤上的弹窗：讲概念的卡片、“看这里”的气泡、替学习者写进组件以后的反馈（docs/plans/browser-only/guide-popups-spec.md）。
import { useRef } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { guidedLevel } from '../src/levels/canvas';
import type { GuideStep } from '../src/levels/canvas/guide';
import { useStepPopups, useWritten } from '../src/levels/canvas/use-step-popups';

beforeEach(() => { localStorage.clear(); HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; }; });
afterEach(() => { cleanup(); vi.useRealTimers(); });

const steps = guidedLevel('compose-messages')!.tasks[3]!.steps, step = (id: string) => steps.find(item => item.id === id)!;
const seen = vi.fn();
function Page({ step, ready = true, reply = true }: { step: GuideStep; ready?: boolean; reply?: boolean }) {
  const root = useRef<HTMLDivElement>(null), popups = useStepPopups({ step, ready, root, seen });
  return <div ref={root} data-open={popups.open}>{reply && <div className="letter-results"><div className="letter-answer">{'{"地址":"码头镇"}'}</div></div>}<button type="button" onClick={() => popups.showCard('json')}>JSON 是什么</button>{popups.popup}</div>;
}
const title = () => screen.queryByRole('dialog')?.querySelector('h2, h4')?.textContent ?? null, press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

it('登记单刚跑出来先看她写的，点“看完了”才讲 JSON；看过一次不再自动出，能再打开', async () => {
  const view = render(<Page step={step('read-form')} />);
  await waitFor(() => expect(title()).toBe('她自己编的格式')); expect(document.querySelector('.letter-answer')?.hasAttribute('data-coached')).toBe(true); expect(document.querySelector('[data-open]')?.getAttribute('data-open')).toBe('false');
  press('看完了'); expect(seen).toHaveBeenCalledExactlyOnceWith('form');
  view.rerender(<Page step={step('format')} />); expect(title()).toBe('JSON 是什么'); expect(document.querySelector('[data-open]')?.getAttribute('data-open')).toBe('true');
  for (const word of ['给程序看的登记单', '每周：3 次', '"timesPerWeek": 3', '三条寄信提醒']) expect(screen.getByRole('dialog').textContent).toContain(word);
  press('知道了'); expect(title()).toBeNull(); press('JSON 是什么'); expect(title()).toBe('JSON 是什么'); press('知道了');
  view.unmount(); render(<Page step={step('format')} />); expect(title()).toBeNull();
});
it('Esc 也算看完，不会收了就叫不回来；结果没开着、正在运行就不出', async () => {
  seen.mockClear(); const view = render(<Page step={step('read-form')} />); await waitFor(() => expect(title()).toBe('她自己编的格式')); fireEvent.keyDown(document.body, { key: 'Escape' }); expect(seen).toHaveBeenCalledExactlyOnceWith('form');
  view.unmount(); const closed = render(<Page step={step('read-form')} reply={false} />); expect(title()).toBeNull();
  closed.rerender(<Page step={step('format')} ready={false} />); expect(title()).toBeNull();
});
it('写进组件以后说一句，圈三秒就收', () => {
  vi.useFakeTimers();
  function Written() { const written = useWritten(); return <><button type="button" onClick={() => written.show('badge')}>填进工牌</button><i data-spot={written.spot?.nodeId ?? ''}>{written.spot?.label}</i>{written.toast(372)}</>; }
  render(<Written />); const spot = () => document.querySelector('i')!, said = () => screen.getByRole('status').textContent;
  expect([spot().dataset.spot, said()]).toEqual(['', '']); press('填进工牌'); expect([spot().dataset.spot, spot().textContent, said()]).toEqual(['badge', '已写进这里，双击能看', '已写进工牌']);
  act(() => { vi.advanceTimersByTime(3000); }); expect([spot().dataset.spot, said()]).toEqual(['', '']);
});
