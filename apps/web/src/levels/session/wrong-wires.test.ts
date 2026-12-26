// 接错了一根：点了运行标在哪、“卡住了”怎么说。两边是同一句话；帮他接，也只动这一根。第七轮走查第 4、12 条。
import { describe, expect, it } from 'vitest';
import type { SolutionSpec } from '@agent-learning/contracts';
import { fixtureCanvas } from '../../../../../tests/fixtures/canvas';
import { compileRoundSession, roundRegistry, roundSessionSolution } from '../../../../../tests/fixtures/round/loop';
import { compile, withoutSpares } from '../../../../../packages/authoring/src';
import { contextManagementDefinition, contextReference } from '../../../../../packages/levels/src';
import { connectModuleWire, cutModuleWires, moduleWires } from '../../../../../packages/levels/src/module-wires';
import type { ModuleBoard } from '../../../../../packages/levels/src/module-wires';
import { gatherModules } from '../../editor/modules';
import { foldSession, unfoldSession } from '../../editor/session-canvas/fold';
import { brokenWire, connected, finished, helped, wiringGap } from './wiring-help';
import type { SessionConnect } from './wiring-help';
import { wiringProblems } from './wiring-problems';

const five = roundSessionSolution(5), six = contextReference(five, 5);
const boardOf = (solution: SolutionSpec): ModuleBoard => { const graph = foldSession(solution); return { graph, groups: gatherModules(graph, []) }; };
const end = (text: string) => { const cut = text.lastIndexOf('.'); return { nodeId: text.slice(0, cut), port: text.slice(cut + 1) }; };
const wrong = (solution: SolutionSpec, from: string, to: string, board = boardOf(solution)) => { let n = 0; const next = connectModuleWire(board, { kind: 'control', from: end(from), to: end(to) }, { fanIn: true, newId: () => `new-${n++}` }); return { solution: unfoldSession(solution, next.graph) as SolutionSpec, groups: next.groups }; };
const checked = (solution: SolutionSpec) => { const d = contextManagementDefinition, calls = d.modelCalls.default; return compile(withoutSpares(solution, d.spares ?? []), d.rules(5, calls, solution), roundRegistry, { fixedInput: d.fixedInput(d.topics[0]!.id, '写', calls) }); };
const told = ({ solution, groups }: ReturnType<typeof wrong>, result: { diagnostics: Parameters<typeof wiringProblems>[1] }) => wiringProblems(solution, result.diagnostics, false, groups).map(item => `${item.nodeId}${item.port ? `.${item.port}` : ''}：${item.message}`);
const edges = (solution: SolutionSpec) => foldSession(solution).edges.map(edge => edge.id).sort();

describe('编译查得过、跑起来却不对的，点了运行也标出来', () => {
  const FIX = '，新添的几条没人收走。到外面，把它接到循环历史的“再次执行”。';
  it.each([['call.enter', ' LLM Call 的“进入”'], ['output.enter', '实际输出的“进入”'], ['predicate.enter', '“是否有工具请求”的“进入”']])('模块的“再转一圈”接到 %s：标在这个口上，说该接到循环历史', (to, at) => {
    for (const [solution, run] of [[five, compileRoundSession], [six, checked]] as const) for (const module of ['tools', 'answer']) {
      const now = wrong(solution, `module-${module}.again`, to), result = run === checked ? checked(now.solution) : compileRoundSession(now.solution).compiled;
      expect(result.ok).toBe(true); expect(told(now, result)).toEqual([`module-${module}.again：“再转一圈”接到了${at}${FIX}`]);
    }
  });
  it('里面那张“更新本轮上下文”没去“再转一圈”，还没收成模块的也一样：标在这张上，说该接到哪', () => {
    const inner = wrong(five, 'round-append-answer.next', 'session-next.enter'); expect(told(inner, compileRoundSession(inner.solution).compiled)).toEqual(['round-append-answer：“继续”接到了“检查下一任务”的“进入”，新添的几条没人收走。接到“再转一圈”。']);
    const { graph, groups } = boardOf(five), loose = wrong(five, 'round-append-answer.next', 'call.enter', { graph, groups: groups.filter(group => group.module !== 'answer') });
    expect(told(loose, compileRoundSession(loose.solution).compiled)).toEqual(['round-append-answer：“继续”接到了 LLM Call 的“进入”，新添的几条没人收走。要再转一圈，接循环历史的“再次执行”。']);
  });
  it('接对了的，一张都不标', () => { expect(told({ solution: five, groups: boardOf(five).groups }, compileRoundSession(five).compiled)).toEqual([]); expect(told({ solution: six, groups: boardOf(six).groups }, checked(six))).toEqual([]); });
});

describe('“卡住了”指名说哪根接错、该接到哪', () => {
  const stuck = (now: ReturnType<typeof wrong>, connect: SessionConnect) => wiringGap(now.solution, connect, undefined, now.groups, checked(now.solution).diagnostics)!;
  it('第六关任务 4：点了运行也说得清的，就用那句话', () => {
    const done = wrong(six, 'module-compaction.done', 'call.enter'), gap = stuck(done, 'compact');
    expect(gap.wrong).toEqual([{ nodeId: 'module-compaction', message: '她要从循环历史拿换好的。到外面，把“压缩完”接到循环历史的“再次执行”。' }]); expect(gap.wrong!.map(item => item.message)).toEqual(wiringProblems(done.solution, checked(done.solution).diagnostics, false, done.groups).map(item => item.message));
    expect(gap).toMatchObject({ loose: [], missing: [], next: { from: { nodeId: 'compact-update', port: 'next' }, to: { nodeId: 'history', port: 'repeat' } } }); expect(gap.move).toBeUndefined();
    expect(stuck(wrong(six, 'module-compaction.under', 'history.repeat'), 'check').wrong).toEqual([{ nodeId: 'module-compaction', message: '“没超过”接到了循环历史的“再次执行”。没超过，照常叫她：到外面，把它接到 LLM Call 的“进入”。' }]);
  });
  it('运行时说的是它后面走不到的卡，就照画布上看得见的说：现在接到了哪、该接到哪', () => {
    expect(stuck(wrong(six, 'call.next', 'predicate.enter'), 'loop').wrong).toEqual([{ nodeId: 'call', kind: 'llm.call', message: '“继续”接到了“是否有工具请求”的“进入”，该接到“更新本轮上下文”的“进入”。' }]);
    expect(stuck(wrong(six, 'got.next', 'module-tools.again'), ['save-tool', 'save-answer']).wrong).toEqual([{ nodeId: 'got', kind: 'round.append', message: '“继续”接到了“再转一圈”，该接到“保存会话”的“进入”。' }]);
  });
  it('每一根执行线都接错一次：指的都是这一根，不叫人搬卡、拿卡；替做接回原来的样子', () => {
    const board = boardOf(six), { wires } = moduleWires(board), control = wires.filter(wire => wire.kind === 'control'); let tried = 0;
    const STEPS: readonly SessionConnect[] = ['loop', ['save-tool', 'save-answer'], ['take-tool', 'take-answer'], 'next', 'summary', ['check', 'compact']];
    for (const [index, wire] of control.entries()) {
      // 换到同一层的下一个地方。
      const other = [...control.slice(index + 1), ...control].find(item => item.inside === wire.inside && item.to.nodeId !== wire.from.nodeId && JSON.stringify(item.to) !== JSON.stringify(wire.to))!, now = wrong(six, `${wire.from.nodeId}.${wire.from.port}`, `${other.to.nodeId}.${other.to.port}`);
      const connect = STEPS.find(step => !connected(now.solution, step)), name = `${wire.from.nodeId}.${wire.from.port} → ${other.to.nodeId}`; 
      // 没有补充也先经过那张“更新”：没有东西可加，照样转回去，跑得对，不算错。
      if (!connect) { expect(name).toMatch(/^session-read-\w+\.empty → round-append-/u); continue; }
      const gap = stuck(now, connect); tried++;
      expect(gap.move, name).toBeUndefined(); expect(gap.missing, name).toEqual([]); expect(gap.wrong?.some(item => item.nodeId === wire.from.nodeId || item.nodeId === wire.to.nodeId), name).toBe(true);
      expect(brokenWire(now.solution, connect, now.groups), name).toMatch(/^有一根线接错了。/u); expect(edges(finished(now.solution, connect, undefined, now.groups)), name).toEqual(edges(six));
    }
    expect(tried).toBeGreaterThan(25);
  });
});

describe('断了好几根', () => {
  it('带来的断了三根，照带进来的样子一次补回去；说不出是哪一根，就不说', () => {
    const board = boardOf(six), ids = moduleWires(board).wires.filter(wire => ['call.next', 'said.next', 'tool.next'].includes(`${wire.from.nodeId}.${wire.from.port}`)).map(wire => wire.id); expect(ids).toHaveLength(3);
    const cut = cutModuleWires(board, ids), solution = unfoldSession(six, cut.graph) as SolutionSpec; expect(brokenWire(solution, 'loop', cut.groups)).toBeNull();
    expect(edges(helped(solution, 'loop', { edges: board.graph.edges }, cut.groups))).toEqual(edges(six));
    // 以前存的草稿没记带进来的线：接不回去，抛出来，页面说一句为什么，不是点了没反应。
    expect(() => helped(solution, 'loop', undefined, cut.groups)).toThrow();
  });
  it('第五关：同一条路上断了两根，用的还是那条路上的那几张，不把两条路上的卡对调', () => {
    const board = boardOf(five), ids = moduleWires(board).wires.filter(wire => wire.to.nodeId === 'session-save-tool' && wire.kind === 'data').map(wire => wire.id); expect(ids).toHaveLength(2);
    const cut = cutModuleWires(board, ids), solution = unfoldSession(five, cut.graph) as SolutionSpec, connect = ['save-tool', 'save-answer'] as const, gap = wiringGap(solution, connect, fixtureCanvas('build-loop'), cut.groups)!;
    expect(gap.move).toBeUndefined(); expect(gap.missing).toEqual([]); expect(edges(helped(solution, connect, fixtureCanvas('build-loop'), cut.groups))).toEqual(edges(five));
  });
});
