// 第五关任务完成看结果：真的后端、真的引擎，模型是假的。细案 session-canvas-spec.md 第六节、附录三“任务完成看结果”。
import { afterEach, describe, expect, it } from 'vitest';
import { SESSION_LEGACY_BUDGET } from '@agent-learning/contracts';
import type { SolutionSpec } from '@agent-learning/contracts';
import { sessionKernelFixture } from '../../packages/authoring/fixtures/session';
import { getSessionLevel, provenSteps, roundPractised, sessionSteps } from '../../packages/levels/src';
import { sessionGuideView, wiredWell } from '../../apps/web/src/levels/session/guide';
import type { SessionGuideNow } from '../../apps/web/src/levels/session/guide';
import { levelFiveGuide } from '../../apps/web/src/levels/session/level-05/tasks';
import { newSessionCard } from '../../packages/levels/src/session-roles';
import { artifact } from '../fixtures/level05/session-artifact';
import { rewire } from '../fixtures/round/loop';
import { sessionPage, sessionSolution, sessionWire } from '../fixtures/level05/page';
import type { SessionPage, WireStep } from '../fixtures/level05/page';

const level = getSessionLevel('session-control')!, pages: SessionPage[] = [], URL = 'https://yizhan.example/cabinet/mailing-rules', READ: WireStep = { urls: [URL] };
afterEach(async () => { for (const page of pages.splice(0)) await page.close(); });
/** 一个会话 A。say 是她每次怎么答；at 是她第几次被叫到的时候，客人插一句或者排一件。 */
async function open(solution: SolutionSpec, say: WireStep[], at: Record<number, { kind: 'supplement' | 'followUp'; text: string }> = {}, topic = 'mailing') {
  let calls = 0;
  const wire = sessionWire({ steps: say, beforeModel: async () => { const extra = at[++calls]; if (extra) await page.control.submit(extra.text, extra.kind); } });
  const page: SessionPage = await sessionPage({ wire, solution }); pages.push(page);
  const a = await page.control.create(topic === 'mailing' ? 'A' : 'B', topic);
  const run = async (value = solution, text = '任务') => page.runTask(await page.configure(value), text, a.agentSessionId);
  return { page, wire, run, done: (round: number) => roundPractised(level, round, page.archive(a.agentSessionId), page.control.getSnapshot().archives), archive: () => page.archive(a.agentSessionId), archives: () => page.control.getSnapshot().archives };
}
/** 这几张不要了。 */
const without = (solution: SolutionSpec, ...ids: string[]) => { const next = structuredClone(solution), flow = next.agents[0]!.flow; flow.nodes = flow.nodes.filter(node => !ids.includes(node.id)); flow.edges = flow.edges.filter(edge => !ids.includes(edge.from) && !ids.includes(edge.to)); return next; };
const heard = (text = '补一句') => ({ kind: 'supplement' as const, text }), queued = { kind: 'followUp' as const, text: '自测卷' };

describe('任务完成看跑出来的结果', () => {
  it('任务 2：她说的每一段都存下了才算。没接保存的、只记了回信的都不算，哪怕这次碰巧没去取资料', async () => {
    const none = await open(sessionSolution(1), [{ text: '答' }]); await none.run(); expect(none.archive().reports[0]!.status).toBe('completed'); expect(none.done(2)).toBe(false);
    const whole = await open(sessionSolution(2), [READ, { text: '答' }]); await whole.run(); expect(whole.done(2)).toBe(true);
    const half = without(rewire(sessionSolution(2), ({ to }) => to('got', 'next', 'history/update')), 'session-save-tool'), lucky = await open(half, [{ text: '答' }, READ, { text: '答' }]);
    await lucky.run(); expect(lucky.archive().history.groups).toHaveLength(1); expect(lucky.done(2)).toBe(false); await lucky.run(); expect(lucky.done(2)).toBe(false);
  });
  it('任务 3：发给她的消息里要真的带着以前存的对话；会话是新的，没有以前，跑成一次就算', async () => {
    const page = await open(sessionSolution(2), []); await page.run(); await page.run(); expect([2, 3].map(page.done)).toEqual([true, false]);
    await page.run(sessionSolution(3)); expect(page.done(3)).toBe(true);
    const fresh = await open(sessionSolution(3), []); await fresh.run(); expect(fresh.done(3)).toBe(true);
  });
  it('任务 4：补充要真的到她手上。只接了一处的，早早补一句也能听到，照样不算', async () => {
    const quiet = await open(sessionSolution(4), [READ, { text: '答' }]); await quiet.run(); expect(quiet.done(4)).toBe(false);
    const whole = await open(sessionSolution(4), [READ, { text: '答' }], { 1: heard() }); await whole.run(); expect(whole.done(4)).toBe(true);
    const half = without(rewire(sessionSolution(4), ({ to }) => to('session-save-answer', 'next', 'output')), 'session-read-answer', 'round-append-answer'), early = await open(half, [READ, { text: '答' }], { 1: heard() });
    await early.run(); expect(early.archive().inputs.at(-1)!.effectiveCallId).not.toBeNull(); expect(early.done(4)).toBe(false);
  });
  it('任务 5：下一件要自己接着跑完。没排的、排了自己再点继续的，都不算', async () => {
    const none = await open(sessionSolution(5), []); await none.run(); expect(none.done(5)).toBe(false);
    const whole = await open(sessionSolution(5), [], { 1: queued }); await whole.run(); expect(whole.archive().reports).toHaveLength(2); expect(whole.done(5)).toBe(true);
    const byHand = await open(sessionSolution(4), [], { 1: queued }); await byHand.run(); const left = byHand.archive().inputs.at(-1)!; expect(left.state).toBe('paused');
    await byHand.page.control.start(await byHand.page.configure(sessionSolution(5)), left.inputId); await byHand.page.settle(); expect(byHand.archive().reports).toHaveLength(2); expect(byHand.done(5)).toBe(false);
  });
});

describe('任务 6 第一步：B 的两份卷子都用现在的方案做好了，就打勾', () => {
  const given = (page: Awaited<ReturnType<typeof open>>, solution: SolutionSpec) => { const now = { definition: level, round: 5, archive: page.archive(), archives: page.archives(), solution, limits: level.limits(6, SESSION_LEGACY_BUDGET), pending: [], fixes: [], looked: [], skipped: [], trials: {}, passed: false, finished: false } as SessionGuideNow; return levelFiveGuide.tasks[5]!.steps[0]!.done!(now) || (levelFiveGuide.tasks[5]!.steps[0]!.hintNow!(now) ?? false); };
  it('排队接着做的、分两次做的都算；只做了一份、A 做的、改过接线以后都不算；做完才轮到选作品', async () => {
    const whole = sessionSolution(5), changed = rewire(whole, ({ to }) => to('session-read-tool', 'empty', 'round-append-tool'));
    const one = await open(whole, [], {}, 'timetable'); await one.run(); expect(given(one, whole)).toBe(false);
    const both = await open(whole, [], { 1: queued }, 'timetable'); await both.run(); expect(both.archive().reports).toHaveLength(2); expect(given(both, whole)).toBe(true);
    // 拿出来没接的卡不算改过；真的改了接线，以前做的就成了旧方案做的，要重做。
    const spare = rewire(whole, ({ flow }) => { flow.nodes.push(newSessionCard(flow, 'session.save', 'spare')); }); expect(given(both, spare)).toBe(true); expect(given(both, changed)).toBe('改过方案或者运行设置，B 以前那两份不能交了。再做一趟。');
    const other = await open(whole, [], { 1: queued }); await other.run(); expect(given(other, whole)).toBe(false);
    const apart = await open(whole, [{ text: JSON.stringify(artifact('timetable')) }, { text: JSON.stringify(artifact('timetable', 'self-test')) }], {}, 'timetable'); await apart.run(); expect(given(apart, whole)).toBe(false); await apart.run(); expect(given(apart, whole)).toBe(true);
    expect(levelFiveGuide.tasks[5]!.steps.map(step => step.id)).toEqual(['run-b', 'deliver', 'finish']);
  });
  it('周老师的也旧了：先叫他做 A 的，再做 B 的，缺哪位做哪位；A 的还能交就一步都不多；只改运行上限，和评测认的一样，也算旧了', async () => {
    const whole = sessionSolution(5); let calls = 0, queue = true;
    const wire = sessionWire({ steps: [], beforeModel: async () => { calls++; if (queue) { queue = false; await page.control.submit('自测卷', 'followUp'); } } }), page: SessionPage = await sessionPage({ wire, solution: whole }); pages.push(page);
    const a = (await page.control.create('A', 'mailing')).agentSessionId, b = (await page.control.create('B', 'timetable')).agentSessionId, archives = () => page.control.getSnapshot().archives;
    const both = async (id: string, maxModelCalls = 6) => { queue = true; await page.control.select(id); await page.runTask(await page.configure(whole, { maxModelCalls }), '练习卷', id); };
    /** 任务 6 现在轮到哪一步：叫什么、怎么说、替做跑哪位的。 */
    const at = (maxModelCalls = 6) => { const now = { definition: level, round: 5, archive: null, archives: archives(), solution: whole, limits: level.limits(maxModelCalls, SESSION_LEGACY_BUDGET), pending: [], fixes: [], looked: [], skipped: [], trials: {}, passed: false, finished: false, groups: [] } as SessionGuideNow, view = sessionGuideView(levelFiveGuide, { task: 6, looked: [], skipped: [], finished: false }, now), { step, hint } = view.steps[view.at]!; return [step.id, hint, step.help?.does === 'run' ? step.help.topic : null, view.steps.length]; };
    await both(a); expect(at()).toEqual(['run-b', '切到 B，和刚才在 A 上一样。', 'timetable', 3]); await both(b); expect(at()).toEqual(['deliver', '', null, 3]);
    // 最多叫几次从 6 改成 5：那几次的配置指纹对不上了，评测不收，这里也不算。
    const print = async (maxModelCalls: number) => (await page.configure(whole, { maxModelCalls })).configurationFingerprint, saved = archives().flatMap(archive => archive.evidence.map(item => item.envelope.payload.configurationFingerprint));
    expect(new Set(saved)).toEqual(new Set([await print(6)])); expect(await print(5)).not.toBe(await print(6));
    expect(at(5)).toEqual(['redo-a', '改过方案或者运行设置，以前的卷子都不能交了，A、B 都要重做。先做 A 的。', 'mailing', 4]);
    await both(a, 5); expect(at(5)).toEqual(['run-b', '改过方案或者运行设置，B 以前那两份不能交了。再做一趟。', 'timetable', 3]); await both(b, 5); expect(at(5)).toEqual(['deliver', '', null, 3]);
    // 又改回 6 次：以前那几份正好还能交，两位都不用重做。
    expect(at()).toEqual(['deliver', '', null, 3]);
  });
  it('B 先做好了，只有 A 的旧了，或者 A 是新建的：只说 A 的，做完就能选作品', async () => {
    const whole = sessionSolution(5), b = await open(whole, [], { 1: queued }, 'timetable'), old = await b.page.control.create('A', 'mailing'); await b.run();
    const at = () => { const now = { definition: level, round: 5, archive: null, archives: b.archives(), solution: whole, limits: level.limits(6, SESSION_LEGACY_BUDGET), pending: [], fixes: [], looked: [], skipped: [], trials: {}, passed: false, finished: false, groups: [] } as SessionGuideNow, view = sessionGuideView(levelFiveGuide, { task: 6, looked: [], skipped: [], finished: false }, now); return [view.steps[view.at]!.step.id, view.steps[view.at]!.hint, view.steps.filter(item => item.done).map(item => item.step.id)]; };
    expect(at()).toEqual(['redo-a', '两位客人的都要交，A 里还没有能交的卷子。', ['run-b']]);
    const less = await b.page.configure(whole, { maxModelCalls: 5 }); await b.page.runTask(less, '练习卷', old.agentSessionId); expect(at()[0]).toBe('redo-a');
  });
});

describe('先跑的那次发出去、没人看的那条：撤回只催到再开一次为止', () => {
  it.each([['任务 5 排队的自测卷', 5, 'next', 'followUp', sessionSolution(4), sessionSolution(5)], ['任务 4 没人看的补充', 4, 'supplement', 'supplement', sessionSolution(3), sessionSolution(4)]] as const)('%s：没撤回时催；接好线再跑，正跑着、刚排上、跑完了都不催', async (_name, task, key, kind, before, after) => {
    let calls = 0; const seen: boolean[] = [];
    const wire = sessionWire({ steps: [], beforeModel: async () => { calls++; if (calls <= 2) await page.control.submit(`第 ${calls} 次发的`, kind); if (calls === 2) seen.push(asks()); } }), page: SessionPage = await sessionPage({ wire, solution: before }); pages.push(page);
    const a = await page.control.create('A', 'mailing'), archives = () => page.control.getSnapshot().archives;
    /** 引导现在催不催撤回。 */
    const asks = () => { const now = { definition: level, round: task, archive: archives()[0]!, archives: archives(), solution: after, pending: [], fixes: [], looked: [], skipped: [], trials: { [key]: { runId: first, text: '' } }, passed: false, finished: false } as SessionGuideNow; return !levelFiveGuide.tasks[task - 1]!.steps.find(step => step.id === 'withdraw')!.done!(now); };
    await page.runTask(await page.configure(before), '先跑一次', a.agentSessionId); const first = archives()[0]!.reports[0]!.runId; expect(asks()).toBe(true);
    await page.control.withdraw(archives()[0]!.inputs.find(input => input.kind === kind)!.inputId); expect(asks()).toBe(false);
    await page.runTask(await page.configure(after), '接好再跑', a.agentSessionId); expect(calls).toBeGreaterThanOrEqual(2); expect(seen).toEqual([false]); expect(asks()).toBe(false);
  });
});

describe('规则认不出的接法', () => {
  // 编号和组件都不是画布编出来的那一套：规则一步也认不出，可是它管用。
  const strange = sessionKernelFixture();
  const situation = (page: Awaited<ReturnType<typeof open>>, solution: SolutionSpec): SessionGuideNow => ({ definition: level, round: 5, archive: page.archive(), archives: page.archives(), solution, pending: [], fixes: [], looked: [], skipped: [], trials: { next: { skipped: true } }, passed: false, finished: false });
  it('几条岔路都真的走过、都有效果，才算做成，接线的步骤跟着打勾；换了接法就不认了', async () => {
    expect(Object.values(sessionSteps(strange.agents[0]!.flow)).some(Boolean)).toBe(false);
    const page = await open(strange, [READ, { text: '答一' }, { text: '答二' }], { 1: heard('取资料时补的'), 2: heard('回信时补的'), 3: queued });
    await page.run(); expect(page.archive().reports.map(report => report.status)).toEqual(['completed', 'completed']);
    expect([2, 3, 4, 5].map(page.done)).toEqual([true, true, true, true]); const now = situation(page, strange);
    expect(wiredWell(now, ['save-tool', 'save-answer'])).toBe(true); expect(wiredWell(now, 'next')).toBe(true); expect(wiredWell(now, 'loop')).toBe(false);
    const steps = sessionGuideView(levelFiveGuide, { task: 5, looked: [], skipped: [], finished: false }, now).steps; expect(steps.find(item => item.step.id === 'wire-next')!.done).toBe(true); expect(steps.find(item => item.step.id === 'run-a')!.done).toBe(true); 
    // 任务 5 只看 A，没有“B 也跑一次”；B 那一趟在交付前。
    expect(steps.some(item => item.step.id === 'run-b')).toBe(false); expect(sessionGuideView(levelFiveGuide, { task: 6, looked: [], skipped: [], finished: false }, now).steps.find(item => item.step.id === 'run-b')!.done).toBe(false);
    // 先跑的那次说的是接好以前的事，A 照这一轮跑成了就收起来。
    const seen = (archives: SessionGuideNow['archives']) => sessionGuideView(levelFiveGuide, { task: 2, looked: [], skipped: [], finished: false }, { ...now, round: 2, archives, trials: { save: { runId: 'first', text: '' } } }).seen; expect(seen(page.archives())).toBeNull(); expect(seen([])).toBe('先跑的那一次，她的回答没有存进 A。');
    const other = structuredClone(strange), edge = other.agents[0]!.flow.edges.find(item => item.from === 'got')!; edge.to = 'write'; expect(provenSteps(other, page.archives()).has('save-tool')).toBe(false);
  });
  it('碰巧没走到那条路，不算有效果：没取过资料，没有人补过话', async () => {
    const page = await open(strange, [{ text: '答' }]); await page.run(); expect(page.archive().reports[0]!.status).toBe('completed');
    expect([2, 3, 4, 5].map(page.done)).toEqual([false, false, false, false]); expect([...provenSteps(strange, page.archives())]).toEqual([]);
  });
});
