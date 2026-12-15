// 第五关走页面里的本地后端：调度、存档、交付检查都在浏览器里。
// 页面这一侧是正式的 SessionController，所以这里同时验证了"前端的调用代码不用改"。
import { afterEach, describe, expect, it } from 'vitest';
import { VERSIONS } from '@agent-learning/contracts';
import type { SessionSubmissionResponse } from '@agent-learning/contracts';
import { BUILD_LOOP_URLS } from '../../../packages/levels/src/build-loop';
import { artifact } from '../../../tests/fixtures/level05/session-artifact';
import { HttpApiClient } from '../src/api/client';
import { WorkspaceHttpIdentity } from '../src/api/workspace-identity';
import { RunObserver } from '../src/workspace/observer';
import type { ObservationView } from '../src/workspace/observer';
import { sessionPage, sessionSolution, sessionWire, until } from './local-backend-session-fixture';

const pages: Awaited<ReturnType<typeof sessionPage>>[] = [];
afterEach(async () => { for (const page of pages.splice(0).reverse()) await page.close().catch(() => undefined); });
async function open(options: Parameters<typeof sessionPage>[0]) { const page = await sessionPage(options); pages.push(page); return page; }
const gate = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
const reports = (archive: { evidence: { envelope: { payload: { kind: string } } }[] }) => archive.evidence.filter(item => item.envelope.payload.kind === 'report');
/** A、B 两个会话各跑三次（读资料、练习、交付）要用到的模型回答。 */
const deliverySteps = (wrongB = false) => {
  const b = artifact('conditionals'); if (wrongB) b.answers[0]!.optionKey = 'A';
  return [{ urls: [BUILD_LOOP_URLS.arithmetic] }, { text: '真实算术笔记' }, { text: JSON.stringify(artifact('arithmetic')) }, { text: JSON.stringify(artifact('arithmetic', 'self-test')) }, { urls: [BUILD_LOOP_URLS.conditionals] }, { text: '真实条件分支笔记' }, { text: JSON.stringify(b) }, { text: JSON.stringify({ ...b, kind: 'self-test' }) }];
};

describe('第五关：本地后端', () => {
  it('目录和关卡接口里有第五关', async () => {
    const page = await open({ wire: sessionWire() });
    const { course } = await page.ok(`/courses/${VERSIONS.course}`);
    expect(course.levels.map((level: { id: string }) => level.id)).toContain('session-control');
    expect(course.levels).toHaveLength(5);
    expect((await page.ok('/levels/session-control/1.0.0')).level.id).toBe('session-control');
  });

  it.each([1, 2, 3, 4, 5] as const)('第 %i 轮练习的参考方案能通过预检并跑完一次', async round => {
    const wire = sessionWire({ steps: [{ text: `第 ${round} 轮的回答` }] });
    const page = await open({ wire, solution: sessionSolution(round) });
    await page.controller.create('A', 'arithmetic');
    const runId = await page.runTask(await page.configure(), '说一句话');
    expect(page.controller.getSnapshot().run).toMatchObject({ status: 'completed', connection: { runId } });
    expect((await page.store.read(page.workspaceId, page.controller.getSnapshot().selectedSession!)).reports).toMatchObject([{ runId, status: 'completed' }]);
  });

  it('页面看运行过程用的接口（报告、事件、调用内容）认得第五关的运行', async () => {
    const held = gate(), wire = sessionWire({ steps: [{ urls: [BUILD_LOOP_URLS.arithmetic] }, { text: '算术笔记' }], beforeModel: () => wire.requests.length === 1 ? held.promise : Promise.resolve() });
    const page = await open({ wire });
    await page.controller.create('A', 'arithmetic');
    const input = (await page.controller.submit('读一下算术这一页')).input!;
    await page.controller.start(await page.configure(), input.inputId);
    const runId = page.run()!.connection.runId;
    // 和第五关页面一样：用页面的接口客户端和 RunObserver 去看这次运行。
    const client = new HttpApiClient(page.workspace.secrets, page.transport, new WorkspaceHttpIdentity(), { read: () => undefined, write: () => undefined });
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

  it('一次运行从启动到结束：记录存进浏览器，证据不签名', async () => {
    const wire = sessionWire({ steps: [{ urls: [BUILD_LOOP_URLS.arithmetic] }, { text: '算术笔记' }] });
    const page = await open({ wire });
    await page.controller.create('A', 'arithmetic');
    const runId = await page.runTask(await page.configure(), '读一下算术这一页');
    const state = page.controller.getSnapshot();
    expect(state).toMatchObject({ canEdit: true, canStart: true, canDeliver: true, activeSession: null });
    expect(state.run).toMatchObject({ status: 'completed' });
    expect(wire.requests).toHaveLength(2); expect(wire.toolRequests).toHaveLength(1);
    const archive = await page.store.read(page.workspaceId, state.selectedSession!);
    expect(archive.reports.map(report => report.runId)).toEqual([runId]);
    expect(reports(archive)).toHaveLength(1);
    for (const item of archive.evidence) expect(item.envelope).toMatchObject({ algorithm: 'none', keyId: 'unsigned', payload: { origin: 'test' } });
    expect((await page.api.workspaceStatus(page.workspaceId)).active).toBeNull();
    expect(page.backend.active()).toBe(false);
  });

  it('运行期间：后端报告"有运行在进行"，第 1–4 关不能启动，模型连接不能换', async () => {
    const held = gate(), wire = sessionWire({ beforeModel: () => held.promise });
    const page = await open({ wire });
    await page.controller.create('A', 'arithmetic');
    const input = (await page.controller.submit('任务')).input!;
    await page.controller.start(await page.configure(), input.inputId);
    try {
      await until(() => wire.requests.length, count => count === 1);
      expect(page.backend.active()).toBe(true);
      expect(page.controller.getSnapshot()).toMatchObject({ canEdit: false, canStart: false, canDeliver: false });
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
    await page.controller.create('A', 'arithmetic');
    const input = (await page.controller.submit('第一个任务')).input!;
    await page.controller.start(await page.configure(), input.inputId);
    await until(() => wire.requests.length, count => count === 1);
    await page.controller.submit('排队的任务', 'followUp');
    await page.controller.stop(); held.resolve();
    const state = await page.settle();
    expect(state.run).toMatchObject({ status: 'cancelled' }); expect(state.queuePaused).toBe(true);
    expect(wire.requests).toHaveLength(1);
    const archive = await page.store.read(page.workspaceId, state.selectedSession!);
    expect(archive.inputs.find(item => item.text === '排队的任务')).toMatchObject({ kind: 'followUp', state: 'paused' });
  });

  it('排队：一次运行结束后自动接着跑排队的任务，排队最多 3 个', async () => {
    const held = gate(), wire = sessionWire({ beforeModel: () => held.promise });
    const page = await open({ wire });
    await page.controller.create('A', 'arithmetic');
    const input = (await page.controller.submit('第一个任务')).input!;
    await page.controller.start(await page.configure(), input.inputId);
    await until(() => wire.requests.length, count => count === 1);
    for (let n = 1; n <= 3; n++) await page.controller.submit(`排队 ${n}`, 'followUp');
    await expect(page.controller.submit('第四个', 'followUp')).rejects.toThrow();
    held.resolve();
    const state = await page.settle(value => value.canStart && value.run?.status === 'completed');
    expect(wire.requests).toHaveLength(4);
    const archive = await page.store.read(page.workspaceId, state.selectedSession!);
    expect(archive.reports).toHaveLength(4);
    // 被拒绝的第四个只留在本地当草稿，后端没有收下它。
    expect(archive.inputs.filter(item => item.kind === 'followUp').map(item => [item.text, item.state]).sort()).toEqual([['排队 1', 'consumed'], ['排队 2', 'consumed'], ['排队 3', 'consumed'], ['第四个', 'pendingSubmit']]);
    expect((await page.api.read(page.workspaceId, state.selectedSession!)).archive.inputs.filter(item => item.kind === 'followUp')).toHaveLength(3);
  });

  it('补充：运行中途提交的补充，在下一次模型调用之前生效', async () => {
    const first = gate(), wire = sessionWire({ steps: [{ urls: [BUILD_LOOP_URLS.arithmetic] }, { text: '带上补充的回答' }], beforeTool: () => first.promise });
    const page = await open({ wire });
    await page.controller.create('A', 'arithmetic');
    const input = (await page.controller.submit('任务')).input!;
    await page.controller.start(await page.configure(), input.inputId);
    await until(() => wire.toolRequests.length, count => count === 1);
    await page.controller.submit('请顺便讲讲取余', 'supplement');
    first.resolve();
    await page.settle(value => value.canStart && value.run?.status === 'completed');
    expect(wire.requests).toHaveLength(2);
    expect(JSON.stringify(wire.requests[1])).toContain('请顺便讲讲取余');
    expect(JSON.stringify(wire.requests[0])).not.toContain('请顺便讲讲取余');
  });

  it('交付：A、B 两个会话都完成后检查通过；检查只读已有记录，不再调用模型', async () => {
    const wire = sessionWire({ steps: deliverySteps() });
    const page = await open({ wire });
    const a = await page.controller.create('A', 'arithmetic'), b = await page.controller.create('B', 'conditionals');
    const configurationA = await page.configure('arithmetic'), configurationB = await page.configure('conditionals');
    expect(configurationB.configurationFingerprint).toBe(configurationA.configurationFingerprint);
    await page.runTask(configurationA, '实际资料/练习任务', a.agentSessionId);
    const ae = await page.runTask(configurationA, '实际资料/练习任务', a.agentSessionId), af = await page.runTask(configurationA, '实际资料/练习任务', a.agentSessionId);
    await page.runTask(configurationB, '实际资料/练习任务', b.agentSessionId);
    const be = await page.runTask(configurationB, '实际资料/练习任务', b.agentSessionId), bf = await page.runTask(configurationB, '实际资料/练习任务', b.agentSessionId);
    const modelCalls = wire.requests.length, toolCalls = wire.toolRequests.length;
    const body = { schemaVersion: '1.0.0' as const, workspaceId: page.workspaceId, commandId: crypto.randomUUID(), configurationFingerprint: configurationA.configurationFingerprint, arithmetic: { agentSessionId: a.agentSessionId, exerciseRunId: ae, finalRunId: af }, conditionals: { agentSessionId: b.agentSessionId, exerciseRunId: be, finalRunId: bf } };
    const response = await page.ok<SessionSubmissionResponse>('/submissions', body);
    expect(response.report.status, JSON.stringify(response.report)).toBe('passed');
    expect(response.evaluationReport?.conclusion).toBe('passed');
    expect(wire.requests).toHaveLength(modelCalls); expect(wire.toolRequests).toHaveLength(toolCalls);
    expect(await page.ok(`/submissions/${response.snapshot.submissionId}?workspaceId=${page.workspaceId}`)).toEqual(response);
    expect(await page.ok('/submissions', body)).toEqual(response);
  }, 60_000);

  it('交付：B 的公开题答错时不通过；只重做 B 就能通过，A 的记录接着用', async () => {
    const fixedB = [JSON.stringify(artifact('conditionals')), JSON.stringify(artifact('conditionals', 'self-test'))];
    const wire = sessionWire({ steps: [...deliverySteps(true), ...fixedB.map(text => ({ text }))] });
    const page = await open({ wire });
    const a = await page.controller.create('A', 'arithmetic'), b = await page.controller.create('B', 'conditionals');
    const configuration = await page.configure();
    await page.runTask(configuration, '任务', a.agentSessionId);
    const ae = await page.runTask(configuration, '任务', a.agentSessionId), af = await page.runTask(configuration, '任务', a.agentSessionId);
    await page.runTask(configuration, '任务', b.agentSessionId);
    const be = await page.runTask(configuration, '任务', b.agentSessionId), bf = await page.runTask(configuration, '任务', b.agentSessionId);
    const body = { schemaVersion: '1.0.0' as const, workspaceId: page.workspaceId, commandId: crypto.randomUUID(), configurationFingerprint: configuration.configurationFingerprint, arithmetic: { agentSessionId: a.agentSessionId, exerciseRunId: ae, finalRunId: af }, conditionals: { agentSessionId: b.agentSessionId, exerciseRunId: be, finalRunId: bf } };
    const first = await page.ok<SessionSubmissionResponse>('/submissions', body);
    expect(first.report.status).toBe('not_passed'); expect(first.report.arithmetic.status).toBe('passed'); expect(first.report.conditionals.status).toBe('not_passed');
    const exerciseRunId = await page.runTask(configuration, '任务', b.agentSessionId), finalRunId = await page.runTask(configuration, '任务', b.agentSessionId);
    const repaired = await page.ok<SessionSubmissionResponse>('/submissions', { ...body, commandId: crypto.randomUUID(), conditionals: { agentSessionId: b.agentSessionId, exerciseRunId, finalRunId } });
    expect(repaired.report.status, JSON.stringify(repaired.report)).toBe('passed');
  }, 60_000);

  it('交付只认真实来源：体验模式（来源 test）的记录过不了正式的交付检查', async () => {
    const wire = sessionWire({ steps: deliverySteps() });
    const page = await open({ wire, requiredOrigin: 'real' });
    const a = await page.controller.create('A', 'arithmetic'), b = await page.controller.create('B', 'conditionals');
    const configuration = await page.configure();
    await page.runTask(configuration, '任务', a.agentSessionId);
    const ae = await page.runTask(configuration, '任务', a.agentSessionId), af = await page.runTask(configuration, '任务', a.agentSessionId);
    await page.runTask(configuration, '任务', b.agentSessionId);
    const be = await page.runTask(configuration, '任务', b.agentSessionId), bf = await page.runTask(configuration, '任务', b.agentSessionId);
    const response = await page.transport('/api/v1/submissions', { method: 'POST', body: JSON.stringify({ schemaVersion: '1.0.0', workspaceId: page.workspaceId, commandId: crypto.randomUUID(), configurationFingerprint: configuration.configurationFingerprint, arithmetic: { agentSessionId: a.agentSessionId, exerciseRunId: ae, finalRunId: af }, conditionals: { agentSessionId: b.agentSessionId, exerciseRunId: be, finalRunId: bf } }) });
    const body = await response.json();
    expect(response.status === 200 ? body.report.status : body.error.code).not.toBe('passed');
  }, 60_000);
});
