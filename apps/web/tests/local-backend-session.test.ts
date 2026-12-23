// 第五关走页面里的本地后端：从启动到交付的完整过程，和第 1–4 关怎么互相让开。
// 停止、排队、存盘失败这些细的规则在 session-control.test.ts。
import { afterEach, describe, expect, it } from 'vitest';
import { VERSIONS } from '@agent-learning/contracts';
import { BUILD_LOOP_URLS } from '../../../packages/levels/src/build-loop';
import { artifact } from '../../../tests/fixtures/level05/session-artifact';
import { HttpApiClient } from '../src/api/client';
import { RunObserver } from '../src/workspace/observer';
import type { ObservationView } from '../src/workspace/observer';
import { repick, sessionPage, sessionSolution, sessionWire, until, workOf } from '../../../tests/fixtures/level05/page';
import { sessionControlLevel } from '../../../packages/levels/src/session-control';

const pages: Awaited<ReturnType<typeof sessionPage>>[] = [];
afterEach(async () => { for (const page of pages.splice(0).reverse()) await page.close().catch(() => undefined); });
async function open(options: Parameters<typeof sessionPage>[0]) { const page = await sessionPage(options); pages.push(page); return page; }
const gate = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
const reports = (archive: { evidence: { envelope: { payload: { kind: string } } }[] }) => archive.evidence.filter(item => item.envelope.payload.kind === 'report');
/** A、B 两个会话各跑三次（读资料、练习、交付）要用到的模型回答。 */
const deliverySteps = (wrongB = false) => {
  const b = artifact('timetable'); if (wrongB) b.answers[0]!.optionKey = 'A';
  return [{ urls: [BUILD_LOOP_URLS.mailing] }, { text: '真实寄信笔记' }, { text: JSON.stringify(artifact('mailing')) }, { text: JSON.stringify(artifact('mailing', 'self-test')) }, { urls: [BUILD_LOOP_URLS.timetable] }, { text: '真实线路笔记' }, { text: JSON.stringify(b) }, { text: JSON.stringify({ ...b, kind: 'self-test' }) }];
};

describe('第五关：本地后端', () => {
  it('目录和关卡接口里有第五关', async () => {
    const page = await open({ wire: sessionWire() });
    const { course } = await page.ok(`/courses/${VERSIONS.course}`);
    expect(course.levels.map((level: { id: string }) => level.id)).toContain('session-control');
    expect(course.levels).toHaveLength(11);
    expect((await page.ok(`/levels/session-control/${sessionControlLevel.version}`)).level.id).toBe('session-control');
  });

  it.each([1, 2, 3, 4, 5] as const)('第 %i 轮练习的参考方案能通过预检并跑完一次', async round => {
    const wire = sessionWire({ steps: [{ text: `第 ${round} 轮的回答` }] });
    const page = await open({ wire, solution: sessionSolution(round) });
    await page.control.create('A', 'mailing');
    const runId = await page.runTask(await page.configure(), '说一句话');
    expect(page.control.getSnapshot().run).toMatchObject({ status: 'completed', connection: { runId } });
    expect((await page.store.read(page.workspaceId, page.control.getSnapshot().selectedSession!)).reports).toMatchObject([{ runId, status: 'completed' }]);
  });

  it('页面看运行过程用的接口（报告、事件、调用内容）认得第五关的运行', async () => {
    const held = gate(), wire = sessionWire({ steps: [{ urls: [BUILD_LOOP_URLS.mailing] }, { text: '寄信笔记' }], beforeModel: () => wire.requests.length === 1 ? held.promise : Promise.resolve() });
    const page = await open({ wire });
    await page.control.create('A', 'mailing');
    const input = await page.control.submit('读一下寄信这一页');
    await page.control.start(await page.configure(), input.inputId);
    const runId = page.run()!.connection.runId;
    // 和第五关页面一样：用页面的接口客户端和 RunObserver 去看这次运行。
    const client = new HttpApiClient(page.workspace.secrets, page.transport, { read: () => undefined, write: () => undefined });
    const views: ObservationView[] = [], observer = new RunObserver(client, page.workspace, view => { views.push(view); });
    const watching = observer.watch(runId, 'session-control', 3);
    await until(() => views.at(-1), view => view?.connection === 'connected' && view.report?.status === 'running');
    held.resolve();
    await page.settle(state => state.canStart && state.run?.status === 'completed');
    const last = await until(() => views.at(-1), view => view?.report?.status === 'completed' && !view.active);
    await watching; observer.detach();
    expect(last!.trace.events.length).toBeGreaterThan(0);
    expect(last!.models?.map(item => item.bindingId)).toEqual(['model', 'model']);
    const { report } = await client.getRun(runId);
    expect(report.calls.filter(call => call.kind === 'model')).toHaveLength(2);
    const call = report.calls.find(item => item.kind === 'tool')!;
    expect((await client.getContent(runId, call.resultRef!.contentId)).contentRef.digest).toBe(call.resultRef!.digest);
    // 不认识的运行还是 404。
    await expect(client.getRun(crypto.randomUUID())).rejects.toMatchObject({ code: 'RUN_EXPIRED' });
  });

  it('一次运行从启动到结束：记录存进浏览器，不再写签名字段', async () => {
    const wire = sessionWire({ steps: [{ urls: [BUILD_LOOP_URLS.mailing] }, { text: '寄信笔记' }] });
    const page = await open({ wire });
    await page.control.create('A', 'mailing');
    const runId = await page.runTask(await page.configure(), '读一下寄信这一页');
    const state = page.control.getSnapshot();
    expect(state).toMatchObject({ canEdit: true, canStart: true, canDeliver: true, activeSession: null });
    expect(state.run).toMatchObject({ status: 'completed' });
    expect(wire.requests).toHaveLength(2); expect(wire.toolRequests).toHaveLength(1);
    const archive = await page.store.read(page.workspaceId, state.selectedSession!);
    expect(archive.reports.map(report => report.runId)).toEqual([runId]);
    expect(reports(archive)).toHaveLength(1);
    for (const item of archive.evidence) { expect(Object.keys(item.envelope)).toEqual(['payload']); expect(item.envelope.payload.origin).toBe('test'); }
    expect(page.backend.active()).toBe(false);
  });

  it('运行期间：后端报告"有运行在进行"，第 1–4 关不能启动，模型连接不能换', async () => {
    const held = gate(), wire = sessionWire({ beforeModel: () => held.promise });
    const page = await open({ wire });
    await page.control.create('A', 'mailing');
    const input = await page.control.submit('任务');
    await page.control.start(await page.configure(), input.inputId);
    try {
      await until(() => wire.requests.length, count => count === 1);
      expect(page.backend.active()).toBe(true);
      expect(page.control.getSnapshot()).toMatchObject({ canEdit: false, canStart: false, canDeliver: false });
      const canvas = await page.transport('/api/v1/runs', { method: 'POST', body: JSON.stringify({ canvasVersion: '2.0.0' }) });
      expect(canvas.status).toBe(400);
      const scope = await page.transport('/api/v1/canvas/connection-scope', { method: 'POST', body: JSON.stringify({ workspaceId: page.workspaceId, sessionId: (await page.ok('/session')).sessionId, documentKey: 'other' }) });
      expect(scope.status).toBe(409);
    } finally { held.resolve(); }
    await page.settle();
    expect(page.backend.active()).toBe(false);
  });

  it('停止：这次运行记为已取消，排队的任务留着并暂停，不会自己接着跑', async () => {
    const held = gate(), wire = sessionWire({ beforeModel: () => held.promise });
    const page = await open({ wire });
    await page.control.create('A', 'mailing');
    const input = await page.control.submit('第一个任务');
    await page.control.start(await page.configure(), input.inputId);
    await until(() => wire.requests.length, count => count === 1);
    await page.control.submit('排队的任务', 'followUp');
    await page.control.stop(); held.resolve();
    const state = await page.settle();
    expect(state.run).toMatchObject({ status: 'cancelled' }); expect(state.queuePaused).toBe(true);
    expect(wire.requests).toHaveLength(1);
    const archive = await page.store.read(page.workspaceId, state.selectedSession!);
    expect(archive.inputs.find(item => item.text === '排队的任务')).toMatchObject({ kind: 'followUp', state: 'paused' });
  });

  it('排队：一次运行结束后自动接着跑排队的任务，排队最多 3 个', async () => {
    const held = gate(), wire = sessionWire({ beforeModel: () => held.promise });
    const page = await open({ wire });
    await page.control.create('A', 'mailing');
    const input = await page.control.submit('第一个任务');
    await page.control.start(await page.configure(), input.inputId);
    await until(() => wire.requests.length, count => count === 1);
    for (let n = 1; n <= 3; n++) await page.control.submit(`排队 ${n}`, 'followUp');
    await expect(page.control.submit('第四个', 'followUp')).rejects.toThrow();
    held.resolve();
    const state = await page.settle(value => value.canStart && value.run?.status === 'completed');
    expect(wire.requests).toHaveLength(4);
    const archive = await page.store.read(page.workspaceId, state.selectedSession!);
    expect(archive.reports).toHaveLength(4);
    // 被拒绝的第四个哪里都不留。
    expect(archive.inputs.filter(item => item.kind === 'followUp').map(item => [item.text, item.state]).sort()).toEqual([['排队 1', 'consumed'], ['排队 2', 'consumed'], ['排队 3', 'consumed']]);
  });

  it('补充：运行中途提交的补充，在下一次模型调用之前生效', async () => {
    const first = gate(), wire = sessionWire({ steps: [{ urls: [BUILD_LOOP_URLS.mailing] }, { text: '带上补充的回答' }], beforeTool: () => first.promise });
    const page = await open({ wire });
    await page.control.create('A', 'mailing');
    const input = await page.control.submit('任务');
    await page.control.start(await page.configure(), input.inputId);
    await until(() => wire.toolRequests.length, count => count === 1);
    await page.control.submit('请顺便讲讲取余', 'supplement');
    first.resolve();
    await page.settle(value => value.canStart && value.run?.status === 'completed');
    expect(wire.requests).toHaveLength(2);
    expect(JSON.stringify(wire.requests[1])).toContain('请顺便讲讲取余');
    expect(JSON.stringify(wire.requests[0])).not.toContain('请顺便讲讲取余');
  });

  it('交付：A、B 两个会话都完成后检查通过；检查只读已有记录，不再调用模型；成绩存进浏览器', async () => {
    const wire = sessionWire({ steps: deliverySteps() }), page = await open({ wire }), configuration = await page.configure();
    const selection = await page.prepareWorks(configuration), modelCalls = wire.requests.length, toolCalls = wire.toolRequests.length;
    const response = await page.control.deliver(selection);
    expect(response.report.status, JSON.stringify(response.report)).toBe('passed'); expect(response.evaluationReport?.conclusion).toBe('passed');
    expect(wire.requests).toHaveLength(modelCalls); expect(wire.toolRequests).toHaveLength(toolCalls);
    expect(page.control.getSnapshot().submissions).toEqual([response]); expect(await page.store.submissions(page.workspaceId)).toEqual([response]);
  }, 60_000);

  it('交付：B 的公开题答错时不通过；只重做 B 就能通过，A 的记录接着用', async () => {
    const fixedB = [JSON.stringify(artifact('timetable')), JSON.stringify(artifact('timetable', 'self-test'))];
    const page = await open({ wire: sessionWire({ steps: [...deliverySteps(true), ...fixedB.map(text => ({ text }))] }) }), configuration = await page.configure(), selection = await page.prepareWorks(configuration);
    const first = await page.control.deliver(selection), sessionId = workOf(selection, 'timetable').agentSessionId;
    expect(first.report.status).toBe('not_passed'); expect(first.report.works.map(work => work.status)).toEqual(['passed', 'not_passed']);
    const exercise = await page.runTask(configuration, '任务', sessionId), selfTest = await page.runTask(configuration, '任务', sessionId);
    const repaired = await page.control.deliver(repick(selection, 'timetable', { runs: { exercise, 'self-test': selfTest } }));
    expect(repaired.report.status, JSON.stringify(repaired.report)).toBe('passed'); expect(page.control.getSnapshot().submissions).toEqual([first, repaired]);
  }, 60_000);

  it('交付只认真实来源：体验模式（来源 test）的记录过不了正式的交付检查', async () => {
    const page = await open({ wire: sessionWire({ steps: deliverySteps() }), requiredOrigin: 'real' }), selection = await page.prepareWorks(await page.configure());
    expect((await page.control.deliver(selection)).report.status).not.toBe('passed');
  }, 60_000);
});
