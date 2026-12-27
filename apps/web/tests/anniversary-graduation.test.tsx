// @vitest-environment jsdom
// 第十一关毕业页和毕业作品卡：卡照方案自动画，接线图和接线页收好模块以后一样；列工具、帮手、权限、记忆、通关日期、交付三份、模型；不写 key、服务地址、记忆内容、站长的话。
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SolutionSpec } from '@agent-learning/contracts';
import { codingDefinition, codingReference, contextManagementDefinition, importBuildLoopToSession, memoryDefinition, sessionControlDefinition, skillsDefinition } from '../../../packages/levels/src';
import { HELPER_EXAMPLES, withDelegateTool, withDelegateToolUse, withRosterSettings } from '../../../packages/levels/src/roster-settings';
import { lastRound } from '../../../packages/levels/src/session-level';
import type { SessionLevelDefinition } from '../../../packages/levels/src/session-level';
import { buildLoopCompletion } from '../../../tests/fixtures/level04/completion';
import { foldSession } from '../src/editor/session-canvas/fold';
import { findModules, MODULES, moduleCardId } from '../../../packages/levels/src/modules';
import { clearOf } from '../src/editor/sharedcanvas/curves';
import { layoutDiagram, nameLines } from '../src/levels/session/level-11/card-diagram';
import type { CardDiagram } from '../src/levels/session/level-11/card-diagram';
import { GRADUATION_LINE, GraduationPage, WorkCard } from '../src/levels/session/level-11/Graduation';
import { cardDate, workCardFacts, workCardPng, workCardSvg } from '../src/levels/session/level-11/work-card';

afterEach(cleanup);

/** 走完第五到第九关的参考答案，再写上两张帮手卡、加上派活：毕业时的样子。 */
function graduated(withHelpers = true): SolutionSpec {
  let solution = importBuildLoopToSession(buildLoopCompletion());
  for (const definition of [sessionControlDefinition, contextManagementDefinition, skillsDefinition, memoryDefinition] as SessionLevelDefinition[]) solution = definition.reference(definition === sessionControlDefinition ? solution : definition.inherits.start(solution), lastRound(definition));
  solution = codingReference(codingDefinition.inherits.start(solution), 5);
  if (!withHelpers) return solution;
  return withDelegateTool(withRosterSettings(withDelegateToolUse(solution), { helpers: [HELPER_EXAMPLES.fees, HELPER_EXAMPLES.report], concurrency: 2 }), true);
}
const LEVELS = Array.from({ length: 11 }, (_, index) => ({ title: `第 ${index + 1} 关`, passedAt: index < 10 ? `2026-12-${String(index + 9).padStart(2, '0')}T15:00:00.000Z` : null }));
const DELIVERY = [{ station: '桥头站', result: '成功' }, { station: '渡口站', result: '失败' }, { station: '集市站', result: '成功' }] as const;
// 连接里就算带着地址和 key 也只读服务商和模型名。
const CONNECTION = { provider: 'DeepSeek', model: 'deepseek-chat', endpoint: 'https://secret.example/v1', apiKey: 'sk-should-not-appear' };

/** 图上每张卡的名字，照读的顺序。 */
const cardsOn = (svg: string) => [...new DOMParser().parseFromString(svg, 'image/svg+xml').querySelectorAll('g[data-card]')].map(card => [...card.querySelectorAll('text')].map(line => line.textContent).join(''));
const diagramOf = (solution: SolutionSpec) => workCardFacts({ solution, levels: LEVELS, delivery: [...DELIVERY], connection: CONNECTION }).diagram;
/** 学习者多放了几张：头一张接在“工具定义”后面，别的没接线。 */
const more = (diagram: CardDiagram, ...names: string[]): CardDiagram => ({
  nodes: [...diagram.nodes, ...names.map((name, index) => ({ id: `extra-${index}`, kind: 'llm.call', name, module: null }))],
  edges: [...diagram.edges, { id: 'extra', kind: 'data', from: { nodeId: diagram.nodes.find(node => node.kind === 'tools.define')!.id, port: 'tools' }, to: { nodeId: 'extra-0', port: 'tools' } }],
});

describe('毕业作品卡', () => {
  it('接线图照接线页收好模块以后的样子：四个模块各一张，一共十一样，名字写全', () => {
    const svg = workCardSvg(workCardFacts({ solution: graduated(), levels: LEVELS, delivery: [...DELIVERY], connection: CONNECTION }));
    expect(cardsOn(svg).sort()).toEqual(['上下文组装7 样', '工具执行6 样', '答复处理4 样', '上下文压缩4 样', '工具定义', 'LLM Call', '实际输出', '本轮新增上下文', '循环历史', '是否有工具请求', '更新本轮上下文'].sort());
    expect(svg).not.toContain('…');
  });
  it('线按收起来以后的样子连：方案里跨过两张卡的，图上都有一根；模块里面的不画，两张卡之间只画一根', () => {
    const solution = graduated(), graph = foldSession(solution), groups = findModules(graph), at = (id: string) => { const group = groups.find(item => item.nodeIds.includes(id)); return group ? moduleCardId(group.module) : id; };
    const wanted = [...new Set(graph.edges.map(edge => [at(edge.from.nodeId), at(edge.to.nodeId)]).filter(([from, to]) => from !== to).map(pair => pair.join(' → ')))];
    expect(groups.map(group => MODULES[group.module].name)).toHaveLength(4);
    expect(layoutDiagram(diagramOf(solution), 0.6).wires.map(wire => `${wire.from} → ${wire.to}`).sort()).toEqual(wanted.sort());
  });
  it.each([['毕业时的方案', []], ['多放了三张', ['LLM Call', '保存会话', '更新本轮上下文']], ['多放了二十张', Array.from({ length: 20 }, (_, index) => index % 2 ? '检查下一任务' : '本轮用户消息')]] as [string, string[]][])('%s：卡片不重叠，线不穿过别的卡，整张在图框里', (_, names) => {
    const base = diagramOf(graduated()), diagram = names.length ? more(base, ...names) : base, { boxes, wires, x, y, width, height } = layoutDiagram(diagram, 0.6);
    expect(boxes).toHaveLength(diagram.nodes.length);
    for (const box of boxes) {
      expect(box.lines.join('').replaceAll(' ', '')).toBe(diagram.nodes.find(node => node.id === box.id)!.name.replaceAll(' ', ''));
      for (const other of boxes) if (other !== box) expect(box.x + box.width <= other.x || other.x + other.width <= box.x || box.y + box.height <= other.y || other.y + other.height <= box.y, `${box.id} 压着 ${other.id}`).toBe(true);
      for (const wire of wires) if (![wire.from, wire.to].includes(box.id)) expect(clearOf(wire.points, [box]), `${wire.from} → ${wire.to} 穿过 ${box.id}`).toBe(true);
    }
    // 多放了很多张也看得清：放进图框要缩到多小，不小于六成。
    expect(Math.min(540 / width, 340 / height)).toBeGreaterThan(0.6);
    for (const point of [...boxes, ...wires.flatMap(wire => wire.points)]) expect(point.x >= x && point.x <= x + width && point.y >= y && point.y <= y + height).toBe(true);
  });
  it('长的名字换行，词不拆开；一张没有也画得出来', () => {
    expect(nameLines('是否有工具请求')).toEqual(['是否有', '工具请求']); expect(nameLines('本轮用户消息')).toEqual(['本轮用户', '消息']); expect(nameLines('LLM Call')).toEqual(['LLM Call']); expect(nameLines('')).toEqual([]); expect(nameLines('本轮新增上下文').join('')).toBe('本轮新增上下文');
    expect(workCardSvg({ diagram: { nodes: [], edges: [] }, tools: [], helpers: [], gate: null, notebook: false, levels: [], delivery: [], model: null })).toContain('方案里还没有组件。');
  });
  it('照方案读出组件、连线、工具、帮手和钥匙、门禁档位和规则条数、小本子接了没有', () => {
    const solution = graduated(), facts = workCardFacts({ solution, levels: LEVELS, delivery: [...DELIVERY], connection: CONNECTION });
    // 卡里的设置一样都不带：系统提示、工具说明都不在里面。
    expect(facts.diagram.nodes.every(node => Object.keys(node).sort().join() === 'id,kind,module,name')).toBe(true);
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
  it('没派活的方案帮手一栏是空的', () => {
    const facts = workCardFacts({ solution: graduated(false), levels: LEVELS, delivery: [], connection: null });
    expect(facts.helpers).toEqual([]); expect(facts.model).toBeNull();
  });
  it('画出来的卡里有方案和成绩，没有 key、服务地址', () => {
    const svg = workCardSvg(workCardFacts({ solution: graduated(), levels: LEVELS, delivery: [...DELIVERY], connection: CONNECTION }));
    expect(svg.startsWith('<svg')).toBe(true);
    for (const text of ['接线图', '「修保管费的」', '权限', '记忆', '接了', '桥头站 成功 · 渡口站 失败 · 集市站 成功', 'DeepSeek · deepseek-chat', '没通关']) expect(svg).toContain(text);
    expect(svg).not.toContain('sk-should-not-appear'); expect(svg).not.toContain('secret.example');
    expect(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('parsererror')).toHaveLength(0);
  });
  it('名字里的尖括号、引号会转义；日期写成 YYYY-MM-DD', () => {
    const svg = workCardSvg({ diagram: { nodes: [{ id: 'a', kind: 'llm.call', name: '<script>"x"', module: null }], edges: [] }, tools: [], helpers: [], gate: null, notebook: false, levels: [], delivery: [], model: null });
    expect(svg).not.toContain('<script>'); expect(cardsOn(svg)).toEqual(['<script>"x"']);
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
  it('演示走到这儿：写“演示走完了”，不说毕业、不盖章、不列通关章；自由试运行用不了，先写在按钮旁边', () => {
    const stamps = Array.from({ length: 11 }, (_, index) => ({ level: index + 1, title: `关 ${index + 1}`, stamp: '通关', passed: false })), page = (demo: boolean) => render(<GraduationPage stamps={stamps} demo={demo} onCard={() => undefined} onFreeRun={() => undefined} onLevels={() => undefined} />);
    page(true); expect(screen.getByRole('heading').textContent).toBe('演示走完了'); expect(screen.getByText('接上自己的 key 再走，才记成绩。')).toBeTruthy();
    expect(screen.queryByRole('list')).toBeNull(); expect(document.body.textContent).not.toMatch(/毕业了|没通关/); expect(document.querySelector('.graduation-stamp')).toBeNull();
    expect(screen.getByRole('button', { name: '去自由试运行' }).parentElement!.textContent).toBe('去自由试运行要接上自己的 key，演示里用不了'); cleanup();
    page(false); expect(screen.getByRole('heading').textContent).toBe('毕业了'); expect(document.querySelector('.graduation-stamp')).toBeTruthy(); expect(document.body.textContent).not.toMatch(/演示|key/);
  });
  it('存成图片画的和页面上看的是同一张：用 data: 地址，页面的安全策略不许图片用 blob:', async () => {
    const facts = workCardFacts({ solution: graduated(), levels: LEVELS, delivery: [...DELIVERY], connection: CONNECTION }), drawn: string[] = [];
    render(<WorkCard facts={facts} onBack={() => undefined} />);
    vi.stubGlobal('Image', class { onerror = () => {}; set src(value: string) { drawn.push(value); queueMicrotask(() => this.onerror()); } });
    try { await expect(workCardPng(workCardSvg(facts))).rejects.toThrow('卡画不出来。'); } finally { vi.unstubAllGlobals(); }
    expect(drawn).toEqual([screen.getByRole('img').getAttribute('src')]);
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
