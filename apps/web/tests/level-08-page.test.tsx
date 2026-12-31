// @vitest-environment jsdom
// 第八关的页面：加记忆工具的那一块、每一步的提示、员工台词和对照。状态来自真的本地后端，只有模型是假线路。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { skillSnapshot } from '@agent-learning/contracts';
import type { SolutionSpec } from '@agent-learning/contracts';
import { contextReference } from '../../../packages/levels/src/context-management';
import { EXAMPLE_SKILLS } from '../../../packages/levels/src/example-skills';
import { MEMORY_INPUTS, memoryReference, memoryToolDeclaration, memoryToolEnabled, memoryToolReady } from '../../../packages/levels/src/memory-level';
import { skillsReference } from '../../../packages/levels/src/skills-level';
import { sessionMemory, sessionPage, sessionSolution, sessionWire } from '../../../tests/fixtures/level05/page';
import type { SessionPage, WireStep } from '../../../tests/fixtures/level05/page';
import { MemoryComparison } from '../src/levels/session/level-08/MemoryLesson';
import { ToolOffers } from '../src/levels/session/ToolOffers';
import { nextStep, reaction } from '../src/levels/session/level-08/progress';
import { levelEightPage } from '../src/levels/session/level-08/page';
import { getSessionPage } from '../src/levels/session/pages';

const pages: SessionPage[] = [];
afterEach(async () => { cleanup(); for (const page of pages.splice(0)) await page.close(); });
const solution = (round: number) => memoryReference(skillsReference(contextReference(sessionSolution(5), 5), 3), round);
const say = (text: string): WireStep => ({ text, usage: { input: 1200, output: 200 } });
async function open(steps: WireStep[]) {
  const page = await sessionPage({ wire: sessionWire({ steps }), levelId: 'long-term-memory', solution: solution(4), skills: async () => skillSnapshot(EXAMPLE_SKILLS.map(item => item.skill)), memory: sessionMemory() }); pages.push(page);
  const run = async (round: number, text: string, title: string) => { await page.control.select((await page.control.create(title, 'lost-and-found')).agentSessionId); return page.runTask(await page.configure(solution(round)), text); };
  return { page, run };
}
const progress = (page: SessionPage, round: number, value: SolutionSpec = solution(round)) => ({ round, archive: page.archive(), archives: page.control.getSnapshot().archives, state: page.control.getSnapshot(), status: null, wiringDone: true, report: null, solution: value });

describe('第八关的页面', () => {
  it('交付后自问蓝伞的依据，保管办法不能证明这一把收到了，改选能看到回信的说法', () => {
    const Question = levelEightPage.AfterPass;
    expect(Question).toBeDefined();
    render(Question ? <Question /> : null);
    const group = within(screen.getByRole('group', { name: /蓝伞.*登记台/ }));
    expect(group.getByRole('status').textContent).toBe('');
    fireEvent.click(group.getByRole('radio', { name: /保管 30 天/ }));
    expect(group.getByRole('status').textContent).toContain('保管期限');
    fireEvent.click(group.getByRole('radio', { name: /请交到登记台/ }));
    expect(group.getByRole('status').textContent).toContain('捡到后该怎么做');
    fireEvent.click(group.getByRole('radio', { name: /没有这样的句子/ }));
    expect(group.getByRole('status').textContent).toContain('先到登记台问问');
  });
  it('登记好了：第 8 关、四轮，每轮有说明；第 2 轮加 remember，第 4 轮再加 revise 和 forget', () => {
    expect(getSessionPage('long-term-memory')).toBe(levelEightPage);
    expect(levelEightPage.number).toBe(8); expect(Object.keys(levelEightPage.rounds)).toEqual(['1', '2', '3', '4']);
    expect(levelEightPage.canvas!.tools!.map(offer => [offer.how, offer.from, offer.tools.map(tool => tool.name)])).toEqual([['add', 4, ['revise', 'forget']], ['add', 2, ['remember']]]); // 新给的排在前面，要点的按钮不会掉到窗口底边上
  });
  it('双击“工具定义”加记忆工具：点一下就加进来，两个一起给的一起加；加进来能看、能改、能去掉', () => {
    let current = solution(1); const change = vi.fn((next: (value: SolutionSpec) => SolutionSpec) => { current = next(current); });
    const offers = levelEightPage.canvas!.tools!, view = render(<ToolOffers offers={offers} solution={current} change={change} />), again = () => view.rerender(<ToolOffers offers={offers} solution={current} change={change} />);
    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '加进来' })); expect(memoryToolReady(current, 'remember')).toBe(true); expect(memoryToolReady(current, 'revise')).toBe(false);
    again(); fireEvent.click(screen.getByRole('button', { name: '都加进来' })); for (const tool of ['remember', 'revise', 'forget'] as const) { expect(memoryToolDeclaration(current, tool)?.function.name).toBe(tool); expect(memoryToolEnabled(current, tool)).toBe(true); }
    again(); expect(screen.getAllByRole('textbox', { name: '用途' })).toHaveLength(3);
    expect(within(screen.getByRole('region', { name: offers[1]!.title })).getByRole('button', { name: /^去掉$/ })).toBeTruthy();
    fireEvent.click(within(screen.getByRole('region', { name: offers[0]!.title })).getByRole('button', { name: '去掉这 2 个工具' }));
    expect(memoryToolReady(current, 'remember')).toBe(true); expect(memoryToolReady(current, 'revise')).toBe(false); expect(memoryToolReady(current, 'forget')).toBe(false);
  });
  it('第 1 轮：提示跟着两个对话走；对照表说第二个对话的请求里没有站长的习惯', async () => {
    const { page, run } = await open([say('好的，记住了。'), say('您好，手套交到登记台。')]);
    expect(nextStep(progress(page, 1))).toBeNull();
    await run(1, MEMORY_INPUTS.habits, '交代习惯'); expect(nextStep(progress(page, 1))).toMatch(/新建一个会话/);
    await run(1, MEMORY_INPUTS.glove, '王大爷的手套'); expect(nextStep(progress(page, 1))).toMatch(/看下面的表/);
    expect(reaction(progress(page, 1))).toBe('level-08/no-notes');
    // “长期记忆”还没接上，不说小本子。
    const started = (round: number) => { const now = progress(page, round); return reaction({ ...now, state: { ...now.state, run: { ...now.state.run!, status: 'running' } } }); };
    expect([started(1), started(2)]).toEqual(['level-08/no-book', 'level-08/no-book']); expect(started(3)).not.toBe('level-08/no-book');
    render(<MemoryComparison round={1} archives={page.control.getSnapshot().archives} sessionLabel={() => null} />);
    const table = within(screen.getByRole('table', { name: '两个对话的对照' }));
    expect(table.getByRole('row', { name: /发给模型的消息里有没有站长的习惯/ }).textContent).toContain('没有');
    // 第 2 轮还没加工具：先叫学习者加
    expect(nextStep(progress(page, 2, solution(1)))).toMatch(/把 remember 加进来/);
  }, 60_000);
});
