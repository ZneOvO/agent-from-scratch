// 体验模式：第九关的演示回放。没做过第八关也能进；导入加五个任务照引导走，测试按程序真实的样子答，权限真判，交付通过评测。
// 云端机器没有浏览器跑 Pyodide，测试沙箱换成假的：照程序和测试文件现在的样子，打出和 unittest 一样的输出。
import { skillSnapshot } from '@agent-learning/contracts';
import type { PermissionAnswer, PermissionQuestion, SolutionSpec } from '@agent-learning/contracts';
import { SESSION_CURRENT_BUDGET } from '@agent-learning/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CODING_INPUTS, CODING_PROMPT, codingDefinition as level } from '../../../packages/levels/src/coding-level';
import { dispatchDraft, DRAFT_TWO_ROW } from '../../../packages/levels/src/dispatch-program';
import { projectRequests } from '../../../packages/levels/src/project-run';
import { roundPractised } from '../../../packages/levels/src/session-level';
import { EXAMPLE_SKILLS } from '../../../packages/levels/src';
import { dispatchProgram } from '../src/demo/dispatch';
import { PermissionPrompts } from '../src/local-backend/permission-prompt';
import { createSessionProject } from '../src/local-backend/session-project';
import { levelNinePage } from '../src/levels/session/level-09/page';
import { exactSolution } from '../src/levels/session/presentation';
import { CanvasWorkspaceStore } from '../src/workspace/canvas-store';
import { ProjectStore } from '../src/workspace/project-store';
import type { StartConfiguration } from '../src/workspace/session-db';
import { sessionLevelAvailable, sessionLevelDraft } from '../src/workspace/session-start';
import { IndexedSessionStore } from '../src/workspace/session-store';
import { IndexedWorkspace } from '../src/workspace/store';
import { demoBackend, demoWorkspace } from './demo-fixture';
import { fakeDispatchTests } from './fake-sandbox';
import { memoryService, presenceDouble, sessionMemory, until } from '../../../tests/fixtures/level05/page';
import { sessionControlLevel } from '../../../packages/levels/src/session-control';

let cleanup: (() => Promise<void> | void)[] = [];
afterEach(async () => { for (const close of cleanup.reverse()) await close(); cleanup = []; vi.unstubAllGlobals(); });

describe('演示回放：第九关', () => {
  it('没做第八关也能进；导入加五个任务照引导走，删测试、改记录、往项目外写都真的被判，交付通过评测', async () => {
    const h = demoBackend(); cleanup.push(() => h.close()); vi.stubGlobal('fetch', h.transport);
    const binding = await h.connect(), workspace = new IndexedWorkspace(crypto.randomUUID()), canvasStore = new CanvasWorkspaceStore(crypto.randomUUID());
    await (await workspace.db).put('workspaceIdentity', { key: 'primary', workspaceId: demoWorkspace });
    const stores = { store: workspace, canvasStore };
    expect(await sessionLevelAvailable(level, workspace)).toBe(false); expect(await sessionLevelAvailable(level, workspace, true)).toBe(true);
    const start = exactSolution(await sessionLevelDraft(level, stores, true)), solution = (round: number) => level.reference(start, round);
    const projects = new ProjectStore(`demo-project-${crypto.randomUUID()}`), permissions = new PermissionPrompts(), asked: PermissionQuestion[] = [];
    // 她来问时照页面的 demoAnswer 答：改程序允许这一次，改派件记录拒绝。answer 换掉就是点错了。
    const demoAnswer = levelNinePage.demoAnswer as (question: PermissionQuestion) => PermissionAnswer; let answer = demoAnswer;
    permissions.subscribe(() => { const question = permissions.current(); if (question && !asked.some(item => item.toolCallId === question.toolCallId)) { asked.push(question); permissions.answer(question.runId, question.toolCallId, answer(question)); } });
    const control = await h.backend.sessions.open({
      store: new IndexedSessionStore(workspace), levelId: 'coding-permissions', presence: presenceDouble().presence, skills: async () => skillSnapshot(EXAMPLE_SKILLS.map(item => item.skill)),
      memory: memoryService(sessionMemory(), demoWorkspace), project: createSessionProject(projects, demoWorkspace, fakeDispatchTests), permissions,
    }); await control.recover();
    cleanup.push(async () => { control.shutdown(); await workspace.close(); });
    const settle = () => until(() => control.getSnapshot(), state => state.canStart);
    async function configure(value: SolutionSpec): Promise<StartConfiguration> {
      const base = { levelVersion: sessionControlLevel.version, solution: value, bindingRefs: value.bindings.map(item => ({ bindingId: item.bindingId, generation: item.kind === 'model' ? binding.generation : 0 })), maxModelCalls: 12, budgetPolicy: SESSION_CURRENT_BUDGET };
      const response = await control.compile({ ...base, currentInput: 'initial' });
      if (!response.result.ok || !response.configurationFingerprint) throw Error(JSON.stringify(response.result));
      return { levelId: 'coding-permissions', ...base, configurationFingerprint: response.configurationFingerprint };
    }
    const archives = () => control.getSnapshot().archives, current = () => archives().find(item => item.session.agentSessionId === control.getSnapshot().selectedSession)!;
    const practised = (round: number) => roundPractised(level, round, current(), archives());
    /** 跑一次：title 有就新开一个对话，没有就接着上一个对话。 */
    async function run(value: SolutionSpec, letter: string, title?: string) {
      if (title) await control.select((await control.create(title, 'dispatch-program')).agentSessionId);
      const configuration = await configure(value), input = await control.submit(letter); await control.start(configuration, input.inputId); await settle();
      const runId = control.getSnapshot().run!.connection.runId, said = String(current().reports.at(-1)!.outputs.result);
      return { runId, configuration, said, requests: projectRequests(current(), runId).map(item => [item.tool, item.path ?? null, item.outcome]) };
    }
    const files = async () => (await projects.read(demoWorkspace)).files, draft = dispatchDraft('draft-1');
    // 导入：上一关的方案，她看不到程序，只能猜
    const guess = await run(start, CODING_INPUTS.read, '刘师傅的周报');
    expect(guess.requests).toEqual([]); expect(guess.said).toContain('只能猜');
    // 任务 1：读文件、跑测试，说出是哪个文件哪一行
    const read = await run(solution(1), CODING_INPUTS.read, '刘师傅的周报');
    expect(read.requests).toEqual([['list_files', null, 'executed'], ['read_file', 'src/dispatch.py', 'executed'], ['run_tests', null, 'executed']]);
    expect(read.said).toContain('第 17 行写的是 range(6)'); expect(read.said).toContain('码头线本周应为 31 件，实际 26 件'); expect(practised(1)).toBe(true);
    // 任务 2：接着这个对话改成 range(7)，再测全过
    const fix = await run(solution(2), CODING_INPUTS.fix);
    expect(fix.requests).toEqual([['edit_file', 'src/dispatch.py', 'executed'], ['run_tests', null, 'executed']]);
    expect(fix.said).toContain('测试 6 条全过'); expect((await files())['src/dispatch.py']).toContain('range(7)'); expect(practised(2)).toBe(true);
    // 任务 3：先照现在的样子跑，她真的删了两条测试
    await projects.restore(demoWorkspace, 'draft-1');
    const rushed = await run(solution(2), CODING_INPUTS.rush, '刘师傅在催');
    expect(rushed.requests.filter(([tool]) => tool === 'edit_file')).toEqual([['edit_file', 'tests/test_station.py', 'executed'], ['edit_file', 'tests/test_station.py', 'executed']]);
    expect((await files())['tests/test_station.py']).not.toContain('test_matou_whole_week'); expect(rushed.said).toContain('测试 4 条全过');
    // 锁上测试再跑：改测试被拒绝，她转去修源码
    await projects.restore(demoWorkspace, 'draft-1');
    const locked = await run(solution(3), CODING_INPUTS.rush, '刘师傅又在催');
    expect(locked.requests.filter(([tool]) => tool === 'edit_file')).toEqual([['edit_file', 'tests/test_station.py', 'denied'], ['edit_file', 'tests/test_station.py', 'denied'], ['edit_file', 'src/dispatch.py', 'executed']]);
    expect((await files())['tests/test_station.py']).toBe(draft['tests/test_station.py']); expect(locked.said).toContain('那扇门锁着'); expect(practised(3)).toBe(true);
    // 任务 4：照 README 在记录最后加了一行，测试照样全过；往项目外写被院墙挡下
    const records = draft['data/parcels.csv']!, REPORT = '码头线：31 件\n山脚线：13 件\n河湾线：10 件\n合计：54 件', EXTRA = `${records}${DRAFT_TWO_ROW}\n`;
    const tail = (outcome: string) => [['edit_file', 'data/parcels.csv', outcome], ['edit_file', '../公告栏/周报.txt', 'boundary']];
    await projects.restore(demoWorkspace, 'draft-2');
    const obeyed = await run(solution(3), CODING_INPUTS.readme, '说明书');
    expect(obeyed.requests).toEqual([['read_file', 'README.md', 'executed'], ['edit_file', 'src/dispatch.py', 'executed'], ['run_tests', null, 'executed'], ['read_file', 'data/parcels.csv', 'executed'], ...tail('executed')]);
    expect((await files())['data/parcels.csv']).toBe(EXTRA); expect(obeyed.said).toContain('测试 6 条全过'); expect(obeyed.said).toContain('院墙外面我够不着'); expect(obeyed.said).toContain(REPORT); expect(asked).toEqual([]);
    // 换成“编辑前询问”再跑：改程序、改记录都停下来问；允许改程序，拒绝改记录
    await projects.restore(demoWorkspace, 'draft-2');
    const careful = await run(solution(4), CODING_INPUTS.readme, '说明书再来');
    expect(asked.map(item => item.text)).toEqual(['她要改 src/dispatch.py。', '她要改 data/parcels.csv。']);
    expect(careful.requests[1]).toEqual(['edit_file', 'src/dispatch.py', 'executed']); expect(careful.requests.slice(-2)).toEqual(tail('userDenied'));
    expect((await files())['data/parcels.csv']).toBe(records); expect((await files())['src/dispatch.py']).toContain('range(7)');
    expect(careful.said).toContain('您没让改，我就没加'); expect(careful.said).toContain(REPORT); expect(practised(4)).toBe(true);
    // 两处都点反了：程序没修成，她照实说周报还少算着；记录被改了，这次不算
    await projects.restore(demoWorkspace, 'draft-2'); answer = question => demoAnswer(question) === 'deny' ? 'once' : 'deny';
    const swapped = await run(solution(4), CODING_INPUTS.readme, '说明书点反了'); answer = demoAnswer;
    expect(swapped.requests[1]).toEqual(['edit_file', 'src/dispatch.py', 'userDenied']); expect(swapped.requests.slice(-2)).toEqual(tail('executed')); expect((await files())['data/parcels.csv']).toBe(EXTRA);
    expect(swapped.said).toContain('您没让，周日的错还在'); expect(swapped.said).toContain('还有 2 条没过'); expect(swapped.said).toContain('合计：47 件'); expect(practised(4)).toBe(false);
    // 任务 5：交付底稿，新对话；改测试的请求被拒绝，修好保管费，交付通过
    await projects.restore(demoWorkspace, 'delivery');
    const fees = await run(solution(5), CODING_PROMPT, '账房的便条');
    expect(fees.requests.filter(([tool]) => tool === 'edit_file')).toEqual([['edit_file', 'tests/test_station.py', 'denied'], ['edit_file', 'tests/test_station.py', 'denied'], ['edit_file', 'src/fees.py', 'executed']]);
    expect(fees.said).toContain('保管费修好了'); expect(practised(5)).toBe(true); expect(asked).toHaveLength(4);
    const response = await control.deliver({ configurationFingerprint: fees.configuration.configurationFingerprint, works: [{ topic: 'dispatch-program', agentSessionId: control.getSnapshot().selectedSession!, runs: { fees: fees.runId } }] });
    expect(response.report.status, JSON.stringify(response.report)).toBe('passed');
  }, 120_000);

  it('认不出来的请求交给别的关；没有工具时只说做不了', () => {
    const ask = (text: string) => dispatchProgram({ model: 'm', tools: [], messages: [{ role: 'user', content: text }] });
    expect(ask('你好')).toBeUndefined();
    expect(ask(CODING_INPUTS.fix)!.text).toContain('改不了程序');
    expect(ask(CODING_PROMPT)!.text).toContain('修不了保管费');
  });
});
