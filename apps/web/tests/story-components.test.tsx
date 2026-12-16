// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EmployeeCard, LevelScenes, StoryDialog, createStorySeen, useScene } from '../src/story';
import { EmployeePortrait } from '../src/story/EmployeePortrait';
import { employeeFor } from '../src/story/employees';

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  localStorage.clear();
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const bubble = () => screen.getByRole('status').querySelector('.employee-bubble > span')?.textContent ?? null;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

it('员工卡说登记过的反应，带“台词”标签；没有反应就不说话', () => {
  const ui = render(<EmployeeCard model="deepseek-chat" reaction="level-06/overflow" />);
  expect(bubble()).toBe('站长，放不下了！这趟我先停下。');
  expect(screen.getByText('台词').title).toContain('不是模型的回复');
  expect(ui.container.querySelector('.employee-portrait')?.getAttribute('data-state')).toBe('full');
  ui.rerender(<EmployeeCard model="deepseek-chat" />);
  expect(bubble()).toBeNull();
  expect(ui.container.querySelector('.employee-portrait')?.getAttribute('data-state')).toBe('idle');
});
it('组件的类型不收文字，硬塞进去也不显示', () => {
  // @ts-expect-error 反应只能是登记过的键。
  const ui = render(<EmployeeCard model="gpt-5.5" reaction="模型的真实回复" />);
  expect(ui.container.textContent).not.toContain('模型的真实回复');
});
it('点员工说一句闲聊，8 秒后回到刚才的反应；来了新的反应立刻让位', () => {
  vi.useFakeTimers();
  const ui = render(<EmployeeCard model="gpt-5.5" reaction="level-06/start" />), chats = employeeFor('gpt').chats;
  press('和 GPT 聊一句');
  const first = bubble(); expect(chats).toContain(first);
  press('和 GPT 聊一句'); expect(chats).toContain(bubble()); expect(bubble()).not.toBe(first);
  act(() => { vi.advanceTimersByTime(8000); });
  expect(bubble()).toBe('来了，我先看看桌上有什么。');
  press('和 GPT 聊一句');
  ui.rerender(<EmployeeCard model="gpt-5.5" reaction="level-06/passed" />);
  expect(bubble()).toBe('贴出去了。都记着呢，一条没落。');
});
it('没连接模型时是剪影，没人说话，也点不了；表里没有的模型显示填写的名称', () => {
  const ui = render(<EmployeeCard model={null} reaction="level-06/start" />);
  expect(ui.container.textContent).toContain('员工还没到岗'); expect(bubble()).toBeNull();
  expect(ui.container.querySelector('.employee-silhouette')).toBeTruthy(); expect(screen.queryByRole('button')).toBeNull();
  ui.rerender(<EmployeeCard model="my-model-v2" reaction="level-06/start" />);
  expect(ui.container.textContent).toContain('my-model-v2'); expect(bubble()).toBe('来了，我先看看桌上有什么。');
  expect(ui.container.querySelector('.employee-silhouette')).toBeTruthy();
});

it('有动态帧就循环播放；减少动态效果时只加载并显示第 1 帧', () => {
  vi.useFakeTimers();
  const employee = { ...employeeFor('deepseek'), frames: { idle: 1, work: 3 } };
  const ui = render(<EmployeePortrait employee={employee} state="work" still={false} />);
  const current = () => ui.container.querySelector('img[data-current=true]')?.getAttribute('src')?.match(/work-\d/)?.[0];
  const played = Array.from({ length: 4 }, () => { const now = current(); act(() => { vi.advanceTimersByTime(260); }); return now; });
  expect(played).toEqual(['work-1', 'work-2', 'work-3', 'work-1']);
  ui.rerender(<EmployeePortrait employee={employee} state="work" still />);
  expect(ui.container.querySelectorAll('img')).toHaveLength(1);
  act(() => { vi.advanceTimersByTime(1000); }); expect(current()).toBe('work-1');
});
it('系统设置为减少动效时自动停下', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  const ui = render(<EmployeeCard model="deepseek-chat" />);
  expect(ui.container.querySelector('.employee-portrait')?.getAttribute('data-motion')).toBe('none');
});
it('图加载失败就换成剪影', () => {
  const ui = render(<EmployeeCard model="deepseek-chat" reaction="level-06/start" />);
  fireEvent.error(ui.container.querySelector('img')!);
  expect(ui.container.querySelector('.employee-silhouette')).toBeTruthy(); expect(bubble()).toBe('来了，我先看看桌上有什么。');
});

const line = () => document.querySelector('.story-text')?.textContent;
it.each([['先别急，有多少？', '日志、来信、线路记录，三大摞。'], ['你还好吗？', '还行，就是桌子不太行。']])('开场逐句往下走，回“%s”只影响下一句', (choice, reply) => {
  const onClose = vi.fn(); render(<StoryDialog scene="level-06/opening" model="deepseek-chat" onClose={onClose} />);
  expect(line()).toBe('站长，早……不对，我一夜没睡。'); expect(document.activeElement?.textContent).toBe('继续');
  press('继续'); press('继续');
  expect(screen.queryByRole('button', { name: '继续' })).toBeNull(); expect(document.activeElement?.textContent).toBe('先别急，有多少？');
  press(choice); expect(line()).toBe(reply); expect(document.activeElement?.textContent).toBe('继续');
  const rest: (string | null | undefined)[] = []; for (let i = 0; i < 3; i++) { press('继续'); rest.push(line()); }
  expect(rest).toEqual(['我的工作台就这么大，摆满了就放不下新的。', '今天得写一份公告，跟大家说清楚。', '您提的要求我都记着。……只要还在桌上。']);
  expect(onClose).not.toHaveBeenCalled(); press('开始干活'); expect(onClose).toHaveBeenCalledTimes(1);
});
it('能从头再看，能跳过，按 Esc 等于跳过；关掉以后焦点回到原处', () => {
  const opener = document.body.appendChild(document.createElement('button')); opener.focus();
  const onClose = vi.fn(), ui = render(<StoryDialog scene="level-06/opening" model={null} onClose={onClose} />);
  expect(document.querySelector('.story-speaker strong')?.textContent).toBe('员工');
  press('继续'); press('从头再看'); expect(line()).toBe('站长，早……不对，我一夜没睡。');
  press('跳过'); expect(onClose).toHaveBeenCalledTimes(1);
  expect(fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))).toBe(false); expect(onClose).toHaveBeenCalledTimes(2);
  ui.unmount(); expect(document.activeElement).toBe(opener); opener.remove();
});
it('Tab 在对话框里转圈', () => {
  render(<StoryDialog scene="level-06/opening" model="gpt-5.5" onClose={() => {}} />);
  fireEvent.keyDown(document.activeElement!, { key: 'Tab' }); expect(document.activeElement?.textContent).toBe('跳过');
  fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey: true }); expect(document.activeElement?.textContent).toBe('继续');
});
it('收尾先给感谢信，再由员工说一句', () => {
  render(<StoryDialog scene="level-06/closing" model="gpt-5.5" onClose={() => {}} />);
  expect(document.querySelector('.story-letter')?.textContent).toContain('谢谢没写我的名字。');
  press('继续'); expect(line()).toBe('下次下雨，我先把桌子收好。'); screen.getByRole('button', { name: '收好信' });
});

it('没看过就自动打开，关掉以后记住；重看不受影响', () => {
  const seen = createStorySeen(), view = renderHook(({ ready }) => useScene('level-06/opening', { model: 'gpt-5.5', seen, ready }), { initialProps: { ready: false } });
  expect(view.result.current.open).toBe(false);
  view.rerender({ ready: true }); expect(view.result.current.open).toBe(true);
  act(() => view.result.current.close()); expect(view.result.current.open).toBe(false);
  act(() => view.result.current.replay()); expect(view.result.current.open).toBe(true);
  // 换一个存储对象，等于下次打开页面。
  expect(createStorySeen().has('level-06/opening')).toBe(true);
  expect(createStorySeen('agent-learning-demo-story-seen').has('level-06/opening')).toBe(false);
});
it.each(['{坏的', '{"a":1}', '[1,null]'])('记录坏了（%s）当作没看过，之后照常能记', broken => {
  localStorage.setItem('agent-learning-story-seen', broken);
  const seen = createStorySeen(); expect(seen.has('level-06/opening')).toBe(false);
  seen.mark('level-06/opening'); expect(createStorySeen().has('level-06/opening')).toBe(true);
});
it('浏览器不让存也能用，这次打开期间仍然记得', () => {
  vi.stubGlobal('localStorage', { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } });
  const seen = createStorySeen(); expect(seen.has('level-06/opening')).toBe(false);
  seen.mark('level-06/opening'); expect(seen.has('level-06/opening')).toBe(true);
});

it('一关的开场等页面准备好才放，收尾等通过才放；能重看开场，演示另记一份', () => {
  const scenes = { opening: 'level-01/opening', closing: 'level-01/closing', model: 'deepseek-chat' } as const, title = () => screen.queryByRole('dialog')?.querySelector('h2')?.textContent ?? null;
  const ui = render(<LevelScenes {...scenes} ready={false} passed={false} replays={0} />);
  expect(title()).toBeNull();
  ui.rerender(<LevelScenes {...scenes} ready passed={false} replays={0} />); expect(title()).toBe('第一关 · 开业第一天');
  press('跳过'); expect(title()).toBeNull(); expect(createStorySeen().has('level-01/opening')).toBe(true);
  ui.rerender(<LevelScenes {...scenes} ready passed replays={0} />); expect(title()).toBe('第一位客人的回信');
  press('跳过'); expect(title()).toBeNull();
  ui.rerender(<LevelScenes {...scenes} ready passed replays={1} />); expect(title()).toBe('第一关 · 开业第一天');
  press('跳过'); ui.unmount();
  render(<LevelScenes {...scenes} ready passed={false} replays={0} storageKey="agent-learning-demo-story-seen" />);
  expect(title()).toBe('第一关 · 开业第一天');
});
