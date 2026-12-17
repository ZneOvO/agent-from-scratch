// @vitest-environment jsdom
// 第八关的页面：三个记忆工具的设置、每一步的提示、员工台词和对照。状态来自真的本地后端，只有模型是假线路。
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { skillSnapshot } from '@agent-learning/contracts';
import type { SolutionSpec } from '@agent-learning/contracts';
import { contextReference } from '../../../packages/levels/src/context-management';
import { EXAMPLE_SKILLS } from '../../../packages/levels/src/example-skills';
import { MEMORY_INPUTS, memoryReference, memoryToolDeclaration, memoryToolEnabled } from '../../../packages/levels/src/memory-level';
import { skillsReference } from '../../../packages/levels/src/skills-level';
import { sessionMemory, sessionPage, sessionSolution, sessionWire } from '../../../tests/fixtures/level05/page';
import type { SessionPage, WireStep } from '../../../tests/fixtures/level05/page';
import { MemoryComparison, MemoryToolsSettings } from '../src/levels/session/level-08/MemoryLesson';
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
  it('登记好了：第 8 关、四轮，每轮有说明；第 2 轮加 remember，第 4 轮再加 revise 和 forget', () => {
    expect(getSessionPage('long-term-memory')).toBe(levelEightPage);
    expect(levelEightPage.number).toBe(8); expect(Object.keys(levelEightPage.rounds)).toEqual(['1', '2', '3', '4']);
    expect(levelEightPage.memory!.toolsOfRound(1)).toEqual([]); expect(levelEightPage.memory!.toolsOfRound(2)).toEqual(['remember']);
    expect(levelEightPage.memory!.toolsOfRound(4)).toEqual(['remember', 'revise', 'forget']);
  });
  it('工具设置：名字写错不让保存；保存以后才能勾上', () => {
    let current = solution(1); const onChange = vi.fn((next: (value: SolutionSpec) => SolutionSpec) => { current = next(current); });
    const view = render(<MemoryToolsSettings tools={['remember']} solution={current} disabled={false} onChange={onChange} />);
    expect((screen.getByRole('checkbox', { name: '在“执行工具”里勾上 remember' }) as HTMLInputElement).disabled).toBe(true);
    fireEvent.change(screen.getByRole('textbox', { name: '名称' }), { target: { value: 'remembers' } });
    expect((screen.getByRole('button', { name: '保存工具定义' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '填入示例' })); fireEvent.click(screen.getByRole('button', { name: '保存工具定义' }));
    expect(memoryToolDeclaration(current, 'remember')?.function.name).toBe('remember'); expect(memoryToolEnabled(current, 'remember')).toBe(false);
    view.rerender(<MemoryToolsSettings tools={['remember']} solution={current} disabled={false} onChange={onChange} />);
    fireEvent.click(screen.getByRole('checkbox', { name: '在“执行工具”里勾上 remember' })); expect(memoryToolEnabled(current, 'remember')).toBe(true);
  });
  it('第 1 轮：提示跟着两个对话走；对照表说第二个对话的请求里没有站长的习惯', async () => {
    const { page, run } = await open([say('好的，记住了。'), say('您好，手套交到登记台。')]);
    expect(nextStep(progress(page, 1))).toBeNull();
    await run(1, MEMORY_INPUTS.habits, '交代习惯'); expect(nextStep(progress(page, 1))).toMatch(/新建一个会话/);
    await run(1, MEMORY_INPUTS.glove, '王大爷的手套'); expect(nextStep(progress(page, 1))).toMatch(/看下面的表/);
    expect(reaction(progress(page, 1))).toBe('level-08/no-notes');
    render(<MemoryComparison round={1} archives={page.control.getSnapshot().archives} sessionLabel={() => null} />);
    const table = within(screen.getByRole('table', { name: '两个对话的对照' }));
    expect(table.getByRole('row', { name: /发给模型的消息里有没有站长的习惯/ }).textContent).toContain('没有');
    // 第 2 轮还没加工具：先叫学习者加定义
    expect(nextStep(progress(page, 2, solution(1)))).toMatch(/remember 的工具定义/);
  }, 60_000);
});
