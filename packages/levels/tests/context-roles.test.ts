// 第六关接的三步：写摘要的那一串、每次叫她之前先看用量、超过了先压缩再接着转。这里只看方案，真的跑在 packages/runtime/tests/context.test.ts。
// 细案见 docs/plans/learner-experience/later-levels-spec.md 附录一、level-06-canvas-spec.md 第五节的接错表。
import { describe, expect, it } from 'vitest';
import type { InputRef, SolutionSpec } from '@agent-learning/contracts';
import { rewire, roundLoopSolution, roundSessionSolution } from '../../../tests/fixtures/round/loop';
import { applyContextStep, COMPACTION_INSTRUCTIONS, CONTEXT_STEPS, contextSteps, findSessionLoop, findSummaryChain, isOwnCard, newSessionCard, sessionSteps } from '../src';
import type { ContextStep } from '../src';

const flow = (solution: SolutionSpec) => solution.agents[0]!.flow;
const ticked = (solution: SolutionSpec) => { const done = contextSteps(flow(solution)); return CONTEXT_STEPS.filter(step => done[step]); };
const upTo = (step?: ContextStep) => CONTEXT_STEPS.slice(0, step ? CONTEXT_STEPS.indexOf(step) + 1 : 0).reduce(applyContextStep, roundSessionSolution(5));
const from = (nodeId: string, port: string) => ({ nodeId, port });
const goes = (solution: SolutionSpec, id: string, exit = 'next') => flow(solution).edges.find(edge => edge.from === id && edge.exit === exit)?.to;
const input = (solution: SolutionSpec, id: string, port: string): InputRef | undefined => flow(solution).nodes.find(node => node.id === id)?.inputs[port];
const count = (solution: SolutionSpec) => flow(solution).nodes.length;

describe('替做一步', () => {
  it('一步接一步，做完一步多一个勾，第五关的五步一直在', () => {
    expect(ticked(upTo())).toEqual([]);
    for (const [at, step] of CONTEXT_STEPS.entries()) { const now = upTo(step); expect(ticked(now)).toEqual(CONTEXT_STEPS.slice(0, at + 1)); expect(Object.values(sessionSteps(flow(now))).every(Boolean), step).toBe(true); }
  });
  it('三步接成什么样，写死对一遍', () => {
    const done = upTo('compact');
    expect([goes(done, 'compact-split'), goes(done, 'compact-call'), goes(done, 'compact-update')]).toEqual(['compact-call', 'compact-update', 'history/update']);
    expect([goes(done, 'history'), goes(done, 'context-check', 'under'), goes(done, 'context-check', 'over')]).toEqual(['context-check', 'call', 'compact-split']);
    expect(input(done, 'compact-call', 'messages')).toMatchObject(from('compact-split', 'old')); expect(input(done, 'compact-update', 'summary')).toMatchObject(from('compact-call', 'text')); expect(input(done, 'compact-update', 'recent')).toMatchObject(from('compact-split', 'recent'));
  });
  it('做过的再做一遍不动；跳着做，前面缺的先补上', () => {
    const done = upTo('compact'); for (const step of CONTEXT_STEPS) expect(applyContextStep(done, step)).toEqual(done);
    expect(ticked(applyContextStep(roundSessionSolution(5), 'compact'))).toEqual(CONTEXT_STEPS);
    // 只做“检查用量”也行：不靠前一步。
    expect(ticked(applyContextStep(roundSessionSolution(5), 'check'))).toEqual(['check']);
  });
  it('手上已经有的卡先用，设置不丢，也不多拿一张', () => {
    const loose = roundSessionSolution(5), at = count(loose);
    for (const [kind, id] of [['context.split', 'mine-split'], ['llm.call', 'mine-call'], ['context.update', 'mine-update'], ['context.check', 'mine-check']] as const) flow(loose).nodes.push(newSessionCard(flow(loose), kind, id));
    flow(loose).nodes.find(node => node.id === 'mine-split')!.config.instructions = '我自己写的压缩要求'; flow(loose).nodes.find(node => node.id === 'mine-check')!.config.thresholdPercent = 65;
    const done = applyContextStep(loose, 'compact');
    expect(ticked(done)).toEqual(CONTEXT_STEPS); expect(count(done)).toBe(at + 4); expect(findSummaryChain(flow(done))).toEqual({ split: 'mine-split', call: 'mine-call', update: 'mine-update' });
    expect(flow(done).nodes.find(node => node.id === 'mine-split')!.config.instructions).toBe('我自己写的压缩要求'); expect(flow(done).nodes.find(node => node.id === 'mine-check')!.config.thresholdPercent).toBe(65);
  });
  it('认不出循环就说认不出，不乱接', () => {
    const broken = rewire(upTo('compact'), ({ input: put }) => put('history/update', 'value', null));
    expect(ticked(broken)).toEqual(['summary']); expect(() => applyContextStep(broken, 'check')).toThrow('认不出');
  });
});

describe('认效果，不认编号', () => {
  it('换一套编号照样三个勾', () => {
    const renamed = structuredClone(upTo('compact')), whole = flow(renamed), other = (id: string) => `x-${id}`;
    whole.entryNodeId = other(whole.entryNodeId);
    for (const node of whole.nodes) { node.id = other(node.id); for (const ref of Object.values(node.inputs)) if (ref.kind === 'output') ref.nodeId = other(ref.nodeId); }
    for (const edge of whole.edges) { edge.from = other(edge.from); edge.to = other(edge.to); }
    expect(ticked(renamed)).toEqual(CONTEXT_STEPS); expect(findSummaryChain(whole)).toEqual({ split: 'x-compact-split', call: 'x-compact-call', update: 'x-compact-update' });
  });
  it('写摘要的那个 LLM Call 不会被当成第四关的那个', () => {
    const done = flow(upTo('compact')); expect(findSessionLoop(done)!.call).toBe('call');
    expect(done.nodes.filter(node => node.kind === 'llm.call').map(node => [node.id, isOwnCard(done, node)])).toEqual([['call', false], ['compact-call', true]]);
  });
  it('第四关的方案，没有接过会话，也能放“检查用量”', () => expect(ticked(applyContextStep(roundLoopSolution(), 'check'))).toEqual(['check']));
});

/** 接错的样子：哪一步没有勾；替做以后都好了。 */
const MISTAKES: readonly [name: string, wrong: () => SolutionSpec, left: readonly ContextStep[]][] = [
  ['旧内容和近期内容接反', () => rewire(upTo('summary'), ({ input: put }) => { put('compact-call', 'messages', from('compact-split', 'recent')); put('compact-update', 'recent', from('compact-split', 'old')); }), []],
  ['“换上摘要”的摘要没接', () => rewire(upTo('summary'), ({ input: put }) => put('compact-update', 'summary', null)), []],
  ['“划分历史”直接接到“换上摘要”，没叫她写', () => rewire(upTo('summary'), ({ to }) => to('compact-split', 'next', 'compact-update')), []],
  ['“检查用量”插在存完工具结果、转回去以前', () => rewire(upTo('summary'), ({ flow: whole, to }) => { whole.nodes.push(newSessionCard(whole, 'context.check', 'context-check')); const save = whole.edges.find(edge => edge.to === 'history/update' && edge.exit === 'empty') ?? whole.edges.find(edge => edge.to === 'history/update')!; to(save.from, save.exit, 'context-check'); to('context-check', 'under', 'history/update'); }), ['summary']],
  ['“没超过”没接', () => rewire(upTo('check'), ({ flow: whole }) => { whole.edges = whole.edges.filter(edge => edge.from !== 'context-check' || edge.exit !== 'under'); }), ['summary']],
  ['两个出口接反：没超过去压缩，超过了去叫她', () => rewire(upTo('compact'), ({ to }) => { to('context-check', 'under', 'compact-split'); to('context-check', 'over', 'call'); }), ['summary']],
  ['“超过”也接到叫她', () => rewire(upTo('check'), ({ to }) => to('context-check', 'over', 'call')), ['summary', 'check']],
  ['“换上摘要”接到叫她，不再看一眼用量', () => rewire(upTo('compact'), ({ to }) => to('compact-update', 'next', 'call')), ['summary', 'check']],
  ['“换上摘要”接回循环历史，新添的没人收走', () => rewire(upTo('compact'), ({ to }) => to('compact-update', 'next', 'history')), ['summary', 'check']],
  ['起点放到了“检查用量”', () => rewire(upTo('compact'), ({ flow: whole }) => { whole.entryNodeId = 'context-check'; }), ['summary', 'compact']],
];
describe('接错了', () => {
  it.each(MISTAKES)('%s：没接好的那一步没有勾，替做以后都好', (_name, wrong, left) => {
    const solution = wrong(), before = structuredClone(solution);
    expect(ticked(solution)).toEqual(left);
    const done = CONTEXT_STEPS.reduce(applyContextStep, solution); expect(ticked(done)).toEqual(CONTEXT_STEPS); expect(solution, '原来的方案没有被改').toEqual(before);
    expect(flow(done).nodes.filter(node => node.kind.startsWith('context.')).map(node => node.kind).sort()).toEqual(['context.check', 'context.split', 'context.update']);
  });
});

describe('第六关的四种卡刚拿出来的样子', () => {
  const whole = flow(roundSessionSolution(5));
  it('都没有接线；压缩要求先给写好的，别的都是默认值', () => {
    expect(newSessionCard(whole, 'context.check', 'a')).toEqual({ id: 'a', kind: 'context.check', version: '1.0.0', config: { thresholdPercent: 80 }, inputs: {} });
    expect(newSessionCard(whole, 'context.split', 'b')).toMatchObject({ config: { keepRecentTokens: 1_600, keepUserMessages: false, instructions: COMPACTION_INSTRUCTIONS }, inputs: {} });
    expect(newSessionCard(whole, 'context.update', 'c')).toMatchObject({ config: { key: whole.nodes.find(node => node.kind === 'history.read')!.config.key, operation: 'set' }, inputs: {} });
  });
  it('LLM Call 用同一个模型，不带工具，也不要求它会用工具', () => {
    const main = whole.nodes.find(node => node.id === 'call')!, card = newSessionCard(whole, 'llm.call', 'd');
    expect(card).toMatchObject({ config: { bindingId: main.config.bindingId, maxOutputTokens: main.config.maxOutputTokens, tools: [] }, inputs: {} }); expect(card.config.requiredCapabilities ?? []).not.toContain('tools');
  });
  it('组件箱里没有的不给', () => expect(() => newSessionCard(whole, 'tool.execute', 'e')).toThrow('没有'));
});
