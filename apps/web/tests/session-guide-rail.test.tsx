// 会话关右边的引导：随手查在头部，做完的任务按钮另起一行。
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { sessionTaskCount } from '../src/levels/session/guide';
import { levelSevenGuide } from '../src/levels/session/level-07/tasks';
import { SessionGuideRail } from '../src/levels/session/SessionGuideRail';
import type { SessionGuideRailProps } from '../src/levels/session/SessionGuideRail';

const intro = levelSevenGuide.tasks[0]!;
const props = (change: Partial<SessionGuideRailProps> = {}): SessionGuideRailProps => ({
  level: levelSevenGuide, view: { task: intro, number: 1, name: '导入', total: sessionTaskCount(levelSevenGuide), teach: intro.teach, seen: null, steps: [], at: -1, complete: true, problems: [] },
  model: null, reaction: null, lookup: [{ title: '告示的格式', text: '一行标题，三条要点。' }, { title: '评测看什么', text: '看格式对不对。' }], page: 'sessions', blocked: null, busy: false,
  go: vi.fn(), skip: vi.fn(), skipIntro: vi.fn(), compare: vi.fn(), finish: vi.fn(), next: vi.fn(), replayOpening: vi.fn(), ...change,
});

beforeEach(() => { localStorage.clear(); });
afterEach(cleanup);

it('随手查在引导头部，点开一条一行，最后一行重看开场；引导正文里不再有随手查', () => {
  const given = props(); render(<SessionGuideRail {...given} />);
  const toggle = screen.getByRole('button', { name: '随手查' });
  expect(toggle.closest('.guide-head')).toBeTruthy(); expect(document.querySelector('.guide-body')?.textContent).not.toContain('重看开场');
  fireEvent.click(toggle);
  const panel = screen.getByRole('region', { name: '随手查' });
  expect([...panel.querySelectorAll('li > button')].map(row => row.textContent)).toEqual(['告示的格式', '评测看什么', '重看开场']);
  fireEvent.click(screen.getByRole('button', { name: '评测看什么' })); expect(panel.textContent).toContain('看格式对不对。'); expect(panel.textContent).not.toContain('一行标题');
  fireEvent.click(screen.getByRole('button', { name: '重看开场' })); expect(given.replayOpening).toHaveBeenCalledTimes(1); expect(screen.queryByRole('region', { name: '随手查' })).toBeNull();
});

it('导入做完没有“学到了”：“导入 完成”下面另起一行放“下一个任务”，下一个任务进不去的原因写在按钮下面', () => {
  const ui = render(<SessionGuideRail {...props()} />);
  const card = document.querySelector('.guide-finished')!, next = screen.getByRole('button', { name: `下一个任务：${levelSevenGuide.tasks[1]!.title}` });
  expect(card.querySelector(':scope > strong')?.textContent).toBe('导入 完成'); expect(card.querySelector(':scope > p')).toBeNull();
  expect(next.parentElement?.className).toBe('guide-finished-actions'); expect(card.querySelector(':scope > strong')?.nextElementSibling).toBe(next.parentElement);
  ui.rerender(<SessionGuideRail {...props({ blocked: '方案还有要改的地方' })} />);
  expect(screen.getByRole('button', { name: /下一个任务/ }).hasAttribute('disabled')).toBe(true); expect(document.querySelector('.guide-finished-actions + .session-guide-blocked')?.textContent).toBe('方案还有要改的地方');
});
