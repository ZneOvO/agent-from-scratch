// 第五关的引导：每一步进哪个模块、还是在外面，提示和“卡住了”说得清；“答复处理”必须收，没收往下走不了。
// 文字照 docs/plans/learner-experience/modules-tasks.md 第五节“第五关”。整张页面上自己动手走的，见 apps/web/tests/level-05-modules.test.tsx。
import { describe, expect, it } from 'vitest';
import type { CanvasModule, SolutionSpec } from '@agent-learning/contracts';
import { rewire, roundLoopSolution, roundSessionSolution } from '../../../../../../tests/fixtures/round/loop';
import { sessionControlDefinition } from '../../../../../../packages/levels/src/session-control';
import { newSessionCard } from '../../../../../../packages/levels/src/session-roles';
import { addToModule, gatherModules } from '../../../editor/modules';
import { foldSession } from '../../../editor/session-canvas/fold';
import { sessionGuideView, taskComplete } from '../guide';
import type { SessionGuideNow } from '../guide';
import { FIRST_THROUGH, firstThrough, levelFiveGuide } from './tasks';
import { connectModuleWire } from '../../../../../../packages/levels/src/module-wires';

const collected = (solution: SolutionSpec) => gatherModules(foldSession(solution), []);
const trials = { save: { skipped: true }, load: { skipped: true }, supplement: { skipped: true }, next: { skipped: true } } as const;
/** 引导在第几个任务时的样子：先跑的那次都当跳过了。 */
function guide(task: number, solution: SolutionSpec, groups: readonly CanvasModule[], change: Partial<SessionGuideNow> = {}) {
  const now: SessionGuideNow = { definition: sessionControlDefinition, round: task, archive: null, archives: [], solution, pending: [], fixes: [], looked: [], skipped: [], trials, passed: false, finished: false, groups, ...change };
  return sessionGuideView(levelFiveGuide, { task, looked: [], skipped: [], finished: false }, now);
}
/** 现在轮到哪一步。这里没有会话，引导会先叫人把 A 建回来，那一步不看。 */
const at = (...given: Parameters<typeof guide>) => guide(...given).steps.find(item => !item.done && !item.step.id.startsWith('rebuild'))!;
const said = (...given: Parameters<typeof guide>) => { const { step, hint, trouble } = at(...given); return [step.id, hint, trouble]; };

describe('要改的在哪一层', () => {
  it('记进登记簿：模块收着，叫他进“工具执行”，她说的话先从外面接到模块上；回信那条说清在外面接', () => {
    const solution = roundLoopSolution();
    expect(said(2, solution, collected(solution))).toEqual(['wire-save-tool', '进到“工具执行”里改。她说的话和取回来的资料，都要记。她说的话在外面：从外面接到模块上，再在里面接一段。',
      '里面那张“更新本轮上下文”做完，现在直接去“再转一圈”。拿一张“保存会话”，让它先经过这张。它要记的“原始响应”，从外面接到模块上，再在里面接给它。']);
    const second = rewire(roundSessionSolution(2), ({ to, drop }) => { drop('session-save-answer'); to('predicate', 'false', 'output'); }); expect(said(2, second, collected(second)).slice(0, 2)).toEqual(['wire-save-answer', '这条路在外面接。']);
  });
  it('接着上次办：进“上下文组装”，接消息组装的“历史消息”', () => {
    const solution = roundSessionSolution(2);
    // 先跑过一次的，先看看她收到了什么；跳过了没有可看的，这一步跟着跳过。
    expect(said(3, solution, collected(solution), { trials: { ...trials, load: { runId: 'first', text: '' } } })[0]).toBe('look-load');
    expect(said(3, solution, collected(solution))).toEqual(['wire-load', '进到“上下文组装”里改。和第二关递聊天记录是同一个地方。', '聊天记录是交给“消息组装”的。它收在“上下文组装”里面，接它的“历史消息”。']);
  });
  it('客人补一句：先在“工具执行”里，再在外面；提前收了“答复处理”，就叫他进那里，再转一圈、寄出去都换成模块的口', () => {
    const solution = roundSessionSolution(3); expect(said(4, solution, collected(solution))[1]).toBe('进到“工具执行”里改。有就加进本轮新增上下文，再转下一圈。没有就照常转。');
    // 取资料那条接好了，回信那条拆掉读取补充：“答复处理”收没收，两种说法。
    const half = rewire(roundSessionSolution(4), ({ to, drop }) => { drop('session-read-answer', 'round-append-answer'); to('session-save-answer', 'next', 'output'); }), tools = collected(half).filter(group => group.module !== 'answer');
    expect(said(4, half, tools)).toEqual(['wire-take-answer', '这条路在外面接。没有就寄出去。有就先别寄，加进去，再转一圈。', expect.stringContaining('加完的转回循环历史')]);
    expect(said(4, half, [...tools, { id: 'module-answer', name: '答复处理', nodeIds: ['session-save-answer'], collapsed: true, module: 'answer' }])).toEqual(['wire-take-answer', '进到“答复处理”里改。没有就寄出去。有就先别寄，加进去，再转一圈。', expect.stringMatching(/加完的去“再转一圈”.*去“办完”/u)]);
  });
  it('再排一件：平时在外面接，不提模块；提前收了“答复处理”，叫他进去，两个出口都去“办完”', () => {
    const solution = roundSessionSolution(4), groups = collected(solution); expect(groups.map(group => group.module)).toContain('answer');
    expect(said(5, solution, groups.filter(group => group.module !== 'answer')).slice(0, 2)).toEqual(['wire-next', '有没有，这一封都照样寄出去。']);
    expect(said(5, solution, groups)).toEqual(['wire-next', '进到“答复处理”里改。有没有，这一封都照样寄出去。', expect.stringContaining('有没有排队的，都去“办完”。')]);
  });
  it('前面接好的又断了：只差一根的，说是哪一根；断了好几处的，说清哪一处在哪个模块里，哪一处在外面', () => {
    const whole = roundSessionSolution(5), groups = collected(whole), skipped = rewire(whole, ({ to }) => to('got', 'next', 'history/update')), open = rewire(whole, ({ flow }) => { flow.edges = flow.edges.filter(edge => edge.from !== 'got'); });
    expect(said(5, skipped, groups).slice(0, 2)).toEqual(['mend-3', '有一根线接错了。在“工具执行”里：“更新本轮上下文”的“继续”接到了“再转一圈”，该接到“保存会话”的“进入”。']);
    expect(said(5, open, groups).slice(0, 2)).toEqual(['mend-3', '断了一根线。在“工具执行”里：“更新本轮上下文”的“继续”，到“保存会话”的“进入”。']);
    const cut = rewire(whole, ({ flow, input }) => { flow.edges = flow.edges.filter(edge => edge.from !== 'got'); input('session-save-answer', 'response', null); });
    const both = '两条路上都要记一笔：资料取回来以后，回信寄出去之前。前一处在“工具执行”里，后一处在'; expect(said(5, cut, groups).slice(0, 2)).toEqual(['mend-3', `${both}“答复处理”里。`]);
    expect(said(5, cut, groups.filter(group => group.module !== 'answer'))[1]).toBe(`${both}外面。`);
    const unloaded = rewire(roundSessionSolution(5), ({ drop, input }) => { input('compose', 'history', null); drop('session-load'); }); expect(said(5, unloaded, collected(unloaded)).slice(0, 2)).toEqual(['mend-4', '进到“上下文组装”里接。登记簿里的对话，要递到“历史消息”。']);
  });
});

it('记进登记簿的“卡住了”，接到哪了就说还差的那一样：拿在了外面、差原始响应、差工具结果、差往哪走', () => {
  const base = roundLoopSolution(), groups = collected(base), inside = addToModule(groups, 'tools', 'mine');
  const trouble = (home: readonly CanvasModule[], change: Parameters<typeof rewire>[1]) => at(2, rewire(base, wires => { wires.flow.nodes.push(newSessionCard(wires.flow, 'session.save', 'mine')); change(wires); }), home).trouble;
  // 已经拿出来、还没接的，不再叫他拿一张：放对了层，就叫它挡在“再转一圈”前面；拿在了外面，先说收进去。
  expect(trouble(inside, () => {})).toBe('里面那张“更新本轮上下文”做完，现在直接去“再转一圈”。让它先经过“保存会话”，再去。它要记的“原始响应”，从外面接到模块上，再在里面接给它。');
  // 照着亮的口，先把“原始响应”接给它了：也是拿出来了，不再叫他拿，也不再说这根还要接。
  expect(trouble(inside, ({ input }) => input('mine', 'response', { nodeId: 'call', port: 'response' }))).toBe('里面那张“更新本轮上下文”做完，现在直接去“再转一圈”。让它先经过“保存会话”，再去。');
  expect(trouble(groups, () => {})).toBe('“保存会话”拿在了外面。取回来的资料在“工具执行”里面，外面拿不到：先把它收进去，再进去接。');
  expect(trouble(groups, ({ to }) => { to('got', 'next', 'mine'); to('mine', 'next', 'history/update'); })).toBe('“保存会话”拿在了外面。取回来的资料在“工具执行”里面，外面拿不到：先把它收进去，再进去接。');
  expect(trouble(inside, ({ to }) => to('got', 'next', 'mine'))).toBe('它要记的“原始响应”，从外面接到模块上，再在里面接给它。');
  expect(trouble(inside, ({ to, input }) => { to('got', 'next', 'mine'); input('mine', 'response', { nodeId: 'call', port: 'response' }); })).toBe('取回来的资料也要记：Tool Use 的“工具结果”，在里面接给它。');
  expect(trouble(inside, ({ to, input }) => { to('got', 'next', 'mine'); input('mine', 'response', { nodeId: 'call', port: 'response' }); input('mine', 'results', { nodeId: 'tool', port: 'results' }); })).toBe('记好了，还要去“再转一圈”。');
});

it('再排一件：接好“检查下一任务”以后，必须收成“答复处理”：没有“跳过”；撤销了要再收一次；收好才往下走', () => {
  const solution = roundSessionSolution(5), all = collected(solution), without = all.filter(group => group.module !== 'answer'), now = at(5, solution, without);
  expect(now).toMatchObject({ hint: '存下、看补充、看排队的，都是她说完以后的事。它叫“答复处理”。', step: { id: 'collect-answer', text: '把回信以后的几样收成一个模块', go: 'kernel', help: { does: 'collect', module: 'answer' } } }); expect(now.step.skippable).toBeUndefined();
  // 只看画布上有没有这个模块：记着进去过、记着跳过了，都不算收过。
  for (const change of [{ looked: ['entered:answer'] as const }, { skipped: ['collect-answer'] }]) expect(at(5, solution, without, change).step.id).toBe('collect-answer');
  expect(at(5, solution, all).step.id).toBe('run-a');
});

it('第一次里外各接一段，亮的两个口：先亮外面那一段；接上了、里面拿好“保存会话”，再亮里面那一段；都接上就不亮', () => {
  const base = roundLoopSolution(), groups = collected(base), now = (solution: SolutionSpec, home: readonly CanvasModule[]) => ({ solution, groups: home, looked: [] }) as unknown as SessionGuideNow, from = { kind: 'llm.call', port: 'response', nodeId: 'call' };
  expect(firstThrough(now(base, groups))).toEqual({ from, to: { kind: 'module', nodeId: 'module-tools', port: 'response' } });
  const outside = connectModuleWire({ graph: foldSession(base), groups }, { kind: 'data', from: { nodeId: 'call', port: 'response' }, to: { nodeId: 'module-tools', port: 'response' } }, { newId: () => 'new' }).groups; expect(firstThrough(now(base, outside))).toBeNull();
  const taken = rewire(base, ({ flow }) => { flow.nodes.push(newSessionCard(flow, 'session.save', 'mine')); }); expect(firstThrough(now(taken, addToModule(outside, 'tools', 'mine')))).toEqual({ from, to: { kind: 'session.save', port: 'response', nodeId: 'mine' } });
  expect(firstThrough(now(rewire(taken, ({ input }) => input('mine', 'response', { nodeId: 'call', port: 'response' })), addToModule(outside, 'tools', 'mine')))).toBeNull();
  // 只有这一步亮：别的步骤都不叫这个名字。
  expect(levelFiveGuide.tasks.flatMap((task, index) => task.steps.filter(step => step.id === FIRST_THROUGH).map(() => index + 1))).toEqual([2]);
});

it('先跑的那次发出去、没人看的补充和下一任务：撤回是单独一步；跳过了没跑、撤回了、后来又跑过，都不催', () => {
  const input = (kind: string, state: string, runId: string | null = null) => ({ inputId: `${kind}-${state}`, kind, state, runId, consumedByRunId: null }), a = (runs: string[], ...inputs: object[]) => ({ session: { agentSessionId: 'a', topic: 'mailing' }, reports: runs.map(runId => ({ runId })), inputs, history: { groups: [] }, evidence: [], consumptions: [] });
  const step = (task: number, archive: object, key: string) => { const change = { trials: { ...trials, [key]: { runId: 'first', text: '' } }, archives: [archive] } as unknown as Partial<SessionGuideNow>, solution = roundSessionSolution(task - 1); return guide(task, solution, collected(solution).filter(group => group.module !== 'answer'), change).steps.find(item => item.step.id === 'withdraw')!; };
  expect(step(4, a(['first'], input('supplement', 'paused', 'first')), 'supplement')).toMatchObject({ done: false, hint: '它还在输入框上面，点它旁边的“撤回”。接好线再补。', step: { text: '把没人看的那句补充撤回', help: { does: 'withdraw', topic: 'mailing', kind: 'supplement' } } });
  expect(step(5, a(['first'], input('followUp', 'paused')), 'next')).toMatchObject({ done: false, step: { text: '把还在排队的自测卷撤回' } });
  expect(step(4, a(['first'], input('supplement', 'withdrawn', 'first')), 'supplement').done).toBe(true); expect(step(4, a(['first', 'second'], input('supplement', 'paused', 'first')), 'supplement').done).toBe(true); expect(step(4, a([], input('supplement', 'paused', 'first')), 'other').done).toBe(true);
});

it('任务 2 要 A、B 都跑过；任务 3、4、5 只要 A 跑成就做完，没有“B 也跑一次”；交付前 B 再做一趟', () => {
  const steps = levelFiveGuide.tasks.map(task => task.steps.map(step => step.id).filter(id => id.startsWith('run-')));
  expect(steps).toEqual([[], ['run-a', 'run-b'], ['run-a'], ['run-a'], ['run-a'], ['run-b']]);
  // 这一轮做过没有，换成假的判定：只看是不是 A。
  const definition = { ...sessionControlDefinition, rounds: sessionControlDefinition.rounds.map(round => ({ ...round, practised: (archive: { session: { topic: string } }) => archive.session.topic === 'mailing' })) }, archives = ['mailing', 'timetable'].map(topic => ({ session: { agentSessionId: topic, topic }, reports: [], inputs: [], history: { groups: [] } }));
  const now = (round: number) => ({ definition, round, archives, groups: [], looked: [], trials, solution: null }) as unknown as SessionGuideNow;
  expect([2, 3, 4, 5].map(round => taskComplete(levelFiveGuide.tasks[round - 1]!, now(round)))).toEqual([false, true, true, true]);
});

it('只看 A 以后，A 没跑成时引导怎么说：只在 B 上跑了，还停在“再在 A 上跑一次”；A 删了，先叫他把 A 建回来', () => {
  const definition = { ...sessionControlDefinition, rounds: sessionControlDefinition.rounds.map(round => ({ ...round, practised: (archive: { reports: unknown[] }) => archive.reports.length > 0 })) }, solution = roundSessionSolution(3);
  const session = (topic: string, ran: boolean) => ({ session: { agentSessionId: topic, topic }, reports: ran ? [{ runId: topic }] : [], inputs: [], history: { groups: [] }, evidence: [], consumptions: [] });
  const now = (...archives: object[]) => { const view = guide(3, solution, collected(solution), { definition, archives, looked: ['requests'] } as unknown as Partial<SessionGuideNow>); return view.steps[view.at]?.step.text ?? '做完了'; };
  expect(now(session('mailing', false), session('timetable', true))).toBe('再在 A 上跑一次'); expect(now(session('timetable', true))).toBe('把会话 A 建回来'); expect(now(session('mailing', true), session('timetable', false))).toBe('做完了');
  // 名字随便改，认的是主题；B 删了，也要建回来：交付还要它。
  expect(now(session('mailing', false))).toBe('把会话 B 建回来');
});

it('先跑的那次跳过了，就没有可比的：“对照”收起来，提示也不叫他去比', () => {
  const solution = roundSessionSolution(3), groups = collected(solution), session = (topic: string) => ({ session: { agentSessionId: topic, topic }, reports: [], inputs: [], history: { groups: [] }, evidence: [], consumptions: [] }), archives = ['mailing', 'timetable'].map(session);
  const at = (load: object) => { const view = guide(3, solution, groups, { archives, looked: ['requests'], trials: { ...trials, load } } as unknown as Partial<SessionGuideNow>); return [view.steps[view.at]!.step.text, view.steps[view.at]!.hint, !!view.task.compare]; };
  expect(at({ skipped: true })).toEqual(['再在 A 上跑一次', '', false]); expect(at({ runId: 'first', text: '' })).toEqual(['再在 A 上跑一次', '跑完点标题下面的“对照”，和刚才比一比。', true]);
  expect(guide(4, roundSessionSolution(4), collected(roundSessionSolution(4)), { archives } as unknown as Partial<SessionGuideNow>).task.compare).toBeUndefined();
});
