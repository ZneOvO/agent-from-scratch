// 第十关第 2 步：页面控制、存储、引擎、派活工具连起来。她派活，帮手在自己的消息里干活、交回，
// 结果放回她那次派活，运行能存好；帮手要改文件时确认卡标出是哪个帮手，“以后都允许”记在运行里，写回帮手卡。
// 模型是假线路（按顺序答，同时 1 个时她和帮手的电话一个接一个），测试沙箱换成假的。关卡是测试自己的（第十关的关卡定义在第 4 步）。
import { afterEach, describe, expect, it } from 'vitest';
import { helperRuleAdditions, skillSnapshot } from '@agent-learning/contracts';
import type { HelperCard, PermissionAnswer, PermissionQuestion, Roster, SandboxTestResult } from '@agent-learning/contracts';
import { codingReference, contextReference, EXAMPLE_SKILLS, memoryReference, skillsReference } from '../../packages/levels/src';
import { rosterPlacement, withAddedHelperRules } from '../../packages/levels/src/roster-settings';
import { PermissionPrompts } from '../../apps/web/src/local-backend/permission-prompt';
import { createSessionProject } from '../../apps/web/src/local-backend/session-project';
import { ProjectStore } from '../../apps/web/src/workspace/project-store';
import { sessionBrowser, sessionMemory, sessionPage, sessionSolution, sessionWire } from '../fixtures/level05/page';
import type { SessionPage, WireStep } from '../fixtures/level05/page';
import { helpersDefinition, helpersPackage, helpersRule, withHelpers } from '../fixtures/session-level/helpers';
import { delegateReturn, delegateSlip, herRequests, helperRequestContent, helperRequests, runBudget, runLimits, runTimeline, runWorkbench } from '../../apps/web/src/levels/session/level-10/helper-runs';
import { createEvidenceRecorder } from '../../apps/web/src/local-backend/session-evidence';
import { capturedRequestMessages, sessionContextCalls, sessionOutputs } from '../../apps/web/src/levels/session/presentation';

const pages: SessionPage[] = [];
afterEach(async () => { for (const page of pages.splice(0).reverse()) await page.close(); });
const extraLevel = { definition: helpersDefinition, package: helpersPackage, rule: helpersRule };
const passed = () => codingReference(memoryReference(skillsReference(contextReference(sessionSolution(5), 5), 3), 4), 5);
const card = (patch: Partial<HelperCard> = {}): HelperCard => ({ name: '看代码的', when: '要读派件程序的时候', badge: '你是驿站的帮手，只读代码，照实交回。', keys: ['list_files', 'read_file'], permissions: { mode: 'readOnly', rules: [] }, maxModelCalls: 3, ...patch });
const roster = (...helpers: HelperCard[]): Roster => ({ helpers, concurrency: 1 });
const skills = async () => skillSnapshot(EXAMPLE_SKILLS.map(item => item.skill));
const say = (text: string): WireStep => ({ text, usage: { input: 1500, output: 120 } });
const ask = (...calls: [string, Record<string, unknown>][]): WireStep => ({ tools: calls.map(([name, args]) => ({ name, arguments: args })), usage: { input: 1600, output: 60 } });
const fakeTests = async (): Promise<SandboxTestResult> => ({ status: 'completed', output: 'OK', outputTruncated: false, testsRun: 6, skipped: 0, problems: [], exitCode: 0, durationMs: 3 });

async function open(steps: WireStep[], answers: PermissionAnswer[] = []) {
  const browser = sessionBrowser(), wire = sessionWire({ steps }), projects = new ProjectStore(`project-${crypto.randomUUID()}`), permissions = new PermissionPrompts(), asked: PermissionQuestion[] = [];
  permissions.subscribe(() => { const question = permissions.current(); if (question && !asked.some(item => item.toolCallId === question.toolCallId)) { asked.push(question); permissions.answer(question.runId, question.toolCallId, answers.shift() ?? 'deny'); } });
  const project = createSessionProject(projects, browser.workspaceId, fakeTests);
  const page = await sessionPage({ wire, browser, extraLevel, levelId: 'test-helpers', solution: passed(), skills, memory: sessionMemory(), project, permissions }); pages.push(page);
  return { page, wire, projects, asked, workspaceId: browser.workspaceId };
}
async function run(page: SessionPage, value: ReturnType<typeof withHelpers>, text: string) {
  await page.control.select((await page.control.create('帮手', 'dispatch-program')).agentSessionId);
  return page.runTask(await page.configure(value, { maxModelCalls: 8 }), text);
}

describe('第十关第 2 步：派活从页面一路跑通', () => {
  it('她派活，帮手只看到工牌和派活单，读完交回；结果放回她那次派活，运行存好', async () => {
    const { page, wire } = await open([
      ask(['delegate', { helper: '看代码的', task: '读 src/dispatch.py，说说一周算了几天。' }]),
      ask(['read_file', { path: 'src/dispatch.py' }]), say('range(6)：一周只算了 6 天，周日没算。'),
      say('帮手看过了：周日没算进去。'),
    ]);
    const solution = withHelpers(passed(), roster(card()));
    const runId = await run(page, solution, '派件程序一周算了几天？找帮手看看。');
    const report = page.archive().reports.find(item => item.runId === runId)!;
    expect(report.status).toBe('completed');
    expect(report.helpers).toMatchObject([{ helper: '看代码的', status: 'done', usedModelCalls: 2, usedToolCalls: 1, addedRules: [] }]);
    expect(JSON.parse(report.helpers![0]!.result!)).toMatchObject({ 状态: '办完', 交回: 'range(6)：一周只算了 6 天，周日没算。', 用了: { 电话: 2, 工具: 1 } });
    // 帮手的第一次电话只有工牌和派活单，没有站长的话、她的系统提示。
    const helperFirst = wire.requests[1]!;
    expect(helperFirst.map(message => message.role)).toEqual(['system', 'user']);
    expect(JSON.stringify(helperFirst)).not.toContain('派件程序一周算了几天');
    // 她第二次电话里，派活的结果是帮手交回的话。
    const herSecond = JSON.stringify(wire.requests[3]);
    expect(herSecond).toContain('range(6)：一周只算了 6 天，周日没算。');
    // 存下的对话只有她的：派活请求、交回、她的回答。
    const history = page.archive().history.messages;
    expect(history.at(-1)).toMatchObject({ role: 'assistant', content: '帮手看过了：周日没算进去。' });
    expect(JSON.stringify(history)).not.toContain('你是驿站的帮手，只读代码');
    // 会话页从存档里读：她的消息里是一张派活单和一条交回；时间线她一行、帮手一行；次数条分开记；她的上下文不算帮手的电话。
    const archive = page.archive();
    const slip = history.flatMap(message => message.role === 'assistant' && 'tool_calls' in message ? message.tool_calls ?? [] : []).map(call => delegateSlip(call.function.name, call.function.arguments)).find(Boolean);
    expect(slip).toEqual({ helper: '看代码的', task: '读 src/dispatch.py，说说一周算了几天。', memories: [] });
    const returned = history.flatMap(message => message.role === 'tool' && typeof message.content === 'string' ? [delegateReturn(message.content)] : []).find(Boolean);
    expect(returned).toMatchObject({ helper: '看代码的', done: true, text: 'range(6)：一周只算了 6 天，周日没算。', used: { calls: 2, tools: 1 } });
    const timeline = runTimeline(report)!;
    expect(timeline.rows.map(row => [row.name, row.bars.filter(bar => bar.kind !== 'queued').map(bar => bar.kind)])).toEqual([['她', ['model', 'tool', 'model']], ['帮手「看代码的」', ['model', 'tool', 'model']]]);
    expect(timeline.rows[1]!.statusLabel).toBe('办完');
    expect(runBudget(report, runLimits(archive, runId))).toMatchObject({ limit: 8, reserved: 2, usedModelCalls: 4, segments: [{ name: '她', modelCalls: 2, toolCalls: 1 }, { name: '「看代码的」', modelCalls: 2, toolCalls: 1 }] });
    expect(runWorkbench(archive, report, null).map(row => [row.name, row.windowTokens])).toEqual([['她', null], ['「看代码的」', 20_000]]);
    expect(herRequests(archive)).toHaveLength(2);
    const helperCalls = helperRequests(archive, report.helpers![0]!.agentId);
    expect(helperCalls).toHaveLength(2);
    expect(capturedRequestMessages(helperRequestContent(helperCalls[0]!))!.map(message => message.role)).toEqual(['system', 'user']);
    expect(JSON.stringify(capturedRequestMessages(helperRequestContent(helperCalls[1]!)))).toContain('range(6)');
    expect(sessionContextCalls(archive)).toHaveLength(2);
    // 帮手的调用记录跟她的一样核对得上，不会让存档变得不能交付。
    expect((await createEvidenceRecorder('test').verify(archive)).unverifiableEnvelopeIds).toEqual([]);
    expect(sessionOutputs(archive).at(-1)!.raw).toBe('帮手看过了：周日没算进去。');
  });

  it('帮手要改文件：确认卡标出帮手，“以后都允许”记在运行里，写回那张帮手卡', async () => {
    const editor = card({ name: '修周报的', keys: ['read_file', 'edit_file', 'run_tests'], permissions: { mode: 'askBeforeEdit', rules: [] } });
    const { page, asked } = await open([
      ask(['delegate', { helper: '修周报的', task: '把 src/dispatch.py 里 range(6) 改成 range(7)，改完跑测试。' }]),
      ask(['edit_file', { path: 'src/dispatch.py', old_text: 'range(6)', new_text: 'range(7)' }]), ask(['run_tests', {}]), say('改好了，测试全过。'),
      say('帮手改好了。'),
    ], ['always']);
    // 她的门禁是参考答案第 5 轮的“自动编辑”：放行；帮手卡要问。两道取严的：问站长。
    const solution = withHelpers(passed(), roster(editor));
    const runId = await run(page, solution, '让帮手把周日加上。');
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ helper: '修周报的', text: expect.stringContaining('帮手「修周报的」') });
    const report = page.archive().reports.find(item => item.runId === runId)!;
    expect(report.helpers).toMatchObject([{ helper: '修周报的', status: 'done', addedRules: [{ kinds: ['edit'], path: 'src/dispatch.py', effect: 'allow' }] }]);
    const written = withAddedHelperRules(solution, helperRuleAdditions(report.helpers!));
    expect(rosterPlacement(written).roster.helpers[0]!.permissions.rules).toEqual([{ kinds: ['edit'], path: 'src/dispatch.py', effect: 'allow' }]);
  });
});

describe('第十关第 3 步：改程序的帮手各在工作副本里改，交回时合并', () => {
  const fixer = (name: string) => card({ name, keys: ['read_file', 'edit_file', 'run_tests'], permissions: { mode: 'autoEdit', rules: [] } });
  const DISPATCH = { path: 'src/dispatch.py', old_text: 'range(6)', new_text: 'range(7)' };
  const FEES = { path: 'src/fees.py', old_text: 'FREE_DAYS = 3', new_text: 'FREE_DAYS = 2' };

  it('两个帮手各改一个文件：改在自己的副本里，交回时都合进来，她再跑一遍测试', async () => {
    const { page, wire, projects, workspaceId } = await open([
      ask(['delegate', { helper: '修派件的', task: '把一周改成 7 天。' }], ['delegate', { helper: '修保管费的', task: '免费天数改成 2 天。' }]),
      ask(['edit_file', DISPATCH]), ask(['read_file', { path: 'src/fees.py' }]), say('改好了。'),
      ask(['edit_file', FEES]), say('改好了。'),
      ask(['run_tests', {}]), say('两处都合进来了，测试全过。'),
    ]);
    const runId = await run(page, withHelpers(passed(), roster(fixer('修派件的'), fixer('修保管费的'))), '派两个帮手分头改。');
    const report = page.archive().reports.find(item => item.runId === runId)!;
    expect(report.status).toBe('completed');
    // 「修派件的」读 src/fees.py 时还是派活那一刻的样子：另一个帮手的改动在它自己的副本里。
    expect(JSON.stringify(wire.requests[3])).toContain('FREE_DAYS = 3');
    expect(report.helpers!.map(item => [item.helper, item.copy?.merge, item.copy?.changes.map(change => [change.path, change.lines])])).toEqual([
      ['修派件的', 'merged', [['src/dispatch.py', [17, 17]]]], ['修保管费的', 'merged', [['src/fees.py', [3, 3]]]]
    ]);
    expect(report.helpers!.map(item => JSON.parse(item.result!))).toMatchObject([{ 改了: ['src/dispatch.py'], 合并: '已合并' }, { 改了: ['src/fees.py'], 合并: '已合并' }]);
    const files = (await projects.read(workspaceId)).files;
    expect(files['src/dispatch.py']).toContain('range(7)');
    expect(files['src/fees.py']).toContain('FREE_DAYS = 2');
    expect((await createEvidenceRecorder('test').verify(page.archive())).unverifiableEnvelopeIds).toEqual([]);
  });

  it('两个帮手改了同一处、改得不一样：后交回的冲突，它的改动一处也不合', async () => {
    const { page, projects, workspaceId } = await open([
      ask(['delegate', { helper: '修派件的', task: '把一周改成 7 天。' }], ['delegate', { helper: '修保管费的', task: '顺手也看看一周几天。' }]),
      ask(['edit_file', DISPATCH]), say('改好了。'),
      ask(['edit_file', { path: 'src/dispatch.py', old_text: 'range(6)', new_text: 'range(0, 7)' }], ['edit_file', FEES]), say('改好了。'),
      say('有一个帮手没合进来。'),
    ]);
    const runId = await run(page, withHelpers(passed(), roster(fixer('修派件的'), fixer('修保管费的'))), '派两个帮手。');
    const report = page.archive().reports.find(item => item.runId === runId)!;
    const [first, second] = report.helpers!;
    expect(first!.copy!.merge).toBe('merged');
    expect(second!.copy).toMatchObject({ merge: 'conflict', conflicts: [{ path: 'src/dispatch.py' }] });
    expect(JSON.parse(second!.result!).合并).toMatch(/^冲突，没合并：src\/dispatch\.py /);
    const files = (await projects.read(workspaceId)).files;
    expect(files['src/dispatch.py']).toContain('range(7)');
    expect(files['src/fees.py']).toContain('FREE_DAYS = 3');
  });
});
