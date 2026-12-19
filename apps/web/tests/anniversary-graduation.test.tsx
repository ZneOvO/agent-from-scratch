// @vitest-environment jsdom
// 第十一关毕业页和毕业作品卡：卡照方案自动画，列工具、帮手、门禁、小本子、通关日期、交付三份、模型；不写 key、服务地址、小本子内容、站长的话。
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SolutionSpec } from '@agent-learning/contracts';
import { codingDefinition, codingReference, contextManagementDefinition, importBuildLoopToSession, memoryDefinition, sessionControlDefinition, skillsDefinition } from '../../../packages/levels/src';
import { HELPER_EXAMPLES, withDelegateTool, withDelegateToolUse, withRosterSettings, wireRoster } from '../../../packages/levels/src/roster-settings';
import { lastRound } from '../../../packages/levels/src/session-level';
import type { SessionLevelDefinition } from '../../../packages/levels/src/session-level';
import { buildLoopCompletion } from '../../../tests/fixtures/level04/completion';
import { GRADUATION_LINE, GraduationPage, WorkCard } from '../src/levels/session/level-11/Graduation';
import { cardDate, workCardFacts, workCardSvg } from '../src/levels/session/level-11/work-card';

afterEach(cleanup);

/** 走完第五到第九关的参考答案，再放上帮手名册、两张帮手卡、勾上派活：毕业时的样子。 */
function graduated(withHelpers = true): SolutionSpec {
  let solution = importBuildLoopToSession(buildLoopCompletion());
  for (const definition of [sessionControlDefinition, contextManagementDefinition, skillsDefinition, memoryDefinition] as SessionLevelDefinition[]) solution = definition.reference(definition === sessionControlDefinition ? solution : definition.inherits.start(solution), lastRound(definition));
  solution = codingReference(codingDefinition.inherits.start(solution), 5);
  if (!withHelpers) return solution;
  solution = withDelegateToolUse(solution); wireRoster(solution.agents[0]!.flow);
  return withDelegateTool(withRosterSettings(solution, { helpers: [HELPER_EXAMPLES.fees, HELPER_EXAMPLES.report], concurrency: 2 }), true);
}
const LEVELS = Array.from({ length: 11 }, (_, index) => ({ title: `第 ${index + 1} 关`, passedAt: index < 10 ? `2026-12-${String(index + 9).padStart(2, '0')}T15:00:00.000Z` : null }));
const DELIVERY = [{ station: '桥头站', result: '成功' }, { station: '渡口站', result: '失败' }, { station: '集市站', result: '成功' }] as const;
// 连接里就算带着地址和 key 也只读服务商和模型名。
const CONNECTION = { provider: 'DeepSeek', model: 'deepseek-chat', endpoint: 'https://secret.example/v1', apiKey: 'sk-should-not-appear' };

describe('毕业作品卡', () => {
  it('照方案读出组件、连线、工具、帮手和钥匙、门禁档位和规则条数、小本子接了没有', () => {
    const solution = graduated(), facts = workCardFacts({ solution, levels: LEVELS, delivery: [...DELIVERY], connection: CONNECTION });
    expect(facts.diagram.nodes.length).toBe(solution.agents[0]!.flow.nodes.length);
    expect(facts.diagram.nodes.map(node => node.id)).toContain('roster');
    expect(facts.diagram.edges.length).toBeGreaterThan(0);
    expect(facts.helpers.map(helper => helper.name)).toEqual(['修保管费的', '修周报的']);
    expect(facts.helpers[0]!.keys.length).toBe(HELPER_EXAMPLES.fees.keys.length);
    expect(facts.gate).toEqual({ mode: expect.any(String) as string, rules: expect.any(Number) as number });
    expect(facts.gate!.rules).toBeGreaterThan(0);
    expect(facts.notebook).toBe(true);
    expect(facts.tools.length).toBeGreaterThan(0);
    expect(facts.model).toEqual({ provider: 'DeepSeek', model: 'deepseek-chat' });
    expect(facts.levels[10]).toEqual({ title: '第 11 关', passedAt: null });
  });
  it('没派活的方案帮手一栏是空的；组件照接线页的顺序排', () => {
    const solution = graduated(false), facts = workCardFacts({ solution, levels: LEVELS, delivery: [], connection: null });
    expect(facts.helpers).toEqual([]); expect(facts.model).toBeNull();
    const last = solution.agents[0]!.flow.nodes.at(-1)!.id;
    expect(workCardFacts({ solution, order: [last], levels: [], delivery: [], connection: null }).diagram.nodes[0]!.id).toBe(last);
  });
  it('画出来的卡里有方案和成绩，没有 key、服务地址', () => {
    const svg = workCardSvg(workCardFacts({ solution: graduated(), levels: LEVELS, delivery: [...DELIVERY], connection: CONNECTION }));
    expect(svg.startsWith('<svg')).toBe(true);
    for (const text of ['接线图', '「修保管费的」', '门禁', '小本子', '接了', '桥头站 成功 · 渡口站 失败 · 集市站 成功', 'DeepSeek · deepseek-chat', '没通关']) expect(svg).toContain(text);
    expect(svg).not.toContain('sk-should-not-appear'); expect(svg).not.toContain('secret.example');
    expect(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('parsererror')).toHaveLength(0);
  });
  it('名字里的尖括号、引号会转义；日期写成 YYYY-MM-DD', () => {
    const svg = workCardSvg({ diagram: { nodes: [{ id: 'a', name: '<script>"x"' }], edges: [] }, tools: [], helpers: [], gate: null, notebook: false, levels: [], delivery: [], model: null });
    expect(svg).not.toContain('<script>'); expect(svg).toContain('&lt;script&gt;');
    expect(cardDate('2026-12-19T12:00:00.000Z')).toMatch(/^2026-12-(19|20)$/); expect(cardDate(null)).toBeNull(); expect(cardDate('坏的')).toBeNull();
  });
});

describe('毕业页', () => {
  it('毕业章、员工那句话、十一个通关章和三个按钮', () => {
    const clicks: string[] = [];
    const stamps = Array.from({ length: 11 }, (_, index) => ({ level: index + 1, title: `关 ${index + 1}`, stamp: index === 10 ? '毕业' : '通关', passed: index !== 3 }));
    render(<GraduationPage stamps={stamps} onCard={() => clicks.push('card')} onFreeRun={() => clicks.push('free')} onLevels={() => clicks.push('levels')} />);
    expect(screen.getByText(`员工说：“${GRADUATION_LINE}”`)).toBeTruthy();
    expect(screen.getByRole('list', { name: '十一关的通关章' }).children).toHaveLength(11);
    expect(screen.getByText('第 4 关 · 没通关')).toBeTruthy();
    for (const name of ['看毕业作品卡', '去自由试运行', '回关卡列表']) fireEvent.click(screen.getByRole('button', { name }));
    expect(clicks).toEqual(['card', 'free', 'levels']);
  });
  it('作品卡页“存成图片”在浏览器里画成 PNG 存到本机，失败照实说', async () => {
    const facts = workCardFacts({ solution: graduated(), levels: LEVELS, delivery: [...DELIVERY], connection: CONNECTION });
    const toPng = vi.fn((_svg: string) => Promise.resolve(new Blob(['png'], { type: 'image/png' }))), save = vi.fn();
    render(<WorkCard facts={facts} onBack={() => undefined} toPng={toPng} save={save} />);
    expect(screen.getByRole('img').getAttribute('src')).toMatch(/^data:image\/svg\+xml/);
    fireEvent.click(screen.getByRole('button', { name: '存成图片' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('存好了，在浏览器的下载里。'));
    expect(toPng.mock.calls[0]![0]).toContain('<svg'); expect(save).toHaveBeenCalledTimes(1);
    cleanup();
    render(<WorkCard facts={facts} onBack={() => undefined} toPng={() => Promise.reject(new Error('这个浏览器画不了图片。'))} save={save} />);
    fireEvent.click(screen.getByRole('button', { name: '存成图片' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('这个浏览器画不了图片。'));
  });
});
