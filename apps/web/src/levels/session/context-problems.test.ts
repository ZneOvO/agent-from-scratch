// 第六关十六种接错，一种一条：标哪张卡、怎么说、打不打勾；不标红的真跑出了效果，照样打勾。
// 细案见 docs/plans/learner-experience/level-06-canvas-spec.md 第五节。真的跑起来会怎样，在 packages/runtime/tests/context.test.ts。
import { describe, expect, it } from 'vitest';
import type { SolutionSpec } from '@agent-learning/contracts';
import { rewire, roundRegistry, roundSessionSolution } from '../../../../../tests/fixtures/round/loop';
import type { Rewire } from '../../../../../tests/fixtures/round/loop';
import { compile, withoutSpares } from '../../../../../packages/authoring/src';
import { applyContextStep, CONTEXT_STEPS, contextManagementDefinition, contextSteps, newSessionCard } from '../../../../../packages/levels/src';
import type { ContextStep } from '../../../../../packages/levels/src';
import { contextProblems } from './context-problems';
import { wiringProblems } from './wiring-problems';

const upTo = (step?: ContextStep) => CONTEXT_STEPS.slice(0, step ? CONTEXT_STEPS.indexOf(step) + 1 : 0).reduce(applyContextStep, roundSessionSolution(5));
const from = (nodeId: string, port: string) => ({ nodeId, port });
const ticked = (solution: SolutionSpec) => { const done = contextSteps(solution.agents[0]!.flow); return CONTEXT_STEPS.filter(step => done[step]); };
const told = (solution: SolutionSpec, compacting: boolean) => contextProblems(solution, compacting).map(item => `${item.nodeId}：${item.message}`);
type Case = readonly [name: string, change: (wires: Rewire) => void, said: string];

const OLD_RECENT = 'compact-update：“近期内容”要接划分历史的“近期内容”，现在接的是旧内容。';
/** 任务 2，点“压缩”的时候查。 */
const SUMMARY: readonly Case[] = [
  ['旧内容、近期内容接反了', ({ input }) => { input('compact-call', 'messages', from('compact-split', 'recent')); input('compact-update', 'recent', from('compact-split', 'old')); }, OLD_RECENT],
  ['近期内容接的也是旧内容', ({ input }) => input('compact-update', 'recent', from('compact-split', 'old')), OLD_RECENT],
  ['近期内容没接', ({ input }) => input('compact-update', 'recent', null), 'compact-update：“近期内容”还空着。'],
  ['近期内容接了循环历史', ({ input }) => input('compact-update', 'recent', from('history', 'messages')), 'compact-update：“近期内容”要接划分历史的“近期内容”，现在接的是循环历史。'],
  ['写摘要的读的是循环历史', ({ input }) => input('compact-call', 'messages', from('history', 'value')), 'compact-call：它读的是循环历史，不是旧内容。“消息列表”接划分历史的“旧内容”。'],
  ['摘要接的是主流程那张 LLM Call', ({ input }) => input('compact-update', 'summary', from('call', 'text')), 'compact-update：“摘要”要接写摘要那张 LLM Call 的“文本”。'],
  ['拿主流程那张 LLM Call 去写摘要', ({ to }) => to('compact-split', 'next', 'call'), 'call：这张要用来回信。写摘要，再放一张。'],
  ['划分历史直接到换上摘要', ({ to }) => to('compact-split', 'next', 'compact-update'), 'compact-update：还没写摘要就换了。中间要先经过 LLM Call。'],
];
const AGAIN = 'compact-update：她要从循环历史拿换好的。先回“再次执行”。';
/** 任务 4，点“开始运行”的时候查。 */
const TURN: readonly (readonly [...Case, readonly ContextStep[]])[] = [
  ['没超过、超过接反了', ({ to }) => { to('context-check', 'under', 'compact-split'); to('context-check', 'over', 'call'); }, 'context-check：没超过的时候去压缩了。两个出口换一下。', []],
  ['超过，直接去写摘要', ({ to }) => to('context-check', 'over', 'compact-call'), 'context-check：还没分出旧内容。“超过”接到划分历史。', ['check']],
  ['换上摘要接到循环历史的“进入”', ({ to }) => to('compact-update', 'next', 'history/init'), 'compact-update：“进入”是从头开始。要再转一圈，接“再次执行”。', ['check']],
  ['换上摘要直接接 LLM Call', ({ to }) => to('compact-update', 'next', 'call'), AGAIN, ['check']],
  ['换上摘要接回检查用量', ({ to }) => to('compact-update', 'next', 'context-check'), AGAIN, ['check']],
  ['换上摘要接到实际输出', ({ to }) => to('compact-update', 'next', 'output'), 'compact-update：她还没回信。换好了要再转一圈，接“再次执行”。', ['check']],
];
/** 把“检查用量”从循环历史后面拿开，插到另一根执行线上。 */
const moved = (exit: 'true' | 'false') => rewire(upTo('compact'), ({ flow, to }) => {
  to('history', 'next', 'call'); const edges = flow.edges, start = edges.find(edge => edge.from === 'predicate' && edge.exit === exit)!;
  if (exit === 'false') { const after = start.to; to('predicate', 'false', 'context-check'); to('context-check', 'under', after); return; }
  const last = edges.filter(edge => edge.to === 'history/update' && edge.from !== 'compact-update')[0]!; to(last.from, last.exit, 'context-check'); to('context-check', 'under', 'history/update');
});

describe('写摘要的那一串', () => {
  it.each(SUMMARY)('%s：点“压缩”就标出来，这一步没有勾', (_name, change, said) => {
    const alone = rewire(upTo('summary'), change); expect(told(alone, true)).toEqual([said]); expect(ticked(alone)).not.toContain('summary');
    // 接进循环以后再接错，点“开始运行”也一样说。
    expect(told(rewire(upTo('compact'), change), false)).toEqual([said]);
  });
  it('压缩要求清空了：接线没错，步骤照样有勾；点“压缩”、点“开始运行”都标划分历史', () => {
    const blank = (wires: Rewire) => { wires.flow.nodes.find(node => node.kind === 'context.split')!.config.instructions = ' '; }, alone = rewire(upTo('summary'), blank);
    expect(told(alone, true)).toEqual(['compact-split：压缩要求不能空着。']); expect(ticked(alone)).toContain('summary'); expect(told(rewire(upTo('compact'), blank), false)).toEqual(['compact-split：压缩要求不能空着。']);
  });
  it('还单独放着、没接进循环：点“开始运行”不管它，接一半也不标', () => {
    const half = rewire(upTo('summary'), ({ input }) => input('compact-update', 'recent', null)); expect(told(half, false)).toEqual([]); expect(wiringProblems(half, [])).toEqual([]);
  });
});
describe('检查用量，和压缩完往哪走', () => {
  it.each(TURN)('%s：点“开始运行”就标出来', (_name, change, said, more) => {
    const wrong = rewire(upTo('compact'), change); expect(told(wrong, false)).toEqual([said]); expect(ticked(wrong)).toEqual(['summary', ...more]);
    // 不接回去，点“压缩”照样能单独压缩：那一串自己是对的。
    expect(told(wrong, true)).toEqual([]);
  });
  it('检查用量放在取完资料、转回去之前：标出来，两步都没有勾', () => {
    const wrong = moved('true'); expect(told(wrong, false)).toEqual(['context-check：放在这里，这一圈新添的还没接进循环历史。放到循环历史和 LLM Call 中间。']); expect(ticked(wrong)).toEqual(['summary']);
  });
  it('检查用量放在“更新本轮上下文”和“是否有工具请求”中间：她的请求刚加进去，还没有工具结果，标出来；放在加进去以前，跑得完，不标', () => {
    const middle = rewire(upTo('compact'), ({ to }) => { to('history', 'next', 'call'); to('said', 'next', 'context-check'); to('context-check', 'under', 'predicate'); }); expect(told(middle, false)).toEqual(['context-check：放在这里，这一圈新添的还没接进循环历史。放到循环历史和 LLM Call 中间。']); expect(ticked(middle)).toEqual(['summary']);
    expect(told(rewire(upTo('compact'), ({ to }) => { to('history', 'next', 'call'); to('call', 'next', 'context-check'); to('context-check', 'under', 'said'); }), false)).toEqual([]);
  });
  it('检查用量放在她说完以后：不标红，也没有勾；放到存完答复以后，和放在取完资料以后一样说', () => {
    const late = moved('false'); expect(told(late, false)).toEqual([]); expect(ticked(late)).toEqual(['summary']);
    const saved = rewire(upTo('compact'), ({ flow, to }) => { to('history', 'next', 'call'); const after = flow.edges.find(edge => edge.from === 'session-save-answer')!.to; to('session-save-answer', 'next', 'context-check'); to('context-check', 'under', after); });
    expect(told(saved, false)).toEqual(['context-check：放在这里，这一圈新添的还没接进循环历史。放到循环历史和 LLM Call 中间。']);
  });
  it('两个出口都叫她：不标红，只有第 1 步有勾', () => {
    const never = rewire(upTo('compact'), ({ to }) => to('context-check', 'over', 'call')); expect(told(never, false)).toEqual([]); expect(ticked(never)).toEqual(['summary', 'check']);
  });
});
describe('检查用量接对了，别处接错：标真正错的那张，不标检查用量', () => {
  const run = (change: (wires: Rewire) => void) => { const solution = rewire(upTo('compact'), change), rules = contextManagementDefinition.rules(5, 20, solution); return wiringProblems(solution, compile(withoutSpares(solution, contextManagementDefinition.spares ?? []), rules, roundRegistry, { fixedInput: contextManagementDefinition.fixedInput('rain-night', '写公告', 20) }).diagnostics).map(item => `${item.nodeId}：${item.message}`); };
  it('都接对了，编译也过，一张都不标', () => { expect(run(() => {})).toEqual([]); });
  it.each<Case>([
    ['换上摘要接到“更新本轮上下文”，收工具结果的那张', ({ to }) => to('compact-update', 'next', 'got'), 'compact-update：换好了要再转一圈，接“再次执行”。'],
    ['换上摘要接到“更新本轮上下文”，收她的话的那张', ({ to }) => to('compact-update', 'next', 'said'), 'compact-update：换好了要再转一圈，接“再次执行”。'],
    ['回信那张“保存会话”接了工具结果', ({ input }) => input('session-save-answer', 'results', from('tool', 'results')), 'session-save-answer：走到这里的路上没去取资料，没有工具结果。去掉这根线。'],
    ['两处“读取补充”共用一张“更新本轮上下文”', ({ to, drop }) => { drop('round-append-answer'); to('session-read-answer', 'take', 'round-append-tool'); }, 'round-append-tool：有的路走到这张，没经过给它“补充内容”的那张“读取补充”。一处用一张“更新本轮上下文”，再拿一张。'],
    ['压缩要求清空', ({ flow }) => { flow.nodes.find(node => node.kind === 'context.split')!.config.instructions = ''; }, 'compact-split：压缩要求不能空着。'],
    ['取完资料直接转去叫她', ({ to }) => to('session-save-tool', 'next', 'call'), 'session-save-tool：“继续”接到了 LLM Call，新添的几条没人收走。要再转一圈，接循环历史的“再次执行”。'],
  ])('%s', (_name, change, said) => { expect(run(change)).toEqual([said]); });
});
it('接对了，什么都不说：每做完一步都是', () => { for (const step of CONTEXT_STEPS) for (const compacting of [true, false]) expect(told(upTo(step), compacting), `${step} ${compacting}`).toEqual([]); });
it('一张都没拿，或者拿出来还没接，不标', () => {
  expect(told(roundSessionSolution(5), false)).toEqual([]);
  const loose = rewire(roundSessionSolution(5), ({ flow }) => { for (const [kind, id] of [['context.split', 's'], ['llm.call', 'w'], ['context.update', 'u'], ['context.check', 'c']] as const) flow.nodes.push(newSessionCard(flow, kind, id)); });
  expect(told(loose, false)).toEqual([]);
});
