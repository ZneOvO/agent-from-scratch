// 会话关新画布上接线的一步：卡住了列什么、亮哪一对、点了运行说哪张卡不对。细案 session-canvas-spec.md 第五节、第六节。
import { describe, expect, it } from 'vitest';
import type { SolutionSpec } from '@agent-learning/contracts';
import { fixtureCanvas } from '../../../../../tests/fixtures/canvas';
import { compileRoundSession, rewire, roundLoopSolution, roundRegistry, roundSessionSolution } from '../../../../../tests/fixtures/round/loop';
import type { Rewire } from '../../../../../tests/fixtures/round/loop';
import { newSessionCard } from '../../../../../packages/levels/src/session-roles';
import { compile, withoutSpares } from '../../../../../packages/authoring/src';
import { codingDefinition, contextReference, memoryDefinition, memoryReference, skillsDefinition, skillsReference } from '../../../../../packages/levels/src';
import { CONTEXT_STEPS } from '../../../../../packages/levels/src/context-roles';
import { connected, finished, wiringGap } from './wiring-help';
import { wiringProblems } from './wiring-problems';

const card = (id: string, kind: string) => kind === 'round.append' ? { id, kind, version: '2.0.0', config: { key: 'canvas/round/round', operation: 'append' }, inputs: {} } : { id, kind, version: '1.0.0', config: {}, inputs: {} };
const put = (solution: SolutionSpec, ...cards: [string, string][]) => rewire(solution, ({ flow }) => { flow.nodes.push(...cards.map(([id, kind]) => card(id, kind))); });
const pair = (gap: ReturnType<typeof wiringGap>) => gap?.next && `${gap.next.from.nodeId}.${gap.next.from.port} → ${gap.next.to.nodeId}.${gap.next.to.port}`;

/** 接上亮着的那一对。 */
const join = (solution: SolutionSpec, { from, to }: NonNullable<NonNullable<ReturnType<typeof wiringGap>>['next']>) => rewire(solution, ({ to: link, input }) => {
  if (!['response', 'text', 'toolRequests', 'value', 'messages', 'history', 'old', 'recent', 'supplements', 'result'].includes(from.port)) link(from.nodeId!, from.port, to.nodeId === 'history' ? to.port === 'repeat' ? 'history/update' : 'history/init' : to.nodeId!); else input(to.nodeId!, to.port, { nodeId: from.nodeId!, port: from.port });
});
const LOOSE: Record<string, string[]> = { summary: ['context.split.next', 'context.split.old', 'context.split.recent', 'llm.call.enter', 'llm.call.messages', 'llm.call.next', 'llm.call.text', 'context.update.enter', 'context.update.summary', 'context.update.recent'], check: ['context.check.enter', 'context.check.under', 'context.check.over'], compact: ['context.check.over'] };

describe('卡住了', () => {
  it('还没拿：说组件箱里有哪种没拿；拿了：列它空着的口。工具结果不在里面，回信那条路上它本来就空着', () => {
    expect(wiringGap(roundLoopSolution(), 'save-tool')).toEqual({ loose: [], missing: ['session.save'], next: null });
    expect(wiringGap(put(roundLoopSolution(), ['mine', 'session.save']), 'save-tool')).toMatchObject({ missing: [], loose: [{ nodeId: 'mine', kind: 'session.save', ports: ['enter', 'response', 'next'] }] });
    expect(wiringGap(roundSessionSolution(3), 'take-tool')!.missing).toEqual(expect.arrayContaining(['round.append', 'session.readSupplements'])); expect(wiringGap(put(roundSessionSolution(3), ['read', 'session.readSupplements']), 'take-tool')!.missing).toEqual(['round.append']);
  });
  it('照着亮的一对一对接，正好接完；先经过这张卡，再接数据，最后接往哪走；拿的是随机编号也一样', () => {
    for (const [solution, step, cards, first] of [[roundLoopSolution(), 'save-tool', [['s-1', 'session.save']], 'got.next → s-1.enter'], [roundSessionSolution(2), 'load', [['l-1', 'session.load']], 'l-1.history → compose.history'], [roundSessionSolution(3), 'take-answer', [['r-1', 'session.readSupplements'], ['u-1', 'round.append']], 'session-save-answer.next → r-1.enter'], [roundSessionSolution(4), 'next', [['n-1', 'session.nextTask']], 'session-read-answer.empty → n-1.enter']] as const) {
      let now = put(solution, ...cards.map(([id, kind]) => [id, kind] as [string, string])); const lit: string[] = [];
      for (let gap = wiringGap(now, step); gap?.next; gap = wiringGap(now, step)) {
        lit.push(pair(gap)!); expect(lit.length).toBeLessThan(9); const { from, to } = gap.next;
        now = rewire(now, ({ to: link, input }) => { const inner = { initial: 'history/init', enter: 'history/init', update: 'history/update', repeat: 'history/update' }[to.port]; if (['next', 'true', 'false', 'take', 'empty', 'task'].includes(from.port)) link(from.nodeId!, from.port, to.nodeId === 'history' ? inner! : to.nodeId!); else input(to.nodeId!, to.port, { nodeId: from.nodeId!, port: from.port }); });
      }
      expect(lit[0], step).toBe(first); expect(connected(now, step), `${step}：${lit.join('，')}`).toBe(true); expect(now.agents[0]!.flow.nodes).toHaveLength(solution.agents[0]!.flow.nodes.length + cards.length); expect(compileRoundSession(now).compiled.ok, step).toBe(true);
    }
  });
  it('第六关的三步：拿了照着亮的一对一对接，正好接完；写摘要的那一串先单独放着，不催着接进循环', () => {
    const steps = [['summary', ['context.split', 'llm.call', 'context.update']], ['check', ['context.check']], ['compact', []]] as const; let now = roundSessionSolution(5);
    expect(wiringGap(now, 'summary')).toEqual({ loose: [], missing: ['context.split', 'llm.call', 'context.update'], next: null });
    for (const [step, kinds] of steps) {
      now = rewire(now, ({ flow }) => { for (const [index, kind] of kinds.entries()) flow.nodes.push(newSessionCard(flow, kind, `mine-${step}-${index}`)); });
      const first = wiringGap(now, step)!; expect(first.missing, step).toEqual([]); expect(first.loose.flatMap(item => item.ports.map(port => `${item.kind}.${port}`)), step).toEqual(LOOSE[step]);
      const lit: string[] = [];
      for (let gap: ReturnType<typeof wiringGap> = first; gap?.next; gap = wiringGap(now, step)) { lit.push(pair(gap)!); expect(lit.length, lit.join('，')).toBeLessThan(9); now = join(now, gap.next); }
      expect(connected(now, step), `${step}：${lit.join('，')}`).toBe(true); expect(wiringGap(now, step)!.loose, step).toEqual(step === 'check' ? [expect.objectContaining({ kind: 'context.check', ports: ['over'] })] : []);
    }
    expect(connected(now, CONTEXT_STEPS)).toBe(true); expect(connected(now, ['save-tool', 'save-answer', 'load', 'take-tool', 'take-answer', 'next'])).toBe(true);
  });
  it('第七、八关各一步：拿了照着亮的接，原来那根让开，正好接完；卡住了说清是哪一边的口；清单拆了，插一步接回去', () => {
    let now = CONTEXT_STEPS.reduce((all, step) => finished(all, step), roundSessionSolution(5));
    for (const [step, kind, first] of [['list', 'skills.list', 'system.text → mine-list.system'], ['notes', 'memory.notes', 'mine-list.system → mine-notes.system']] as const) {
      expect(wiringGap(now, step)).toEqual({ loose: [], missing: [kind], next: null }); expect(connected(now, step)).toBe(false);
      now = rewire(now, ({ flow }) => { flow.nodes.push(newSessionCard(flow, kind, `mine-${step}`)); });
      const gap = wiringGap(now, step)!; expect(gap.loose).toEqual([{ nodeId: `mine-${step}`, kind, ports: ['system', 'system'], sides: ['左边', '右边'] }]); expect(pair(gap)).toBe(first);
      const lit: string[] = []; for (let next: ReturnType<typeof wiringGap> = gap; next?.next; next = wiringGap(now, step)) { lit.push(pair(next)!); expect(lit.length, lit.join('，')).toBeLessThan(4); const { from, to } = next.next; now = rewire(now, ({ input }) => input(to.nodeId!, to.port, { nodeId: from.nodeId!, port: from.port })); }
      expect(lit).toEqual([first, `mine-${step}.system → compose.system`]); expect(connected(now, step)).toBe(true); expect(wiringGap(now, step)!.loose).toEqual([]);
    }
    expect(connected(now, 'list')).toBe(true); expect(connected(now, [...CONTEXT_STEPS, 'list', 'notes'])).toBe(true);
    const cut = rewire(now, ({ flow }) => { flow.nodes = flow.nodes.filter(node => node.id !== 'mine-list'); const notes = flow.nodes.find(node => node.id === 'mine-notes')!; notes.inputs = {}; });
    expect(connected(cut, 'list')).toBe(false); expect(connected(finished(cut, ['list', 'notes']), ['list', 'notes'])).toBe(true);
  });
  it('“Skill 清单”、“长期记忆”自己接自己：指名说是哪张、哪两个口，不再说“也可能是接错了地方”；别的卡照旧', () => {
    const six = CONTEXT_STEPS.reduce((all, step) => finished(all, step), roundSessionSolution(5)), looped = (solution: SolutionSpec, id: string) => rewire(solution, ({ input }) => input(id, 'system', { nodeId: id, port: 'system' }));
    const seven = looped(rewire(six, ({ flow }) => { flow.nodes.push(newSessionCard(flow, 'skills.list', 'mine-list')); }), 'mine-list'), gap = wiringGap(seven, 'list')!;
    expect(gap.selfs).toEqual([{ nodeId: 'mine-list', kind: 'skills.list', wrong: '的右边接到了它自己的左边', fix: '左边接系统提示，右边接消息组装' }]); expect(gap.loose).toEqual([]); expect(gap.missing).toEqual([]); expect(pair(gap)).toBe('system.text → mine-list.system');
    // 右边又接给了消息组装，也一样。
    expect(wiringGap(rewire(seven, ({ input }) => input('compose', 'system', { nodeId: 'mine-list', port: 'system' })), 'list')!.selfs).toHaveLength(1);
    const eight = looped(rewire(finished(six, 'list'), ({ flow }) => { flow.nodes.push(newSessionCard(flow, 'memory.notes', 'mine-notes')); }), 'mine-notes'); expect(wiringGap(eight, 'notes')!.selfs).toMatchObject([{ kind: 'memory.notes', fix: '左边接 Skill 清单，右边接消息组装' }]);
    expect(wiringGap(finished(six, 'list'), 'list')!.selfs).toBeUndefined();
  });
  it('第九关一步：拿一张“权限策略”，只有一根线要接；替做的用他拿的那一张', () => {
    // 进第九关时 Tool Use 换成多一个“权限”口的那种。
    const eight = codingDefinition.advance(memoryReference(skillsReference(contextReference(roundSessionSolution(5), 5), 3), 4), 1);
    expect(wiringGap(eight, 'guard')).toEqual({ loose: [], missing: ['tools.permissions'], next: null }); expect(connected(eight, 'guard')).toBe(false);
    const taken = rewire(eight, ({ flow }) => { flow.nodes.push(newSessionCard(flow, 'tools.permissions', 'mine')); }), gap = wiringGap(taken, 'guard')!;
    expect(gap.missing).toEqual([]); expect(gap.loose).toEqual([expect.objectContaining({ nodeId: 'mine', kind: 'tools.permissions', ports: ['permissions'] })]);
    const { from, to } = gap.next!; expect(pair(gap)).toBe('mine.permissions → tool.permissions');
    const wired = rewire(taken, ({ input }) => input(to.nodeId!, to.port, { nodeId: from.nodeId!, port: from.port }));
    expect(connected(wired, 'guard')).toBe(true); expect(wiringGap(wired, 'guard')).toMatchObject({ loose: [], next: null });
    // 替做：没拿就摆一张接好，拿了就用他拿的那一张，别的步骤不受影响。
    const helped = finished(eight, 'guard'); expect(connected(helped, 'guard')).toBe(true); expect(connected(helped, [...CONTEXT_STEPS, 'list', 'notes'])).toBe(true); expect(finished(taken, 'guard').agents[0]!.flow.nodes.map(node => node.id).sort()).toEqual(taken.agents[0]!.flow.nodes.map(node => node.id).sort());
  });
  it('第六关接错了地方：亮的是该接的那一对，不叫人再拿；替做接回去，学习者拿的那几张还是那几张', () => {
    const whole = CONTEXT_STEPS.reduce((now, step) => finished(now, step), roundSessionSolution(5)), ids = whole.agents[0]!.flow.nodes.map(node => node.id).sort(), over = whole.agents[0]!.flow.edges.find(edge => edge.exit === 'over')!;
    const skipped = rewire(whole, ({ to }) => to(over.from, 'over', 'call')); expect(connected(skipped, 'compact')).toBe(false);
    expect(wiringGap(skipped, 'compact')).toMatchObject({ loose: [], missing: [], next: { from: { nodeId: over.from, port: 'over' }, to: { nodeId: over.to, port: 'enter' } } });
    const mended = finished(skipped, 'compact'); expect(connected(mended, CONTEXT_STEPS)).toBe(true); expect(mended.agents[0]!.flow.nodes.map(node => node.id).sort()).toEqual(ids);
  });
  it('口都接上了，可是接错了地方：亮的是该接的那一对，不叫人再拿一张', () => {
    const astray = rewire(roundSessionSolution(2), ({ to }) => to('session-save-tool', 'next', 'history/init')); expect(wiringGap(astray, 'save-tool')).toMatchObject({ loose: [], missing: [], next: { from: { nodeId: 'session-save-tool', port: 'next' }, to: { nodeId: 'history', port: 'repeat' } } });
    const skipped = rewire(roundSessionSolution(4), ({ to }) => to('session-read-tool', 'take', 'history/update')); expect(wiringGap(skipped, 'take-tool')).toMatchObject({ missing: [], next: { from: { nodeId: 'session-read-tool', port: 'take' }, to: { nodeId: 'round-append-tool', port: 'enter' } } });
  });
  it('第四关的那一圈断了：照第四关的画布接回去，自己接好过的几步还在', () => {
    const before = fixtureCanvas('build-loop'), cut = rewire(roundSessionSolution(5), ({ flow }) => { flow.edges = flow.edges.filter(edge => edge.from !== 'call'); });
    // 只断了一根也算断：这一根后面几关都用不着动，不会是正接到一半（第七轮走查第 3 条）。
    expect(connected(cut, 'loop')).toBe(false); expect(pair(wiringGap(cut, 'loop', before))).toBe('call.next → said.enter');
    const crossed = rewire(roundSessionSolution(5), ({ to }) => { to('call', 'next', 'predicate'); to('got', 'next', 'said'); to('said', 'next', 'session-save-tool'); });
    expect(connected(crossed, 'loop')).toBe(false);
    for (const broken of [cut, crossed]) { const mended = finished(broken, 'loop', before); expect(connected(mended, 'loop')).toBe(true); expect(connected(mended, ['save-tool', 'save-answer', 'load', 'take-tool', 'take-answer', 'next'])).toBe(true); expect(compileRoundSession(mended).compiled.ok).toBe(true); }
  });
});

describe('点了运行，哪张卡不对', () => {
  const told = (round: number, change: (wires: Rewire) => void) => { const solution = rewire(roundSessionSolution(round), change), { compiled } = compileRoundSession(solution); expect(compiled.ok).toBe(false); return wiringProblems(solution, compiled.diagnostics).map(item => `${item.nodeId}：${item.message}`); };
  it('只标根上的那一处，用学习者的话说', () => {
    expect(told(2, ({ to }) => to('session-save-tool', 'next', 'history/init'))).toEqual(['session-save-tool：“继续”接到了循环历史的“进入”，新添的几条没人收走。要再转一圈，接循环历史的“再次执行”。']);
    expect(told(2, ({ to }) => to('session-save-tool', 'next', 'call'))).toEqual(['session-save-tool：“继续”接到了 LLM Call，新添的几条没人收走。要再转一圈，接循环历史的“再次执行”。']);
    expect(told(2, ({ input }) => input('session-save-answer', 'results', { nodeId: 'tool', port: 'results' }))).toEqual(['session-save-answer：走到这里的路上没去取资料，没有工具结果。去掉这根线。']);
    expect(told(2, ({ to, drop }) => { drop('session-save-answer'); to('predicate', 'false', 'session-save-tool'); })).toEqual(['session-save-tool：两条路都走到这张，没去取资料的那条路上没有工具结果。一条路用一张，再拿一张。']);
    expect(told(4, ({ to, drop }) => { drop('round-append-answer'); to('session-read-answer', 'take', 'round-append-tool'); })).toEqual(['round-append-tool：有的路走到这张，没经过给它“补充内容”的那张“读取补充”。一处用一张“更新本轮上下文”，再拿一张。']);
  });
  it('还没点运行，接错了也不标', () => { expect(wiringProblems(rewire(roundSessionSolution(2), ({ to }) => to('session-save-tool', 'next', 'history/init')), [])).toEqual([]); });
  it('自己接自己的那根线真的用上了：只标那一张，说清哪两个口；没用上的不标，跑得起来', () => {
    const six = CONTEXT_STEPS.reduce((all, step) => finished(all, step), roundSessionSolution(5)), run = (solution: SolutionSpec, definition = skillsDefinition) => { const calls = definition.modelCalls.default; return wiringProblems(solution, compile(withoutSpares(solution, definition.spares ?? []), definition.rules(definition.rounds.length, calls, solution), roundRegistry, { fixedInput: definition.fixedInput(definition.topics[0]!.id, '写', calls) }).diagnostics).map(item => `${item.nodeId}：${item.message}`); };
    const alone = rewire(six, ({ flow, input }) => { flow.nodes.push(newSessionCard(flow, 'skills.list', 'mine')); input('mine', 'system', { nodeId: 'mine', port: 'system' }); }); expect(run(alone)).toEqual([]);
    expect(run(rewire(alone, ({ input }) => input('compose', 'system', { nodeId: 'mine', port: 'system' })))).toEqual(['mine：“Skill 清单”的右边接到了它自己的左边。删掉这根线，左边接系统提示，右边接消息组装。']);
    expect(run(rewire(six, ({ input }) => input('compose', 'history', { nodeId: 'compose', port: 'messages' })))).toEqual(['compose：“消息组装”的“消息列表”接到了它自己的“历史消息”。删掉这根线，“历史消息”接载入会话。']);
    // 两张互相接成一圈：只标圈上的两张。
    const ring = rewire(six, ({ flow, input }) => { flow.nodes.push(newSessionCard(flow, 'skills.list', 'list'), newSessionCard(flow, 'memory.notes', 'notes')); input('list', 'system', { nodeId: 'notes', port: 'system' }); input('notes', 'system', { nodeId: 'list', port: 'system' }); input('compose', 'system', { nodeId: 'notes', port: 'system' }); });
    expect(run(ring, memoryDefinition).sort()).toEqual(['list：“Skill 清单”和别的卡绕成了一个圈，互相等着，谁都给不出来。断开一根。', 'notes：“长期记忆”和别的卡绕成了一个圈，互相等着，谁都给不出来。断开一根。']);
  });
  it('没接全的，说哪个口空着', () => {
    expect(told(2, ({ input }) => input('session-save-tool', 'response', null))).toEqual([expect.stringContaining('“原始响应”还没接线')]);
    expect(told(4, ({ flow }) => { flow.edges = flow.edges.filter(edge => edge.from !== 'session-read-tool' || edge.exit !== 'take'); })).toEqual([expect.stringContaining('“有补充”还没接到下一个组件')]);
  });
});
