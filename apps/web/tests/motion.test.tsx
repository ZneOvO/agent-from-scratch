// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { motionReduced, setReduceMotion, useExit, useMotionReduced } from '../src/ui/motion';
import { Done } from '../src/ui/Done';
import { endAnimation } from './animation-end';

const proto = HTMLElement.prototype as { getAnimations?: unknown };
/** jsdom 不排版也不放动画：给一个大小，再让动画停在“没放完”，由测试决定什么时候放完。 */
function stage() {
  let finish = () => {};
  const finished = new Promise<void>(resolve => { finish = resolve; });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(40, 30, 600, 400));
  proto.getAnimations = () => [{ finished }];
  return { end: () => act(async () => { finish(); await finished; }) };
}
afterEach(() => { cleanup(); setReduceMotion(null); delete proto.getAnimations; vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function Sample({ open }: { open: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null), leaving = useExit(dialog);
  return <section>{open && <dialog ref={leaving} open className="ui-dialog"><h2 id="title">运行设置</h2><input type="password" name="key" defaultValue="secret" /><select defaultValue="b"><option value="a">a</option><option value="b">b</option></select><video autoPlay muted src="/sample.webm" poster="/cover.png" /></dialog>}</section>;
}

it('弹窗关掉时留一个点不到的副本，放完动画就删；副本不算“有弹窗开着”，也不带 key', async () => {
  const motion = stage(), view = render(<Sample open />);
  expect(document.querySelector('[data-leaving]')).toBeNull();
  view.rerender(<Sample open={false} />);
  const ghost = document.querySelector<HTMLElement>('[data-leaving]')!;
  expect(ghost.dataset.leaving).toBe('dialog'); expect(ghost.textContent).toContain('运行设置');
  expect(ghost.inert).toBe(true); expect(ghost.getAttribute('aria-hidden')).toBe('true'); expect(ghost.style.left).toBe('40px');
  expect(document.querySelector('dialog')).toBeNull(); expect(document.getElementById('title')).toBeNull();
  expect(ghost.querySelector('input')!.value).toBe(''); expect(ghost.querySelector('select')!.value).toBe('b');
  expect(ghost.querySelector('input')!.hasAttribute('value')).toBe(false);
  const video = ghost.querySelector('video')!;
  expect(video.autoplay).toBe(false); expect(video.hasAttribute('src')).toBe(false); expect(video.getAttribute('poster')).toBe('/cover.png');
  await motion.end();
  expect(document.querySelector('[data-leaving]')).toBeNull();
});

it('减少动态效果：页面勾选和系统设置，任一个打开就不留副本', () => {
  stage(); const view = render(<Sample open />);
  setReduceMotion(true); expect(document.documentElement.hasAttribute('data-reduce-motion')).toBe(true);
  view.rerender(<Sample open={false} />); expect(document.querySelector('[data-leaving]')).toBeNull();
  setReduceMotion(null); expect(document.documentElement.hasAttribute('data-reduce-motion')).toBe(false);
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  view.rerender(<Sample open />); view.rerender(<Sample open={false} />); expect(document.querySelector('[data-leaving]')).toBeNull();
  // 系统要求减少时，页面上取消勾选也不会把动效放回来。
  setReduceMotion(false); expect(motionReduced()).toBe(true);
});

it('页面的勾选记在这个标签页里，用到它的组件跟着变', () => {
  function Probe() { return <p>{useMotionReduced() ? '停' : '动'}</p>; }
  render(<Probe />); expect(screen.getByText('动')).toBeTruthy();
  act(() => setReduceMotion(true)); expect(screen.getByText('停')).toBeTruthy(); expect(sessionStorage.getItem('agent-learning.reduce-motion')).toBe('1');
  act(() => setReduceMotion(null)); expect(screen.getByText('动')).toBeTruthy(); expect(sessionStorage.getItem('agent-learning.reduce-motion')).toBeNull();
});

it('“成了”的对勾只画一次', () => {
  render(<Done>已保存。</Done>); const done = screen.getByText('已保存。');
  expect(done.dataset.drawn).toBe('false');
  endAnimation(done.querySelector('svg')!, 'ui-tick');
  expect(done.dataset.drawn).toBe('true');
});
