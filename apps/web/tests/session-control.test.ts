// 会话控制的规则：谁先谁后、什么时候停、存盘失败怎么办、刷新和旧存档怎么接上。
// 页面、存储、运行引擎都是正式代码，只有模型和网页是假线路。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readArtifacts } from '../src/levels/session/level-05/page';
import { BUILD_LOOP_URLS } from '../../../packages/levels/src/build-loop';
import { artifact } from '../../../tests/fixtures/level05/session-artifact';
import { gate, sessionBrowser, sessionPage, sessionWire, tick, until } from '../../../tests/fixtures/level05/page';
import type { SessionPage } from '../../../tests/fixtures/level05/page';

const pages: SessionPage[] = [];
afterEach(async () => { vi.restoreAllMocks(); for (const page of pages.splice(0).reverse()) await page.close().catch(() => undefined); });
async function open(options: Parameters<typeof sessionPage>[0]) { const page = await sessionPage(options); pages.push(page); return page; }
const full = () => new DOMException('full', 'QuotaExceededError');
const inputs = (page: SessionPage) => Object.fromEntries(page.archive().inputs.map(input => [input.text, input.state]));

describe('停止和接着做下一任务', () => {
  it('正在启动时点停止：模型一次都不调用，工作区空出来，输入还在', async () => {
    const preparing = gate(), reached = gate(), wire = sessionWire();
    const page = await open({ wire, hooks: { beforePrepared: async () => { reached.release(); await preparing.wait; } } });
    await page.control.create('A', 'mailing'); const input = await page.control.submit('任务');
    const starting = page.control.start(await page.configure(), input.inputId); await reached.wait;
    expect(page.control.getSnapshot()).toMatchObject({ phase: 'starting', canEdit: false });
    await page.control.stop(); preparing.release(); await starting;
    expect(page.control.getSnapshot()).toMatchObject({ canStart: true, run: null, error: null }); expect(wire.requests).toHaveLength(0);
    expect(inputs(page)).toEqual({ 任务: 'paused' });
  });
  it('运行刚结束、记录还没存好时点停止：不再自动接着做', async () => {
    const saving = gate(), reached = gate(), held = gate(), wire = sessionWire({ beforeModel: () => held.wait });
    const page = await open({ wire, hooks: { beforeTerminalArchive: async () => { reached.release(); await saving.wait; } } });
    await page.control.create('A', 'mailing'); await page.begin(await page.configure()); await page.control.submit('排着的任务', 'followUp'); held.release();
    await reached.wait; await page.control.stop(); saving.release(); await page.settle();
    expect(wire.requests).toHaveLength(1); expect(inputs(page)['排着的任务']).toBe('paused');
  });
  it('下一任务正在准备时点停止：它不会再发出去', async () => {
    const preparing = gate(), reached = gate(), first = gate(), wire = sessionWire({ beforeModel: () => first.wait }); let count = 0;
    const page = await open({ wire, hooks: { beforePrepared: async () => { if (++count === 2) { reached.release(); await preparing.wait; } } } });
    await page.control.create('A', 'mailing'); await page.begin(await page.configure()); await page.control.submit('下一任务', 'followUp'); first.release();
    await reached.wait; expect(page.control.getSnapshot()).toMatchObject({ canEdit: false, run: { status: 'starting' } });
    await page.control.stop(); preparing.release(); await page.settle();
    expect(wire.requests).toHaveLength(1); expect(inputs(page)['下一任务']).toBe('paused'); expect(page.archive().reports).toHaveLength(1);
  });
  it('停止以后，正在进行的模型调用没收尾之前，工作区还占着，不能再开始', async () => {
    const model = gate(), wire = sessionWire({ beforeModel: () => model.wait }), page = await open({ wire });
    await page.control.create('A', 'mailing'); await page.begin(await page.configure()); await until(() => wire.requests.length, count => count === 1);
    await page.control.stop(); expect(page.control.getSnapshot()).toMatchObject({ phase: 'stopping', canStart: false });
    await expect(page.control.start(await page.configure(), page.archive().inputs[0]!.inputId)).rejects.toMatchObject({ code: 'SESSION_WORKSPACE_ACTIVE' });
    expect((await (await page.workspace.db).get('workspaceLeases', page.workspaceId))!.ownerId).toBe(page.control.ownerId);
    model.release(); await page.settle();
    expect((await (await page.workspace.db).get('workspaceLeases', page.workspaceId))!.ownerId).toBeNull();
    expect(page.control.getSnapshot().run).toMatchObject({ status: 'cancelled' });
  });
  it('最多自动接着做 3 个；第 4 个留着等手动继续，每个都是新的一次运行', async () => {
    const held = gate(), wire = sessionWire({ beforeModel: () => held.wait }), page = await open({ wire });
    await page.control.create('A', 'mailing'); await page.begin(await page.configure());
    for (let n = 1; n <= 3; n++) await page.control.submit(`任务 ${n}`, 'followUp');
    await expect(page.control.submit('放不下', 'followUp')).rejects.toMatchObject({ code: 'SESSION_QUEUE_FULL' }); expect(inputs(page)).not.toHaveProperty('放不下');
    const fourth = new Promise<void>(resolve => { const stop = page.control.subscribe(() => { if (page.archive().inputs.filter(input => input.state === 'consumed').length === 2) { stop(); void page.control.submit('第 4 个', 'followUp').then(() => resolve()); } }); });
    held.release(); await fourth; await page.settle(state => state.canStart && page.archive().reports.length === 4);
    expect(wire.requests).toHaveLength(4); expect(page.archive().reports.map(report => report.budget.modelCalls)).toEqual([1, 1, 1, 1]);
    expect(new Set(page.archive().reports.map(report => report.runId)).size).toBe(4); expect(inputs(page)['第 4 个']).toBe('paused');
  });
});

describe('补充和修改输入', () => {
  it('普通回答：先存下回答，再读补充，接着调用一次；已经读取的不能再改', async () => {
    const first = gate(), second = gate(), wire = sessionWire({ beforeModel: () => wire.requests.length === 1 ? first.wait : second.wait }), page = await open({ wire });
    await page.control.create('A', 'mailing'); await page.begin(await page.configure()); await until(() => wire.requests.length, count => count === 1);
    const extra = await page.control.submit('旧的补充', 'supplement'); await page.control.edit(extra.inputId, '改过的补充'); first.release();
    await until(() => wire.requests.length, count => count === 2);
    expect(wire.requests[1]!.slice(-2)).toEqual([{ role: 'assistant', content: 'answer-0' }, { role: 'user', content: '改过的补充' }]);
    await expect(page.control.edit(extra.inputId, '太晚了')).rejects.toMatchObject({ code: 'SESSION_INPUT_CONSUMED' }); await expect(page.control.withdraw(extra.inputId)).rejects.toMatchObject({ code: 'SESSION_INPUT_CONSUMED' });
    second.release(); await page.settle(); expect(page.archive().inputs.map(input => input.effectiveCallId !== null)).toEqual([true, true]);
  });
  it('运行已经确定没有补充可读时，再发补充会被拒绝，什么都不留下', async () => {
    const boundary = gate(), arrived = gate(), wire = sessionWire();
    const page = await open({ wire, hooks: { afterSupplementBoundary: async kind => { if (kind === 'ordinaryEmpty') { arrived.release(); await boundary.wait; } } } });
    await page.control.create('A', 'mailing'); await page.begin(await page.configure()); await arrived.wait;
    await expect(page.control.submit('来晚了', 'supplement')).rejects.toMatchObject({ code: 'SESSION_RUN_ENDED' });
    boundary.release(); await page.settle(); expect(wire.requests).toHaveLength(1); expect((await page.stored()).inputs).toHaveLength(1);
  });
  it('工具批次之后没有补充也不算结束；工具出错的结果也整组存下', async () => {
    const boundary = gate(), arrived = gate(), wire = sessionWire({ steps: [{ urls: ['https://yizhan.example/cabinet/mailing-rules'] }, { text: '看到错误以后的回答' }], toolStatus: 404 });
    const page = await open({ wire, hooks: { afterSupplementBoundary: async kind => { if (kind === 'toolBatch') { arrived.release(); await boundary.wait; } } } });
    await page.control.create('A', 'mailing'); await page.begin(await page.configure()); await arrived.wait;
    await page.control.submit('工具之后的补充', 'supplement'); boundary.release(); await page.settle();
    expect(wire.requests).toHaveLength(3); const [group] = page.archive().history.groups;
    expect(group!.kind).toBe('toolBatch'); expect(group!.messages.at(-1)!.role).toBe('tool');
    expect(page.archive().evidence.some(item => item.envelope.payload.kind === 'call' && item.envelope.payload.callId === group!.callId)).toBe(true);
  });
  it('没有运行时发补充或下一任务会被拒绝；给别的会话准备任务，不会切换正在看的会话', async () => {
    const page = await open({ wire: sessionWire() }); const a = await page.control.create('A', 'mailing'), b = await page.control.create('B', 'timetable');
    await expect(page.control.submit('补充', 'supplement')).rejects.toMatchObject({ code: 'SESSION_RUN_ENDED' });
    await page.control.submitFor(a.agentSessionId, '给 A 准备的'); expect(page.control.getSnapshot().selectedSession).toBe(b.agentSessionId);
    expect(page.archive(a.agentSessionId).inputs).toHaveLength(1); expect(page.archive().inputs).toHaveLength(0);
  });
  it('存不下就不算发出：报错，列表里不留东西', async () => {
    const page = await open({ wire: sessionWire() }); await page.control.create('A', 'mailing');
    vi.spyOn(page.store, 'persistInputs').mockRejectedValueOnce(full());
    await expect(page.control.submit('存不下')).rejects.toMatchObject({ name: 'QuotaExceededError' });
    expect(page.archive().inputs).toEqual([]); expect(page.control.getSnapshot()).toMatchObject({ canStart: true, hasUnsavedResults: false });
  });
});

describe('先存盘，再往下走', () => {
  it('调用模型之前，读了哪条输入已经存进浏览器；运行中的占用也已经记下', async () => {
    const seen: unknown[] = []; const holder: { page?: SessionPage } = {};
    const wire = sessionWire({ beforeModel: async () => { const archive = await holder.page!.stored(), lease = await (await holder.page!.workspace.db).get('workspaceLeases', holder.page!.workspaceId); seen.push([archive.inputs[0]!.state, archive.consumptions.length, lease!.lease!.runId]); } });
    const page = holder.page = await open({ wire }); await page.control.create('A', 'mailing');
    const runId = await page.runTask(await page.configure(), '任务'); expect(seen).toEqual([['consumed', 1, runId]]);
  });
  it('读取记录存不下：一次模型都不调用；重试保存以后才能手动开始新的任务', async () => {
    const wire = sessionWire(), page = await open({ wire }); await page.control.create('A', 'mailing'); const configuration = await page.configure();
    vi.spyOn(page.store, 'persistConsumption').mockRejectedValueOnce(full()); await page.begin(configuration);
    const failed = await page.settle(state => state.phase === 'saveFailed' && !page.backend.active());
    expect(failed).toMatchObject({ hasUnsavedResults: true, canStart: false, canEdit: false, errorFeedback: { action: 'retrySave' } }); expect(wire.requests).toHaveLength(0);
    await expect(page.control.flush()).rejects.toThrow('未保存'); await expect(page.control.submit('别的')).rejects.toMatchObject({ code: 'SESSION_SAVE_FAILED' });
    await page.control.retrySave(); expect(page.control.getSnapshot()).toMatchObject({ canStart: true, hasUnsavedResults: false, error: null }); expect(wire.requests).toHaveLength(0);
    expect((await page.stored()).inputs[0]!.state).toBe('consumed'); await page.runTask(configuration, '新的任务'); expect(wire.requests).toHaveLength(1);
  });
  it('对话存不下：不再调用模型，排着的任务暂停；重试只重写已有的结果', async () => {
    const held = gate(), wire = sessionWire({ steps: [{ urls: [BUILD_LOOP_URLS.mailing] }, { text: '不该走到这里' }], beforeModel: () => held.wait }), page = await open({ wire });
    await page.control.create('A', 'mailing'); await page.begin(await page.configure()); await page.control.submit('以后的任务', 'followUp');
    vi.spyOn(page.store, 'persistBundle').mockRejectedValueOnce(full()); held.release();
    await page.settle(state => state.phase === 'saveFailed' && !page.backend.active());
    expect(wire.requests).toHaveLength(1); expect((await page.stored()).history.groups).toHaveLength(0); expect(inputs(page)['以后的任务']).not.toBe('consumed');
    await page.control.retrySave();
    expect(wire.requests).toHaveLength(1); expect(wire.toolRequests).toHaveLength(1); const saved = await page.stored();
    expect(saved.history.groups).toHaveLength(1); expect(saved.reports).toMatchObject([{ status: 'interrupted' }]); expect(saved.inputs.find(input => input.text === '以后的任务')!.state).toBe('paused');
  });
  it('最后的运行记录存不下：工作区先不放开；重试以后记录齐全，可以拿去核对', async () => {
    const wire = sessionWire(), page = await open({ wire }); await page.control.create('A', 'mailing');
    vi.spyOn(page.store, 'persistRunEnd').mockRejectedValueOnce(full()); await page.begin(await page.configure());
    await page.settle(state => state.phase === 'saveFailed' && !page.backend.active());
    expect((await (await page.workspace.db).get('workspaceLeases', page.workspaceId))!.ownerId).toBe(page.control.ownerId); expect(page.control.getSnapshot().canEdit).toBe(false);
    await page.control.retrySave(); const saved = await page.stored();
    expect(saved.evidence.filter(item => item.envelope.payload.kind === 'report')).toHaveLength(1); expect(saved.reports).toMatchObject([{ status: 'completed' }]); expect(wire.requests).toHaveLength(1);
  });
  it('内存里的会话和浏览器里存的一模一样', async () => {
    const wire = sessionWire({ steps: [{ urls: [BUILD_LOOP_URLS.mailing] }, { text: '笔记' }, { text: '速查版' }] }), page = await open({ wire }); await page.control.create('A', 'mailing'); const configuration = await page.configure();
    await page.runTask(configuration, '读资料'); await page.runTask(configuration, '整理'); const saved = await page.stored(), { session, ...memory } = page.archive();
    const sort = <T,>(items: T[]) => [...items].map(item => JSON.stringify(item)).sort();
    expect(memory.history).toEqual(saved.history); expect(sort(memory.evidence)).toEqual(sort(saved.evidence)); expect(sort(memory.inputs)).toEqual(sort(saved.inputs)); expect(sort(memory.reports)).toEqual(sort(saved.reports)); expect(session.revision).toBe(saved.session.revision);
  });
});

describe('会话和方案', () => {
  it('运行时不能改名、删除、改方案；结束以后可以，删掉的会话什么都不留', async () => {
    const held = gate(), wire = sessionWire({ beforeModel: () => held.wait }), page = await open({ wire }); const a = await page.control.create('A', 'mailing');
    await page.begin(await page.configure()); await until(() => wire.requests.length, count => count === 1);
    await expect(page.control.rename(a.agentSessionId, '新名字')).rejects.toMatchObject({ code: 'SESSION_WORKSPACE_ACTIVE' }); await expect(page.control.delete(a.agentSessionId, true)).rejects.toMatchObject({ code: 'SESSION_WORKSPACE_ACTIVE' });
    held.release(); await page.settle(); await page.control.rename(a.agentSessionId, '新名字'); expect(page.control.getSnapshot().sessions[0]!.name).toBe('新名字');
    const revision = page.archive().session.revision; expect((await page.stored()).session.revision).toBe(revision); await page.runTask(await page.configure(), '改名以后还能运行');
    await page.control.delete(a.agentSessionId, true); expect(page.control.getSnapshot()).toMatchObject({ sessions: [], run: null, canStart: true }); await expect(page.store.read(page.workspaceId, a.agentSessionId)).rejects.toThrow('SESSION_SCOPE');
  });
  it('交付只列做出来的两份卷子，之前的笔记还在原会话', async () => {
    const steps = ['寄信笔记：信封写清邮编。', JSON.stringify(artifact('mailing', 'self-test')), JSON.stringify(artifact('mailing'))];
    const page = await open({ wire: sessionWire({ steps: steps.map(text => ({ text })) }) });
    await page.control.create('A', 'mailing');
    const config = await page.configure();
    const note = await page.runTask(config, '整理笔记');
    const self = await page.runTask(config, '给我一份自测卷');
    const exercise = await page.runTask(config, '给我一份练习卷');
    const archive = await page.stored();
    expect(readArtifacts(archive).map(({ runId, role }) => [runId, role])).toEqual([[self, 'self-test'], [exercise, 'exercise']]);
    expect(archive.reports.some(report => report.runId === note)).toBe(true);
    expect(JSON.stringify(archive.history)).toContain('寄信笔记：信封写清邮编。');
  });
  it('答错了固定题的卷子也能交给评测，不能把要纠错的作品过滤掉', async () => {
    const paper = artifact('mailing');
    paper.answers[0]!.optionKey = 'A';
    const raw = JSON.stringify(paper);
    const page = await open({ wire: sessionWire({ steps: [{ text: raw }] }) });
    await page.control.create('A', 'mailing');
    const runId = await page.runTask(await page.configure(), '做练习卷');
    expect(readArtifacts(page.archive())).toMatchObject([{ runId, role: 'exercise', raw }]);
  });
  it('作品从存档里读：来源、会话和原文都对得上', async () => {
    const page = await open({ wire: sessionWire({ steps: [{ text: JSON.stringify(artifact('mailing')) }] }) }); const a = await page.control.create('A', 'mailing');
    const runId = await page.runTask(await page.configure(), '做练习卷'), [work] = readArtifacts(page.archive());
    expect(work).toMatchObject({ runId, raw: JSON.stringify(artifact('mailing')), origin: 'test', session: { agentSessionId: a.agentSessionId, name: 'A', topic: 'mailing' }, role: 'exercise' });
    await page.workspace.clearTrace(runId); expect(readArtifacts(await page.stored())).toHaveLength(1);
  });
  it('两个空闲的标签页：一边改了会话，另一边自动看到，并且能接着运行', async () => {
    const browser = sessionBrowser(), wire = sessionWire(), one = await open({ wire, browser }), other = await open({ wire, browser });
    const a = await one.control.create('A', 'mailing'); await other.settle(state => state.sessions.length === 1 && state.canStart);
    await one.control.rename(a.agentSessionId, '改过的名字'); await other.settle(state => state.sessions[0]?.name === '改过的名字' && state.canStart);
    await other.runTask(await other.configure(), '在第二个标签页里运行', a.agentSessionId); await one.settle(state => state.canStart && one.archive(a.agentSessionId)?.history.groups.length === 1);
  });
});

describe('0.5.0 留下的数据', () => {
  it('没收尾的运行、没确认的输入和带签名字段的记录，都能接着用', async () => {
    const browser = sessionBrowser(), wire = sessionWire({ steps: [{ text: '旧的回答' }, { text: '新的回答' }] }), before = await open({ wire, browser });
    const a = await before.control.create('A', 'mailing'); await before.runTask(await before.configure(), '旧任务'); pages.splice(pages.indexOf(before), 1); await before.close();
    // 照 0.5.0 的样子改写浏览器里的数据。
    const { IndexedWorkspace } = await import('../src/workspace/store'), old = new IndexedWorkspace(browser.workspaceDatabase), db = await old.db;
    for (const envelope of await db.getAll('sessionEvidence')) await db.put('sessionEvidence', { ...envelope, algorithm: 'none', keyId: 'unsigned', authenticationTag: 'a'.repeat(64) });
    const [run] = await db.getAll('sessionRuns'), connection = { ...run!.response.state.connection, runId: 'lost-run', connectionGeneration: 2 };
    await db.put('sessionRuns', { ...run!, runId: 'lost-run', response: { schemaVersion: '1.0.0', state: { connection, lease: { ...connection, ownerId: 'gone', phase: 'running', expiresAt: '2026-12-15T00:00:00.000Z' }, status: 'running', checkpoint: null, consumption: null, queuePaused: false }, report: null } } as never);
    await db.put('workspaceLeases', { workspaceId: browser.workspaceId, fence: 7, ownerId: 'gone', agentSessionId: a.agentSessionId, commandId: 'old-command', lease: { ...connection, ownerId: 'gone', phase: 'running', expiresAt: '2026-12-15T00:00:00.000Z' }, startRequest: {} } as never);
    const template = (await db.getAll('sessionInputs'))[0]!;
    await db.put('sessionInputs', { ...template, inputId: 'unconfirmed', commandId: 'c', text: '没确认的输入', state: 'pendingSubmit', sequence: 0, acceptedAt: null, runId: null, consumedByRunId: null, effectiveCallId: null });
    await db.put('sessionCommands', { commandId: 'c', workspaceId: browser.workspaceId, agentSessionId: a.agentSessionId, operation: 'submitInput', request: { inputId: 'unconfirmed' }, result: null, originalText: '没确认的输入' }); await old.close();
    const page = await open({ wire, browser }), state = page.control.getSnapshot();
    expect(state).toMatchObject({ canStart: true, error: null, run: { status: 'interrupted', connection: { runId: 'lost-run' } } }); expect(page.archive().history.unverifiableGroupIds).toEqual([]);
    expect(inputs(page)).toEqual({ 旧任务: 'consumed', 没确认的输入: 'paused' });
    await page.control.start(await page.configure(), 'unconfirmed'); await page.settle(); expect(page.archive().history.groups).toHaveLength(2); expect(page.run()!.connection.runLeaseFence).toBe(8);
    expect((await page.stored()).evidence).toHaveLength(page.archive().evidence.length); await tick();
  });
});
