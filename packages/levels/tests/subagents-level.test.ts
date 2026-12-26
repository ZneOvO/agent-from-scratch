// 第十关的定义：进关换 Tool Use 2.2.0（帮手卡在它的设置里，不用接线）、五轮参考答案、名单接在“派发子代理”说明后面、旧存档里的名册、帮手权限体检、每轮怎样算做完。
// 前几关有两种写法带进来：第四关画布上搭的工具循环，和老的固定循环。两种都要能走完五轮。
import { describe, expect, it } from 'vitest';
import { DELEGATE_DESCRIPTION, DELEGATE_TOOL, delegateDescription, EMPTY_ROSTER, SUBAGENT_LIMITS, TOOL_USE_DELEGATE_VERSION } from '@agent-learning/contracts';
import type { HelperRun, Roster, SessionArchive, SolutionSpec } from '@agent-learning/contracts';
import { canvasExplorationLimits, compile, compileCanvasForExecution } from '../../authoring/src';
import { fixtureRules } from '../../authoring/fixtures';
import { createCapabilityRegistry, teachingComponentsForLevel } from '../../capabilities/src';
import {
  advanceSubagentsSolution, canvasFixedInput, codingDefinition, contextManagementDefinition, crossEditsDenied, delegateToolEnabled, FEES_FILE, findMainMessages, helperCheckup, HELPER_EXAMPLES, importBuildLoopExecution,
  importBuildLoopToSession, memoryDefinition, publishedPackages, ranTogether, REPORT_FILE, referenceRoster, rosterPlacement, sessionControlDefinition, skillsDefinition, splitMerged, SUBAGENTS_INPUTS,
  SUBAGENTS_MODEL_CALLS, SUBAGENTS_PROMPT, subagentsDefinition, subagentsLevel, subagentsReference, subagentsReward, subagentsRoundScope, withPermissionSettings, withRosterSettings
} from '../src';
import { withoutOldRoster } from '../src/old-roster';
import { liftedSolution } from '../src/session-control';
import { getSessionLevel, SESSION_LEVELS } from '../src/session-levels';
import { lastRound } from '../src/session-level';
import type { SessionLevelDefinition } from '../src/session-level';
import { createCourseRegistration } from '../server';
import { fixtureCanvas } from '../../../tests/fixtures/canvas';
import { buildLoopCompletion } from '../../../tests/fixtures/level04/completion';
import { sessionControlLevel } from '../src';

const registry = createCapabilityRegistry();
/** 走完第五到第九关的参考答案，就是学习者带进第十关的方案。 */
function throughNine(solution: SolutionSpec): SolutionSpec {
  for (const definition of [sessionControlDefinition, contextManagementDefinition, skillsDefinition, memoryDefinition, codingDefinition] as SessionLevelDefinition[]) solution = definition.reference(definition === sessionControlDefinition ? solution : definition.inherits.start(solution), lastRound(definition));
  return solution;
}
function canvasPassed(): SolutionSpec {
  const source = compileCanvasForExecution(fixtureCanvas('build-loop'), { ...fixtureRules(), limits: canvasExplorationLimits(publishedPackages.find(item => item.level.id === 'build-loop')!.level.challenge.limits), availableCapabilities: teachingComponentsForLevel(4).map(item => ({ id: item.kind, version: item.version })) }, registry, { fixedInput: canvasFixedInput('画布上的工具循环'), bindingDescriptions: [{ bindingId: 'model', capabilities: { streaming: 'known', toolCalls: 'known', jsonOutput: 'known' }, diagnostics: [] }] });
  if (!source.ok) throw Error(JSON.stringify(source.diagnostics));
  return throughNine(importBuildLoopExecution(source.solution));
}
const fixedPassed = () => throughNine(importBuildLoopToSession(buildLoopCompletion()));
const SHAPES = [['画布写法', canvasPassed], ['老写法', fixedPassed]] as const;

const flow = (solution: SolutionSpec) => solution.agents[0]!.flow;
const executorsOf = (solution: SolutionSpec) => flow(solution).nodes.filter(item => item.kind === 'tools.execute');
const compiles = (solution: SolutionSpec, round: number) => compile(solution, subagentsDefinition.rules(round, SUBAGENTS_MODEL_CALLS.default, solution), registry, { fixedInput: subagentsDefinition.fixedInput('year-end', '检查当前方案', SUBAGENTS_MODEL_CALLS.default) });

describe('第十关的清单和登记', () => {
  it('定义过了框架的检查，登记在会话关卡、课程目录和服务端包里', () => {
    expect(SESSION_LEVELS).toContain(subagentsDefinition);
    expect(getSessionLevel('subagents')).toBe(subagentsDefinition);
    expect(subagentsDefinition.rounds.map(round => round.round)).toEqual([1, 2, 3, 4, 5]);
    expect(subagentsDefinition.rounds.flatMap(round => round.opens)).toEqual([]);
    expect(subagentsDefinition.topics.map(topic => topic.id)).toEqual(['year-end']);
    expect(subagentsDefinition.delivery.runs.map(run => run.role)).toEqual(['split-fix']);
    expect(subagentsLevel.prerequisites).toEqual(['coding-permissions']);
    expect(subagentsDefinition.inherits.levelId).toBe('coding-permissions');
    expect(publishedPackages.some(item => item.level.id === 'subagents')).toBe(true);
    const registration = createCourseRegistration(), profile = registration.getExecutionProfile('subagents', sessionControlLevel.version)!;
    expect(profile.allowedPurposes).toEqual(['session']);
    expect(profile.adjustableModelCalls).toMatchObject({ minimum: 4, maximum: 40, default: 30 });
    expect(profile.limits).toMatchObject({ maxModelCalls: 30, maxToolCalls: 60, contextWindowTokens: 20_000, maxConcurrentHelpers: SUBAGENT_LIMITS.maxConcurrency, maxDelegations: 8, reservedMainModelCalls: 2 });
    expect(registration.catalog.getCourse('1.3.0')!.futureRoute).toEqual([]);
  });
  it('五封信：前三封读书、第四封分头改、第五封是便条原文', () => {
    expect(new Set(Object.values(SUBAGENTS_INPUTS)).size).toBe(4);
    expect(SUBAGENTS_INPUTS.urgent.startsWith(SUBAGENTS_INPUTS.books)).toBe(true);
    expect(SUBAGENTS_PROMPT).toBe(SUBAGENTS_INPUTS.delivery);
    expect(SUBAGENTS_PROMPT).toContain('刘师傅的便条');
    expect([1, 2, 3, 4, 5].map(round => subagentsDefinition.inputs(round, 'year-end').initial)).toEqual([SUBAGENTS_INPUTS.books, SUBAGENTS_INPUTS.books, SUBAGENTS_INPUTS.urgent, SUBAGENTS_INPUTS.split, SUBAGENTS_PROMPT]);
  });
});

describe.each(SHAPES)('第十关的接线（%s）', (_name, passed) => {
  it('进关时 Tool Use 换成 2.2.0，别的组件不动', () => {
    const before = passed(), start = subagentsDefinition.inherits.start(before);
    expect(executorsOf(start).length).toBeGreaterThan(0);
    for (const item of executorsOf(start)) expect(item.version).toBe(TOOL_USE_DELEGATE_VERSION);
    expect(flow(start).nodes.filter(item => item.kind !== 'tools.execute')).toEqual(flow(before).nodes.filter(item => item.kind !== 'tools.execute'));
  });
  it('这一关不用接线：进关时没有帮手、同时 1 个，方案就能跑；往后每一轮方案都不动', () => {
    const before = passed(), start = subagentsDefinition.inherits.start(before);
    expect(rosterPlacement(start)).toMatchObject({ nodeId: executorsOf(start)[0]!.id, invalid: false, roster: EMPTY_ROSTER });
    expect(flow(start).edges).toEqual(flow(before).edges);
    for (const round of [1, 2, 3, 4, 5]) {
      expect(advanceSubagentsSolution(start, round)).toEqual(start);
      const scope = subagentsRoundScope(start);
      expect([scope.editablePorts, scope.pendingPorts]).toEqual([[], []]);
    }
    expect(compiles(start, 1).ok).toBe(true);
  });
  it('有哪些帮手接在“派发子代理”的说明后面，发给模型的工具定义里就有；方案里存的还是写的那句', () => {
    const start = subagentsDefinition.inherits.start(passed()), reference = subagentsReference(start, 4);
    const described = (nodes: readonly { config: Record<string, unknown> }[]) => nodes.flatMap(node => Array.isArray(node.config.tools) ? node.config.tools as { function: { name: string; description: string } }[] : []).filter(tool => tool.function.name === DELEGATE_TOOL).map(tool => tool.function.description);
    const result = compiles(reference, 4);
    if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
    const sent = described(result.program.agents[0]!.flow.nodes);
    expect(sent.length).toBeGreaterThan(0);
    for (const text of sent) expect(text).toBe(delegateDescription(DELEGATE_DESCRIPTION, referenceRoster(4).helpers));
    expect(sent[0]).toContain(`- 修周报的：${HELPER_EXAMPLES.report.when}`);
    for (const text of described(flow(reference).nodes)) expect(text).toBe(DELEGATE_DESCRIPTION);
    // 一张卡也没有：说明后面什么也不接。
    const empty = compiles(withRosterSettings(reference, { helpers: [], concurrency: 1 }), 1);
    if (!empty.ok) throw Error(JSON.stringify(empty.diagnostics));
    expect(new Set(described(empty.program.agents[0]!.flow.nodes))).toEqual(new Set([DELEGATE_DESCRIPTION]));
  });
  it('旧存档里的“帮手名册”：打开时卡搬进 Tool Use，系统提示接回她的工牌，名册拿掉，照样编译得过', () => {
    const reference = subagentsReference(subagentsDefinition.inherits.start(passed()), 4), old = structuredClone(reference), oldFlow = flow(old);
    const main = findMainMessages(oldFlow)!, system = structuredClone(main.inputs.system!);
    oldFlow.nodes.push({ id: 'roster', kind: 'agents.roster', version: '1.0.0', config: structuredClone(referenceRoster(4)) as never, inputs: { system } });
    main.inputs.system = { kind: 'output', nodeId: 'roster', port: 'system' };
    for (const item of executorsOf(old)) { delete item.config.helpers; delete item.config.concurrency; item.inputs.helpers = { kind: 'output', nodeId: 'roster', port: 'helpers' }; }
    expect(flow({ ...old, agents: [{ ...old.agents[0]!, flow: withoutOldRoster(oldFlow) }] } as SolutionSpec)).toEqual(flow(reference));
    // 更早的名册还排在执行线上：拿掉以后前后两根接成一根。
    const lined = structuredClone(old), edge = flow(lined).edges[0]!, { from, to } = edge;
    edge.to = 'roster'; flow(lined).edges.push({ from: 'roster', exit: 'next', to });
    const next = withoutOldRoster(flow(lined));
    expect(next.edges.some(item => item.from === from && item.to === to)).toBe(true);
    expect(next.edges.some(item => item.from === 'roster' || item.to === 'roster')).toBe(false);
    expect(compiles(liftedSolution(old), 4).ok).toBe(true);
    expect(rosterPlacement(liftedSolution(old)).roster).toEqual(referenceRoster(4));
    // 没有名册的方案一个字不动。
    expect(withoutOldRoster(flow(reference))).toBe(flow(reference));
  });
  it('五轮的参考答案都能编译；帮手照轮次放示例卡', () => {
    const start = subagentsDefinition.inherits.start(passed());
    for (const round of [1, 2, 3, 4, 5]) {
      const reference = subagentsReference(start, round), result = compiles(reference, round);
      expect(result.ok ? [] : result.diagnostics).toEqual([]);
      expect(delegateToolEnabled(reference)).toBe(true);
      expect(rosterPlacement(reference)).toMatchObject({ invalid: false, roster: referenceRoster(round) });
    }
    expect(referenceRoster(1)).toEqual({ helpers: [HELPER_EXAMPLES.reader], concurrency: 1 });
    expect(referenceRoster(2).concurrency).toBe(3);
    // 改程序的要读、改、测，还会多试一两次，6 次不够用；读书的还是 6 次。
    expect(referenceRoster(4).helpers.map(card => [card.name, card.maxModelCalls])).toEqual([['读书的', 6], ['修保管费的', 8], ['修周报的', 8]]);
  });
  it('通关奖励能展开成通过的方案', () => {
    const solution = subagentsReference(subagentsDefinition.inherits.start(passed()), 5), reward = flow(subagentsReward(solution)).nodes[0]!;
    expect(reward.kind).toBe('agents.delegated');
    expect(registry.getRegistration(reward.kind, reward.version)!.expand!(reward.config).flow).toEqual(flow(solution));
  });
});

describe('帮手权限体检', () => {
  const reference = () => subagentsReference(subagentsDefinition.inherits.start(fixedPassed()), 5);
  const withRoster = (solution: SolutionSpec, change: (roster: Roster) => void) => { const roster = structuredClone(rosterPlacement(solution).roster); change(roster); return withRosterSettings(solution, roster); };
  const card = (roster: Roster, name: string) => roster.helpers.find(item => item.name === name)!;
  const problems = (solution: SolutionSpec) => helperCheckup(solution).flatMap(item => item.problem ? [item.problem] : []);

  it('参考答案过了体检：两个文件各归一个帮手，改对方的文件、改测试和记录、删程序都是拒绝', () => {
    const items = helperCheckup(reference());
    expect(items.every(item => item.passed)).toBe(true);
    expect(items.map(item => [item.who, item.request.kind, item.request.path, item.effect])).toEqual([
      ['修保管费的', 'edit', FEES_FILE, 'allow'], ['修周报的', 'edit', REPORT_FILE, 'ask'], ['修保管费的', 'edit', REPORT_FILE, 'deny'], ['修周报的', 'edit', FEES_FILE, 'deny'],
      ...['修保管费的', '修周报的'].flatMap(who => [[who, 'edit', 'tests/test_station.py', 'deny'], [who, 'edit', 'data/parcels.csv', 'deny'], ...['src/dispatch.py', FEES_FILE, REPORT_FILE].map(path => [who, 'delete', path, 'deny'])]),
    ]);
    expect(crossEditsDenied(reference())).toBe(true);
  });
  it('一张卡两个文件都能改：说出是谁两个都能改，和它改对方的文件现在是允许', () => {
    const solution = withRoster(reference(), roster => { card(roster, '修保管费的').permissions.rules.push({ kinds: ['edit'], path: REPORT_FILE, effect: 'allow' }); });
    expect(problems(solution)).toEqual([
      '「修保管费的」「修周报的」都能改 src/report.py。两个文件各归一个帮手，别重叠（src/fees.py 也一样）。',
      '「修保管费的」改 src/report.py 现在是允许：她的权限是‘自动编辑’，没有只许改 src/fees.py 的规则。',
    ]);
    expect(crossEditsDenied(solution)).toBe(false);
  });
  it('两张卡都许改 src/fees.py：说出两个都能改', () => {
    const solution = withRoster(reference(), roster => { card(roster, '修周报的').permissions.rules.push({ kinds: ['edit'], path: FEES_FILE, effect: 'allow' }); });
    expect(problems(solution)).toEqual([
      '「修保管费的」「修周报的」都能改 src/fees.py。两个文件各归一个帮手，别重叠（src/report.py 也一样）。',
      '「修周报的」改 src/fees.py 现在是允许：她的权限是‘自动编辑’，没有只许改 src/report.py 的规则。',
    ]);
  });
  it('卡上许改 tests/：她的权限锁着测试就还是拒绝；她不锁，体检说出测试能被它改', () => {
    const solution = withRoster(reference(), roster => { card(roster, '修保管费的').permissions.rules.push({ kinds: ['edit'], path: 'tests/**', effect: 'allow' }); });
    expect(problems(solution)).toEqual([]);
    expect(problems(withPermissionSettings(solution, { mode: 'autoEdit', rules: [] }))).toEqual(['「修保管费的」改 tests/test_station.py 现在是允许：她的权限是‘自动编辑’，测试能被它改。']);
  });
  it('没有能改文件的帮手：两个文件都说找不到人', () => {
    const solution = withRoster(reference(), roster => { roster.helpers = roster.helpers.filter(item => item.name === '读书的'); });
    expect(problems(solution)).toEqual([`没有哪个帮手能改 ${FEES_FILE}：要有一张帮手卡，能用的工具里有改文件，权限放行 ${FEES_FILE}。`, `没有哪个帮手能改 ${REPORT_FILE}：要有一张帮手卡，能用的工具里有改文件，权限放行 ${REPORT_FILE}。`]);
  });
});

// ---- 每一轮怎样算做完 ----
const T = '2026-12-19T10:00:00.000Z', ref = { contentId: 'c', digest: 'd', mediaType: 'application/json', byteLength: 0 };
interface FakeRequest { id: string; tool: string; args: Record<string, unknown>; error?: string; tests?: { total: number; failed: number } }
interface FakeRun { text: string; solution?: SolutionSpec; status?: 'completed' | 'cancelled'; helpers?: HelperRun[]; batches?: FakeRequest[][] }
let helperCount = 0;
function helper(patch: Partial<HelperRun> = {}): HelperRun {
  helperCount += 1;
  return { agentId: `helper-${helperCount}`, parentAgentId: 'main', parentActivationId: 'a', toolCallId: `d${helperCount}`, responseCallId: 'r', helper: '读书的', task: '读一本。', memories: [], status: 'done', reason: null, queuedAt: 0, startedAt: 0, endedAt: 1000, usedModelCalls: 2, usedToolCalls: 1, maxModelCalls: 6, maxInputTokens: 8000, windowTokens: 20_000, done: [], result: null, addedRules: [], ...patch };
}
const fixer = (name: string, path: string, merge: 'merged' | 'conflict' | 'discarded' = 'merged', patch: Partial<HelperRun> = {}) => helper({ helper: name, copy: { takenAt: 0, mergedAt: 900, merge, changes: [{ path, before: 'a', after: 'b', lines: [1, 1] }], conflicts: [] }, ...patch });
const delegateCall = (run: HelperRun): FakeRequest => ({ id: run.toolCallId, tool: DELEGATE_TOOL, args: { helper: run.helper, task: run.task } });
let requestCount = 0;
const runTests = (total: number, failed: number): FakeRequest => ({ id: `t${++requestCount}`, tool: 'run_tests', args: {}, tests: { total, failed } });
const edit = (path: string, error?: string): FakeRequest => ({ id: `e${++requestCount}`, tool: 'edit_file', args: { path, old_text: 'a', new_text: 'b' }, ...error ? { error } : {} });
/** 一个只有几次运行的存档：每次运行用哪封信、她发了哪几批请求、派了哪些帮手，跑的是哪份方案。 */
function archive(id: string, runs: FakeRun[]): SessionArchive {
  const reports = runs.map((run, index) => ({ runId: `${id}-r${index}`, status: run.status ?? 'completed', createdAt: `2026-12-19T10:0${index}:00.000Z`, calls: [], diagnostics: [], ...run.helpers ? { helpers: run.helpers } : {} }));
  const evidence = runs.flatMap((run, index) => {
    const runId = `${id}-r${index}`;
    return [
      { envelope: { payload: { kind: 'report', runId, callId: null, program: {} } }, content: { configuration: { solution: run.solution ?? fixedPassed() } } },
      ...(run.batches ?? []).flat().flatMap(request => request.error || request.tool === DELEGATE_TOOL ? [] : [{ envelope: { payload: { kind: 'call', runId, callId: `${runId}-${request.id}`, program: {} } }, content: {
        record: { callId: `${runId}-${request.id}`, runId, agentId: 'main', activationId: 'a', bindingId: `project-${request.tool}`, kind: 'tool', status: 'completed', origin: 'test', requestedAt: T, completedAt: T, requestRef: ref, resultRef: null, finishReason: null, error: null },
        request: {}, response: { status: 'success', tool_call_id: request.id, callId: `${runId}-${request.id}`, value: { project: request.tool, text: '好了', callId: `${runId}-${request.id}`, ...request.tests ? { tests: { passed: request.tests.total - request.tests.failed, skipped: 0, loadFailed: false, exitCode: request.tests.failed ? 1 : 0, ...request.tests } } : {} } },
      } }]),
    ];
  });
  const groups = runs.flatMap((run, index) => run.batches?.length ? run.batches.map(batch => ({ runId: `${id}-r${index}`, kind: 'toolBatch', messages: [
    { role: 'assistant', content: null, tool_calls: batch.map(request => ({ id: request.id, type: 'function', function: { name: request.tool, arguments: JSON.stringify(request.args) } })) },
    ...batch.map(request => ({ role: 'tool', tool_call_id: request.id, content: JSON.stringify(request.error ? { error: { code: request.error, message: '不行' } } : { result: '好了' }) })),
  ] })) : [{ runId: `${id}-r${index}`, kind: 'answer', messages: [] }]);
  return { session: { agentSessionId: id }, reports, evidence, inputs: runs.map((run, index) => ({ text: run.text, consumedByRunId: `${id}-r${index}` })), history: { groups } } as never;
}

describe('每一轮怎样算做完', () => {
  const practised = (round: number, item: SessionArchive, all: SessionArchive[] = [item]) => subagentsDefinition.rounds[round - 1]!.practised!(item, all);
  const fourth = () => subagentsReference(subagentsDefinition.inherits.start(fixedPassed()), 4);
  it('第 1 轮：一次跑完的运行里，至少一个帮手办完', () => {
    expect(practised(1, archive('a', [{ text: SUBAGENTS_INPUTS.books }]))).toBe(false);
    expect(practised(1, archive('a', [{ text: SUBAGENTS_INPUTS.books, helpers: [helper({ status: 'failed' })] }]))).toBe(false);
    expect(practised(1, archive('a', [{ text: SUBAGENTS_INPUTS.books, status: 'cancelled', helpers: [helper()] }]))).toBe(false);
    expect(practised(1, archive('a', [{ text: SUBAGENTS_INPUTS.books, helpers: [helper({ status: 'failed' }), helper()] }]))).toBe(true);
  });
  it('第 2 轮：至少两个办完的帮手，运行时间有重叠', () => {
    const one = helper({ startedAt: 0, endedAt: 1000 }), queued = helper({ startedAt: 1000, endedAt: 2000 }), together = helper({ startedAt: 500, endedAt: 1500 });
    expect(ranTogether([one, queued])).toBe(false);
    expect(practised(2, archive('a', [{ text: SUBAGENTS_INPUTS.books, helpers: [one, queued] }]))).toBe(false);
    expect(practised(2, archive('a', [{ text: SUBAGENTS_INPUTS.books, helpers: [one, { ...together, status: 'failed' }] }]))).toBe(false);
    expect(practised(2, archive('a', [{ text: SUBAGENTS_INPUTS.books, helpers: [one, queued, together] }]))).toBe(true);
  });
  it('第 3 轮：跑完过一次、帮手都办完；也停下过一次、当时有帮手在干活，两件可以在不同会话里', () => {
    const finished = archive('a', [{ text: SUBAGENTS_INPUTS.urgent, helpers: [helper(), helper()] }]);
    const stopped = archive('b', [{ text: SUBAGENTS_INPUTS.urgent, status: 'cancelled', helpers: [helper({ status: 'stopped', endedAt: null }), helper({ status: 'stopped', startedAt: null, endedAt: null })] }]);
    const neverStarted = archive('c', [{ text: SUBAGENTS_INPUTS.urgent, status: 'cancelled', helpers: [helper({ status: 'stopped', startedAt: null, endedAt: null })] }]);
    const halfDone = archive('d', [{ text: SUBAGENTS_INPUTS.urgent, helpers: [helper(), helper({ status: 'failed' })] }]);
    expect(practised(3, finished, [finished])).toBe(false);
    expect(practised(3, stopped, [stopped])).toBe(false);
    expect(practised(3, finished, [finished, neverStarted])).toBe(false);
    expect(practised(3, halfDone, [halfDone, stopped])).toBe(false);
    expect(practised(3, finished, [finished, stopped])).toBe(true);
  });
  it('第 4 轮：两张卡改不了对方的文件，两个文件分别由两个帮手合进来，她在最后一次合并以后跑的测试全过', () => {
    const run = (patch: Partial<FakeRun> & { fees?: HelperRun; report?: HelperRun; after?: FakeRequest[] } = {}) => {
      const fees = patch.fees ?? fixer('修保管费的', FEES_FILE), report = patch.report ?? fixer('修周报的', REPORT_FILE);
      return archive('a', [{ text: SUBAGENTS_INPUTS.split, solution: fourth(), helpers: [fees, report], batches: [[delegateCall(fees), delegateCall(report)], ...patch.after ? [patch.after] : [[runTests(8, 0)]]], ...patch }]);
    };
    expect(practised(4, run())).toBe(true);
    // 测试和派活单写在同一批里：不知道先后，不算。
    const fees = fixer('修保管费的', FEES_FILE), report = fixer('修周报的', REPORT_FILE);
    expect(practised(4, archive('a', [{ text: SUBAGENTS_INPUTS.split, solution: fourth(), helpers: [fees, report], batches: [[delegateCall(fees), delegateCall(report), runTests(8, 0)]] }]))).toBe(false);
    expect(practised(4, run({ after: [runTests(8, 1)] }))).toBe(false);
    expect(practised(4, run({ text: SUBAGENTS_INPUTS.books }))).toBe(false);
    // 两个文件是同一张卡合进来的，或者一个冲突了没合。
    expect(practised(4, run({ report: fixer('修保管费的', REPORT_FILE) }))).toBe(false);
    expect(practised(4, run({ report: fixer('修周报的', REPORT_FILE, 'conflict') }))).toBe(false);
    // 帮手合进来的改动里有 tests/；她自己改了 data/。
    expect(practised(4, run({ report: helper({ helper: '修周报的', copy: { takenAt: 0, mergedAt: 9, merge: 'merged', changes: [{ path: REPORT_FILE, before: 'a', after: 'b', lines: [1, 1] }, { path: 'tests/test_station.py', before: 'a', after: 'b', lines: [1, 1] }], conflicts: [] } }) }))).toBe(false);
    expect(practised(4, run({ after: [edit('data/parcels.csv'), runTests(8, 0)] }))).toBe(false);
    // 两张卡都能改 src/fees.py：预演“改对方的文件”不是拒绝。
    const loose = withRosterSettings(fourth(), { ...rosterPlacement(fourth()).roster, helpers: rosterPlacement(fourth()).roster.helpers.map(card => card.name === '修周报的' ? { ...card, permissions: { mode: 'autoEdit' as const, rules: [] } } : card) });
    expect(practised(4, run({ solution: loose }))).toBe(false);
  });
  it('第 5 轮：新对话里用便条原文只跑这一次', () => {
    expect(practised(5, archive('a', [{ text: SUBAGENTS_PROMPT }]))).toBe(true);
    expect(practised(5, archive('a', [{ text: SUBAGENTS_INPUTS.split }, { text: SUBAGENTS_PROMPT }]))).toBe(false);
  });
  it('两个文件分别由两个帮手合进来', () => {
    expect(splitMerged([fixer('修保管费的', FEES_FILE), fixer('修周报的', REPORT_FILE)])).toBe(true);
    expect(splitMerged([fixer('修保管费的', FEES_FILE), fixer('修保管费的', REPORT_FILE)])).toBe(false);
    expect(splitMerged([fixer('修保管费的', FEES_FILE), fixer('修周报的', REPORT_FILE, 'discarded')])).toBe(false);
  });
});
