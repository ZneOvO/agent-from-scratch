// 会话关右边的引导：随手查在头部，做完的任务按钮另起一行。
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { API_DOCS } from '../src/levels/canvas/lookup';
import { sessionTaskCount } from '../src/levels/session/guide';
import { levelFivePage } from '../src/levels/session/level-05/page';
import { levelFiveGuide } from '../src/levels/session/level-05/tasks';
import { levelSevenGuide } from '../src/levels/session/level-07/tasks';
import { sessionLookup } from '../src/levels/session/lookup';
import { SESSION_PAGES } from '../src/levels/session/pages';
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

it('随手查和“重看开场”在引导头部并排；点开是目录，点一条翻到那一条；引导正文里不再有', () => {
  const given = props(); render(<SessionGuideRail {...given} />);
  const toggle = screen.getByRole('button', { name: '随手查' }), replay = screen.getByRole('button', { name: '重看开场' });
  expect(toggle.closest('.guide-head')).toBeTruthy(); expect(toggle.parentElement!.nextElementSibling).toBe(replay); expect(document.querySelector('.guide-body')?.textContent).not.toContain('重看开场');
  fireEvent.click(toggle);
  const panel = screen.getByRole('region', { name: '随手查' });
  expect([...panel.querySelectorAll('h3, li > button')].map(row => row.textContent)).toEqual(['这一关', '告示的格式', '评测看什么']);
  fireEvent.click(screen.getByRole('button', { name: '评测看什么' })); expect(panel.textContent).toContain('看格式对不对。'); expect(panel.textContent).not.toContain('告示的格式');
  fireEvent.click(replay); expect(given.replayOpening).toHaveBeenCalledTimes(1); expect(screen.queryByRole('region', { name: '随手查' })).toBeNull();
});

it('第五关的随手查：分成四组，自己的几条在“这一关”里；接线页就是画布，“画布怎么用”也在', () => {
  render(<SessionGuideRail {...props({ lookup: sessionLookup('DeepSeek', levelFivePage) })} />); fireEvent.click(screen.getByRole('button', { name: '随手查' }));
  const groups = [...document.querySelectorAll('.guide-lookup-group')].map(group => [group.querySelector('h3')!.textContent, ...[...group.querySelectorAll('li > button')].map(row => row.textContent)]);
  expect(groups.map(group => group[0])).toEqual(['这一关', '接上模型', '花钱和 token', '画布和组件']);
  expect(groups[0]!.slice(1)).toEqual(['小测的格式', ...levelFivePage.lookup!.map(entry => entry.title), ...levelFivePage.generalHelp.length ? ['还是卡住了'] : []]); expect(groups.at(-1)).toEqual(['画布和组件', '画布怎么用', '只给数据的组件', '执行线', '什么是模块']); expect(groups[1]).toContain('API 文档在哪看');
  fireEvent.click(screen.getByRole('button', { name: 'API 文档在哪看' })); expect(screen.getAllByRole('link')).toHaveLength(API_DOCS.length);
});

it('第 5–11 关的随手查里，条目名字不重复：翻到哪一条是按名字找的', () => {
  for (const page of SESSION_PAGES) { const titles = sessionLookup('DeepSeek', page).map(entry => entry.title); expect(new Set(titles).size, titles.join('、')).toBe(titles.length); }
});

it('最后一个任务做完：按钮去下一关；没有地方可去就不放按钮，不再叫人去“作品与评测”', () => {
  const task = levelFiveGuide.tasks.at(-1)!, run = vi.fn(), done = (onward: SessionGuideRailProps['onward']) => props({ level: levelFiveGuide, view: { task, number: levelFiveGuide.tasks.length, name: '任务 6', total: 6, teach: task.teach, seen: null, steps: [], at: -1, complete: true, problems: [] }, onward: onward ?? null });
  const ui = render(<SessionGuideRail {...done({ label: '进入第六关', run })} />);
  expect(screen.getByText('这一关通关了')).toBeTruthy(); expect(document.querySelector('.guide-finished')!.textContent).toContain('学到了：有了会话');
  fireEvent.click(screen.getByRole('button', { name: '进入第六关' })); expect(run).toHaveBeenCalledTimes(1);
  ui.rerender(<SessionGuideRail {...done(null)} />); expect(document.querySelectorAll('.guide-finished-actions button')).toHaveLength(0); expect(document.body.textContent).not.toContain('去作品与评测');
});

it('导入做完没有“学到了”：“导入 完成”下面另起一行放“下一个任务”，下一个任务进不去的原因写在按钮下面', () => {
  const ui = render(<SessionGuideRail {...props()} />);
  const card = document.querySelector('.guide-finished')!, next = screen.getByRole('button', { name: `下一个任务：${levelSevenGuide.tasks[1]!.title}` });
  expect(card.querySelector(':scope > strong')?.textContent).toBe('导入 完成'); expect(card.querySelector(':scope > p')).toBeNull();
  expect(next.parentElement?.className).toBe('guide-finished-actions'); expect(card.querySelector(':scope > strong')?.nextElementSibling).toBe(next.parentElement);
  ui.rerender(<SessionGuideRail {...props({ blocked: '方案还有要改的地方' })} />);
  expect(screen.getByRole('button', { name: /下一个任务/ }).hasAttribute('disabled')).toBe(true); expect(document.querySelector('.guide-finished-actions + .session-guide-blocked')?.textContent).toBe('方案还有要改的地方');
});

it('“卡住了”：接错的指名说哪张、哪个口、该接到哪，不再写“也可能是接错了地方”；名字自己带引号的，外面不再套一层', () => {
  const step = { id: 'wire', text: '接一步', hint: '', go: 'kernel' as const }, locate = vi.fn(), base = { loose: [], missing: [], next: true, lit: false, light: vi.fn(), locate };
  const show = (stuck: SessionGuideRailProps['stuck']) => { cleanup(); const given = props({ page: 'kernel', stuck: stuck! }); render(<SessionGuideRail {...given} view={{ ...given.view, complete: false, at: 0, steps: [{ step, done: false, hint: '', said: null, trouble: null }] }} />); return document.querySelector('.guide-stuck')!.textContent!; };
  const wrong = show({ ...base, wrong: [{ id: 'module-compaction', name: '上下文压缩', text: '她要从循环历史拿换好的。到外面，把“压缩完”接到循环历史的“再次执行”。' }] });
  expect(wrong).toBe('接错了地方：上下文压缩：她要从循环历史拿换好的。到外面，把“压缩完”接到循环历史的“再次执行”。把该接的口亮出来'); fireEvent.click(screen.getByRole('button', { name: '上下文压缩' })); expect(locate).toHaveBeenCalledWith('module-compaction');
  expect(show({ ...base, next: false, move: { id: 'mine', name: '“工具执行”里的更新本轮上下文（接在“读取补充”后面）', to: '先拿到外面' } })).toBe('“工具执行”里的更新本轮上下文（接在“读取补充”后面）先拿到外面。');
  expect(show(base)).toContain('还差一处');
});

it('“对照”紧跟在任务标题下面：一打勾、一收起哪句话，它都不挪', () => {
  const task = levelFiveGuide.tasks[2]!, given = props({ level: levelFiveGuide }), view = { ...given.view, task, number: 3, complete: false, at: 1, steps: task.steps.map((step, index) => ({ step, done: index === 0, hint: '', said: null, trouble: null })) };
  render(<SessionGuideRail {...given} view={view} />); expect(document.querySelector('.guide-body h3')!.nextElementSibling?.textContent).toBe('对照：接载入会话之前和接好以后');
});
