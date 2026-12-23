// @vitest-environment jsdom
// 小问号的解释。它要浮在介绍气泡上面，靠的是浏览器的顶层（popover）；jsdom 不排版也没有顶层，
// 所以这里只查它有没有放进顶层，真的盖没盖住在 tests/e2e/demo.spec.ts 里用浏览器看。
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { HelpTip } from '../src/ui/HelpTip';

const proto = HTMLElement.prototype as unknown as { showPopover?: () => void }, original = proto.showPopover;
afterEach(() => { cleanup(); if (original) proto.showPopover = original; else delete proto.showPopover; });
const button = () => screen.getByRole('button', { name: /^说明：/ }), bubble = () => document.querySelector<HTMLElement>('.help-tip-bubble');

it('解释一出来就放进顶层，位置照问号量好；移开就收，再停上去又放一次', () => {
  const shown: Element[] = []; proto.showPopover = function (this: Element) { shown.push(this); };
  render(<HelpTip topic="toolDescription" />); expect(bubble()).toBeNull();
  fireEvent.mouseEnter(button().parentElement!); expect(bubble()!.getAttribute('popover')).toBe('manual'); expect(shown).toEqual([bubble()]); expect(bubble()!.style.width).toBe('280px'); expect(bubble()!.style.top).not.toBe('');
  fireEvent.mouseLeave(button().parentElement!); expect(bubble()).toBeNull(); fireEvent.mouseEnter(button().parentElement!); expect(shown).toHaveLength(2);
});
it('浏览器不认得 popover，解释照样出来；点开的能用 Esc 收', () => {
  delete proto.showPopover; render(<HelpTip topic="toolDescription" />); fireEvent.click(button()); expect(bubble()!.textContent).toBeTruthy();
  fireEvent.keyDown(button(), { key: 'Escape' }); expect(bubble()).toBeNull();
});
it('底下的链接还在解释里面：点它不会先被当成点了外面', () => {
  proto.showPopover = vi.fn(); const open = vi.fn(); render(<HelpTip topic="toolDescription" more={{ label: '看更长的那一篇', open }} />); fireEvent.click(button());
  const link = document.querySelector<HTMLElement>('.help-tip-more')!; fireEvent.mouseDown(link); expect(bubble()).toBeTruthy(); fireEvent.click(link); expect(open).toHaveBeenCalledOnce(); expect(bubble()).toBeNull();
});
