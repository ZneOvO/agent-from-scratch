// 会话关的引导里和模块有关的：收成模块、进到模块里两种步骤怎么算；收着模块时，“卡住了”怎么分里外说、先叫他去哪一层。
// 细案见 docs/plans/learner-experience/modules-tasks.md 第四、五节。
import { describe, expect, it } from 'vitest';
import type { CanvasGraph, CanvasModule, JsonObject, SolutionSpec } from '@agent-learning/contracts';
import { rewire, roundLoopSolution, roundSessionSolution } from '../../../../../tests/fixtures/round/loop';
import { moduleCardId } from '../../../../../packages/levels/src/modules';
import { connectModuleWire, moduleWires, replaceGraph } from '../../../../../packages/levels/src/module-wires';
import type { ModuleBoard } from '../../../../../packages/levels/src/module-wires';
import { newSessionCard } from '../../../../../packages/levels/src/session-roles';
import type { SessionLevelDefinition } from '../../../../../packages/levels/src/session-level';
import { addToModule, collectModule, gatherModules, keptModule } from '../../editor/modules';
import { foldSession, unfoldSession } from '../../editor/session-canvas/fold';
import { moduleStep, nextSessionTask, sessionGuideProgress, sessionGuideView, withSessionGuide } from './guide';
import type { SessionGuidedLevel, SessionGuideNow } from './guide';
import { connected, finished, gapLayer, helpLayer, wiringGap } from './wiring-help';
import { adoptCards } from '../guide/module-steps';

const drawn = (solution: SolutionSpec) => foldSession(solution);
const answerCards = (graph: CanvasGraph) => gatherModules(graph, []).find(group => group.module === 'answer')!.nodeIds;

describe('打勾', () => {
  const solution = roundSessionSolution(5), graph = drawn(solution), collected = collectModule({ graph, groups: [] }, answerCards(graph)).groups;
  const level: SessionGuidedLevel = { levelId: 'demo', problems: [], repairs: [], tasks: [
    { title: '收拾', stamp: '', round: 1, opens: [], page: 'kernel', teach: '', steps: [
      { id: 'collect', text: '把回信以后的几样收成一个模块', hint: '', ...moduleStep({ does: 'collect', module: 'answer' }) },
      { id: 'visit', text: '双击“答复处理”，进去看看，再回来', hint: '', ...moduleStep({ does: 'enter', module: 'answer', back: true }) },
      { id: 'finish', text: '收好信', hint: '', done: now => now.finished },
    ] }, { title: '下一件', stamp: '', round: 1, opens: [], page: 'kernel', teach: '', steps: [{ id: 'finish', text: '收好信', hint: '', done: now => now.finished }] }] };
  const now = (change: Partial<SessionGuideNow> = {}): SessionGuideNow => ({ definition: { topics: [] } as unknown as SessionLevelDefinition, round: 1, archive: null, archives: [], solution, pending: [], fixes: [], looked: [], skipped: [], trials: {}, passed: false, finished: false, ...change });
  const current = (change: Partial<SessionGuideNow>) => { const view = sessionGuideView(level, { task: 1, looked: [], skipped: [], finished: false }, now(change)); return view.steps[view.at]?.step.id ?? 'done'; };

  it('收好了打勾；进去还不算，出来了才往下走；去接线页做，替做的就是这一样', () => {
    expect(current({})).toBe('collect'); expect(current({ groups: collected })).toBe('visit');
    expect(current({ groups: collected, looked: ['entered:answer'] })).toBe('visit'); expect(current({ groups: collected, looked: ['entered:answer', 'left:answer'] })).toBe('finish');
    const step = level.tasks[0]!.steps[0]!; expect(step.go).toBe('kernel'); expect(step.help).toEqual({ does: 'collect', module: 'answer' });
  });
  it('收完又撤销了，退回那一步，再收一次；进去看过的不用再看', () => {
    expect(current({ groups: [], looked: ['entered:answer', 'left:answer'] })).toBe('collect'); expect(current({ groups: collected, looked: ['entered:answer', 'left:answer'] })).toBe('finish');
  });
  it('记下的几样跟着进度存，读回来还在；认不得的丢掉；换到下一个任务就清掉', () => {
    const saved = withSessionGuide({} as JsonObject, { task: 1, looked: ['context', 'entered:answer', 'left:answer'], skipped: [], finished: false });
    expect(sessionGuideProgress(saved, level, 1).looked).toEqual(['context', 'entered:answer', 'left:answer']);
    expect(sessionGuideProgress({ sessionGuide: { task: 1, looked: ['entered:kitchen', 'collected:answer', 'entered:answer'], skipped: [], finished: false } }, level, 1).looked).toEqual(['entered:answer']);
    expect(nextSessionTask(sessionGuideProgress(saved, level, 1)).looked).toEqual([]);
  });
});

describe('卡住了：收着模块，分里外说', () => {
  const nodeOf = (graph: CanvasGraph, kind: string) => graph.nodes.find(node => node.kind === kind)!.id;
  it('没收着模块，和原来一个字不差', () => {
    const before = wiringGap(roundLoopSolution(), 'save-tool'); expect(before).toEqual({ loose: [], missing: ['session.save'], next: null }); expect(gapLayer(before, null)).toBeUndefined();
  });
  it('第五关“记进登记簿”：活在“工具执行”里，先进去；接一段少一段，只接了一头说清差哪一头，都接上就好了', () => {
    let solution = roundLoopSolution(), groups: readonly CanvasModule[] = gatherModules(drawn(solution), []); expect(groups.map(group => group.module)).toEqual(expect.arrayContaining(['context', 'tools']));
    const start = wiringGap(solution, 'save-tool', undefined, groups)!; expect(start).toMatchObject({ missing: ['session.save'], layers: { inside: ['tools'], outside: true } }); expect(start.halves).toBeUndefined();
    // 里外都还没动：照旧叫他进去。模块卡上写着“外面还没接”了，才先不圈（第七轮走查第 13 条）；替他接，还是进去看着接。
    expect(gapLayer(start, null)).toBe('tools'); expect(gapLayer({ ...start, halves: [{ module: 'tools', port: 'response', missing: 'outside', text: '' }] }, null)).toBeNull(); expect(gapLayer({ ...start, halves: [{ module: 'tools', port: 'response', missing: 'inside', text: '' }] }, null)).toBe('tools');
    expect(helpLayer({ ...start, halves: [{ module: 'tools', port: 'response', missing: 'outside', text: '' }] }, null)).toBe('tools'); expect(gapLayer(start, 'tools')).toBe('tools'); expect(gapLayer(start, 'context')).toBe('tools');
    // 进到里面拿一张，直接算这个模块的。
    solution = rewire(solution, ({ flow }) => { flow.nodes.push(newSessionCard(flow, 'session.save', 'mine')); }); groups = addToModule(groups, 'tools', 'mine');
    const card = moduleCardId('tools'), graph = drawn(solution), model = nodeOf(graph, 'llm.call'), last = keptModule(groups, 'tools')!.nodeIds.find(node => graph.edges.some(edge => edge.kind === 'control' && edge.from.nodeId === node && edge.to.port === 'repeat'))!;
    const join = (kind: 'data' | 'control', from: [string, string], to: [string, string]) => {
      const board: ModuleBoard = connectModuleWire({ graph: drawn(solution), groups }, { kind, from: { nodeId: from[0], port: from[1] }, to: { nodeId: to[0], port: to[1] } }, { newId: () => `new-${from.join('-')}` });
      solution = unfoldSession(solution, board.graph) as SolutionSpec; groups = board.groups; return wiringGap(solution, 'save-tool', undefined, groups)!;
    };
    expect(wiringGap(solution, 'save-tool', undefined, groups)!.loose).toEqual([{ nodeId: 'mine', kind: 'session.save', ports: ['enter', 'response', 'next'] }]);
    expect(join('control', [last, 'next'], ['mine', 'enter']).loose[0]!.ports).toEqual(['response', 'next']);
    expect(join('control', ['mine', 'next'], [card, 'again']).loose[0]!.ports).toEqual(['response']);
    // 工具执行那张的结果也在里面。接上了，再接“原始响应”里面那一头：里面没活了，回到外面。
    expect(join('data', ['tool', 'results'], ['mine', 'results']).layers).toEqual({ inside: ['tools'], outside: true });
    const inner = join('data', [card, 'response'], ['mine', 'response']); expect(inner.loose).toEqual([]); expect(inner.layers).toEqual({ inside: [], outside: true });
    expect(inner.halves).toEqual([{ module: 'tools', port: 'response', missing: 'outside', text: '“工具执行”的“原始响应”，外面还没接。' }]); expect(gapLayer(inner, 'tools')).toBeNull(); expect(connected(solution, 'save-tool')).toBe(false);
    const done = join('data', [model, 'response'], [card, 'response']); expect(connected(solution, 'save-tool')).toBe(true); expect(done.halves).toBeUndefined(); expect(done.layers).toEqual({ inside: [], outside: false }); expect(gapLayer(done, 'tools')).toBeUndefined();
  });
  it('卡拿在了外面：留在那儿，工具结果没有口可走，先叫他收进“工具执行”；替他接也一样，接完一根都不落在没有口的地方', () => {
    const solution = rewire(roundLoopSolution(), ({ flow }) => { flow.nodes.push(newSessionCard(flow, 'session.save', 'mine')); }), graph = drawn(solution), groups = gatherModules(graph, []), gap = wiringGap(solution, 'save-tool', undefined, groups)!;
    expect(gap.move).toEqual({ nodeId: 'mine', module: 'tools', at: null }); expect(gapLayer(gap, null)).toBeNull(); expect(gapLayer(gap, 'tools')).toBeNull();
    const goal = drawn(finished(solution, 'save-tool')), adopted = adoptCards(graph, goal, groups); expect(keptModule(adopted, 'tools')!.nodeIds).toContain('mine'); expect(moduleWires(replaceGraph(goal, adopted)).strays).toEqual([]);
    // 收进去了，就照常进去接。
    const inside = wiringGap(solution, 'save-tool', undefined, addToModule(groups, 'tools', 'mine'))!; expect(inside.move).toBeUndefined(); expect(gapLayer(inside, 'tools')).toBe('tools');
  });
  it('回信那条路上用的，拿在了“工具执行”里：叫他拿到外面；放在外面接得通的，不叫他搬', () => {
    const solution = rewire(finishedTool(), ({ flow }) => { flow.nodes.push(newSessionCard(flow, 'session.save', 'mine')); }), groups = gatherModules(drawn(solution), []);
    expect(wiringGap(solution, 'save-answer', undefined, addToModule(groups, 'tools', 'mine'))!.move).toEqual({ nodeId: 'mine', module: null, at: 'tools' }); expect(wiringGap(solution, 'save-answer', undefined, groups)!.move).toBeUndefined();
  });
  it('“载入会话”拿在了外面：先收进“上下文组装”', () => {
    const solution = rewire(roundSessionSolution(2), ({ flow }) => { flow.nodes.push(newSessionCard(flow, 'session.load', 'mine')); }), groups = gatherModules(drawn(solution), []).map(group => ({ ...group, nodeIds: group.nodeIds.filter(node => node !== 'mine') }));
    expect(wiringGap(solution, 'load', undefined, groups)!.move).toEqual({ nodeId: 'mine', module: 'context', at: null });
  });
  it('先接外面那一头也一样：说里面还没用上，叫他进去', () => {
    const solution = roundLoopSolution(), graph = drawn(solution), board = connectModuleWire({ graph, groups: gatherModules(graph, []) }, { kind: 'data', from: { nodeId: nodeOf(graph, 'llm.call'), port: 'response' }, to: { nodeId: moduleCardId('tools'), port: 'response' } }, { newId: () => 'new' });
    const gap = wiringGap(solution, 'save-tool', undefined, board.groups)!; expect(gap.halves).toEqual([{ module: 'tools', port: 'response', missing: 'inside', text: '“工具执行”的“原始响应”，里面还没用上。' }]); expect(gapLayer(gap, null)).toBe('tools');
  });
  it('第五关“载入会话”：活在“上下文组装”里，外面不用动', () => {
    const solution = roundSessionSolution(2), groups = gatherModules(drawn(solution), []), gap = wiringGap(solution, 'load', undefined, groups)!;
    expect(gap).toMatchObject({ missing: ['session.load'], layers: { inside: ['context'], outside: false } }); expect(gapLayer(gap, 'tools')).toBe('context');
  });
  it('第五关回信那条路上的保存：还没收成模块，活在外面；人在模块里就叫他出来', () => {
    const solution = finishedTool(), groups = gatherModules(drawn(solution), []), gap = wiringGap(solution, 'save-answer', undefined, groups)!;
    expect(gap.layers).toEqual({ inside: [], outside: true }); expect(gapLayer(gap, null)).toBeNull(); expect(gapLayer(gap, 'tools')).toBeNull();
  });
  it('第六关“接进循环”：外面三个口、里面检查用量两头说；只接了里面的“超过了”，不算少', () => {
    const solution = finished(roundSessionSolution(5), ['summary', 'check']), graph = drawn(solution), groups = gatherModules(graph, []);
    expect(keptModule(groups, 'compaction')).toBeDefined(); const gap = wiringGap(solution, 'compact', undefined, groups)!; expect(connected(solution, 'compact')).toBe(false);
    expect(gap.missing).toEqual([]); expect(gap.layers!.outside || gap.layers!.inside.length > 0).toBe(true);
  });
  it('收不收模块，方案一个字不变：替他接好的一步、存进方案的样子都一样', () => {
    const solution = roundLoopSolution(), graph = drawn(solution), done = finished(solution, 'save-tool');
    const groups = gatherModules(graph, []); expect(unfoldSession(solution, replaceGraph(graph, groups).graph)).toEqual(solution);
    wiringGap(solution, 'save-tool', undefined, groups); expect(finished(solution, 'save-tool')).toEqual(done);
  });
});
const finishedTool = () => finished(roundLoopSolution(), 'save-tool');
