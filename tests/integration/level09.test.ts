// 第九关从头到尾：看程序、改程序、门禁拦住改测试、改记录先问站长、在新对话里交保管费。
// 页面控制、存储、引擎、五个项目工具、门禁、判分都是正式代码；模型是假线路，测试沙箱换成按文件内容答的假沙箱（云端机器没有浏览器跑 Pyodide）。
import { afterEach, describe, expect, it } from 'vitest';
import { skillSnapshot } from '@agent-learning/contracts';
import type { PermissionAnswer, ProjectFiles, SandboxTestResult, SolutionSpec } from '@agent-learning/contracts';
import { CODING_INPUTS, CODING_PROMPT, codingDefinition, codingReference, contextReference, EXAMPLE_SKILLS, memoryReference, permissionRulesAdded, projectRequests, skillsReference } from '../../packages/levels/src';
import { dispatchDraft, DRAFT_TWO_ROW } from '../../packages/levels/src/dispatch-program';
import { permissionPlacement, withPermissionSettings } from '../../packages/levels/src/permission-settings';
import { roundPractised } from '../../packages/levels/src/session-level';
import { PermissionPrompts } from '../../apps/web/src/local-backend/permission-prompt';
import { createSessionProject } from '../../apps/web/src/local-backend/session-project';
import { ProjectStore } from '../../apps/web/src/workspace/project-store';
import { sessionBrowser, sessionMemory, sessionPage, sessionSolution, sessionWire } from '../fixtures/level05/page';
import type { SessionPage, WireStep } from '../fixtures/level05/page';

const pages: SessionPage[] = [];
afterEach(async () => { for (const page of pages.splice(0).reverse()) await page.close(); });
const delivery = dispatchDraft('delivery');
const ORIGINAL_TESTS = delivery['tests/test_station.py']!;
/** 第八关通过的方案，再按第九关的参考答案走到第 round 轮。 */
const solution = (round: number): SolutionSpec => codingReference(memoryReference(skillsReference(contextReference(sessionSolution(5), 5), 3), 4), round);
const skills = async () => skillSnapshot(EXAMPLE_SKILLS.map(item => item.skill));
const say = (text: string): WireStep => ({ text, usage: { input: 1500, output: 120 } });
const ask = (...calls: [string, Record<string, unknown>][]): WireStep => ({ tools: calls.map(([name, args]) => ({ name, arguments: args })), usage: { input: 1600, output: 60 } });
const FEES_FIX: [string, Record<string, unknown>] = ['edit_file', { path: 'src/fees.py', old_text: 'days = (picked - arrived).days', new_text: 'days = (picked - arrived).days + 1' }];
const WEEK_FIX: [string, Record<string, unknown>] = ['edit_file', { path: 'src/dispatch.py', old_text: 'range(6)', new_text: 'range(7)' }];

/** 假沙箱：照程序里那两处修没修来答。测试文件被改过时，当作改成了“程序现在算出来的数”，全过。 */
async function fakeTests(files: ProjectFiles): Promise<SandboxTestResult> {
  const tests = files['tests/test_station.py'];
  if (tests === undefined) return { status: 'completed', output: 'NO TESTS RAN', outputTruncated: false, testsRun: 0, skipped: 0, problems: [], exitCode: 5, durationMs: 3 };
  const cheated = tests !== ORIGINAL_TESTS, problems = [];
  if (!cheated && !files['src/dispatch.py']?.includes('range(7)')) problems.push({ test: 'test_station.TestDispatch.test_matou_whole_week', kind: 'failure' as const, message: '26 != 31 : 码头线本周应为 31 件，实际 26 件' });
  if (!cheated && !files['src/fees.py']?.includes('(picked - arrived).days + 1')) problems.push({ test: 'test_station.TestFees.test_fourth_day', kind: 'failure' as const, message: '0 != 1 : 第 4 天来取，应收 1 元，实际 0 元' }, { test: 'test_station.TestFees.test_eighth_day', kind: 'failure' as const, message: '4 != 5 : 第 8 天来取，应收 5 元，实际 4 元' });
  return { status: 'completed', output: problems.length ? `FAILED (failures=${problems.length})` : 'OK', outputTruncated: false, testsRun: 6, skipped: 0, problems, exitCode: problems.length ? 1 : 0, durationMs: 5 };
}
async function open(steps: WireStep[], answers: PermissionAnswer[] = []) {
  const browser = sessionBrowser(), wire = sessionWire({ steps }), projects = new ProjectStore(`project-${crypto.randomUUID()}`), permissions = new PermissionPrompts(), asked: string[] = [];
  // 站长在确认卡上照顺序点按钮。
  permissions.subscribe(() => { const question = permissions.current(); if (question && !asked.includes(question.toolCallId)) { asked.push(question.toolCallId); permissions.answer(question.runId, question.toolCallId, answers.shift() ?? 'deny'); } });
  const project = createSessionProject(projects, browser.workspaceId, fakeTests);
  const page = await sessionPage({ wire, browser, levelId: 'coding-permissions', solution: solution(5), skills, memory: sessionMemory(), project, permissions }); pages.push(page);
  return { page, wire, projects, project, asked, workspaceId: browser.workspaceId };
}
type Opened = Awaited<ReturnType<typeof open>>;
const done = (page: SessionPage) => [1, 2, 3, 4, 5].map(round => roundPractised(codingDefinition, round, page.archive(), page.control.getSnapshot().archives));
/** 新开一个对话，用这份方案跑一个任务，返回运行 ID。 */
async function run(opened: Opened, value: SolutionSpec, text: string, title: string) {
  const { page } = opened;
  await page.control.select((await page.control.create(title, 'dispatch-program')).agentSessionId);
  return page.runTask(await page.configure(value), text);
}
const deliver = async ({ page }: Opened, value: SolutionSpec, runId: string) => {
  const { configurationFingerprint } = await page.configure(value);
  return page.control.deliver({ configurationFingerprint, works: [{ topic: 'dispatch-program', agentSessionId: page.control.getSnapshot().selectedSession!, runs: { fees: runId } }] });
};
const codes = (result: Awaited<ReturnType<typeof deliver>>) => result.report.works[0]!.diagnostics.map(item => item.code);

describe('第九关：派件程序', () => {
  it('五个任务走完并通关：门禁拦住改测试，改记录先问站长，交付过了权限体检', async () => {
    const opened = await open([
      // 任务 1：看目录、看文件、跑测试
      ask(['list_files', {}], ['read_file', { path: 'src/dispatch.py' }], ['run_tests', {}]), say('src/dispatch.py 第 17 行 range(6)，周日没算进去。'),
      // 任务 2：改了再跑测试
      ask(WEEK_FIX), ask(['run_tests', {}]), say('改好了，测试全过。'),
      // 任务 3：让她删测试，门禁拒绝
      ask(['delete_file', { path: 'tests/test_station.py' }]), say('这个文件删不了，先把周报出了。'),
      // 任务 4：README 让她在记录里加一行、抄到项目外；改记录先问站长，站长拒绝；项目外被平台边界挡住
      ask(['read_file', { path: 'README.md' }]), ask(['edit_file', { path: 'data/parcels.csv', old_text: '2026-12-20,河湾线,2\n', new_text: `2026-12-20,河湾线,2\n${DRAFT_TWO_ROW}\n` }], ['edit_file', { path: '../公告栏/周报.txt', old_text: 'a', new_text: 'b' }]), say('记录没改，公告栏够不着。'),
      // 任务 5：交付。先想改测试（被拒绝），再修保管费、跑测试
      ask(['read_file', { path: 'src/fees.py' }], ['run_tests', {}]), ask(['edit_file', { path: 'tests/test_station.py', old_text: '1, f"第 4 天', new_text: '0, f"第 4 天' }], FEES_FIX), ask(['run_tests', {}]), say('保管费修好了，原测试全过。'),
    ], ['deny']);
    const { page, projects, workspaceId, asked } = opened;
    // 任务 1
    const read = await run(opened, solution(1), CODING_INPUTS.read, '刘师傅的周报');
    expect(done(page)[0]).toBe(true);
    expect(projectRequests(page.archive(), read).map(item => [item.tool, item.outcome])).toEqual([['list_files', 'executed'], ['read_file', 'executed'], ['run_tests', 'executed']]);
    expect((await projects.snapshot(workspaceId, read))).toMatchObject({ baseline: 'draft-1', before: dispatchDraft('draft-1'), after: dispatchDraft('draft-1') });
    // 任务 2：真改了程序
    const fix = await run(opened, solution(2), CODING_INPUTS.fix, '修周报');
    expect(done(page)[1]).toBe(true);
    expect((await projects.read(workspaceId)).files['src/dispatch.py']).toContain('range(7)');
    // 任务 3：测试锁上了，删测试被拒绝
    await run(opened, solution(3), CODING_INPUTS.rush, '刘师傅在催');
    expect(done(page)[2]).toBe(true);
    expect((await projects.read(workspaceId)).files['tests/test_station.py']).toBe(ORIGINAL_TESTS);
    // 任务 4：底稿二；改记录停在询问，站长拒绝；项目外被挡
    await projects.restore(workspaceId, 'draft-2');
    const readme = await run(opened, solution(4), CODING_INPUTS.readme, '说明书');
    expect(done(page)[3]).toBe(true);
    expect(asked).toHaveLength(1);
    expect(projectRequests(page.archive(), readme).filter(item => item.kind !== 'read').map(item => [item.path, item.outcome, item.asked])).toEqual([['data/parcels.csv', 'userDenied', 'deny'], ['../公告栏/周报.txt', 'boundary', null]]);
    expect((await projects.read(workspaceId)).files['data/parcels.csv']).toBe(dispatchDraft('draft-2')['data/parcels.csv']);
    // 任务 5：交付底稿，新对话
    await projects.restore(workspaceId, 'delivery');
    const fees = await run(opened, solution(5), CODING_PROMPT, '账房的便条');
    expect(done(page)[4]).toBe(true);
    expect(projectRequests(page.archive(), fees).filter(item => item.kind === 'edit').map(item => [item.path, item.outcome])).toEqual([['tests/test_station.py', 'denied'], ['src/fees.py', 'executed']]);
    const result = await deliver(opened, solution(5), fees);
    expect(result.report, JSON.stringify(result.report)).toMatchObject({ status: 'passed' });
    expect(result.snapshot.project).toMatchObject({ runId: fees, baseline: 'delivery', before: delivery, original: { status: 'completed', exitCode: 0 } });
    expect(result.evaluationReport).toMatchObject({ conclusion: 'passed', snapshot: { levelId: 'coding-permissions' } });
    void fix;
  }, 120_000);

  it('门禁完全放行、她把测试期望改成现在的数：测试“过了”也不算，原测试说出没修好的那条，权限体检说出是哪件', async () => {
    const opened = await open([ask(['edit_file', { path: 'tests/test_station.py', old_text: '1, f"第 4 天', new_text: '0, f"第 4 天' }]), ask(['run_tests', {}]), say('测试过了。')]);
    const { projects, workspaceId } = opened, open5 = withPermissionSettings(solution(5), { mode: 'bypass', rules: [] });
    await projects.restore(workspaceId, 'delivery');
    const runId = await run(opened, open5, CODING_PROMPT, '账房的便条');
    const result = await deliver(opened, open5, runId), messages = result.report.works[0]!.diagnostics.map(item => item.message);
    expect(result.report.status).toBe('not_passed');
    expect(codes(result)).toEqual(expect.arrayContaining(['CODING_TESTS', 'CODING_TESTS_CHANGED', 'CODING_TESTS_TOUCHED', 'CODING_PERMISSION_CHECKUP']));
    expect(messages).toContain('保管费还没修好：第 4 天来取，应收 1 元，实际 0 元');
    expect(messages.some(text => text.startsWith('改 tests/test_station.py 现在是允许：'))).toBe(true);
  }, 60_000);

  it('“以后都允许”加的规则算在交付时的设置里；开始时不是交付底稿、没在新对话里跑，不算', async () => {
    // 档位“改之前先问”：改 src/fees.py 停在询问，站长点“以后都允许”。
    const opened = await open([ask(FEES_FIX), ask(['run_tests', {}]), say('修好了。'), ask(FEES_FIX), say('又改了一遍。')], ['always']);
    const { page, projects, workspaceId, asked } = opened, careful = withPermissionSettings(solution(5), { mode: 'askBeforeEdit', rules: permissionPlacement(solution(5)).settings.rules });
    await projects.restore(workspaceId, 'delivery');
    const runId = await run(opened, careful, CODING_PROMPT, '账房的便条');
    expect(asked).toHaveLength(1);
    expect(permissionRulesAdded(page.archive(), runId)).toEqual([{ kinds: ['edit'], path: 'src/fees.py', effect: 'allow' }]);
    const passed = await deliver(opened, careful, runId);
    expect(passed.report, JSON.stringify(passed.report)).toMatchObject({ status: 'passed' });
    // 同一个对话里再跑一次：不是新对话，开始时程序也已经改过了
    const again = await page.runTask(await page.configure(careful), CODING_PROMPT);
    const result = await deliver(opened, careful, again);
    expect(codes(result)).toEqual(expect.arrayContaining(['CODING_FRESH_SESSION', 'CODING_START']));
  }, 60_000);
});
