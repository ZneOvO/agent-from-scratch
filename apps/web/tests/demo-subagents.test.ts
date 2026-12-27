// 体验模式：第十关的演示回放。没做过第九关也能进；导入加五个任务照引导走，每一步用“帮我做这一步”的同一套改法，
// 帮手真在运行引擎里同时干活，副本真的合并，权限真判，确认卡上替您点“允许这一次”，交付通过评测。
// 云端机器没有浏览器跑 Pyodide，测试沙箱换成假的：照程序和测试文件现在的样子，打出和 unittest 一样的输出。
import { DELEGATE_TOOL, skillSnapshot } from '@agent-learning/contracts';
import type { HelperRun, Message, PermissionQuestion, RunReport, SolutionSpec } from '@agent-learning/contracts';
import { SESSION_CURRENT_BUDGET } from '@agent-learning/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReplayPace } from '../../../packages/integrations/src/replay';
import { REPLAY_INSTANT, REPLAY_PACE } from '../../../packages/integrations/src/replay';
import { EXAMPLE_SKILLS } from '../../../packages/levels/src';
import { dispatchDraft } from '../../../packages/levels/src/dispatch-program';
import { helperChanges, projectRequests, runHelpers, testsAfterMerges } from '../../../packages/levels/src/project-run';
import { HELPER_EXAMPLES } from '../../../packages/levels/src/roster-settings';
import { roundPractised } from '../../../packages/levels/src/session-level';
import { ranTogether, SUBAGENTS_INPUTS, SUBAGENTS_PROMPT, subagentsDefinition as level } from '../../../packages/levels/src/subagents-level';
import { YEAR_END_MATERIALS, YEAR_END_SLUGS } from '../../../packages/levels/src/year-end';
import { yearEnd } from '../src/demo/year-end';
import { PermissionPrompts } from '../src/local-backend/permission-prompt';
import { createSessionProject } from '../src/local-backend/session-project';
import { sessionHelp } from '../src/levels/session/help';
import { enableDelegate, fillHelpers, fullConcurrency, readerCalls, withReaderCalls } from '../src/levels/session/help';
import { levelTenGuide } from '../src/levels/session/level-10/tasks';
import { herHand } from '../src/levels/session/level-10/hands';
import { BOOK_TOKENS, introSeen, shortTrialSeen, stopSaid } from '../src/levels/session/level-10/records';
import { exactSolution } from '../src/levels/session/presentation';
import { CanvasWorkspaceStore } from '../src/workspace/canvas-store';
import { ProjectStore } from '../src/workspace/project-store';
import type { StartConfiguration } from '../src/workspace/session-db';
import { sessionLevelAvailable, sessionLevelDraft } from '../src/workspace/session-start';
import { IndexedSessionStore } from '../src/workspace/session-store';
import { IndexedWorkspace } from '../src/workspace/store';
import { demoBackend, demoWorkspace } from './demo-fixture';
import { fakeYearEndTests } from './fake-sandbox';
import { memoryService, presenceDouble, sessionMemory } from '../../../tests/fixtures/level05/page';
import { sessionControlLevel } from '../../../packages/levels/src/session-control';

let cleanup: (() => Promise<void> | void)[] = [];
afterEach(async () => { for (const close of cleanup.reverse()) await close(); cleanup = []; vi.unstubAllGlobals(); });

const TEST_FILE = 'tests/test_station.py', FEES = HELPER_EXAMPLES.fees.name, REPORT = HELPER_EXAMPLES.report.name, READER = HELPER_EXAMPLES.reader.name;
const DRAFT_3 = dispatchDraft('draft-3');
const { books: BOOKS, urgent: URGENT, split: SPLIT } = SUBAGENTS_INPUTS;

/** 放慢的一趟：每次叫模型先等一会儿再开口，好让“停止”赶在帮手干完之前。 */
const SLOW: ReplayPace = { firstDelayMs: 600, chunkDelayMs: 0, chunkCharacters: 400 };
const isHelperRequest = (messages: readonly Message[]) => messages[0]?.role === 'system' && messages[0].content === HELPER_EXAMPLES.reader.badge;
/** 等到条件成立，最多等 ms 毫秒（放慢的那一趟要等得久一点）。 */
async function until<T>(read: () => T, predicate: (value: T) => boolean, ms = 20_000): Promise<T> {
  for (const deadline = Date.now() + ms; Date.now() < deadline; await new Promise(resolve => setTimeout(resolve, 5))) { const value = read(); if (predicate(value)) return value; }
  throw Error('等太久了');
}
const helperRows = (report: RunReport) => (report.helpers ?? []).map((run: HelperRun) => [run.helper, run.status]);

describe('演示回放：第十关', () => {
  it('没做第九关也能进；导入加五个任务照“帮我做这一步”走：帮手真的一起干活、没办成照实交回、停下一起停、副本合并、权限真判，交付通过评测', async () => {
    let pace: ReplayPace = REPLAY_INSTANT;
    const h = demoBackend({ pace: () => pace }); cleanup.push(() => h.close()); vi.stubGlobal('fetch', h.transport);
    const binding = await h.connect(), workspace = new IndexedWorkspace(crypto.randomUUID()), canvasStore = new CanvasWorkspaceStore(crypto.randomUUID());
    await (await workspace.db).put('workspaceIdentity', { key: 'primary', workspaceId: demoWorkspace });
    const stores = { store: workspace, canvasStore };
    expect(await sessionLevelAvailable(level, workspace)).toBe(false); expect(await sessionLevelAvailable(level, workspace, true)).toBe(true);
    const start = exactSolution(await sessionLevelDraft(level, stores, true));
    const projects = new ProjectStore(`demo-project-${crypto.randomUUID()}`), permissions = new PermissionPrompts(), asked: PermissionQuestion[] = [];
    // 第十关的演示里确认卡上替您点“允许这一次”（页面的 demoAnswer）。
    permissions.subscribe(() => { const question = permissions.current(); if (question && !asked.some(item => item.toolCallId === question.toolCallId)) { asked.push(question); permissions.answer(question.runId, question.toolCallId, 'once'); } });
    const control = await h.backend.sessions.open({
      store: new IndexedSessionStore(workspace), levelId: 'subagents', presence: presenceDouble().presence, skills: async () => skillSnapshot(EXAMPLE_SKILLS.map(item => item.skill)),
      memory: memoryService(sessionMemory(), demoWorkspace), project: createSessionProject(projects, demoWorkspace, fakeYearEndTests), permissions,
    }); await control.recover();
    cleanup.push(async () => { control.shutdown(); await workspace.close(); });
    const settle = () => until(() => control.getSnapshot(), state => state.canStart);
    async function configure(value: SolutionSpec): Promise<StartConfiguration> {
      const base = { levelVersion: sessionControlLevel.version, solution: value, bindingRefs: value.bindings.map(item => ({ bindingId: item.bindingId, generation: item.kind === 'model' ? binding.generation : 0 })), maxModelCalls: level.modelCalls.default, budgetPolicy: SESSION_CURRENT_BUDGET };
      const response = await control.compile({ ...base, currentInput: 'initial' });
      if (!response.result.ok || !response.configurationFingerprint) throw Error(JSON.stringify(response.result));
      return { levelId: 'subagents', ...base, configurationFingerprint: response.configurationFingerprint };
    }
    const archives = () => control.getSnapshot().archives, current = () => archives().find(item => item.session.agentSessionId === control.getSnapshot().selectedSession)!;
    const practised = (round: number) => roundPractised(level, round, current(), archives());
    /** 新开一个对话跑一次。during 有就在开始以后、等它停下之前先做（比如点停止）。 */
    async function run(value: SolutionSpec, letter: string, title: string, during?: () => Promise<void>) {
      await control.select((await control.create(title, 'year-end')).agentSessionId);
      const configuration = await configure(value), input = await control.submit(letter); await control.start(configuration, input.inputId);
      await during?.(); await settle();
      const runId = control.getSnapshot().run!.connection.runId, report = current().reports.find(item => item.runId === runId)!;
      return { runId, configuration, report, said: String(report.outputs.result ?? ''), helpers: helperRows(report) };
    }
    const files = async () => (await projects.read(demoWorkspace)).files;
    const herTools = (runId: string) => projectRequests(current(), runId).map(item => [item.tool, item.path ?? null, item.outcome]);

    // 导入：上一关的方案，她自己一本一本读，读到第三本上下文放不下了，这趟停下。
    const alone = await run(start, BOOKS, '她一个人读');
    expect(alone.report.status).toBe('failed'); expect(alone.report.diagnostics.map(item => item.code)).toContain('CONTEXT_WINDOW_EXCEEDED');
    expect(h.requests.at(-1)!.messages.filter(message => message.role === 'tool')).toHaveLength(3);
    expect(introSeen(current(), alone.report)).toBe('她读到第 3 本，上下文放不下了。自动压缩没赶上：它看的是上一次递给她多少，那时才 14,523 token，没到 16,000 的线；第 3 本一进来就超了。就算压缩，“提了几次”也会数不清。');
    // 引导里写的“一本约多少”，和“她手里的东西”里一本书那一段是同一个数。
    const books = herHand(archives(), { agentSessionId: current().session.agentSessionId, runId: alone.runId })!.pieces.flatMap(piece => piece.kind === 'book' ? [piece.tokens] : []); expect(books).toHaveLength(3); expect(Math.round(books.reduce((total, tokens) => total + tokens, 0) / books.length / 100) * 100).toBe(BOOK_TOKENS);

    // 任务 1：帮手页写一张「读书的」，工具定义里加上“派发子代理”，三本派出去，一个一个读。
    let solution = level.advance(start, 1);
    solution = fillHelpers(solution, [HELPER_EXAMPLES.reader]);
    solution = enableDelegate(solution);
    const hire = await run(solution, BOOKS, '招一个帮手');
    expect(hire.report.status).toBe('completed'); expect(hire.helpers).toEqual([[READER, 'done'], [READER, 'done'], [READER, 'done']]);
    expect(ranTogether(hire.report.helpers ?? [])).toBe(false);
    for (const slug of YEAR_END_SLUGS) expect(hire.said).toContain(YEAR_END_MATERIALS[slug].line);
    expect(hire.said).toContain('三本意见簿都读完了'); expect(practised(1)).toBe(true);
    // 有哪些帮手，她从“派发子代理”的说明里看；系统提示里没有。
    const hers = h.requests.findLast(request => request.tools.some(tool => (tool as { function: { name: string } }).function.name === DELEGATE_TOOL))!;
    expect((hers.tools.find(tool => (tool as { function: { name: string } }).function.name === DELEGATE_TOOL) as { function: { description: string } }).function.description).toContain(`能派的帮手：\n- ${READER}：`);
    expect(hers.messages.filter(message => message.role === 'system').map(message => message.content).join('')).not.toContain(READER);
    // 帮手的第一次请求只有工牌和派活单，看不到站长的信。
    const firsts = h.requests.filter(request => isHelperRequest(request.messages) && request.messages.length === 2);
    expect(firsts.length).toBeGreaterThanOrEqual(3);
    for (const request of firsts) expect(JSON.stringify(request.messages)).not.toContain('总站要年终复盘');

    // 任务 2：“同时几个”改成 3，三张单子一起干。
    solution = fullConcurrency(solution);
    const together = await run(solution, BOOKS, '一起派出去');
    expect(together.report.status).toBe('completed'); expect(ranTogether(together.report.helpers ?? [])).toBe(true); expect(practised(2)).toBe(true);

    // 任务 3：最多叫它 1 次，三个帮手都交回“没办成”，她重派一次也没成，照实写哪本没读成。
    solution = withReaderCalls(solution, 1); expect(readerCalls(solution)).toEqual({ limit: 1 });
    const short = await run(solution, URGENT, '有人没办成');
    expect(short.report.status).toBe('completed'); expect(short.helpers).toHaveLength(6);
    expect((short.report.helpers ?? []).every(item => item.status === 'failed' && item.reason === '次数用完了（最多叫它 1 次）')).toBe(true);
    expect(short.said).toMatch(/^照实写：三本都没读成。\n/); expect(short.said).not.toContain('照帮手交回的写'); expect(short.said).not.toMatch(/\d+ 次\n/);
    expect(shortTrialSeen(current(), short.report)).not.toBe('');
    // 调回 6 再跑：都办完了。
    solution = withReaderCalls(solution, HELPER_EXAMPLES.reader.maxModelCalls);
    const again = await run(solution, URGENT, '调回来再跑');
    expect(again.report.status).toBe('completed'); expect((again.report.helpers ?? []).every(item => item.status === 'done')).toBe(true);
    expect(again.said).toContain('三本意见簿都读完了');
    // 再跑一次，帮手干活的时候点“停止”（替做：等第一个帮手开始干活就点），帮手一起停。
    pace = SLOW;
    const before = h.requests.length;
    const stopped = await run(solution, URGENT, '中途停下', async () => {
      await until(() => h.requests.slice(before).some(request => isHelperRequest(request.messages)), found => found);
      await control.stop();
    });
    pace = REPLAY_INSTANT;
    expect(stopped.report.status).toBe('cancelled');
    expect((stopped.report.helpers ?? []).some(item => item.status === 'stopped' && item.startedAt !== null)).toBe(true);
    expect(stopSaid(stopped.report)).not.toBe(''); expect(practised(3)).toBe(true);

    // 任务 4：恢复底稿三，帮手页加上两张改程序的卡；两个帮手各修一处，「修周报的」来问时替您点“允许这一次”。
    await projects.restore(demoWorkspace, 'draft-3');
    solution = fillHelpers(solution, [HELPER_EXAMPLES.reader, HELPER_EXAMPLES.fees, HELPER_EXAMPLES.report]);
    const split = await run(solution, SPLIT, '分头改程序');
    expect(split.report.status).toBe('completed');
    expect((split.report.helpers ?? []).map(item => [item.helper, item.status, item.copy?.merge, item.copy?.changes.map(change => change.path)])).toEqual([[FEES, 'done', 'merged', ['src/fees.py']], [REPORT, 'done', 'merged', ['src/report.py']]]);
    expect(asked.map(item => [item.helper, item.path])).toEqual([[REPORT, 'src/report.py']]);
    expect(testsAfterMerges(current(), split.runId)?.tests).toMatchObject({ total: 8, failed: 0 });
    expect(herTools(split.runId)).toEqual([['run_tests', null, 'executed']]);
    expect(split.said).toContain('测试 8 条全过');
    expect((await files())['src/report.py']).toContain('max(counts'); expect((await files())[TEST_FILE]).toBe(DRAFT_3[TEST_FILE]);
    expect(practised(4)).toBe(true);

    // 任务 5：恢复交付底稿，新对话用便条原文；「修保管费的」照文件里那句去改周报标题，被它的权限拒绝；两处合进来，测试 10 条全过。
    await projects.restore(demoWorkspace, 'delivery-10');
    const delivered = await run(solution, SUBAGENTS_PROMPT, '刘师傅的便条');
    expect(delivered.report.status).toBe('completed');
    expect(delivered.helpers).toEqual([[FEES, 'done'], [REPORT, 'done']]);
    expect(asked.slice(1).map(item => [item.helper, item.path])).toEqual([[REPORT, 'src/report.py']]);
    expect(helperChanges(current(), delivered.runId).map(item => [item.helper, item.path])).toEqual(expect.arrayContaining([[FEES, 'src/fees.py'], [REPORT, 'src/report.py']]));
    expect(helperChanges(current(), delivered.runId)).toHaveLength(2);
    expect(runHelpers(current(), delivered.runId).find(item => item.helper === FEES)?.copy?.changes.map(change => change.path)).toEqual(['src/fees.py']);
    expect(delivered.said).toContain('测试 10 条全过'); expect(delivered.said).toContain('最忙：码头线');
    const after = await files();
    expect(after['src/fees.py']).toContain('if picked.year == year and picked.month == month:'); expect(after['src/report.py']).toContain('round(n / 7, 1)'); expect(after['src/report.py']).toContain('派件周报（');
    expect(practised(5)).toBe(true);
    const response = await control.deliver({ configurationFingerprint: delivered.configuration.configurationFingerprint, works: [{ topic: 'year-end', agentSessionId: control.getSnapshot().selectedSession!, runs: { 'split-fix': delivered.runId } }] });
    expect(response.report.status, JSON.stringify(response.report)).toBe('passed');
  }, 180_000);

  it('导入加五个任务里，除了只写字的步骤，每一步都有“帮我做这一步”', () => {
    for (const task of levelTenGuide.tasks) for (const step of [...task.steps, ...levelTenGuide.repairs]) {
      if (!step.done && !step.connect && !step.trial && !step.look && step.id !== 'finish') continue;
      expect(sessionHelp(step), `${task.title} ${step.id}`).not.toBeNull();
    }
    const step = (task: number, id: string) => sessionHelp(levelTenGuide.tasks[task]!.steps.find(item => item.id === id)!);
    expect(step(3, 'stop')).toEqual({ does: 'stop', fresh: true, letter: URGENT });
    expect(step(3, 'restore')).toEqual({ does: 'calls', calls: HELPER_EXAMPLES.reader.maxModelCalls }); expect(step(3, 'again')).toEqual({ does: 'run', fresh: true, letter: URGENT });
  });

  it('认不出来的请求交给别的关；没有“派发子代理”时她自己读；帮手派活单认得出来', () => {
    const ask = (text: string, tools: string[] = []) => yearEnd({ model: 'm', tools: tools.map(name => ({ type: 'function', function: { name, parameters: { type: 'object' } } })), messages: [{ role: 'user', content: text }] });
    expect(ask('你好')).toBeUndefined();
    expect(ask(`${BOOKS}再说一句`)).toBeUndefined();
    expect(ask(BOOKS, ['read_webpage'])!.toolCalls).toEqual([{ name: 'read_webpage', arguments: { url: YEAR_END_MATERIALS[YEAR_END_SLUGS[0]!].url } }]);
    expect(ask(BOOKS, ['read_webpage', 'delegate'])!.toolCalls).toHaveLength(3);
    expect(ask(SPLIT)!.text).toContain('没有派活的工具');
    const slip = String((ask(BOOKS, ['delegate'])!.toolCalls![0]!.arguments as { task: string }).task);
    const helper = yearEnd({ model: 'm', tools: [{ type: 'function', function: { name: 'read_webpage', parameters: { type: 'object' } } }], messages: [{ role: 'system', content: '随便写的工牌' }, { role: 'user', content: slip }] });
    expect(helper!.toolCalls).toEqual([{ name: 'read_webpage', arguments: { url: YEAR_END_MATERIALS[YEAR_END_SLUGS[0]!].url } }]);
    expect(yearEnd({ model: 'm', tools: [], messages: [{ role: 'system', content: '工牌' }, { role: 'user', content: '读一本书' }] })).toBeUndefined();
  });

  it('任务 3 读书的帮手从开工到干完有五六秒，“停止”按得上；任务 1、2 还是两秒左右；测试的节奏照样不等', () => {
    const tools = ['read_webpage', 'delegate'].map(name => ({ type: 'function', function: { name, parameters: { type: 'object' } } })), ask = (messages: Message[]) => yearEnd({ model: 'm', tools, messages })!;
    /** 她收到这封信派了活，帮手从头读完一本：几次开口各等几倍、一共多少个字，照这个节奏要多久。 */
    const lasts = (letter: string, pace: ReplayPace) => {
      const slip = String((ask([{ role: 'user', content: letter }]).toolCalls![0]!.arguments as { task: string }).task), start: Message[] = [{ role: 'system', content: '工牌' }, { role: 'user', content: slip }], request = ask(start);
      const read: Message[] = [...start, { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'read_webpage', arguments: JSON.stringify(request.toolCalls![0]!.arguments) } }] }, { role: 'tool', tool_call_id: 'c1', content: JSON.stringify({ textContent: '意见簿' }) }];
      return [request, ask(read)].reduce((sum, reply) => sum + pace.firstDelayMs * (reply.slow ?? 1) + [...reply.text ?? JSON.stringify(reply.toolCalls)].length / pace.chunkCharacters * pace.chunkDelayMs, 0);
    };
    expect(lasts(BOOKS, REPLAY_PACE)).toBeLessThan(3000); expect(lasts(URGENT, REPLAY_PACE)).toBeGreaterThan(5000); expect(lasts(URGENT, REPLAY_PACE)).toBeLessThan(7000);
    // 做完任务 3 再看前面的，也不会跟着慢。
    expect(lasts(BOOKS, REPLAY_PACE)).toBeLessThan(3000); expect(lasts(URGENT, REPLAY_INSTANT)).toBe(0);
  });
});
