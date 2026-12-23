// 按接在哪认组件：每一步做到没有、第四关带来的一圈还在不在、替做一步。
// 真的跑一遍的在 tests/integration/round-context.test.ts，这里只看方案。细案见 session-canvas-spec.md 附录三“打勾规则”。
import { describe, expect, it } from 'vitest';
import type { SolutionSpec } from '@agent-learning/contracts';
import { compileRoundSession, rewire, roundLoopSolution, roundSessionSolution, stepsUpTo } from '../../../tests/fixtures/round/loop';
import { solvedSkeleton } from '../../../tests/fixtures/level04/solved';
import { applySessionStep, carriedLoop, findSessionLoop, finishSessionStep, SESSION_STEPS, sessionCardRoutes, sessionReached, sessionSteps } from '../src';
import type { SessionStep } from '../src';

const flow = (solution: SolutionSpec) => solution.agents[0]!.flow;
const ticked = (solution: SolutionSpec) => { const done = sessionSteps(flow(solution)); return SESSION_STEPS.filter(step => done[step]); };
const AGAIN = 'history/update';

describe('认出第四关的一圈', () => {
  it('不看编号：换一套编号照样认得', () => {
    const renamed = structuredClone(roundSessionSolution(5)), whole = flow(renamed), other = (id: string) => `x-${id}`;
    whole.entryNodeId = other(whole.entryNodeId);
    for (const node of whole.nodes) { node.id = other(node.id); for (const ref of Object.values(node.inputs)) if (ref.kind === 'output') ref.nodeId = other(ref.nodeId); }
    for (const edge of whole.edges) { edge.from = other(edge.from); edge.to = other(edge.to); }
    expect(findSessionLoop(flow(roundLoopSolution()))).toMatchObject({ reader: 'history', call: 'call', execute: 'tool', branch: 'predicate', finish: 'output', round: 'round' });
    expect(findSessionLoop(whole)).toMatchObject({ reader: 'x-history', call: 'x-call', execute: 'x-tool', branch: 'x-predicate', finish: 'x-output', round: 'x-round' });
    expect(ticked(renamed)).toEqual(SESSION_STEPS);
  });
  it('第四关可以多放一个判断：认“有请求”通到 Tool Use 的那一个', () => {
    const solution = rewire(roundLoopSolution(), ({ copy, to }) => { copy('predicate', 'extra'); to('said', 'next', 'extra'); to('extra', 'true', 'predicate'); to('extra', 'false', 'predicate'); });
    expect(findSessionLoop(flow(solution))!.branch).toBe('predicate');
    expect(ticked(stepsUpTo(5).reduce(applySessionStep, solution))).toEqual(SESSION_STEPS);
  });
  it('认不出来就都不打勾，不报错：旧做法的方案、拆了循环的', () => {
    // 老草稿里的“本轮新增上下文”是另一种组件；起步骨架的编号不是画布编出来的那一套。
    const stale = roundLoopSolution(); flow(stale).nodes.find(node => node.id === 'round')!.kind = 'messages.appendToolResults';
    for (const solution of [stale, solvedSkeleton(), rewire(roundSessionSolution(5), ({ input }) => input(AGAIN, 'value', null))]) {
      expect(findSessionLoop(flow(solution))).toBeNull(); expect(ticked(solution)).toEqual([]); expect(carriedLoop(flow(solution))).toBe(false);
      expect(() => applySessionStep(solution, 'save-tool')).toThrow('认不出');
    }
  });
});

describe('接到一半，别处的勾不跟着退', () => {
  /** 学习者手动接第二处的先后。 */
  const second = (count: number) => rewire(roundSessionSolution(3), ({ flow: { nodes }, to, input }) => {
    for (const node of flow(roundSessionSolution(4)).nodes) if (/read-|append-(tool|answer)/.test(node.id)) nodes.push({ ...structuredClone(node), inputs: {} });
    const moves = [
      () => to('session-save-tool', 'next', 'session-read-tool'), () => to('session-read-tool', 'take', 'round-append-tool'), () => input('round-append-tool', 'content', { nodeId: 'session-read-tool', port: 'supplements' }), () => to('round-append-tool', 'next', AGAIN), () => to('session-read-tool', 'empty', AGAIN),
      () => to('session-save-answer', 'next', 'session-read-answer'), () => to('session-read-answer', 'take', 'round-append-answer'), () => input('round-append-answer', 'content', { nodeId: 'session-read-answer', port: 'supplements' }), () => to('round-append-answer', 'next', AGAIN), () => to('session-read-answer', 'empty', 'output'),
    ];
    moves.slice(0, count).forEach(move => move());
  });
  const before: SessionStep[] = ['save-tool', 'save-answer', 'load'];
  it.each([0, 1, 2, 3, 4])('任务 4 第一处接了 %i 根：记好的两步和载入还在，第一处还没打勾', count => {
    expect(ticked(second(count))).toEqual(before); expect(carriedLoop(flow(second(count)))).toBe(true);
  });
  it.each([5, 6, 7, 8, 9])('第一处接完，第二处接了几根（一共 %i 根）：第一处的勾一直在', count => { expect(ticked(second(count))).toEqual([...before, 'take-tool']); });
  it('十根都接上，两处都打勾', () => expect(ticked(second(10))).toEqual([...before, 'take-tool', 'take-answer']));
  it('岔路口少接一个出口，不算接完：两个出口轮着少', () => {
    const cut = (from: string, exit: string) => rewire(roundSessionSolution(5), ({ flow: whole }) => { whole.edges = whole.edges.filter(edge => edge.from !== from || edge.exit !== exit); });
    for (const exit of ['take', 'empty']) { expect(sessionSteps(flow(cut('session-read-tool', exit)))['take-tool'], exit).toBe(false); expect(sessionSteps(flow(cut('session-read-tool', exit)))['take-answer'], exit).toBe(true); }
    for (const exit of ['task', 'empty']) expect(ticked(cut('session-next', exit)), exit).toEqual([...before, 'take-tool', 'take-answer']);
  });
  it('保存会话自己的“继续”没接，那一步不打勾', () => {
    const cut = (from: string) => rewire(roundSessionSolution(2), ({ flow: whole }) => { whole.edges = whole.edges.filter(edge => edge.from !== from); });
    expect(ticked(cut('session-save-tool'))).toEqual(['save-answer']); expect(ticked(cut('session-save-answer'))).toEqual(['save-tool']);
  });
});

describe('第四关带来的两张“更新”', () => {
  it('少一张、放反，都算断了；别的步骤照旧看自己的', () => {
    const broken = [
      rewire(roundSessionSolution(2), ({ to, drop }) => { drop('said'); to('call', 'next', 'predicate'); }),
      rewire(roundSessionSolution(2), ({ to, drop }) => { drop('got'); to('tool', 'next', 'session-save-tool'); }),
      rewire(roundSessionSolution(2), ({ to }) => { to('call', 'next', 'predicate'); to('got', 'next', 'said'); to('said', 'next', 'session-save-tool'); }),
    ];
    for (const solution of broken) { expect(carriedLoop(flow(solution))).toBe(false); expect(ticked(solution)).toEqual(['save-tool', 'save-answer']); }
  });
  it('她的话只加在“有请求”那条路上：没有补充时看不出来，接了补充就漏掉她的回信，算断', () => {
    const move = (round: number) => rewire(roundSessionSolution(round), ({ to }) => { to('call', 'next', 'predicate'); to('predicate', 'true', 'said'); to('said', 'next', 'tool'); });
    expect(carriedLoop(flow(move(3)))).toBe(true); expect(carriedLoop(flow(move(4)))).toBe(false);
  });
});

describe('替做一步', () => {
  it('一步一步做下来，每步只打自己的勾，做完再做一次不变；每一轮都编译得过', () => {
    let solution = roundLoopSolution(); const done: SessionStep[] = [];
    for (const step of SESSION_STEPS) {
      solution = applySessionStep(solution, step); done.push(step);
      expect(ticked(solution)).toEqual(done); expect(applySessionStep(solution, step)).toEqual(solution);
      expect(compileRoundSession(solution).compiled.ok, step).toBe(true);
    }
  });
  it('不改传进来的那份', () => { const solution = roundLoopSolution(), copy = structuredClone(solution); applySessionStep(solution, 'save-tool'); expect(solution).toEqual(copy); });
  it('先用学习者拿出来的：没接的、接了一半的都行，不再多放一张；接全了的不碰', () => {
    for (const half of [false, true]) {
      const solution = rewire(roundSessionSolution(3), ({ flow: whole, to }) => {
        whole.nodes.push({ id: 'mine', kind: 'session.readSupplements', version: '1.0.0', config: {}, inputs: {} });
        if (half) { to('session-save-tool', 'next', 'mine'); to('mine', 'take', 'output'); }
      });
      const helped = applySessionStep(solution, 'take-tool'), reads = flow(helped).nodes.filter(node => node.kind === 'session.readSupplements').map(node => node.id);
      expect(reads, String(half)).toEqual(['mine']); expect(ticked(helped)).toEqual(['save-tool', 'save-answer', 'load', 'take-tool']);
      expect(compileRoundSession(helped).compiled.ok).toBe(true);
      expect(flow(applySessionStep(helped, 'take-answer')).nodes.filter(node => node.kind === 'session.readSupplements')).toHaveLength(2);
    }
  });
  it('检查下一任务接到一半再替做：插回“无补充”后面，前面几步不动', () => {
    const solution = rewire(roundSessionSolution(4), ({ flow: whole, to }) => { whole.nodes.push({ id: 'mine', kind: 'session.nextTask', version: '1.0.0', config: {}, inputs: {} }); to('session-read-answer', 'empty', 'mine'); });
    const helped = applySessionStep(solution, 'next');
    expect(ticked(helped)).toEqual(SESSION_STEPS); expect(flow(helped).nodes.filter(node => node.kind === 'session.nextTask').map(node => node.id)).toEqual(['mine']);
    expect(compileRoundSession(helped).compiled.ok).toBe(true);
  });
});

describe('学习者自己拿的卡，编号不固定', () => {
  const read = (id: string) => ({ id, kind: 'session.readSupplements', version: '1.0.0', config: {}, inputs: {} });
  it('拿了两张、只接了一张的：替做取完资料那步，用接在那条路上的那张，不去动闲着的，也不动给回信拿的', () => {
    const solution = rewire(roundSessionSolution(3), ({ flow: whole, to }) => { whole.nodes.push(read('idle'), read('tool-side'), read('answer-side')); to('session-save-tool', 'next', 'tool-side'); to('session-save-answer', 'next', 'answer-side'); });
    const helped = finishSessionStep(solution, 'take-tool'), routes = sessionCardRoutes(flow(helped));
    expect(ticked(helped)).toEqual(['save-tool', 'save-answer', 'load', 'take-tool']); expect([routes['tool-side'], routes['answer-side'], routes.idle]).toEqual(['tool', 'answer', undefined]);
    expect(flow(helped).edges.filter(edge => edge.from === 'session-save-answer')).toEqual([{ from: 'session-save-answer', exit: 'next', to: 'answer-side' }]);
  });
  it('接错了、口都接满了的卡拦在路上：拆下来重接，用的还是那几张，做好过的几步还在', () => {
    const wrong = {
      '回信那张也接了工具结果': rewire(roundSessionSolution(2), ({ input }) => input('session-save-answer', 'results', { nodeId: 'tool', port: 'results' })),
      '只拿一张，两条路都接它': rewire(roundSessionSolution(2), ({ to, drop }) => { drop('session-save-answer'); to('predicate', 'false', 'session-save-tool'); }),
    };
    for (const [name, solution] of Object.entries(wrong)) {
      expect(compileRoundSession(solution).compiled.ok, name).toBe(false);
      const mended = (['save-tool', 'save-answer'] as const).reduce(finishSessionStep, solution); expect(ticked(mended), name).toEqual(['save-tool', 'save-answer']); expect(compileRoundSession(mended).compiled.ok, name).toBe(true);
      expect(flow(mended).nodes.filter(node => node.kind === 'session.save'), name).toHaveLength(2);
    }
    // 两个出口接反。
    const crossed = rewire(roundSessionSolution(4), ({ to }) => { to('session-read-answer', 'take', 'output'); to('session-read-answer', 'empty', 'round-append-answer'); }), mended = finishSessionStep(crossed, 'take-answer');
    expect(ticked(mended)).toEqual(['save-tool', 'save-answer', 'load', 'take-tool', 'take-answer']); expect(flow(mended).nodes.map(node => node.id).sort()).toEqual(flow(crossed).nodes.map(node => node.id).sort());
  });
  it('做到第几个任务，看接出来没有：拿出来没接不算，前面的拆了也不算', () => {
    const idle = rewire(roundSessionSolution(3), ({ flow: whole }) => { whole.nodes.push(read('idle')); }); expect(sessionReached(idle)).toBe(3);
    const cut = rewire(roundSessionSolution(5), ({ to }) => to('predicate', 'false', 'session-read-answer')); expect(sessionSteps(flow(cut))).toMatchObject({ 'save-answer': false, 'take-answer': true, next: true }); expect(sessionReached(cut)).toBe(1);
    expect([1, 2, 3, 4, 5].map(round => sessionReached(roundSessionSolution(round as 1)))).toEqual([1, 2, 3, 4, 5]);
  });
});
