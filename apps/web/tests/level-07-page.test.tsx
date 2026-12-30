// @vitest-environment jsdom
// 第七关的页面：Skill 页的可用列表、写 read_skill 的那一块、每一步的提示和对照表。状态来自真的本地后端，只有模型是假线路。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { skillSnapshot } from '@agent-learning/contracts';
import type { SkillSnapshot, SolutionSpec } from '@agent-learning/contracts';
import { contextReference } from '../../../packages/levels/src/context-management';
import { EXAMPLE_SKILLS } from '../../../packages/levels/src/example-skills';
import { readSkillDeclaration, readSkillEnabled, readSkillReady, skillsDefinition, skillsReference, SKILLS_INPUTS } from '../../../packages/levels/src/skills-level';
import { sessionPage, sessionSolution, sessionWire } from '../../../tests/fixtures/level05/page';
import type { SessionPage, WireStep } from '../../../tests/fixtures/level05/page';
import { SkillComparison, SkillPanel, skillState, summarizeSkillRun } from '../src/levels/session/SkillPanel';
import { ToolOffers } from '../src/levels/session/ToolOffers';
import { practisedByAll, sessionGuideView } from '../src/levels/session/guide';
import type { SessionGuideNow } from '../src/levels/session/guide';
import { nextStep, reaction } from '../src/levels/session/level-07/progress';
import { levelSevenGuide } from '../src/levels/session/level-07/tasks';
import { levelSevenPage } from '../src/levels/session/level-07/page';
import { getSessionPage } from '../src/levels/session/pages';
import { SkillStore } from '../src/workspace/skill-store';

const pages: SessionPage[] = [];
afterEach(async () => { cleanup(); for (const page of pages.splice(0)) await page.close(); });
const [notice, faqCard] = EXAMPLE_SKILLS.map(item => item.name) as [string, string];
const solution = (round: number) => skillsReference(contextReference(sessionSolution(5), 5), round);
const say = (text: string): WireStep => ({ text, usage: { input: 1200, output: 200 } });
async function open(steps: WireStep[], skills: () => SkillSnapshot = () => skillSnapshot(EXAMPLE_SKILLS.map(item => item.skill))) {
  const page = await sessionPage({ wire: sessionWire({ steps }), levelId: 'skills-resources', solution: solution(2), skills: async () => skills() }); pages.push(page);
  await page.control.create('糖糖的告示', 'parcels');
  return { page, run: async (round: number, text: string) => page.runTask(await page.configure(solution(round)), text) };
}
const progress = (page: SessionPage, round: number, value: SolutionSpec = solution(round)) => ({ round, archive: page.archive(), state: page.control.getSnapshot(), status: null, wiringDone: true, report: null, solution: value });

/** 任务 3（导入也算，是第 4 个）的引导现在什么样。skills：可用列表里现在有几份。 */
function lastTask(page: SessionPage, change: Partial<SessionGuideNow> = {}) {
  const now: SessionGuideNow = { definition: skillsDefinition, round: 3, archive: page.archive(), archives: page.control.getSnapshot().archives, solution: solution(3), looked: [], trials: {}, passed: false, finished: false, skills: 2, ...change };
  const view = sessionGuideView(levelSevenGuide, { task: 4, looked: now.looked, finished: false }, now), of = (id: string) => view.steps.find(item => item.step.id === id)!, at = view.steps[view.at]!;
  return { ticked: of('run').done, hint: of('run').hint, compare: of('compare').hint, at: at.step, says: at.hint, practised: practisedByAll(now, 3), compared: view.task.compare!.runs(now).after?.runId };
}

describe('第七关的页面', () => {
  it('登记好了：第 7 关、三轮，每轮有说明；Skill 页第 3 轮有对照表', () => {
    expect(getSessionPage('skills-resources')).toBe(levelSevenPage);
    expect(levelSevenPage.number).toBe(7); expect(Object.keys(levelSevenPage.rounds)).toEqual(['1', '2', '3']);
    expect(levelSevenPage.skills).toMatchObject({ compareRound: 3 }); expect(levelSevenPage.skills!.compare.map(item => item.title)).toEqual(['糖糖的告示', '周老师的问答']);
  });
  it('可用列表：加示例、导入、编辑和移除都存进浏览器；坏文件不收；运行时锁住', async () => {
    const store = new SkillStore(`skills-${crypto.randomUUID()}`), workspaceId = crypto.randomUUID();
    const view = render(<SkillPanel store={store} workspaceId={workspaceId} examples={EXAMPLE_SKILLS} archive={null} locked={false} />);
    const examples = within(await screen.findByRole('region', { name: '示例' }));
    await waitFor(() => expect((examples.getAllByRole('button', { name: '加入可用列表' })[0] as HTMLButtonElement).disabled).toBe(false));
    // 预览一次只展开一份：第二份开了，第一份收起来，不会把它挤到屏幕外面。
    const previews = view.container.querySelectorAll<HTMLDetailsElement>('[aria-label="示例"] details'), open = () => [...previews].map(item => item.open), tap = (index: number) => fireEvent.click(previews[index]!.querySelector('summary')!);
    expect(previews[0]!.querySelector('.raw-text')!.classList.contains('raw-text-wrap')).toBe(true); tap(0); expect(open()).toEqual([true, false]); tap(1); expect(open()).toEqual([false, true]); tap(1); expect(open()).toEqual([false, false]);
    fireEvent.click(examples.getAllByRole('button', { name: '加入可用列表' })[0]!);
    expect(await screen.findByText(`加入了 ${notice}。`)).toBeTruthy(); expect((await store.list(workspaceId)).map(item => item.name)).toEqual([notice]);
    expect(screen.getByRole('heading', { name: '可用列表（1 / 4）' })).toBeTruthy(); expect(screen.getByText('已在可用列表', { selector: '.skill-state' })).toBeTruthy();
    expect(examples.getByText('已在可用列表').closest('button')).toBeNull();
    expect(examples.getAllByRole('button', { name: '加入可用列表' })).toHaveLength(1);
    // 导入一份坏的：说出哪里不对，什么也不存
    fireEvent.change(screen.getByRole('textbox', { name: 'SKILL.md 原文' }), { target: { value: '没有开头的那几行' } }); fireEvent.click(screen.getByRole('button', { name: '导入' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).not.toBe('')); expect(await store.list(workspaceId)).toHaveLength(1);
    // 导入一份好的
    fireEvent.change(screen.getByRole('textbox', { name: 'SKILL.md 原文' }), { target: { value: EXAMPLE_SKILLS[1]!.file } }); fireEvent.click(screen.getByRole('button', { name: '导入' }));
    expect(await screen.findByText(new RegExp(`收下了 ${faqCard}`))).toBeTruthy(); expect((await store.list(workspaceId)).map(item => item.name)).toEqual([notice, faqCard]);
    // 编辑、移除
    const card = () => view.container.querySelector(`[data-skill="${faqCard}"]`) as HTMLElement;
    fireEvent.click(within(card()).getByRole('button', { name: '编辑' })); fireEvent.change(within(card()).getByRole('textbox', { name: '用途' }), { target: { value: '出三道问答。' } }); fireEvent.click(within(card()).getByRole('button', { name: '保存' }));
    expect(await screen.findByText(`改好了 ${faqCard}。`)).toBeTruthy(); expect((await store.list(workspaceId))[1]!.description).toBe('出三道问答。');
    fireEvent.click(within(card()).getByRole('button', { name: '移除' })); expect(await screen.findByText(`移走了 ${faqCard}。`)).toBeTruthy(); expect(await store.list(workspaceId)).toHaveLength(1);
    // 运行中锁住
    view.rerender(<SkillPanel store={store} workspaceId={workspaceId} examples={EXAMPLE_SKILLS} archive={null} locked />);
    expect(screen.getByText(/正在运行，可用列表暂时不能改/)).toBeTruthy(); expect([...view.container.querySelectorAll<HTMLButtonElement>('.actions button, .skill-card > button')].every(button => button.disabled)).toBe(true);
  });
  it('双击“工具定义”写 read_skill：名称写错当场说；写好点一下就加进来，执行工具一起认得', () => {
    let current = solution(1); const change = vi.fn((next: (value: SolutionSpec) => SolutionSpec) => { current = next(current); });
    const offers = levelSevenPage.canvas!.tools!; expect(offers.map(offer => [offer.id, offer.how, offer.from])).toEqual([['read-skill', 'write', 2]]);
    const view = render(<ToolOffers offers={offers} solution={current} change={change} />), add = () => screen.getByRole('button', { name: '加进来' }) as HTMLButtonElement;
    expect((screen.getByRole('textbox', { name: '名称' }) as HTMLInputElement).value).toBe(''); expect(add().disabled).toBe(true);
    fireEvent.change(screen.getByRole('textbox', { name: '名称' }), { target: { value: 'read_skills' } }); fireEvent.change(screen.getByRole('textbox', { name: '用途' }), { target: { value: '读一份 Skill 的正文' } });
    expect(screen.getByRole('alert').textContent).toMatch(/名称要写 read_skill/); expect(add().disabled).toBe(true);
    fireEvent.change(screen.getByRole('textbox', { name: '名称' }), { target: { value: 'read_skill' } }); expect(screen.queryByRole('alert')).toBeNull(); fireEvent.click(add());
    expect(readSkillDeclaration(current)?.function.description).toBe('读一份 Skill 的正文'); expect(readSkillEnabled(current)).toBe(true); expect(readSkillReady(current)).toBe(true);
    // 改一句用途：关掉就存。清空了不算改
    view.rerender(<ToolOffers offers={offers} solution={current} change={change} />); fireEvent.change(screen.getByRole('textbox', { name: '用途' }), { target: { value: '需要写法时先读正文' } });
    view.unmount(); expect(readSkillDeclaration(current)?.function.description).toBe('需要写法时先读正文');
    const again = render(<ToolOffers offers={offers} solution={current} change={change} />); fireEvent.change(screen.getByRole('textbox', { name: '用途' }), { target: { value: '  ' } });
    again.unmount(); expect(readSkillDeclaration(current)?.function.description).toBe('需要写法时先读正文');
    // 正在跑的时候只能看
    const locked = render(<ToolOffers offers={offers} solution={current} change={null} />); expect((screen.getByRole('textbox', { name: '用途' }) as HTMLTextAreaElement).readOnly).toBe(true); expect(screen.queryByRole('button', { name: '去掉' })).toBeNull(); locked.unmount();
    render(<ToolOffers offers={offers} solution={current} change={change} />); fireEvent.click(screen.getByRole('button', { name: '去掉' }));
    expect(readSkillDeclaration(current)).toBeUndefined(); expect(readSkillReady(current)).toBe(false);
  });
  it('提示、员工台词和正文状态跟着真实的运行走；第 3 轮的对照表来自两次运行的记录', async () => {
    const { page, run } = await open([say('有两份：写告示和出问答。'), { skills: [notice], usage: { input: 1300, output: 30 } }, say('{"kind":"notice"}')]);
    expect(nextStep(progress(page, 1))).toBeTruthy();
    await run(1, SKILLS_INPUTS.list); expect(reaction(progress(page, 1))).toBeTruthy();
    // 目录还没递给她，不说“看看目录”。
    const started = (round: number, list: boolean) => { const now = progress(page, round); return reaction({ ...now, solution: list ? now.solution : contextReference(sessionSolution(5), 5), state: { ...now.state, run: { ...now.state.run!, status: 'running' } } }); };
    expect(started(1, false)).toBe('level-07/no-list'); expect(started(1, true)).toBe('level-07/start');
    expect(nextStep(progress(page, 2, solution(1)))).toMatch(/read_skill/);
    const runId = await run(2, SKILLS_INPUTS.notice);
    expect(skillState(page.archive(), notice)).toBe('正文已进入本次上下文（从第 2 次请求起）'); expect(skillState(page.archive(), faqCard)).toBe('已在可用列表');
    const summary = summarizeSkillRun(page.archive(), runId, '{"kind":"notice"}');
    expect(summary).toEqual({ firstRequest: '系统提示、Skill 清单、任务', skills: notice, fromRequest: '第 2 次', kind: 'notice' });
    render(<SkillComparison columns={[{ title: '糖糖的告示', summary }, { title: '周老师的问答', summary: null }]} />);
    const table = within(screen.getByRole('table', { name: '两个任务的对照' }));
    expect(table.getByRole('row', { name: /读了哪份 Skill/ }).textContent).toContain(notice); expect(table.getAllByText('还没做')).toHaveLength(4);
  }, 60_000);
  it('任务 3 第 1 步：读过问答那份的正文才打勾；没读的，照记录说为什么、去哪弄好。后端第 3 轮的判定不变', async () => {
    const both = EXAMPLE_SKILLS.map(item => item.skill), wrote = say('1. 问：包裹能免费放几天？答：3 天。'); let have = both;
    const { page, run } = await open([
      { skills: [notice] }, say('{"kind":"notice"}'), wrote, wrote, wrote, { skills: ['faq'] }, wrote, { skills: [notice] }, wrote, { skills: [notice] }, { skills: [faqCard] }, say('{"kind":"faq"}'), wrote,
    ], () => skillSnapshot(have));
    const fresh = async (round = 3) => { await page.control.create('周老师的问答', 'parcels'); return run(round, SKILLS_INPUTS.faq); };
    await run(2, SKILLS_INPUTS.notice); expect(lastTask(page)).toMatchObject({ ticked: false, hint: '', practised: false }); expect(lastTask(page).at.id).toBe('run');
    // 问答那份移走了再跑：不打勾，先叫她把那份加回来。加好了，还停在第 1 步，叫再跑一次。
    have = both.slice(0, 1); await fresh();
    const gone = lastTask(page, { skills: 1 }); expect(gone).toMatchObject({ ticked: false, practised: true, at: { id: 'mend-faq', go: 'skills', help: { does: 'skills' } } });
    expect(gone.says).toBe('她这次没读手册。递给她的目录里只有 notice-card，没有 faq-card。加好了，再新建一个会话跑一次。');
    const back = lastTask(page, { skills: 2 }); expect(back.at.id).toBe('run'); expect(back.says).toBe('她这次没读手册。递给她的目录里只有 notice-card，没有 faq-card。“Skill”的可用列表里有它了，就再新建一个会话跑一次。');
    // 一份都没有：递过去的没有目录。
    have = []; await fresh(); expect(lastTask(page, { skills: 0 })).toMatchObject({ ticked: false, at: { id: 'mend-faq' } }); expect(lastTask(page, { skills: 0 }).says).toContain('她这次没读手册。递给她的东西里没有目录。');
    // 目录里有，她没去要；要的名称不对；读的是另一份。
    have = both; await fresh(); expect(lastTask(page)).toMatchObject({ ticked: false, practised: true, at: { id: 'run' }, says: '她这次没读手册。目录里有 faq-card，她没去要它的正文。双击“工具定义”，把 read_skill 的用途写清楚，再新建一个会话跑一次。' });
    await fresh(); expect(lastTask(page)).toMatchObject({ ticked: false, says: '她这次没读手册。目录里有 faq-card，她要的是 faq，没读到。再新建一个会话跑一次。' });
    await fresh(); expect(lastTask(page)).toMatchObject({ ticked: false, says: '她这次读的是 notice-card，没读问答那份。目录里有 faq-card，她没去要它的正文。到“Skill”把两份的用途分清楚，再新建一个会话跑一次。' });
    // 评测已经过了的不拦：评测不看读了哪一份。没读过，就不说两次各读了哪份。
    expect(lastTask(page, { passed: true }).ticked).toBe(true); expect(lastTask(page, { passed: true }).compare).not.toContain('这次读的是');
    // 读了告示那份又读问答那份，也算。照记录写两份都读了。
    const read = await fresh(); expect(lastTask(page)).toMatchObject({ ticked: true, at: { id: 'compare' }, says: '任务 2 读的是 notice-card，这次读的是 notice-card、faq-card。', compared: read });
    // 后来又跑一次没读的，不退回；“对照”放的还是读过的那次，和写的一样。
    await fresh(); expect(lastTask(page)).toMatchObject({ ticked: true, compared: read });
  }, 60_000);
  it('任务 3 第 1 步：那次没有 read_skill，就说她要不到；问答那份改过名称，读了照样算', async () => {
    const renamed = [EXAMPLE_SKILLS[0]!.skill, { ...EXAMPLE_SKILLS[1]!.skill, name: 'ask-answer' }], wrote = say('1. 问：包裹能免费放几天？答：3 天。');
    const { page, run } = await open([wrote, wrote, { skills: ['ask-answer'] }, say('{"kind":"faq"}')], () => skillSnapshot(renamed)), fresh = async (round: number) => { await page.control.create('周老师的问答', 'parcels'); await run(round, SKILLS_INPUTS.faq); };
    await fresh(1); expect(lastTask(page)).toMatchObject({ ticked: false, says: '她这次没读手册。目录里有 ask-answer，可她手上没有 read_skill，要不到正文。双击“工具定义”看它在不在，再新建一个会话跑一次。' });
    await fresh(3); expect(lastTask(page)).toMatchObject({ ticked: false, at: { id: 'run' } }); expect(lastTask(page).says).toContain('目录里有 ask-answer，她没去要它的正文。');
    await fresh(3); expect(lastTask(page).ticked).toBe(true);
  }, 60_000);
});
