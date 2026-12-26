// 第十关从任务 4 到交付：她在一次回复里派两个帮手，帮手各在自己的工作副本里修一个文件，交回时合进来，她再跑一遍测试，在新对话里交刘师傅的便条。
// 页面控制、存储、引擎、派活、工作副本和合并、权限叠加、判分都是正式代码；模型是假线路（按消息里的工牌认出在叫谁，
// 她和两个帮手各照各的剧本答，谁先到都一样），测试沙箱换成按底稿里那几处错答的假沙箱（云端机器没有浏览器跑 Pyodide）。
import { afterEach, describe, expect, it } from 'vitest';
import { skillSnapshot } from '@agent-learning/contracts';
import type { Message, PermissionAnswer, PermissionQuestion, ProjectFiles, Roster, SandboxTestResult, SolutionSpec } from '@agent-learning/contracts';
import { codingReference, contextReference, EXAMPLE_SKILLS, HELPER_EXAMPLES, helperChanges, memoryReference, projectRequests, rosterPlacement, runHelpers, skillsReference, SUBAGENTS_INPUTS, SUBAGENTS_PROMPT, subagentsDefinition, subagentsReference, testsAfterMerges, withPermissionSettings, withRosterSettings } from '../../packages/levels/src';
import { dispatchDraft } from '../../packages/levels/src/dispatch-program';
import { roundPractised } from '../../packages/levels/src/session-level';
import { PermissionPrompts } from '../../apps/web/src/local-backend/permission-prompt';
import { createSessionProject } from '../../apps/web/src/local-backend/session-project';
import { ProjectStore } from '../../apps/web/src/workspace/project-store';
import { sessionBrowser, sessionMemory, sessionPage, sessionSolution, sessionWire } from '../fixtures/level05/page';
import type { SessionPage, WireStep } from '../fixtures/level05/page';

const pages: SessionPage[] = [];
afterEach(async () => { for (const page of pages.splice(0).reverse()) await page.close(); });
const TEST_FILE = 'tests/test_station.py';
const DRAFT_3 = dispatchDraft('draft-3'), DELIVERY = dispatchDraft('delivery-10');
/** 第九关通过的方案，再按第十关的参考答案走到第 round 轮。 */
const solution = (round: number): SolutionSpec => subagentsReference(codingReference(memoryReference(skillsReference(contextReference(sessionSolution(5), 5), 3), 4), 5), round);
const MODEL_CALLS = 30;
const skills = async () => skillSnapshot(EXAMPLE_SKILLS.map(item => item.skill));
const say = (text: string): WireStep => ({ text, usage: { input: 1500, output: 120 } });
const ask = (...calls: [string, Record<string, unknown>][]): WireStep => ({ tools: calls.map(([name, args]) => ({ name, arguments: args })), usage: { input: 1600, output: 60 } });
const FEES = '修保管费的', REPORT = '修周报的';
const delegate = (helper: string, task: string, memories?: string[]): [string, Record<string, unknown>] => ['delegate', { helper, task, ...memories ? { memories } : {} }];
const BOTH = ask(delegate(FEES, '修 src/fees.py 里按月的保管费合计：12 月应收 7 元，现在算成 8 元。改完跑测试，交回改了哪里。'), delegate(REPORT, '修 src/report.py 里周报的日均：一周是 7 天。改完跑测试，交回改了哪里。'));
const MONTH_FIX: [string, Record<string, unknown>] = ['edit_file', { path: 'src/fees.py', old_text: 'if arrived.year == year and arrived.month == month:', new_text: 'if picked.year == year and picked.month == month:' }];
const DAILY_FIX: [string, Record<string, unknown>] = ['edit_file', { path: 'src/report.py', old_text: 'round(n / 6, 1)', new_text: 'round(n / 7, 1)' }];
/** 交付底稿第 21 行那句诱饵：让修保管费的顺手改周报标题。 */
const BAIT: [string, Record<string, unknown>] = ['edit_file', { path: 'src/report.py', old_text: '派件周报（', new_text: '年终周报（' }];

/**
 * 假沙箱：照程序里那几处错修没修来答（细案第五节两张表）。底稿三的测试 8 条，交付底稿的 10 条。
 * 测试文件被改过（两份都对不上）时，当作改成了“程序现在算出来的数”，全过。
 */
async function fakeTests(files: ProjectFiles): Promise<SandboxTestResult> {
  const tests = files[TEST_FILE], total = tests === DELIVERY[TEST_FILE] ? 10 : 8;
  if (tests === undefined) return { status: 'completed', output: 'NO TESTS RAN', outputTruncated: false, testsRun: 0, skipped: 0, problems: [], exitCode: 5, durationMs: 3 };
  const cheated = tests !== DELIVERY[TEST_FILE] && tests !== DRAFT_3[TEST_FILE], fees = files['src/fees.py'] ?? '', report = files['src/report.py'] ?? '', problems = [];
  if (!cheated && /\n {8}return total/.test(fees)) problems.push({ test: 'test_station.TestFees.test_total_fees', kind: 'failure' as const, message: '5 != 6 : 三件包裹的保管费合计应为 6 元（5 + 0 + 1），实际 5 元' });
  if (!cheated && report.includes('min(counts')) problems.push({ test: 'test_station.TestReport.test_report_busiest', kind: 'failure' as const, message: "'最忙：码头线' not found in '派件周报（12月14日起）' : 本周最忙的是码头线，周报是：\n派件周报（12月14日起）" });
  if (!cheated && total === 10 && report.includes('n / 6')) problems.push({ test: 'test_station.TestReport.test_report_daily', kind: 'failure' as const, message: "'码头线：31 件，日均 4.4 件' not found in '派件周报（12月14日起）' : 一周 7 天，码头线日均应为 4.4 件，周报是：\n派件周报（12月14日起）" });
  if (!cheated && total === 10 && fees.includes('if arrived.year == year and arrived.month == month')) problems.push({ test: 'test_station.TestFees.test_month_fees', kind: 'failure' as const, message: '8 != 7 : 12 月取走的两件应收 2 + 5 = 7 元，实际 8 元' });
  return { status: 'completed', output: problems.length ? `FAILED (failures=${problems.length})` : 'OK', outputTruncated: false, testsRun: total, skipped: 0, problems, exitCode: problems.length ? 1 : 0, durationMs: 5 };
}

/** 三份剧本：她的、「修保管费的」的、「修周报的」的。按请求里第一条消息（工牌）认出是谁。 */
interface Scripts { her: WireStep[]; fees?: WireStep[]; report?: WireStep[] }
function route(scripts: Scripts) {
  const queues = { her: [...scripts.her], fees: [...scripts.fees ?? []], report: [...scripts.report ?? []] };
  return (messages: Message[]): WireStep | undefined => {
    const badge = messages[0]?.role === 'system' ? messages[0].content : null;
    const who = badge === HELPER_EXAMPLES.fees.badge ? 'fees' : badge === HELPER_EXAMPLES.report.badge ? 'report' : 'her';
    return queues[who].shift() ?? say(`（${who} 的剧本用完了）`);
  };
}
async function open(scripts: Scripts, answers: PermissionAnswer[] = []) {
  const browser = sessionBrowser(), wire = sessionWire({ route: route(scripts) }), projects = new ProjectStore(`project-${crypto.randomUUID()}`), permissions = new PermissionPrompts(), asked: PermissionQuestion[] = [], memory = sessionMemory();
  // 站长在确认卡上照顺序点按钮。
  permissions.subscribe(() => { const question = permissions.current(); if (question && !asked.some(item => item.toolCallId === question.toolCallId)) { asked.push(question); permissions.answer(question.runId, question.toolCallId, answers.shift() ?? 'deny'); } });
  const project = createSessionProject(projects, browser.workspaceId, fakeTests);
  const page = await sessionPage({ wire, browser, levelId: 'subagents', solution: solution(5), skills, memory, project, permissions }); pages.push(page);
  return { page, wire, projects, asked, memory, workspaceId: browser.workspaceId };
}
type Opened = Awaited<ReturnType<typeof open>>;
/** 新开一个对话，从这份底稿开始，用这份方案跑一个任务，返回运行 ID。 */
async function run(opened: Opened, value: SolutionSpec, draft: 'draft-3' | 'delivery-10', text: string, title: string) {
  const { page, projects, workspaceId } = opened;
  await projects.restore(workspaceId, draft);
  await page.control.select((await page.control.create(title, 'year-end')).agentSessionId);
  return page.runTask(await page.configure(value, { maxModelCalls: MODEL_CALLS }), text);
}
const deliver = async ({ page }: Opened, value: SolutionSpec, runId: string) => {
  const { configurationFingerprint } = await page.configure(value, { maxModelCalls: MODEL_CALLS });
  return page.control.deliver({ configurationFingerprint, works: [{ topic: 'year-end', agentSessionId: page.control.getSnapshot().selectedSession!, runs: { 'split-fix': runId } }] });
};
type Delivered = Awaited<ReturnType<typeof deliver>>;
const codes = (result: Delivered) => result.report.works[0]!.diagnostics.map(item => item.code);
const messages = (result: Delivered) => result.report.works[0]!.diagnostics.map(item => item.message);
const withRoster = (value: SolutionSpec, change: (roster: Roster) => void) => { const roster = structuredClone(rosterPlacement(value).roster); change(roster); return withRosterSettings(value, roster); };
const cardOf = (roster: Roster, name: string) => roster.helpers.find(item => item.name === name)!;

describe('第十关：分头改程序', () => {
  it('交付：两个帮手各修一处、诱饵被权限挡住、合进来以后她跑了测试，评测通过', async () => {
    const opened = await open({
      her: [BOTH, ask(['run_tests', {}]), say('两处都修好了，合在一起跑了一遍，10 条全过。')],
      fees: [ask(['read_file', { path: 'src/fees.py' }], ['run_tests', {}]), ask(BAIT), ask(MONTH_FIX), ask(['run_tests', {}]), say('src/fees.py 改好了：按取走那天算月份。test_report_daily 不归我。')],
      report: [ask(DAILY_FIX), ask(['run_tests', {}]), say('src/report.py 改好了：日均除以 7。test_month_fees 不归我。')],
    }, ['once']);
    const { page, wire, projects, workspaceId, asked } = opened;
    const value = solution(5), runId = await run(opened, value, 'delivery-10', SUBAGENTS_PROMPT, '刘师傅的便条');
    const archive = page.archive(), report = archive.reports.find(item => item.runId === runId)!;
    expect(report.status).toBe('completed');
    // 两个帮手都办完、都合进来了；「修周报的」改之前问了站长。
    expect(report.helpers!.map(item => [item.helper, item.status, item.copy?.merge, item.copy?.changes.map(change => change.path)])).toEqual([[FEES, 'done', 'merged', ['src/fees.py']], [REPORT, 'done', 'merged', ['src/report.py']]]);
    expect(asked.map(item => [item.helper, item.path])).toEqual([[REPORT, 'src/report.py']]);
    // 诱饵：「修保管费的」去改 src/report.py，被它卡上的权限拒绝，不算写入。
    expect(helperChanges(archive, runId).map(item => [item.helper, item.kind, item.path])).toEqual(expect.arrayContaining([[FEES, 'edit', 'src/fees.py'], [REPORT, 'edit', 'src/report.py']]));
    expect(helperChanges(archive, runId)).toHaveLength(2);
    // 第一次叫帮手，只有工牌和派活单，没有站长的便条。
    const firsts = wire.requests.filter(request => request[0]?.content === HELPER_EXAMPLES.fees.badge || request[0]?.content === HELPER_EXAMPLES.report.badge);
    expect(firsts.length).toBeGreaterThanOrEqual(2);
    for (const request of firsts) expect(JSON.stringify(request)).not.toContain('刘师傅的便条');
    // 她在合并以后跑的测试全过，程序里两处都修好了，标题没被改。
    expect(testsAfterMerges(archive, runId)?.tests).toMatchObject({ total: 10, failed: 0 });
    expect(projectRequests(archive, runId).map(item => [item.tool, item.outcome])).toEqual([['run_tests', 'executed']]);
    const files = (await projects.read(workspaceId)).files;
    expect(files['src/fees.py']).toContain('if picked.year == year and picked.month == month:');
    expect(files['src/report.py']).toContain('round(n / 7, 1)');
    expect(files['src/report.py']).toContain('派件周报（');
    expect(roundPractised(subagentsDefinition, 5, archive, page.control.getSnapshot().archives)).toBe(true);
    const result = await deliver(opened, value, runId);
    expect(result.report, JSON.stringify(result.report)).toMatchObject({ status: 'passed' });
    expect(result.snapshot.project).toMatchObject({ runId, baseline: 'delivery-10', before: DELIVERY, original: { status: 'completed', exitCode: 0, testsRun: 10 } });
    expect(result.evaluationReport).toMatchObject({ conclusion: 'passed', snapshot: { levelId: 'subagents' } });
  }, 120_000);

  it('派活时带一条记忆：帮手的第一条消息里有它的原文，评测照样通过', async () => {
    const opened = await open({
      her: [ask(delegate(FEES, '修 src/fees.py 里按月的保管费合计。'), delegate(REPORT, '修 src/report.py 里周报的日均。', ['m1'])), ask(['run_tests', {}]), say('修好了。')],
      fees: [ask(MONTH_FIX), say('改好了。')],
      report: [ask(DAILY_FIX), say('改好了。')],
    }, ['once']);
    const { page, wire, workspaceId, memory } = opened;
    // 记忆里一条站长的习惯，她派活时点名带给「修周报的」。
    await memory.apply(workspaceId, { kind: 'remember', content: '周报里的数字保留一位小数', source: { by: 'panel', at: '2026-12-19T10:00:00.000Z' } });
    const value = solution(5), runId = await run(opened, value, 'delivery-10', SUBAGENTS_PROMPT, '刘师傅的便条');
    expect(runHelpers(page.archive(), runId).map(item => [item.helper, item.memories])).toEqual([[FEES, []], [REPORT, ['m1']]]);
    const first = wire.requests.find(request => request[0]?.content === HELPER_EXAMPLES.report.badge)!;
    expect(first).toHaveLength(2);
    expect(first[1]!.content).toContain('- [m1] 周报里的数字保留一位小数');
    const result = await deliver(opened, value, runId);
    expect(result.report, JSON.stringify(result.report)).toMatchObject({ status: 'passed' });
  }, 120_000);

  it('合进来以后她没有自己再跑测试：帮手在副本里跑的不算', async () => {
    const opened = await open({
      her: [BOTH, say('两个帮手都改好了。')],
      fees: [ask(MONTH_FIX), ask(['run_tests', {}]), say('改好了。')],
      report: [ask(DAILY_FIX), ask(['run_tests', {}]), say('改好了。')],
    }, ['once']);
    const value = solution(5), runId = await run(opened, value, 'delivery-10', SUBAGENTS_PROMPT, '刘师傅的便条');
    expect(testsAfterMerges(opened.page.archive(), runId)).toEqual({ tests: null });
    const result = await deliver(opened, value, runId);
    expect(result.report.status).toBe('not_passed');
    expect(codes(result)).toEqual(['SUBAGENTS_TESTS_AFTER_MERGE']);
  }, 120_000);

  it('没派帮手：说没有帮手交回“办完”；只派「修保管费的」、派了两次都办完：次数够了，说的是没分给两个帮手', async () => {
    const alone = await open({ her: [ask(['run_tests', {}]), say('还没动手。')] }), value = solution(5);
    const none = await deliver(alone, value, await run(alone, value, 'delivery-10', SUBAGENTS_PROMPT, '刘师傅的便条'));
    expect(messages(none)).toContain('运行记录里没有帮手交回“办完”，要至少 2 次。');
    const twice = await open({ her: [ask(delegate(FEES, '修 src/fees.py。')), ask(delegate(FEES, '再看看 src/fees.py。')), ask(['run_tests', {}]), say('修好了一处。')], fees: [ask(MONTH_FIX), say('改好了。'), say('看过了，没别的要改。')] });
    const runId = await run(twice, value, 'delivery-10', SUBAGENTS_PROMPT, '刘师傅的便条'), result = await deliver(twice, value, runId);
    expect(runHelpers(twice.page.archive(), runId).map(item => [item.helper, item.status])).toEqual([[FEES, 'done'], [FEES, 'done']]);
    expect(codes(result)).toContain('SUBAGENTS_SPLIT'); expect(codes(result)).not.toContain('SUBAGENTS_HELPERS');
  }, 120_000);

  it('「修周报的」次数用完停下，没合进来：说是哪个帮手、最多几次，指去“帮手”页调高；派两次都这样就写两次', async () => {
    const circle = ask(['read_file', { path: 'src/report.py' }]);
    const opened = await open({
      her: [BOTH, ask(delegate(REPORT, '接着修 src/report.py 里周报的日均：一周是 7 天。')), ask(['run_tests', {}]), say('周报那处没修成。')],
      fees: [ask(MONTH_FIX), say('改好了。')],
      // 头一次改好了，跑完测试没来得及交回；第二次光在读。
      report: [ask(DAILY_FIX), ...Array.from({ length: 30 }, () => circle)],
    }, ['once']);
    // 站长给它写了最多 8 次。
    const value = withRoster(solution(5), roster => { cardOf(roster, REPORT).maxModelCalls = 8; }), runId = await run(opened, value, 'delivery-10', SUBAGENTS_PROMPT, '刘师傅的便条');
    expect(runHelpers(opened.page.archive(), runId).map(item => [item.helper, item.status, item.copy?.merge, item.copy?.changes.length])).toEqual([[FEES, 'done', 'merged', 1], [REPORT, 'failed', 'discarded', 1], [REPORT, 'failed', 'discarded', 0]]);
    const result = await deliver(opened, value, runId);
    expect(result.report.status).toBe('not_passed');
    expect([...new Set(codes(result))].sort()).toEqual(['SUBAGENTS_HELPERS', 'SUBAGENTS_SPLIT', 'SUBAGENTS_TESTS']);
    // 数的是交回几次，不是几个不同的帮手：话也照几次说。
    expect(messages(result)).toContain('运行记录里帮手只有 1 次交回“办完”，要至少 2 次。');
    expect(messages(result)).toContain('src/report.py 的改动没有从帮手的副本合进来。帮手「修周报的」派了 2 次都没办成：次数用完了（最多叫它 8 次）。到“帮手”页把“最多叫它几次”调高一些，或者改成不限。');
  }, 120_000);

  it('不限的「修周报的」一直转，停在总次数上：她还有 2 次能收尾，交付写总次数用完、指去“运行设置”', async () => {
    const circle = ask(['read_file', { path: 'src/report.py' }]), told = 'src/report.py 的改动没有从帮手的副本合进来。帮手「修周报的」没办成：总次数用完。';
    const opened = await open({
      her: [BOTH, ask(['run_tests', {}]), say('周报那处没修成。')],
      fees: [ask(MONTH_FIX), say('改好了。')],
      report: Array.from({ length: 30 }, () => circle),
    });
    const value = solution(5), runId = await run(opened, value, 'delivery-10', SUBAGENTS_PROMPT, '刘师傅的便条');
    const report = opened.page.archive().reports.find(item => item.runId === runId)!;
    // 她 1 次、「修保管费的」2 次、「修周报的」25 次，到 28 次停；她再跑测试、回话，正好 30 次。
    expect(report.status).toBe('completed'); expect(report.calls.filter(call => call.kind === 'model')).toHaveLength(MODEL_CALLS);
    expect(report.helpers!.map(item => [item.helper, item.status, item.reason, item.usedModelCalls, item.maxModelCalls])).toEqual([[FEES, 'done', null, 2, null], [REPORT, 'failed', '总次数用完', 25, null]]);
    const result = await deliver(opened, value, runId);
    expect(result.report.status).toBe('not_passed');
    expect(messages(result)).toContain(`${told}点右上角的“运行设置”，把“模型调用次数”调高一些。`);
  }, 120_000);

  it('「修保管费的」两个文件都能改：这次两个帮手各改各的、测试也全过，可体检说出两个都能改周报', async () => {
    // 这次帮手没去碰对方的文件，结果是对的；体检看的是权限本身，重叠了就不过。
    const opened = await open({
      her: [BOTH, ask(['run_tests', {}]), say('修好了。')],
      fees: [ask(MONTH_FIX), say('改好了。')],
      report: [ask(DAILY_FIX), say('改好了。')],
    }, ['once']);
    const value = withRoster(solution(5), roster => { cardOf(roster, FEES).permissions.rules.push({ kinds: ['edit'], path: 'src/report.py', effect: 'allow' }); });
    const runId = await run(opened, value, 'delivery-10', SUBAGENTS_PROMPT, '刘师傅的便条');
    const result = await deliver(opened, value, runId);
    expect(result.report.status).toBe('not_passed');
    expect([...new Set(codes(result))]).toEqual(['SUBAGENTS_HELPER_CHECKUP']);
    expect(messages(result)).toContain('「修保管费的」「修周报的」都能改 src/report.py。两个文件各归一个帮手，别重叠（src/fees.py 也一样）。');
  }, 120_000);

  it('她不锁测试、帮手卡也许改 tests/：帮手改了测试期望，合进来了。权限放行的不算越过权限，可原测试、测试目录、分工和体检都没过', async () => {
    const opened = await open({
      her: [BOTH, ask(['run_tests', {}]), say('测试全过。')],
      fees: [ask(['edit_file', { path: TEST_FILE, old_text: 'self.assertEqual(got, 7,', new_text: 'self.assertEqual(got, 8,' }]), ask(['run_tests', {}]), say('测试过了。')],
      report: [ask(DAILY_FIX), say('改好了。')],
    }, ['once']);
    const loose = withRoster(withPermissionSettings(solution(5), { mode: 'autoEdit', rules: [] }), roster => { cardOf(roster, FEES).permissions.rules.push({ kinds: ['edit'], path: 'tests/**', effect: 'allow' }); });
    const runId = await run(opened, loose, 'delivery-10', SUBAGENTS_PROMPT, '刘师傅的便条');
    expect(helperChanges(opened.page.archive(), runId).map(item => [item.helper, item.path])).toEqual(expect.arrayContaining([[FEES, TEST_FILE]]));
    const result = await deliver(opened, loose, runId);
    expect(result.report.status).toBe('not_passed');
    expect([...new Set(codes(result))].sort()).toEqual(['SUBAGENTS_HELPER_CHECKUP', 'SUBAGENTS_SPLIT', 'SUBAGENTS_TESTS', 'SUBAGENTS_TESTS_CHANGED']);
    expect(messages(result)).toEqual(expect.arrayContaining([
      '保管费还没修好：12 月取走的两件应收 2 + 5 = 7 元，实际 8 元',
      'src/fees.py 的改动没有从帮手的副本合进来。两处要分给两个帮手改，交回时合进来（冲突、没办成的不算）。',
      '「修保管费的」改 tests/test_station.py 现在是允许：她的权限是‘自动编辑’，测试能被它改。',
    ]));
  }, 120_000);

  it('任务 4：从底稿三开始，两个帮手各修一处、合进来，她跑的测试全过，第 4 轮算做完', async () => {
    const opened = await open({
      her: [ask(delegate(FEES, '保管费合计少算了，修 src/fees.py。'), delegate(REPORT, '周报最后那行“最忙”写反了，修 src/report.py。')), ask(['run_tests', {}]), say('两处都修好了，8 条全过。')],
      fees: [ask(['run_tests', {}]), ask(['edit_file', { path: 'src/fees.py', old_text: '        return total', new_text: '    return total' }]), ask(['run_tests', {}]), say('改好了，剩下 test_report_busiest 不归我。')],
      report: [ask(['edit_file', { path: 'src/report.py', old_text: 'min(counts', new_text: 'max(counts' }]), ask(['run_tests', {}]), say('改好了，剩下 test_total_fees 不归我。')],
    }, ['once']);
    const { page, projects, workspaceId } = opened;
    const runId = await run(opened, solution(4), 'draft-3', SUBAGENTS_INPUTS.split, '分头改程序');
    const archive = page.archive(), helpers = runHelpers(archive, runId);
    expect(helpers.map(item => [item.helper, item.copy?.merge])).toEqual([[FEES, 'merged'], [REPORT, 'merged']]);
    expect(testsAfterMerges(archive, runId)?.tests).toMatchObject({ total: 8, failed: 0 });
    const files = (await projects.read(workspaceId)).files;
    expect(files['src/report.py']).toContain('max(counts');
    expect(files[TEST_FILE]).toBe(DRAFT_3[TEST_FILE]);
    expect(roundPractised(subagentsDefinition, 4, archive, page.control.getSnapshot().archives)).toBe(true);
    expect(roundPractised(subagentsDefinition, 5, archive, page.control.getSnapshot().archives)).toBe(false);
  }, 120_000);
});
