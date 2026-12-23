// 演示里会话关的“帮我做这一步”：每一步替做以后正好打勾、只做这一步；四关一路替做下来，方案和参考方案一样。挑哪份压缩照要求清单。
import { describe, expect, it } from 'vitest';
import type { CompactionRecord, FlowSpec, Message, SolutionSpec } from '@agent-learning/contracts';
import { contextManagementDefinition } from '../../../packages/levels/src/context-management';
import { memoryDefinition } from '../../../packages/levels/src/memory-level';
import { importBuildLoopToSession, sessionControlDefinition } from '../../../packages/levels/src/session-control';
import { lastRound } from '../../../packages/levels/src/session-level';
import type { SessionLevelDefinition } from '../../../packages/levels/src/session-level';
import { skillsDefinition } from '../../../packages/levels/src/skills-level';
import { buildLoopCompletion } from '../../../tests/fixtures/level04/completion';
import { flowLinks, groupProblem, mergeGroup } from '../src/editor/groups';
import { guidePendingPorts, wiredUp } from '../src/levels/session/guide';
import type { SessionGuidedLevel, SessionGuideNow, SessionGuideStep } from '../src/levels/session/guide';
import { declareTool, enableTool, pickTrial, sessionHelp, wireFromReference } from '../src/levels/session/help';
import { connected, finished } from '../src/levels/session/wiring-help';
import { levelFiveGuide } from '../src/levels/session/level-05/tasks';
import { levelSixGuide, toolLoopMembers } from '../src/levels/session/level-06/tasks';
import { levelSevenGuide } from '../src/levels/session/level-07/tasks';
import { levelEightGuide } from '../src/levels/session/level-08/tasks';

const LEVELS: [SessionGuidedLevel, SessionLevelDefinition][] = [[levelFiveGuide, sessionControlDefinition], [levelSixGuide, contextManagementDefinition], [levelSevenGuide, skillsDefinition], [levelEightGuide, memoryDefinition]];
/** 每关从上一关的参考方案开始；第五关从第四关的通关方案开始。 */
function starts(): SolutionSpec[] {
  const result: SolutionSpec[] = [];
  let passed: SolutionSpec | null = null;
  for (const [, definition] of LEVELS) {
    const start = passed ? definition.inherits.start(passed) : importBuildLoopToSession(buildLoopCompletion());
    result.push(start); passed = definition.reference(start, lastRound(definition));
  }
  return result;
}
const now = (definition: SessionLevelDefinition, solution: SolutionSpec, round: number): SessionGuideNow => ({ definition, round, archive: null, archives: [], solution, pending: guidePendingPorts(definition, solution, round), fixes: [], looked: [], skipped: [], trials: {}, passed: false, finished: false });
/** 比方案的接法：每个组件的输入和配置、执行线、起点。线的先后不算。 */
const shape = (flow: FlowSpec) => ({ entry: flow.entryNodeId, nodes: Object.fromEntries(flow.nodes.map(node => [node.id, { kind: node.kind, inputs: node.inputs, config: node.config }])), edges: flow.edges.map(edge => JSON.stringify({ from: edge.from, exit: edge.exit, to: edge.to })).sort() });
/** 改方案的替做：接线、填工具定义、勾工具。别的替做动的是会话，不动方案。 */
function apply(definition: SessionLevelDefinition, solution: SolutionSpec, round: number, step: SessionGuideStep): SolutionSpec {
  const help = sessionHelp(step);
  if (help?.does === 'connect') return finished(solution, help.connect);
  if (help?.does === 'wire') return wireFromReference(solution, definition.reference(solution, round), help.wire);
  if (help?.does === 'declare') return declareTool(solution, help.tool);
  if (help?.does === 'enable') return help.tools.reduce(enableTool, solution);
  return solution;
}

describe('帮我做这一步：一路替做下来', () => {
  const solutions = starts();
  LEVELS.forEach(([guide, definition], index) => it(`${guide.levelId}：接线的一步替做前没打勾、替做后打勾；每一轮做完，方案和参考方案一样`, () => {
    let solution = solutions[index]!, advanced = 0;
    guide.tasks.forEach((task, at) => {
      // 和页面一样：任务有新组件、还没放，就照 advance 放上（演示也不再直接摆参考方案）。第五关由学习者自己拿，advance 不动方案。
      if (task.opens.length && task.round > advanced) { solution = definition.advance(solution, task.round); advanced = task.round; }
      for (const step of task.steps) {
        const done = () => step.connect ? connected(solution, step.connect) : wiredUp(now(definition, solution, task.round), step.wire!), wires = step.wire || step.connect;
        if (wires) expect(done(), `${task.title} ${step.id} 替做前`).toBe(false);
        solution = apply(definition, solution, task.round, step);
        if (wires) expect(done(), `${task.title} ${step.id} 替做后`).toBe(true);
      }
      const next = guide.tasks[at + 1];
      if (!next || next.round > task.round) {
        expect(guidePendingPorts(definition, solution, task.round), `${task.title} 做完还有没接的`).toEqual([]);
        expect(shape(solution.agents[0]!.flow), `第 ${task.round} 轮做完`).toEqual(shape(definition.reference(solution, task.round).agents[0]!.flow));
        expect(solution.bindings).toEqual(definition.reference(solution, task.round).bindings);
      }
    });
  }));

  it('替做一步只接这一步的一组，后面步骤要接的不碰', () => {
    const [guide, definition] = LEVELS[0]!, start = solutions[0]!;
    const task = guide.tasks.find(item => item.steps.filter(step => step.connect).length > 1)!;
    const placed = definition.advance(start, task.round), [first, second] = task.steps.filter(step => step.connect);
    const after = apply(definition, placed, task.round, first!);
    expect(connected(after, first!.connect!)).toBe(true); expect(connected(after, second!.connect!)).toBe(false);
  });
});

describe('帮我做这一步：做什么', () => {
  it('没写的照步骤推断：接线接这一组，先跑一次用指定的信，看的一步打开那里，交付和收信照按钮做；只写字的没有这个按钮', () => {
    expect(sessionHelp({ id: 'wire', text: '', hint: '', wire: ['list'] })).toEqual({ does: 'wire', wire: ['list'] });
    expect(sessionHelp({ id: 'trial', text: '', hint: '', trial: { key: 'k', topic: 'A', letter: '信' } })).toEqual({ does: 'run', topic: 'A', letter: '信' });
    expect(sessionHelp({ id: 'context', text: '', hint: '', look: 'context' })).toEqual({ does: 'look', sight: 'context' });
    expect(sessionHelp({ id: 'deliver', text: '', hint: '' })).toEqual({ does: 'deliver' });
    expect(sessionHelp({ id: 'finish', text: '', hint: '' })).toEqual({ does: 'finish' });
    expect(sessionHelp({ id: 'read', text: '', hint: '' })).toBeNull();
  });
  it('写了的照写的；跑一次没写用哪封信，就用步骤上写的那封', () => {
    expect(sessionHelp({ id: 'run', text: '', hint: '', letter: '王大爷那封', help: { does: 'run', fresh: true } })).toEqual({ does: 'run', fresh: true, letter: '王大爷那封' });
    expect(sessionHelp({ id: 'trial', text: '', hint: '', help: { does: 'run', fresh: true }, trial: { key: 'k', letter: '手套' } })).toEqual({ does: 'run', fresh: true, letter: '手套' });
    expect(sessionHelp({ id: 'new', text: '', hint: '', help: { does: 'create', topic: 'A' } })).toEqual({ does: 'create', topic: 'A' });
  });
  it('四关每一步都有替做：除了只写字的步骤，没有哪一步按了没反应', () => {
    for (const [guide] of LEVELS) for (const task of guide.tasks) for (const step of [...task.steps, ...guide.repairs]) {
      if (!step.done && !step.wire && !step.connect && !step.trial && !step.look) continue;
      expect(sessionHelp(step), `${guide.levelId} ${task.title} ${step.id}`).not.toBeNull();
    }
  });
  it('挑一份压缩：按试的顺序挑第一份要求一条没丢的；都丢了挑最后试的；没试过是 null', () => {
    const a = { instructions: '甲', keepRecentTokens: 100, keepUserMessages: false }, b = { instructions: '乙', keepRecentTokens: 400, keepUserMessages: true };
    const record = (id: string, options: typeof a) => ({ compactionId: id, options }) as unknown as CompactionRecord;
    const trials = [{ options: a }, { options: b }], records = [record('a1', a), record('b1', b)];
    const options = (item: CompactionRecord) => (item as unknown as { options: typeof a }).options;
    const kept = (keep: string[]) => (item: CompactionRecord) => [{ role: 'user' as const, content: keep.includes(item.compactionId) ? 'all' : 'some' }];
    const checklist = (messages: readonly Message[]) => [{ kept: messages[0]!.content === 'all' }];
    expect(pickTrial(trials, records, options, kept(['b1']), checklist)?.compactionId).toBe('b1');
    expect(pickTrial(trials, records, options, kept(['a1', 'b1']), checklist)?.compactionId).toBe('a1');
    expect(pickTrial(trials, records, options, kept([]), checklist)?.compactionId).toBe('b1');
    expect(pickTrial(trials, [], options, kept([]), checklist)).toBeNull();
  });
});

describe('第六关写便签：先把工具循环合成一组', () => {
  const [guide, definition] = LEVELS[1]!, task = guide.tasks.find(item => item.steps.some(step => step.id === 'group-loop'))!;
  const solution = definition.advance(definition.reference(starts()[1]!, task.round - 1), task.round), pending = guidePendingPorts(definition, solution, task.round);
  const step = task.steps[0]!, members = toolLoopMembers(solution, pending), at = { ...now(definition, solution, task.round), pending };
  it('是写便签的第一步，替做合的是从存入历史上下文到检查下一任务那一圈，实际输出、消息组装、压缩那几样都在外面', () => {
    expect(step.id).toBe('group-loop');
    expect(sessionHelp(step)).toMatchObject({ does: 'group', name: '工具循环' });
    expect(members).toEqual(expect.arrayContaining(['history/init', 'history/empty', 'history', 'call', 'said', 'predicate', 'tool', 'got', 'round', 'session-next']));
    for (const id of ['output', 'compose', 'session-load', 'context-read', 'compact-call', 'compact-update']) expect(members).not.toContain(id);
    expect(definition.scope(solution, task.round).visibleNodeIds).toEqual(expect.arrayContaining([...members]));
    expect(groupProblem([], members, flowLinks(solution.agents[0]!.flow, new Set(members)))).toBeUndefined();
  });
  it('合好了才打勾；混进实际输出不算；方案不变，后面的接线步骤照旧没打勾', () => {
    expect(step.done!({ ...at, groups: [] })).toBe(false);
    expect(step.done!({ ...at, groups: mergeGroup([], members, '工具循环') })).toBe(true);
    expect(step.done!({ ...at, groups: mergeGroup([], [...members, 'output'], '工具循环') })).toBe(false);
    expect(step.done!({ ...at, groups: mergeGroup([], members.slice(0, 4), '工具循环') })).toBe(false);
    expect(wiredUp(at, task.steps[1]!.wire!)).toBe(false);
  });
});
