// "刷新即结束"：纯网页版里后端就在页面里，页面刷新或关掉，正在进行的运行就没了。
// 这里验证：那次运行记为中断，不自动重发；已经保存的记录和排队的任务都留着；
// 两个标签页同时开着时互不干扰。
import { afterEach, describe, expect, it } from 'vitest';
import { BUILD_LOOP_URLS } from '../../../packages/levels/src/build-loop';
import { sessionFeedback } from '../src/api/session-feedback';
import { sessionBrowser, sessionPage, sessionWire, until } from './local-backend-session-fixture';

const pages: Awaited<ReturnType<typeof sessionPage>>[] = [];
afterEach(async () => { for (const page of pages.splice(0).reverse()) await page.close().catch(() => undefined); });
async function open(options: Parameters<typeof sessionPage>[0]) { const page = await sessionPage(options); pages.push(page); return page; }
const gate = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

describe('第五关：刷新即结束', () => {
  it('运行到一半刷新：这次运行记为中断，不重发；排队的任务留着并暂停；之后可以手动继续', async () => {
    const held = gate(), wire = sessionWire({ beforeModel: () => wire.requests.length === 1 ? held.promise : Promise.resolve() }), browser = sessionBrowser();
    const first = await open({ wire, browser });
    const session = await first.controller.create('A', 'arithmetic');
    const configuration = await first.configure();
    const input = (await first.controller.submit('第一个任务')).input!;
    await first.controller.start(configuration, input.inputId);
    const runId = first.run()!.connection.runId;
    await until(() => wire.requests.length, count => count === 1);
    await first.controller.submit('排队的任务', 'followUp');
    // 刷新：旧页面连同它的后端一起消失，模型那边的请求没有人再等。
    await first.close(); held.resolve();

    const second = await open({ wire, browser });
    await second.controller.recover();
    const state = second.controller.getSnapshot();
    expect(state).toMatchObject({ phase: 'paused', canEdit: true, canStart: true, canDeliver: true, activeSession: null, queuePaused: true, error: null });
    expect(state.run).toMatchObject({ status: 'interrupted', connection: { runId }, checkpoint: null, consumption: null });
    expect((await second.store.readRun(runId))?.response).toMatchObject({ state: { status: 'interrupted' }, report: { runId, status: 'interrupted' } });
    expect((await second.controller.lease.read())?.ownerId ?? null).toBeNull();
    expect((await second.api.workspaceStatus(second.workspaceId)).active).toBeNull();
    // 没有重发：模型只被调用过刷新前的那一次。
    expect(wire.requests).toHaveLength(1);
    const archive = await second.store.read(second.workspaceId, session.agentSessionId);
    // 运行记录留着，状态是"中断"；后端恢复到的也是同一份。
    expect(archive.reports).toMatchObject([{ runId, status: 'interrupted' }]);
    expect(archive.reports[0]!.endedAt).not.toBeNull();
    expect((await second.api.read(second.workspaceId, session.agentSessionId)).archive.reports).toEqual(archive.reports);
    expect(archive.inputs.find(item => item.text === '第一个任务')).toMatchObject({ state: 'consumed' });
    expect(archive.inputs.find(item => item.text === '排队的任务')).toMatchObject({ kind: 'followUp', state: 'paused' });
    // 再同步几次也不会自己跑起来。
    await second.controller.synchronize(); await second.controller.synchronize();
    expect(wire.requests).toHaveLength(1);
    // 学习者手动选排队的那个任务继续。
    await second.controller.select(session.agentSessionId);
    await second.controller.continue(await second.configure(), archive.inputs.find(item => item.text === '排队的任务')!.inputId);
    const done = await second.settle(value => value.canStart && value.run?.status === 'completed');
    expect(wire.requests).toHaveLength(2);
    expect((await second.store.read(second.workspaceId, session.agentSessionId)).reports.map(report => report.status).sort()).toEqual(['completed', 'interrupted']);
    expect(done.run?.connection.runId).not.toBe(runId);
    // 再刷新一次：两份运行记录原样还在，不报错。
    const before = await second.store.read(second.workspaceId, session.agentSessionId);
    await second.close();
    const third = await open({ wire, browser });
    await third.controller.recover();
    expect(third.controller.getSnapshot()).toMatchObject({ phase: 'paused', canStart: true, run: null, error: null });
    expect((await third.store.read(third.workspaceId, session.agentSessionId)).reports).toEqual(before.reports);
    expect(wire.requests).toHaveLength(2);
  });

  it('空闲时刷新：已经保存的运行记录原样恢复，接着还能运行', async () => {
    const wire = sessionWire({ steps: [{ urls: [BUILD_LOOP_URLS.arithmetic] }, { text: '算术笔记' }, { text: '第二次的回答' }] }), browser = sessionBrowser();
    const first = await open({ wire, browser });
    const session = await first.controller.create('A', 'arithmetic');
    const runId = await first.runTask(await first.configure(), '读一下算术这一页');
    const before = await first.store.read(first.workspaceId, session.agentSessionId);
    await first.close();

    const second = await open({ wire, browser });
    await second.controller.recover();
    expect(second.controller.getSnapshot()).toMatchObject({ phase: 'paused', canStart: true, run: null, error: null });
    const restored = (await second.api.read(second.workspaceId, session.agentSessionId)).archive;
    expect(restored.reports.map(report => report.runId)).toEqual([runId]);
    expect(restored.history.unverifiableGroupIds).toEqual([]);
    expect(restored.history.groups).toEqual(before.history.groups);
    await second.runTask(await second.configure(), '再问一个问题', session.agentSessionId);
    expect((await second.store.read(second.workspaceId, session.agentSessionId)).reports).toHaveLength(2);
    // 第二次运行带着第一次的对话记录。
    expect(JSON.stringify(wire.requests.at(-1))).toContain('算术笔记');
  });

  it('启动请求刚发出就刷新：占用记录被清掉，任务还在，没有重发', async () => {
    const held = gate(), wire = sessionWire({ beforeModel: () => held.promise }), browser = sessionBrowser();
    const first = await open({ wire, browser });
    const session = await first.controller.create('A', 'arithmetic');
    const input = (await first.controller.submit('任务')).input!;
    // 只在本地记下"准备启动"，请求还没到后端，页面就没了。
    await first.controller.lease.reserve(session.agentSessionId, crypto.randomUUID());
    await first.close(); held.resolve();
    const second = await open({ wire, browser });
    await second.controller.recover();
    expect(second.controller.getSnapshot()).toMatchObject({ phase: 'paused', canStart: true, run: null });
    expect((await second.controller.lease.read())?.ownerId ?? null).toBeNull();
    expect(wire.requests).toHaveLength(0);
    expect((await second.store.read(second.workspaceId, session.agentSessionId)).inputs.find(item => item.inputId === input.inputId)).toMatchObject({ state: 'paused' });
  });
});

describe('第五关：两个标签页', () => {
  it('一个标签页在运行时，另一个只能等：不动占用记录，不能操作；运行结束后自动跟上', async () => {
    const held = gate(), wire = sessionWire({ beforeModel: () => wire.requests.length === 1 ? held.promise : Promise.resolve() }), browser = sessionBrowser();
    const a = await open({ wire, browser });
    const session = await a.controller.create('A', 'arithmetic');
    const configuration = await a.configure();
    const input = (await a.controller.submit('第一个任务')).input!;
    await a.controller.start(configuration, input.inputId);
    await until(() => wire.requests.length, count => count === 1);

    const b = await open({ wire, browser });
    await b.controller.recover();
    expect(b.controller.getSnapshot()).toMatchObject({ otherTab: true, phase: 'paused', run: null, canEdit: false, canStart: false, canDeliver: false, activeSession: session.agentSessionId, error: null });
    // 占用记录还是 A 的，A 的运行没有被打断。
    expect((await b.controller.lease.read())?.ownerId).toBe(a.controller.ownerId);
    await expect(b.controller.submitFor(session.agentSessionId, '想插一句', 'supplement')).rejects.toThrow('SESSION_OTHER_TAB');
    await expect(b.controller.stop()).rejects.toThrow('SESSION_OTHER_TAB');
    expect(sessionFeedback(new Error('SESSION_OTHER_TAB')).reason).toContain('另一个标签页');
    await b.controller.synchronize();
    expect((await a.api.workspaceStatus(a.workspaceId)).active).not.toBeNull();

    held.resolve();
    await a.settle(value => value.canStart && value.run?.status === 'completed');
    // A 放开占用以后，B 自己把结果读回来，不用学习者操作。
    const followed = await until(() => b.controller.getSnapshot(), value => !value.otherTab && value.canStart && value.phase === 'paused');
    expect(followed.error).toBeNull();
    expect(followed.archive?.reports).toHaveLength(1);
    expect((await b.api.read(b.workspaceId, session.agentSessionId)).archive.reports).toHaveLength(1);
    expect(wire.requests).toHaveLength(1);
    // B 现在可以接着用同一个会话运行。
    await b.runTask(await b.configure(), '第二个任务', session.agentSessionId);
    expect((await b.store.read(b.workspaceId, session.agentSessionId)).reports).toHaveLength(2);
  });

  it('正在运行的标签页被关掉：等着的那个标签页接手收尾，把那次运行记为中断', async () => {
    const held = gate(), wire = sessionWire({ beforeModel: () => held.promise }), browser = sessionBrowser();
    const a = await open({ wire, browser });
    await a.controller.create('A', 'arithmetic');
    const input = (await a.controller.submit('第一个任务')).input!;
    await a.controller.start(await a.configure(), input.inputId);
    const runId = a.run()!.connection.runId;
    await until(() => wire.requests.length, count => count === 1);
    const b = await open({ wire, browser });
    await b.controller.recover();
    expect(b.controller.getSnapshot()).toMatchObject({ otherTab: true, canStart: false });

    await a.close(); held.resolve();
    const state = await until(() => b.controller.getSnapshot(), value => !value.otherTab && value.canStart);
    expect(state.run).toMatchObject({ status: 'interrupted', connection: { runId } });
    expect((await b.controller.lease.read())?.ownerId ?? null).toBeNull();
    expect(wire.requests).toHaveLength(1);
  });
});
