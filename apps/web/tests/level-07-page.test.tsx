// @vitest-environment jsdom
// 第七关的页面：Skill 页的可用列表、read_skill 的设置、每一步的提示和对照表。状态来自真的本地后端，只有模型是假线路。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { skillSnapshot } from '@agent-learning/contracts';
import type { SolutionSpec } from '@agent-learning/contracts';
import { contextReference } from '../../../packages/levels/src/context-management';
import { EXAMPLE_SKILLS } from '../../../packages/levels/src/example-skills';
import { readSkillDeclaration, readSkillEnabled, skillsReference, SKILLS_INPUTS, withReadSkillDeclaration } from '../../../packages/levels/src/skills-level';
import { sessionPage, sessionSolution, sessionWire } from '../../../tests/fixtures/level05/page';
import type { SessionPage, WireStep } from '../../../tests/fixtures/level05/page';
import { ReadSkillSettings, SkillComparison, SkillPanel, skillState, summarizeSkillRun } from '../src/levels/session/SkillPanel';
import { nextStep, reaction } from '../src/levels/session/level-07/progress';
import { levelSevenPage } from '../src/levels/session/level-07/page';
import { getSessionPage } from '../src/levels/session/pages';
import { SkillStore } from '../src/workspace/skill-store';

const pages: SessionPage[] = [];
afterEach(async () => { cleanup(); for (const page of pages.splice(0)) await page.close(); });
const [notice, faqCard] = EXAMPLE_SKILLS.map(item => item.name) as [string, string];
const solution = (round: number) => skillsReference(contextReference(sessionSolution(5), 5), round);
const say = (text: string): WireStep => ({ text, usage: { input: 1200, output: 200 } });
async function open(steps: WireStep[]) {
  const page = await sessionPage({ wire: sessionWire({ steps }), levelId: 'skills-resources', solution: solution(2), skills: async () => skillSnapshot(EXAMPLE_SKILLS.map(item => item.skill)) }); pages.push(page);
  await page.control.create('糖糖的告示', 'parcels');
  return { page, run: async (round: number, text: string) => page.runTask(await page.configure(solution(round)), text) };
}
const progress = (page: SessionPage, round: number, value: SolutionSpec = solution(round)) => ({ round, archive: page.archive(), state: page.control.getSnapshot(), status: null, wiringDone: true, report: null, solution: value });

describe('第七关的页面', () => {
  it('登记好了：第 7 关、三轮，每轮有说明；Skill 页从第 2 轮起有 read_skill，第 3 轮有对照表', () => {
    expect(getSessionPage('skills-resources')).toBe(levelSevenPage);
    expect(levelSevenPage.number).toBe(7); expect(Object.keys(levelSevenPage.rounds)).toEqual(['1', '2', '3']);
    expect(levelSevenPage.skills).toMatchObject({ readFromRound: 2, compareRound: 3 }); expect(levelSevenPage.skills!.compare.map(item => item.title)).toEqual(['糖糖的告示', '周老师的问答']);
  });
  it('可用列表：加示例、导入、编辑和移除都存进浏览器；坏文件不收；运行时锁住', async () => {
    const store = new SkillStore(`skills-${crypto.randomUUID()}`), workspaceId = crypto.randomUUID();
    const view = render(<SkillPanel store={store} workspaceId={workspaceId} examples={EXAMPLE_SKILLS} archive={null} locked={false} />);
    const examples = within(await screen.findByRole('region', { name: '示例' }));
    await waitFor(() => expect((examples.getAllByRole('button', { name: '加入可用列表' })[0] as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(examples.getAllByRole('button', { name: '加入可用列表' })[0]!);
    expect(await screen.findByText(`加入了 ${notice}。`)).toBeTruthy(); expect((await store.list(workspaceId)).map(item => item.name)).toEqual([notice]);
    expect(screen.getByRole('heading', { name: '可用列表（1 / 4）' })).toBeTruthy(); expect(screen.getByText('已在可用列表', { selector: '.skill-state' })).toBeTruthy();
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
  it('read_skill 的设置：名字写错不让保存；保存以后才能勾上', () => {
    let current = solution(1); const onChange = vi.fn((next: (value: SolutionSpec) => SolutionSpec) => { current = next(current); });
    const view = render(<ReadSkillSettings solution={current} disabled={false} onChange={onChange} />);
    const check = screen.getByRole('checkbox', { name: '在“执行工具”里勾上 read_skill' }); expect((check as HTMLInputElement).disabled).toBe(true);
    fireEvent.change(screen.getByRole('textbox', { name: '名称' }), { target: { value: 'read_skills' } }); expect(screen.getByText(/名称要写 read_skill/)).toBeTruthy();
    expect((screen.getByRole('button', { name: '保存工具定义' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '填入示例' })); fireEvent.click(screen.getByRole('button', { name: '保存工具定义' }));
    expect(readSkillDeclaration(current)?.function.name).toBe('read_skill'); expect(readSkillEnabled(current)).toBe(false);
    view.rerender(<ReadSkillSettings solution={current} disabled={false} onChange={onChange} />); fireEvent.click(screen.getByRole('checkbox', { name: '在“执行工具”里勾上 read_skill' }));
    expect(readSkillEnabled(current)).toBe(true);
    expect(readSkillEnabled(withReadSkillDeclaration(current, null))).toBe(false);
  });
  it('提示、员工台词和正文状态跟着真实的运行走；第 3 轮的对照表来自两次运行的记录', async () => {
    const { page, run } = await open([say('有两份：写告示和出问答。'), { skills: [notice], usage: { input: 1300, output: 30 } }, say('{"kind":"notice"}')]);
    expect(nextStep(progress(page, 1))).toBeTruthy();
    await run(1, SKILLS_INPUTS.list); expect(reaction(progress(page, 1))).toBeTruthy();
    expect(nextStep(progress(page, 2, solution(1)))).toMatch(/read_skill/);
    const runId = await run(2, SKILLS_INPUTS.notice);
    expect(skillState(page.archive(), notice)).toBe('正文已进入本次上下文（从第 2 次请求起）'); expect(skillState(page.archive(), faqCard)).toBe('已在可用列表');
    const summary = summarizeSkillRun(page.archive(), runId, '{"kind":"notice"}');
    expect(summary).toEqual({ firstRequest: '系统提示、Skill 清单、任务', skills: notice, fromRequest: '第 2 次', kind: 'notice' });
    render(<SkillComparison columns={[{ title: '糖糖的告示', summary }, { title: '周老师的问答', summary: null }]} />);
    const table = within(screen.getByRole('table', { name: '两个任务的对照' }));
    expect(table.getByRole('row', { name: /读了哪份 Skill/ }).textContent).toContain(notice); expect(table.getAllByText('还没做')).toHaveLength(4);
  }, 60_000);
});
