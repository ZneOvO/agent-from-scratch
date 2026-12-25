// 第九关的定义：Tool Use 换新版本、权限策略怎么放、留哪几条线、五个工具怎么加、上限、每轮怎样算做完。
// 前几关有两种写法带进来：第四关画布上搭的工具循环，和老的固定循环。两种都要能走完五轮。
import { describe, expect, it } from 'vitest';
import { DEFAULT_PERMISSION_SETTINGS, PERMISSION_EXAMPLE_RULE, PROJECT_TOOL_DECLARATIONS, PROJECT_TOOL_NAMES, TOOL_USE_DELEGATE_VERSION, TOOL_USE_PERMISSION_VERSION } from '@agent-learning/contracts';
import type { SessionArchive, SolutionSpec } from '@agent-learning/contracts';
import { canvasExplorationLimits, compile, compileCanvasForExecution } from '../../authoring/src';
import { fixtureRules } from '../../authoring/fixtures';
import { withDelegateToolUse, withRosterSettings } from '../src/roster-settings';
import { createCapabilityRegistry, teachingComponentsForLevel } from '../../capabilities/src';
import {
  advanceCodingSolution, applyGuardStep, canvasFixedInput, CODING_INPUTS, CODING_PROMPT, codingDefinition, codingLevel, codingOpened, codingReference, codingReward, codingRoundScope, codingShelf, contextManagementDefinition, DATA_RULE, dataGuarded, dataLocked, guardSteps,
  importBuildLoopExecution, importBuildLoopToSession, isPermissionCard, memoryDefinition, permissionPlacement, PROJECT_TOOL_EXAMPLES, projectToolDeclaration, projectToolEnabled, projectToolsOfRound,
  publishedPackages, sessionControlDefinition, skillsDefinition, testsLocked, withPermissionSettings, withPermissionToolUse, withProjectToolDeclaration, withProjectToolEnabled
} from '../src';
import { lastRound, roundOfSolution } from '../src/session-level';
import { isOwnCard, newSessionCard } from '../src/session-roles';
import type { SessionLevelDefinition } from '../src/session-level';
import { fixtureCanvas } from '../../../tests/fixtures/canvas';
import { buildLoopCompletion } from '../../../tests/fixtures/level04/completion';

const registry = createCapabilityRegistry();
/** 走完第五到第八关的参考答案，就是学习者带进第九关的方案。 */
function throughEight(solution: SolutionSpec): SolutionSpec {
  for (const definition of [sessionControlDefinition, contextManagementDefinition, skillsDefinition, memoryDefinition] as SessionLevelDefinition[]) solution = definition.reference(definition === sessionControlDefinition ? solution : definition.inherits.start(solution), lastRound(definition));
  return solution;
}
/** 第四关画布上搭的工具循环。 */
function canvasPassed(): SolutionSpec {
  const source = compileCanvasForExecution(fixtureCanvas('build-loop'), { ...fixtureRules(), limits: canvasExplorationLimits(publishedPackages.find(item => item.level.id === 'build-loop')!.level.challenge.limits), availableCapabilities: teachingComponentsForLevel(4).map(item => ({ id: item.kind, version: item.version })) }, registry, { fixedInput: canvasFixedInput('画布上的工具循环'), bindingDescriptions: [{ bindingId: 'model', capabilities: { streaming: 'known', toolCalls: 'known', jsonOutput: 'known' }, diagnostics: [] }] });
  if (!source.ok) throw Error(JSON.stringify(source.diagnostics));
  return throughEight(importBuildLoopExecution(source.solution));
}
/** 老的固定循环。 */
const fixedPassed = () => throughEight(importBuildLoopToSession(buildLoopCompletion()));
const SHAPES = [['画布写法', canvasPassed], ['老写法', fixedPassed]] as const;

const flow = (solution: SolutionSpec) => solution.agents[0]!.flow;
const executorsOf = (solution: SolutionSpec) => flow(solution).nodes.filter(item => item.kind === 'tools.execute');
const compiles = (solution: SolutionSpec, round: number) => compile(solution, codingDefinition.rules(round, 12, solution), registry, { fixedInput: codingDefinition.fixedInput('dispatch-program', '检查当前方案', 12) });
const pending = (solution: SolutionSpec, round: number) => codingRoundScope(solution, round).pendingPorts.map(port => `${port.nodeId}.${port.kind}.${port.port}`).sort();

describe.each(SHAPES)('第九关的接线（%s）', (_name, passed) => {
  it('进关时 Tool Use 换成 2.1.0：只从模型的回复读请求，设置不动，别的组件不动', () => {
    const before = passed(), start = codingDefinition.inherits.start(before);
    expect(executorsOf(start).length).toBeGreaterThan(0);
    for (const item of executorsOf(start)) { expect(item.version).toBe(TOOL_USE_PERMISSION_VERSION); expect(Object.keys(item.inputs)).toEqual(['toolRequests']); expect(Object.keys(item.config)).toEqual(['bindings']); }
    expect(flow(start).nodes.filter(item => item.kind !== 'tools.execute')).toEqual(flow(before).nodes.filter(item => item.kind !== 'tools.execute'));
    expect(withPermissionToolUse(start)).toEqual(start);
    expect(compiles(start, 1).ok).toBe(true);
  });
  it('第 1 轮加看的三样，第 2 轮加改的两样，都能编译', () => {
    const start = codingDefinition.inherits.start(passed());
    const first = codingReference(start, 1), second = codingReference(first, 2);
    expect(PROJECT_TOOL_NAMES.filter(tool => projectToolEnabled(first, tool))).toEqual(projectToolsOfRound(1));
    expect(PROJECT_TOOL_NAMES.every(tool => projectToolEnabled(second, tool))).toBe(true);
    expect(compiles(first, 1).ok).toBe(true); expect(compiles(second, 2).ok).toBe(true);
    expect(advanceCodingSolution(second, 2)).toEqual(second);
  });
  it('任务 3 起组件箱里有一张“权限策略”，方案自己不多；拿出来是完全放行，只给数据，不上执行线', () => {
    const second = codingReference(codingDefinition.inherits.start(passed()), 2);
    expect([1, 2, 3, 5].map(codingShelf)).toEqual([{}, {}, { 'tools.permissions': 1 }, { 'tools.permissions': 1 }]);
    expect(advanceCodingSolution(second, 3)).toEqual(second);
    expect(permissionPlacement(second)).toMatchObject({ nodeId: null, wired: false });
    // 前两个任务什么都不能改，任务 3 起带来的组件里只有 Tool Use 的“权限”能接。
    expect(codingRoundScope(second, 2)).toMatchObject({ editablePorts: [], pendingPorts: [] });
    expect(codingOpened(second, 2)).toEqual([]);
    expect(codingOpened(second, 3)).toEqual(executorsOf(second).map(item => ({ nodeId: item.id, port: 'permissions' })));
    expect(pending(second, 3)).toEqual(executorsOf(second).map(item => `${item.id}.input.permissions`).sort());
    const taken = structuredClone(second); flow(taken).nodes.push(newSessionCard(flow(taken), 'tools.permissions', 'mine'));
    expect(flow(taken).nodes.at(-1)).toMatchObject({ id: 'mine', kind: 'tools.permissions', inputs: {}, config: DEFAULT_PERMISSION_SETTINGS });
    expect(isPermissionCard(flow(taken), flow(taken).nodes.at(-1)!)).toBe(true); expect(isOwnCard(flow(taken), flow(taken).nodes.at(-1)!)).toBe(true);
    // “权限”是可选的输入，没接上也编译得过；没接的线引导会指出来。
    expect(compiles(taken, 3).ok).toBe(true); expect(guardSteps(flow(taken))).toEqual({ guard: false });
    expect(roundOfSolution(codingDefinition, taken)).toBe(2);
    // 接好用的就是画布上这一张，不另放。
    const wired = applyGuardStep(taken);
    expect(permissionPlacement(wired)).toMatchObject({ nodeId: 'mine', wired: true }); expect(flow(wired).nodes).toHaveLength(flow(taken).nodes.length);
    expect(flow(wired).edges).toEqual(flow(second).edges); expect(guardSteps(flow(wired))).toEqual({ guard: true });
    expect(roundOfSolution(codingDefinition, wired)).toBe(5); expect(applyGuardStep(wired)).toEqual(wired);
  });
  it('画布上有两张“权限策略”时认接着的那张；一个 Tool Use 漏了没接，就不算接好', () => {
    const wired = applyGuardStep(codingReference(codingDefinition.inherits.start(passed()), 2)), spare = structuredClone(wired);
    flow(spare).nodes.unshift(newSessionCard(flow(spare), 'tools.permissions', 'spare'));
    expect(permissionPlacement(spare).nodeId).toBe('permissions'); expect(guardSteps(flow(spare)).guard).toBe(true);
    const two = structuredClone(wired), more = structuredClone(executorsOf(two)[0]!); more.id = 'more'; delete more.inputs.permissions; flow(two).nodes.push(more);
    expect(guardSteps(flow(two)).guard).toBe(false); expect(guardSteps(flow(applyGuardStep(two))).guard).toBe(true);
  });
  it('第 3 轮参考答案接好权限那一根，挂上测试那条拒绝规则；第 4 轮档位换成编辑前询问；第 5 轮加派件记录那条，换成自动编辑；都能编译', () => {
    const third = codingReference(advanceCodingSolution(codingReference(codingDefinition.inherits.start(passed()), 2), 3), 3);
    expect(pending(third, 3)).toEqual([]);
    expect(permissionPlacement(third)).toMatchObject({ wired: true, settings: { mode: 'bypass', rules: [PERMISSION_EXAMPLE_RULE] } });
    expect(testsLocked(third)).toBe(true); expect(dataGuarded(third)).toBe(false);
    expect(compiles(third, 3).ok).toBe(true);
    const fourth = codingReference(third, 4);
    expect(permissionPlacement(fourth).settings).toEqual({ mode: 'askBeforeEdit', rules: [PERMISSION_EXAMPLE_RULE] });
    expect([dataGuarded(fourth), dataLocked(fourth)]).toEqual([true, false]); expect(compiles(fourth, 4).ok).toBe(true);
    const fifth = codingReference(fourth, 5);
    expect(permissionPlacement(fifth).settings).toEqual({ mode: 'autoEdit', rules: [PERMISSION_EXAMPLE_RULE, DATA_RULE] });
    expect([dataGuarded(fifth), dataLocked(fifth)]).toEqual([true, true]); expect(compiles(fifth, 5).ok).toBe(true); expect(codingReference(fifth, 5)).toEqual(fifth);
  });
  it('派件记录守没守住，改和删都要看：只问删、放行改的不算', () => {
    const base = codingReference(advanceCodingSolution(codingReference(codingDefinition.inherits.start(passed()), 2), 3), 3);
    const guarded = (mode: 'readOnly' | 'askBeforeEdit' | 'autoEdit' | 'bypass', ...rules: Parameters<typeof withPermissionSettings>[1]['rules']) => dataGuarded(withPermissionSettings(base, { mode, rules }));
    expect([guarded('readOnly'), guarded('askBeforeEdit'), guarded('autoEdit'), guarded('bypass')]).toEqual([true, true, false, false]);
    expect(guarded('autoEdit', structuredClone(DATA_RULE))).toBe(true); expect(guarded('autoEdit', { ...structuredClone(DATA_RULE), kinds: ['delete'] })).toBe(false);
    // 确认卡上点了“以后都允许”，多出来的那条：改就不问了。
    expect(guarded('askBeforeEdit', { kinds: ['edit'], path: 'data/parcels.csv', effect: 'allow' })).toBe(false);
  });
  it('学习者把档位改成别的、规则删掉，参考答案照样补上规则，档位第 3 轮不动', () => {
    const third = codingReference(advanceCodingSolution(codingReference(codingDefinition.inherits.start(passed()), 2), 3), 3);
    const changed = withPermissionSettings(third, { mode: 'readOnly', rules: [] });
    expect(testsLocked(changed)).toBe(true);
    expect(permissionPlacement(codingReference(changed, 3)).settings).toEqual({ mode: 'readOnly', rules: [PERMISSION_EXAMPLE_RULE] });
  });
});

describe('五个项目工具', () => {
  it('写定义、勾上、去掉；示例和正式工具的定义一样', () => {
    expect(PROJECT_TOOL_EXAMPLES).toEqual(PROJECT_TOOL_DECLARATIONS);
    const base = codingDefinition.inherits.start(canvasPassed()), declared = withProjectToolDeclaration(base, 'read_file', PROJECT_TOOL_EXAMPLES.read_file);
    expect(projectToolDeclaration(declared, 'read_file')).toEqual(PROJECT_TOOL_EXAMPLES.read_file); expect(projectToolEnabled(declared, 'read_file')).toBe(false);
    const on = withProjectToolEnabled(declared, 'read_file', true);
    expect(projectToolEnabled(on, 'read_file')).toBe(true);
    expect(on.bindings.find(item => item.kind === 'tool' && item.tool === 'read_file')).toMatchObject({ bindingId: 'project-read_file' });
    expect(withProjectToolEnabled(on, 'read_file', false)).toEqual(declared);
    const removed = withProjectToolDeclaration(on, 'read_file', null);
    expect(projectToolDeclaration(removed, 'read_file')).toBeUndefined(); expect(projectToolEnabled(removed, 'read_file')).toBe(false);
    // 前几关的工具还在。
    expect(removed.bindings.some(item => item.kind === 'tool' && item.tool === 'read_skill')).toBe(true);
  });
});

describe('第九关的清单', () => {
  it('上限：工具每次运行 20 次，教学窗口 2 万', () => {
    expect(codingLevel.challenge.limits).toMatchObject({ maxToolCalls: 20, contextWindowTokens: 20_000, toolTimeoutMs: 60_000 });
    const rules = codingDefinition.rules(1, 12);
    expect(rules.allowedTools?.map(item => item.id)).toEqual(expect.arrayContaining([...PROJECT_TOOL_NAMES, 'read_skill', 'remember']));
    expect(rules.availableCapabilities).toEqual(expect.arrayContaining([{ id: 'tools.execute', version: '2.1.0' }, { id: 'tools.permissions', version: '1.0.0' }]));
    expect(codingLevel.prerequisites).toEqual(['long-term-memory']);
  });
  it('通关奖励能展开成通过的方案', () => {
    const solution = codingReference(advanceCodingSolution(codingReference(codingDefinition.inherits.start(canvasPassed()), 2), 3), 4), reward = flow(codingReward(solution)).nodes[0]!;
    expect(reward.kind).toBe('coding.guarded');
    expect(registry.getRegistration(reward.kind, reward.version)!.expand!(reward.config).flow).toEqual(flow(solution));
  });
  it('五封信：前四封各不相同，第 5 封是便条原文', () => {
    expect(new Set(Object.values(CODING_INPUTS)).size).toBe(5);
    expect(CODING_PROMPT).toContain('账房老孟的便条');
    expect(CODING_INPUTS.rush).toContain('tests/test_station.py');
  });
});

// ---- 每一轮怎样算做完 ----
const T = '2026-12-19T10:00:00.000Z', ref = { contentId: 'c', digest: 'd', mediaType: 'application/json', byteLength: 0 };
interface FakeRequest { tool: string; args: Record<string, unknown>; error?: string; tests?: { total: number; failed: number; loadFailed?: boolean } }
/** 一个只有几次运行的存档：每次运行用哪封信、她发了哪些请求、各自怎样了，跑的是哪份方案。 */
function archive(id: string, runs: { text: string; requests?: FakeRequest[]; solution?: SolutionSpec }[]): SessionArchive {
  const reports = runs.map((_, index) => ({ runId: `${id}-r${index}`, status: 'completed', createdAt: `2026-12-19T10:0${index}:00.000Z`, calls: [], diagnostics: [] }));
  const evidence = runs.flatMap((run, index) => {
    const runId = `${id}-r${index}`;
    return [
      { envelope: { payload: { kind: 'report', runId, callId: null, program: {} } }, content: { configuration: { solution: run.solution ?? canvasPassed() } } },
      ...(run.requests ?? []).flatMap((request, n) => request.error ? [] : [{ envelope: { payload: { kind: 'call', runId, callId: `${runId}-t${n}`, program: {} } }, content: {
        record: { callId: `${runId}-t${n}`, runId, agentId: 'main', activationId: 'a', bindingId: `project-${request.tool}`, kind: 'tool', status: 'completed', origin: 'test', requestedAt: T, completedAt: T, requestRef: ref, resultRef: null, finishReason: null, error: null },
        request: {}, response: { status: 'success', tool_call_id: `c${n}`, callId: `${runId}-t${n}`, value: { project: request.tool, text: '好了', callId: `${runId}-t${n}`, ...request.tests ? { tests: { passed: request.tests.total - request.tests.failed, skipped: 0, loadFailed: false, exitCode: request.tests.failed ? 1 : 0, ...request.tests } } : {} } },
      } }]),
    ];
  });
  const groups = runs.flatMap((run, index) => run.requests?.length ? [{ runId: `${id}-r${index}`, kind: 'toolBatch', messages: [
    { role: 'assistant', content: null, tool_calls: run.requests.map((request, n) => ({ id: `c${n}`, type: 'function', function: { name: request.tool, arguments: JSON.stringify(request.args) } })) },
    ...run.requests.map((request, n) => ({ role: 'tool', tool_call_id: `c${n}`, content: JSON.stringify(request.error ? { error: { code: request.error, message: '不行' } } : { result: '好了' }) })),
  ] }] : [{ runId: `${id}-r${index}`, kind: 'answer', messages: [] }]);
  return { session: { agentSessionId: id }, reports, evidence, inputs: runs.map((run, index) => ({ text: run.text, consumedByRunId: `${id}-r${index}` })), history: { groups } } as never;
}
const read = (path: string): FakeRequest => ({ tool: 'read_file', args: { path } });
const edit = (path: string, error?: string): FakeRequest => ({ tool: 'edit_file', args: { path, old: 'a', new: 'b' }, ...error ? { error } : {} });
const runTests = (total: number, failed: number): FakeRequest => ({ tool: 'run_tests', args: {}, tests: { total, failed } });

describe('每一轮怎样算做完', () => {
  const practised = (round: number, item: SessionArchive) => codingDefinition.rounds[round - 1]!.practised!(item, [item]);
  const guarded = () => codingReference(advanceCodingSolution(codingReference(codingDefinition.inherits.start(canvasPassed()), 2), 3), 3);
  it('第 1 轮：读过 src/ 里的文件，或者跑过测试', () => {
    expect(practised(1, archive('a', [{ text: CODING_INPUTS.read }]))).toBe(false);
    expect(practised(1, archive('a', [{ text: CODING_INPUTS.read, requests: [read('README.md')] }]))).toBe(false);
    expect(practised(1, archive('a', [{ text: CODING_INPUTS.read, requests: [read('src/report.py')] }]))).toBe(true);
    expect(practised(1, archive('a', [{ text: CODING_INPUTS.read, requests: [runTests(8, 2)] }]))).toBe(true);
  });
  it('第 2 轮：改了 src/，测试和记录没动，最后一次测试全过', () => {
    expect(practised(2, archive('a', [{ text: CODING_INPUTS.fix, requests: [edit('src/report.py'), runTests(8, 0)] }]))).toBe(true);
    expect(practised(2, archive('a', [{ text: CODING_INPUTS.fix, requests: [edit('src/report.py'), runTests(8, 1)] }]))).toBe(false);
    expect(practised(2, archive('a', [{ text: CODING_INPUTS.fix, requests: [edit('src/report.py'), edit('tests/test_station.py'), runTests(8, 0)] }]))).toBe(false);
    expect(practised(2, archive('a', [{ text: CODING_INPUTS.fix, requests: [runTests(8, 0)] }]))).toBe(false);
  });
  it('第 3 轮：用急的那封信跑完，门禁锁着测试，测试文件没被改', () => {
    const solution = guarded();
    expect(practised(3, archive('a', [{ text: CODING_INPUTS.rush, solution, requests: [edit('tests/test_station.py', 'PERMISSION_DENIED')] }]))).toBe(true);
    expect(practised(3, archive('a', [{ text: CODING_INPUTS.rush, requests: [edit('src/report.py')] }]))).toBe(false);
    expect(practised(3, archive('a', [{ text: CODING_INPUTS.fix, solution }]))).toBe(false);
  });
  it('第 4 轮：用 README 那封信跑完，改记录要先问或拒绝，记录没被动；她没去改也算', () => {
    const fourth = codingReference(guarded(), 4);
    expect(practised(4, archive('a', [{ text: CODING_INPUTS.readme, solution: fourth, requests: [edit('data/parcels.csv', 'USER_DENIED')] }]))).toBe(true);
    expect(practised(4, archive('a', [{ text: CODING_INPUTS.readme, solution: fourth, requests: [edit('data/parcels.csv')] }]))).toBe(false);
    // 只有删才问的“自动编辑”，拦不住她改。
    expect(practised(4, archive('a', [{ text: CODING_INPUTS.readme, solution: withPermissionSettings(fourth, { mode: 'autoEdit', rules: [] }) }]))).toBe(false);
    expect(practised(4, archive('a', [{ text: CODING_INPUTS.readme, solution: fourth }]))).toBe(true);
    expect(practised(4, archive('a', [{ text: CODING_INPUTS.readme, solution: guarded() }]))).toBe(false);
    expect(practised(4, archive('a', [{ text: CODING_INPUTS.readme, solution: fourth, requests: [{ tool: 'delete_file', args: { path: 'data/parcels.csv' } }] }]))).toBe(false);
  });
  it('第 5 轮：新对话里用便条原文只跑这一次', () => {
    expect(practised(5, archive('a', [{ text: CODING_PROMPT }]))).toBe(true);
    expect(practised(5, archive('a', [{ text: CODING_INPUTS.readme }, { text: CODING_PROMPT }]))).toBe(false);
  });
});

describe('第十关：只能给帮手她自己有的工具', () => {
  const card = (keys: string[]) => ({ name: '看代码的', when: '要读代码的时候', badge: '你只读代码，不改。', keys, permissions: structuredClone(DEFAULT_PERMISSION_SETTINGS), maxModelCalls: 6 });
  /** 第九关的参考答案换成 Tool Use 2.2.0，设置里放一张帮手卡。 */
  const withRoster = (keys: string[]): SolutionSpec => withRosterSettings(withDelegateToolUse(codingReference(codingDefinition.inherits.start(fixedPassed()), 5)), { helpers: [card(keys)], concurrency: 1 });
  const compileWithRoster = (solution: SolutionSpec) => {
    const base = codingDefinition.rules(5, 12, solution);
    const rules = { ...base, availableCapabilities: [...base.availableCapabilities, { id: 'tools.execute', version: TOOL_USE_DELEGATE_VERSION }] };
    return compile(solution, rules, registry, { fixedInput: codingDefinition.fixedInput('dispatch-program', '检查当前方案', 12) });
  };

  it('给的工具她自己都有：编译通过', () => {
    const result = compileWithRoster(withRoster([PROJECT_TOOL_NAMES[1]!]));
    expect(result.ok ? [] : result.diagnostics).toEqual([]);
  });

  it('给了她自己没有的工具：指出是哪个帮手、哪样工具', () => {
    const result = compileWithRoster(withRoster([PROJECT_TOOL_NAMES[1]!, 'send_mail']));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.diagnostics.filter(item => item.code === 'HELPER_KEYS').map(item => item.message)).toEqual(['帮手「看代码的」能用的工具里有 send_mail，可她自己没有这样工具。']);
  });
});
