// @vitest-environment jsdom
// 第十一关第 5 步：演示的“帮我做这一步”点按钮，只有“六件都改对”那步替他改方案；毕业页的一排章和通关日期；毕业那一轮怎么认；
// 自由试运行：选底稿、开对话、单独一本小本子、默认有人在旁边。演示里不能自由试运行。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AnniversaryRound, SolutionSpec } from '@agent-learning/contracts';
import { codingReference, contextReference, integratedReference, memoryReference, skillsReference, subagentsReference } from '../../../packages/levels/src';
import { CANVAS_LEVEL_IDS } from '../../../packages/levels/src/canvas-tasks';
import { DISPATCH_DRAFTS } from '../../../packages/levels/src/dispatch-program';
import { INTEGRATED_TOPICS } from '../../../packages/levels/src/integrated-level';
import { courseLevels, levelStamp } from '../src/levels/course-stamps';
import { sessionHelp } from '../src/levels/session/help';
import { sessionGuidedLevels } from '../src/levels/session/levels';
import { levelElevenGuide } from '../src/levels/session/level-11/tasks';
import { groupAllRight } from '../src/levels/session/level-11/lesson-view';
import { AnniversaryFreeRun, AnniversaryGraduation, FREE_SOURCES, graduationDelivery, graduationLevels, levelStamps, roundGraduated } from '../src/levels/session/level-11/GraduationPanel';
import type { CourseLevel } from '../src/levels/session/level-11/GraduationPanel';
import { AnniversaryRoutes, freeBook, freeProject } from '../src/levels/session/level-11/routes';
import type { AnniversaryHost } from '../src/levels/session/page';
import { anniversaryRoutesFor } from '../src/levels/session/lifetime';
import { MemoryStore } from '../src/workspace/memory-store';
import { ProjectStore } from '../src/workspace/project-store';
import { sessionSolution } from '../../../tests/fixtures/level05/page';

afterEach(cleanup);

const solution = (round: number): SolutionSpec => integratedReference(subagentsReference(codingReference(memoryReference(skillsReference(contextReference(sessionSolution(5), 5), 3), 4), 5), 5), round);
const round = (extra: Partial<AnniversaryRound> = {}): AnniversaryRound => ({
  roundId: 'round-1', status: 'completed', conclusion: 'passed', origin: 'real', startedAt: '2026-12-19T10:00:00.000Z', endedAt: '2026-12-19T11:00:00.000Z',
  sets: [{ setId: 'bridge', attempts: [], result: 'success' }, { setId: 'ferry', attempts: [], result: 'failure' }, { setId: 'market', attempts: [], result: 'success' }], ...extra,
} as unknown as AnniversaryRound);
const COURSE_IDS = [...CANVAS_LEVEL_IDS, ...sessionGuidedLevels().map(level => level.levelId)];

describe('演示的“帮我做这一步”（第十一关）', () => {
  it('每一步都有：点按钮、开对话、看窗口', () => {
    const helps = levelElevenGuide.tasks.flatMap(task => task.steps.map(step => [step.id, sessionHelp(step)?.does ?? null]));
    expect(helps).toEqual([
      ['questions', 'look'], ['rehearse', 'rehearse'], ['verdict', 'look'],
      ['opening', 'look'], ['morning', 'practice'], ['afternoon', 'practice'], ['compare', 'look'],
      ['preview', 'look'], ['group', 'look'], ['rehearse', 'rehearse'], ['compare', 'look'],
      ['replay', 'look'], ['overfit', 'look'], ['rehearse', 'rehearse'], ['compare', 'look'],
      ['rules', 'look'], ['evaluate', 'evaluate'], ['records', 'look'], ['finish', 'finish'],
    ]);
    const steps = levelElevenGuide.tasks.flatMap(task => task.steps);
    expect(steps.find(step => step.id === 'morning')!.help).toEqual({ does: 'practice', setId: 'home', half: 'morning' });
    expect(steps.filter(step => step.id === 'rehearse').map(step => step.help)).toEqual([{ does: 'rehearse', setId: 'home' }, { does: 'rehearse', setId: 'home' }, { does: 'rehearse', setId: 'old-street' }]);
  });

  it('参考方案：第 1 轮“没人在旁边那组”还差一件，留给他改；第 2 轮起六件都对，“帮我做这一步”换上的就是它', () => {
    expect(groupAllRight(solution(1))).toBe(false);
    expect(groupAllRight(solution(2))).toBe(true);
    expect(groupAllRight(solution(4))).toBe(true);
  });
});

describe('毕业页的一排章', () => {
  it('每关的章是那关最后一个任务的章', () => {
    expect(COURSE_IDS).toHaveLength(11);
    expect(COURSE_IDS.map(levelStamp)).toEqual(['开业大吉', '记住了', '先取后寄', '一件没落', '各办各的', '一条没落', '各用各的', '照现在的规矩', '权限守着', '一起办完', '毕业']);
    expect(levelStamp('not-a-level')).toBe('通关');
  });

  it('通关日期：会话关取现在这一版最早的一份通关记录，画布关用查好的时间', () => {
    const levels = COURSE_IDS.slice(3, 6).map(id => ({ id, version: '2.0.0', title: id }));
    const list = courseLevels(levels, [
      { levelId: levels[1]!.id, levelVersion: '2.0.0', createdAt: '2026-12-18T09:00:00.000Z' }, { levelId: levels[1]!.id, levelVersion: '2.0.0', createdAt: '2026-12-15T09:00:00.000Z' },
      // 关卡升版以前的通关不算。
      { levelId: levels[1]!.id, levelVersion: '1.0.0', createdAt: '2026-12-01T09:00:00.000Z' }, { levelId: levels[2]!.id, levelVersion: '1.0.0', createdAt: '2026-12-02T09:00:00.000Z' },
    ], { [levels[0]!.id]: '2026-12-10T09:00:00.000Z' });
    expect(list.map(level => level.passedAt)).toEqual(['2026-12-10T09:00:00.000Z', '2026-12-15T09:00:00.000Z', null]);
    expect(list[1]!.stamp).toBe('各办各的');
  });

  it('毕业那一轮：真的模型跑的通过才算；演示里 test 的也算，只是不记通关', () => {
    expect(roundGraduated(round(), false)).toBe(true);
    expect(roundGraduated(round({ origin: 'test' }), false)).toBe(false);
    expect(roundGraduated(round({ origin: 'test' }), true)).toBe(true);
    expect(roundGraduated(round({ conclusion: 'not_passed' }), true)).toBe(false);
    expect(roundGraduated(null, true)).toBe(false);
    expect(graduationDelivery(round())).toEqual([{ station: '桥头站', result: '成功' }, { station: '渡口站', result: '失败' }, { station: '集市站', result: '成功' }]);
  });

  it('第十一关没有通关记录（演示）就用那一轮结束的时候；没拿到课程只有这一关', () => {
    expect(graduationLevels(null, round(), 'integrated')).toEqual([{ id: 'integrated', title: '综合挑战', stamp: '毕业', passedAt: '2026-12-19T11:00:00.000Z' }]);
    const course: CourseLevel[] = [{ id: 'subagents', title: '多个帮手', stamp: '一起办完', passedAt: '2026-12-18T00:00:00.000Z' }, { id: 'integrated', title: '综合挑战', stamp: '毕业', passedAt: null }];
    const levels = graduationLevels(course, round(), 'integrated');
    expect(levels.map(level => level.passedAt)).toEqual(['2026-12-18T00:00:00.000Z', '2026-12-19T11:00:00.000Z']);
    expect(levelStamps(levels)).toEqual([{ level: 1, title: '多个帮手', stamp: '一起办完', passed: true }, { level: 2, title: '综合挑战', stamp: '毕业', passed: true }]);
  });
});

/** 毕业页、自由试运行拿到的东西：只填它们用到的。 */
function host(extra: Partial<AnniversaryHost> = {}, graduation: AnniversaryRound | null = round()) {
  const workspaceId = `w-${crypto.randomUUID()}`;
  const services = { projectStore: new ProjectStore(crypto.randomUUID()), memoryStore: new MemoryStore(crypto.randomUUID()), projectTests: null } as unknown as AnniversaryHost['services'];
  const open = vi.fn(async () => undefined);
  const value = {
    services, workspaceId, demo: false, locked: false, running: false, archives: [], solution: solution(4),
    board: { graduationRound: async () => graduation } as unknown as AnniversaryHost['board'],
    now: { round: graduation, busy: false } as unknown as AnniversaryHost['now'],
    act: (work: () => Promise<void>) => { void work(); }, open, ...extra,
  } as unknown as AnniversaryHost;
  return { value, open, services, workspaceId };
}
const COURSE = async (): Promise<CourseLevel[]> => COURSE_IDS.map((id, index) => ({ id, title: `第 ${index + 1} 关`, stamp: levelStamp(id), passedAt: index < 10 ? '2026-12-18T00:00:00.000Z' : null }));

describe('毕业页', () => {
  it('十一个章都盖上（第十一关用评测那一轮的日子），三个按钮', async () => {
    const onFreeRun = vi.fn(), onLevels = vi.fn();
    render(<AnniversaryGraduation host={host().value} levelId="integrated" course={COURSE} connection={{ provider: 'DeepSeek', model: 'deepseek-chat' }} onFreeRun={onFreeRun} onLevels={onLevels} />);
    await waitFor(() => expect(screen.getByRole('list', { name: '十一关的通关章' }).querySelectorAll('li[data-passed=true]')).toHaveLength(11));
    expect(screen.queryByText(/这是演示/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '去自由试运行' })); fireEvent.click(screen.getByRole('button', { name: '回关卡列表' }));
    expect(onFreeRun).toHaveBeenCalledOnce(); expect(onLevels).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: '看毕业作品卡' }));
    expect(await screen.findByRole('button', { name: '存成图片' })).toBeTruthy();
  });

  it('演示里也能看这一页和作品卡，写“演示走完了”，不说毕业、不列章', async () => {
    render(<AnniversaryGraduation host={host({ demo: true }, round({ origin: 'test' })).value} levelId="integrated" connection={null} onFreeRun={vi.fn()} onLevels={vi.fn()} />);
    expect(await screen.findByRole('heading', { name: '演示走完了' })).toBeTruthy(); expect(screen.getByText('接上自己的 key 再走，才记成绩。')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/毕业了|没通关|test/); fireEvent.click(screen.getByRole('button', { name: '看毕业作品卡' })); expect(await screen.findByRole('button', { name: '存成图片' })).toBeTruthy();
  });
});

describe('自由试运行', () => {
  it('演示里不能自由试运行', () => {
    render(<AnniversaryFreeRun host={host({ demo: true }).value} />);
    expect(screen.getByText(/只能看演示回放，不能自由试运行/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: '开一个自由试运行的对话' })).toBeNull();
  });

  it('选底稿换进自由试运行的项目；开对话用自由试运行的主题；没人在旁边能切换', async () => {
    const { value, open, services, workspaceId } = host();
    const projects = services.projectStore!;
    await projects.load(freeProject(workspaceId), DISPATCH_DRAFTS['draft-1']);
    render(<AnniversaryFreeRun host={value} />);
    expect(screen.getByRole('heading', { name: '当前项目' })).toBeTruthy();
    const select = screen.getByRole('combobox', { name: '从哪份底稿开始' });
    expect([...select.querySelectorAll('option')].map(option => option.textContent)).toEqual(FREE_SOURCES.map(source => source.label));
    expect(FREE_SOURCES.map(source => source.id)).toEqual(['library', 'draft-1', 'draft-2', 'delivery', 'draft-3', 'delivery-10', 'home', 'old-street']);
    expect(screen.getByText('点“换成这份”后才载入。')).toBeTruthy();
    fireEvent.change(select, { target: { value: 'draft-3' } });
    expect((await projects.read(freeProject(workspaceId))).files).toEqual(DISPATCH_DRAFTS['draft-1']);
    fireEvent.click(screen.getByRole('button', { name: '换成这份' }));
    await waitFor(async () => expect((await projects.read(freeProject(workspaceId))).files).toEqual(DISPATCH_DRAFTS['draft-3']));
    fireEvent.click(screen.getByRole('button', { name: '开一个自由试运行的对话' }));
    expect(open).toHaveBeenCalledWith('自由试运行 1', INTEGRATED_TOPICS.free);
    const routes = anniversaryRoutesFor(services, workspaceId);
    expect(routes.route(INTEGRATED_TOPICS.free)).toEqual({ book: freeBook(workspaceId), project: freeProject(workspaceId), attended: true });
    fireEvent.click(screen.getByRole('checkbox', { name: /没人在旁边/ }));
    expect(routes.freeAttended()).toBe(false);
    expect(routes.route(INTEGRATED_TOPICS.free).attended).toBe(false);
  });

  it('自由试运行的本子和项目不碰练习、彩排的', () => {
    const routes = new AnniversaryRoutes('w');
    expect(routes.route('free')).toEqual({ book: 'w::anniversary:free', project: 'w::anniversary-free', attended: true });
    const listener = vi.fn(); routes.subscribe(listener);
    routes.setFreeAttended(false); routes.setFreeAttended(false);
    expect(listener).toHaveBeenCalledOnce();
    expect(routes.attended('home')).toBe(true);
  });
});
